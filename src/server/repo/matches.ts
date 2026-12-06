import { and, desc, eq, gte, inArray, lt, type SQL } from 'drizzle-orm';
import { calcMatchResults } from '../../shared/calc';
import type { Period } from '../../shared/period';
import type { PointTable } from '../../shared/pointRules';
import type { MatchRecord } from '../../shared/stats';
import type { Db } from '../db/client';
import { matchResults, matches } from '../db/schema';

export interface StoredMatch extends MatchRecord {
  version: number;
}

/** 対戦を参加結果つきで読む。並びは (played_at, id) の降順（新しい順） */
async function loadMatchesWhere(db: Db, where: SQL | undefined, limit?: number): Promise<StoredMatch[]> {
  const base = db
    .select({ id: matches.id, playedAt: matches.playedAt, version: matches.version })
    .from(matches)
    .where(where)
    .orderBy(desc(matches.playedAt), desc(matches.id));
  const rows = limit === undefined ? await base : await base.limit(limit);
  if (rows.length === 0) return [];
  const results = await db
    .select()
    .from(matchResults)
    .where(inArray(matchResults.matchId, rows.map((r) => r.id)));
  const byMatch = new Map<number, { playerId: number; rank: number }[]>();
  for (const r of results) {
    const list = byMatch.get(r.matchId) ?? [];
    list.push({ playerId: r.playerId, rank: r.rank });
    byMatch.set(r.matchId, list);
  }
  return rows.map((m) => ({ ...m, results: byMatch.get(m.id) ?? [] }));
}

/** 期間内の対戦（新しい順） */
export function loadMatchesInPeriod(db: Db, period: Period): Promise<StoredMatch[]> {
  const conds: SQL[] = [];
  if (period.start) conds.push(gte(matches.playedAt, period.start));
  if (period.end) conds.push(lt(matches.playedAt, period.end));
  return loadMatchesWhere(db, conds.length > 0 ? and(...conds) : undefined);
}

/** 最近の対戦（新しい順に limit 件） */
export function loadRecentMatches(db: Db, limit: number): Promise<StoredMatch[]> {
  return loadMatchesWhere(db, undefined, limit);
}

export async function loadMatch(db: Db, id: number): Promise<StoredMatch | undefined> {
  const [m] = await loadMatchesWhere(db, eq(matches.id, id));
  return m;
}

/** 対戦の表現 MatchView（09 3-3） */
export function toMatchView(m: StoredMatch, pointTable: PointTable, names: ReadonlyMap<number, string>) {
  return {
    id: m.id,
    playedAt: m.playedAt.toISOString(),
    version: m.version,
    playerCount: m.results.length,
    results: calcMatchResults(m.results, pointTable).map((r) => ({
      playerId: r.playerId,
      name: names.get(r.playerId) ?? '',
      rank: r.rank,
      title: r.title,
      points: r.points,
    })),
  };
}

export type MatchView = ReturnType<typeof toMatchView>;
