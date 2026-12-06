import { asc, eq } from 'drizzle-orm';
import type { Db } from '../db/client';
import { players } from '../db/schema';

export interface PlayerRow {
  id: number;
  name: string;
}

export async function loadPlayers(db: Db): Promise<PlayerRow[]> {
  return db.select({ id: players.id, name: players.name }).from(players).orderBy(asc(players.id));
}

export async function loadPlayer(db: Db, id: number): Promise<PlayerRow | undefined> {
  const [p] = await db.select({ id: players.id, name: players.name }).from(players).where(eq(players.id, id));
  return p;
}
