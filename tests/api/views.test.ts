import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { addMatch, addPlayers } from '../helpers/fixtures';
import { type TestClient, type TestEnv, createTestEnv } from '../helpers/testApp';

let env: TestEnv;
let c: TestClient;
let ids: number[];
beforeEach(async () => {
  env = await createTestEnv(); // 現在時刻：2026-12-06(日) 12:00 JST
  c = await env.client().login();
  ids = await addPlayers(c, 'あ', 'い', 'う', 'え');
});
afterEach(async () => {
  await env.close();
});

type Row = { playerId: number; name: string; value: number | null; rank: number | null; matchCount: number };
const view = (rows: Row[]) => rows.map((r) => [r.name, r.value, r.rank]);
const [A, B, C, D] = [0, 1, 2, 3];
const p = (...idx: number[]) => idx.map((i) => ids[i] as number);

describe('ランキング（V-02, V-04）', () => {
  test('6指標と期間サマリを返す。0戦の人は順位なしで最下部', async () => {
    await addMatch(c, p(A, B, C), [1, 2, 3], '2026-12-01T10:00:00+09:00');
    await addMatch(c, p(A, B, C), [2, 1, 3], '2026-12-02T10:00:00+09:00');
    const r = await c.get('/api/rankings?period=month&date=2026-12-06');
    expect(r.status).toBe(200);
    expect(r.json.summary).toEqual({ matchCount: 2, playerCount: 3 });
    expect(Object.keys(r.json.rankings).sort()).toEqual(
      ['averageRank', 'daifugoRate', 'daihinminRate', 'maxDaifugoStreak', 'totalPoints', 'winCount'].sort(),
    );
    expect(view(r.json.rankings.totalPoints)).toEqual([['あ', 10, 1], ['い', 10, 1], ['う', -20, 3], ['え', null, null]]);
    expect(view(r.json.rankings.averageRank)).toEqual([['あ', 1.5, 1], ['い', 1.5, 1], ['う', 3, 3], ['え', null, null]]);
    expect(view(r.json.rankings.daihinminRate)).toEqual([['う', 1, 1], ['あ', 0, 2], ['い', 0, 2], ['え', null, null]]);
  });

  test('期間外の対戦は数えない', async () => {
    await addMatch(c, p(A, B, C), [1, 2, 3], '2026-11-30T10:00:00+09:00');
    const r = await c.get('/api/rankings?period=month&date=2026-12-06');
    expect(r.json.summary).toEqual({ matchCount: 0, playerCount: 0 });
    expect(r.json.rankings.totalPoints.every((x: Row) => x.rank === null)).toBe(true);
  });

  test('I-X04 プレイヤー登録直後、ランキングに0戦の行が増える', async () => {
    const before = (await c.get('/api/rankings?period=all')).json.rankings.totalPoints.length;
    await addPlayers(c, 'お');
    const after = (await c.get('/api/rankings?period=all')).json.rankings.totalPoints;
    expect(after.length).toBe(before + 1);
    expect(after.find((x: Row) => x.name === 'お')).toMatchObject({ matchCount: 0, value: null, rank: null });
  });
});

describe('個人成績（V-03）', () => {
  test('成績と、期間内の参加対戦の履歴（新しい順）を返す', async () => {
    const m1 = await addMatch(c, p(A, B, C), [1, 2, 3], '2026-12-01T10:00:00+09:00');
    await addMatch(c, p(B, C, D), [1, 2, 3], '2026-12-02T10:00:00+09:00'); // A は不参加
    const m3 = await addMatch(c, p(A, B, C), [3, 1, 2], '2026-12-03T10:00:00+09:00');
    const r = await c.get(`/api/players/${ids[A]}/stats?period=all`);
    expect(r.status).toBe(200);
    expect(r.json.player).toEqual({ id: ids[A], name: 'あ' });
    expect(r.json.stats).toMatchObject({ matchCount: 2, totalPoints: 0, winCount: 1, averageRank: 2, currentDaihinminStreak: 1 });
    expect(r.json.history.map((h: { matchId: number; title: string; points: number }) => [h.matchId, h.title, h.points])).toEqual([
      [m3.id, 'daihinmin', -10],
      [m1.id, 'daifugo', 10],
    ]);
  });

  test('ないプレイヤーは 404', async () => {
    expect((await c.get('/api/players/9999/stats')).status).toBe(404);
  });
});

describe('ホーム（V-01）', () => {
  test('今日・今週のサマリ、今日の首位、今週の上位3人、最近の対戦5件', async () => {
    await addMatch(c, p(A, B, C), [1, 2, 3], '2026-11-30T10:00:00+09:00'); // 今週（月曜）
    for (let i = 0; i < 5; i++) await addMatch(c, p(B, C, D), [1, 2, 3], `2026-12-06T0${i + 1}:00:00+09:00`); // 今日
    const r = await c.get('/api/home');
    expect(r.status).toBe(200);
    expect(r.json.today.summary).toEqual({ matchCount: 5, playerCount: 3 });
    expect(r.json.today.period.label).toBe('2026/12/06(日)');
    expect(r.json.today.top).toEqual({ playerId: ids[B], name: 'い', totalPoints: 50 });
    expect(r.json.week.summary).toEqual({ matchCount: 6, playerCount: 4 });
    expect(r.json.week.top3.map((x: Row) => x.name)).toEqual(['い', 'あ', 'う']);
    expect(r.json.recentMatches).toHaveLength(5);
    expect(r.json.recentMatches[0].playedAt).toBe(new Date('2026-12-06T05:00:00+09:00').toISOString());
  });

  test('今日の対戦が0件なら首位は null', async () => {
    await addMatch(c, p(A, B, C), [1, 2, 3], '2026-12-05T10:00:00+09:00');
    const r = await c.get('/api/home');
    expect(r.json.today.top).toBeNull();
    expect(r.json.today.summary.matchCount).toBe(0);
    expect(r.json.recentMatches).toHaveLength(1);
  });
});

describe('編集・削除の影響（02 5章）', () => {
  const pointsIn = async (period: string, date: string, idx: number) =>
    (await c.get(`/api/rankings?period=${period}&date=${date}`)).json.rankings.totalPoints.find(
      (x: Row) => x.playerId === ids[idx],
    ).value;

  test('I-X01 対戦日時を先月に変更すると、今月と先月の両方の集計が変わる', async () => {
    const m = await addMatch(c, p(A, B, C), [1, 2, 3], '2026-12-02T10:00:00+09:00');
    expect([await pointsIn('month', '2026-12-01', A), await pointsIn('month', '2026-11-01', A)]).toEqual([10, null]);
    await c.put(`/api/matches/${m.id}`, {
      version: 1,
      playedAt: new Date('2026-11-20T10:00:00+09:00').toISOString(),
      participants: p(A, B, C).map((playerId, i) => ({ playerId, rank: i + 1 })),
    });
    expect([await pointsIn('month', '2026-12-01', A), await pointsIn('month', '2026-11-01', A)]).toEqual([null, 10]);
  });

  test('I-X02 参加者を差し替えると、外れた人・入った人の両方の成績が変わる', async () => {
    const m = await addMatch(c, p(A, B, C), [1, 2, 3], '2026-12-02T10:00:00+09:00');
    await c.put(`/api/matches/${m.id}`, {
      version: 1,
      playedAt: m.playedAt,
      participants: p(D, B, C).map((playerId, i) => ({ playerId, rank: i + 1 })),
    });
    expect(await pointsIn('all', '2026-12-06', A)).toBeNull();
    expect(await pointsIn('all', '2026-12-06', D)).toBe(10);
  });

  test('I-X03 連続の途中の対戦を削除すると連続記録が更新される', async () => {
    await addMatch(c, p(A, B, C), [1, 2, 3], '2026-12-01T10:00:00+09:00');
    const mid = await addMatch(c, p(A, B, C), [2, 1, 3], '2026-12-02T10:00:00+09:00');
    await addMatch(c, p(A, B, C), [1, 2, 3], '2026-12-03T10:00:00+09:00');
    const streak = async () =>
      (await c.get(`/api/players/${ids[A]}/stats?period=all`)).json.stats.maxDaifugoStreak;
    expect(await streak()).toBe(1);
    await c.delete(`/api/matches/${mid.id}`);
    expect(await streak()).toBe(2);
  });
});
