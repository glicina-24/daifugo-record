import { desc, eq, max, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { validateName } from '../../shared/validation/player';
import { matchResults, matches, players } from '../db/schema';
import { parseId, readJsonObject } from '../http/body';
import { PG_UNIQUE_VIOLATION, apiError, pgErrorCode } from '../http/errors';
import type { AppEnv } from '../types';

function nameFrom(body: Record<string, unknown>) {
  const result = validateName(typeof body.name === 'string' ? body.name : '');
  if (!result.ok) throw apiError(400, 'E-P01', 'name');
  return result.value;
}

/** 同名（name_key の一意制約）なら 409 E-P02 にする */
async function withUniqueName<T>(f: () => Promise<T>): Promise<T> {
  try {
    return await f();
  } catch (e) {
    if (pgErrorCode(e) === PG_UNIQUE_VIOLATION) throw apiError(409, 'E-P02', 'name');
    throw e;
  }
}

export const playerRoutes = new Hono<AppEnv>()
  /** P-03 一覧：最近参加した順（K-17）、前回のメンバー（K-18） */
  .get('/api/players', async (c) => {
    const { db } = c.get('deps');
    const rows = await db
      .select({ id: players.id, name: players.name, lastPlayedAt: max(matches.playedAt) })
      .from(players)
      .leftJoin(matchResults, eq(matchResults.playerId, players.id))
      .leftJoin(matches, eq(matches.id, matchResults.matchId))
      .groupBy(players.id, players.name);
    const lastPlayed = (r: (typeof rows)[number]) => (r.lastPlayedAt ? new Date(r.lastPlayedAt).getTime() : null);
    rows.sort((a, b) => {
      const ta = lastPlayed(a);
      const tb = lastPlayed(b);
      if (ta !== null && tb !== null && ta !== tb) return tb - ta;
      if (ta === null && tb !== null) return 1;
      if (ta !== null && tb === null) return -1;
      return a.name.localeCompare(b.name, 'ja') || a.id - b.id;
    });

    const [latest] = await db
      .select({ id: matches.id })
      .from(matches)
      .orderBy(desc(matches.playedAt), desc(matches.id))
      .limit(1);
    const lastMatchPlayerIds = latest
      ? (
          await db
            .select({ playerId: matchResults.playerId })
            .from(matchResults)
            .where(eq(matchResults.matchId, latest.id))
            .orderBy(matchResults.rank, matchResults.playerId)
        ).map((r) => r.playerId)
      : [];

    return c.json({
      players: rows.map((r) => ({
        id: r.id,
        name: r.name,
        lastPlayedAt: r.lastPlayedAt ? new Date(r.lastPlayedAt).toISOString() : null,
      })),
      lastMatchPlayerIds,
    });
  })
  /** P-01 登録 */
  .post('/api/players', async (c) => {
    const { db } = c.get('deps');
    const { name, nameKey } = nameFrom(await readJsonObject(c));
    const [p] = await withUniqueName(() =>
      db.insert(players).values({ name, nameKey }).returning({ id: players.id, name: players.name }),
    );
    return c.json({ player: { ...p, lastPlayedAt: null } }, 201);
  })
  /** P-02 名前変更（対戦記録は ID 参照のため触らない） */
  .patch('/api/players/:id', async (c) => {
    const { db } = c.get('deps');
    const id = parseId(c.req.param('id'));
    const { name, nameKey } = nameFrom(await readJsonObject(c));
    const [p] = await withUniqueName(() =>
      db
        .update(players)
        .set({ name, nameKey, updatedAt: sql`now()` })
        .where(eq(players.id, id))
        .returning({ id: players.id, name: players.name }),
    );
    if (!p) throw apiError(404, 'NOT_FOUND');
    const [last] = await db
      .select({ lastPlayedAt: max(matches.playedAt) })
      .from(matchResults)
      .innerJoin(matches, eq(matches.id, matchResults.matchId))
      .where(eq(matchResults.playerId, id));
    return c.json({
      player: { ...p, lastPlayedAt: last?.lastPlayedAt ? new Date(last.lastPlayedAt).toISOString() : null },
    });
  });
