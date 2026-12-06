import { describe, expect, test } from 'vitest';
import { periodSearch, readPeriod, withPeriod } from './periodQuery';

describe('periodQuery', () => {
  test('URL から期間を読む', () => {
    expect(readPeriod(new URLSearchParams('period=week&date=2026-12-01'))).toEqual({ period: 'week', date: '2026-12-01' });
  });

  test('省略時・不正な値は undefined（API の既定値＝今月になる）', () => {
    expect(readPeriod(new URLSearchParams(''))).toEqual({});
    expect(readPeriod(new URLSearchParams('period=decade&date=12/01'))).toEqual({});
  });

  test('期間を引き継いだ URL を作る', () => {
    expect(withPeriod('/players/3', { period: 'month', date: '2026-11-01' })).toBe('/players/3?period=month&date=2026-11-01');
    expect(withPeriod('/rankings', {}, { metric: 'winCount' })).toBe('/rankings?metric=winCount');
    expect(withPeriod('/matches', {})).toBe('/matches');
    expect(periodSearch({ period: 'all' })).toBe('period=all');
  });
});
