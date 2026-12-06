import { type App, createApp } from '../../src/server/app';
import { initializeDatabase } from '../../src/server/db/init';
import { CSRF_HEADER, CSRF_HEADER_VALUE } from '../../src/server/http/csrf';
import { RateLimiter } from '../../src/server/http/rateLimit';
import { COOKIE_NAME } from '../../src/server/http/session';
import type { AppDeps } from '../../src/server/types';
import { type TestDb, createTestDb } from './testDb';

export const TEST_PASSPHRASE = 'test-pass';
export const TEST_PIN = '1234';
export const TEST_SECRET = 'test-secret-test-secret-test-secret';

/** 進められる時計 */
export class TestClock {
  constructor(public t = new Date('2026-12-06T12:00:00+09:00').getTime()) {}
  now = () => new Date(this.t);
  advance(ms: number) {
    this.t += ms;
  }
  set(d: Date) {
    this.t = d.getTime();
  }
}

/** Cookie を覚えて要求を送るクライアント（ブラウザ1台分） */
export class TestClient {
  cookie: string | undefined;

  constructor(
    private readonly env: TestEnv,
    public ip = '203.0.113.1',
  ) {}

  async request(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
    const h: Record<string, string> = { 'X-Forwarded-For': this.ip, ...headers };
    if (method !== 'GET') h[CSRF_HEADER] ??= CSRF_HEADER_VALUE;
    if (body !== undefined) h['Content-Type'] ??= 'application/json';
    const req = new Request(new URL(path, 'http://localhost'), {
      method,
      headers: h,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    // 画面テスト（happy-dom）の Request はコンストラクタに渡した Cookie を捨てるため、作った後に付ける
    if (this.cookie !== undefined) req.headers.set('Cookie', `${COOKIE_NAME}=${this.cookie}`);
    const res = await this.env.app.fetch(req);
    this.takeCookie(res);
    const text = await res.text();
    const json: any = text === '' ? null : JSON.parse(text);
    return { status: res.status, json, headers: res.headers };
  }

  private takeCookie(res: Response) {
    for (const sc of res.headers.getSetCookie()) {
      const [pair, ...attrs] = sc.split(';');
      const [name, ...rest] = (pair ?? '').split('=');
      if (name !== COOKIE_NAME) continue;
      const value = rest.join('=');
      const expired = attrs.some((a) => a.trim().toLowerCase() === 'max-age=0');
      this.cookie = expired || value === '' ? undefined : value;
    }
  }

  get = (path: string) => this.request('GET', path);
  post = (path: string, body?: unknown) => this.request('POST', path, body);
  put = (path: string, body?: unknown) => this.request('PUT', path, body);
  patch = (path: string, body?: unknown) => this.request('PATCH', path, body);
  delete = (path: string) => this.request('DELETE', path);

  /** 合言葉で入場する */
  async login(passphrase = TEST_PASSPHRASE) {
    const r = await this.post('/api/session', { passphrase });
    if (r.status !== 204) throw new Error(`入場できませんでした: ${r.status}`);
    return this;
  }

  /** 入場して管理者になる */
  async loginAdmin() {
    await this.login();
    const r = await this.post('/api/admin/session', { pin: TEST_PIN });
    if (r.status !== 204) throw new Error(`管理者になれませんでした: ${r.status}`);
    return this;
  }
}

export interface TestEnv {
  testDb: TestDb;
  clock: TestClock;
  app: App;
  deps: AppDeps;
  client: (ip?: string) => TestClient;
  /** 同じ DB で設定を変えてアプリを作り直す（再起動の代わり） */
  restart: (overrides?: Partial<AppDeps>) => void;
  close: () => Promise<void>;
}

/** テスト用 DB を初期投入してアプリを作る */
export async function createTestEnv(): Promise<TestEnv> {
  const testDb = await createTestDb();
  await initializeDatabase(testDb.db, { initialPassphrase: TEST_PASSPHRASE });
  const clock = new TestClock();
  const env = {} as TestEnv;
  const deps: AppDeps = {
    db: testDb.db,
    sessionSecret: TEST_SECRET,
    adminPin: TEST_PIN,
    secureCookie: false,
    now: clock.now,
    rateLimiter: new RateLimiter(clock.now),
    failureDelayMs: 0,
  };
  Object.assign(env, {
    testDb,
    clock,
    deps,
    app: createApp(deps),
    client: (ip?: string) => new TestClient(env, ip),
    restart: (overrides: Partial<AppDeps> = {}) => {
      env.deps = { ...env.deps, ...overrides, rateLimiter: new RateLimiter(clock.now) };
      env.app = createApp(env.deps);
    },
    close: () => testDb.close(),
  });
  return env;
}

/** エラー応答のコード一覧 */
export function codes(json: { errors?: { code: string }[] } | null): string[] {
  return json?.errors?.map((e) => e.code) ?? [];
}
