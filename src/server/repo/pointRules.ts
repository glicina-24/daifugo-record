import { eq } from 'drizzle-orm';
import type { PointTable } from '../../shared/pointRules';
import type { Db } from '../db/client';
import { appSettings, pointRules } from '../db/schema';

/** 配点表（人数 → 順位ごとの点数） */
export async function loadPointTable(db: Db): Promise<PointTable> {
  const rows = await db.select().from(pointRules).orderBy(pointRules.playerCount, pointRules.rank);
  const table: Record<number, number[]> = {};
  for (const r of rows) (table[r.playerCount] ??= []).push(r.points);
  return table;
}

export async function loadPointRulesUpdatedAt(db: Db): Promise<Date | null> {
  const [s] = await db
    .select({ updatedAt: appSettings.pointRulesUpdatedAt })
    .from(appSettings)
    .where(eq(appSettings.id, 1));
  return s?.updatedAt ?? null;
}
