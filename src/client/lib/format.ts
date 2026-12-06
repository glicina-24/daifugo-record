/** 表示の形式（03 2章「画面の URL」の丸め、06 3章） */
const JST_OFFSET_MS = 9 * 60 * 60 * 1000;
const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];
export const DASH = '－';
const MINUS = '−';
const pad2 = (n: number) => String(n).padStart(2, '0');

/** ポイント：+10、−5、0。null は「－」 */
export function formatPoints(v: number | null | undefined): string {
  if (v === null || v === undefined) return DASH;
  if (v > 0) return `+${v}`;
  if (v < 0) return `${MINUS}${-v}`;
  return '0';
}

/** 率：33.3%（小数第1位） */
export function formatRate(v: number | null | undefined): string {
  if (v === null || v === undefined) return DASH;
  return `${(Math.round(v * 1000) / 10).toFixed(1)}%`;
}

/** 平均順位：2.00（小数第2位） */
export function formatAverage(v: number | null | undefined): string {
  if (v === null || v === undefined) return DASH;
  return (Math.round(v * 100) / 100).toFixed(2);
}

function jst(iso: string) {
  const d = new Date(new Date(iso).getTime() + JST_OFFSET_MS);
  return {
    y: d.getUTCFullYear(),
    mo: pad2(d.getUTCMonth() + 1),
    d: pad2(d.getUTCDate()),
    h: pad2(d.getUTCHours()),
    mi: pad2(d.getUTCMinutes()),
    w: WEEKDAYS[d.getUTCDay()],
  };
}

/** 日本時間の日時：2026/12/06(日) 21:34 */
export function formatDateTime(iso: string): string {
  const t = jst(iso);
  return `${t.y}/${t.mo}/${t.d}(${t.w}) ${t.h}:${t.mi}`;
}

/** 日本時間の短い日時：12/06 21:34 */
export function formatShortDateTime(iso: string): string {
  const t = jst(iso);
  return `${t.mo}/${t.d} ${t.h}:${t.mi}`;
}

/** datetime-local の値（日本時間）にする */
export function toDateTimeLocal(iso: string): string {
  const t = jst(iso);
  return `${t.y}-${t.mo}-${t.d}T${t.h}:${t.mi}`;
}

/** datetime-local の値を日本時間として ISO 文字列にする。読めなければ null（K-10） */
export function fromDateTimeLocal(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(value)) return null;
  const withSeconds = value.length === 16 ? `${value}:00` : value;
  const d = new Date(`${withSeconds}+09:00`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}
