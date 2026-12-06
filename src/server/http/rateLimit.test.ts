import { describe, expect, test } from 'vitest';
import { LOCK_MS, RateLimiter } from './rateLimit';

function setup() {
  let t = new Date('2026-12-06T12:00:00Z').getTime();
  const limiter = new RateLimiter(() => new Date(t));
  return { limiter, advance: (ms: number) => (t += ms) };
}

describe('RateLimiter（K-45）', () => {
  test('9回の失敗ではロックしない、10回目でロックする', () => {
    const { limiter } = setup();
    for (let i = 0; i < 9; i++) limiter.recordFailure('passphrase', '1.1.1.1');
    expect(limiter.isLocked('passphrase', '1.1.1.1')).toBe(false);
    limiter.recordFailure('passphrase', '1.1.1.1');
    expect(limiter.isLocked('passphrase', '1.1.1.1')).toBe(true);
  });

  test('15分ちょうどでロックが解け、回数も0に戻る', () => {
    const { limiter, advance } = setup();
    for (let i = 0; i < 10; i++) limiter.recordFailure('pin', 'a');
    advance(LOCK_MS - 1);
    expect(limiter.isLocked('pin', 'a')).toBe(true);
    advance(1);
    expect(limiter.isLocked('pin', 'a')).toBe(false);
    limiter.recordFailure('pin', 'a');
    expect(limiter.isLocked('pin', 'a')).toBe(false);
  });

  test('成功すると回数が0に戻る', () => {
    const { limiter } = setup();
    for (let i = 0; i < 9; i++) limiter.recordFailure('passphrase', 'a');
    limiter.recordSuccess('passphrase', 'a');
    limiter.recordFailure('passphrase', 'a');
    expect(limiter.isLocked('passphrase', 'a')).toBe(false);
  });

  test('IP ごと・種類ごとに別に数える', () => {
    const { limiter } = setup();
    for (let i = 0; i < 10; i++) limiter.recordFailure('passphrase', 'a');
    expect(limiter.isLocked('passphrase', 'b')).toBe(false);
    expect(limiter.isLocked('pin', 'a')).toBe(false);
  });
});
