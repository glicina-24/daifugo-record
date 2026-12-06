import { describe, expect, test } from 'vitest';
import { isValidRankSequence } from '../../shared/validation/match';
import { type RankEntryState, canTie, emptyRankEntry, fromRanks, isComplete, pressTie, ranksOf, tap } from './rankEntry';

const P = [11, 12, 13, 14, 15];

/** 操作の列を順に行う。数字はタップ、'tie' は「同順位」ボタン */
function run(ops: (number | 'tie')[], participants = P): RankEntryState {
  return ops.reduce<RankEntryState>(
    (s, op) => (op === 'tie' ? pressTie(s, participants) : tap(s, op, participants)),
    emptyRankEntry,
  );
}
const ranks = (s: RankEntryState) => ranksOf(s).map((r) => r.rank);

describe('上がった順にタップ（K-16）', () => {
  test('順にタップすると 1,2,3… になり、残り1人は自動で最下位', () => {
    const s3 = run([13, 11, 15]);
    expect(isComplete(s3, 5)).toBe(false);
    const s = run([13, 11, 15, 12]);
    expect(ranksOf(s)).toEqual([
      { playerId: 13, rank: 1 }, { playerId: 11, rank: 2 }, { playerId: 15, rank: 3 },
      { playerId: 12, rank: 4 }, { playerId: 14, rank: 5 },
    ]);
    expect(isComplete(s, 5)).toBe(true);
  });

  test('「同順位」を押してからタップすると直前の人と同順位、次の順位は飛ばす（1,1,3,4,5）', () => {
    expect(ranks(run([11, 'tie', 12, 13, 14]))).toEqual([1, 1, 3, 4, 5]);
  });

  test('3人が同順位（1,2,2,2,5）', () => {
    expect(ranks(run([11, 12, 'tie', 13, 'tie', 14]))).toEqual([1, 2, 2, 2, 5]);
  });

  test('最後から2番目の同順位（1,2,3,3,5）：最後の人の自動入力より前に入れられる', () => {
    expect(ranks(run([11, 12, 13, 'tie', 14]))).toEqual([1, 2, 3, 3, 5]);
  });

  test('最下位の同順位（1,2,3,4,4）：自動で入った最後の人を同順位にする', () => {
    expect(ranks(run([11, 12, 13, 14, 'tie']))).toEqual([1, 2, 3, 4, 4]);
  });

  test('「同順位」をもう一度押すと取り消せる', () => {
    expect(run([11, 'tie']).tieNext).toBe(true);
    expect(run([11, 'tie', 'tie']).tieNext).toBe(false);
    expect(ranks(run([11, 'tie', 'tie', 12]))).toEqual([1, 2]);
  });

  test('まだ誰も入れていないときは押せない。最下位を同順位にした後はもう押せない', () => {
    expect(canTie(emptyRankEntry, P)).toBe(false);
    expect(pressTie(emptyRankEntry, P)).toBe(emptyRankEntry);
    const bottomTied = run([11, 12, 13, 14, 'tie']);
    expect(canTie(bottomTied, P)).toBe(false);
    // 全員を手で入れた（自動ではない）最後の人は同順位にしない
    const manual = fromRanks(P.map((id, i) => ({ playerId: id, rank: i + 1 })));
    expect(canTie(manual, P)).toBe(false);
  });

  test('入っている人をもう一度タップすると取り消す。先頭になった人の同順位は外れる', () => {
    const s = run([11, 'tie', 12, 11]);
    expect(ranksOf(s)).toEqual([{ playerId: 12, rank: 1 }]);
    expect(s.entries[0]?.tied).toBe(false);
  });

  test('取り消すと、自動で入った最下位の人も外れる', () => {
    const s = run([11, 12, 13, 14, 12]);
    expect(s.entries.map((e) => e.playerId)).toEqual([11, 13, 14]);
  });

  test('3人戦：1人目の後、2人目をタップすると最後が自動', () => {
    const s = run([2, 3], [1, 2, 3]);
    expect(ranksOf(s)).toEqual([{ playerId: 2, rank: 1 }, { playerId: 3, rank: 2 }, { playerId: 1, rank: 3 }]);
  });

  test('どの操作の結果も、順位の規則（02 M-01）を満たす', () => {
    for (const ops of [
      [11, 'tie', 12, 'tie', 13, 14, 'tie'],
      [15, 14, 'tie', 13, 12],
      [11, 'tie', 12, 'tie', 13, 'tie', 14, 'tie'],
    ] as (number | 'tie')[][]) {
      const s = run(ops);
      expect(isComplete(s, 5)).toBe(true);
      expect(isValidRankSequence(ranks(s))).toBe(true);
    }
  });

  test('編集モード：保存済みの順位から始めると同じ順位になる', () => {
    const saved = [{ playerId: 5, rank: 4 }, { playerId: 1, rank: 1 }, { playerId: 2, rank: 1 }, { playerId: 3, rank: 3 }, { playerId: 4, rank: 4 }];
    const s = fromRanks(saved);
    expect(ranks(s)).toEqual([1, 1, 3, 4, 4]);
    expect(new Set(ranksOf(s).map((r) => `${r.playerId}:${r.rank}`))).toEqual(new Set(saved.map((r) => `${r.playerId}:${r.rank}`)));
  });
});
