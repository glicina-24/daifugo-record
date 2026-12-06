import { eq } from 'drizzle-orm';
import { type Context, Hono } from 'hono';
import { MAX_PLAYERS, MIN_PLAYERS } from '../../shared/titles';
import { validatePointRules } from '../../shared/validation/pointRules';
import { appSettings, pointRules } from '../db/schema';
import { readJsonObject, requireArray } from '../http/body';
import { apiError, validationError } from '../http/errors';
import { requireAdmin } from '../http/session';
import { loadPointRulesUpdatedAt, loadPointTable } from '../repo/pointRules';
import type { AppEnv } from '../types';

async function pointRulesResponse(c: Context<AppEnv>) {
  const { db } = c.get('deps');
  const [table, updatedAt] = await Promise.all([loadPointTable(db), loadPointRulesUpdatedAt(db)]);
  return { pointRules: table, updatedAt: updatedAt?.toISOString() ?? null };
}

export const pointRuleRoutes = new Hono<AppEnv>()
  /** S-01 配点表示（全員。K-13） */
  .get('/api/point-rules', async (c) => c.json(await pointRulesResponse(c)))
  /** S-02 配点変更（管理者）。その人数の配点を入れ直す（04 6-1） */
  .put('/api/point-rules/:playerCount', requireAdmin, async (c) => {
    const { db, now } = c.get('deps');
    const raw = c.req.param('playerCount');
    const playerCount = /^[0-9]$/.test(raw) ? Number(raw) : Number.NaN;
    if (!(playerCount >= MIN_PLAYERS && playerCount <= MAX_PLAYERS)) throw apiError(404, 'NOT_FOUND');

    const body = await readJsonObject(c);
    const points = requireArray(body.points).map((p) => (typeof p === 'number' ? p : null));
    const result = validatePointRules(playerCount, points);
    if (!result.ok) throw validationError(result.errors);

    await db.transaction(async (tx) => {
      await tx.delete(pointRules).where(eq(pointRules.playerCount, playerCount));
      await tx.insert(pointRules).values(result.value.map((p, i) => ({ playerCount, rank: i + 1, points: p })));
      await tx.update(appSettings).set({ pointRulesUpdatedAt: now() }).where(eq(appSettings.id, 1));
    });
    return c.json(await pointRulesResponse(c));
  });
