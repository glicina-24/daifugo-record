import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { verifyPassphrase } from '../../src/server/auth/passphrase';
import type { Db } from '../../src/server/db/client';
import { initializeDatabase } from '../../src/server/db/init';
import { appSettings, pointRules } from '../../src/server/db/schema';
import { initialPointTable } from '../../src/shared/pointRules';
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

async function settings() {
  const [s] = await db.select().from(appSettings);
  if (!s) throw new Error('app_settings がありません');
  return s;
}

/** point_rules を人数ごとの配点表に戻す */
async function pointTable() {
  const rows = await db.select().from(pointRules).orderBy(pointRules.playerCount, pointRules.rank);
  const table: Record<number, number[]> = {};
  for (const r of rows) (table[r.playerCount] ??= []).push(r.points);
  return table;
}

describe('initializeDatabase', () => {
  test('O-01 空の DB では合言葉と3〜8人の初期配点を投入する', async () => {
    const r = await initializeDatabase(db, { initialPassphrase: 'first-pass' });
    expect(r).toEqual({ createdSettings: true, resetPassphrase: false, seededPointRules: true });
    const s = await settings();
    expect(s.passphraseVersion).toBe(1);
    expect(s.pointRulesUpdatedAt).toBeNull();
    expect(await verifyPassphrase('first-pass', s.passphraseHash)).toBe(true);
    expect(await pointTable()).toEqual(initialPointTable());
  });

  test('2回目の起動では何も変えない（INITIAL_PASSPHRASE が変わっていても）', async () => {
    await initializeDatabase(db, { initialPassphrase: 'first-pass' });
    const before = await settings();
    const r = await initializeDatabase(db, { initialPassphrase: 'other-pass' });
    expect(r).toEqual({ createdSettings: false, resetPassphrase: false, seededPointRules: false });
    expect(await settings()).toEqual(before);
  });

  test('管理者が変えた配点は起動しても戻さない', async () => {
    await initializeDatabase(db, { initialPassphrase: 'first-pass' });
    await db.delete(pointRules);
    await db.insert(pointRules).values([
      { playerCount: 3, rank: 1, points: 20 },
      { playerCount: 3, rank: 2, points: 0 },
      { playerCount: 3, rank: 3, points: -20 },
    ]);
    await initializeDatabase(db, {});
    expect(await pointTable()).toEqual({ 3: [20, 0, -20] });
  });

  test('空の DB で INITIAL_PASSPHRASE がなければエラーで止まり、何も書き込まない', async () => {
    await expect(initializeDatabase(db, {})).rejects.toThrow('INITIAL_PASSPHRASE');
    expect(await db.select().from(appSettings)).toEqual([]);
    expect(await db.select().from(pointRules)).toEqual([]);
  });

  test('INITIAL_PASSPHRASE・RESET_PASSPHRASE が4〜64文字でなければエラー', async () => {
    await expect(initializeDatabase(db, { initialPassphrase: 'abc' })).rejects.toThrow('INITIAL_PASSPHRASE');
    await expect(initializeDatabase(db, { initialPassphrase: 'abcd', resetPassphrase: 'a'.repeat(65) })).rejects.toThrow(
      'RESET_PASSPHRASE',
    );
  });

  test('I-A07（DB 部分）RESET_PASSPHRASE で合言葉が置き換わり、世代番号が1増える', async () => {
    await initializeDatabase(db, { initialPassphrase: 'first-pass' });
    const r = await initializeDatabase(db, { resetPassphrase: 'new-pass' });
    expect(r.resetPassphrase).toBe(true);
    const s = await settings();
    expect(s.passphraseVersion).toBe(2);
    expect(await verifyPassphrase('new-pass', s.passphraseHash)).toBe(true);
    expect(await verifyPassphrase('first-pass', s.passphraseHash)).toBe(false);
  });

  test('RESET_PASSPHRASE を消し忘れて再起動しても、世代番号は増えない', async () => {
    await initializeDatabase(db, { initialPassphrase: 'first-pass' });
    await initializeDatabase(db, { resetPassphrase: 'new-pass' });
    const r = await initializeDatabase(db, { resetPassphrase: 'new-pass' });
    expect(r.resetPassphrase).toBe(false);
    expect((await settings()).passphraseVersion).toBe(2);
  });
});
