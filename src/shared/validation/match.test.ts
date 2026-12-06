import { describe, expect, test } from 'vitest';
import { type MatchInput, validateMatchInput } from './match';

const NOW = new Date('2026-12-06T12:00:00+09:00');

function input(ranks: (number | null)[], playedAt: Date | null = NOW): MatchInput {
  return { participants: ranks.map((rank, i) => ({ playerId: i + 1, rank })), playedAt };
}

function codes(i: MatchInput) {
  const r = validateMatchInput(i, NOW);
  return r.ok ? [] : r.errors.map((e) => e.code);
}

describe('validateMatchInput', () => {
  test('U-V01 5人：1,1,3,4,5 は正常', () => {
    const r = validateMatchInput(input([1, 1, 3, 4, 5]), NOW);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.participants.map((p) => p.rank)).toEqual([1, 1, 3, 4, 5]);
  });

  test('順位の入力順がばらばらでも正常', () => {
    expect(codes(input([3, 1, 5, 1, 4]))).toEqual([]);
  });

  test('U-V02 5人：1,1,2,3,4 は E-M04（同順位の次を飛ばしていない）', () => {
    expect(codes(input([1, 1, 2, 3, 4]))).toEqual(['E-M04']);
  });

  test('U-V03 5人：2,3,4,5,6 は E-M04（1位がいない・人数超え）', () => {
    expect(codes(input([2, 3, 4, 5, 6]))).toEqual(['E-M04']);
  });

  test('U-V04 5人：1,2,3,4,(なし) は E-M04', () => {
    expect(codes(input([1, 2, 3, 4, null]))).toEqual(['E-M04']);
  });

  test('順位が整数でなければ E-M04', () => {
    expect(codes(input([1, 2, 3, 4, 4.5]))).toEqual(['E-M04']);
  });

  test('全員同順位は通常の規則どおり正常（K-29）', () => {
    expect(codes(input([1, 1, 1]))).toEqual([]);
  });

  test.each([[2], [9]])('U-V05 %i人は E-M01', (n) => {
    expect(codes(input(Array.from({ length: n }, (_, i) => i + 1)))).toEqual(['E-M01']);
  });

  test.each([[3], [8]])('U-V06 %i人は正常（境界）', (n) => {
    expect(codes(input(Array.from({ length: n }, (_, i) => i + 1)))).toEqual([]);
  });

  test('U-V07 同じIDが2回は E-M02', () => {
    const i: MatchInput = {
      participants: [
        { playerId: 1, rank: 1 }, { playerId: 2, rank: 2 }, { playerId: 1, rank: 3 },
      ],
      playedAt: NOW,
    };
    expect(codes(i)).toEqual(['E-M02']);
  });

  test('U-V08 現在＋4分は正常、＋5分ちょうども正常、＋6分は E-M05（K-47）', () => {
    const plus = (m: number) => new Date(NOW.getTime() + m * 60_000);
    expect(codes(input([1, 2, 3], plus(4)))).toEqual([]);
    expect(codes(input([1, 2, 3], plus(5)))).toEqual([]);
    expect(codes(input([1, 2, 3], plus(6)))).toEqual(['E-M05']);
  });

  test('日時なし・不正な日時は E-M05', () => {
    expect(codes(input([1, 2, 3], null))).toEqual(['E-M05']);
    expect(codes(input([1, 2, 3], new Date('invalid')))).toEqual(['E-M05']);
  });

  test('2000/01/01 0:00（日本時間）は正常、その1秒前は E-M05', () => {
    expect(codes(input([1, 2, 3], new Date('2000-01-01T00:00:00+09:00')))).toEqual([]);
    expect(codes(input([1, 2, 3], new Date('1999-12-31T23:59:59+09:00')))).toEqual(['E-M05']);
  });

  test('複数の誤りはまとめて返す', () => {
    expect(codes(input([1, 1, 2], null))).toEqual(['E-M04', 'E-M05']);
  });
});
