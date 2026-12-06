/** 称号（05 計算ロジック設計書 2章） */
export const TITLES = ['daifugo', 'fugo', 'heimin', 'hinmin', 'daihinmin'] as const;
export type Title = (typeof TITLES)[number];

export const TITLE_LABELS: Record<Title, string> = {
  daifugo: '大富豪',
  fugo: '富豪',
  heimin: '平民',
  hinmin: '貧民',
  daihinmin: '大貧民',
};

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 8;

/**
 * 人数 n・順位 rank の称号（K-25：両端から割り当て、真ん中を平民）。
 * 同順位は順位の数字で決める（K-27）ため、特別な処理はない。
 */
export function titleFor(playerCount: number, rank: number): Title {
  if (rank === 1) return 'daifugo';
  if (rank === playerCount) return 'daihinmin';
  if (playerCount >= 4 && rank === 2) return 'fugo';
  if (playerCount >= 4 && rank === playerCount - 1) return 'hinmin';
  return 'heimin';
}
