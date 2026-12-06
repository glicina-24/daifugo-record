import { describe, expect, test } from 'vitest';
import { periodOf } from './period';
import { initialPointTable } from './pointRules';
import { type RankingInput, rankByMetric, rankPlayers } from './ranking';
import { computePlayerStats } from './stats';

const row = (name: string, value: number | null, matchCount = 1, playerId = 0): RankingInput => ({
  playerId,
  name,
  matchCount,
  value,
});
const view = (rows: ReturnType<typeof rankPlayers>) => rows.map((r) => [r.name, r.rank]);

describe('rankPlayers（C-05）', () => {
  test('U-K01 ポイント 40,15,15,0 は順位 1,2,2,4（K-38）', () => {
    const rows = [row('A', 15), row('B', 0), row('C', 40), row('D', 15)];
    expect(view(rankPlayers(rows, 'desc'))).toEqual([['C', 1], ['A', 2], ['D', 2], ['B', 4]]);
  });

  test('U-K02 同点なら対戦数の多い人が上（順位は同じ）', () => {
    const rows = [row('A', 10, 2), row('B', 10, 5)];
    expect(view(rankPlayers(rows, 'desc'))).toEqual([['B', 1], ['A', 1]]);
  });

  test('U-K03 同点・同対戦数なら名前の順', () => {
    const rows = [row('さとう', 10, 3), row('あべ', 10, 3), row('かとう', 10, 3)];
    expect(view(rankPlayers(rows, 'desc')).map((r) => r[0])).toEqual(['あべ', 'かとう', 'さとう']);
  });

  test('U-K04 0戦の人は順位なしで最下部（K-39）', () => {
    const rows = [row('Z', null, 0), row('A', -30, 4), row('B', null, 0)];
    expect(view(rankPlayers(rows, 'desc'))).toEqual([['A', 1], ['B', null], ['Z', null]]);
  });

  test('U-K05 平均順位は小さい順', () => {
    const rows = [row('A', 2.5), row('B', 1.75), row('C', 3)];
    expect(view(rankPlayers(rows, 'asc'))).toEqual([['B', 1], ['A', 2], ['C', 3]]);
  });

  test('U-K07 丸めると同じ値（33.33% と 33.34%）でも丸める前の値で順位を付ける', () => {
    const rows = [row('A', 0.3333), row('B', 0.3334)];
    expect(view(rankPlayers(rows, 'desc'))).toEqual([['B', 1], ['A', 2]]);
  });

  test('空の一覧は空', () => {
    expect(rankPlayers([], 'desc')).toEqual([]);
  });
});

describe('rankByMetric', () => {
  const table = initialPointTable();
  const at = new Date('2026-12-01T10:00:00+09:00');
  // プレイヤー1〜3。1 は大貧民2回、2 は大貧民1回、3 は0回、4 は0戦
  const matches = [
    { id: 1, playedAt: at, results: [{ playerId: 1, rank: 3 }, { playerId: 2, rank: 1 }, { playerId: 3, rank: 2 }] },
    { id: 2, playedAt: at, results: [{ playerId: 1, rank: 3 }, { playerId: 2, rank: 2 }, { playerId: 3, rank: 1 }] },
    { id: 3, playedAt: at, results: [{ playerId: 1, rank: 1 }, { playerId: 2, rank: 3 }, { playerId: 3, rank: 2 }] },
  ];
  const stats = computePlayerStats([1, 2, 3, 4], matches, table, periodOf('all', at));
  const names = new Map([[1, 'A'], [2, 'B'], [3, 'C'], [4, 'D']]);

  test('U-K06 大貧民率は高い順（K-37）', () => {
    expect(view(rankByMetric(stats, names, 'daihinminRate'))).toEqual([
      ['A', 1], ['B', 2], ['C', 3], ['D', null],
    ]);
  });

  test('総合ポイントは大きい順', () => {
    // A: -10-10+10=-10, B: 10+0-10=0, C: 0+10+0=10
    expect(view(rankByMetric(stats, names, 'totalPoints'))).toEqual([
      ['C', 1], ['B', 2], ['A', 3], ['D', null],
    ]);
  });

  test('0戦の人は値も null（「－」表示。K-39）', () => {
    for (const metric of ['totalPoints', 'winCount', 'maxDaifugoStreak'] as const) {
      expect(rankByMetric(stats, names, metric).find((r) => r.name === 'D')).toMatchObject({ value: null, rank: null });
    }
  });

  test('優勝回数は全員1回で同順位、名前の順', () => {
    expect(view(rankByMetric(stats, names, 'winCount'))).toEqual([
      ['A', 1], ['B', 1], ['C', 1], ['D', null],
    ]);
  });
});
