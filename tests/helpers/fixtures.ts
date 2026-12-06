import { randomUUID } from 'node:crypto';
import type { TestClient } from './testApp';

/** プレイヤーを API で登録し、ID を返す */
export async function addPlayers(c: TestClient, ...names: string[]): Promise<number[]> {
  const ids: number[] = [];
  for (const name of names) {
    const r = await c.post('/api/players', { name });
    if (r.status !== 201) throw new Error(`プレイヤーを登録できませんでした: ${name} ${r.status}`);
    ids.push(r.json.player.id);
  }
  return ids;
}

/** 対戦を API で登録する。ranks[i] は playerIds[i] の順位 */
export async function addMatch(c: TestClient, playerIds: number[], ranks: number[], playedAt: Date | string) {
  const r = await c.post('/api/matches', {
    requestKey: randomUUID(),
    playedAt: typeof playedAt === 'string' ? new Date(playedAt).toISOString() : playedAt.toISOString(),
    participants: playerIds.map((playerId, i) => ({ playerId, rank: ranks[i] })),
  });
  if (r.status !== 201) throw new Error(`対戦を登録できませんでした: ${r.status} ${JSON.stringify(r.json)}`);
  return r.json.match;
}
