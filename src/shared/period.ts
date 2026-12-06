/**
 * C-02 期間判定（06 集計・ランキング設計書 2章）。
 * すべて日本時間（UTC+9 固定、夏時間なし）の半開区間 [start, end)。日付の変わり目は 0:00（K-32）。
 */
export const PERIOD_TYPES = ['day', 'week', 'month', 'year', 'all'] as const;
export type PeriodType = (typeof PERIOD_TYPES)[number];

export interface Period {
  type: PeriodType;
  /** 開始（含む）。累計は null */
  start: Date | null;
  /** 終了（含まない）。累計は null */
  end: Date | null;
}

const JST_OFFSET_MS = 9 * 60 * 60 * 1000;
const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];

interface JstParts {
  year: number;
  /** 1〜12 */
  month: number;
  day: number;
  /** 0=日曜 〜 6=土曜 */
  weekday: number;
}

/** 日時の日本時間での年月日・曜日 */
export function toJstParts(date: Date): JstParts {
  const d = new Date(date.getTime() + JST_OFFSET_MS);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), weekday: d.getUTCDay() };
}

/** 日本時間の y/m/d 0:00 を表す Date（月日のはみ出しは Date.UTC が繰り上げる） */
function jstMidnight(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month - 1, day) - JST_OFFSET_MS);
}

/** 日時 at を含む期間 */
export function periodOf(type: PeriodType, at: Date): Period {
  const { year, month, day, weekday } = toJstParts(at);
  switch (type) {
    case 'day':
      return { type, start: jstMidnight(year, month, day), end: jstMidnight(year, month, day + 1) };
    case 'week': {
      const offset = (weekday + 6) % 7; // 月曜からの日数
      return {
        type,
        start: jstMidnight(year, month, day - offset),
        end: jstMidnight(year, month, day - offset + 7),
      };
    }
    case 'month':
      return { type, start: jstMidnight(year, month, 1), end: jstMidnight(year, month + 1, 1) };
    case 'year':
      return { type, start: jstMidnight(year, 1, 1), end: jstMidnight(year + 1, 1, 1) };
    case 'all':
      return { type, start: null, end: null };
  }
}

/** 前後の期間へ移動する（delta = −1 で前、+1 で次）。累計はそのまま */
export function shiftPeriod(period: Period, delta: number): Period {
  if (period.start === null) return period;
  const { year, month, day } = toJstParts(period.start);
  switch (period.type) {
    case 'day':
      return periodOf('day', jstMidnight(year, month, day + delta));
    case 'week':
      return periodOf('week', jstMidnight(year, month, day + 7 * delta));
    case 'month':
      return periodOf('month', jstMidnight(year, month + delta, 1));
    case 'year':
      return periodOf('year', jstMidnight(year + delta, 1, 1));
    case 'all':
      return period;
  }
}

/** 次の期間へ進めるか（今日を含む期間より先へは進めない。06 2-3） */
export function hasNextPeriod(period: Period, now: Date): boolean {
  return period.end !== null && period.end.getTime() <= now.getTime();
}

/** 日時が期間内か */
export function isInPeriod(period: Period, at: Date): boolean {
  const t = at.getTime();
  return (period.start === null || t >= period.start.getTime()) && (period.end === null || t < period.end.getTime());
}

const pad2 = (n: number) => String(n).padStart(2, '0');

/** 期間の表記（06 2-3） */
export function periodLabel(period: Period): string {
  if (period.start === null || period.end === null) return '累計';
  const s = toJstParts(period.start);
  switch (period.type) {
    case 'day':
      return `${s.year}/${pad2(s.month)}/${pad2(s.day)}(${WEEKDAYS[s.weekday]})`;
    case 'week': {
      const e = toJstParts(new Date(period.end.getTime() - 1));
      return `${s.month}/${s.day}(${WEEKDAYS[s.weekday]})〜${e.month}/${e.day}(${WEEKDAYS[e.weekday]})`;
    }
    case 'month':
      return `${s.year}年${s.month}月`;
    case 'year':
      return `${s.year}年`;
    case 'all':
      return '累計';
  }
}
