/** 入力チェックのエラーコードとメッセージ（07 入力チェック・エラー処理設計書 3章） */
export const ERROR_MESSAGES = {
  'E-P01': '名前を1〜20文字で入力してください',
  'E-P02': '同じ名前のプレイヤーがすでにいます',
  'E-M01': '参加者を3〜8人選んでください',
  'E-M02': '同じプレイヤーが重複しています',
  'E-M03': '存在しないプレイヤーが含まれています。画面を再読み込みしてください',
  'E-M04': '順位の入力が正しくありません',
  'E-M05': '対戦日時に未来の日時は指定できません',
  'E-M06': 'ほかの人がこの対戦を更新しました。最新の内容を表示します',
  'E-M07': 'この対戦は削除されています',
  'E-S01': 'ポイントは−100〜100の整数で入力してください',
  'E-S02': 'すべての順位のポイントを入力してください',
  'E-S03': '下の順位ほどポイントが同じか小さくなるように入力してください',
  'E-A01': '合言葉が違います',
  'E-A02': '合言葉は4〜64文字で入力してください',
  'E-A03': '確認用の合言葉が一致しません',
  'E-A04': 'PINが違います',
  'E-A05': '入力の失敗が続いたため、しばらく時間をおいてからお試しください',
  'E-X01': 'エラーが発生しました。時間をおいてもう一度お試しください',
  'E-X02': '通信できませんでした。電波の良い場所でもう一度お試しください',
} as const;

export type ErrorCode = keyof typeof ERROR_MESSAGES;

export interface FieldError {
  code: ErrorCode;
  /** エラーを表示する入力項目（画面で項目の近くに出すため） */
  field?: string;
}

export type ValidationResult<T> = { ok: true; value: T } | { ok: false; errors: FieldError[] };

export function ok<T>(value: T): ValidationResult<T> {
  return { ok: true, value };
}

export function fail<T>(errors: FieldError[]): ValidationResult<T> {
  return { ok: false, errors };
}

/** 文字数（Unicode のコードポイント単位） */
export function charLength(s: string): number {
  return [...s].length;
}
