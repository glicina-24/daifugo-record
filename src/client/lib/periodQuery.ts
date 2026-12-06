import { PERIOD_TYPES, type PeriodType } from '../../shared/period';

/** 画面の URL の期間（03 2章「画面の URL」）。省略・不正な値は undefined（API 側の既定値になる） */
export interface PeriodParams {
  period?: PeriodType;
  date?: string;
}

export function readPeriod(params: URLSearchParams): PeriodParams {
  const result: PeriodParams = {};
  const period = params.get('period');
  if (period !== null && (PERIOD_TYPES as readonly string[]).includes(period)) result.period = period as PeriodType;
  const date = params.get('date');
  if (date !== null && /^\d{4}-\d{2}-\d{2}$/.test(date)) result.date = date;
  return result;
}

/** API・画面の URL に付けるクエリ（先頭の ? なし） */
export function periodSearch(p: PeriodParams, extra: Record<string, string | undefined> = {}): string {
  const q = new URLSearchParams();
  if (p.period) q.set('period', p.period);
  if (p.date) q.set('date', p.date);
  for (const [k, v] of Object.entries(extra)) if (v !== undefined) q.set(k, v);
  return q.toString();
}

/** パスに期間を付ける（画面を移るときに期間を引き継ぐ。03 方針5） */
export function withPeriod(path: string, p: PeriodParams, extra: Record<string, string | undefined> = {}): string {
  const q = periodSearch(p, extra);
  return q === '' ? path : `${path}?${q}`;
}
