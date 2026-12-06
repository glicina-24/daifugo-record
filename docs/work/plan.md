# 実装3: 画面（React＋Vite）（2026-12-06）

## 1. 設計判断

| 論点 | 検討した案 | 選んだ案と理由 |
|---|---|---|
| 画面テスト（Q1、K-62） | A：Playwright を CI だけで動かす／B：Vitest＋happy-dom＋Testing Library で、本物の API につないで手元と CI で動かす／C：ブラウザ入りの npm パッケージで Playwright を手元で無理に動かす | **B**。A は手元で一度も動かせず、失敗のたびに push とその結果の連絡が必要になる。C は非公式の手段で壊れやすい。B は見た目を確かめられないが、それは実機の受け入れチェック（08 6章）で見る |
| 画面の切り替え（Q3） | react-router／自前 | **react-router**。URL に状態を持たせる（03 方針6）・戻る操作・クエリの扱いが標準でそろう |
| 見た目（Q4） | UI ライブラリ／CSS 1ファイル | **CSS 1ファイル**。画面の部品が少なく、依存を増やさない |
| 管理者状態が切れたときの再実行（K-51） | 画面ごとに書く／API の呼び出し口で共通に扱う | **共通**。API 呼び出しの関数が 403 `ADMIN_REQUIRED` を受けたら PIN 入力（SC-11）を重ねて開き、成功したら同じ要求を1回だけ送り直す。画面の入力値は画面の状態に残っているので消えない |
| 未認証（401）のとき | 共通 | API 呼び出しの関数が `/login?next=<今の URL>` へ移る（03 3-2） |
| 「上がった順にタップ」の処理 | 画面の中に書く／純粋な関数に分ける | **純粋な関数**（`rankEntry.ts`）。タップ・同順位・取り消し・最後の1人の自動入力を単体テストで網羅できる |
| 本番の起動（Q6） | サーバーを JS にビルド／tsx で実行 | **tsx で実行**（tsx を本番の依存へ）。ビルドの仕組みを1つ（Vite）に絞れる。起動が遅いなどの問題が出たら見直す |
| 画面ファイルの配信 | 別サービス／同じサーバー | **同じサーバー**（01 1章）。`createApp` に画面ファイルの場所を渡すと、`/api/` 以外は画面ファイルを返し、なければ `index.html` を返す |
| 開発時 | Vite の開発サーバー＋API のプロキシ | `npm run dev:client`（Vite、`/api` を `npm run dev` のサーバーへ転送） |

## 2. design 書の変更点（今回更新した章）

| ファイル | 章 | 変更内容 |
|---|---|---|
| `03_画面構成・画面遷移図.md` | 2章（「画面の URL」を追加） | 画面ごとの URL、期間の引き継ぎ、表示の丸め、日時の入力 |
| `03_画面構成・画面遷移図.md` | 4-1・4-6 | 「第5工程で決める」のままだった期間の境界・0戦の表示・期間別サマリを決定内容（K-32, K-39, K-41）に |
| `08_テスト仕様書.md` | 1章・4章・7章 | 画面テストの道具を Vitest＋happy-dom に（K-62）、見た目は実機で確認 |
| `01_システム全体構成書.md` | 3章・6-2・10章 | テストの道具、`npm run build` / `npm run start` の中身、決定事項 K-62 を追加 |

実装後に `01` 6-1 のファイル構成と npm スクリプトを更新する。

## 3. 追加する依存

| パッケージ | 用途 |
|---|---|
| `react`、`react-dom`、`react-router` | 画面 |
| `vite`、`@vitejs/plugin-react`（開発用） | 画面のビルド・開発サーバー |
| `happy-dom`、`@testing-library/react`、`@testing-library/user-event`（開発用） | 画面テスト |
| `@types/react`、`@types/react-dom`（開発用） | 型 |
| `tsx` | 開発用から本番の依存へ移す |

## 4. 作るファイル

```text
src/client/
  index.html / main.tsx / App.tsx（画面の一覧と URL）/ styles.css
  api/client.ts      API 呼び出し（ヘッダー、401 → 合言葉入力へ、403 ADMIN_REQUIRED → PIN 入力 → 再送）
  api/types.ts       API の応答の型（09）
  lib/format.ts      表示の丸め・日本時間の日時表示・datetime-local との変換
  lib/periodQuery.ts URL の period・date の読み書きと引き継ぎ
  components/        Layout（タブバー）、PeriodSelector、PinDialog（SC-11）、ConfirmDialog、ErrorText
  pages/             Login, Home, MatchEditor（SC-03）, MatchDetail, MatchList, Rankings, PlayerStats,
                     More, Players, PointRules, AdminMenu, PassphraseChange
  pages/rankEntry.ts 「上がった順にタップ」の処理
vite.config.ts
src/server/app.ts    画面ファイルの配信を追加
tests/ui/            画面テスト（tests/helpers/renderApp.tsx：本物の API につないで画面を描画）
```

## 5. 実装ステップ

- [x] Step 1: 依存・`tsconfig`・`vite.config.ts`・`index.html`・空の `App`。`npm run build` が通る。サーバーの画面ファイル配信とテスト
- [x] Step 2: `api/client.ts`・`lib/format.ts`・`lib/periodQuery.ts` と単体テスト
- [x] Step 3: 共通部品（Layout・タブバー・PeriodSelector・PinDialog・ConfirmDialog）、SC-01 合言葉入力、SC-02 ホーム、`tests/helpers/renderApp.tsx`
- [x] Step 4: `rankEntry.ts` と単体テスト、SC-03 対戦登録・編集、SC-04 対戦詳細
- [x] Step 5: SC-05 対戦履歴、SC-06 ランキング、SC-07 個人成績
- [x] Step 6: SC-08 その他、SC-09 プレイヤー一覧、SC-10 ポイント設定、SC-12 管理者メニュー、SC-13 合言葉変更
- [x] Step 7: 画面テスト E-01〜E-06 と追加ケース
- [x] Step 8: npm スクリプト（`build` / `start` / `dev:client`）、tsx を本番の依存へ、CI にビルドを追加
- [x] Step 9: 型チェック・全テスト・ビルド、`npm run start` で起動して画面ファイルと API が返ることを確認、設計書を実装に合わせて更新

## 6. テスト計画

### 6-1. 単体

| ファイル | テスト | 正常系 | 異常系 | 境界値 |
|---|---|---|---|---|
| `src/client/lib/format.test.ts` | ポイント・率・平均順位・日時の表示、datetime-local との変換 | +10／−5／0、33.3%、2.00、日本時間表示 | null は「－」 | 0.05%→0.1%（丸め）、UTC 15:00＝JST 0:00、端末のタイムゾーンが違っても日本時間 |
| `src/client/lib/periodQuery.test.ts` | URL の period・date | 読み取り、引き継ぎ用のクエリ | 不正な値は省略扱い | 省略時（今月） |
| `src/client/pages/rankEntry.test.ts` | 上がった順にタップ | 順にタップで 1,2,3…、直前の人と同順位で 1,1,3、タップした人をもう一度押して取り消し、やり直し | 1人目で同順位は押せない | 残り1人で自動的に最下位、全員埋まったら完了。編集用に既存の順位から始める |
| `src/client/api/client.test.ts` | API 呼び出し | 更新系に独自ヘッダーが付く、JSON の応答 | 401 で合言葉入力へ移る、400 はエラーの code とメッセージを返す、通信できない → E-X02 | 403 ADMIN_REQUIRED → PIN 成功で1回だけ再送／PIN をやめたら再送しない |
| `tests/api/static.test.ts` | 画面ファイルの配信 | ファイルがあれば返す、`/` は index.html | `/api/` の存在しない URL は index.html ではなく 404 の JSON | 画面の URL（`/matches/3`）は index.html |

### 6-2. 画面テスト（`tests/ui/`、本物の API＋テスト用 DB）

| ファイル | テスト | 種別 |
|---|---|---|
| `auth.test.tsx` | E-01 合言葉入力 → ホームが表示される | 正常系 |
| | 違う合言葉でメッセージが出て、入力が残る | 異常系 |
| | 未入場で `/rankings` を開く → 合言葉入力 → 入場後に `/rankings` へ戻る（03 3-2） | 正常系 |
| `record.test.tsx` | E-02 ＋記録 → 前回と同じメンバー → 上がった順にタップ（同順位を含む）→ 確認 → 登録 → 対戦詳細に正しい称号・点数 | 正常系 |
| | E-03 登録画面から新規プレイヤー追加 → 選択状態になる | 正常系 |
| | 同名のプレイヤー追加はメッセージが出る（E-P02） | 異常系 |
| | 3人未満では「次へ」を押せない、全員の順位が埋まるまで「次へ」を押せない | 境界値 |
| | E-04 対戦詳細 → 削除 → 確認 → 履歴から消える | 正常系 |
| | 編集 → 保存 → 詳細に反映。他の人が先に保存していたら E-M06 が出て最新を表示 | 正常系・異常系 |
| `admin.test.tsx` | E-05 管理者状態が切れた状態で配点を保存 → PIN 入力 → 保存され、入力した配点が残っている（K-51） | 正常系 |
| | 一般の利用者には配点の編集ボタンが出ない（閲覧のみ。K-13） | 正常系 |
| | 合言葉変更 → 合言葉入力へ移る（K-12） | 正常系 |
| `views.test.tsx` | E-06 期間セレクターで先月へ → 個人成績へ移る → 先月のまま | 正常系 |
| | ランキングの指標を切り替える、0戦の人は「－」 | 正常系・境界値 |
| | 今日を含む期間では「次へ」を押せない | 境界値 |

## 7. 完了条件

- 6章のテストがすべてあり、`npm run typecheck`・`npm test`（全テスト）・`npm run build` が手元で通る
- `npm run start` で起動し、画面ファイル（`/`、`/rankings` などの画面の URL）と API の両方が返ることを、検証用 DB（pglite-server）で確認する
- `docs/design/` が実装と一致し、`docs/work/test_report.md` を書いた
- 見た目と実機での操作は自動で確かめられないため、「自動化できなかった項目」に書き、受け入れチェック（08 6章）をお願いする
