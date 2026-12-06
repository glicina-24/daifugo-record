import type { PlayerStats } from './stats';

/** ランキングの指標と並び順（06 5-1、K-37） */
export const RANKING_METRICS = {
  totalPoints: { label: '総合ポイント', order: 'desc' },
  daifugoRate: { label: '大富豪率', order: 'desc' },
  daihinminRate: { label: '大貧民率', order: 'desc' },
  winCount: { label: '優勝回数', order: 'desc' },
  averageRank: { label: '平均順位', order: 'asc' },
  maxDaifugoStreak: { label: '最長連続大富豪', order: 'desc' },
} as const satisfies Record<string, { label: string; order: 'asc' | 'desc' }>;

export type RankingMetric = keyof typeof RANKING_METRICS;

export interface RankingInput {
  playerId: number;
  name: string;
  matchCount: number;
  /** 指標の値（丸める前）。対戦数0なら使わない */
  value: number | null;
}

export interface RankingRow extends RankingInput {
  /** 順位。対戦数0の人は null（「－」表示。K-39） */
  rank: number | null;
}

const compareName = (a: string, b: string) => a.localeCompare(b, 'ja');

/**
 * C-05 ランキング順位付け（06 5章）。
 * 同じ値は同じ順位にして次を飛ばす（K-38）。同順位内は対戦数の多い順 → 名前の順。
 * 対戦数0の人は順位なしで最下部（K-39）。
 */
export function rankPlayers(rows: readonly RankingInput[], order: 'asc' | 'desc'): RankingRow[] {
  const ranked = rows.filter((r) => r.matchCount > 0 && r.value !== null);
  const unranked = rows.filter((r) => !(r.matchCount > 0 && r.value !== null));
  const sign = order === 'asc' ? 1 : -1;

  ranked.sort(
    (a, b) =>
      sign * ((a.value as number) - (b.value as number)) ||
      b.matchCount - a.matchCount ||
      compareName(a.name, b.name),
  );

  const result: RankingRow[] = [];
  ranked.forEach((r, i) => {
    const prev = result[i - 1];
    const rank = prev && prev.value === r.value ? (prev.rank as number) : i + 1;
    result.push({ ...r, rank });
  });
  unranked.sort((a, b) => compareName(a.name, b.name));
  for (const r of unranked) result.push({ ...r, rank: null });
  return result;
}

/** 成績（C-03）から指標を選んでランキングにする。0戦の人の値は null（「－」表示。K-39） */
export function rankByMetric(
  stats: readonly PlayerStats[],
  names: ReadonlyMap<number, string>,
  metric: RankingMetric,
): RankingRow[] {
  return rankPlayers(
    stats.map((s) => ({
      playerId: s.playerId,
      name: names.get(s.playerId) ?? '',
      matchCount: s.matchCount,
      value: s.matchCount === 0 ? null : s[metric],
    })),
    RANKING_METRICS[metric].order,
  );
}
