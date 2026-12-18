#!/usr/bin/env node
/* ============================================================
KIDULTIA v2 — データ抽出ツール（移行用・一度きりの実行を想定）
現行サイト（../../kidultia-site/index.html）のインラインJSから
データ配列を取り出し、data/*.json に構造化データとして書き出す。
以降の商品・記事の追加は data/*.json を編集して
tools/generate.js を実行するだけでよい。
使い方: node tools/extract-data.js
============================================================ */
"use strict";
const fs = require("fs");
const path = require("path");

const SRC = path.resolve(__dirname, "../../kidultia-site/index.html");
const OUT = path.resolve(__dirname, "../data");
const html = fs.readFileSync(SRC, "utf8");

// データ層は `var IMG_LICENSE` から `function byId` の直前まで
const start = html.indexOf("var IMG_LICENSE");
const end = html.indexOf("function byId");
if (start < 0 || end < 0 || end <= start) {
  console.error("データ層の範囲を特定できませんでした");
  process.exit(1);
}
const dataSrc = html.slice(start, end);

// サムネイル生成（PALETTES / mascot / thumbSVG）も同じ範囲にあるので、
// 生成器が Node 上で SVG を描くためにソースごと保存する
const thumbStart = dataSrc.indexOf("var PALETTES");
if (thumbStart < 0) { console.error("PALETTES が見つかりません"); process.exit(1); }
const thumbSrc = dataSrc.slice(thumbStart);
fs.writeFileSync(path.resolve(__dirname, "thumb-source.js"), thumbSrc, "utf8");

// データを評価して取り出す（宣言のみの範囲なので副作用なし）
const sandbox = {};
const fn = new Function(dataSrc + `
;return { IMG_LICENSE, ARTICLES, SERIES, KCOMMENTS, ELEMENTS, EVENTS,
  RELEASE_CATS, PRODUCTS, PRODUCT_EXTRA, SCENES, TASTES, PICKS, COLLABS,
  RANKING, SNAPS, QUIZ, TYPES, SERVICES };`);
Object.assign(sandbox, fn());

// メーカー名 → URLスラッグ（メーカー別ページ用）
const MAKER_SLUGS = {
  "株式会社リーメント": "re-ment",
  "ベネリック株式会社（どんぐり共和国）": "benelic-donguri",
  "BANDAI SPIRITS": "bandai-spirits",
  "株式会社スモール・プラネット": "small-planet",
  "株式会社ポケモン（ポケモンセンター）": "pokemon-center",
  "株式会社キデイランド（スヌーピータウンショップ）": "kiddyland-snoopytown",
  "株式会社ビー・エヌ（サンエックス公式サイトにて発表）": "bn",
  "株式会社エポック社": "epoch"
};
const makers = [];
const seen = {};
sandbox.PRODUCTS.forEach(p => {
  if (!seen[p.maker]) {
    seen[p.maker] = 1;
    if (!MAKER_SLUGS[p.maker]) { console.error("スラッグ未定義のメーカー: " + p.maker); process.exit(1); }
    makers.push({ name: p.maker, slug: MAKER_SLUGS[p.maker] });
  }
});

fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, "products.json"),
  JSON.stringify(sandbox.PRODUCTS, null, 1), "utf8");
fs.writeFileSync(path.join(OUT, "articles.json"),
  JSON.stringify(sandbox.ARTICLES, null, 1), "utf8");
fs.writeFileSync(path.join(OUT, "site.json"), JSON.stringify({
  imgLicense: sandbox.IMG_LICENSE,
  series: sandbox.SERIES,
  kComments: sandbox.KCOMMENTS,
  elements: sandbox.ELEMENTS,
  events: sandbox.EVENTS,
  releaseCats: sandbox.RELEASE_CATS,
  productExtra: sandbox.PRODUCT_EXTRA,
  scenes: sandbox.SCENES,
  tastes: sandbox.TASTES,
  picks: sandbox.PICKS,
  collabs: sandbox.COLLABS,
  ranking: sandbox.RANKING,
  snaps: sandbox.SNAPS,
  quiz: sandbox.QUIZ,
  types: sandbox.TYPES,
  services: sandbox.SERVICES,
  makers: makers
}, null, 1), "utf8");

console.log("products:", sandbox.PRODUCTS.length);
console.log("articles:", sandbox.ARTICLES.length);
console.log("makers:", makers.map(m => m.slug).join(", "));
console.log("wrote: data/products.json, data/articles.json, data/site.json, tools/thumb-source.js");
