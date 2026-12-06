import { MAX_PLAYERS, MIN_PLAYERS, type Title, titleFor } from './titles';

/** 人数ごとの配点。points[i] が (i+1) 位の点数 */
export type PointTable = Record<number, readonly number[]>;

/** 初期配点の基準：称号ごとの点数（K-26） */
export const INITIAL_POINTS_BY_TITLE: Record<Title, number> = {
  daifugo: 10,
  fugo: 5,
  heimin: 0,
  hinmin: -5,
  daihinmin: -10,
};

/** 3〜8人すべての初期配点（K-26, K-30） */
export function initialPointTable(): PointTable {
  const table: Record<number, number[]> = {};
  for (let n = MIN_PLAYERS; n <= MAX_PLAYERS; n++) {
    table[n] = Array.from({ length: n }, (_, i) => INITIAL_POINTS_BY_TITLE[titleFor(n, i + 1)]);
  }
  return table;
}
