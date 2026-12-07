import { notifyOther } from '@/lib/push-server';
import { backfillPlaceCities, savePlaceCity } from '@/lib/place-cities-server';

import { json, type ApiContext } from './http';

/** 上传地点照片，地点记录变更冲突时撤回新对象。 */
export async function uploadPlacePhoto({ req, db, e }: ApiContext) {
  const form = await req.formData(),
    id = form.get('id'),
    file = form.get('file');
  if (
    typeof id !== 'string' ||
    !/^[A-Za-z0-9_.-]{1,250}$/.test(id) ||
    !(file instanceof File) ||
    !file.size ||
    file.size > 10 * 1024 * 1024 ||
    !['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)
  )
    return json(
      { error: '请选择 10MB 内的 JPEG、PNG、WebP 或 GIF 照片。' },
      400,
    );
  const key = 'place:' + id,
    row = await db
      .prepare('SELECT value FROM records WHERE id=?')
      .bind(key)
      .first<{ value: string; id: string }>();
  if (!row) return json({ error: '请先收藏地点。' }, 404);
  const place = JSON.parse(row.value),
    photos = place.photoIds || [];
  if (photos.length >= 6)
    return json({ error: '每个地点最多 6 张照片。' }, 400);
  const photo = 'place-' + crypto.randomUUID();
  await e.BUCKET.put(photo, await file.arrayBuffer(), {
    httpMetadata: { contentType: file.type },
  });
  try {
    place.photoIds = [...photos, photo];
    place.visited = true;
    place.visitedAt = place.visitedAt || new Date().toISOString();
    place.updatedAt = new Date().toISOString();
    const result = await db
      .prepare('UPDATE records SET value=? WHERE id=? AND value=?')
      .bind(JSON.stringify(place), key, row.value)
      .run();
    if (!result.meta.changes) {
      await e.BUCKET.delete(photo);
      return json({ error: '地点已更新，请重试。' }, 409);
    }
  } catch {
    await e.BUCKET.delete(photo);
    return json({ error: '保存失败，请重试。' }, 500);
  }
  return json({ ok: true });
}

/** 补齐旧地点缺少的城市字段。 */
export async function updatePlaceCities({ req, db }: ApiContext) {
  if (req.method !== 'POST') return json({ error: '不支持此操作。' }, 405);
  return json(await backfillPlaceCities(db));
}

/** 按地点读写临时坐标，写入前核对地点收藏或日历引用。 */
export async function handlePlaceCoordinates({ req, db }: ApiContext) {
  if (req.method === 'GET') {
    const rows = await db
      .prepare("SELECT id,value FROM records WHERE id LIKE 'place-cache:%'")
      .all<{ value: string; id: string }>();
    const now = Date.now(),
      coordinates: any = {};
    for (const row of rows.results) {
      try {
        const v = JSON.parse(row.value);
        if (
          Number.isFinite(v.lat) &&
          Number.isFinite(v.lng) &&
          v.expiresAt > now
        )
          coordinates[row.id.slice('place-cache:'.length)] = {
            lat: v.lat,
            lng: v.lng,
          };
      } catch {}
    }
    return json({ coordinates });
  }
  if (req.method === 'POST') {
    let b: any;
    try {
      b = await req.json();
    } catch {
      return json({ error: '地点无效。' }, 400);
    }
    if (
      typeof b.id !== 'string' ||
      !/^[A-Za-z0-9_.-]{1,250}$/.test(b.id) ||
      b.id.startsWith('coord_') ||
      typeof b.lat !== 'number' ||
      !Number.isFinite(b.lat) ||
      b.lat < -90 ||
      b.lat > 90 ||
      typeof b.lng !== 'number' ||
      !Number.isFinite(b.lng) ||
      b.lng < -180 ||
      b.lng > 180
    )
      return json({ error: '地点坐标无效。' }, 400);
    const saved = await db
      .prepare('SELECT id FROM records WHERE id=?')
      .bind('place:' + b.id)
      .first<{ value: string; id: string }>();
    if (!saved) {
      const rows = await db
        .prepare(
          "SELECT value FROM records WHERE id='date' OR id LIKE 'plan:%' OR id LIKE 'outing:%'",
        )
        .all<{ value: string; id: string }>();
      const linked = rows.results.some((row: any) => {
        try {
          const v = JSON.parse(row.value);
          return (
            v.placeId === b.id ||
            (Array.isArray(v.placeIds) && v.placeIds.includes(b.id))
          );
        } catch {
          return false;
        }
      });
      if (!linked) return json({ error: '请先收藏地点或关联日历。' }, 404);
    }
    const key = 'place-cache:' + b.id,
      now = Date.now(),
      v = { lat: b.lat, lng: b.lng, expiresAt: now + 30 * 86400000 };
    await db
      .prepare(
        "INSERT INTO records(id,value) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET value=excluded.value WHERE CAST(json_extract(records.value, '$.expiresAt') AS INTEGER) <= ?",
      )
      .bind(key, JSON.stringify(v), now)
      .run();
    await savePlaceCity(db, b.id, b.lat, b.lng);
    return json({ ok: true });
  }
  return json({ error: '不支持此操作。' }, 405);
}

/** 处理收藏列表、地点编辑和到访状态。 */
export async function handlePlaces({ req, db, e, user }: ApiContext) {
  const read = async () => {
    const rows = await db
      .prepare("SELECT id,value FROM records WHERE id LIKE 'place:%'")
      .all<{ value: string; id: string }>();
    return rows.results
      .map((r: any) => JSON.parse(r.value))
      .sort((a: any, b: any) => b.updatedAt.localeCompare(a.updatedAt));
  };
  if (req.method === 'GET') return json({ places: await read() });
  if (req.method !== 'POST') return json({ error: '不支持此操作。' }, 405);
  const b = (await req.json()) as any;
  if (typeof b.id !== 'string' || !/^[A-Za-z0-9_.-]{1,250}$/.test(b.id))
    return json({ error: '地点无效。' }, 400);
  const key = 'place:' + b.id,
    old = await db
      .prepare('SELECT value FROM records WHERE id=?')
      .bind(key)
      .first<{ value: string; id: string }>();
  const p = old ? JSON.parse(old.value) : null;
  if (b.action === 'delete') {
    if (p) await db.prepare('DELETE FROM records WHERE id=?').bind(key).run();
    return json({ ok: true });
  }
  if (b.action === 'add') {
    if (p) return json({ ok: true });
    const label = typeof b.label === 'string' ? b.label.trim() : '';
    if (label.length > 80)
      return json({ error: '地点名称不能超过 80 字。' }, 400);
    const entry = {
      id: b.id,
      ...(label
        ? { name: label }
        : b.id.startsWith('coord_')
          ? {
              name:
                typeof b.name === 'string'
                  ? b.name.trim().slice(0, 80)
                  : '自选地点',
            }
          : {}),
      visited: false,
      note: '',
      by: user.name,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    await db
      .prepare(
        'INSERT INTO records(id,value) VALUES(?,?) ON CONFLICT(id) DO NOTHING',
      )
      .bind(key, JSON.stringify(entry))
      .run();
    if (b.id.startsWith('coord_')) {
      const [, lat, lng] = b.id.split('_');
      if (Number.isFinite(Number(lat)) && Number.isFinite(Number(lng)))
        await savePlaceCity(db, b.id, Number(lat), Number(lng));
    }
    await notifyOther(e, user.name, {
      body: user.name + ' 收藏了一个想去的地点。',
      tab: 'map',
    });
    return json({ ok: true });
  }
  if (!old || !p) return json({ error: '地点不存在。' }, 404);
  if (b.action === 'toggle') {
    p.visited = !p.visited;
    if (p.visited) p.visitedAt = new Date().toISOString();
    else delete p.visitedAt;
  } else if (
    b.action === 'city' &&
    typeof b.city === 'string' &&
    b.city.trim().length <= 60
  )
    p.city = b.city.trim().normalize('NFKC');
  else if (
    b.action === 'note' &&
    typeof b.note === 'string' &&
    b.note.length <= 300
  )
    p.note = b.note.trim();
  else if (
    b.action === 'rename' &&
    typeof b.name === 'string' &&
    b.name.trim() &&
    b.name.trim().length <= 80
  )
    p.name = b.name.trim();
  else return json({ error: '操作无效。' }, 400);
  p.updatedAt = new Date().toISOString();
  const changed = await db
    .prepare('UPDATE records SET value=? WHERE id=? AND value=?')
    .bind(JSON.stringify(p), key, old.value)
    .run();
  if (!changed.meta.changes)
    return json({ error: '地点已更新，请刷新重试。' }, 409);
  if (b.action === 'toggle' && p.visited)
    await notifyOther(e, user.name, {
      body: user.name + ' 完成了一次地点打卡。',
      tab: 'map',
    });
  return json({ ok: true });
}
