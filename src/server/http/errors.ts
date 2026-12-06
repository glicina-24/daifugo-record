import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { ERROR_MESSAGES, type ErrorCode, type FieldError } from '../../shared/validation/errors';

/** API 専用のエラーコード（09 1-6） */
export const API_ERROR_MESSAGES = {
  AUTH_REQUIRED: '合言葉を入力してください',
  ADMIN_REQUIRED: '管理者PINを入力してください',
  CSRF_REJECTED: '不正な要求です。画面を再読み込みしてください',
  INVALID_REQUEST: '要求の形式が正しくありません。画面を再読み込みしてください',
  NOT_FOUND: '見つかりませんでした',
} as const;

export type ApiErrorCode = ErrorCode | keyof typeof API_ERROR_MESSAGES;

export interface ApiFieldError {
  code: ApiErrorCode;
  field?: string;
}

/** 処理を中断して、決まった形のエラー応答を返すための例外 */
export class ApiError extends Error {
  constructor(
    readonly status: ContentfulStatusCode,
    readonly errors: ApiFieldError[],
  ) {
    super(errors.map((e) => e.code).join(','));
  }
}

export function apiError(status: ContentfulStatusCode, code: ApiErrorCode, field?: string): ApiError {
  return new ApiError(status, [field === undefined ? { code } : { code, field }]);
}

/** 入力チェックの結果（共通コード）を 400 のエラーにする */
export function validationError(errors: FieldError[], status: ContentfulStatusCode = 400): ApiError {
  return new ApiError(status, errors);
}

export function messageOf(code: ApiErrorCode): string {
  return code in ERROR_MESSAGES
    ? ERROR_MESSAGES[code as ErrorCode]
    : API_ERROR_MESSAGES[code as keyof typeof API_ERROR_MESSAGES];
}

/** エラー応答の本文（09 1-6） */
export function errorBody(errors: ApiFieldError[]) {
  return { errors: errors.map((e) => ({ ...e, message: messageOf(e.code) })) };
}

/** drizzle が包んだ PostgreSQL のエラーコード */
export function pgErrorCode(e: unknown): string | undefined {
  const err = e as { code?: unknown; cause?: { code?: unknown } };
  const code = err?.cause?.code ?? err?.code;
  return typeof code === 'string' ? code : undefined;
}
export const PG_UNIQUE_VIOLATION = '23505';
export const PG_FOREIGN_KEY_VIOLATION = '23503';
