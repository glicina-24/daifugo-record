# 実装1: 土台・DB・共通の計算と入力チェック（2026-12-06）

## 1. 要件の整理

設計書（`docs/design/01`〜`08`、2026-12-06 確定）に沿ってアプリを実装する。全体を次の4件に分けて順に進め、本作業はその1件目。

| 件 | 内容 |
|---|---|
| **1（本作業）** | プロジェクトの土台（TypeScript・テスト環境・CI）、DB（スキーマ・マイグレーション・初期投入）、`src/shared` の計算（C-01〜C-05）と入力チェック、それらの単体テスト・DB テスト |
| 2 | API（Hono）：認証・権限、プレイヤー・対戦・配点・合言葉の API、結合テスト |
| 3 | 画面（React＋Vite）：SC-01〜SC-13、画面テスト |
| 4 | バックアップ（手動 B-02・外部 B-01）、render.yaml、運用まわり |

本作業で作るもの：
- `package.json`、`tsconfig.json`、Vitest の設定、`.github/workflows/ci.yml`（型チェック＋テスト）
- `src/shared`：C-01 称号・ポイント算出、C-02 期間判定、C-03 成績集計、C-04 連続記録、C-05 ランキング、入力チェック（07 3章のうちプレイヤー・対戦・配点・合言葉の形式）、初期配点
- `src/server/db`：Drizzle のスキーマ（04 3章の5テーブル）、マイグレーション SQL（`db/migrations/`）、マイグレーション実行、初期投入（合言葉・3〜8人の配点。K-26, K-30）、合言葉のハッシュ（scrypt）
- 08 テスト仕様書 2章（単体）の全ケース、5章 O-01 のうち DB 部分、3-2 I-P03（外部キーで削除拒否）

本作業で作らないもの：API、画面、Cookie 認証、総当たり対策、バックアップ、`render.yaml`（2件目以降）

### 確認事項（推奨案で仮置きし、計画の承認時にまとめて確認する）

| No | 内容 | 仮置き |
|---|---|---|
| Q1 | 手元にテスト用 PostgreSQL がない（コンテナに docker も PostgreSQL もない。08 1章「実装時に決める」） | **PGlite**（WebAssembly 版の PostgreSQL。npm で入り、プロセス内でメモリ上の DB を作る）を手元のテスト用 DB にする。CI は 08 のとおりサービスコンテナの PostgreSQL を使い、環境変数 `TEST_DATABASE_URL` があればそちらで実行する |
| Q2 | 名前の「1〜20文字」の数え方 | Unicode のコードポイント単位（絵文字の合成などは厳密に1文字にならない場合がある） |
| Q3 | 名前の「改行・制御文字は不可」の範囲 | Unicode の制御文字（Cc）を不可とする。改行・タブも含まれる |

## 2. 関連コード

コードはまだない（リポジトリにあるのは `docs/design/` のみ）。新規作成になる。

## 3. 既存の仕組み

なし。設計書で決まっている構成（01 6-1）：

```text
src/shared/   計算・入力チェック・型（画面とサーバーで共有）
src/server/   Hono、DB アクセス、起動処理
src/client/   React
db/migrations/ drizzle-kit のマイグレーション SQL
tests/        結合テスト・画面テスト（単体テストは各ファイルの隣）
```

## 4. DB（04 3章）

| テーブル | 主な制約 |
|---|---|
| `players` | `id` bigint identity、`name_key` 一意、`CHECK (name <> '')` |
| `matches` | `played_at` timestamptz、`version` 既定1、`request_key` 一意、インデックス `(played_at, id)` |
| `match_results` | 主キー `(match_id, player_id)`、`match_id` → CASCADE、`player_id` → RESTRICT、`CHECK (rank BETWEEN 1 AND 8)`、インデックス `(player_id, match_id)` |
| `point_rules` | 主キー `(player_count, rank)`、`CHECK (player_count BETWEEN 3 AND 8)`、`CHECK (rank BETWEEN 1 AND player_count)` |
| `app_settings` | `CHECK (id = 1)`、`passphrase_hash`、`passphrase_version`、`point_rules_updated_at` |

## 5. 既存テスト

なし。

## 6. 開発環境

| 項目 | 状態 |
|---|---|
| Node.js | v22.23.5、npm 10.9.9 |
| npm レジストリ | 接続可（`npm view` で確認） |
| PostgreSQL・docker | なし（Q1） |
| 主なパッケージの最新版 | typescript 7.0.2、vitest 5.1.2、drizzle-orm 0.45.4、drizzle-kit 0.31.11、@electric-sql/pglite 0.6.1、pg 8.23.1 |

## 7. 制約・リスク

- PGlite は本物の PostgreSQL と同じエンジンだが、接続方法が違う（`pg` ドライバではない）。本番と同じ `pg` ドライバでの確認は CI のサービスコンテナで行う
- TypeScript 7 は新しい実装（Go 版）に切り替わった版のため、ツールとの相性問題があれば 5 系に下げる
- CI（GitHub Actions）は手元で実行できない。push はホスト側で行うため、CI の結果はユーザーに確認してもらう

## 8. 設計書とのズレ

| 箇所 | ズレ | 対応 |
|---|---|---|
| 04 3-5 | 合言葉のハッシュ方式を「技術スタックと合わせて決める」のまま | 01 で scrypt に決定済み。04 に反映する |
| 04 5章・11章 | 合言葉の強制上書き手段を「構成書で扱う」のまま | 01 7章で `RESET_PASSPHRASE` に決定済み。04 に反映する |
| 08 1章 | 手元の結合テストの方法が「実装時に決める」 | Q1 の結論を反映する |
| 03 SC-14 | 「保留：構成書で仕様が決まるまで画面設計しない」のまま（U-12 は K-60 で決定済み） | 4件目（バックアップ）の設計時に直す。本作業では触らない |
