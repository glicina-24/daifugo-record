import { describe, expect, test } from 'vitest';
import { hasNextPeriod, isInPeriod, periodLabel, periodOf, shiftPeriod } from './period';

const jst = (s: string) => new Date(`${s}+09:00`);
const label = (type: Parameters<typeof periodOf>[0], s: string) => periodLabel(periodOf(type, jst(s)));

describe('periodOf / periodLabel（C-02）', () => {
  test('U-P01 2026/12/06 23:59:59 は 12/6', () => {
    expect(label('day', '2026-12-06T23:59:59')).toBe('2026/12/06(日)');
  });

  test('U-P02 2026/12/07 00:00:00 は 12/7（境界は翌日側。K-32）', () => {
    expect(label('day', '2026-12-07T00:00:00')).toBe('2026/12/07(月)');
  });

  test('U-P03 12/06(日) 23:59 と 12/07(月) 00:00 は週が分かれる（月曜始まり）', () => {
    expect(label('week', '2026-12-06T23:59:00')).toBe('11/30(月)〜12/6(日)');
    expect(label('week', '2026-12-07T00:00:00')).toBe('12/7(月)〜12/13(日)');
  });

  test('U-P04 12/31 23:59 と 1/1 0:00 は月・年が分かれ、週は同じ', () => {
    const a = '2026-12-31T23:59:00';
    const b = '2027-01-01T00:00:00';
    expect([label('month', a), label('month', b)]).toEqual(['2026年12月', '2027年1月']);
    expect([label('year', a), label('year', b)]).toEqual(['2026年', '2027年']);
    expect(label('week', a)).toBe('12/28(月)〜1/3(日)');
    expect(label('week', b)).toBe('12/28(月)〜1/3(日)');
  });

  test('U-P05 UTC 2026/12/06 15:00（＝JST 12/07 0:00）は 12/7', () => {
    expect(periodLabel(periodOf('day', new Date('2026-12-06T15:00:00Z')))).toBe('2026/12/07(月)');
  });

  test('U-P06 うるう年 2028/02/29 は 2028年2月、月末は 3/1 0:00', () => {
    const p = periodOf('month', jst('2028-02-29T12:00:00'));
    expect(periodLabel(p)).toBe('2028年2月');
    expect(p.end).toEqual(jst('2028-03-01T00:00:00'));
  });

  test('範囲は日本時間の境界を UTC にした半開区間', () => {
    const p = periodOf('day', jst('2026-12-06T10:00:00'));
    expect(p.start?.toISOString()).toBe('2026-12-05T15:00:00.000Z');
    expect(p.end?.toISOString()).toBe('2026-12-06T15:00:00.000Z');
    expect(isInPeriod(p, p.start as Date)).toBe(true);
    expect(isInPeriod(p, p.end as Date)).toBe(false);
  });

  test('累計は制限なし', () => {
    const p = periodOf('all', jst('2026-12-06T10:00:00'));
    expect(p).toEqual({ type: 'all', start: null, end: null });
    expect(periodLabel(p)).toBe('累計');
    expect(isInPeriod(p, new Date(0))).toBe(true);
  });
});

describe('shiftPeriod / hasNextPeriod', () => {
  test('前後の期間へ移動する（年・月・週・日の境界をまたぐ）', () => {
    expect(periodLabel(shiftPeriod(periodOf('day', jst('2027-01-01T05:00:00')), -1))).toBe('2026/12/31(木)');
    expect(periodLabel(shiftPeriod(periodOf('week', jst('2026-12-30T05:00:00')), 1))).toBe('1/4(月)〜1/10(日)');
    expect(periodLabel(shiftPeriod(periodOf('month', jst('2026-01-15T05:00:00')), -1))).toBe('2025年12月');
    expect(periodLabel(shiftPeriod(periodOf('year', jst('2026-06-01T05:00:00')), 1))).toBe('2027年');
  });

  test('今日を含む期間より先へは進めない', () => {
    const now = jst('2026-12-06T10:00:00');
    expect(hasNextPeriod(periodOf('day', now), now)).toBe(false);
    expect(hasNextPeriod(shiftPeriod(periodOf('day', now), -1), now)).toBe(true);
    expect(hasNextPeriod(periodOf('all', now), now)).toBe(false);
  });
});
