import { cleanup, configure, render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router';
import { afterEach, vi } from 'vitest';
import { App, routes } from '../../src/client/App';
import { COOKIE_NAME } from '../../src/server/http/session';
import { type TestEnv, createTestEnv } from './testApp';

/**
 * 画面テスト用：本物の API（createApp＋テスト用 DB）につないで画面を描画する（08 4章、K-62）。
 * 画面の fetch はアプリへ直接渡し、Cookie はここで覚える（ブラウザ1台分）。
 * API の時計は実時間にする（画面は端末の現在時刻を使うため）。
 */
export async function setupUi() {
  const env: TestEnv = await createTestEnv();
  env.clock.set(new Date());
  const jar = { cookie: undefined as string | undefined };

  const fetchToApp = async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const req = new Request(new URL(String(input), 'http://localhost'), init);
    // happy-dom はブラウザと同じく、コンストラクタに渡した Cookie を捨てる。作った後に付ける
    if (jar.cookie) req.headers.set('Cookie', `${COOKIE_NAME}=${jar.cookie}`);
    const res = await env.app.fetch(req);
    for (const sc of res.headers.getSetCookie()) {
      const [pair, ...attrs] = sc.split(';');
      const [name, ...rest] = (pair ?? '').split('=');
      if (name !== COOKIE_NAME) continue;
      const expired = attrs.some((a) => a.trim().toLowerCase() === 'max-age=0');
      jar.cookie = expired ? undefined : rest.join('=');
    }
    return res;
  };
  vi.stubGlobal('fetch', fetchToApp);

  return {
    env,
    jar,
    /** path を開いた状態で画面を描画する */
    open(path: string) {
      const router = createMemoryRouter(routes, { initialEntries: [path] });
      const user = userEvent.setup();
      const view = render(<App router={router} />);
      return { router, user, ...view };
    },
    /** API で入場しておく（画面の操作を省く） */
    async login() {
      const client = env.client();
      await client.login();
      jar.cookie = client.cookie;
      return client;
    },
    async loginAdmin() {
      const client = env.client();
      await client.loginAdmin();
      jar.cookie = client.cookie;
      return client;
    },
  };
}

export type Ui = Awaited<ReturnType<typeof setupUi>>;

// API（合言葉の照合・テスト用 DB）の応答を待つため、画面の表示待ちを長めにする
configure({ asyncUtilTimeout: 5000 });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
