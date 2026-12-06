# 09 API設計書

| 項目 | 内容 |
|---|---|
| 版 | 1.0（実装2 で作成。2026-12-06） |
| 作成日 | 2026-12-06 |
| 前提資料 | `02`〜`07` の設計書、`01_システム全体構成書.md` |
| 実装 | `src/server/`（Hono） |

画面（SPA）から呼ぶ API の一覧と入出力を定める。権限・入力チェック・エラーの規則は `07_入力チェック・エラー処理設計書.md` に従い、本書はその API ごとの適用を示す。

---

## 1. 共通の規則

### 1-1. 形式

| 項目 | 内容 |
|---|---|
| URL | すべて `/api/` で始まる |
| 本文 | JSON（`Content-Type: application/json`）。文字コードは UTF-8 |
| 日時 | ISO 8601 の文字列（例：`2026-12-06T12:34:56.000Z`）。画面で日本時間に直して表示する |
| ID | 数値（bigint の連番。K-24） |
| 称号 | `daifugo` / `fugo` / `heimin` / `hinmin` / `daihinmin`（表示名は共通コードの `TITLE_LABELS`） |

### 1-2. 権限（A-90）

| 権限 | 条件 | 満たさないとき |
|---|---|---|
| なし | ― | ― |
| 一般 | 有効な Cookie がある（期限内、合言葉の世代番号が DB と一致、署名が正しい） | 401 `AUTH_REQUIRED` |
| 管理者 | 一般＋管理者状態の期限内＋PIN の指紋が現在の `ADMIN_PIN` と一致 | 403 `ADMIN_REQUIRED` |

### 1-3. 認証 Cookie（07 2-1 の実装）

| 項目 | 内容 |
|---|---|
| 名前 | `dr_session` |
| 属性 | `HttpOnly`、`SameSite=Lax`、`Path=/`、`Max-Age` 90日。本番（`NODE_ENV=production`）では `Secure` |
| 値 | 秘密鍵 `SESSION_SECRET` で署名した JSON：`pv`（合言葉の世代番号）、`exp`（入場の期限）、`aexp`（管理者状態の期限。管理者時のみ）、`pfp`（PIN の指紋。管理者時のみ） |
| 延長（K-42） | 一般の権限を確認できた要求の応答で、`exp` を「今から90日後」にした Cookie を付け直す |
| PIN の指紋（K-44） | `SESSION_SECRET` を鍵とした `ADMIN_PIN` の HMAC-SHA256 |

### 1-4. CSRF 対策（07 2-3）

`POST` / `PUT` / `PATCH` / `DELETE` は、ヘッダー `X-Requested-With: daifugo-record` がない要求を 403 `CSRF_REJECTED` で拒否する。本文がある要求は `Content-Type: application/json` でなければ同じく拒否する。

### 1-5. 総当たり対策（07 2-2 の実装）

- 対象：`POST /api/session`（合言葉）と `POST /api/admin/session`（PIN）。記録は種類ごと・接続元 IP ごとに分ける
- 10回続けて失敗したら、その時点から15分間は 429 `E-A05`（正しい値でも受け付けない）。15分たつと回数を0に戻す。成功したら回数を0に戻す
- 失敗時は約1秒待ってから応答する
- 接続元 IP は `X-Forwarded-For` の先頭。なければ接続元のアドレス

### 1-6. エラー応答

```json
{ "errors": [{ "code": "E-M04", "field": "ranks", "message": "順位の入力が正しくありません" }] }
```

| HTTP | code | 場面 |
|---|---|---|
| 400 | `E-P01`、`E-M01`〜`E-M05`、`E-S01`〜`E-S03`、`E-A02`、`E-A03`、`INVALID_REQUEST` | 入力の誤り。`INVALID_REQUEST` は JSON として読めない・型が違うなど、画面からは通常起きないもの |
| 401 | `AUTH_REQUIRED`、`E-A01` | 未認証・期限切れ・合言葉変更後／合言葉の不一致 |
| 403 | `ADMIN_REQUIRED`、`E-A04`、`CSRF_REJECTED` | 管理者状態が必要／PIN の不一致／CSRF |
| 404 | `E-M07`、`NOT_FOUND` | 対戦がない／プレイヤーがない・URL がない |
| 409 | `E-M06`、`E-P02` | 同時編集、同名 |
| 429 | `E-A05` | ロック中 |
| 500 | `E-X01` | サーバーの不具合（原因はログに出す。合言葉・PIN・Cookie はログに出さない） |

画面は `code` で動きを決める（07 4章）。`ADMIN_REQUIRED` なら PIN 入力を重ねて表示し、成功後に同じ要求を再送する（K-51）。

### 1-7. 期間の指定（C-02）

閲覧系の API はクエリで期間を受け取る。

| パラメータ | 内容 | 省略時 |
|---|---|---|
| `period` | `day` / `week` / `month` / `year` / `all` | `month`（03 4-1） |
| `date` | 日本時間の日付 `YYYY-MM-DD`。期間はこの日を含むもの | 今日 |

応答の `period` オブジェクト：

```json
{ "type": "week", "label": "12/7(月)〜12/13(日)", "start": "…", "end": "…",
  "prevDate": "2026-11-30", "nextDate": null }
```

`prevDate` / `nextDate` は前後の期間の開始日（`date` にそのまま使える）。今日を含む期間より先へは進めないため、その場合 `nextDate` は `null`。累計では両方 `null`。

---

## 2. API 一覧

| メソッド・URL | 機能 | 権限 | 成功 |
|---|---|---|---|
| `POST /api/session` | A-01 合言葉で入場 | なし | 204（Cookie を発行） |
| `GET /api/session` | 認証状態の確認 | 一般 | 200 |
| `POST /api/admin/session` | A-02 PIN で管理者状態にする | 一般 | 204 |
| `DELETE /api/admin/session` | A-03 管理者状態を終える | 一般 | 204 |
| `PUT /api/admin/passphrase` | A-04 合言葉変更 | 管理者 | 204（Cookie を消す） |
| `GET /api/players` | P-03 プレイヤー一覧 | 一般 | 200 |
| `POST /api/players` | P-01 プレイヤー登録 | 一般 | 201 |
| `PATCH /api/players/:id` | P-02 名前変更 | 一般 | 200 |
| `GET /api/players/:id/stats` | V-03 個人成績 | 一般 | 200 |
| `GET /api/matches` | M-04 対戦履歴 | 一般 | 200 |
| `GET /api/matches/:id` | M-05 対戦詳細 | 一般 | 200 |
| `POST /api/matches` | M-01 対戦登録 | 一般 | 201（再送は 200） |
| `PUT /api/matches/:id` | M-02 対戦編集 | 一般 | 200 |
| `DELETE /api/matches/:id` | M-03 対戦削除 | 一般 | 204 |
| `GET /api/point-rules` | S-01 配点表示 | 一般 | 200 |
| `PUT /api/point-rules/:playerCount` | S-02 配点変更 | 管理者 | 200 |
| `GET /api/rankings` | V-02, V-04 ランキング・期間サマリ | 一般 | 200 |
| `GET /api/home` | V-01 ホーム | 一般 | 200 |

---

## 3. API 詳細

### 3-1. 認証

**`POST /api/session`** 本文 `{ "passphrase": "…" }`
- 一致 → 204。`pv` を現在の世代番号にした Cookie を発行する
- 不一致 → 401 `E-A01`。ロック中 → 429 `E-A05`

**`GET /api/session`** → `{ "admin": true, "adminExpiresAt": "…" }`（管理者でなければ `false` / `null`）

**`POST /api/admin/session`** 本文 `{ "pin": "1234" }`
- 一致 → 204。Cookie に `aexp`（今から30分。K-43）と `pfp` を入れる
- 不一致 → 403 `E-A04`。ロック中 → 429 `E-A05`

**`DELETE /api/admin/session`** → 204。Cookie から `aexp`・`pfp` を除く

**`PUT /api/admin/passphrase`** 本文 `{ "passphrase": "…", "confirmation": "…" }`
- 入力チェック（E-A02, E-A03）→ ハッシュを保存し `passphrase_version` を1増やす（1トランザクション）→ 204。応答で Cookie を消す。以降は変更した本人を含め全員 401（K-12）

### 3-2. プレイヤー

**`GET /api/players`**

```json
{ "players": [{ "id": 1, "name": "たろう", "lastPlayedAt": "…" }],
  "lastMatchPlayerIds": [1, 2, 3, 4, 5] }
```

- 並び順：最後に参加した日時の新しい順（K-17）。参加のない人はその後に名前の順。SC-09 は画面側で名前の順に並べ替える
- `lastMatchPlayerIds`：`(played_at, id)` が最も新しい対戦の参加者（K-18）。対戦がなければ空

**`POST /api/players`** 本文 `{ "name": "…" }` → 201 `{ "player": { "id", "name", "lastPlayedAt": null } }`
- E-P01（400）、E-P02（409。`name_key` の一意制約で判定するため、同時登録でも二重にならない）

**`PATCH /api/players/:id`** 本文 `{ "name": "…" }` → 200 `{ "player": … }`
- 自分自身と同じ `name_key` への変更（表記だけの変更）は可。E-P01、E-P02、プレイヤーがなければ 404 `NOT_FOUND`
- 対戦記録は ID で参照しているため更新しない（過去の対戦の表示名も新しい名前になる）

**`GET /api/players/:id/stats?period&date`**

```json
{ "player": { "id": 1, "name": "たろう" }, "period": { … },
  "stats": { /* PlayerStats（実装 src/shared/stats.ts） */ },
  "history": [{ "matchId": 9, "playedAt": "…", "playerCount": 5, "rank": 1, "title": "daifugo", "points": 10 }] }
```

- `history` は期間内でその人が参加した対戦の新しい順
- 「現在の連続」（`currentDaifugoStreak` など）は常に返し、画面は累計のときだけ表示する（K-36）

### 3-3. 対戦

対戦の表現（`MatchView`）：

```json
{ "id": 9, "playedAt": "…", "version": 1, "playerCount": 5,
  "results": [{ "playerId": 1, "name": "たろう", "rank": 1, "title": "daifugo", "points": 10 }] }
```

`results` は C-01 の結果（順位の昇順、同順位内はプレイヤー ID の昇順）。`name` は現在の表示名。

**`GET /api/matches?period&date`** → `{ "period": {…}, "matches": [MatchView…] }`（新しい順。`(played_at, id)` の降順）

**`GET /api/matches/:id`** → `{ "match": MatchView }`。なければ 404 `E-M07`

**`POST /api/matches`** 本文：

```json
{ "requestKey": "uuid", "playedAt": "…", "participants": [{ "playerId": 1, "rank": 1 }] }
```

- `requestKey`：画面が登録画面を開くたびに `crypto.randomUUID()` で作る。1〜100文字
- 入力チェック（E-M01, E-M02, E-M04, E-M05）→ 参加者の存在（E-M03、400）→ 保存（1トランザクション）→ 201 `{ "match": MatchView }`
- 同じ `requestKey` がすでにあれば、保存せず 200 で1回目の対戦を返す（K-48）。同時に届いた場合も一意制約で検出して同じ動きにする

**`PUT /api/matches/:id`** 本文：`{ "version": 1, "playedAt": "…", "participants": […] }`
- 入力チェック → `version` が一致する場合だけ日時・`version`+1・`updated_at` を更新し、参加結果を入れ直す → 200 `{ "match": MatchView }`
- 対戦がない → 404 `E-M07`。`version` が違う → 409 `E-M06`（画面は最新の内容を読み直す）

**`DELETE /api/matches/:id`** → 204。なければ 404 `E-M07`

### 3-4. 配点

**`GET /api/point-rules`** → `{ "pointRules": { "3": [10, 0, -10], …, "8": […] }, "updatedAt": "…" | null }`

**`PUT /api/point-rules/:playerCount`**（管理者） 本文 `{ "points": [10, 5, 0, -5, -10] }`
- 入力チェック（E-S01〜S03）→ その人数の配点を入れ直し、`point_rules_updated_at` を更新（1トランザクション）→ 200（`GET` と同じ形）
- 人数が3〜8でない → 404 `NOT_FOUND`

### 3-5. 閲覧

**`GET /api/rankings?period&date`**

```json
{ "period": {…}, "summary": { "matchCount": 18, "playerCount": 7 },
  "pointRulesUpdatedAt": "…" | null,
  "rankings": { "totalPoints": [{ "playerId": 1, "name": "たろう", "matchCount": 12, "value": 40, "rank": 1 }],
                "daifugoRate": […], "daihinminRate": […], "winCount": […], "averageRank": […], "maxDaifugoStreak": […] } }
```

- 全登録プレイヤーを含む（0戦の人は `rank: null`、`value: null`。K-39）。6指標をまとめて返し、指標の切り替えは画面で行う（06 6章）
- `value` は丸める前の値。表示の丸めは画面で行う

**`GET /api/home`**

```json
{ "today": { "period": {…}, "summary": {…}, "top": { "playerId": 1, "name": "たろう", "totalPoints": 25 } | null },
  "week": { "period": {…}, "summary": {…}, "top3": [/* rankings.totalPoints の先頭3人まで（0戦を除く） */] },
  "recentMatches": [MatchView /* 新しい順に5件 */] }
```

- 今日の首位：今日のポイントランキングの先頭（同点は 06 5-2 の並び順）。今日の対戦が0件なら `null`（06 3-1）

---

## 4. サーバーの構成

| ファイル | 役割 |
|---|---|
| `src/server/config.ts` | 環境変数の読み込みと検査（`ADMIN_PIN` が数字4〜8桁でなければ起動を止める。K-50） |
| `src/server/app.ts` | `createApp(依存)`：Hono のアプリを組み立てる。DB・設定・現在時刻・総当たり対策の記録・失敗時の待ち時間を外から渡す（テストで差し替えるため。型は `types.ts` の `AppDeps`） |
| `src/server/http/` | Cookie・権限チェック（`session.ts`）、CSRF、総当たり対策、接続元 IP、エラー応答、本文の読み取り、期間パラメータ |
| `src/server/routes/` | API ごとの処理（session / players / matches / pointRules / views） |
| `src/server/repo/` | DB の読み書き（対戦の取得、配点表の取得など） |
| `src/server/index.ts` | 起動：設定の読み込み → マイグレーション → 初期投入 → サーバー起動 |

開発時の起動は `npm run dev`（tsx で実行）。本番のビルド・起動方法は画面と合わせて決める（01 6-2）。
