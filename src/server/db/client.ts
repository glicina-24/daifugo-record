import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema';

/** DB アクセスの共通の型（本番の pg とテストの PGlite のどちらでも使える） */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

/** 本番用：接続文字列から DB を作る */
export function createDb(connectionString: string) {
  const pool = new pg.Pool({ connectionString });
  // 待機中の接続が切れても（DB の再起動など）プロセスを落とさない。次の要求で接続し直す
  pool.on('error', (e) => console.error('DB 接続でエラーが発生しました:', e.message));
  return { db: drizzle(pool, { schema }), pool };
}
