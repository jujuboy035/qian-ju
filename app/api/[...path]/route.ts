import { handleApi } from '@/controllers/server/api';

// 保留框架约定的 API 入口，具体路由和会话校验由控制器处理。
export const dynamic = 'force-dynamic';
export const GET = handleApi;
export const POST = handleApi;
export const DELETE = handleApi;
