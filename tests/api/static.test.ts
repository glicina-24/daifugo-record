import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { type TestEnv, createTestEnv } from '../helpers/testApp';

let dir: string;
let env: TestEnv;

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'client-'));
  await mkdir(join(dir, 'assets'));
  await writeFile(join(dir, 'index.html'), '<!doctype html><div id="root"></div>');
  await writeFile(join(dir, 'assets', 'app-abc.js'), 'console.log(1)');
  await writeFile(join(dir, '..', 'secret.txt'), 'secret');
});
afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
  await rm(join(dir, '..', 'secret.txt'), { force: true });
});
beforeEach(async () => {
  env = await createTestEnv();
  env.restart({ clientDir: dir });
});
afterEach(async () => {
  await env.close();
});

describe('画面ファイルの配信（01 6-2）', () => {
  test('ファイルがあれば返す。/assets/ は長くキャッシュさせる', async () => {
    const r = await env.app.request('/assets/app-abc.js');
    expect(r.status).toBe(200);
    expect(r.headers.get('Content-Type')).toContain('text/javascript');
    expect(r.headers.get('Cache-Control')).toContain('immutable');
    expect(await r.text()).toBe('console.log(1)');
  });

  test('/ と画面の URL（/matches/3 など）は index.html を返し、キャッシュさせない', async () => {
    for (const path of ['/', '/matches/3', '/rankings?period=week']) {
      const r = await env.app.request(path);
      expect(r.status).toBe(200);
      expect(r.headers.get('Content-Type')).toContain('text/html');
      expect(r.headers.get('Cache-Control')).toBe('no-cache');
      expect(await r.text()).toContain('id="root"');
    }
  });

  test('/api/ の存在しない URL は index.html ではなく JSON（未入場なら 401）', async () => {
    const r = await env.app.request('/api/unknown');
    expect(r.status).toBe(401);
    expect(r.headers.get('Content-Type')).toContain('application/json');
  });

  test('存在しないファイル・フォルダの外のファイルは 404', async () => {
    expect((await env.app.request('/assets/none.js')).status).toBe(404);
    expect((await env.app.request('/..%2Fsecret.txt')).status).toBe(404);
    expect((await env.app.request('/%2e%2e/secret.txt')).status).toBe(404);
  });

  test('clientDir を渡さなければ配信しない', async () => {
    env.restart({ clientDir: undefined });
    expect((await env.app.request('/')).status).toBe(404);
  });
});
