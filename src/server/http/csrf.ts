import type { MiddlewareHandler } from 'hono';
import { CSRF_HEADER, CSRF_HEADER_VALUE } from '../../shared/csrf';
import type { AppEnv } from '../types';
import { apiError } from './errors';

export { CSRF_HEADER, CSRF_HEADER_VALUE };

const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/** CSRF 対策（07 2-3、09 1-4）：更新系は独自ヘッダー必須、本文は JSON のみ */
export const csrfGuard: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (UNSAFE_METHODS.has(c.req.method)) {
    if (c.req.header(CSRF_HEADER) !== CSRF_HEADER_VALUE) throw apiError(403, 'CSRF_REJECTED');
    const contentType = c.req.header('Content-Type');
    const hasBody = c.req.raw.body !== null;
    if ((hasBody || contentType !== undefined) && !contentType?.toLowerCase().startsWith('application/json')) {
      throw apiError(403, 'CSRF_REJECTED');
    }
  }
  await next();
};
