import { CSRF_HEADER, CSRF_HEADER_VALUE } from '../../shared/csrf';
import { ERROR_MESSAGES } from '../../shared/validation/errors';
import type { ApiErrorItem } from './types';

/** API がエラーを返した（または通信できなかった） */
export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    readonly errors: ApiErrorItem[],
  ) {
    super(errors.map((e) => e.message).join(' '));
  }

  has(code: string): boolean {
    return this.errors.some((e) => e.code === code);
  }

  /** 項目のエラーメッセージ（なければ undefined） */
  messageFor(field: string): string | undefined {
    return this.errors.find((e) => e.field === field)?.message;
  }
}

export interface ApiHooks {
  /** 未入場・期限切れ（401 AUTH_REQUIRED）のとき：合言葉入力へ移る */
  onUnauthorized: () => void;
  /** 管理者状態が必要（403 ADMIN_REQUIRED）のとき：PIN 入力を出し、成功したら true */
  requestAdmin: () => Promise<boolean>;
}

const networkError = () =>
  new ApiRequestError(0, [{ code: 'E-X02', message: ERROR_MESSAGES['E-X02'] }]);
const serverError = (status: number) =>
  new ApiRequestError(status, [{ code: 'E-X01', message: ERROR_MESSAGES['E-X01'] }]);

/**
 * API の呼び出し口（03 3-2、07 4章）。
 * - 更新系には CSRF 対策のヘッダーを付ける（09 1-4）
 * - 401 AUTH_REQUIRED なら合言葉入力へ移る
 * - 403 ADMIN_REQUIRED なら PIN 入力を出し、成功したら同じ要求を1回だけ送り直す（K-51）
 */
export function createApi(hooks: ApiHooks, fetchFn: typeof fetch = (...a) => fetch(...a)) {
  async function request<T>(method: string, path: string, body?: unknown, retry = true): Promise<T> {
    const headers: Record<string, string> = {};
    if (method !== 'GET') headers[CSRF_HEADER] = CSRF_HEADER_VALUE;
    if (body !== undefined) headers['Content-Type'] = 'application/json';

    let res: Response;
    try {
      res = await fetchFn(path, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        credentials: 'same-origin',
      });
    } catch {
      throw networkError();
    }

    if (res.status === 204) return undefined as T;
    let json: unknown;
    try {
      json = await res.json();
    } catch {
      throw serverError(res.status);
    }
    if (res.ok) return json as T;

    const errors = (json as { errors?: ApiErrorItem[] })?.errors;
    const error = Array.isArray(errors) && errors.length > 0 ? new ApiRequestError(res.status, errors) : serverError(res.status);
    if (res.status === 401 && error.has('AUTH_REQUIRED')) {
      hooks.onUnauthorized();
    } else if (res.status === 403 && error.has('ADMIN_REQUIRED') && retry) {
      if (await hooks.requestAdmin()) return request<T>(method, path, body, false);
    }
    throw error;
  }

  return {
    get: <T>(path: string) => request<T>('GET', path),
    post: <T>(path: string, body?: unknown) => request<T>('POST', path, body),
    put: <T>(path: string, body?: unknown) => request<T>('PUT', path, body),
    patch: <T>(path: string, body?: unknown) => request<T>('PATCH', path, body),
    delete: <T>(path: string) => request<T>('DELETE', path),
  };
}

export type Api = ReturnType<typeof createApi>;
