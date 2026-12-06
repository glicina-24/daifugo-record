import { describe, expect, test } from 'vitest';
import { periodOf } from './period';
import { initialPointTable } from './pointRules';
import { type MatchRecord, computePlayerStats, periodSummary } from './stats';

const table = initialPointTable();
const ALL = periodOf('all', new Date());
const jst = (s: string) => new Date(`${s}+09:00`);

let nextId = 1;
/** 対戦を作る。ranks[i] はプレイヤー (i+1) の順位。null は不参加 */
function match(playedAt: string, ranks: (number | null)[], id = nextId++): MatchRecord {
  return {
    id,
    playedAt: jst(playedAt),
    results: ranks.flatMap((rank, i) => (rank === null ? [] : [{ playerId: i + 1, rank }])),
  };
}

function statsOf(playerId: number, matches: MatchRecord[], period = ALL) {
  const s = computePlayerStats([playerId], matches, table, period)[0];
  if (!s) throw new Error('no stats');
  return s;
}

describe('computePlayerStats（C-03）', () => {
  test('U-S01 対戦0件：対戦数0、率・平均順位は null', () => {
    const s = statsOf(1, []);
    expect(s.matchCount).toBe(0);
    expect(s.totalPoints).toBe(0);
    expect(s.averageRank).toBeNull();
    expect(s.daifugoRate).toBeNull();
    expect(s.daihinminRate).toBeNull();
    expect(s.titleRates.heimin).toBeNull();
  });

  test('U-S02 順位 1,3,2 の3戦（5人戦）：平均順位 2、優勝1回、ポイント合計', () => {
    const ms = [
      match('2026-12-01T10:00:00', [1, 2, 3, 4, 5]),
      match('2026-12-02T10:00:00', [3, 1, 2, 4, 5]),
      match('2026-12-03T10:00:00', [2, 1, 3, 4, 5]),
    ];
    const s = statsOf(1, ms);
    expect(s.matchCount).toBe(3);
    expect(s.averageRank).toBe(2);
    expect(s.winCount).toBe(1);
    expect(s.totalPoints).toBe(10 + 0 + 5);
    expect(s.titleCounts).toEqual({ daifugo: 1, fugo: 1, heimin: 1, hinmin: 0, daihinmin: 0 });
    expect(s.titleRates.daifugo).toBeCloseTo(1 / 3);
  });

  test('U-S03 同率1位は優勝回数・大富豪回数の両方に数える（K-9）', () => {
    const s = statsOf(2, [match('2026-12-01T10:00:00', [1, 1, 3, 4, 5])]);
    expect(s.winCount).toBe(1);
    expect(s.titleCounts.daifugo).toBe(1);
  });

  test('U-S04 3人戦で大富豪1回・8人戦で大富豪0回は大富豪率50%（人数補正なし。K-34）', () => {
    const ms = [
      match('2026-12-01T10:00:00', [1, 2, 3]),
      match('2026-12-02T10:00:00', [2, 1, 3, 4, 5, 6, 7, 8]),
    ];
    expect(statsOf(1, ms).daifugoRate).toBe(0.5);
  });

  test('U-S05 最下位が同順位（1,2,3,4,4）の4位は貧民として数える', () => {
    const s = statsOf(5, [match('2026-12-01T10:00:00', [1, 2, 3, 4, 4])]);
    expect(s.titleCounts.daihinmin).toBe(0);
    expect(s.titleCounts.hinmin).toBe(1);
    expect(s.daihinminRate).toBe(0);
  });

  test('U-S06 期間外の対戦は数えない', () => {
    const ms = [
      match('2026-11-30T23:59:59', [1, 2, 3]),
      match('2026-12-01T00:00:00', [3, 2, 1]),
    ];
    const s = statsOf(1, ms, periodOf('month', jst('2026-12-15T00:00:00')));
    expect(s.matchCount).toBe(1);
    expect(s.totalPoints).toBe(-10);
  });

  test('配点を変えると過去の対戦のポイントも変わる（K-2）', () => {
    const ms = [match('2026-12-01T10:00:00', [1, 2, 3])];
    const s = computePlayerStats([1], ms, { ...table, 3: [30, 0, -30] }, ALL)[0];
    expect(s?.totalPoints).toBe(30);
  });

  test('全プレイヤーを指定した順で返す（0戦の人も含む）', () => {
    const ms = [match('2026-12-01T10:00:00', [1, 2, 3])];
    const all = computePlayerStats([3, 9, 1], ms, table, ALL);
    expect(all.map((s) => [s.playerId, s.matchCount])).toEqual([[3, 1], [9, 0], [1, 1]]);
  });
});

describe('連続記録の集計（C-04）', () => {
  test('U-R02 同率1位を含む大富豪3回は最長3', () => {
    const ms = [
      match('2026-12-01T10:00:00', [1, 2, 3]),
      match('2026-12-01T11:00:00', [1, 1, 3]),
      match('2026-12-01T12:00:00', [1, 3, 2]),
    ];
    expect(statsOf(1, ms).maxDaifugoStreak).toBe(3);
  });

  test('U-R03 不参加の対戦を間に挟んでも連続は途切れない（K-35）', () => {
    const ms = [
      match('2026-12-01T10:00:00', [1, 2, 3, null]),
      match('2026-12-01T11:00:00', [null, 1, 2, 3]),
      match('2026-12-01T12:00:00', [1, 2, 3, null]),
    ];
    const s = statsOf(1, ms);
    expect(s.maxDaifugoStreak).toBe(2);
    expect(s.currentDaifugoStreak).toBe(2);
  });

  test('U-R04 同じ日時の対戦は id の順に並べる（入力の並びに関係なく）', () => {
    // id 順：10（大富豪）→ 11（平民）→ 12（大富豪）。id 順なら最長1・現在1
    const ms = [
      match('2026-12-01T10:00:00', [1, 2, 3], 12),
      match('2026-12-01T10:00:00', [1, 2, 3], 10),
      match('2026-12-01T10:00:00', [2, 1, 3], 11),
    ];
    const s = statsOf(1, ms);
    expect(s.maxDaifugoStreak).toBe(1);
    expect(s.currentDaifugoStreak).toBe(1);
  });

  test('U-R05 11/30・12/1 の連続大富豪は、12月で見ると最長1（K-36）', () => {
    const ms = [
      match('2026-11-30T22:00:00', [1, 2, 3]),
      match('2026-12-01T22:00:00', [1, 2, 3]),
    ];
    expect(statsOf(1, ms, periodOf('month', jst('2026-12-10T00:00:00'))).maxDaifugoStreak).toBe(1);
    expect(statsOf(1, ms).maxDaifugoStreak).toBe(2);
  });

  test('U-R06 大貧民の連続も数える', () => {
    const ms = [
      match('2026-12-01T10:00:00', [3, 2, 1]),
      match('2026-12-01T11:00:00', [3, 1, 2]),
    ];
    const s = statsOf(1, ms);
    expect(s.maxDaihinminStreak).toBe(2);
    expect(s.currentDaihinminStreak).toBe(2);
  });
});

describe('periodSummary（K-41）', () => {
  test('期間内の対戦数と参加人数', () => {
    const ms = [
      match('2026-12-06T10:00:00', [1, 2, 3, null]),
      match('2026-12-06T11:00:00', [null, 1, 2, 3]),
      match('2026-12-05T11:00:00', [1, 2, 3, 4, 5]),
    ];
    expect(periodSummary(ms, periodOf('day', jst('2026-12-06T12:00:00')))).toEqual({ matchCount: 2, playerCount: 4 });
    expect(periodSummary([], ALL)).toEqual({ matchCount: 0, playerCount: 0 });
  });
});
