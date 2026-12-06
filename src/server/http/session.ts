import { createHmac, timingSafeEqual } from 'node:crypto';
import { eq } from 'drizzle-orm';
import type { Context, MiddlewareHandler } from 'hono';
import { getSignedCookie } from 'hono/cookie';
import { serialize, serializeSigned } from 'hono/utils/cookie';
import { appSettings } from '../db/schema';
import type { AppEnv, SessionPayload } from '../types';
import { apiError } from './errors';

export const COOKIE_NAME = 'dr_session';
/** 合言葉での入場の有効期間（K-42） */
export const SESSION_TTL_MS = 90 * 24 * 60 * 60 * 1000;
/** 管理者状態の有効期間（K-43） */
export const ADMIN_TTL_MS = 30 * 60 * 1000;

/** PIN の指紋（K-44）：SESSION_SECRET を鍵とした ADMIN_PIN の HMAC-SHA256 */
export function pinFingerprint(secret: string, pin: string): string {
  return createHmac('sha256', secret).update(`admin-pin:${pin}`).digest('base64url');
}

/** PIN の照合（一定時間で比較する） */
export function pinMatches(secret: string, expected: string, actual: string): boolean {
  const a = Buffer.from(pinFingerprint(secret, expected));
  const b = Buffer.from(pinFingerprint(secret, actual));
  return a.length === b.length && timingSafeEqual(a, b);
}

/** 応答に付ける Cookie を決める（実際に付けるのは cookieWriter） */
export function writeSession(c: Context<AppEnv>, payload: SessionPayload | null): void {
  c.set('pendingSession', payload);
}

/** 処理のあとで、決まった Cookie を応答に付ける */
export const cookieWriter: MiddlewareHandler<AppEnv> = async (c, next) => {
  await next();
  const pending = c.get('pendingSession');
  if (pending === undefined) return;
  const { sessionSecret, secureCookie } = c.get('deps');
  const cookie =
    pending === null
      ? serialize(COOKIE_NAME, '', { path: '/', maxAge: 0, httpOnly: true, sameSite: 'Lax', secure: secureCookie })
      : await serializeSigned(COOKIE_NAME, JSON.stringify(pending), sessionSecret, {
          path: '/',
          maxAge: SESSION_TTL_MS / 1000,
          httpOnly: true,
          sameSite: 'Lax',
          secure: secureCookie,
        });
  c.res.headers.append('Set-Cookie', cookie);
};

function parsePayload(raw: string): SessionPayload | null {
  try {
    const p = JSON.parse(raw) as Partial<SessionPayload>;
    if (typeof p.pv !== 'number' || typeof p.exp !== 'number') return null;
    return p as SessionPayload;
  } catch {
    return null;
  }
}

/**
 * 一般の権限（09 1-2）。Cookie の署名・期限・合言葉の世代番号を確かめる。
 * 通れば入場の期限を90日延長した Cookie を付け直す（K-42）。
 */
export const requireAuth: MiddlewareHandler<AppEnv> = async (c, next) => {
  const { db, sessionSecret, now } = c.get('deps');
  const raw = await getSignedCookie(c, sessionSecret, COOKIE_NAME);
  const payload = typeof raw === 'string' ? parsePayload(raw) : null;
  const t = now().getTime();
  if (!payload || payload.exp <= t) throw apiError(401, 'AUTH_REQUIRED');

  const [settings] = await db
    .select({ version: appSettings.passphraseVersion })
    .from(appSettings)
    .where(eq(appSettings.id, 1));
  if (!settings || settings.version !== payload.pv) throw apiError(401, 'AUTH_REQUIRED');

  c.set('session', payload);
  writeSession(c, { ...payload, exp: t + SESSION_TTL_MS });
  await next();
};

/** 管理者状態が有効か（期限内、PIN の指紋が現在の ADMIN_PIN と一致） */
export function isAdmin(c: Context<AppEnv>): boolean {
  const { sessionSecret, adminPin, now } = c.get('deps');
  const s = c.get('session');
  return (
    s.aexp !== undefined &&
    s.aexp > now().getTime() &&
    s.pfp !== undefined &&
    s.pfp === pinFingerprint(sessionSecret, adminPin)
  );
}

/** 管理者の権限（09 1-2）。requireAuth のあとに置く */
export const requireAdmin: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (!isAdmin(c)) throw apiError(403, 'ADMIN_REQUIRED');
  await next();
};
