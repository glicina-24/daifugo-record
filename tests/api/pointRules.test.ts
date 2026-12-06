import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { initialPointTable } from '../../src/shared/pointRules';
import { addMatch, addPlayers } from '../helpers/fixtures';
import { type TestEnv, codes, createTestEnv } from '../helpers/testApp';

let env: TestEnv;
beforeEach(async () => {
  env = await createTestEnv();
});
afterEach(async () => {
  await env.close();
});

describe('配点（S-01, S-02）', () => {
  test('一般の利用者も配点を見られる。初期配点で、更新日時はまだない', async () => {
    const c = await env.client().login();
    const r = await c.get('/api/point-rules');
    expect(r.status).toBe(200);
    expect(r.json).toEqual({
      pointRules: Object.fromEntries(Object.entries(initialPointTable()).map(([k, v]) => [k, [...v]])),
      updatedAt: null,
    });
  });

  test('I-S01 管理者が配点を変えると、過去の対戦のポイントとランキングが新しい配点になる', async () => {
    const c = await env.client().loginAdmin();
    const ids = await addPlayers(c, 'あ', 'い', 'う');
    const m = await addMatch(c, ids, [1, 2, 3], '2026-12-01T10:00:00+09:00');
    expect(m.results[0].points).toBe(10);

    const r = await c.put('/api/point-rules/3', { points: [30, 0, -30] });
    expect(r.status).toBe(200);
    expect(r.json.pointRules['3']).toEqual([30, 0, -30]);
    expect(r.json.pointRules['5']).toEqual([10, 5, 0, -5, -10]); // 他の人数はそのまま
    expect(r.json.updatedAt).toBe(new Date(env.clock.t).toISOString());

    expect((await c.get(`/api/matches/${m.id}`)).json.match.results.map((x: { points: number }) => x.points)).toEqual([
      30, 0, -30,
    ]);
    const ranking = await c.get('/api/rankings?period=all');
    expect(ranking.json.rankings.totalPoints[0]).toMatchObject({ playerId: ids[0], value: 30 });
    expect(ranking.json.pointRulesUpdatedAt).toBe(r.json.updatedAt);
  });

  test('I-S02 一般の利用者は配点を変えられない（403）', async () => {
    const c = await env.client().login();
    const r = await c.put('/api/point-rules/3', { points: [30, 0, -30] });
    expect(r.status).toBe(403);
    expect(codes(r.json)).toEqual(['ADMIN_REQUIRED']);
    expect((await c.get('/api/point-rules')).json.pointRules['3']).toEqual([10, 0, -10]);
  });

  test('入力の誤りは 400（E-S01〜S03）で、配点は変わらない', async () => {
    const c = await env.client().loginAdmin();
    expect(codes((await c.put('/api/point-rules/3', { points: [101, 0, -10] })).json)).toEqual(['E-S01']);
    expect(codes((await c.put('/api/point-rules/3', { points: [10, 0] })).json)).toEqual(['E-S02']);
    expect(codes((await c.put('/api/point-rules/3', { points: [10, 20, -10] })).json)).toEqual(['E-S03']);
    expect(codes((await c.put('/api/point-rules/3', { points: [10, '0', -10] })).json)).toEqual(['E-S02']);
    expect((await c.get('/api/point-rules')).json.updatedAt).toBeNull();
  });

  test('人数 2・9 は 404、3・8 は可（境界）', async () => {
    const c = await env.client().loginAdmin();
    expect((await c.put('/api/point-rules/2', { points: [10, -10] })).status).toBe(404);
    expect((await c.put('/api/point-rules/9', { points: Array(9).fill(0) })).status).toBe(404);
    expect((await c.put('/api/point-rules/3', { points: [1, 0, -1] })).status).toBe(200);
    expect((await c.put('/api/point-rules/8', { points: Array(8).fill(0) })).status).toBe(200);
  });
});
