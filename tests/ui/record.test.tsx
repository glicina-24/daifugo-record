// @vitest-environment happy-dom
import { screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { addMatch, addPlayers } from '../helpers/fixtures';
import { type Ui, setupUi } from '../helpers/renderApp';
import type { TestClient } from '../helpers/testApp';

let ui: Ui;
let api: TestClient;
let ids: number[];
beforeEach(async () => {
  ui = await setupUi();
  api = await ui.login();
  ids = await addPlayers(api, 'あきら', 'ぶんた', 'ちえ', 'だいき', 'えみ');
});
afterEach(async () => {
  await ui.env.close();
});

/** 結果の表の各行を「1位 あきら 大富豪 +10」の形で返す */
function resultRows(): string[] {
  const table = document.querySelector('table.results');
  if (!table) return [];
  return [...table.querySelectorAll('tr')].map((tr) => [...tr.querySelectorAll('td')].map((td) => td.textContent).join(' '));
}

describe('対戦登録（SC-03）', () => {
  test('E-02 前回と同じメンバー → 上がった順にタップ（同順位あり）→ 確認 → 登録 → 詳細に称号・点数', async () => {
    await addMatch(api, ids.slice(0, 4), [1, 2, 3, 4], new Date(Date.now() - 3600_000));
    const { user, router } = ui.open('/');
    await user.click(await screen.findByRole('link', { name: '＋記録' }));
    await user.click(await screen.findByRole('button', { name: '前回と同じメンバー' }));
    expect(screen.getByText('選択中 4人')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: '次へ' }));

    const chips = within(screen.getByRole('group', { name: '参加者' }));
    await user.click(chips.getByRole('button', { name: 'ちえ' }));
    await user.click(screen.getByRole('button', { name: '同順位' }));
    await user.click(chips.getByRole('button', { name: 'あきら' }));
    await user.click(chips.getByRole('button', { name: 'だいき' })); // ぶんたは自動で最下位
    await user.click(screen.getByRole('button', { name: '次へ' }));

    expect(resultRows()).toEqual([
      '1位 あきら 大富豪 +10',
      '1位 ちえ 大富豪 +10',
      '3位 だいき 貧民 −5',
      '4位 ぶんた 大貧民 −10',
    ]);
    await user.click(screen.getByRole('button', { name: '登録する' }));

    expect(await screen.findByText('登録しました')).toBeTruthy();
    expect(router.state.location.pathname).toMatch(/^\/matches\/\d+$/);
    expect(resultRows()).toEqual([
      '1位 あきら 大富豪 +10',
      '1位 ちえ 大富豪 +10',
      '3位 だいき 貧民 −5',
      '4位 ぶんた 大貧民 −10',
    ]);
    expect((await api.get('/api/matches?period=all')).json.matches).toHaveLength(2);
  });

  test('E-03 登録画面で新しいプレイヤーを追加すると選択状態になる', async () => {
    const { user } = ui.open('/matches/new');
    await user.click(await screen.findByRole('button', { name: '＋ 新しいプレイヤーを追加' }));
    await user.type(screen.getByLabelText('名前'), 'ふみ');
    await user.click(screen.getByRole('button', { name: '追加' }));
    const box = (await screen.findByRole('checkbox', { name: 'ふみ' })) as HTMLInputElement;
    expect(box.checked).toBe(true);
    expect(screen.getByText('選択中 1人')).toBeTruthy();
  });

  test('同じ名前のプレイヤーを追加しようとするとメッセージが出る（E-P02）', async () => {
    const { user } = ui.open('/matches/new');
    await user.click(await screen.findByRole('button', { name: '＋ 新しいプレイヤーを追加' }));
    await user.type(screen.getByLabelText('名前'), 'あきら');
    await user.click(screen.getByRole('button', { name: '追加' }));
    expect((await screen.findByRole('alert')).textContent).toBe('同じ名前のプレイヤーがすでにいます');
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  test('3人未満では「次へ」を押せない。全員の順位が埋まるまで「次へ」を押せない', async () => {
    const { user } = ui.open('/matches/new');
    const next = () => screen.getByRole('button', { name: '次へ' }) as HTMLButtonElement;
    await user.click(await screen.findByRole('checkbox', { name: 'あきら' }));
    await user.click(screen.getByRole('checkbox', { name: 'ぶんた' }));
    expect(next().disabled).toBe(true);
    await user.click(screen.getByRole('checkbox', { name: 'ちえ' }));
    expect(next().disabled).toBe(false);
    await user.click(next());

    expect(next().disabled).toBe(true);
    const chips = within(screen.getByRole('group', { name: '参加者' }));
    await user.click(chips.getByRole('button', { name: 'ぶんた' }));
    expect(next().disabled).toBe(true);
    await user.click(chips.getByRole('button', { name: 'あきら' })); // ちえは自動
    expect(next().disabled).toBe(false);
    await user.click(screen.getByRole('button', { name: 'やり直し' }));
    expect(next().disabled).toBe(true);
  });

  test('9人以上は選べても「次へ」を押せない', async () => {
    await addPlayers(api, 'f', 'g', 'h', 'i');
    const { user } = ui.open('/matches/new');
    await screen.findByRole('checkbox', { name: 'あきら' });
    for (const box of screen.getAllByRole('checkbox')) await user.click(box);
    expect(screen.getByText('選択中 9人')).toBeTruthy();
    expect((screen.getByRole('button', { name: '次へ' }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('対戦詳細（SC-04）', () => {
  test('E-04 削除 → 確認 → 履歴から消える', async () => {
    const m = await addMatch(api, ids.slice(0, 3), [1, 2, 3], new Date(Date.now() - 60_000));
    const { user, router } = ui.open(`/matches/${m.id}`);
    await user.click(await screen.findByRole('button', { name: '削除' }));
    expect(within(screen.getByRole('dialog')).getByText('削除すると元に戻せません。')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: '削除する' }));
    expect(await screen.findByText('この期間の対戦はありません')).toBeTruthy();
    expect(router.state.location.pathname).toBe('/matches');
    expect((await api.get('/api/matches?period=all')).json.matches).toHaveLength(0);
  });

  test('削除の確認で「やめる」を押すと消えない', async () => {
    const m = await addMatch(api, ids.slice(0, 3), [1, 2, 3], new Date(Date.now() - 60_000));
    const { user } = ui.open(`/matches/${m.id}`);
    await user.click(await screen.findByRole('button', { name: '削除' }));
    await user.click(screen.getByRole('button', { name: 'やめる' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect((await api.get('/api/matches?period=all')).json.matches).toHaveLength(1);
  });

  test('編集 → 順位を変えて保存 → 詳細に反映される', async () => {
    const m = await addMatch(api, ids.slice(0, 3), [1, 2, 3], new Date(Date.now() - 60_000));
    const { user } = ui.open(`/matches/${m.id}`);
    await user.click(await screen.findByRole('link', { name: '編集' }));
    expect(await screen.findByRole('heading', { name: '対戦を編集' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: '次へ' }));
    await user.click(screen.getByRole('button', { name: 'やり直し' }));
    const chips = within(screen.getByRole('group', { name: '参加者' }));
    await user.click(chips.getByRole('button', { name: 'ちえ' }));
    await user.click(chips.getByRole('button', { name: 'ぶんた' }));
    await user.click(screen.getByRole('button', { name: '次へ' }));
    await user.click(screen.getByRole('button', { name: '保存する' }));
    expect(await screen.findByText('保存しました')).toBeTruthy();
    expect(resultRows()).toEqual(['1位 ちえ 大富豪 +10', '2位 ぶんた 平民 0', '3位 あきら 大貧民 −10']);
  });

  test('編集中にほかの人が先に保存していたら E-M06 が出て、最新の内容を表示する', async () => {
    const m = await addMatch(api, ids.slice(0, 3), [1, 2, 3], new Date(Date.now() - 60_000));
    const { user } = ui.open(`/matches/${m.id}/edit`);
    await user.click(await screen.findByRole('button', { name: '次へ' }));
    // ほかの人が順位を 3,2,1 に変えて保存
    const other = await api.put(`/api/matches/${m.id}`, {
      version: m.version,
      playedAt: m.playedAt,
      participants: ids.slice(0, 3).map((playerId, i) => ({ playerId, rank: 3 - i })),
    });
    expect(other.status).toBe(200);
    await user.click(screen.getByRole('button', { name: '次へ' }));
    await user.click(screen.getByRole('button', { name: '保存する' }));
    expect((await screen.findByRole('alert')).textContent).toBe('ほかの人がこの対戦を更新しました。最新の内容を表示します');
    // 最新の内容から入れ直せる：参加者 → 順位（最新の順位が入っている）→ 確認
    await user.click(screen.getByRole('button', { name: '次へ' }));
    await user.click(screen.getByRole('button', { name: '次へ' }));
    expect(resultRows()).toEqual(['1位 ちえ 大富豪 +10', '2位 ぶんた 平民 0', '3位 あきら 大貧民 −10']);
    await user.click(screen.getByRole('button', { name: '保存する' }));
    expect(await screen.findByText('保存しました')).toBeTruthy();
  });

  test('続けて記録：同じメンバーが選ばれた状態で登録画面が開く', async () => {
    const m = await addMatch(api, [ids[1] as number, ids[3] as number, ids[4] as number], [1, 2, 3], new Date(Date.now() - 60_000));
    const { user } = ui.open(`/matches/${m.id}`);
    await user.click(await screen.findByRole('link', { name: '続けて記録（同じメンバー）' }));
    expect(await screen.findByText('選択中 3人')).toBeTruthy();
    expect((screen.getByRole('checkbox', { name: 'えみ' }) as HTMLInputElement).checked).toBe(true);
    expect((screen.getByRole('checkbox', { name: 'あきら' }) as HTMLInputElement).checked).toBe(false);
  });
});

describe('読み込みが遅いとき', () => {
  test('編集画面は対戦を読み終えるまで表示しない（参加者0人の画面を操作させない）', async () => {
    const m = await addMatch(api, ids.slice(0, 3), [1, 2, 3], new Date(Date.now() - 60_000));
    const orig = globalThis.fetch;
    vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input) === `/api/matches/${m.id}`) await new Promise((r) => setTimeout(r, 500));
      return orig(input, init);
    });
    const { user } = ui.open(`/matches/${m.id}/edit`);
    await user.click(await screen.findByRole('button', { name: '次へ' }));
    expect(await screen.findByText('上がった順にタップ')).toBeTruthy();
  });
});
