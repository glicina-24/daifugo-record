import { fileURLToPath } from 'node:url';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { migrate as migrateNodePg } from 'drizzle-orm/node-postgres/migrator';
import type { PgliteDatabase } from 'drizzle-orm/pglite';
import { migrate as migratePglite } from 'drizzle-orm/pglite/migrator';
import type * as schema from './schema';

/** drizzle-kit が生成したマイグレーション SQL の置き場所 */
export const MIGRATIONS_FOLDER = fileURLToPath(new URL('../../../db/migrations', import.meta.url));

/** 本番（pg ドライバ）でマイグレーションを実行する */
export async function runMigrations(db: NodePgDatabase<typeof schema>): Promise<void> {
  await migrateNodePg(db, { migrationsFolder: MIGRATIONS_FOLDER });
}

/** テスト（PGlite）でマイグレーションを実行する */
export async function runMigrationsPglite(db: PgliteDatabase<typeof schema>): Promise<void> {
  await migratePglite(db, { migrationsFolder: MIGRATIONS_FOLDER });
}
