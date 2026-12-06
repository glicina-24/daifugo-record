import { describe, expect, test } from 'vitest';
import { ApiError } from './errors';
import { jstDateString, parsePeriodQuery, periodView } from './period';

const NOW = new Date('2026-12-06T12:00:00+09:00');

describe('parsePeriodQuery / periodView（09 1-7）', () => {
  test('省略時は今日を含む月', () => {
    const v = periodView(parsePeriodQuery(undefined, undefined, NOW), NOW);
    expect(v).toMatchObject({ type: 'month', label: '2026年12月', prevDate: '2026-11-01', nextDate: null });
  });

  test('date の日を含む期間と、前後の期間の開始日', () => {
    const v = periodView(parsePeriodQuery('week', '2026-11-25', NOW), NOW);
    expect(v).toMatchObject({ label: '11/23(月)〜11/29(日)', prevDate: '2026-11-16', nextDate: '2026-11-30' });
  });

  test('今日を含む期間は nextDate が null（境界）', () => {
    expect(periodView(parsePeriodQuery('day', '2026-12-06', NOW), NOW).nextDate).toBeNull();
    expect(periodView(parsePeriodQuery('day', '2026-12-05', NOW), NOW).nextDate).toBe('2026-12-06');
  });

  test('累計は前後なし', () => {
    expect(periodView(parsePeriodQuery('all', undefined, NOW), NOW)).toMatchObject({
      label: '累計', start: null, end: null, prevDate: null, nextDate: null,
    });
  });

  test.each([
    ['decade', undefined],
    ['day', '2026-02-30'],
    ['day', '2026/12/06'],
    ['day', '20261206'],
  ])('不正な指定 period=%s date=%s は 400', (period, date) => {
    expect(() => parsePeriodQuery(period, date, NOW)).toThrow(ApiError);
  });

  test('jstDateString は日本時間の日付', () => {
    expect(jstDateString(new Date('2026-12-06T15:00:00Z'))).toBe('2026-12-07');
  });
});
