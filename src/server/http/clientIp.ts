import { getConnInfo } from '@hono/node-server/conninfo';
import type { Context } from 'hono';

/** 接続元 IP（07 2-2）：X-Forwarded-For の先頭。なければ接続元のアドレス */
export function clientIp(c: Context): string {
  const forwarded = c.req.header('X-Forwarded-For')?.split(',')[0]?.trim();
  if (forwarded) return forwarded;
  try {
    return getConnInfo(c).remote.address ?? 'unknown';
  } catch {
    return 'unknown'; // テスト（app.request）など、Node の接続がない場合
  }
}
