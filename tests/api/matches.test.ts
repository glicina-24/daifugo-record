import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { matchResults, matches } from '../../src/server/db/schema';
import { addMatch, addPlayers } from '../helpers/fixtures';
import { type TestClient, type TestEnv, codes, createTestEnv } from '../helpers/testApp';

let env: TestEnv;
let c: TestClient;
let ids: number[];
beforeEach(async () => {
  env = await createTestEnv();
  c = await env.client().login();
  ids = await addPlayers(c, 'あ', 'い', 'う', 'え', 'お');
});
afterEach(async () => {
  await env.close();
});

const at = (s: string) => new Date(`${s}+09:00`).toISOString();
const body = (requestKey: string, ranks: number[], playedAt = at('2026-12-06T10:00:00'), players = ids) => ({
  requestKey,
  playedAt,
  participants: players.map((playerId, i) => ({ playerId, rank: ranks[i] })),
});
const countMatches = async () => (await env.testDb.db.select().from(matches)).length;

describe('対戦登録（M-01）', () => {
  test('I-M01 登録すると 201。対戦1件・参加結果 n 件、称号・ポイント付きで返る', async () => {
    const r = await c.post('/api/matches', body('k1', [1, 1, 3, 4, 5]));
    expect(r.status).toBe(201);
    expect(r.json.match).toMatchObject({ version: 1, playerCount: 5, playedAt: at('2026-12-06T10:00:00') });
    expect(r.json.match.results.map((x: { name: string; title: string; points: number }) => [x.name, x.title, x.points])).toEqual([
      ['あ', 'daifugo', 10], ['い', 'daifugo', 10], ['う', 'heimin', 0], ['え', 'hinmin', -5], ['お', 'daihinmin', -10],
    ]);
    expect(await countMatches()).toBe(1);
    expect((await env.testDb.db.select().from(matchResults)).length).toBe(5);
  });

  test('I-M02 同じ重複防止キーで再送すると 200 で1回目と同じ結果、対戦は1件のまま（K-48）', async () => {
    const first = await c.post('/api/matches', body('same', [1, 2, 3, 4, 5]));
    const again = await c.post('/api/matches', body('same', [5, 4, 3, 2, 1]));
    expect(again.status).toBe(200);
    expect(again.json).toEqual(first.json);
    expect(await countMatches()).toBe(1);
  });

  test('I-M03 不正な順位は 400 E-M04。DB に何も書かれない', async () => {
    const r = await c.post('/api/matches', body('k1', [1, 1, 2, 3, 4]));
    expect(r.status).toBe(400);
    expect(codes(r.json)).toEqual(['E-M04']);
    expect(await countMatches()).toBe(0);
    expect((await env.testDb.db.select().from(matchResults)).length).toBe(0);
  });

  test('人数の誤り E-M01・重複 E-M02', async () => {
    expect(codes((await c.post('/api/matches', body('k1', [1, 2], undefined, ids.slice(0, 2)))).json)).toEqual(['E-M01']);
    const dup = body('k2', [1, 2, 3], undefined, [ids[0]!, ids[1]!, ids[0]!]);
    expect(codes((await c.post('/api/matches', dup)).json)).toEqual(['E-M02']);
  });

  test('存在しないプレイヤーは 400 E-M03', async () => {
    const r = await c.post('/api/matches', body('k1', [1, 2, 3], undefined, [ids[0]!, ids[1]!, 9999]));
    expect(r.status).toBe(400);
    expect(codes(r.json)).toEqual(['E-M03']);
    expect(await countMatches()).toBe(0);
  });

  test('未来日時（6分後）は 400 E-M05、4分後は可（K-47）', async () => {
    const plus = (m: number) => new Date(env.clock.t + m * 60_000).toISOString();
    expect(codes((await c.post('/api/matches', body('k1', [1, 2, 3, 4, 5], plus(6)))).json)).toEqual(['E-M05']);
    expect((await c.post('/api/matches', body('k2', [1, 2, 3, 4, 5], plus(4)))).status).toBe(201);
  });

  test('形式の誤り（重複防止キーなし・参加者が配列でない）は 400 INVALID_REQUEST', async () => {
    const { requestKey: _, ...noKey } = body('k', [1, 2, 3, 4, 5]);
    expect(codes((await c.post('/api/matches', noKey)).json)).toEqual(['INVALID_REQUEST']);
    expect(codes((await c.post('/api/matches', { ...body('k', []), participants: 'x' })).json)).toEqual(['INVALID_REQUEST']);
    expect(codes((await c.post('/api/matches', body('x'.repeat(101), [1, 2, 3, 4, 5]))).json)).toEqual(['INVALID_REQUEST']);
  });
});

describe('対戦編集・削除（M-02, M-03）', () => {
  test('I-M04 版番号が一致すれば 200。version が1増え、参加結果が入れ替わる', async () => {
    const m = await addMatch(c, ids.slice(0, 3), [1, 2, 3], '2026-12-06T10:00:00+09:00');
    const r = await c.put(`/api/matches/${m.id}`, {
      version: 1,
      playedAt: at('2026-12-05T21:00:00'),
      participants: [{ playerId: ids[3], rank: 1 }, { playerId: ids[1], rank: 2 }, { playerId: ids[4], rank: 3 }],
    });
    expect(r.status).toBe(200);
    expect(r.json.match.version).toBe(2);
    expect(r.json.match.playedAt).toBe(at('2026-12-05T21:00:00'));
    expect(r.json.match.results.map((x: { playerId: number }) => x.playerId)).toEqual([ids[3], ids[1], ids[4]]);
    const stored = await env.testDb.db.select().from(matchResults).where(eq(matchResults.matchId, m.id));
    expect(stored.map((s) => s.playerId).sort()).toEqual([ids[1], ids[3], ids[4]].sort());
  });

  test('I-M05 版番号が違えば 409 E-M06。DB は変わらない', async () => {
    const m = await addMatch(c, ids.slice(0, 3), [1, 2, 3], '2026-12-06T10:00:00+09:00');
    await c.put(`/api/matches/${m.id}`, { version: 1, playedAt: m.playedAt, participants: [
      { playerId: ids[0], rank: 3 }, { playerId: ids[1], rank: 2 }, { playerId: ids[2], rank: 1 },
    ] });
    const before = (await c.get(`/api/matches/${m.id}`)).json;
    const r = await c.put(`/api/matches/${m.id}`, { version: 1, playedAt: m.playedAt, participants: [
      { playerId: ids[0], rank: 1 }, { playerId: ids[1], rank: 1 }, { playerId: ids[2], rank: 3 },
    ] });
    expect(r.status).toBe(409);
    expect(codes(r.json)).toEqual(['E-M06']);
    expect((await c.get(`/api/matches/${m.id}`)).json).toEqual(before);
  });

  test('編集でも入力チェックを行う（400）', async () => {
    const m = await addMatch(c, ids.slice(0, 3), [1, 2, 3], '2026-12-06T10:00:00+09:00');
    const r = await c.put(`/api/matches/${m.id}`, { version: 1, playedAt: m.playedAt, participants: [
      { playerId: ids[0], rank: 1 }, { playerId: ids[1], rank: 1 }, { playerId: ids[2], rank: 2 },
    ] });
    expect(codes(r.json)).toEqual(['E-M04']);
  });

  test('I-M06 削除すると対戦と参加結果が消える', async () => {
    const m = await addMatch(c, ids.slice(0, 3), [1, 2, 3], '2026-12-06T10:00:00+09:00');
    expect((await c.delete(`/api/matches/${m.id}`)).status).toBe(204);
    expect(await countMatches()).toBe(0);
    expect((await env.testDb.db.select().from(matchResults)).length).toBe(0);
  });

  test('I-M07 削除済みの対戦の取得・編集・削除は 404 E-M07', async () => {
    const m = await addMatch(c, ids.slice(0, 3), [1, 2, 3], '2026-12-06T10:00:00+09:00');
    await c.delete(`/api/matches/${m.id}`);
    const get = await c.get(`/api/matches/${m.id}`);
    expect(get.status).toBe(404);
    expect(codes(get.json)).toEqual(['E-M07']);
    const put = await c.put(`/api/matches/${m.id}`, { version: 1, playedAt: m.playedAt, participants: [
      { playerId: ids[0], rank: 1 }, { playerId: ids[1], rank: 2 }, { playerId: ids[2], rank: 3 },
    ] });
    expect(put.status).toBe(404);
    expect((await c.delete(`/api/matches/${m.id}`)).status).toBe(404);
  });
});

describe('対戦履歴（M-04）', () => {
  test('期間で絞り、新しい順に返す', async () => {
    const p = ids.slice(0, 3);
    const m1 = await addMatch(c, p, [1, 2, 3], '2026-11-30T23:59:59+09:00');
    const m2 = await addMatch(c, p, [1, 2, 3], '2026-12-01T00:00:00+09:00');
    const m3 = await addMatch(c, p, [1, 2, 3], '2026-12-06T09:00:00+09:00');
    const dec = await c.get('/api/matches?period=month&date=2026-12-15');
    expect(dec.json.period.label).toBe('2026年12月');
    expect(dec.json.matches.map((m: { id: number }) => m.id)).toEqual([m3.id, m2.id]);
    const all = await c.get('/api/matches?period=all');
    expect(all.json.matches.map((m: { id: number }) => m.id)).toEqual([m3.id, m2.id, m1.id]);
  });

  test('期間の指定の誤りは 400', async () => {
    expect((await c.get('/api/matches?period=decade')).status).toBe(400);
    expect((await c.get('/api/matches?period=day&date=2026-13-01')).status).toBe(400);
  });
});
