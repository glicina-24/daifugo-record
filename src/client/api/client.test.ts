import { describe, expect, test, vi } from 'vitest';
import { ApiRequestError, createApi } from './client';

/** 失敗した要求のエラーを受け取る */
const caught = (p: Promise<unknown>) => p.then(() => { throw new Error('成功してしまった'); }, (e: ApiRequestError) => e);

function jsonResponse(status: number, body: unknown) {
  return new Response(body === null ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function setup(responses: (() => Response)[], admin = true) {
  const calls: { path: string; init: RequestInit }[] = [];
  const fetchFn = vi.fn(async (path: string | URL | Request, init?: RequestInit) => {
    calls.push({ path: String(path), init: init ?? {} });
    const next = responses.shift();
    if (!next) throw new Error('no response');
    return next();
  });
  const hooks = { onUnauthorized: vi.fn(), requestAdmin: vi.fn(async () => admin) };
  return { api: createApi(hooks, fetchFn as unknown as typeof fetch), calls, hooks };
}

describe('createApi', () => {
  test('更新系には独自ヘッダーと JSON の本文を付ける。GET には付けない', async () => {
    const { api, calls } = setup([() => jsonResponse(200, { ok: 1 }), () => jsonResponse(200, {})]);
    expect(await api.post('/api/x', { a: 1 })).toEqual({ ok: 1 });
    expect(calls[0]?.init.headers).toEqual({ 'X-Requested-With': 'daifugo-record', 'Content-Type': 'application/json' });
    expect(calls[0]?.init.body).toBe('{"a":1}');
    await api.get('/api/y');
    expect(calls[1]?.init.headers).toEqual({});
  });

  test('204 は undefined を返す', async () => {
    const { api } = setup([() => new Response(null, { status: 204 })]);
    expect(await api.delete('/api/x')).toBeUndefined();
  });

  test('400 はエラーの code とメッセージ・項目を持つ例外になる', async () => {
    const { api } = setup([() => jsonResponse(400, { errors: [{ code: 'E-P01', field: 'name', message: '名前を…' }] })]);
    const e = await caught(api.post('/api/players', { name: '' }));
    expect(e).toBeInstanceOf(ApiRequestError);
    expect(e.has('E-P01')).toBe(true);
    expect(e.messageFor('name')).toBe('名前を…');
  });

  test('401 AUTH_REQUIRED なら合言葉入力へ移る。E-A01（合言葉違い）では移らない', async () => {
    const { api, hooks } = setup([
      () => jsonResponse(401, { errors: [{ code: 'AUTH_REQUIRED', message: '' }] }),
      () => jsonResponse(401, { errors: [{ code: 'E-A01', message: '' }] }),
    ]);
    await expect(api.get('/api/home')).rejects.toBeInstanceOf(ApiRequestError);
    expect(hooks.onUnauthorized).toHaveBeenCalledTimes(1);
    await expect(api.post('/api/session', { passphrase: 'x' })).rejects.toBeInstanceOf(ApiRequestError);
    expect(hooks.onUnauthorized).toHaveBeenCalledTimes(1);
  });

  test('403 ADMIN_REQUIRED なら PIN 入力を出し、成功したら同じ要求を1回だけ送り直す（K-51）', async () => {
    const adminRequired = () => jsonResponse(403, { errors: [{ code: 'ADMIN_REQUIRED', message: '' }] });
    const { api, calls, hooks } = setup([adminRequired, () => jsonResponse(200, { saved: true })]);
    expect(await api.put('/api/point-rules/5', { points: [1] })).toEqual({ saved: true });
    expect(hooks.requestAdmin).toHaveBeenCalledTimes(1);
    expect(calls.map((c) => [c.path, c.init.body])).toEqual([
      ['/api/point-rules/5', '{"points":[1]}'],
      ['/api/point-rules/5', '{"points":[1]}'],
    ]);

    // 送り直しても ADMIN_REQUIRED なら、もう PIN は聞かずにエラー
    const again = setup([adminRequired, adminRequired]);
    await expect(again.api.put('/api/x', {})).rejects.toBeInstanceOf(ApiRequestError);
    expect(again.hooks.requestAdmin).toHaveBeenCalledTimes(1);
  });

  test('PIN 入力をやめたら送り直さない', async () => {
    const { api, calls } = setup([() => jsonResponse(403, { errors: [{ code: 'ADMIN_REQUIRED', message: '' }] })], false);
    const e = await caught(api.put('/api/x', {}));
    expect(e.has('ADMIN_REQUIRED')).toBe(true);
    expect(calls).toHaveLength(1);
  });

  test('通信できない → E-X02、JSON でない 500 → E-X01', async () => {
    const { api } = setup([
      () => {
        throw new TypeError('Failed to fetch');
      },
      () => new Response('Internal', { status: 500 }),
    ]);
    expect((await caught(api.get('/api/x'))).has('E-X02')).toBe(true);
    expect((await caught(api.get('/api/x'))).has('E-X01')).toBe(true);
  });
});
