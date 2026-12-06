import { describe, expect, test } from 'vitest';
import { toNameKey, validateName } from './player';

describe('validateName', () => {
  test.each([[''], ['   '], ['　'], ['あ'.repeat(21)]])('U-V09 「%s」は E-P01', (name) => {
    const r = validateName(name);
    expect(r.ok ? [] : r.errors.map((e) => e.code)).toEqual(['E-P01']);
  });

  test('U-V10 20文字は正常（境界）', () => {
    expect(validateName('あ'.repeat(20)).ok).toBe(true);
  });

  test('前後の空白を除いて数える（空白込みで22文字でも中身が20文字なら正常）', () => {
    const r = validateName(` ${'a'.repeat(20)} `);
    expect(r.ok && r.value.name).toBe('a'.repeat(20));
  });

  test('絵文字はコードポイント単位で数える', () => {
    expect(validateName('😀'.repeat(20)).ok).toBe(true);
    expect(validateName('😀'.repeat(21)).ok).toBe(false);
  });

  test.each([['ta\nro'], ['ta\tro'], ['ta\u0000ro']])('改行・制御文字を含む名前は E-P01', (name) => {
    expect(validateName(name).ok).toBe(false);
  });

  test('表示名は前後の空白だけを除いて入力どおり保存する', () => {
    const r = validateName('  Ｔａｒｏ  Ｙ ');
    expect(r.ok && r.value).toEqual({ name: 'Ｔａｒｏ  Ｙ', nameKey: 'taro y' });
  });
});

describe('toNameKey（K-46）', () => {
  test('U-V11 「Ｔａｒｏ」「 TARO 」「taro」は同じ', () => {
    expect(toNameKey('Ｔａｒｏ')).toBe('taro');
    expect(toNameKey(' TARO ')).toBe('taro');
    expect(toNameKey('taro')).toBe('taro');
  });

  test('U-V12 「たろう」「タロウ」は別', () => {
    expect(toNameKey('たろう')).not.toBe(toNameKey('タロウ'));
  });

  test('半角カナは全角カナ、全角空白・連続空白は1つの半角空白にする', () => {
    expect(toNameKey('ﾀﾛｳ')).toBe('タロウ');
    expect(toNameKey('山田　　太郎')).toBe('山田 太郎');
  });
});
