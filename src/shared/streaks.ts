import type { Title } from './titles';

export interface Streak {
  /** 最長の連続回数 */
  max: number;
  /** 最新の対戦から遡って続いている回数 */
  current: number;
}

/**
 * C-04 連続記録（06 4章、K-35）。
 * titles はそのプレイヤーが参加した対戦の称号を (played_at, id) の昇順に並べたもの。
 */
export function streakOf(titles: readonly Title[], target: Title): Streak {
  let max = 0;
  let current = 0;
  for (const t of titles) {
    current = t === target ? current + 1 : 0;
    if (current > max) max = current;
  }
  return { max, current };
}
