import { describe, expect, test } from 'vitest';
import { TITLE_LABELS, titleFor } from './titles';

// 05 計算ロジック設計書 2章の表
const TABLE: Record<number, string[]> = {
  3: ['大富豪', '平民', '大貧民'],
  4: ['大富豪', '富豪', '貧民', '大貧民'],
  5: ['大富豪', '富豪', '平民', '貧民', '大貧民'],
  6: ['大富豪', '富豪', '平民', '平民', '貧民', '大貧民'],
  7: ['大富豪', '富豪', '平民', '平民', '平民', '貧民', '大貧民'],
  8: ['大富豪', '富豪', '平民', '平民', '平民', '平民', '貧民', '大貧民'],
};

describe('titleFor', () => {
  for (const [n, labels] of Object.entries(TABLE)) {
    test(`${n}人の全順位が設計書の表と一致する`, () => {
      const actual = labels.map((_, i) => TITLE_LABELS[titleFor(Number(n), i + 1)]);
      expect(actual).toEqual(labels);
    });
  }
});
