import { expect, test } from 'vitest';
import { initialPointTable } from './pointRules';
import { validatePointRules } from './validation/pointRules';

test('初期配点が 05 3章の表と一致する（K-26）', () => {
  expect(initialPointTable()).toEqual({
    3: [10, 0, -10],
    4: [10, 5, -5, -10],
    5: [10, 5, 0, -5, -10],
    6: [10, 5, 0, 0, -5, -10],
    7: [10, 5, 0, 0, 0, -5, -10],
    8: [10, 5, 0, 0, 0, 0, -5, -10],
  });
});

test('初期配点はすべて配点の入力チェックを通る', () => {
  for (const [n, points] of Object.entries(initialPointTable())) {
    expect(validatePointRules(Number(n), [...points]).ok).toBe(true);
  }
});
