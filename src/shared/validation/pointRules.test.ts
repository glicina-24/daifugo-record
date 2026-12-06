import { describe, expect, test } from 'vitest';
import { validatePointRules } from './pointRules';

function codes(n: number, points: (number | null)[]) {
  const r = validatePointRules(n, points);
  return r.ok ? [] : r.errors.map((e) => e.code);
}

describe('validatePointRules', () => {
  test('U-V15 +10,0,0,0,−10 は正常（同点は可）', () => {
    expect(codes(5, [10, 0, 0, 0, -10])).toEqual([]);
  });

  test.each([[-101], [101], [1.5]])('U-V13 %d を含むと E-S01', (v) => {
    expect(codes(3, [100, 0, v].sort((a, b) => b - a))).toContain('E-S01');
  });

  test('−100・+100 は正常（境界）', () => {
    expect(codes(3, [100, 0, -100])).toEqual([]);
  });

  test('U-V14 +10,+5,+6,−5,−10 は E-S03（逆転）', () => {
    expect(codes(5, [10, 5, 6, -5, -10])).toEqual(['E-S03']);
  });

  test('順位の数が人数と合わない・未入力がある場合は E-S02', () => {
    expect(codes(5, [10, 5, 0, -5])).toEqual(['E-S02']);
    expect(codes(5, [10, 5, null, -5, -10])).toEqual(['E-S02']);
  });

  test('人数が3〜8でなければ E-S02', () => {
    expect(codes(2, [10, -10])).toEqual(['E-S02']);
    expect(codes(9, Array.from({ length: 9 }, () => 0))).toEqual(['E-S02']);
  });
});
