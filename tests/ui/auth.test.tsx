// @vitest-environment happy-dom
import { screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { TEST_PASSPHRASE } from '../helpers/testApp';
import { type Ui, setupUi } from '../helpers/renderApp';

let ui: Ui;
beforeEach(async () => {
  ui = await setupUi();
});
afterEach(async () => {
  await ui.env.close();
});

describe('合言葉入力（SC-01）', () => {
  test('E-01 合言葉を入れるとホームが表示される', async () => {
    const { user, router } = ui.open('/');
    await user.type(await screen.findByLabelText('合言葉'), TEST_PASSPHRASE);
    await user.click(screen.getByRole('button', { name: '入る' }));
    expect(await screen.findByText('最近の対戦')).toBeTruthy();
    expect(router.state.location.pathname).toBe('/');
  });

  test('違う合言葉ではメッセージが出て、入力が残る', async () => {
    const { user, router } = ui.open('/login');
    const input = (await screen.findByLabelText('合言葉')) as HTMLInputElement;
    await user.type(input, 'wrong-pass');
    await user.click(screen.getByRole('button', { name: '入る' }));
    expect((await screen.findByRole('alert')).textContent).toBe('合言葉が違います');
    expect(input.value).toBe('wrong-pass');
    expect(router.state.location.pathname).toBe('/login');
  });

  test('未入場でランキングを開くと合言葉入力へ移り、入場後にランキングへ戻る（03 3-2）', async () => {
    const { user, router } = ui.open('/rankings?period=week');
    await user.type(await screen.findByLabelText('合言葉'), TEST_PASSPHRASE);
    expect(router.state.location.search).toBe(`?next=${encodeURIComponent('/rankings?period=week')}`);
    await user.click(screen.getByRole('button', { name: '入る' }));
    expect(await screen.findByRole('heading', { name: 'ランキング' })).toBeTruthy();
    expect(router.state.location.pathname + router.state.location.search).toBe('/rankings?period=week');
  });

  test('戻り先にアプリの外の URL は使わない', async () => {
    const { user, router } = ui.open('/login?next=//evil.example.com/');
    await user.type(await screen.findByLabelText('合言葉'), TEST_PASSPHRASE);
    await user.click(screen.getByRole('button', { name: '入る' }));
    expect(await screen.findByText('最近の対戦')).toBeTruthy();
    expect(router.state.location.pathname).toBe('/');
  });
});
