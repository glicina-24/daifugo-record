# 実装3: 画面（React＋Vite）（2026-12-06）

## 1. 要件の整理

03 画面構成・画面遷移図の SC-01〜SC-13 を React＋Vite の SPA で作り、実装2 の API（09）につなぐ。スマートフォンの縦画面・片手操作が基準（03 1章）。画面テスト（08 4章 E-01〜E-06）も作る。

本作業で作るもの：
- 画面 SC-01〜SC-13（SC-11 は他の画面に重ねる PIN 入力）、下部タブバー、期間セレクター（03 4-1）
- 対戦登録の3ステップ（参加者選択 → 上がった順にタップ → 確認。K-16〜K-19）
- 共通のエラー処理（07 4章）：401 → 合言葉入力へ戻り、終わったら元の画面へ。403 `ADMIN_REQUIRED` → PIN 入力を重ね、成功したら同じ操作を自動で再実行（K-51）。入力は保持する
- 画面のビルドと、サーバーからの画面ファイルの配信（フロントとバックを同じ Web Service で配る。01 1章）
- 画面テスト

本作業で作らないもの：SC-14 バックアップ・`render.yaml`・外部バックアップ（4件目）

### 確認事項（推奨案で仮置きし、計画の承認時にまとめて確認する）

| No | 内容 | 仮置き |
|---|---|---|
| Q1 | **画面テストの方法**。Playwright はブラウザ本体が必要だが、コンテナにブラウザがなく、配布元（cdn.playwright.dev 等）にも接続できない（タイムアウト）。手元で一度も動かせないテストを CI だけに置くと、失敗のたびに push してもらうことになる | **E-01〜E-06 を Vitest＋happy-dom（npm だけで入る疑似ブラウザ）＋Testing Library で作る**。画面を描画し、API は本物（`createApp`＋テスト用 DB）につないで、手元と CI の両方で流す。Playwright（本物のブラウザでの確認）は4件目で、Render に公開した後の確認と合わせて検討する。08 1章・4章、01 3章を更新する |
| Q2 | 画面の URL | 2章の表のとおり。期間・指標・戻り先は URL のクエリに入れる（03 方針5・6） |
| Q3 | 画面の切り替え | `react-router` を使う |
| Q4 | 見た目の作り方 | UI ライブラリを使わず、CSS ファイル1つ（色・余白を変数で定義）。スマートフォン幅が基準、PC では中央に最大幅で表示 |
| Q5 | 対戦日時の入力 | `<input type="datetime-local">`。端末のタイムゾーンに関係なく日本時間として扱う（K-10） |
| Q6 | 本番での起動方法（実装2 で3〜4件目に回したもの） | `npm run build`＝Vite で画面をビルド（`dist/client`）。`npm run start`＝tsx でサーバーを起動し、`dist/client` を配信（API 以外の URL は `index.html` を返す）。tsx は本番の依存に移す。`render.yaml` は4件目 |
| Q7 | 表示の丸め（06 3章） | 率は %・小数第1位、平均順位は小数第2位、ポイントは符号付き（+10、−5、0） |
| Q8 | 「ホーム画面に追加」（08 6章） | 本作業ではアイコンなどの設定（manifest）は作らない。ブックマークとしては開ける。必要なら4件目で |

## 2. 画面と URL（Q2 の仮置き）

| 画面 | URL | 主に使う API |
|---|---|---|
| SC-01 合言葉入力 | `/login?next=…` | `POST /api/session` |
| SC-02 ホーム | `/` | `GET /api/home` |
| SC-03 対戦登録 | `/matches/new`（`?from=:id` で「同じメンバーで続けて記録」） | `GET /api/players`、`GET /api/point-rules`、`POST /api/players`、`POST /api/matches` |
| SC-03 対戦編集 | `/matches/:id/edit` | 上に加え `GET /api/matches/:id`、`PUT /api/matches/:id` |
| SC-04 対戦詳細 | `/matches/:id` | `GET /api/matches/:id`、`DELETE /api/matches/:id` |
| SC-05 対戦履歴 | `/matches?period&date` | `GET /api/matches` |
| SC-06 ランキング | `/rankings?period&date&metric` | `GET /api/rankings` |
| SC-07 個人成績 | `/players/:id?period&date` | `GET /api/players/:id/stats` |
| SC-08 その他 | `/more` | ― |
| SC-09 プレイヤー一覧 | `/players` | `GET/POST/PATCH /api/players` |
| SC-10 ポイント設定 | `/point-rules` | `GET /api/point-rules`、`PUT /api/point-rules/:n`、`GET /api/session` |
| SC-11 管理者 PIN 入力 | （URL なし。重ねて表示） | `POST /api/admin/session` |
| SC-12 管理者メニュー | `/admin` | `GET /api/session`、`DELETE /api/admin/session` |
| SC-13 合言葉変更 | `/admin/passphrase` | `PUT /api/admin/passphrase` |

## 3. 関連コード

| ファイル | 画面での使い方 |
|---|---|
| `src/shared/calc.ts`・`titles.ts` | 確認ステップの称号・ポイント（09 Q3）、称号の表示名 |
| `src/shared/validation/*` | 送信前のチェック（07 方針1・2）。名前、合言葉、配点 |
| `src/shared/validation/errors.ts` | エラーメッセージ |
| `src/shared/ranking.ts` の `RANKING_METRICS` | 指標タブの名前 |
| `src/server/http/csrf.ts` | 更新系の要求に付けるヘッダー名と値 |
| `src/server/app.ts` | 画面ファイルの配信を追加する。画面テストでも API として使う |
| `tests/helpers/testApp.ts` | 画面テストで API を立てるのに使う |

## 4. 既存の仕組み

- API の応答と権限は 09 のとおり。エラーは `code` で区別できる（`AUTH_REQUIRED`、`ADMIN_REQUIRED`、`E-xx` など）
- 画面のファイル・ビルドの仕組みはまだない
- `tsconfig.json` はサーバー用の設定のみ（DOM の型・JSX なし）

## 5. DB

変更なし。

## 6. 既存テスト

実装2 まで 220 件。手元（PGlite）・`pg` ドライバ経由とも全件成功（2026-12-06）。

## 7. 制約・リスク

- Q1 のとおり、本物のブラウザでの確認は手元でできない。happy-dom は描画（見た目の崩れ）を確かめられないため、見た目は受け入れチェック（08 6章、実機）で確認する
- 画面数が多い（13画面）。1画面ずつ確かめられるようにステップを分ける
- `datetime-local` の見た目・操作は端末のブラウザによって違う（実機で確認）

## 8. 設計書とのズレ

| 箇所 | ズレ | 対応 |
|---|---|---|
| 08 1章・4章、01 3章 | 画面テストの道具が Playwright | Q1 の結論を反映する |
| 01 6-2 | `npm run start` の中身 | Q6 の結論を反映する（`render.yaml` は4件目） |
| 03 4-1 | 期間の境界は「第5工程（U-16）」のまま | 06 K-32 で決定済み。参照先を直す |
| 03 4-6 | 「0戦の扱いは第5工程 N-04」「期間別サマリに何を表示するかは第5工程で確定」のまま | 06 K-39・K-41 で決定済み。直す |
