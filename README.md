# BeReal Image Composer (`bereal-image-composer`)

BeReal の 2 枚の画像（A面 / B面）を、本家アプリ（Android v3.89.0）と同一の比率・角丸・枠線・ロゴ仕様で表示（A/B面スワップ）および結合エクスポートできるツールです。

Tauri v2 デスクトップアプリとしても、Vercel 等の静的 Web ホスティング（＋ CORS 回避プロキシ）としても動作します。

---

## 主な機能

- **本家仕様の完全再現 (`1080 × 1440 px` / `3:4`)**
  - **Classic スタイル**: 小窓幅 `30%` (`324 × 432 px`)、マージン `44 px`、角丸 `44 px`、枠線 `5.5 px` (`#000000`)、背景角丸 `66 px`
  - **Modern (New) スタイル**: 小窓幅 `34%` (`367.2 × 489.6 px`)、マージン `55 px`、角丸 `55 px`、枠線 `5.5 px` (白 20% 透過) ＋ ドロップシャドウ (`30 px`)、背景角丸 `82.5 px`
  - **BeReal. ロゴ透かし**: 本家ロゴ (`logo_white_500.png`) を下部中央（高さ `32 px`、下余白 `24 px`、透明度 `50%`、`SCREEN` 合成）で描画可能
  - **高画質出力**: JPEG (Quality 100) / PNG（背景角丸の透過維持）対応
- **インタラクティブ A面 / B面 切り替え**
  - プレビュー上の小窓クリックまたはスワップボタンで背景と小窓を瞬時に切り替え
- **URL クエリパラメータ制御 & AI 連携 (`/llms.txt`)**
  - URL に `?a=...&b=...` を付けるだけで自動読み込み・合成・クリーン表示・自動ダウンロードが可能
  - AI エージェント向けに [public/llms.txt](public/llms.txt) および HTML メタ情報にパラメータ仕様を同梱

---

## URL クエリパラメータ仕様（Web / Vercel 版）

```text
https://<your-domain>/?a=<A面URL>&b=<B面URL>&swap=0&style=classic&roundBg=1&corner=top-left&watermark=1&format=jpeg&view=clean&autoDownload=1
```

| パラメータ | 値 | デフォルト | 説明 |
|---|---|---|---|
| `a` | URL / Data URL | - | A面（Primary）画像（外部 URL で CORS 未許可時は `/api/proxy` を自動利用） |
| `b` | URL / Data URL | - | B面（Secondary）画像 |
| `swap` | `0` \| `1` | `0` | `1` で B面が背景、A面が小窓 |
| `style` | `classic` \| `new` | `classic` | 小窓サイズ・枠線スタイル |
| `roundBg` | `1` \| `0` | `1` | 背景の角丸クリップ有無 |
| `corner` | `top-left` \| `top-right` \| `bottom-left` \| `bottom-right` | `top-left` | 小窓の配置コーナー |
| `watermark` | `0` \| `1` | `1` | `BeReal.` ロゴ透かしの有無 |
| `format` | `jpeg` \| `png` | `jpeg` | 出力フォーマット |
| `view` | `default` \| `clean` | `default` | `clean` で操作パネルを隠し画像のみ表示 |
| `autoDownload` | `0` \| `1` | `0` | `1` で読み込み完了後に自動ダウンロード |

---

## 開発・起動方法

### Web / Vercel
```bash
npm install
npm run build
```
Vercel にデプロイする場合はそのままリポジトリをインポートしてください（`vercel.json` と `api/proxy.ts` が自動で認識されます）。

### Tauri デスクトップアプリ (Windows)
- `start-dev.bat` をダブルクリック、または以下を実行：
```bash
npm install
npm run tauri dev
```
リリースビルド：
```bash
npm run tauri build
```
