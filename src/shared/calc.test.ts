import { describe, expect, test } from 'vitest';
import { calcMatchResults } from './calc';
import { initialPointTable } from './pointRules';
import { TITLE_LABELS } from './titles';

const table = initialPointTable();

/** 順位の並びから入力を作る（プレイヤーIDは 1 から順） */
function run(ranks: number[], pt = table) {
  const results = calcMatchResults(
    ranks.map((rank, i) => ({ playerId: i + 1, rank })),
    pt,
  );
  return results.map((r) => [TITLE_LABELS[r.title], r.points]);
}

describe('calcMatchResults（C-01）', () => {
  test('U-L01 3人：1,2,3', () => {
    expect(run([1, 2, 3])).toEqual([['大富豪', 10], ['平民', 0], ['大貧民', -10]]);
  });

  test('U-L02 4人：1,2,3,4', () => {
    expect(run([1, 2, 3, 4])).toEqual([['大富豪', 10], ['富豪', 5], ['貧民', -5], ['大貧民', -10]]);
  });

  test('U-L03 5人：1,2,3,4,5', () => {
    expect(run([1, 2, 3, 4, 5])).toEqual([
      ['大富豪', 10], ['富豪', 5], ['平民', 0], ['貧民', -5], ['大貧民', -10],
    ]);
  });

  test.each([
    [6, [['大富豪', 10], ['富豪', 5], ['平民', 0], ['平民', 0], ['貧民', -5], ['大貧民', -10]]],
    [7, [['大富豪', 10], ['富豪', 5], ['平民', 0], ['平民', 0], ['平民', 0], ['貧民', -5], ['大貧民', -10]]],
    [8, [['大富豪', 10], ['富豪', 5], ['平民', 0], ['平民', 0], ['平民', 0], ['平民', 0], ['貧民', -5], ['大貧民', -10]]],
  ])('U-L04 %i人：1〜n', (n, expected) => {
    expect(run(Array.from({ length: n }, (_, i) => i + 1))).toEqual(expected);
  });

  test('U-L05 5人：1,1,3,4,5（同率1位は2人とも大富豪+10）', () => {
    expect(run([1, 1, 3, 4, 5])).toEqual([
      ['大富豪', 10], ['大富豪', 10], ['平民', 0], ['貧民', -5], ['大貧民', -10],
    ]);
  });

  test('U-L06 5人：1,2,3,4,4（大貧民なし）', () => {
    expect(run([1, 2, 3, 4, 4])).toEqual([
      ['大富豪', 10], ['富豪', 5], ['平民', 0], ['貧民', -5], ['貧民', -5],
    ]);
  });

  test('U-L07 5人：1,2,2,2,5', () => {
    expect(run([1, 2, 2, 2, 5])).toEqual([
      ['大富豪', 10], ['富豪', 5], ['富豪', 5], ['富豪', 5], ['大貧民', -10],
    ]);
  });

  test('U-L08 3人：1,1,3', () => {
    expect(run([1, 1, 3])).toEqual([['大富豪', 10], ['大富豪', 10], ['大貧民', -10]]);
  });

  test('U-L09 配点を変更すると同じ順位で新しい配点が返る', () => {
    const changed = { ...table, 5: [20, 10, 0, -10, -20] };
    expect(run([1, 2, 3, 4, 5], changed).map((r) => r[1])).toEqual([20, 10, 0, -10, -20]);
  });

  test('U-L10 同じ入力には同じ結果を返す', () => {
    const input = [{ playerId: 5, rank: 2 }, { playerId: 3, rank: 1 }, { playerId: 9, rank: 3 }];
    expect(calcMatchResults(input, table)).toEqual(calcMatchResults(input, table));
  });

  test('順位の昇順、同順位内はプレイヤーIDの昇順で返す', () => {
    const input = [
      { playerId: 9, rank: 3 }, { playerId: 7, rank: 1 }, { playerId: 2, rank: 1 },
    ];
    expect(calcMatchResults(input, table).map((r) => r.playerId)).toEqual([2, 7, 9]);
  });
});
