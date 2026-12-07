import { defaultTodoTitles, isCustomTodoId } from '@/models/todo-items';
import { notifyOther } from '@/lib/push-server';

import { json, type ApiContext } from './http';

/** 撤销完成时保留历史记录，并同步标记关联照片。 */
export async function undoTodoCompletion(
  db: ApiContext['db'],
  rawId: unknown,
  name: string,
  expectedPhotoId?: unknown,
) {
  const value = String(rawId ?? ''),
    id = isCustomTodoId(value)
      ? value
      : /^(0|[1-9]\d*)$/.test(value)
        ? Number(value)
        : -1;
  if (
    typeof id === 'number' &&
    (!Number.isInteger(id) || id < 0 || id >= defaultTodoTitles.length)
  )
    return json({ error: '找不到这件事。' }, 400);
  const key = 'todo:' + id,
    stored = await db
      .prepare('SELECT value FROM records WHERE id=?')
      .bind(key)
      .first<{ value: string; id: string }>();
  if (!stored) return json({ error: '找不到这条记录。' }, 404);
  const previous = JSON.parse(stored.value);
  if (
    previous.done &&
    typeof expectedPhotoId === 'string' &&
    previous.photoId !== expectedPhotoId
  )
    return json({ error: '记录已更新，请重新打开后再试。' }, 409);
  if (!previous.done && !previous.photoId)
    return json({ id: key, record: previous, removedPhotoIds: [] });
  const now = new Date().toISOString(),
    record = { ...previous, done: false, cancelledAt: now, cancelledBy: name };
  delete record.photoId;
  const statements = [
    db
      .prepare('UPDATE records SET value=? WHERE id=? AND value=?')
      .bind(JSON.stringify(record), key, stored.value),
  ];
  const removedPhotoIds: string[] = [];
  if (typeof previous.photoId === 'string') {
    const photoKey = 'photo:' + previous.photoId,
      photoRow = await db
        .prepare('SELECT value FROM records WHERE id=?')
        .bind(photoKey)
        .first<{ value: string; id: string }>();
    const photo = photoRow ? JSON.parse(photoRow.value) : null;
    if (photoRow && photo && String(photo.todoId) === String(id)) {
      statements.push(
        db
          .prepare('UPDATE records SET value=? WHERE id=? AND value=?')
          .bind(
            JSON.stringify({ ...photo, cancelled: true, cancelledAt: now }),
            photoKey,
            photoRow.value,
          ),
      );
      removedPhotoIds.push(previous.photoId);
    }
  }
  const results = await db.batch(statements);
  if (results[0]?.meta?.changes === 0)
    return json({ error: '记录已更新，请重新打开后再试。' }, 409);
  return json({ id: key, record, removedPhotoIds });
}
/** 适配弹窗发出的撤销完成请求。 */
export async function undoTodo({ req, db, user }: ApiContext) {
  const body = (await req.json()) as any;
  return undoTodoCompletion(db, body.id, user.name, body.photoId);
}

/** 保存双方共用的自定义待办。 */
export async function createTodo({ req, db, e, user }: ApiContext) {
  const body = (await req.json()) as any;
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  if (!title || title.length > 80)
    return json({ error: '想做的事请控制在 80 字以内。' }, 400);
  const id = 'custom-' + crypto.randomUUID(),
    item = { id, title, createdAt: new Date().toISOString(), by: user.name };
  await db
    .prepare('INSERT INTO records(id,value) VALUES(?,?)')
    .bind('todo-item:' + id, JSON.stringify(item))
    .run();
  await notifyOther(e, user.name, {
    body: user.name + ' 添加了一件想一起做的事。',
    tab: 'list',
  });
  return json({ item }, 201);
}

/** 隐藏未完成事项，让历史记录继续可查。 */
export async function deleteTodo({ req, db, user }: ApiContext) {
  const body = (await req.json()) as any,
    rawId = String(body.id ?? '');
  let id: number | string;
  if (isCustomTodoId(rawId)) {
    const item = await db
      .prepare('SELECT value FROM records WHERE id=?')
      .bind('todo-item:' + rawId)
      .first<{ value: string; id: string }>();
    if (!item) return json({ error: '找不到这件事。' }, 404);
    id = rawId;
  } else {
    id = Number(rawId);
    if (
      !/^(0|[1-9]\d*)$/.test(rawId) ||
      !Number.isInteger(id) ||
      id < 0 ||
      id >= defaultTodoTitles.length
    )
      return json({ error: '找不到这件事。' }, 400);
  }
  const stored = await db
    .prepare('SELECT value FROM records WHERE id=?')
    .bind('todo:' + id)
    .first<{ value: string; id: string }>();
  if (stored && JSON.parse(stored.value)?.done)
    return json(
      { error: '完成的事会作为回忆保留。只能删除尚未完成的事项。' },
      409,
    );
  const key = 'todo-hidden:' + id,
    record = { deletedAt: new Date().toISOString(), by: user.name };
  await db
    .prepare(
      'INSERT INTO records(id,value) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET value=excluded.value',
    )
    .bind(key, JSON.stringify(record))
    .run();
  return json({ key, record });
}

/** 先保存照片，再批量写入事项和照片记录，写入失败时清理新对象。 */
export async function completeTodo({ req, db, e, user }: ApiContext) {
  const form = await req.formData(),
    rawId = String(form.get('id') ?? ''),
    file = form.get('file'),
    date = String(form.get('date') ?? '');
  let id: number | string, title: string;
  if (isCustomTodoId(rawId)) {
    const stored = await db
      .prepare('SELECT value FROM records WHERE id=?')
      .bind('todo-item:' + rawId)
      .first<{ value: string; id: string }>();
    const item = stored ? JSON.parse(stored.value) : null;
    if (
      item?.id !== rawId ||
      typeof item.title !== 'string' ||
      !item.title.trim()
    )
      return json({ error: '找不到这件事。' }, 404);
    id = rawId;
    title = item.title;
  } else {
    id = Number(rawId);
    if (
      !/^(0|[1-9]\d*)$/.test(rawId) ||
      !Number.isInteger(id) ||
      id < 0 ||
      id >= defaultTodoTitles.length
    )
      return json({ error: '找不到这件事。' }, 400);
    title = defaultTodoTitles[id];
  }
  if (
    await db
      .prepare('SELECT value FROM records WHERE id=?')
      .bind('todo-hidden:' + id)
      .first<{ value: string; id: string }>()
  )
    return json({ error: '这件事已经从清单中删除。' }, 404);
  if (
    !(file instanceof File) ||
    file.size === 0 ||
    file.size > 10 * 1024 * 1024 ||
    !['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)
  )
    return json(
      { error: '请附上一张不超过 10MB 的 JPEG、PNG、WebP 或 GIF 回忆照片。' },
      400,
    );
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !Number.isFinite(Date.parse(date + 'T00:00:00Z')) ||
    new Date(date + 'T00:00:00Z').toISOString().slice(0, 10) !== date ||
    !title ||
    title.length > 100
  )
    return json({ error: '请检查日期和事项。' }, 400);
  const photoId = crypto.randomUUID(),
    record = { done: true, date, by: user.name, photoId },
    photo = { caption: title, date, by: user.name, todoId: id };
  await e.BUCKET.put(photoId, await file.arrayBuffer(), {
    httpMetadata: { contentType: file.type },
  });
  try {
    await db.batch([
      db
        .prepare(
          'INSERT INTO records(id,value) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET value=excluded.value',
        )
        .bind('todo:' + id, JSON.stringify(record)),
      db
        .prepare(
          'INSERT INTO records(id,value) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET value=excluded.value',
        )
        .bind('photo:' + photoId, JSON.stringify(photo)),
    ]);
  } catch (error) {
    await e.BUCKET.delete(photoId);
    throw error;
  }
  await notifyOther(e, user.name, {
    body: user.name + ' 记录了一件已完成的小事，快来看看回忆照片。',
    tab: 'list',
  });
  return json({ todoId: id, record, photoId, photo });
}
