import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { serve } from '@hono/node-server';
import { createApp } from './app';
import { loadConfig } from './config';
import { createDb } from './db/client';
import { initializeDatabase } from './db/init';
import { runMigrations } from './db/migrate';
import { RateLimiter } from './http/rateLimit';

/** 失敗時に応答を遅らせる時間（07 2-2） */
const FAILURE_DELAY_MS = 1000;

/** `npm run build` が画面ファイルを置く場所（01 6-2） */
const CLIENT_DIR = resolve(import.meta.dirname, '../../dist/client');

/** 起動：設定の読み込み → マイグレーション → 初期投入 → サーバー起動（01 6-2） */
async function main() {
  const config = loadConfig(process.env);
  const { db, pool } = createDb(config.databaseUrl);
  await runMigrations(db);
  const init = await initializeDatabase(db, {
    initialPassphrase: config.initialPassphrase,
    resetPassphrase: config.resetPassphrase,
  });
  if (init.createdSettings) console.log('合言葉を初期設定しました');
  if (init.resetPassphrase) console.log('RESET_PASSPHRASE で合言葉を置き換えました。環境変数を削除してください');
  if (init.seededPointRules) console.log('配点を初期投入しました');

  const now = () => new Date();
  const app = createApp({
    db,
    sessionSecret: config.sessionSecret,
    adminPin: config.adminPin,
    secureCookie: config.production,
    now,
    rateLimiter: new RateLimiter(now),
    failureDelayMs: FAILURE_DELAY_MS,
    // ビルド済みの画面ファイルがあれば配信する（開発時は Vite の開発サーバーが配信する）
    clientDir: existsSync(CLIENT_DIR) ? CLIENT_DIR : undefined,
  });
  const server = serve({ fetch: app.fetch, port: config.port }, (info) => {
    console.log(`サーバーを起動しました: port ${info.port}`);
  });

  const shutdown = () => {
    server.close();
    void pool.end();
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
