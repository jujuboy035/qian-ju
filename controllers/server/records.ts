import { isCustomTodoId } from '@/models/todo-items';
import { visibleAlbumRecords } from '@/models/album';
import { undoTodoCompletion } from './todos';
import { json, type ApiContext } from './http';

/** 提供页面共用的记录接口，并将各功能专用记录留在各自入口。 */
export async function handleRecords({ req, db, e, user }: ApiContext) {
  if (req.method === 'GET') {
    const rows = await db
      .prepare('SELECT id,value FROM records')
      .all<{ value: string; id: string }>();
    return json(
      visibleAlbumRecords(
        Object.fromEntries(
          rows.results
            .filter(
              (r: any) =>
                !r.id.startsWith('steam-cache:') &&
                !r.id.startsWith('steam-rate:') &&
                !r.id.startsWith('game-cover-upload:') &&
                !r.id.startsWith('activity-counter:') &&
                !r.id.startsWith('activity-event:') &&
                !r.id.startsWith('activity-comment:') &&
                !r.id.startsWith('question-answer:') &&
                !r.id.startsWith('question-item:') &&
                !r.id.startsWith('online-missions:') &&
                !r.id.startsWith('push:') &&
                !r.id.startsWith('poke:') &&
                !r.id.startsWith('notice:') &&
                !r.id.startsWith('outing-comment:') &&
                !r.id.startsWith('letter:') &&
                !r.id.startsWith('place-cache:'),
            )
            .map((r: any) => [r.id, JSON.parse(r.value)]),
        ),
      ),
    );
  }
  const b = (await req.json()) as any;
  if (typeof b.id !== 'string' || b.id.length > 100)
    return json({ error: '请求内容无效。' }, 400);
  if (
    b.id.startsWith('activity-counter:') ||
    b.id.startsWith('activity-event:') ||
    b.id.startsWith('activity-comment:')
  )
    return json({ error: '请在分类事件中操作。' }, 403);
  if (
    ['steam-cache:', 'steam-rate:', 'game-cover-upload:'].some((prefix) =>
      b.id.startsWith(prefix),
    )
  )
    return json({ error: '游戏资料缓存和封面记录不可直接修改。' }, 403);
  if (b.id.startsWith('letter:'))
    return json({ error: '请在私密信箱中操作。' }, 403);
  if (b.id.startsWith('outing-comment:'))
    return json({ error: '请在回忆中操作评论。' }, 403);
  if (b.id.startsWith('place-city:'))
    return json({ error: '城市由地点自动识别。' }, 403);
  if (b.id.startsWith('place-cache:'))
    return json({ error: '请在地图中操作。' }, 403);
  if (b.id.startsWith('place:'))
    return json({ error: '请在探索蓝星中操作。' }, 403);
  if (b.id.startsWith('notice:'))
    return json({ error: '请在消息中心操作。' }, 403);
  if (b.id.startsWith('poke:'))
    return json({ error: '请使用戳一戳功能。' }, 403);
  if (b.id.startsWith('push:'))
    return json({ error: '请在通知设置中操作。' }, 403);
  if (b.id.startsWith('plan:') || b.id === 'date')
    return json({ error: '请在见面日历中编辑计划。' }, 403);
  if (b.id.startsWith('online-missions:'))
    return json({ error: '此记录不可直接修改。' }, 403);
  if (b.id.startsWith('question-answer:') || b.id.startsWith('question-item:'))
    return json({ error: '请在问答页面提交回答。' }, 403);
  if (b.id.startsWith('checkin:'))
    return json({ error: '请在今天打卡页面留下记录。' }, 400);
  if (b.id.startsWith('outing:'))
    return json({ error: '请在出行记录页面编辑。' }, 400);
  if (req.method === 'DELETE') {
    if (b.id.startsWith('photo:')) {
      const stored = await db
        .prepare('SELECT value FROM records WHERE id=?')
        .bind(b.id)
        .first<{ value: string; id: string }>();
      const photo = stored ? JSON.parse(stored.value) : null;
      if (Number.isInteger(photo?.todoId) || isCustomTodoId(photo?.todoId)) {
        const linked = await db
          .prepare('SELECT value FROM records WHERE id=?')
          .bind('todo:' + photo.todoId)
          .first<{ value: string; id: string }>();
        const todo = linked ? JSON.parse(linked.value) : null;
        if (todo?.done && todo.photoId === b.id.slice(6))
          return json(
            { error: '这张照片关联已完成的事项，请先撤销完成状态。' },
            400,
          );
      }
      await e.BUCKET.delete(b.id.slice(6));
    }
    await db.prepare('DELETE FROM records WHERE id=?').bind(b.id).run();
  } else {
    if (b.id.startsWith('todo:') && b.value?.done)
      return json({ error: '请附上一张照片，再记录完成。' }, 400);
    if (b.id.startsWith('todo:') && b.value?.done === false)
      return undoTodoCompletion(db, b.id.slice(5), user.name, b.value.photoId);
    await db
      .prepare(
        'INSERT INTO records(id,value) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET value=excluded.value',
      )
      .bind(b.id, JSON.stringify(b.value))
      .run();
  }
  return json({ ok: true });
}

/** 通过已验证的会话读取原有 R2 照片对象。 */
export async function readImage(
  bucket: ApiContext['e']['BUCKET'],
  key: string,
) {
  const object = await bucket.get(key);
  return object
    ? new Response(object.body as unknown as ReadableStream, {
        headers: {
          'Content-Type': object.httpMetadata?.contentType || 'image/jpeg',
          'Cache-Control': 'private, max-age=3600',
        },
      })
    : new Response('', { status: 404 });
}
