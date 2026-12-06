import { eq, sql } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import type { Db } from '../../src/server/db/client';
import { appSettings, matchResults, matches, players, pointRules } from '../../src/server/db/schema';
import { type TestDb, createTestDb } from '../helpers/testDb';

let t: TestDb;
let db: Db;

beforeEach(async () => {
  t = await createTestDb();
  db = t.db;
});
afterEach(async () => {
  await t.close();
});

/** DB エラー（drizzle が包んだもの）の元の PostgreSQL エラーコード */
async function pgErrorCode(p: Promise<unknown>): Promise<string | undefined> {
  try {
    await p;
  } catch (e) {
    const err = e as { code?: string; cause?: { code?: string } };
    return err.cause?.code ?? err.code;
  }
  throw new Error('エラーになりませんでした');
}
const UNIQUE = '23505';
const FOREIGN_KEY = '23503';
/**
 * ON DELETE RESTRICT で削除を拒否したときのコード。
 * PostgreSQL 17 は foreign_key_violation（23503）、19（PGlite）は restrict_violation（23001）を返す
 */
const RESTRICT_CODES = [FOREIGN_KEY, '23001'];
const CHECK = '23514';

async function addPlayers(...names: string[]) {
  return db
    .insert(players)
    .values(names.map((name) => ({ name, nameKey: name.toLowerCase() })))
    .returning({ id: players.id });
}

async function addMatch(requestKey: string, playerIds: number[]) {
  const [m] = await db.insert(matches).values({ playedAt: new Date(), requestKey }).returning({ id: matches.id });
  if (!m) throw new Error('対戦を作れませんでした');
  await db.insert(matchResults).values(playerIds.map((playerId, i) => ({ matchId: m.id, playerId, rank: i + 1 })));
  return m.id;
}

describe('マイグレーション', () => {
  test('5つのテーブルができる', async () => {
    // pg・PGlite のどちらも { rows } を返す
    const result = (await db.execute(
      sql`SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name`,
    )) as unknown as { rows: { table_name: string }[] };
    expect(result.rows.map((r) => r.table_name)).toEqual([
      'app_settings', 'match_results', 'matches', 'players', 'point_rules',
    ]);
  });
});

describe('制約（04 6章）', () => {
  test('name_key の重複は一意制約で拒否する（K-6）', async () => {
    await addPlayers('Taro');
    expect(await pgErrorCode(db.insert(players).values({ name: 'TARO', nameKey: 'taro' }))).toBe(UNIQUE);
  });

  test('空の名前は拒否する', async () => {
    expect(await pgErrorCode(db.insert(players).values({ name: '', nameKey: 'x' }))).toBe(CHECK);
  });

  test('I-P03 対戦に参加済みのプレイヤーは削除できない（外部キー）', async () => {
    const ps = await addPlayers('a', 'b', 'c');
    await addMatch('k1', ps.map((p) => p.id));
    const first = ps[0]?.id as number;
    expect(RESTRICT_CODES).toContain(await pgErrorCode(db.delete(players).where(eq(players.id, first))));
    expect((await db.select().from(players).where(eq(players.id, first))).length).toBe(1);
  });

  test('対戦を消すと参加結果も消える（K-4）', async () => {
    const ps = await addPlayers('a', 'b', 'c');
    const matchId = await addMatch('k1', ps.map((p) => p.id));
    await db.delete(matches).where(eq(matches.id, matchId));
    expect(await db.select().from(matchResults)).toEqual([]);
    expect((await db.select().from(players)).length).toBe(3);
  });

  test('同じ対戦に同じプレイヤーを2回入れられない（主キー）', async () => {
    const ps = await addPlayers('a', 'b', 'c');
    const matchId = await addMatch('k1', ps.map((p) => p.id));
    const first = ps[0]?.id as number;
    expect(await pgErrorCode(db.insert(matchResults).values({ matchId, playerId: first, rank: 2 }))).toBe(UNIQUE);
  });

  test('存在しないプレイヤーは参加できない（外部キー）', async () => {
    const ps = await addPlayers('a');
    const matchId = await addMatch('k1', ps.map((p) => p.id));
    expect(await pgErrorCode(db.insert(matchResults).values({ matchId, playerId: 9999, rank: 2 }))).toBe(FOREIGN_KEY);
  });

  test('request_key の重複は拒否する（K-21）', async () => {
    await db.insert(matches).values({ playedAt: new Date(), requestKey: 'same' });
    expect(await pgErrorCode(db.insert(matches).values({ playedAt: new Date(), requestKey: 'same' }))).toBe(UNIQUE);
  });

  test('対戦の version は 1 から始まる', async () => {
    const [m] = await db.insert(matches).values({ playedAt: new Date(), requestKey: 'k' }).returning();
    expect(m?.version).toBe(1);
  });

  test.each([[0], [9]])('参加結果の順位 %i は拒否する（1〜8）', async (rank) => {
    const ps = await addPlayers('a', 'b');
    const matchId = await addMatch('k1', [ps[0]?.id as number]);
    expect(await pgErrorCode(db.insert(matchResults).values({ matchId, playerId: ps[1]?.id as number, rank }))).toBe(
      CHECK,
    );
  });

  test('参加結果の順位 1 と 8 は受け付ける（境界）', async () => {
    const ps = await addPlayers('a', 'b');
    const [m] = await db.insert(matches).values({ playedAt: new Date(), requestKey: 'k' }).returning();
    await db.insert(matchResults).values([
      { matchId: m?.id as number, playerId: ps[0]?.id as number, rank: 1 },
      { matchId: m?.id as number, playerId: ps[1]?.id as number, rank: 8 },
    ]);
    expect((await db.select().from(matchResults)).length).toBe(2);
  });

  test.each([
    [2, 1],
    [9, 1],
    [5, 6],
    [5, 0],
  ])('配点の人数 %i・順位 %i は拒否する', async (playerCount, rank) => {
    expect(await pgErrorCode(db.insert(pointRules).values({ playerCount, rank, points: 0 }))).toBe(CHECK);
  });

  test('配点の人数 3・8、順位 = 人数 は受け付ける（境界）', async () => {
    await db.insert(pointRules).values([
      { playerCount: 3, rank: 3, points: -10 },
      { playerCount: 8, rank: 8, points: -10 },
    ]);
    expect((await db.select().from(pointRules)).length).toBe(2);
  });

  test('app_settings は id = 1 の1行だけ', async () => {
    await db.insert(appSettings).values({ passphraseHash: 'h' });
    expect(await pgErrorCode(db.insert(appSettings).values({ id: 2, passphraseHash: 'h' }))).toBe(CHECK);
    expect(await pgErrorCode(db.insert(appSettings).values({ passphraseHash: 'h' }))).toBe(UNIQUE);
  });
});
