import type { Db } from './db/client';
import type { RateLimiter } from './http/rateLimit';

/** createApp に外から渡すもの（テストで差し替えられるように） */
export interface AppDeps {
  db: Db;
  sessionSecret: string;
  adminPin: string;
  /** Cookie に Secure を付けるか（本番） */
  secureCookie: boolean;
  /** 現在時刻 */
  now: () => Date;
  rateLimiter: RateLimiter;
  /** 合言葉・PIN の失敗時に応答を遅らせる時間（07 2-2。テストでは0） */
  failureDelayMs: number;
  /** 画面ファイル（Vite のビルド結果）の場所。省略時は配信しない */
  clientDir?: string;
}

/** 認証 Cookie の中身（09 1-3） */
export interface SessionPayload {
  /** 合言葉の世代番号 */
  pv: number;
  /** 入場の期限（ミリ秒） */
  exp: number;
  /** 管理者状態の期限（ミリ秒） */
  aexp?: number;
  /** PIN の指紋 */
  pfp?: string;
}

export interface AppEnv {
  Variables: {
    deps: AppDeps;
    session: SessionPayload;
    /** 応答に付ける Cookie。undefined は付けない、null は消す */
    pendingSession: SessionPayload | null | undefined;
  };
}
