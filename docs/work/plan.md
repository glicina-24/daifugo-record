# 実装1: 土台・DB・共通の計算と入力チェック（2026-12-06）

## 1. 設計判断

| 論点 | 検討した案 | 選んだ案と理由 |
|---|---|---|
| 手元のテスト用 DB（Q1） | A：PGlite／B：Render 上にテスト用 DB を作る／C：コンテナに PostgreSQL を入れる | **A**。npm だけで入り、テストごとに空の DB を作れて速い。B は費用と、共有 DB にテストを流す危険がある。C はコンテナの構成（ホスト側）を変える必要がある。本番と同じ `pg` ドライバでの確認は CI の PostgreSQL で行う |
| DB アクセスの型 | ドライバごとに型を分ける／共通の型にする | **共通の型**（Drizzle の `PgDatabase`）。テスト（PGlite）と本番（`pg`）で同じ関数を使える |
| 入力チェックの戻り値 | 例外を投げる／結果オブジェクトを返す | **結果オブジェクト**（`{ ok: true, value }` か `{ ok: false, errors: [{ code, field }] }`）。画面でも同じ関数を呼び、項目ごとにメッセージを出せる。メッセージ本文はエラーコード（E-P01 など）から引く |
| 称号の持ち方 | 表で持つ／05 6-2 の規則で計算する | **規則で計算**。人数3〜8すべてを単体テスト（U-L01〜L04）で表と照合する |
| 名前の文字数（Q2） | コードポイント／書記素（見た目の1文字） | **コードポイント**（仮置き）。書記素単位は判定が複雑で、この用途では差がほぼない |
| 制御文字（Q3） | Unicode の制御文字（Cc）を不可 | **仮置き**。改行・タブを含む |
| TypeScript の版 | 7 系（最新）／5 系 | **7 系**で始め、Vitest・drizzle-kit と相性問題が出たら 5 系に下げて記録する |

## 2. design 書の変更点（今回更新した章）

| ファイル | 章 | 変更内容 |
|---|---|---|
| `04_データベース設計書.md` | 3-5 `app_settings` | 合言葉のハッシュ方式を scrypt とし、保存形式を記載 |
| `04_データベース設計書.md` | 5章 | 合言葉の強制上書き手段を `RESET_PASSPHRASE` に更新（01 7章の決定を反映） |
| `08_テスト仕様書.md` | 1章 | 手元は PGlite、CI は PostgreSQL（`TEST_DATABASE_URL`）。実行コマンド |

実装後（フェーズ6）に `01_システム全体構成書.md` 6-1 のディレクトリ構成を実際のファイル構成に合わせて追記する。

## 3. 作るファイル

```text
package.json / package-lock.json / tsconfig.json / vitest.config.ts / drizzle.config.ts / .gitignore
.github/workflows/ci.yml        型チェック＋全テスト（PostgreSQL サービスコンテナ）
src/shared/
  titles.ts        称号の種類・表示名、titleFor(人数, 順位)（K-25, K-27）
  pointRules.ts    初期配点（K-26, K-30）
  calc.ts          C-01 calcMatchResults（K-28）
  period.ts        C-02 periodRange / shiftPeriod / periodLabel（JST 半開区間 K-32）
  streaks.ts       C-04 最長・現在の連続（K-35, K-36）
  stats.ts         C-03 プレイヤー成績・期間サマリ（K-33, K-34, K-41）
  ranking.ts       C-05 rankPlayers（K-37〜K-39）
  validation/
    errors.ts      エラーコードとメッセージ（07 3章）
    player.ts      validateName / toNameKey（K-46）
    match.ts       validateMatchInput（E-M01〜M05、K-47）
    pointRules.ts  validatePointRules（E-S01〜S03、K-49）
    passphrase.ts  validatePassphraseChange（E-A02, A03、K-50）、isValidAdminPin
  （各ファイルの隣に *.test.ts）
src/server/
  auth/passphrase.ts   hashPassphrase / verifyPassphrase（scrypt、一定時間比較）
  db/schema.ts         Drizzle スキーマ（04 3章の5テーブル）
  db/migrate.ts        マイグレーション実行（pg・PGlite 両対応）
  db/init.ts           起動時の初期投入（合言葉・配点）と RESET_PASSPHRASE の適用
db/migrations/         drizzle-kit generate で生成した SQL
tests/helpers/testDb.ts  テスト用 DB（TEST_DATABASE_URL があれば PostgreSQL、なければ PGlite）
tests/db/*.test.ts       DB の制約・初期投入のテスト
```

`npm` スクリプト：`test`（vitest run）、`typecheck`（tsc --noEmit）、`db:generate`（drizzle-kit generate）

## 4. 実装ステップ

- [x] Step 1: `package.json`・`tsconfig.json`・Vitest 設定・`.gitignore` を作り、依存を入れる（空のテストで `npm test` と `npm run typecheck` が通る）
- [x] Step 2: `titles.ts`・`pointRules.ts`・`calc.ts`（C-01）とテスト
- [x] Step 3: `validation/` 一式とテスト
- [x] Step 4: `period.ts`（C-02）とテスト
- [x] Step 5: `streaks.ts`・`stats.ts`（C-03, C-04）とテスト
- [x] Step 6: `ranking.ts`（C-05）とテスト
- [x] Step 7: `schema.ts`・`drizzle.config.ts`、`db:generate` でマイグレーション SQL を生成し、内容を 04 3章と照合
- [x] Step 8: `tests/helpers/testDb.ts`・`migrate.ts`、DB 制約のテスト
- [x] Step 9: `auth/passphrase.ts`・`init.ts` とテスト
- [x] Step 10: `.github/workflows/ci.yml`
- [x] Step 11: 型チェック・全テストを実行し、`01` 6-1 を実際の構成に合わせて更新

## 5. テスト計画

ID は 08 テスト仕様書のもの。（新）は本作業で追加するケース。

### 5-1. 単体（`src/shared`）

| ファイル | テスト | 正常系 | 異常系 | 境界値 |
|---|---|---|---|---|
| `titles.test.ts` | titleFor | 05 2章の表（3〜8人の全マス） | | 3人・8人 |
| `calc.test.ts` | calcMatchResults | U-L01〜L04, L09, L10 | | U-L05〜L08（同順位・最下位同順位・3人同順位） |
| `pointRules.test.ts` | 初期配点 | 05 3章の表と一致、すべて validatePointRules を通る | | |
| `validation/match.test.ts` | validateMatchInput | U-V01, V06 | U-V02〜V05, V07、日時なし・2000年より前（新） | U-V08（＋4分／＋6分）、U-V05/06（2・3・8・9人） |
| `validation/player.test.ts` | validateName / toNameKey | U-V10, V11, V12 | U-V09、改行・制御文字（新） | 20文字／21文字 |
| `validation/pointRules.test.ts` | validatePointRules | U-V15 | U-V13, V14、順位の不足（E-S02、新） | −100／+100（新） |
| `validation/passphrase.test.ts` | validatePassphraseChange / isValidAdminPin | 4・64文字 | U-V16、PIN の数字以外・3桁・9桁（新） | 3／4／64／65文字、PIN 4桁・8桁 |
| `period.test.ts` | periodRange / shiftPeriod / periodLabel | U-P01〜P06、表記（新） | | 日付・週・月・年の境界 |
| `streaks.test.ts` | 連続記録 | U-R01, R02, R06 | | 空の配列（新） |
| `stats.test.ts` | プレイヤー成績・期間サマリ | U-S02〜S06、U-R03〜R05、サマリ（新） | | U-S01（0件） |
| `ranking.test.ts` | rankPlayers | U-K01〜K03, K05, K06 | | U-K04（0戦）、U-K07（丸め前の値） |

### 5-2. DB（`tests/db`、テスト用 DB）

| ファイル | テスト | 種別 |
|---|---|---|
| `schema.test.ts` | マイグレーションで5テーブルができる | 正常系 |
| | `name_key` の重複は一意制約で拒否（K-6） | 異常系 |
| | 対戦参加済みプレイヤーの削除は外部キーで拒否（I-P03） | 異常系 |
| | 対戦を消すと参加結果も消える（CASCADE、K-4） | 正常系 |
| | 同じ対戦に同じプレイヤー2回は主キーで拒否 | 異常系 |
| | `request_key` の重複は拒否（K-21） | 異常系 |
| | `rank` 0・9、`player_count` 2・9、`rank > player_count`、`app_settings.id = 2` は CHECK で拒否 | 境界値 |
| `init.test.ts` | 空の DB：合言葉と3〜8人の配点を投入（O-01 の DB 部分） | 正常系 |
| | 2回目の起動では何も変えない | 正常系 |
| | 空の DB で `INITIAL_PASSPHRASE` がない → エラー | 異常系 |
| | `RESET_PASSPHRASE` で合言葉が置き換わり世代番号が1増える（I-A07 の DB 部分） | 正常系 |
| `src/server/auth/passphrase.test.ts` | ハッシュと照合が一致／違う合言葉は不一致／同じ合言葉でも毎回違うハッシュ（salt） | 正常系・異常系 |

## 6. 完了条件

- 5章のテストがすべて作られ、`npm run typecheck` と `npm test`（全テスト）が手元（PGlite）で通る
- マイグレーション SQL が 04 3章のテーブル定義（型・制約・インデックス）と一致している
- `docs/design/` が実装と一致し、`docs/work/test_report.md` を書いた
- CI（`ci.yml`）は手元で実行できないため、push 後にユーザーが GitHub で結果を確認する（「自動化できなかった項目」に記載）
