// @vitest-environment happy-dom
import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { addMatch, addPlayers } from '../helpers/fixtures';
import { type Ui, setupUi } from '../helpers/renderApp';
import type { TestClient } from '../helpers/testApp';

let ui: Ui;
let api: TestClient;
let ids: number[];
let prevMonth: string;
beforeEach(async () => {
  ui = await setupUi();
  api = await ui.login();
  ids = await addPlayers(api, 'あきら', 'ぶんた', 'ちえ', 'だいき');
  prevMonth = (await api.get('/api/rankings')).json.period.prevDate;
  // 先月：あきら1位、今月：ぶんた1位（だいきはどちらにも出ない）
  await addMatch(api, ids.slice(0, 3), [1, 2, 3], `${prevMonth}T12:00:00+09:00`);
  await addMatch(api, ids.slice(0, 3), [2, 1, 3], new Date(Date.now() - 60_000));
});
afterEach(async () => {
  await ui.env.close();
});

const label = () => document.querySelector('.period-label')?.textContent;
function rankingRows(): string[] {
  return [...document.querySelectorAll('table.ranking tr')].map((tr) =>
    [...tr.querySelectorAll('td')].map((td) => td.textContent).join(' '),
  );
}

describe('期間・ランキング・個人成績', () => {
  test('E-06 期間セレクターで先月へ → 個人成績へ移る → 先月のまま', async () => {
    const { user, router } = ui.open('/rankings');
    await screen.findByText('あきら');
    const thisMonth = label();
    await user.click(screen.getByRole('button', { name: '前の期間' }));
    await waitFor(() => expect(label()).not.toBe(thisMonth));
    const lastMonth = label();
    await waitFor(() => expect(rankingRows()[0]).toBe('1 あきら +10 (1戦)'));

    await user.click(screen.getByRole('link', { name: 'あきら' }));
    expect(await screen.findByRole('heading', { name: 'あきら の成績' })).toBeTruthy();
    expect(router.state.location.pathname).toBe(`/players/${ids[0]}`);
    expect(new URLSearchParams(router.state.location.search).get('date')).toBe(prevMonth);
    await waitFor(() => expect(label()).toBe(lastMonth));
    expect(screen.getByText('1戦')).toBeTruthy();
  });

  test('ランキングの指標を切り替える。0戦の人は「－」', async () => {
    const { user } = ui.open('/rankings');
    await waitFor(() => expect(rankingRows()[0]).toBe('1 ぶんた +10 (1戦)'));
    expect(rankingRows()).toContain('－ だいき － (0戦)');
    expect(screen.getByText(/現在の配点で計算しています/)).toBeTruthy();

    await user.click(screen.getByRole('tab', { name: '大富豪率' }));
    expect(screen.getByRole('table', { name: '大富豪率のランキング' })).toBeTruthy();
    expect(rankingRows()[0]).toBe('1 ぶんた 100.0% (1戦)');
    expect(rankingRows()).toContain('－ だいき － (0戦)');
    expect(screen.queryByText(/現在の配点で計算しています/)).toBeNull();

    await user.click(screen.getByRole('tab', { name: '平均順位' }));
    expect(rankingRows()[0]).toBe('1 ぶんた 1.00 (1戦)');
  });

  test('今日を含む期間では「次の期間」を押せない。累計では期間の移動がない', async () => {
    const { user } = ui.open('/matches');
    await screen.findByRole('heading', { name: '対戦履歴' });
    await waitFor(() => expect(label()).toBeTruthy());
    expect((screen.getByRole('button', { name: '次の期間' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: '前の期間' }) as HTMLButtonElement).disabled).toBe(false);
    await user.click(within(screen.getByRole('group', { name: '期間の種類' })).getByRole('button', { name: '累計' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: '次の期間' })).toBeNull());
    expect(document.querySelectorAll('ul.list li')).toHaveLength(2);
  });

  test('タブバーの「履歴」は、いまの期間を引き継ぐ', async () => {
    const { user, router } = ui.open(`/rankings?period=month&date=${prevMonth}`);
    await screen.findByText('あきら');
    await user.click(screen.getByRole('link', { name: '履歴' }));
    expect(router.state.location.pathname).toBe('/matches');
    expect(new URLSearchParams(router.state.location.search).get('date')).toBe(prevMonth);
    await waitFor(() => expect(document.querySelectorAll('ul.list li')).toHaveLength(1));
  });

  test('ホームに今日・今週の対戦数と最近の対戦が出る', async () => {
    ui.open('/');
    expect(await screen.findByText('最近の対戦')).toBeTruthy();
    expect(document.querySelectorAll('ul.list li').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/1位 ぶんた/)).toBeTruthy();
  });
});
