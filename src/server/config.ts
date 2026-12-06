import { isValidAdminPin, isValidPassphrase } from '../shared/validation/passphrase';

/** 環境変数から読み込む設定（01 7章） */
export interface Config {
  databaseUrl: string;
  sessionSecret: string;
  adminPin: string;
  initialPassphrase: string | undefined;
  resetPassphrase: string | undefined;
  /** 本番なら Cookie に Secure を付ける */
  production: boolean;
  port: number;
}

export const SESSION_SECRET_MIN_LENGTH = 32;

/**
 * 環境変数を読み込んで検査する。誤りがあれば、まとめてエラーにして起動を止める（K-50, O-02）。
 * エラーメッセージに値そのものは含めない。
 */
export function loadConfig(env: Record<string, string | undefined>): Config {
  const problems: string[] = [];
  const databaseUrl = env.DATABASE_URL ?? '';
  const sessionSecret = env.SESSION_SECRET ?? '';
  const adminPin = env.ADMIN_PIN;
  const optional = (v: string | undefined) => (v === undefined || v === '' ? undefined : v);
  const initialPassphrase = optional(env.INITIAL_PASSPHRASE);
  const resetPassphrase = optional(env.RESET_PASSPHRASE);

  if (databaseUrl === '') problems.push('DATABASE_URL が設定されていません');
  if (sessionSecret.length < SESSION_SECRET_MIN_LENGTH) {
    problems.push(`SESSION_SECRET は${SESSION_SECRET_MIN_LENGTH}文字以上にしてください`);
  }
  if (!isValidAdminPin(adminPin)) problems.push('ADMIN_PIN は数字4〜8桁にしてください');
  if (initialPassphrase !== undefined && !isValidPassphrase(initialPassphrase)) {
    problems.push('INITIAL_PASSPHRASE は4〜64文字にしてください');
  }
  if (resetPassphrase !== undefined && !isValidPassphrase(resetPassphrase)) {
    problems.push('RESET_PASSPHRASE は4〜64文字にしてください');
  }
  const port = Number(env.PORT ?? '3000');
  if (!Number.isInteger(port) || port <= 0 || port > 65535) problems.push('PORT が正しくありません');

  if (problems.length > 0) {
    throw new Error(`環境変数の設定に誤りがあります:\n- ${problems.join('\n- ')}`);
  }
  return {
    databaseUrl,
    sessionSecret,
    adminPin: adminPin as string,
    initialPassphrase,
    resetPassphrase,
    production: env.NODE_ENV === 'production',
    port,
  };
}
