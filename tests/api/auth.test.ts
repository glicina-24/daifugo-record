import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { initializeDatabase } from '../../src/server/db/init';
import { ADMIN_TTL_MS, SESSION_TTL_MS } from '../../src/server/http/session';
import { TEST_PASSPHRASE, TEST_PIN, type TestEnv, codes, createTestEnv } from '../helpers/testApp';

let env: TestEnv;
beforeEach(async () => {
  env = await createTestEnv();
});
afterEach(async () => {
  await env.close();
});

describe('合言葉での入場（A-01）', () => {
  test('正しい合言葉で入場でき、GET /api/session が使える', async () => {
    const c = await env.client().login();
    const r = await c.get('/api/session');
    expect(r.status).toBe(200);
    expect(r.json).toEqual({ admin: false, adminExpiresAt: null });
  });

  test('Cookie は HttpOnly・SameSite=Lax・90日', async () => {
    const r = await env.client().post('/api/session', { passphrase: TEST_PASSPHRASE });
    const sc = r.headers.getSetCookie().join(';');
    expect(sc).toContain('HttpOnly');
    expect(sc).toContain('SameSite=Lax');
    expect(sc).toContain(`Max-Age=${SESSION_TTL_MS / 1000}`);
  });

  test('本番では Cookie に Secure を付ける', async () => {
    env.restart({ secureCookie: true });
    const r = await env.client().post('/api/session', { passphrase: TEST_PASSPHRASE });
    expect(r.headers.getSetCookie().join(';')).toContain('Secure');
  });

  test('I-A01 Cookie なしで API を呼ぶと 401', async () => {
    const r = await env.client().get('/api/players');
    expect(r.status).toBe(401);
    expect(codes(r.json)).toEqual(['AUTH_REQUIRED']);
  });

  test('違う合言葉は 401 E-A01', async () => {
    const r = await env.client().post('/api/session', { passphrase: 'wrong-pass' });
    expect(r.status).toBe(401);
    expect(codes(r.json)).toEqual(['E-A01']);
    expect(r.json.errors[0].message).toBe('合言葉が違います');
  });

  test('I-A06 改ざんした Cookie は 401', async () => {
    const c = await env.client().login();
    const [value, sig] = (c.cookie as string).split('.');
    const payload = JSON.parse(decodeURIComponent(value as string));
    c.cookie = `${encodeURIComponent(JSON.stringify({ ...payload, pv: 99 }))}.${sig}`;
    expect((await c.get('/api/session')).status).toBe(401);
  });

  test('入場は90日で切れるが、アクセスするたびに延長される（K-42）', async () => {
    const c = await env.client().login();
    env.clock.advance(SESSION_TTL_MS - 1000);
    expect((await c.get('/api/session')).status).toBe(200); // ここで延長
    env.clock.advance(SESSION_TTL_MS - 1000);
    expect((await c.get('/api/session')).status).toBe(200);
    env.clock.advance(SESSION_TTL_MS);
    expect((await c.get('/api/session')).status).toBe(401);
  });
});

describe('管理者（A-02, A-03）', () => {
  test('正しい PIN で管理者になり、解除できる', async () => {
    const c = await env.client().loginAdmin();
    const r = await c.get('/api/session');
    expect(r.json.admin).toBe(true);
    expect(r.json.adminExpiresAt).toBe(new Date(env.clock.t + ADMIN_TTL_MS).toISOString());
    expect((await c.delete('/api/admin/session')).status).toBe(204);
    expect((await c.get('/api/session')).json.admin).toBe(false);
  });

  test('違う PIN は 403 E-A04', async () => {
    const c = await env.client().login();
    const r = await c.post('/api/admin/session', { pin: '9999' });
    expect(r.status).toBe(403);
    expect(codes(r.json)).toEqual(['E-A04']);
  });

  test('入場していなければ PIN を受け付けない（401）', async () => {
    expect((await env.client().post('/api/admin/session', { pin: TEST_PIN })).status).toBe(401);
  });

  test('I-A04 PIN 入力から30分で管理者状態が切れる（29分59秒は有効）', async () => {
    const c = await env.client().loginAdmin();
    const body = { passphrase: 'abcd', confirmation: 'xyz' }; // 管理者 API（入力の誤りで止まる）
    env.clock.advance(ADMIN_TTL_MS - 1000);
    expect((await c.put('/api/admin/passphrase', body)).status).toBe(400);
    env.clock.advance(1000);
    const r = await c.put('/api/admin/passphrase', body);
    expect(r.status).toBe(403);
    expect(codes(r.json)).toEqual(['ADMIN_REQUIRED']);
    expect((await c.get('/api/session')).status).toBe(200); // 入場はそのまま
  });

  test('I-A03 ADMIN_PIN を変えて再起動すると管理者状態は無効、入場はそのまま（K-44）', async () => {
    const c = await env.client().loginAdmin();
    env.restart({ adminPin: '5678' });
    const r = await c.get('/api/session');
    expect(r.status).toBe(200);
    expect(r.json.admin).toBe(false);
    expect((await c.post('/api/admin/session', { pin: TEST_PIN })).status).toBe(403);
    expect((await c.post('/api/admin/session', { pin: '5678' })).status).toBe(204);
  });
});

describe('合言葉変更（A-04）', () => {
  test('I-A02 変更すると、変更した本人を含め全員の Cookie が 401 になり、新しい合言葉で入れる', async () => {
    const admin = await env.client().loginAdmin();
    const other = await env.client('198.51.100.2').login();
    const r = await admin.put('/api/admin/passphrase', { passphrase: 'new-pass', confirmation: 'new-pass' });
    expect(r.status).toBe(204);
    expect(admin.cookie).toBeUndefined(); // 応答で Cookie が消される
    expect((await other.get('/api/session')).status).toBe(401);
    expect((await env.client().post('/api/session', { passphrase: TEST_PASSPHRASE })).status).toBe(401);
    await admin.login('new-pass');
    expect((await admin.get('/api/session')).status).toBe(200);
  });

  test('入力の誤りは 400（E-A02, E-A03）', async () => {
    const c = await env.client().loginAdmin();
    expect(codes((await c.put('/api/admin/passphrase', { passphrase: 'abc', confirmation: 'abc' })).json)).toEqual([
      'E-A02',
    ]);
    expect(codes((await c.put('/api/admin/passphrase', { passphrase: 'abcd', confirmation: 'abce' })).json)).toEqual([
      'E-A03',
    ]);
  });

  test('一般の利用者は変更できない（403）', async () => {
    const c = await env.client().login();
    const r = await c.put('/api/admin/passphrase', { passphrase: 'new-pass', confirmation: 'new-pass' });
    expect(r.status).toBe(403);
    expect(codes(r.json)).toEqual(['ADMIN_REQUIRED']);
  });

  test('I-A07 RESET_PASSPHRASE で起動すると、既存の Cookie は 401', async () => {
    const c = await env.client().login();
    await initializeDatabase(env.testDb.db, { resetPassphrase: 'reset-pass' });
    env.restart();
    expect((await c.get('/api/session')).status).toBe(401);
    await c.login('reset-pass');
    expect((await c.get('/api/session')).status).toBe(200);
  });
});

describe('総当たり対策（K-45）', () => {
  test('I-A05 合言葉を10回続けて間違えると11回目は 429、15分後に受け付ける', async () => {
    const c = env.client();
    for (let i = 0; i < 10; i++) {
      expect((await c.post('/api/session', { passphrase: 'wrong' })).status).toBe(401);
    }
    const locked = await c.post('/api/session', { passphrase: TEST_PASSPHRASE });
    expect(locked.status).toBe(429);
    expect(codes(locked.json)).toEqual(['E-A05']);
    expect((await env.client('198.51.100.9').post('/api/session', { passphrase: TEST_PASSPHRASE })).status).toBe(204);
    env.clock.advance(15 * 60 * 1000);
    expect((await c.post('/api/session', { passphrase: TEST_PASSPHRASE })).status).toBe(204);
  });

  test('PIN も10回続けて間違えると 429', async () => {
    const c = await env.client().login();
    for (let i = 0; i < 10; i++) await c.post('/api/admin/session', { pin: '0000' });
    expect((await c.post('/api/admin/session', { pin: TEST_PIN })).status).toBe(429);
  });
});

describe('CSRF 対策（07 2-3）', () => {
  test('独自ヘッダーのない更新要求は 403 CSRF_REJECTED', async () => {
    const c = env.client();
    const r = await c.request('POST', '/api/session', { passphrase: TEST_PASSPHRASE }, { 'X-Requested-With': '' });
    expect(r.status).toBe(403);
    expect(codes(r.json)).toEqual(['CSRF_REJECTED']);
  });

  test('JSON 以外の本文は 403 CSRF_REJECTED', async () => {
    const c = env.client();
    const r = await c.request('POST', '/api/session', 'passphrase=x', { 'Content-Type': 'application/x-www-form-urlencoded' });
    expect(r.status).toBe(403);
  });

  test('JSON として読めない本文は 400 INVALID_REQUEST', async () => {
    const r = await env.app.request('/api/session', {
      method: 'POST',
      headers: { 'X-Requested-With': 'daifugo-record', 'Content-Type': 'application/json' },
      body: '{',
    });
    expect(r.status).toBe(400);
  });
});
