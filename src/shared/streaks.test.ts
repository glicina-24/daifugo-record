import { describe, expect, test } from 'vitest';
import { streakOf } from './streaks';
import type { Title } from './titles';

describe('streakOf（C-04）', () => {
  test('U-R01 大富豪, 大富豪, 平民, 大富豪 は最長2・現在1', () => {
    const t: Title[] = ['daifugo', 'daifugo', 'heimin', 'daifugo'];
    expect(streakOf(t, 'daifugo')).toEqual({ max: 2, current: 1 });
  });

  test('U-R06 大貧民も同じ規則で数える', () => {
    const t: Title[] = ['daihinmin', 'daihinmin', 'daihinmin', 'hinmin', 'daihinmin', 'daihinmin'];
    expect(streakOf(t, 'daihinmin')).toEqual({ max: 3, current: 2 });
  });

  test('最後が別の称号なら現在は0', () => {
    expect(streakOf(['daifugo', 'fugo'], 'daifugo')).toEqual({ max: 1, current: 0 });
  });

  test('対戦なしは0', () => {
    expect(streakOf([], 'daifugo')).toEqual({ max: 0, current: 0 });
  });
});
