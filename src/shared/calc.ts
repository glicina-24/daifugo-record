import type { PointTable } from './pointRules';
import { type Title, titleFor } from './titles';

export interface RankInput {
  playerId: number;
  rank: number;
}

export interface RankResult extends RankInput {
  title: Title;
  points: number;
}

/**
 * C-01 称号・ポイント算出（05 6章）。
 * 入力は検証済み（人数3〜8、順位の規則を満たす）であること。
 * 同順位の人には、その順位の配点をそのまま与える（K-28）。
 */
export function calcMatchResults(results: readonly RankInput[], pointTable: PointTable): RankResult[] {
  const n = results.length;
  const points = pointTable[n];
  if (!points || points.length !== n) {
    throw new Error(`${n}人の配点がありません`);
  }
  return results
    .map((r) => {
      const p = points[r.rank - 1];
      if (p === undefined) throw new Error(`順位 ${r.rank} の配点がありません`);
      return { playerId: r.playerId, rank: r.rank, title: titleFor(n, r.rank), points: p };
    })
    .sort((a, b) => a.rank - b.rank || a.playerId - b.playerId);
}
