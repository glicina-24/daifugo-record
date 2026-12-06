// @vitest-environment happy-dom
import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { type Ui, setupUi } from '../helpers/renderApp';
import { TEST_PASSPHRASE, TEST_PIN } from '../helpers/testApp';

/** 全角スペース区切りの表示をそのまま比べる（既定では空白がまとめられる） */
const asIs = (s: string) => s;

let ui: Ui;
beforeEach(async () => {
  ui = await setupUi();
});
afterEach(async () => {
  await ui.env.close();
});

describe('ポイント設定（SC-10）', () => {
  test('E-05 管理者状態が切れた後に保存 → PIN 入力 → 保存され、入力した配点が残っている（K-51）', async () => {
    await ui.loginAdmin();
    const { user } = ui.open('/point-rules');
    await user.click(await screen.findByRole('button', { name: '3人の配点を編集' }));
    const inputs = ['1位', '2位', '3位'].map((l) => screen.getByLabelText(l) as HTMLInputElement);
    for (const [i, v] of ['20', '1', '-20'].entries()) {
      await user.clear(inputs[i] as HTMLInputElement);
      await user.type(inputs[i] as HTMLInputElement, v);
    }
    // 管理者状態（30分）が切れる
    ui.env.clock.advance(31 * 60 * 1000);
    await user.click(screen.getByRole('button', { name: '保存' }));
    await user.click(screen.getByRole('button', { name: '変更する' }));

    const pin = await screen.findByRole('dialog', { name: '管理者PIN' });
    expect(inputs.map((i) => i.value)).toEqual(['20', '1', '-20']);
    await user.type(within(pin).getByLabelText('PIN'), TEST_PIN);
    await user.click(within(pin).getByRole('button', { name: 'OK' }));

    expect(await screen.findByText('1位 +20　2位 +1　3位 −20', { normalizer: asIs })).toBeTruthy();
    const saved = await ui.env.client().login();
    expect((await saved.get('/api/point-rules')).json.pointRules['3']).toEqual([20, 1, -20]);
  });

  test('PIN 入力で「やめる」を押すと保存されず、入力は残る', async () => {
    await ui.login();
    const admin = await ui.env.client().loginAdmin();
    // 管理者として画面を開いたのと同じ状態を作るため、Cookie を管理者のものにしてから期限を切らす
    ui.jar.cookie = admin.cookie;
    const { user } = ui.open('/point-rules');
    await user.click(await screen.findByRole('button', { name: '3人の配点を編集' }));
    const first = screen.getByLabelText('1位') as HTMLInputElement;
    await user.clear(first);
    await user.type(first, '30');
    ui.env.clock.advance(31 * 60 * 1000);
    await user.click(screen.getByRole('button', { name: '保存' }));
    await user.click(screen.getByRole('button', { name: '変更する' }));
    const pin = await screen.findByRole('dialog', { name: '管理者PIN' });
    await user.click(within(pin).getByRole('button', { name: 'やめる' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect((screen.getByLabelText('1位') as HTMLInputElement).value).toBe('30');
    expect((await admin.get('/api/point-rules')).json.pointRules['3']).toEqual([10, 0, -10]);
  });

  test('入力に誤りがあれば送信前にメッセージを出す', async () => {
    await ui.loginAdmin();
    const { user } = ui.open('/point-rules');
    await user.click(await screen.findByRole('button', { name: '3人の配点を編集' }));
    await user.clear(screen.getByLabelText('2位'));
    await user.click(screen.getByRole('button', { name: '保存' }));
    expect(screen.getByRole('alert').textContent).not.toBe('');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  test('一般の利用者には編集ボタンが出ない（閲覧のみ。K-13）', async () => {
    await ui.login();
    ui.open('/point-rules');
    expect(await screen.findByText('1位 +10　2位 0　3位 −10', { normalizer: asIs })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /配点を編集/ })).toBeNull();
  });
});

describe('管理者メニュー（SC-12）・合言葉変更（SC-13）', () => {
  test('一般の利用者が管理者メニューを開くと PIN 入力が出て、正しい PIN で開ける', async () => {
    await ui.login();
    const { user } = ui.open('/admin');
    const pin = await screen.findByRole('dialog', { name: '管理者PIN' });
    await user.type(within(pin).getByLabelText('PIN'), '0000');
    await user.click(within(pin).getByRole('button', { name: 'OK' }));
    expect((await within(pin).findByRole('alert')).textContent).toBe('PINが違います');
    await user.clear(within(pin).getByLabelText('PIN'));
    await user.type(within(pin).getByLabelText('PIN'), TEST_PIN);
    await user.click(within(pin).getByRole('button', { name: 'OK' }));
    expect(await screen.findByRole('heading', { name: '管理者メニュー' })).toBeTruthy();
    expect(screen.getByText('管理者モード')).toBeTruthy();
  });

  test('PIN 入力をやめると「その他」へ戻る', async () => {
    await ui.login();
    const { user, router } = ui.open('/admin');
    const pin = await screen.findByRole('dialog', { name: '管理者PIN' });
    await user.click(within(pin).getByRole('button', { name: 'やめる' }));
    expect(await screen.findByRole('heading', { name: 'その他' })).toBeTruthy();
    expect(router.state.location.pathname).toBe('/more');
  });

  test('管理者モードを終了すると表示が消える', async () => {
    await ui.loginAdmin();
    const { user } = ui.open('/admin');
    await user.click(await screen.findByRole('button', { name: '管理者モードを終了' }));
    expect(await screen.findByRole('heading', { name: 'その他' })).toBeTruthy();
    await waitFor(() => expect(screen.queryByText('管理者モード')).toBeNull());
  });

  test('合言葉を変更すると合言葉入力へ移り、新しい合言葉で入れる（K-12）', async () => {
    await ui.loginAdmin();
    const { user, router } = ui.open('/admin/passphrase');
    await user.type(await screen.findByLabelText('新しい合言葉'), 'new-pass');
    await user.type(screen.getByLabelText('新しい合言葉（確認）'), 'new-pass');
    await user.click(screen.getByRole('button', { name: '変更する' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: '変更する' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
    expect(ui.jar.cookie).toBeUndefined();
    await expect(ui.env.client().login(TEST_PASSPHRASE)).rejects.toThrow();
    await user.type(screen.getByLabelText('合言葉'), 'new-pass');
    await user.click(screen.getByRole('button', { name: '入る' }));
    expect(await screen.findByText('最近の対戦')).toBeTruthy();
  });

  test('確認用の合言葉が違うと送信前にメッセージを出す', async () => {
    await ui.loginAdmin();
    const { user } = ui.open('/admin/passphrase');
    await user.type(await screen.findByLabelText('新しい合言葉'), 'new-pass');
    await user.type(screen.getByLabelText('新しい合言葉（確認）'), 'new-pazz');
    await user.click(screen.getByRole('button', { name: '変更する' }));
    expect(screen.getByRole('alert').textContent).toBe('確認用の合言葉が一致しません');
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
