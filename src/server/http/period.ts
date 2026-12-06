import { PERIOD_TYPES, type Period, type PeriodType, hasNextPeriod, periodLabel, periodOf, shiftPeriod, toJstParts } from '../../shared/period';
import { apiError } from './errors';

const pad2 = (n: number) => String(n).padStart(2, '0');

/** 日時の日本時間の日付 `YYYY-MM-DD` */
export function jstDateString(d: Date): string {
  const p = toJstParts(d);
  return `${p.year}-${pad2(p.month)}-${pad2(p.day)}`;
}

/** `YYYY-MM-DD`（日本時間）をその日の正午の Date にする。存在しない日付は null */
function parseJstDate(s: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  const d = new Date(`${s}T12:00:00+09:00`);
  if (Number.isNaN(d.getTime()) || jstDateString(d) !== s) return null;
  return d;
}

/** 期間のクエリ（09 1-7）を読む。省略時は今月・今日。誤りは 400 INVALID_REQUEST */
export function parsePeriodQuery(
  period: string | undefined,
  date: string | undefined,
  now: Date,
  defaultType: PeriodType = 'month',
): Period {
  const type = period ?? defaultType;
  if (!(PERIOD_TYPES as readonly string[]).includes(type)) throw apiError(400, 'INVALID_REQUEST', 'period');
  const at = date === undefined ? now : parseJstDate(date);
  if (at === null) throw apiError(400, 'INVALID_REQUEST', 'date');
  return periodOf(type as PeriodType, at);
}

/** 応答の period オブジェクト（09 1-7） */
export function periodView(period: Period, now: Date) {
  const isAll = period.start === null;
  return {
    type: period.type,
    label: periodLabel(period),
    start: period.start?.toISOString() ?? null,
    end: period.end?.toISOString() ?? null,
    prevDate: isAll ? null : jstDateString(shiftPeriod(period, -1).start as Date),
    nextDate: hasNextPeriod(period, now) ? jstDateString(shiftPeriod(period, 1).start as Date) : null,
  };
}
