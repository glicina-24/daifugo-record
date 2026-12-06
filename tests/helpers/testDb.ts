import { PGlite } from '@electric-sql/pglite';
import { sql } from 'drizzle-orm';
import { drizzle as drizzleNodePg } from 'drizzle-orm/node-postgres';
import { drizzle as drizzlePglite } from 'drizzle-orm/pglite';
import pg from 'pg';
import type { Db } from '../../src/server/db/client';
import { runMigrations, runMigrationsPglite } from '../../src/server/db/migrate';
import * as schema from '../../src/server/db/schema';

export interface TestDb {
  db: Db;
  close: () => Promise<void>;
}

/**
 * テスト用 DB を空の状態で作り、マイグレーションを流して返す（08 1章）。
 * TEST_DATABASE_URL があればその PostgreSQL（CI）、なければメモリ上の PGlite（手元）を使う。
 * TEST_DATABASE_URL の DB は中身をすべて消すため、テスト専用の DB を指定すること。
 */
export async function createTestDb(): Promise<TestDb> {
  const url = process.env.TEST_DATABASE_URL;
  if (url) {
    const pool = new pg.Pool({ connectionString: url, max: 1 });
    const db = drizzleNodePg(pool, { schema });
    await db.execute(sql`DROP SCHEMA IF EXISTS public CASCADE`);
    await db.execute(sql`DROP SCHEMA IF EXISTS drizzle CASCADE`);
    await db.execute(sql`CREATE SCHEMA public`);
    await runMigrations(db);
    return { db, close: () => pool.end() };
  }
  const client = new PGlite();
  const db = drizzlePglite(client, { schema });
  await runMigrationsPglite(db);
  return { db, close: () => client.close() };
}
