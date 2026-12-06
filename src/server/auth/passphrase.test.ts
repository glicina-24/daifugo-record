import { describe, expect, test } from 'vitest';
import { hashPassphrase, verifyPassphrase } from './passphrase';

describe('hashPassphrase / verifyPassphrase', () => {
  test('ハッシュした合言葉と照合すると一致する', async () => {
    const hash = await hashPassphrase('たいふご2026');
    expect(hash).toMatch(/^scrypt\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+$/);
    expect(hash).not.toContain('たいふご2026');
    expect(await verifyPassphrase('たいふご2026', hash)).toBe(true);
  });

  test('違う合言葉は一致しない', async () => {
    const hash = await hashPassphrase('abcd');
    expect(await verifyPassphrase('abce', hash)).toBe(false);
    expect(await verifyPassphrase('', hash)).toBe(false);
  });

  test('同じ合言葉でも毎回違うハッシュになる（salt）', async () => {
    expect(await hashPassphrase('abcd')).not.toBe(await hashPassphrase('abcd'));
  });

  test('形式の違う保存値は一致しない', async () => {
    expect(await verifyPassphrase('abcd', 'abcd')).toBe(false);
    expect(await verifyPassphrase('abcd', 'scrypt$$')).toBe(false);
  });
});
