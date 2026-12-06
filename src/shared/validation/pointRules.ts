import { MAX_PLAYERS, MIN_PLAYERS } from '../titles';
import { type FieldError, type ValidationResult, fail, ok } from './errors';

export const MIN_POINT = -100;
export const MAX_POINT = 100;

/**
 * 配点の入力チェック（07 3-3）。
 * E-S02：その人数の全順位が揃っている、E-S01：−100〜+100 の整数（K-49）、E-S03：逆転なし（K-31）
 */
export function validatePointRules(
  playerCount: number,
  points: readonly (number | null | undefined)[],
): ValidationResult<number[]> {
  if (
    !Number.isInteger(playerCount) ||
    playerCount < MIN_PLAYERS ||
    playerCount > MAX_PLAYERS ||
    points.length !== playerCount ||
    points.some((p) => p === null || p === undefined)
  ) {
    return fail([{ code: 'E-S02', field: 'points' }]);
  }

  const errors: FieldError[] = [];
  points.forEach((p, i) => {
    if (!Number.isInteger(p) || (p as number) < MIN_POINT || (p as number) > MAX_POINT) {
      errors.push({ code: 'E-S01', field: `points.${i}` });
    }
  });
  if (errors.length > 0) return fail(errors);

  const values = points as number[];
  for (let i = 1; i < values.length; i++) {
    if ((values[i] as number) > (values[i - 1] as number)) {
      return fail([{ code: 'E-S03', field: `points.${i}` }]);
    }
  }
  return ok([...values]);
}
