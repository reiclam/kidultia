# KIDULTIA v2（複数ページ構成・PWA対応）

現行の単一ページ版（`../kidultia-site/`）を、複数ページ構成に作り替えた静的サイトです。

## 構成

- `data/` — 構造化データ（ここを編集すればサイトが増える）
  - `products.json`：商品65件
  - `articles.json`：記事12件
  - `site.json`：連載・編集長K.のひとこと・診断・メーカー（スラッグ含む）などの付随データ
- `tools/`
  - `generate.js` — 生成器（Node.js、依存ライブラリなし）
  - `extract-data.js` — 旧サイトのHTMLから data/*.json を作った移行ツール（実行済み）
  - `make-icons.py` — PWAアイコン生成（Pillow）
  - `thumb-source.js` — サムネイルSVG生成関数のソース（extract-data.js が出力）
- 生成物（直下）: `index.html` / `goods/` / `news/` / `calendar/` / `maker/` / `sitemap.xml` / `robots.txt` / `llms.txt` / `assets/data.js` / `assets/thumb.js`
- 静的資材: `assets/site.css`（旧サイトのCSS＋v2追加分）/ `assets/site.js` / `assets/icons/` / `manifest.webmanifest` / `sw.js`

## 再生成のしかた

```sh
cd kidultia-site-v2
node tools/generate.js
```

商品・記事を `data/*.json` に追加して再実行すると、個別ページ・一覧・
カレンダー月別・メーカー別・sitemap が自動で生成されます。

## 「助かった数」イベント（GA4）・llms.txt・SNSフッター

- 共通部品キット（`../ai-web-taskset/kit/`）の仕様に沿って実装済み。
  - イベント（`assets/site.js` の `kdEvent`）：`favorite_added`（お気に入り登録時）／`calendar_view`（`/calendar/` 配下の閲覧時）／`official_link_click`（生成器が `data-official-link` 属性を付与した「公式情報を見る」「公式ショップで見る」のクリック時）／`calendar_export`（発売日 .ics ダウンロード時。params: content_type="product", content_id）／`helpful_vote`（商品・記事個別ページ下部の読者評価。params: vote=good/improve, content_type=product/article, content_id）。
  - 共通イベント `helped_action`（site="kidultia", action_type=イベント名）を同時送信するのは、`assets/site.js` の `HELPED_ACTION_TYPES` で定義したイベントのみ：**`favorite_added`／`official_link_click`／`calendar_export`**。`calendar_view` は単独イベントとして送信するが helped_action には算入しない。`helpful_vote` も helped_action に算入しない（読者評価として別集計）。算入対象を変えるときは `HELPED_ACTION_TYPES` を編集する（`kdEvent` の第3引数で個別指定も可）。
  - 発売日カレンダー出力（.ics）：商品個別ページと発売カレンダー（`calProdRow`）の各商品に「発売日をカレンダーに追加」ボタンを生成器が出力する。日にちが確定している商品（`date` があり `dateText` がない）だけ有効ボタン（`data-ics` 属性つき）で、クリック時に `assets/site.js` が終日イベントの .ics（タイトル=商品名、説明=KIDULTIAの商品ページURLと税込価格）をクライアント側で生成してダウンロードさせる。`dateText` のある商品（日にち未確定。`date` は月単位の仮置き）と発売日情報のない商品は、無効ボタン＋「発売日が確定したら追加できます」等の案内になり、.ics は作らない。
  - 読者評価UI：商品・記事個別ページの下部に「今日、KIDULTIAは役に立ちましたか？」（ボタン「助かった！」「もう少し」）を生成器が出力する。送信は同一ページで1回までで、送信後は「ありがとうございます」表示に切り替わる。
  - `llms.txt`：生成器がサイトルートに生成（サイト概要と主要セクションへのリンク）。
  - SNSフッター：`data/site.json` の `sns` 配列（name/url）から生成器が全ページフッターに `<nav class="sns-links">` を出力する。開設済みアカウントのみ登録すること（現在：Instagram／Threads）。

## アクセス解析（GA4）

- Google Analytics 4 の測定ID `G-FTS4N1CZGM` の gtag.js スニペットを、生成器（`tools/generate.js` の共通 `<head>`）から全ページ（現在103ページ）の `<head>` 内に出力している。ページを再生成すれば自動で全ページに付く。

## PWA

- `manifest.webmanifest`（name/short_name: KIDULTIA、display: standalone、theme_color #A96F7E、background_color #FBF7F1）
- アイコン: `assets/icons/icon-192.png` / `icon-512.png` / `maskable-512.png` / `apple-touch-icon.png`（`tools/make-icons.py` で icon.webp から生成）
- `sw.js`: 静的アセットのキャッシュ＋主要ページの事前キャッシュ、プッシュ通知ハンドラの土台
- 全ページの `<head>` に manifest / theme-color / apple-touch-icon / SW登録を出力
- トップページ `#install` に「ホーム画面に追加」案内（iPhone手順含む）と通知購読ボタンのプレースホルダ
- プッシュ通知サービスの初期化スニペット差し込み位置は、生成HTML内の
  `PUSH-SERVICE-PLACEHOLDER` コメント（head内／トップの購読ボタン付近）を参照。
  実キーは未設定（アカウント登録は親側で実施）
