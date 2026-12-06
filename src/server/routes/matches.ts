import { and, eq, inArray, sql } from 'drizzle-orm';
import { type Context, Hono } from 'hono';
import { type ValidMatch, validateMatchInput } from '../../shared/validation/match';
import type { Db } from '../db/client';
import { matchResults, matches, players } from '../db/schema';
import { parseDateTime, parseId, readJsonObject, requireArray, requireInteger, requireString } from '../http/body';
import { PG_FOREIGN_KEY_VIOLATION, PG_UNIQUE_VIOLATION, apiError, pgErrorCode, validationError } from '../http/errors';
import { parsePeriodQuery, periodView } from '../http/period';
import { loadMatch, loadMatchesInPeriod, toMatchView } from '../repo/matches';
import { loadPlayers } from '../repo/players';
import { loadPointTable } from '../repo/pointRules';
import type { AppEnv } from '../types';

export const REQUEST_KEY_MAX_LENGTH = 100;

/** 本文の参加者・日時を読み、入力チェック（E-M01, M02, M04, M05）を通す */
function readMatchInput(body: Record<string, unknown>, now: Date): ValidMatch {
  const participants = requireArray(body.participants).map((p) => {
    if (typeof p !== 'object' || p === null) throw apiError(400, 'INVALID_REQUEST');
    const { playerId, rank } = p as Record<string, unknown>;
    return { playerId: requireInteger(playerId), rank: typeof rank === 'number' ? rank : null };
  });
  const result = validateMatchInput({ participants, playedAt: parseDateTime(body.playedAt) }, now);
  if (!result.ok) throw validationError(result.errors);
  return result.value;
}

/** 参加者が全員登録済みか（E-M03） */
async function assertPlayersExist(db: Db, ids: number[]) {
  const found = await db.select({ id: players.id }).from(players).where(inArray(players.id, ids));
  if (found.length !== ids.length) throw apiError(400, 'E-M03', 'participants');
}

async function matchViewResponse(c: Context<AppEnv>, id: number) {
  const { db } = c.get('deps');
  const m = await loadMatch(db, id);
  if (!m) throw apiError(404, 'E-M07');
  const [table, ps] = await Promise.all([loadPointTable(db), loadPlayers(db)]);
  return { match: toMatchView(m, table, new Map(ps.map((p) => [p.id, p.name]))) };
}

async function findByRequestKey(db: Db, key: string) {
  const [m] = await db.select({ id: matches.id }).from(matches).where(eq(matches.requestKey, key));
  return m?.id;
}

export const matchRoutes = new Hono<AppEnv>()
  /** M-04 対戦履歴（新しい順） */
  .get('/api/matches', async (c) => {
    const { db, now } = c.get('deps');
    const period = parsePeriodQuery(c.req.query('period'), c.req.query('date'), now());
    const [ms, table, ps] = await Promise.all([loadMatchesInPeriod(db, period), loadPointTable(db), loadPlayers(db)]);
    const names = new Map(ps.map((p) => [p.id, p.name]));
    return c.json({ period: periodView(period, now()), matches: ms.map((m) => toMatchView(m, table, names)) });
  })
  /** M-05 対戦詳細 */
  .get('/api/matches/:id', async (c) => c.json(await matchViewResponse(c, parseId(c.req.param('id'), 'E-M07'))))
  /** M-01 対戦登録。同じ重複防止キーなら1回目の結果を返す（K-48） */
  .post('/api/matches', async (c) => {
    const { db, now } = c.get('deps');
    const body = await readJsonObject(c);
    const requestKey = requireString(body.requestKey);
    if (requestKey.length < 1 || requestKey.length > REQUEST_KEY_MAX_LENGTH) throw apiError(400, 'INVALID_REQUEST');

    const existing = await findByRequestKey(db, requestKey);
    if (existing !== undefined) return c.json(await matchViewResponse(c, existing), 200);

    const input = readMatchInput(body, now());
    await assertPlayersExist(db, input.participants.map((p) => p.playerId));
    let id: number;
    try {
      id = await db.transaction(async (tx) => {
        const [m] = await tx
          .insert(matches)
          .values({ playedAt: input.playedAt, requestKey })
          .returning({ id: matches.id });
        if (!m) throw new Error('対戦を登録できませんでした');
        await tx.insert(matchResults).values(input.participants.map((p) => ({ matchId: m.id, ...p })));
        return m.id;
      });
    } catch (e) {
      const code = pgErrorCode(e);
      if (code === PG_UNIQUE_VIOLATION) {
        // 同じキーの要求が同時に届いた場合：先に保存された方を返す
        const first = await findByRequestKey(db, requestKey);
        if (first !== undefined) return c.json(await matchViewResponse(c, first), 200);
      }
      if (code === PG_FOREIGN_KEY_VIOLATION) throw apiError(400, 'E-M03', 'participants');
      throw e;
    }
    return c.json(await matchViewResponse(c, id), 201);
  })
  /** M-02 対戦編集（版番号が一致する場合だけ。K-21） */
  .put('/api/matches/:id', async (c) => {
    const { db, now } = c.get('deps');
    const id = parseId(c.req.param('id'), 'E-M07');
    const body = await readJsonObject(c);
    const version = requireInteger(body.version);
    const input = readMatchInput(body, now());
    await assertPlayersExist(db, input.participants.map((p) => p.playerId));

    const updated = await db.transaction(async (tx) => {
      const [m] = await tx
        .update(matches)
        .set({ playedAt: input.playedAt, version: sql`${matches.version} + 1`, updatedAt: sql`now()` })
        .where(and(eq(matches.id, id), eq(matches.version, version)))
        .returning({ id: matches.id });
      if (!m) return false;
      await tx.delete(matchResults).where(eq(matchResults.matchId, id));
      await tx.insert(matchResults).values(input.participants.map((p) => ({ matchId: id, ...p })));
      return true;
    });
    if (!updated) {
      const exists = await loadMatch(db, id);
      throw exists ? apiError(409, 'E-M06') : apiError(404, 'E-M07');
    }
    return c.json(await matchViewResponse(c, id));
  })
  /** M-03 対戦削除（物理削除。参加結果は CASCADE。K-4） */
  .delete('/api/matches/:id', async (c) => {
    const { db } = c.get('deps');
    const id = parseId(c.req.param('id'), 'E-M07');
    const deleted = await db.delete(matches).where(eq(matches.id, id)).returning({ id: matches.id });
    if (deleted.length === 0) throw apiError(404, 'E-M07');
    return c.body(null, 204);
  });
