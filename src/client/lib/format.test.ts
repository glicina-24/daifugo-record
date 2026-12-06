import { afterEach, describe, expect, test, vi } from 'vitest';
import {
  formatAverage,
  formatDateTime,
  formatPoints,
  formatRate,
  formatShortDateTime,
  fromDateTimeLocal,
  toDateTimeLocal,
} from './format';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('表示の形式', () => {
  test('ポイントは符号付き、null は「－」', () => {
    expect([formatPoints(10), formatPoints(-5), formatPoints(0), formatPoints(null)]).toEqual(['+10', '−5', '0', '－']);
  });

  test('率は小数第1位の %（四捨五入）', () => {
    expect(formatRate(1 / 3)).toBe('33.3%');
    expect(formatRate(0.0005)).toBe('0.1%');
    expect(formatRate(0.00049)).toBe('0.0%');
    expect(formatRate(1)).toBe('100.0%');
    expect(formatRate(null)).toBe('－');
  });

  test('平均順位は小数第2位', () => {
    expect([formatAverage(2), formatAverage(7 / 3), formatAverage(null)]).toEqual(['2.00', '2.33', '－']);
  });

  test('日時は日本時間で表示する（UTC 15:00 ＝ JST 翌日 0:00）', () => {
    expect(formatDateTime('2026-12-06T15:00:00.000Z')).toBe('2026/12/07(月) 00:00');
    expect(formatShortDateTime('2026-12-06T12:34:00.000Z')).toBe('12/06 21:34');
  });
});

describe('datetime-local との変換（K-10）', () => {
  test('日本時間の値にし、戻すと同じ日時になる', () => {
    expect(toDateTimeLocal('2026-12-06T12:34:00.000Z')).toBe('2026-12-06T21:34');
    expect(fromDateTimeLocal('2026-12-06T21:34')).toBe('2026-12-06T12:34:00.000Z');
    expect(fromDateTimeLocal('2026-12-07T00:00:30')).toBe('2026-12-06T15:00:30.000Z');
  });

  test('読めない値は null', () => {
    expect(fromDateTimeLocal('')).toBeNull();
    expect(fromDateTimeLocal('2026-12-06')).toBeNull();
    expect(fromDateTimeLocal('2026-13-06T10:00')).toBeNull();
  });
});
