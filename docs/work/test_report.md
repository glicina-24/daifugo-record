# 実装1: 土台・DB・共通の計算と入力チェック（2026-12-06）

## 1. 概要

TypeScript・Vitest・Drizzle によるプロジェクトの土台を作った。その上で、`src/shared` に計算（C-01〜C-05）と入力チェックを、`src/server` に DB スキーマ・マイグレーション・起動時の初期投入・合言葉のハッシュを実装した。
08 テスト仕様書 2章の単体テストを全ケース実装し、DB の制約・初期投入のテストと合わせて全136件が通った。API・画面・認証 Cookie・バックアップは2件目以降で扱う。

## 2. 変更ファイル一覧

| パス | 内容 |
|---|---|
| `package.json` / `package-lock.json` | 依存（drizzle-orm, pg, typescript, vitest, drizzle-kit, @electric-sql/pglite ほか）、npm スクリプト |
| `tsconfig.json` / `vitest.config.ts` / `drizzle.config.ts` / `.gitignore` | 各種設定 |
| `.github/workflows/ci.yml` | 型チェック＋全テスト（PostgreSQL サービスコンテナ、`TEST_DATABASE_URL`） |
| `src/shared/titles.ts` | 称号の種類・表示名、`titleFor`（K-25, K-27） |
| `src/shared/pointRules.ts` | 初期配点 `initialPointTable`（K-26, K-30） |
| `src/shared/calc.ts` | C-01 `calcMatchResults`（K-28） |
| `src/shared/period.ts` | C-02 `periodOf` / `shiftPeriod` / `hasNextPeriod` / `isInPeriod` / `periodLabel`（K-32） |
| `src/shared/streaks.ts` | C-04 `streakOf`（K-35） |
| `src/shared/stats.ts` | C-03 `computePlayerStats` / `periodSummary` / `matchesInPeriod`（K-33, K-34, K-36, K-41） |
| `src/shared/ranking.ts` | C-05 `rankPlayers` / `rankByMetric`（K-37〜K-39） |
| `src/shared/validation/*.ts` | エラーコードとメッセージ、プレイヤー・対戦・配点・合言葉・PIN の入力チェック（07 3章、K-46〜K-50） |
| `src/server/auth/passphrase.ts` | scrypt による合言葉のハッシュと一定時間比較 |
| `src/server/db/schema.ts` | Drizzle スキーマ（04 3章の5テーブル） |
| `src/server/db/client.ts` | DB の共通の型 `Db`、本番用の `createDb` |
| `src/server/db/migrate.ts` | マイグレーション実行（pg・PGlite） |
| `src/server/db/init.ts` | 起動時の初期投入（合言葉・3〜8人の配点・`RESET_PASSPHRASE`） |
| `db/migrations/0000_init.sql`（＋`meta/`） | drizzle-kit で生成したマイグレーション |
| `tests/helpers/testDb.ts` | テスト用 DB（`TEST_DATABASE_URL` があれば PostgreSQL、なければ PGlite） |
| `src/**/*.test.ts`、`tests/db/*.test.ts` | テスト（4章） |
| `docs/design/01_システム全体構成書.md` | 6-1 に実装済みのファイル構成と npm スクリプトを追記。7章 `RESET_PASSPHRASE` の挙動を追記 |
| `docs/design/04_データベース設計書.md` | 3-5 ハッシュ方式（scrypt）、5章 合言葉の強制上書き手段 |
| `docs/design/08_テスト仕様書.md` | 1章 テスト用 DB（手元 PGlite／CI PostgreSQL）と実行コマンド |

## 3. テスト結果

### 3-1. 実行したコマンドと結果

| コマンド | 結果 |
|---|---|
| `npm run typecheck` | エラー 0 |
| `npm test`（全テスト、PGlite） | **Test Files: 14 passed, Tests: 136 passed, Failures: 0** |
| `TEST_DATABASE_URL=… npx vitest run tests/db --no-file-parallelism`（pg ドライバ経由。下記） | Tests: 25 passed, Failures: 0 |

pg ドライバ経由の確認：CI と同じ「`pg` ドライバ＋`TEST_DATABASE_URL`」の経路を手元で試すため、スクラッチパッドに `@electric-sql/pglite-socket` を一時的に入れ、PGlite を PostgreSQL プロトコルで公開して実行した（プロジェクトの依存には加えていない）。本物の PostgreSQL サーバーでの実行は CI で行う。

### 3-2. 追加したテスト

| No | 種別 | テスト | 結果 | 備考 |
|---|---|---|---|---|
| 1 | 正常系・境界値 | `titles.test.ts`：3〜8人の全順位が 05 2章の表と一致（6件） | ✅ | |
| 2 | 正常系 | `pointRules.test.ts`：初期配点が 05 3章の表と一致、全人数が入力チェックを通る（2件） | ✅ | |
| 3 | 正常系 | `calc.test.ts`：U-L01〜L04, L09, L10、並び順（10件） | ✅ | |
| 4 | 境界値 | `calc.test.ts`：U-L05〜L08（同順位・最下位同順位）（4件） | ✅ | |
| 5 | 正常系 | `validation/match.test.ts`：U-V01, V06、順不同、全員同順位（K-29） | ✅ | |
| 6 | 異常系 | `validation/match.test.ts`：U-V02〜V05, V07、整数でない順位、日時なし・不正、複数エラー | ✅ | |
| 7 | 境界値 | `validation/match.test.ts`：U-V08（＋4／＋5／＋6分）、2000/01/01 0:00 とその1秒前 | ✅ | |
| 8 | 正常系 | `validation/player.test.ts`：U-V10, V11, V12、表示名の保存形、半角カナ・全角空白 | ✅ | |
| 9 | 異常系 | `validation/player.test.ts`：U-V09（空・空白のみ・全角空白・21文字）、改行・タブ・NUL | ✅ | |
| 10 | 境界値 | `validation/player.test.ts`：20文字、前後空白込み、絵文字20／21文字 | ✅ | |
| 11 | 正常系・異常系 | `validation/pointRules.test.ts`：U-V13〜V15、E-S02（不足・未入力・人数範囲外） | ✅ | |
| 12 | 境界値 | `validation/pointRules.test.ts`：−100／+100 | ✅ | |
| 13 | 正常系・異常系・境界値 | `validation/passphrase.test.ts`：U-V16、4／64文字、PIN 4・8桁／3・9桁・英字・全角・空 | ✅ | |
| 14 | 正常系・境界値 | `period.test.ts`：U-P01〜P06、半開区間、累計、期間の移動、次へ進めるか | ✅ | |
| 15 | 正常系 | `streaks.test.ts`：U-R01, R06、最後が別称号、空 | ✅ | |
| 16 | 正常系 | `stats.test.ts`：U-S02〜S06、配点変更の反映、0戦を含む全員分 | ✅ | |
| 17 | 境界値 | `stats.test.ts`：U-S01（0件） | ✅ | |
| 18 | 正常系 | `stats.test.ts`：U-R02〜R06（連続記録の集計）、期間サマリ | ✅ | |
| 19 | 正常系 | `ranking.test.ts`：U-K01〜K03, K05, K06、総合ポイント、同順位 | ✅ | |
| 20 | 境界値 | `ranking.test.ts`：U-K04（0戦）、U-K07（丸め前の値）、空 | ✅ | |
| 21 | 正常系・異常系 | `src/server/auth/passphrase.test.ts`：一致・不一致・salt・形式不正（4件） | ✅ | |
| 22 | 正常系 | `tests/db/schema.test.ts`：5テーブル作成、CASCADE（K-4）、version 初期値、境界の受け付け | ✅ | |
| 23 | 異常系 | `tests/db/schema.test.ts`：name_key 重複、空の名前、I-P03（削除拒否）、主キー重複、存在しないプレイヤー、request_key 重複 | ✅ | I-P03 は1回失敗→修正（5章） |
| 24 | 境界値 | `tests/db/schema.test.ts`：順位 0・9、配点の人数 2・9／順位 0・人数超え、app_settings id=2 | ✅ | |
| 25 | 正常系 | `tests/db/init.test.ts`：O-01（初期投入）、2回目は変えない、変更済み配点を戻さない | ✅ | |
| 26 | 異常系 | `tests/db/init.test.ts`：INITIAL_PASSPHRASE なし（何も書き込まない）、合言葉の長さ不正 | ✅ | |
| 27 | 正常系 | `tests/db/init.test.ts`：I-A07（DB 部分）、RESET_PASSPHRASE の消し忘れ | ✅ | |

## 4. 途中で失敗して直したもの

| 失敗 | 原因 | 対応 |
|---|---|---|
| I-P03（参加済みプレイヤーの削除）が `expected '23001' to be '23503'` で失敗 | `ON DELETE RESTRICT` で削除を拒否したとき、PostgreSQL は外部キー違反（23503）ではなく restrict_violation（23001）を返す。DB は設計どおり削除を拒否しており、今回新しく書いたテストの期待値が誤っていた | テストの期待値を 23001 に修正 |
| push 後の CI（PostgreSQL 17）で I-P03 が `expected '23503' to be '23001'` で失敗 | エラーコードが PostgreSQL の版で違った。PGlite（PostgreSQL 19）は 23001、CI の PostgreSQL 17 は 23503 を返す。どちらの版でも削除は拒否されている。上の修正で 23001 だけを期待値にしていたのが誤りで、期待値を変える前にユーザーの許可も取っていなかった | 理由を説明して許可を得たうえでテストを直した。期待値を「23503 か 23001」にし、削除後もプレイヤーが残っていることの確認を加えた。手元で全136件が成功。CI の再実行結果は push 後に確認する |
| 型チェック：`db.execute` の戻り値が `unknown` | 共通の型 `Db` ではドライバごとの戻り値の型が決まらない | テスト側で `{ rows }` の型を付けた |
| pg ドライバ経由の DB テストで12件が「Connection terminated unexpectedly」 | 検証用の `pglite-server` が、初期設定では同時に1接続しか受け付けない（テストの不具合ではない） | `--max-connections=4` で起動し直して25件成功 |

## 5. 自動化できなかった項目

| 項目 | 理由 |
|---|---|
| GitHub Actions（`ci.yml`）の実行 | コンテナから push しない運用のため。push 後に GitHub の Actions 画面で結果を確認してほしい |
| 本物の PostgreSQL サーバーでの DB テスト | 手元に PostgreSQL がないため。PGlite（同じ PostgreSQL のエンジン）と pg ドライバ経由で代わりに確認した。本物のサーバーでの確認は CI で行う |

## 6. 計画からの変更点

| 変更 | 理由 |
|---|---|
| `src/server/db/client.ts`（共通の型 `Db`、`createDb`）を追加 | 計画の「DB アクセスの型を共通にする」を置く場所として分けた |
| `init.ts`：`RESET_PASSPHRASE` は、今の合言葉がすでにその値なら何もしないようにした | 環境変数を消し忘れて再起動するたびに、全員が再入力を求められるのを防ぐため。01 7章に追記した |
| `init.ts`：`INITIAL_PASSPHRASE`・`RESET_PASSPHRASE` も4〜64文字（K-50）をチェックし、違えば起動を止める | 画面で変更する合言葉と同じ規則にそろえるため |
| `period.ts` に `hasNextPeriod` を追加 | 06 2-3「今日を含む期間より先へは進めない」を共通コードで判定するため |
| `ci.yml` でテストを `--no-file-parallelism` で実行 | CI ではテストファイル同士が1つの DB を共有するため |

## 7. 残課題・気になった点

- `npm audit` で moderate が4件ある。開発用の `drizzle-kit` が古い `esbuild` に依存しているため。本番の実行には含まれない。drizzle-kit の更新で解消されるのを待つ
- TypeScript 7.0.2 で問題は出ていない
- `tests/helpers/testDb.ts`：テストの準備（`beforeEach`）が失敗すると、後片付けで「Called end on pool more than once」が追加で出る。表示が増えるだけで結果には影響しない
- 03 SC-14（バックアップ画面）は「保留」のまま。4件目（バックアップ）の設計時に直す
- 期間の表示用の丸め（率は小数第1位、平均順位は小数第2位）は、画面の実装（3件目）で作る
- ホームの「今日の首位」（06 3-1）は、API（2件目）で `computePlayerStats`・`rankPlayers` を組み合わせて作る
