/** 総当たり対策（07 2-2、K-45）。サーバーのメモリに記録する（1台構成） */
export type RateLimitKind = 'passphrase' | 'pin';

export const MAX_FAILURES = 10;
export const LOCK_MS = 15 * 60 * 1000;

interface Entry {
  failures: number;
  lockedUntil: number | null;
}

export class RateLimiter {
  private readonly entries = new Map<string, Entry>();

  constructor(private readonly now: () => Date) {}

  private key(kind: RateLimitKind, ip: string) {
    return `${kind}:${ip}`;
  }

  /** ロック中か。ロック期間が過ぎていれば回数を0に戻す */
  isLocked(kind: RateLimitKind, ip: string): boolean {
    const k = this.key(kind, ip);
    const e = this.entries.get(k);
    if (!e || e.lockedUntil === null) return false;
    if (this.now().getTime() >= e.lockedUntil) {
      this.entries.delete(k);
      return false;
    }
    return true;
  }

  /** 失敗を記録する。10回続けて失敗したら、その時点から15分ロックする */
  recordFailure(kind: RateLimitKind, ip: string): void {
    const k = this.key(kind, ip);
    const e = this.entries.get(k) ?? { failures: 0, lockedUntil: null };
    e.failures++;
    if (e.failures >= MAX_FAILURES) e.lockedUntil = this.now().getTime() + LOCK_MS;
    this.entries.set(k, e);
  }

  /** 成功したら回数を0に戻す */
  recordSuccess(kind: RateLimitKind, ip: string): void {
    this.entries.delete(this.key(kind, ip));
  }
}
