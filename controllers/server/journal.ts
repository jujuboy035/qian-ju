import { checkinKey, checkinNames, tokyoDay } from '@/models/checkins';
import { isOutingId } from '@/models/outings';
import { getQuestionItems, answerKey, questionViews } from '@/models/questions';
import { notifyOther } from '@/lib/push-server';
import { isMood } from '@/models/moods';

import { json, type ApiContext } from './http';

/** 按回忆筛选评论，新增评论前检查关联记录。 */
export async function handleOutingComments({ req, db, e, user }: ApiContext) {
  if (req.method === 'GET') {
    const outingId = new URL(req.url).searchParams.get('outingId');
    if (!isOutingId(outingId)) return json({ error: '记录无效。' }, 400);
    const rows = await db
      .prepare("SELECT value FROM records WHERE id LIKE 'outing-comment:%'")
      .all<{ value: string; id: string }>();
    const comments = rows.results
      .map((r: any) => JSON.parse(r.value))
      .filter((c: any) => c.outingId === outingId)
      .sort((a: any, b: any) => a.createdAt.localeCompare(b.createdAt));
    return json({ comments });
  }
  if (req.method === 'POST') {
    const b = (await req.json()) as any;
    const text = typeof b.text === 'string' ? b.text.trim() : '';
    if (!isOutingId(b.outingId) || !text || text.length > 500)
      return json({ error: '请输入 1–500 字的评论。' }, 400);
    const outing = await db
      .prepare('SELECT id FROM records WHERE id=?')
      .bind(b.outingId)
      .first<{ value: string; id: string }>();
    if (!outing) return json({ error: '这条回忆不存在。' }, 404);
    const comment = {
      id: crypto.randomUUID(),
      outingId: b.outingId,
      text,
      by: user.name,
      createdAt: new Date().toISOString(),
    };
    await db
      .prepare('INSERT INTO records(id,value) VALUES(?,?)')
      .bind('outing-comment:' + comment.id, JSON.stringify(comment))
      .run();
    await notifyOther(e, user.name, {
      body: user.name + ' 评论了一条出行回忆。',
      tab: 'memories',
    });
    return json({ comment }, 201);
  }
  return json({ error: '不支持此操作。' }, 405);
}

/** 到达公开时间前只向收件人返回信件摘要。 */
export async function handleLetters({ req, db, user }: ApiContext) {
  if (!checkinNames.includes(user.name))
    return json({ error: '请先登录。' }, 403);
  if (req.method === 'GET') {
    const rows = await db
      .prepare("SELECT value FROM records WHERE id LIKE 'letter:%'")
      .all<{ value: string; id: string }>();
    const now = Date.now();
    const letters = rows.results
      .map((r: any) => JSON.parse(r.value))
      .filter((l: any) => l.from === user.name || l.to === user.name)
      .map((l: any) => {
        if (l.to === user.name && Date.parse(l.opensAt) > now)
          return {
            id: l.id,
            from: l.from,
            to: l.to,
            opensAt: l.opensAt,
            createdAt: l.createdAt,
            locked: true,
          };
        return { ...l, locked: false };
      })
      .sort((a: any, b: any) => b.createdAt.localeCompare(a.createdAt));
    return json({ letters });
  }
  if (req.method === 'POST') {
    let b: any;
    try {
      b = await req.json();
    } catch {
      return json({ error: '信件内容无效。' }, 400);
    }
    const title = typeof b.title === 'string' ? b.title.trim() : '';
    const content = typeof b.content === 'string' ? b.content.trim() : '';
    const when = typeof b.opensAt === 'string' ? Date.parse(b.opensAt) : NaN;
    const now = Date.now();
    if (
      !title ||
      title.length > 80 ||
      !content ||
      content.length > 5000 ||
      !Number.isFinite(when) ||
      when <= now ||
      when > now + 10 * 366 * 86400000
    )
      return json(
        { error: '请填写标题、正文，并选择未来十年内的公开时间。' },
        400,
      );
    const letter = {
      id: crypto.randomUUID(),
      from: user.name,
      to: user.name === 'AccountA' ? 'AccountB' : 'AccountA',
      title,
      content,
      opensAt: new Date(when).toISOString(),
      createdAt: new Date(now).toISOString(),
    };
    await db
      .prepare('INSERT INTO records(id,value) VALUES(?,?)')
      .bind('letter:' + letter.id, JSON.stringify(letter))
      .run();
    return json({ ok: true }, 201);
  }
  return json({ error: '不支持此操作。' }, 405);
}

/** 处理新增问题和回答，按当前账号生成可见内容。 */
export async function handleQuestions({ req, db, e, user }: ApiContext) {
  if (!checkinNames.includes(user.name))
    return json({ error: '请确认当前账号。' }, 403);
  const readQuestions = async () => {
    const rows = await db
      .prepare("SELECT id,value FROM records WHERE id LIKE 'question-%'")
      .all<{ value: string; id: string }>();
    return Object.fromEntries(
      rows.results.map((r: any) => [r.id, JSON.parse(r.value)]),
    );
  };
  if (req.method === 'POST') {
    const body = (await req.json()) as any;
    if (body.action === 'create') {
      const text = typeof body.text === 'string' ? body.text.trim() : '';
      if (!text || text.length > 180)
        return json({ error: '请输入 1–180 字的问题。' }, 400);
      const id = 'custom-' + crypto.randomUUID(),
        record = {
          id,
          text,
          by: user.name,
          createdAt: new Date().toISOString(),
        };
      await db
        .prepare('INSERT INTO records(id,value) VALUES(?,?)')
        .bind('question-item:' + id, JSON.stringify(record))
        .run();
      await notifyOther(e, user.name, {
        body: user.name + ' 添加了一个新问题，等你来回答。',
        tab: 'questions',
      });
      return json(
        {
          questions: questionViews(await readQuestions(), user.name),
          createdId: id,
        },
        201,
      );
    }
    const records = await readQuestions();
    if (
      !getQuestionItems(records).some((q) => q.id === body.id) ||
      typeof body.answer !== 'string' ||
      !body.answer.trim() ||
      body.answer.trim().length > 1000
    )
      return json({ error: '请确认问题，并填写 1–1000 字的回答。' }, 400);
    const record = {
      name: user.name,
      answer: body.answer.trim(),
      createdAt: new Date().toISOString(),
    };
    const result = await db
      .prepare(
        'INSERT INTO records(id,value) VALUES(?,?) ON CONFLICT(id) DO NOTHING',
      )
      .bind(answerKey(body.id, user.name), JSON.stringify(record))
      .run();
    if (result.meta?.changes === 0)
      return json({ error: '你已回答过这个问题，请刷新页面。' }, 409);
    await notifyOther(e, user.name, {
      body: user.name + ' 回答了一个问题，双方回答后即可查看。',
      tab: 'questions',
    });
  } else if (req.method !== 'GET')
    return json({ error: '不支持此操作。' }, 405);
  return json({ questions: questionViews(await readQuestions(), user.name) });
}

/** 按东京日期保存打卡，已有记录的心情使用条件更新。 */
export async function handleCheckin({ req, db, e, user }: ApiContext) {
  if (!checkinNames.includes(user.name))
    return json({ error: '请确认当前账号。' }, 403);
  const body = (await req.json()) as any;
  if (
    body.note !== undefined &&
    (typeof body.note !== 'string' || body.note.length > 120)
  )
    return json({ error: '留言请控制在 120 字以内。' }, 400);
  if (body.mood !== undefined && !isMood(body.mood))
    return json({ error: '请选择一种心情。' }, 400);
  const date = tokyoDay(),
    id = checkinKey(date, user.name);
  if (body.action === 'mood') {
    if (!isMood(body.mood)) return json({ error: '请选择一种心情。' }, 400);
    const previous = await db
      .prepare('SELECT value FROM records WHERE id=?')
      .bind(id)
      .first<{ value: string; id: string }>();
    if (!previous) return json({ error: '请先完成今天的打卡。' }, 409);
    const record = { ...JSON.parse(previous.value), mood: body.mood };
    const changed = await db
      .prepare('UPDATE records SET value=? WHERE id=? AND value=?')
      .bind(JSON.stringify(record), id, previous.value)
      .run();
    if (!changed.meta.changes)
      return json({ error: '心情已更新，请刷新后重试。' }, 409);
    return json({ id, record });
  }
  const record = {
    date,
    name: user.name,
    note: (body.note || '').trim(),
    ...(body.mood ? { mood: body.mood } : {}),
    createdAt: new Date().toISOString(),
  };
  const inserted = await db
    .prepare(
      'INSERT INTO records(id,value) VALUES(?,?) ON CONFLICT(id) DO NOTHING',
    )
    .bind(id, JSON.stringify(record))
    .run();
  if (inserted.meta?.changes)
    await notifyOther(e, user.name, {
      body: user.name + ' 今天也想到你，留下了一条打卡。',
      tab: 'love',
    });
  const stored = await db
    .prepare('SELECT value FROM records WHERE id=?')
    .bind(id)
    .first<{ value: string; id: string }>();
  return json({ id, record: JSON.parse(stored!.value) });
}
