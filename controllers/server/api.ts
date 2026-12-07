import { handlePasskeys, SESSION_VERSION } from '@/lib/passkeys-server';
import { uploadGameCover } from '@/lib/game-events-server';
import { catalog } from '@/lib/activity-catalog-server';
import { activityPhoto } from '@/lib/activity-photo-server';
import { handleNotices } from '@/lib/notice-retention-server';
import { env } from 'cloudflare:workers';
import {
  handlePush,
  notifyOther,
  clearSessionPush,
  notifyActivityEvent,
} from '@/lib/push-server';
import { handlePlans } from '@/lib/plans-server';
import { handleOutings } from '@/lib/outings-server';
import { poke } from '@/lib/poke-server';
import { handleActivityEvents } from '@/lib/activity-events-server';

import type { WorkerBindings } from '@/models/worker-bindings';
import { json, type ApiContext } from './http';
import {
  handlePlaceCoordinates,
  handlePlaces,
  updatePlaceCities,
  uploadPlacePhoto,
} from './places';
import {
  handleCheckin,
  handleLetters,
  handleOutingComments,
  handleQuestions,
} from './journal';
import { completeTodo, createTodo, deleteTodo, undoTodo } from './todos';
import { handleRecords, readImage } from './records';

/** 保持原有路由匹配顺序，统一查验会话和写请求来源。 */
export async function handleApi(req: Request) {
  const e = env as unknown as WorkerBindings,
    path = new URL(req.url).pathname.split('/').filter(Boolean).slice(1),
    db = e.DB;
  const token = (req.headers.get('cookie') || '').match(
    /futari_session=([^;]+)/,
  )?.[1];
  const sessionEpoch =
    typeof e.SESSION_EPOCH === 'string' ? e.SESSION_EPOCH : '';
  const user =
    sessionEpoch && token?.startsWith(SESSION_VERSION + sessionEpoch + '.')
      ? await db
          .prepare('SELECT name,expires FROM sessions WHERE id=? AND expires>?')
          .bind(token, Date.now())
          .first<ApiContext['user']>()
      : null;
  if (path[0] === 'passkeys' && path.length === 2)
    return handlePasskeys(req, db, e, user, token);
  if (path[0] === 'login')
    return json({ error: '密码登录已停用，请使用通行密钥。' }, 410);
  if (!user) return json({ error: '请先登录。' }, 401);
  if (
    req.method !== 'GET' &&
    req.headers.get('origin') !== new URL(req.url).origin
  )
    return json({ error: '请求来源无效。' }, 403);
  const context = { req, db, e, user };
  if (path[0] === 'logout') {
    await clearSessionPush(db, token!);
    await db.prepare('DELETE FROM sessions WHERE id=?').bind(token).run();
    return json({ ok: true }, 200, {
      'Set-Cookie': 'futari_session=; Path=/; Max-Age=0; Secure; HttpOnly',
    });
  }
  if (path[0] === 'me') return json(user);
  if (path[0] === 'activity-catalog' && req.method === 'GET')
    return catalog(req, e, user.name);
  if (path[0] === 'game-cover' && path.length === 1 && req.method === 'POST')
    return uploadGameCover(req, e, user.name);
  if (path[0] === 'activity-photo' && req.method === 'POST')
    return activityPhoto(req, e, user.name);
  if (
    path.length === 1 &&
    ['activity-events', 'activity-comments'].includes(path[0])
  ) {
    try {
      return await handleActivityEvents(
        req,
        db,
        user.name,
        path[0] === 'activity-comments',
        (event, comment) => notifyActivityEvent(e, user.name, event, comment),
      );
    } catch (error) {
      console.error('activity-api-error', {
        operation: path[0],
        method: req.method,
        message: error instanceof Error ? error.message : 'unknown',
      });
      return json({ error: '事件或评论服务暂时不可用，请稍后重试。' }, 500);
    }
  }
  if (path[0] === 'maps-config' && req.method === 'GET')
    return json({ key: e.GOOGLE_MAPS_BROWSER_KEY || null });

  if (path[0] === 'place-photo' && req.method === 'POST')
    return uploadPlacePhoto(context);
  if (path[0] === 'place-cities' && path.length === 1)
    return updatePlaceCities(context);
  if (path[0] === 'place-coordinates' && path.length === 1)
    return handlePlaceCoordinates(context);
  if (path[0] === 'places') return handlePlaces(context);
  if (path[0] === 'notifications' && path.length === 1)
    return handleNotices(req, db, user.name);

  if (path[0] === 'outing-comments' && path.length === 1)
    return handleOutingComments(context);
  if (path[0] === 'letters' && path.length === 1) return handleLetters(context);
  if (path[0] === 'poke' && path.length === 1) return poke(req, e, user.name);
  if (path[0] === 'push' && path.length === 1)
    return handlePush(req, e, user.name, token!, user.expires);
  if (path[0] === 'plans' && path.length === 1)
    return handlePlans(req, e, user.name);

  if (path[0] === 'questions') return handleQuestions(context);
  if (path[0] === 'undo-todo' && req.method === 'POST')
    return undoTodo(context);
  if (path[0] === 'outings' && req.method === 'POST')
    return handleOutings(req, e, user.name);

  if (path[0] === 'checkin' && req.method === 'POST')
    return handleCheckin(context);
  if (path[0] === 'image' && path[1]) return readImage(e.BUCKET, path[1]);
  if (path[0] === 'todos' && req.method === 'POST') return createTodo(context);
  if (path[0] === 'todos' && req.method === 'DELETE')
    return deleteTodo(context);
  if (path[0] === 'complete-todo' && req.method === 'POST')
    return completeTodo(context);
  if (path[0] === 'records') return handleRecords(context);
  return json({ error: '找不到请求的内容。' }, 404);
}
