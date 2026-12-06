import { type FieldError, type ValidationResult, charLength, fail, ok } from './errors';

export const PASSPHRASE_MIN_LENGTH = 4;
export const PASSPHRASE_MAX_LENGTH = 64;

/** 合言葉の形式（K-50：4〜64文字） */
export function isValidPassphrase(passphrase: string): boolean {
  const len = charLength(passphrase);
  return len >= PASSPHRASE_MIN_LENGTH && len <= PASSPHRASE_MAX_LENGTH;
}

/** 合言葉の変更（E-A02, E-A03） */
export function validatePassphraseChange(passphrase: string, confirmation: string): ValidationResult<string> {
  const errors: FieldError[] = [];
  if (!isValidPassphrase(passphrase)) {
    errors.push({ code: 'E-A02', field: 'passphrase' });
  } else if (passphrase !== confirmation) {
    errors.push({ code: 'E-A03', field: 'confirmation' });
  }
  return errors.length > 0 ? fail(errors) : ok(passphrase);
}

/** 環境変数 ADMIN_PIN の形式（K-50：数字4〜8桁）。違えば起動時に停止する */
export function isValidAdminPin(pin: string | undefined): boolean {
  return typeof pin === 'string' && /^[0-9]{4,8}$/.test(pin);
}
