import type { checkinNames } from '@/models/checkins';
import type { WorkerBindings } from '@/models/worker-bindings';

export interface ApiContext {
  req: Request;
  db: WorkerBindings['DB'];
  e: WorkerBindings;
  user: { name: (typeof checkinNames)[number]; expires: number };
}

/** 手账 API 包含账号数据，统一将 JSON 响应标为不可缓存。 */
export function json(
  value: unknown,
  status = 200,
  headers: Record<string, string> = {},
) {
  return Response.json(value, {
    status,
    headers: { 'Cache-Control': 'no-store', ...headers },
  });
}
