import { describe, expect, test } from 'vitest';
import { isValidAdminPin, validatePassphraseChange } from './passphrase';

function codes(p: string, c = p) {
  const r = validatePassphraseChange(p, c);
  return r.ok ? [] : r.errors.map((e) => e.code);
}

describe('validatePassphraseChange', () => {
  test('U-V16 3文字・65文字は E-A02、確認不一致は E-A03', () => {
    expect(codes('abc')).toEqual(['E-A02']);
    expect(codes('a'.repeat(65))).toEqual(['E-A02']);
    expect(codes('abcd', 'abce')).toEqual(['E-A03']);
  });

  test('4文字・64文字は正常（境界）', () => {
    expect(codes('abcd')).toEqual([]);
    expect(codes('a'.repeat(64))).toEqual([]);
  });
});

describe('isValidAdminPin（K-50）', () => {
  test.each([['1234'], ['12345678']])('%s は正常', (pin) => {
    expect(isValidAdminPin(pin)).toBe(true);
  });

  test.each([['123'], ['123456789'], ['12a4'], ['１２３４'], [''], [undefined]])('%s は不正', (pin) => {
    expect(isValidAdminPin(pin)).toBe(false);
  });
});
