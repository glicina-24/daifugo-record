import { type RankInput, calcMatchResults } from './calc';
import { type Period, isInPeriod } from './period';
import type { PointTable } from './pointRules';
import { streakOf } from './streaks';
import { TITLES, type Title } from './titles';

/** 集計の入力：保存済みの対戦1件（基礎データ） */
export interface MatchRecord {
  id: number;
  playedAt: Date;
  results: readonly RankInput[];
}

/** C-03 プレイヤー1人の期間内の成績（06 3章）。率・平均は対戦数0なら null（表示は「－」） */
export interface PlayerStats {
  playerId: number;
  matchCount: number;
  totalPoints: number;
  titleCounts: Record<Title, number>;
  titleRates: Record<Title, number | null>;
  averageRank: number | null;
  winCount: number;
  daifugoRate: number | null;
  daihinminRate: number | null;
  maxDaifugoStreak: number;
  maxDaihinminStreak: number;
  currentDaifugoStreak: number;
  currentDaihinminStreak: number;
}

/** 期間内の対戦を (played_at, id) の昇順で返す */
export function matchesInPeriod(matches: readonly MatchRecord[], period: Period): MatchRecord[] {
  return matches
    .filter((m) => isInPeriod(period, m.playedAt))
    .sort((a, b) => a.playedAt.getTime() - b.playedAt.getTime() || a.id - b.id);
}

function emptyTitleCounts(): Record<Title, number> {
  return Object.fromEntries(TITLES.map((t) => [t, 0])) as Record<Title, number>;
}

/**
 * C-03 成績集計（C-04 連続記録を含む）。
 * playerIds の全員分を返す（0戦の人も含む。【要件】全登録プレイヤーを表示）。
 * 称号・点数は C-01 と同じコードで求める（K-40）。
 */
export function computePlayerStats(
  playerIds: readonly number[],
  matches: readonly MatchRecord[],
  pointTable: PointTable,
  period: Period,
): PlayerStats[] {
  const acc = new Map<number, { points: number; rankSum: number; wins: number; titles: Title[] }>();
  for (const id of playerIds) acc.set(id, { points: 0, rankSum: 0, wins: 0, titles: [] });

  for (const m of matchesInPeriod(matches, period)) {
    for (const r of calcMatchResults(m.results, pointTable)) {
      const a = acc.get(r.playerId);
      if (!a) continue;
      a.points += r.points;
      a.rankSum += r.rank;
      if (r.rank === 1) a.wins++; // 優勝＝順位1位（同率1位を含む。K-9）
      a.titles.push(r.title);
    }
  }

  return playerIds.map((playerId) => {
    const a = acc.get(playerId) as { points: number; rankSum: number; wins: number; titles: Title[] };
    const n = a.titles.length;
    const titleCounts = emptyTitleCounts();
    for (const t of a.titles) titleCounts[t]++;
    const rate = (count: number) => (n === 0 ? null : count / n);
    const daifugo = streakOf(a.titles, 'daifugo');
    const daihinmin = streakOf(a.titles, 'daihinmin');
    return {
      playerId,
      matchCount: n,
      totalPoints: a.points,
      titleCounts,
      titleRates: Object.fromEntries(TITLES.map((t) => [t, rate(titleCounts[t])])) as Record<Title, number | null>,
      averageRank: n === 0 ? null : a.rankSum / n, // 人数補正なし（K-33）
      winCount: a.wins,
      daifugoRate: rate(titleCounts.daifugo), // 人数補正なし（K-34）
      daihinminRate: rate(titleCounts.daihinmin),
      maxDaifugoStreak: daifugo.max,
      maxDaihinminStreak: daihinmin.max,
      currentDaifugoStreak: daifugo.current,
      currentDaihinminStreak: daihinmin.current,
    };
  });
}

/** 期間別サマリ（06 3-1、K-41） */
export function periodSummary(
  matches: readonly MatchRecord[],
  period: Period,
): { matchCount: number; playerCount: number } {
  const inPeriod = matchesInPeriod(matches, period);
  const players = new Set(inPeriod.flatMap((m) => m.results.map((r) => r.playerId)));
  return { matchCount: inPeriod.length, playerCount: players.size };
}
