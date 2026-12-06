import { MAX_PLAYERS, MIN_PLAYERS } from '../titles';
import { type FieldError, type ValidationResult, fail, ok } from './errors';

/** 未来日時として許す誤差（K-47） */
export const FUTURE_TOLERANCE_MS = 5 * 60 * 1000;
/** 対戦日時の下限：2000/01/01 0:00（日本時間） */
export const MIN_PLAYED_AT = new Date('2000-01-01T00:00:00+09:00');

export interface MatchParticipantInput {
  playerId: number;
  rank: number | null | undefined;
}

export interface MatchInput {
  participants: readonly MatchParticipantInput[];
  playedAt: Date | null | undefined;
}

export interface ValidMatch {
  participants: { playerId: number; rank: number }[];
  playedAt: Date;
}

/**
 * 順位の並びの規則（02 M-01）：1位がいる。順位 r の人が k 人なら次の順位は r+k。
 * この規則を満たせば、順位は自動的に人数以下になる。
 */
export function isValidRankSequence(ranks: readonly (number | null | undefined)[]): boolean {
  if (ranks.some((r) => typeof r !== 'number' || !Number.isInteger(r))) return false;
  const sorted = [...(ranks as number[])].sort((a, b) => a - b);
  let expected = 1;
  let i = 0;
  while (i < sorted.length) {
    const r = sorted[i];
    if (r !== expected) return false;
    let k = 0;
    while (sorted[i + k] === r) k++;
    expected = r + k;
    i += k;
  }
  return true;
}

/**
 * 対戦の入力チェック（07 3-2 の E-M01, E-M02, E-M04, E-M05）。
 * プレイヤーの存在（E-M03）・版番号（E-M06）・対象の存在（E-M07）は DB が必要なためサーバーで行う。
 */
export function validateMatchInput(input: MatchInput, now: Date): ValidationResult<ValidMatch> {
  const errors: FieldError[] = [];
  const { participants, playedAt } = input;

  if (participants.length < MIN_PLAYERS || participants.length > MAX_PLAYERS) {
    errors.push({ code: 'E-M01', field: 'participants' });
  } else {
    const ids = participants.map((p) => p.playerId);
    if (new Set(ids).size !== ids.length) {
      errors.push({ code: 'E-M02', field: 'participants' });
    }
    if (!isValidRankSequence(participants.map((p) => p.rank))) {
      errors.push({ code: 'E-M04', field: 'ranks' });
    }
  }

  if (
    !(playedAt instanceof Date) ||
    Number.isNaN(playedAt.getTime()) ||
    playedAt.getTime() < MIN_PLAYED_AT.getTime() ||
    playedAt.getTime() > now.getTime() + FUTURE_TOLERANCE_MS
  ) {
    errors.push({ code: 'E-M05', field: 'playedAt' });
  }

  if (errors.length > 0) return fail(errors);
  return ok({
    participants: participants.map((p) => ({ playerId: p.playerId, rank: p.rank as number })),
    playedAt: playedAt as Date,
  });
}
