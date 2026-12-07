import type { D1Database, R2Bucket } from '@cloudflare/workers-types';

/** 业务模块依赖的 Cloudflare 绑定。密钥由 Worker 运行时提供。 */
export interface WorkerBindings {
  // 旧记录的 JSON 结构按记录前缀变化，保留既有读取和写入方式。
  DB: D1Database;
  BUCKET: R2Bucket;
  SESSION_EPOCH?: string;
  PASSKEY_ORIGIN?: string;
  GOOGLE_MAPS_BROWSER_KEY?: string;
}
