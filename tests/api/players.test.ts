import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { addMatch, addPlayers } from '../helpers/fixtures';
import { type TestClient, type TestEnv, codes, createTestEnv } from '../helpers/testApp';

let env: TestEnv;
let c: TestClient;
beforeEach(async () => {
  env = await createTestEnv();
  c = await env.client().login();
});
afterEach(async () => {
  await env.close();
});

describe('プレイヤー（P-01〜P-03）', () => {
  test('登録して一覧に出る。表示名は前後の空白を除いて保存する', async () => {
    const r = await c.post('/api/players', { name: '  たろう ' });
    expect(r.status).toBe(201);
    expect(r.json.player).toMatchObject({ name: 'たろう', lastPlayedAt: null });
    const list = await c.get('/api/players');
    expect(list.json).toEqual({ players: [{ id: r.json.player.id, name: 'たろう', lastPlayedAt: null }], lastMatchPlayerIds: [] });
  });

  test('一覧は最近参加した順、参加のない人はその後に名前の順。前回のメンバーも返す（K-17, K-18）', async () => {
    const [a, b, cc, d, e, f] = await addPlayers(c, 'あ', 'い', 'う', 'え', 'お', 'か');
    await addMatch(c, [a!, b!, cc!], [1, 2, 3], '2026-12-01T10:00:00+09:00');
    await addMatch(c, [d!, e!, b!], [1, 2, 3], '2026-12-02T10:00:00+09:00');
    const r = await c.get('/api/players');
    const names = r.json.players.map((p: { name: string }) => p.name);
    // 12/2 の参加者（い・え・お）→ 12/1 だけの参加者（あ・う）→ 未参加（か）
    expect(names.slice(0, 3).sort()).toEqual(['い', 'え', 'お']);
    expect(names.slice(3, 5).sort()).toEqual(['あ', 'う']);
    expect(names[5]).toBe('か');
    expect(r.json.lastMatchPlayerIds).toEqual([d, e, b]);
    expect(r.json.players.find((p: { id: number }) => p.id === f).lastPlayedAt).toBeNull();
  });

  test('名前変更', async () => {
    const [id] = await addPlayers(c, 'たろう');
    const r = await c.patch(`/api/players/${id}`, { name: 'タロウ' });
    expect(r.status).toBe(200);
    expect(r.json.player).toMatchObject({ id, name: 'タロウ' });
  });

  test('I-P01 同名（正規化後に一致）は登録・名前変更とも 409 E-P02', async () => {
    const [, hanako] = await addPlayers(c, 'Taro', 'はなこ');
    const r1 = await c.post('/api/players', { name: ' ＴＡＲＯ ' });
    expect(r1.status).toBe(409);
    expect(codes(r1.json)).toEqual(['E-P02']);
    const r2 = await c.patch(`/api/players/${hanako}`, { name: 'taro' });
    expect(r2.status).toBe(409);
    expect(codes(r2.json)).toEqual(['E-P02']);
  });

  test('自分自身と同じ名前（表記だけの変更）への名前変更は可', async () => {
    const [id] = await addPlayers(c, 'taro');
    const r = await c.patch(`/api/players/${id}`, { name: 'Taro' });
    expect(r.status).toBe(200);
    expect(r.json.player.name).toBe('Taro');
  });

  test('名前の誤りは 400 E-P01', async () => {
    for (const name of ['', '   ', 'あ'.repeat(21)]) {
      const r = await c.post('/api/players', { name });
      expect(r.status).toBe(400);
      expect(codes(r.json)).toEqual(['E-P01']);
    }
    expect((await c.post('/api/players', {})).status).toBe(400);
  });

  test('ないプレイヤーの名前変更は 404', async () => {
    expect((await c.patch('/api/players/9999', { name: 'x' })).status).toBe(404);
    expect((await c.patch('/api/players/abc', { name: 'x' })).status).toBe(404);
  });

  test('I-P02 名前変更後、過去の対戦の表示名も新しい名前になる', async () => {
    const ids = await addPlayers(c, 'たろう', 'はなこ', 'じろう');
    const m = await addMatch(c, ids, [1, 2, 3], '2026-12-01T10:00:00+09:00');
    await c.patch(`/api/players/${ids[0]}`, { name: 'たろうさん' });
    const r = await c.get(`/api/matches/${m.id}`);
    expect(r.json.match.results[0]).toMatchObject({ playerId: ids[0], name: 'たろうさん' });
  });
});
