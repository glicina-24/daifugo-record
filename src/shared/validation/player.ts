import { type ValidationResult, charLength, fail, ok } from './errors';

export const NAME_MAX_LENGTH = 20;

const CONTROL_CHARS = /\p{Cc}/u;

/**
 * 同名判定用の名前（K-46）。
 * 1. NFKC 正規化 2. 前後の空白を除き、連続する空白を1つに 3. 英字を小文字に
 */
export function toNameKey(name: string): string {
  return name.normalize('NFKC').trim().replace(/\s+/gu, ' ').toLowerCase();
}

/** プレイヤー名のチェック（E-P01）。表示名は前後の空白だけを除いて保存する */
export function validateName(raw: string): ValidationResult<{ name: string; nameKey: string }> {
  const name = raw.trim();
  const len = charLength(name);
  if (len < 1 || len > NAME_MAX_LENGTH || CONTROL_CHARS.test(name)) {
    return fail([{ code: 'E-P01', field: 'name' }]);
  }
  return ok({ name, nameKey: toNameKey(name) });
}
