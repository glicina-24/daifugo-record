import { eq, sql } from 'drizzle-orm';
import { hashPassphrase, verifyPassphrase } from '../auth/passphrase';
import { initialPointTable } from '../../shared/pointRules';
import { isValidPassphrase } from '../../shared/validation/passphrase';
import type { Db } from './client';
import { appSettings, pointRules } from './schema';

export interface InitOptions {
  /** 環境変数 INITIAL_PASSPHRASE：DB に合言葉がない時だけ使う（K-8） */
  initialPassphrase?: string | undefined;
  /** 環境変数 RESET_PASSPHRASE：合言葉を強制的に置き換える（01 7章） */
  resetPassphrase?: string | undefined;
}

export interface InitResult {
  createdSettings: boolean;
  resetPassphrase: boolean;
  seededPointRules: boolean;
}

/**
 * 起動時の初期投入（01 6-2 の手順5、O-01）。
 * - app_settings が空なら INITIAL_PASSPHRASE で合言葉を作る（なければエラーで停止）
 * - RESET_PASSPHRASE があれば合言葉を置き換え、世代番号を1増やす（全員再入力。K-12）。
 *   すでに同じ合言葉なら何もしない（消し忘れて再起動しても、全員が締め出され続けないように）
 * - point_rules が空なら 3〜8人の初期配点を入れる（K-26, K-30）
 */
export async function initializeDatabase(db: Db, options: InitOptions): Promise<InitResult> {
  const { initialPassphrase, resetPassphrase } = options;
  for (const [name, value] of [
    ['INITIAL_PASSPHRASE', initialPassphrase],
    ['RESET_PASSPHRASE', resetPassphrase],
  ] as const) {
    if (value !== undefined && !isValidPassphrase(value)) {
      throw new Error(`${name} は4〜64文字にしてください`);
    }
  }

  return db.transaction(async (tx) => {
    const result: InitResult = { createdSettings: false, resetPassphrase: false, seededPointRules: false };

    const [settings] = await tx.select().from(appSettings).where(eq(appSettings.id, 1));
    if (!settings) {
      if (initialPassphrase === undefined) {
        throw new Error('合言葉が未設定です。環境変数 INITIAL_PASSPHRASE を設定してください');
      }
      await tx.insert(appSettings).values({ id: 1, passphraseHash: await hashPassphrase(initialPassphrase) });
      result.createdSettings = true;
    } else if (resetPassphrase !== undefined && !(await verifyPassphrase(resetPassphrase, settings.passphraseHash))) {
      await tx
        .update(appSettings)
        .set({
          passphraseHash: await hashPassphrase(resetPassphrase),
          passphraseVersion: sql`${appSettings.passphraseVersion} + 1`,
        })
        .where(eq(appSettings.id, 1));
      result.resetPassphrase = true;
    }

    const [{ count } = { count: 0 }] = await tx.select({ count: sql<number>`count(*)::int` }).from(pointRules);
    if (count === 0) {
      const rows = Object.entries(initialPointTable()).flatMap(([n, points]) =>
        points.map((p, i) => ({ playerCount: Number(n), rank: i + 1, points: p })),
      );
      await tx.insert(pointRules).values(rows);
      result.seededPointRules = true;
    }
    return result;
  });
}
