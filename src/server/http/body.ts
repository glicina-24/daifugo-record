import type { Context } from 'hono';
import { apiError } from './errors';

/** 要求本文を JSON のオブジェクトとして読む。読めなければ 400 INVALID_REQUEST */
export async function readJsonObject(c: Context): Promise<Record<string, unknown>> {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    throw apiError(400, 'INVALID_REQUEST');
  }
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw apiError(400, 'INVALID_REQUEST');
  }
  return body as Record<string, unknown>;
}

export function requireString(v: unknown): string {
  if (typeof v !== 'string') throw apiError(400, 'INVALID_REQUEST');
  return v;
}

export function requireInteger(v: unknown): number {
  if (typeof v !== 'number' || !Number.isInteger(v)) throw apiError(400, 'INVALID_REQUEST');
  return v;
}

export function requireArray(v: unknown): unknown[] {
  if (!Array.isArray(v)) throw apiError(400, 'INVALID_REQUEST');
  return v;
}

/** URL の ID（正の整数）。違えば 404 */
export function parseId(raw: string, notFound: Parameters<typeof apiError>[1] = 'NOT_FOUND'): number {
  if (!/^[1-9][0-9]{0,15}$/.test(raw)) throw apiError(404, notFound);
  return Number(raw);
}

/** ISO 8601 の日時文字列。読めなければ null（入力チェックで E-M05 にする） */
export function parseDateTime(v: unknown): Date | null {
  if (typeof v !== 'string') return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}
