# 実装2: API（認証・権限、各 API、結合テスト）（2026-12-06）

## 1. 概要

Hono で API を18本作った（認証・権限、プレイヤー、対戦、配点、ランキング・個人成績・ホーム）。あわせて、起動処理（環境変数の検査 → マイグレーション → 初期投入 → サーバー起動）と `npm run dev` を作った。
08 テスト仕様書 3章の結合テスト（I-M01〜M07、I-P01・P02、I-S01・S02、I-A01〜A07、I-X01〜X04）と O-02 を実装し、全220件が手元（PGlite）と `pg` ドライバ経由の両方で通った。
API 仕様は新しく `docs/design/09_API設計書.md` にまとめた。

## 2. 変更ファイル一覧

| パス | 内容 |
|---|---|
| `package.json` / `package-lock.json` | `hono`・`@hono/node-server`・`tsx`（開発用）を追加。`npm run dev` |
| `src/server/index.ts` | 起動処理 |
| `src/server/app.ts` | `createApp`：API の組み立て、エラー応答（500 は原因をログへ） |
| `src/server/config.ts` | 環境変数の読み込みと検査（`ADMIN_PIN` の形式 K-50 など） |
| `src/server/types.ts` | `AppDeps`、Cookie の中身、Hono の変数の型 |
| `src/server/http/errors.ts` | エラーコード・メッセージ・応答の形（09 1-6） |
| `src/server/http/body.ts` | 本文・ID・日時の読み取り |
| `src/server/http/session.ts` | 署名付き Cookie、一般・管理者の権限チェック、90日延長、PIN の指紋 |
| `src/server/http/csrf.ts` | CSRF 対策（独自ヘッダー・JSON のみ） |
| `src/server/http/rateLimit.ts` | 総当たり対策（10回で15分ロック） |
| `src/server/http/clientIp.ts` | 接続元 IP（`X-Forwarded-For` の先頭） |
| `src/server/http/period.ts` | 期間パラメータの読み取りと応答の `period` |
| `src/server/routes/*.ts` | session / players / matches / pointRules / views の各 API |
| `src/server/repo/*.ts` | プレイヤー・対戦・配点の読み込み、`MatchView` |
| `src/server/db/client.ts` | 待機中の接続のエラーでプロセスを落とさない処理を追加 |
| `src/shared/ranking.ts` | `rankByMetric`：0戦の人の値を `null` にする（K-39） |
| `tests/helpers/testApp.ts` / `fixtures.ts` | テスト用アプリ（時計の差し替え、再起動）、Cookie を覚えるクライアント、データ作成 |
| `src/server/**/*.test.ts`、`tests/api/*.test.ts`、`src/shared/ranking.test.ts` | テスト（3章） |
| `docs/design/09_API設計書.md` | 新規 |
| `docs/design/02_機能一覧・機能設計書.md` | 2章 A-02・A-04 の古い「未確定」を確定内容に |
| `docs/design/01_システム全体構成書.md` | 6-1 のファイル構成と npm スクリプト |

## 3. テスト結果

### 3-1. 実行したコマンドと結果

| コマンド | 結果 |
|---|---|
| `npm run typecheck` | エラー 0 |
| `npm test`（全テスト、PGlite） | **Test Files: 23 passed, Tests: 220 passed, Failures: 0** |
| `TEST_DATABASE_URL=… npx vitest run --no-file-parallelism`（全テスト、`pg` ドライバ経由。検証用 pglite-server） | Test Files: 23 passed, Tests: 220 passed, Failures: 0 |

### 3-2. 起動の確認（手動ではなくコマンドで実行）

検証用 pglite-server を DB にし、ダミーの環境変数で `src/server/index.ts` を起動して curl で確認した。

| 確認 | 結果 |
|---|---|
| 空の DB で起動 → マイグレーション・合言葉・配点の初期投入（O-01） | ✅ ログに「合言葉を初期設定しました」「配点を初期投入しました」 |
| Cookie なし → 401、合言葉で入場 → 204 | ✅ |
| プレイヤー登録 → 対戦登録 → 201、称号・ポイント付き | ✅ |
| `GET` の全 API（home / rankings / players/:id/stats / matches / point-rules / players） | ✅ すべて 200 |
| 違う合言葉 → 401、約1秒遅れて応答（07 2-2） | ✅ 1029ms |
| DB の接続が切れてもプロセスが落ちず、DB が戻ると接続し直す | ✅（修正後。4章） |

### 3-3. 追加・修正したテスト

| No | 種別 | テスト | 結果 | 備考 |
|---|---|---|---|---|
| 1 | 正常系・異常系・境界値 | `config.test.ts`：O-02（PIN 3桁・9桁・英字・なし）、4桁・8桁、SESSION_SECRET 31文字、DATABASE_URL なし、合言葉の長さ、値をメッセージに含めない（11件） | ✅ | |
| 2 | 正常系・境界値 | `http/rateLimit.test.ts`：9回は可・10回でロック、15分ちょうどで解除、成功で0に、IP・種類ごと（4件） | ✅ | |
| 3 | 正常系・異常系・境界値 | `http/period.test.ts`：省略時は今月、前後の日付、今日を含む期間、累計、不正な指定（9件） | ✅ | |
| 4 | 異常系 | `db/client.test.ts`：待機中の接続のエラーで落ちない | ✅ | 4章の修正で追加 |
| 5 | 正常系 | `auth.test.ts`：入場、Cookie の属性、本番の Secure、管理者になる・解除 | ✅ | |
| 6 | 異常系 | `auth.test.ts`：I-A01、違う合言葉、I-A06、違う PIN、未入場の PIN、一般の合言葉変更（403）、入力の誤り（E-A02, E-A03）、CSRF（ヘッダーなし・JSON 以外）、壊れた JSON | ✅ | |
| 7 | 境界値 | `auth.test.ts`：I-A04（29分59秒は可・30分で 403）、90日と延長（K-42）、I-A05（10回で 429・15分後に可、PIN も） | ✅ | |
| 8 | 正常系・異常系 | `auth.test.ts`：I-A02（本人を含め 401・新しい合言葉で入れる）、I-A03（PIN 変更で管理者のみ無効）、I-A07 | ✅ | |
| 9 | 正常系 | `players.test.ts`：登録・一覧、最近参加した順と前回のメンバー、名前変更、I-P02 | ✅ | |
| 10 | 異常系・境界値 | `players.test.ts`：I-P01（登録・名前変更）、自分と同じ name_key は可、E-P01、ないプレイヤー 404 | ✅ | |
| 11 | 正常系 | `matches.test.ts`：I-M01、I-M02、I-M04、I-M06、履歴の期間と並び | ✅ | |
| 12 | 異常系 | `matches.test.ts`：I-M03、E-M01・M02・M03、I-M05、編集の入力チェック、I-M07、形式の誤り、期間の誤り | ✅ | |
| 13 | 境界値 | `matches.test.ts`：未来日時 4分後は可・6分後は E-M05、重複防止キー 101文字 | ✅ | |
| 14 | 正常系・異常系・境界値 | `pointRules.test.ts`：表示、I-S01、I-S02、E-S01〜S03、人数 2・9 は 404・3・8 は可 | ✅ | |
| 15 | 正常系・境界値 | `views.test.ts`：ランキング6指標・0戦・期間外、個人成績と履歴・404、ホーム（首位・上位3人・最近5件・今日0件） | ✅ | 1回失敗→修正（4章） |
| 16 | 正常系 | `views.test.ts`：I-X01〜I-X04 | ✅ | 1回失敗→修正（4章） |
| 17 | 正常系 | `ranking.test.ts`：0戦の人は値も null（K-39） | ✅ | 4章の修正で追加 |

## 4. 途中で失敗して直したもの

| 失敗 | 原因 | 対応 |
|---|---|---|
| `views.test.ts` の4件（ランキング、I-X01、I-X02、I-X04）で、0戦の人の値が `null` でなく `0` | 実装の誤り。`rankByMetric` が0戦の人にも成績の値（合計0点など）をそのまま渡していた。06 K-39・09 3-5 では0戦の人の値は「－」（`null`） | `src/shared/ranking.ts` で0戦の人の値を `null` にした。テストの期待値は変えていない。単体テストを1件追加 |
| 起動確認で `/api/home` が 500（ECONNRESET） | アプリの不具合ではない。ホームは並列に問い合わせるため接続を4本より多く開くが、検証用 pglite-server を `--max-connections=4` で起動していた | 上限を20にして確認し 200 |
| 起動確認の後、DB を止めるとサーバーが「Unhandled 'error' event」で落ちた | 実装の不足。`pg` の接続プールに、待機中の接続が切れたときのエラー処理がなかった。本番でも DB の保守などで接続が切れると落ちる | `client.ts` でエラーをログに出すだけにし、テストを追加。DB を止めても落ちず、戻ると接続し直すことを確認した |

## 5. 自動化できなかった項目

| 項目 | 理由 |
|---|---|
| GitHub Actions（`ci.yml`）の実行 | コンテナから push しないため。push 後に結果の確認をお願いしたい |
| 本物の PostgreSQL サーバーでの実行 | 手元にないため。PGlite と、pglite-server 経由の `pg` ドライバで代わりに確認した。本物は CI で確認する |

## 6. 計画からの変更点

| 変更 | 理由 |
|---|---|
| `src/shared/ranking.ts` を修正した（0戦の人の値を `null` に） | 4章。実装1 で作った共通コードの不具合で、仕様（K-39）どおりにするための修正 |
| `src/server/db/client.ts` に接続エラーの処理を追加した | 4章。起動確認で見つかった |
| `.env.example` を作らなかった | 01 7章では「`.env.example` に名前と説明だけ置く」としているが、このファイルへの書き込みはこの環境の権限設定で禁止されていた。計画にも入れていなかった。必要ならホスト側で作るか、権限設定の変更をお願いしたい（中身の案は01 7章の表のとおり） |
| `src/server/types.ts`・`http/clientIp.ts`・`http/body.ts`・`tests/helpers/fixtures.ts` を追加 | 計画の「`http/`」「テスト用ヘルパー」の中身を分けたもの |

## 7. 残課題・気になった点

- `npm audit` の moderate 4件は実装1 と同じ（開発用の drizzle-kit が依存する esbuild）。今回の追加では増えていない
- ホームの API は今日・今週の集計のため、プレイヤーと配点を2回ずつ読んでいる。データ量では問題ないが、遅くなったらまとめる
- 01 6-2「`npm run start` の中で `db:migrate` → `serve`」は、本番のビルドと合わせて4件目で直す
- 総当たり対策の記録はメモリなので、Render で Web Service が再起動すると消える（07 2-2 で許容済み）
- CSRF の拒否は 403 `CSRF_REJECTED`、管理者が必要なときは 403 `ADMIN_REQUIRED`。画面（3件目）は `code` で区別して、`ADMIN_REQUIRED` のときだけ PIN 入力を出す必要がある
