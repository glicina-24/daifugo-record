import { describe, expect, test } from 'vitest';
import { loadConfig } from './config';

const VALID = {
  DATABASE_URL: 'postgres://u:p@localhost/db',
  SESSION_SECRET: 'x'.repeat(32),
  ADMIN_PIN: '1234',
};

describe('loadConfig', () => {
  test('必須の環境変数がそろっていれば読み込める', () => {
    const c = loadConfig({ ...VALID, NODE_ENV: 'production', INITIAL_PASSPHRASE: 'abcd', PORT: '8080' });
    expect(c).toMatchObject({ adminPin: '1234', production: true, initialPassphrase: 'abcd', port: 8080 });
    expect(loadConfig(VALID)).toMatchObject({ production: false, port: 3000, resetPassphrase: undefined });
  });

  test.each([['1234'], ['12345678']])('ADMIN_PIN %s は可（境界）', (pin) => {
    expect(loadConfig({ ...VALID, ADMIN_PIN: pin }).adminPin).toBe(pin);
  });

  test.each([['123'], ['123456789'], ['12a4'], [undefined]])('O-02 ADMIN_PIN %s は起動を止める', (pin) => {
    expect(() => loadConfig({ ...VALID, ADMIN_PIN: pin })).toThrow('ADMIN_PIN');
  });

  test('SESSION_SECRET が31文字・なしは起動を止める', () => {
    expect(() => loadConfig({ ...VALID, SESSION_SECRET: 'x'.repeat(31) })).toThrow('SESSION_SECRET');
    expect(() => loadConfig({ ...VALID, SESSION_SECRET: undefined })).toThrow('SESSION_SECRET');
  });

  test('DATABASE_URL がなければ起動を止める', () => {
    expect(() => loadConfig({ ...VALID, DATABASE_URL: undefined })).toThrow('DATABASE_URL');
  });

  test('合言葉の環境変数が短すぎれば起動を止める、空文字は未設定として扱う', () => {
    expect(() => loadConfig({ ...VALID, INITIAL_PASSPHRASE: 'abc' })).toThrow('INITIAL_PASSPHRASE');
    expect(() => loadConfig({ ...VALID, RESET_PASSPHRASE: 'abc' })).toThrow('RESET_PASSPHRASE');
    expect(loadConfig({ ...VALID, RESET_PASSPHRASE: '' }).resetPassphrase).toBeUndefined();
  });

  test('エラーメッセージに値を含めない', () => {
    try {
      loadConfig({ ...VALID, ADMIN_PIN: 'secret-pin-value' });
    } catch (e) {
      expect(String(e)).not.toContain('secret-pin-value');
    }
  });
});
