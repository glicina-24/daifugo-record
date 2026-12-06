import { eq, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { validatePassphraseChange } from '../../shared/validation/passphrase';
import { hashPassphrase, verifyPassphrase } from '../auth/passphrase';
import { appSettings } from '../db/schema';
import { readJsonObject } from '../http/body';
import { clientIp } from '../http/clientIp';
import { apiError, validationError } from '../http/errors';
import type { RateLimitKind } from '../http/rateLimit';
import { ADMIN_TTL_MS, SESSION_TTL_MS, isAdmin, pinFingerprint, pinMatches, requireAdmin, writeSession } from '../http/session';
import type { AppEnv } from '../types';

const sleep = (ms: number) => (ms > 0 ? new Promise((r) => setTimeout(r, ms)) : Promise.resolve());

/** POST /api/session（A-01）。権限なしで呼べる */
export const loginRoute = new Hono<AppEnv>().post('/api/session', async (c) => {
  const { db, now, rateLimiter, failureDelayMs } = c.get('deps');
  const kind: RateLimitKind = 'passphrase';
  const ip = clientIp(c);
  if (rateLimiter.isLocked(kind, ip)) throw apiError(429, 'E-A05');

  const body = await readJsonObject(c);
  const passphrase = typeof body.passphrase === 'string' ? body.passphrase : '';
  const [settings] = await db.select().from(appSettings).where(eq(appSettings.id, 1));
  if (!settings || !(await verifyPassphrase(passphrase, settings.passphraseHash))) {
    rateLimiter.recordFailure(kind, ip);
    await sleep(failureDelayMs);
    throw apiError(401, 'E-A01');
  }
  rateLimiter.recordSuccess(kind, ip);
  writeSession(c, { pv: settings.passphraseVersion, exp: now().getTime() + SESSION_TTL_MS });
  return c.body(null, 204);
});

/** 認証済みで呼ぶ認証まわりの API（A-02〜A-04） */
export const sessionRoutes = new Hono<AppEnv>()
  .get('/api/session', (c) => {
    const admin = isAdmin(c);
    const aexp = c.get('session').aexp;
    return c.json({ admin, adminExpiresAt: admin && aexp !== undefined ? new Date(aexp).toISOString() : null });
  })
  .post('/api/admin/session', async (c) => {
    const { sessionSecret, adminPin, now, rateLimiter, failureDelayMs } = c.get('deps');
    const kind: RateLimitKind = 'pin';
    const ip = clientIp(c);
    if (rateLimiter.isLocked(kind, ip)) throw apiError(429, 'E-A05');

    const body = await readJsonObject(c);
    const pin = typeof body.pin === 'string' ? body.pin : '';
    if (!pinMatches(sessionSecret, adminPin, pin)) {
      rateLimiter.recordFailure(kind, ip);
      await sleep(failureDelayMs);
      throw apiError(403, 'E-A04');
    }
    rateLimiter.recordSuccess(kind, ip);
    const s = c.get('session');
    writeSession(c, {
      pv: s.pv,
      exp: now().getTime() + SESSION_TTL_MS,
      aexp: now().getTime() + ADMIN_TTL_MS,
      pfp: pinFingerprint(sessionSecret, adminPin),
    });
    return c.body(null, 204);
  })
  .delete('/api/admin/session', (c) => {
    const { now } = c.get('deps');
    writeSession(c, { pv: c.get('session').pv, exp: now().getTime() + SESSION_TTL_MS });
    return c.body(null, 204);
  })
  .put('/api/admin/passphrase', requireAdmin, async (c) => {
    const { db } = c.get('deps');
    const body = await readJsonObject(c);
    const result = validatePassphraseChange(
      typeof body.passphrase === 'string' ? body.passphrase : '',
      typeof body.confirmation === 'string' ? body.confirmation : '',
    );
    if (!result.ok) throw validationError(result.errors);
    const hash = await hashPassphrase(result.value);
    await db
      .update(appSettings)
      .set({ passphraseHash: hash, passphraseVersion: sql`${appSettings.passphraseVersion} + 1` })
      .where(eq(appSettings.id, 1));
    // 変更した本人を含めて全員に再入力を求める（K-12）
    writeSession(c, null);
    return c.body(null, 204);
  });
