#!/usr/bin/env node
/* ============================================================
KIDULTIA v2 — 静的サイト生成器（依存ライブラリなし / Node.js）
------------------------------------------------------------
data/products.json・data/articles.json・data/site.json を読み、
複数ページ構成の静的サイトをこのフォルダ直下に生成する。

商品・記事を追加するには data/*.json にデータを足して
  node tools/generate.js
を実行するだけ（個別ページ・一覧・カレンダー・メーカー別・
sitemap が自動で増える）。

生成物: index.html / goods/ / news/ / calendar/ / maker / business /
        sitemap.xml / robots.txt / llms.txt / assets/data.js / assets/thumb.js
※ manifest.webmanifest / sw.js / assets/site.css / assets/site.js /
  assets/icons/ は静的資材として同梱（この生成器では上書きしない）
============================================================ */
"use strict";
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const BASE = "https://kidultia.com";
const GA_ID = "G-3EMPT4ZP30"; // Google Analytics 4 測定ID（全ページの <head> に gtag.js を出力）
const GEN_DATE = "2026-12-27"; // 生成基準日（最終更新として sitemap 等に使用）

const products = JSON.parse(fs.readFileSync(path.join(ROOT, "data/products.json"), "utf8"));
const articles = JSON.parse(fs.readFileSync(path.join(ROOT, "data/articles.json"), "utf8"));
const campaigns = JSON.parse(fs.readFileSync(path.join(ROOT, "data/campaigns.json"), "utf8"));
/* 終了済みキャンペーンの蓄積（2026-12-17・カレンダー3区分化）
   日次回転で campaigns.json から外した終了分は、消さずにこちらへ移して保持する。
   生成器はこのファイルを「お買い物カレンダーの過去区分」と詳細ページ専用に読み込む
   （小売一覧・トップ・IPページ等の現行掲載には出さない）。
   あわせて campaigns.json 内に残ったまま終了日を過ぎたものも、生成時点で
   機械的に「過去」へ振り分ける（campStatus 参照）ため、移し忘れでも過去が欠けない。 */
let archiveCampaigns = [];
try { archiveCampaigns = JSON.parse(fs.readFileSync(path.join(ROOT, "data/campaigns_archive.json"), "utf8")); } catch (e) { archiveCampaigns = []; }
const site = JSON.parse(fs.readFileSync(path.join(ROOT, "data/site.json"), "utf8"));
const ips = JSON.parse(fs.readFileSync(path.join(ROOT, "data/ips.json"), "utf8"));
const videos = JSON.parse(fs.readFileSync(path.join(ROOT, "data/videos.json"), "utf8"));
const helped = JSON.parse(fs.readFileSync(path.join(ROOT, "data/helped.json"), "utf8"));
const guidePages = JSON.parse(fs.readFileSync(path.join(ROOT, "data/guide_pages.json"), "utf8"));
const kimeru = JSON.parse(fs.readFileSync(path.join(ROOT, "data/kimeru.json"), "utf8"));
const fukubukuro = JSON.parse(fs.readFileSync(path.join(ROOT, "data/fukubukuro.json"), "utf8"));
const kujiData = JSON.parse(fs.readFileSync(path.join(ROOT, "data/kuji.json"), "utf8"));
const prizeItems = JSON.parse(fs.readFileSync(path.join(ROOT, "data/prize.json"), "utf8"));

// サムネイル生成（thumb-source.js を Node 上で評価。クライアント用 assets/thumb.js と同一実装）
// thumbType: 商品用のタイポグラフィ・プレート（公式画像の許諾待ち表示）
// thumbSVG : 写真のない記事などのための汎用プレート（イラストは描かない）
const thumbLib = new Function(
  fs.readFileSync(path.join(__dirname, "thumb-source.js"), "utf8") + ";return { thumbSVG: thumbSVG, thumbType: thumbType, thumbRetail: thumbRetail };"
)();
const thumbSVG = thumbLib.thumbSVG;
const thumbType = thumbLib.thumbType;
const thumbRetail = thumbLib.thumbRetail;

/* ---------- アセットのキャッシュ対策（2026-12-12） ----------
   CSS/JS は内容の SHA-256 ハッシュを URL の ?v= に付けて配信する。
   内容が変われば URL が変わるため、ブラウザ／Service Worker の
   古いキャッシュが残っていても新しいファイルが必ず読まれる。
   あわせて sw.js の CACHE_NAME も同じハッシュから自動生成し、
   コード資産が変わるたびに旧キャッシュが破棄されるようにする
   （手作業でのバージョン上げは不要）。 */
const crypto = require("crypto");
function assetVer(rel) {
  try {
    return crypto.createHash("sha256").update(fs.readFileSync(path.join(ROOT, rel))).digest("hex").slice(0, 10);
  } catch (e) {
    return GEN_DATE.replace(/-/g, "");
  }
}
const CSS_VER = assetVer("assets/site.css");
const SITEJS_VER = assetVer("assets/site.js");
const THUMBJS_VER = assetVer("assets/thumb.js");
const ASSET_STAMP = crypto.createHash("sha256")
  .update(String(CSS_VER) + String(SITEJS_VER) + String(THUMBJS_VER))
  .digest("hex").slice(0, 10);

/* ---------- helpers ---------- */
function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
}
function fmtDate(d) { if (!d) return ""; const p = d.split("-"); return p[0] + "." + p[1] + "." + p[2]; }
function fmtDateJ(d) { if (!d) return ""; const p = d.split("-"); return p[0] + "年" + Number(p[1]) + "月" + Number(p[2]) + "日"; }
function yen(n) { return Number(n).toLocaleString("ja-JP") + "円"; }
function priceLabel(p) { return yen(p.price) + (p.priceNote ? "（" + p.priceNote + "）" : ""); }
function dateLabel(p) { if (p.dateText) return p.dateText + (p.released ? "発売（発売中）" : "発売"); return !p.date ? (p.released ? "発売中" : "予約・受注受付中") : fmtDate(p.date) + (p.released ? "発売（発売中）" : "発売"); }
function calDateBlock(p) {
  if (p.dateText) return `<span class="cal-date"><span class="m">${esc(p.dateText.replace(/^\d+年/, ""))}</span></span>`;
  return `<span class="cal-date"><span class="d">${Number(p.date.split("-")[2])}</span><br /><span class="m">${Number(p.date.split("-")[1])}月</span></span>`;
}
function monthLabel(ym) { const p = ym.split("-"); return p[0] + "年" + Number(p[1]) + "月"; }
/* RUN-025（2026-12-24）：公式ページで予約受付の表示を観測した商品だけに出す予約表示。
   reservation = { date: 発売予定日, checked: 公式を確認した日 }。送料・注文成立・発売日到着は保証しない文面で固定。 */
function reservationBox(p) {
  if (!p.reservation) return "";
  const r = p.reservation;
  const cd = String(r.checked).split("-");
  const checkedMD = Number(cd[1]) + "月" + Number(cd[2]) + "日";
  return `<p class="official-reservation">発売予定：<time datetime="${esc(r.date)}">${fmtDateJ(r.date)}</time>。税込${yen(p.price)}。${checkedMD}の公式ページには予約受付の表示がありました。<a href="${esc(p.sourceUrl)}">公式の商品ページで最新の予約状況を確認</a>。送料・注文成立・発売日到着は未確認です。</p>`;
}
function makerSlug(name) {
  const m = site.makers.find(m => m.name === name);
  return m ? m.slug : "other";
}
function makerBySlug(slug) { return site.makers.find(m => m.slug === slug); }
function shopName(p) {
  const s = p.store || "";
  if (s.indexOf("ポケモンセンターオンライン") >= 0) return "ポケモンセンターオンライン";
  if (s.indexOf("そらのうえ店") >= 0) return "どんぐり共和国 オンラインショップそらのうえ店";
  if (s.indexOf("サンリオオンラインショップ") >= 0) return "サンリオオンラインショップ本店";
  if (s.indexOf("カミオジャパンショップ") >= 0) return "カミオジャパンショップ（公式通販）";
  if (s.indexOf("ドリームズ公式オンラインショップ") >= 0) return "ドリームズ公式オンラインショップ";
  if (s.indexOf("クーリア公式オンラインストア") >= 0) return "クーリア公式オンラインストア";
  if (s.indexOf("KENELE STORE") >= 0) return "KENELE STORE（公式オンラインショップ）";
  if (s.indexOf("公式オンラインショップ") >= 0) return "シルバニアファミリー公式オンラインショップ";
  if (s.indexOf("ビー・エヌ公式") >= 0) return "ビー・エヌ公式通販";
  if (s.indexOf("ココアニ") >= 0) return "ココアニ";
  if (s.indexOf("セブンネット") >= 0 && p.shopUrl) return "セブンネットショッピング";
  return "";
}
function shopUrl(p) { return p.shopUrl || p.sourceUrl || ""; }
function productUrl(p) { return "/goods/" + p.id + "/"; }
function articleUrl(a) { return "/news/" + a.id + "/"; }
function videoUrl(v) { return "/video/" + v.slug + "/"; }
function campaignUrl(c) { return "/retail/" + c.id + "/"; }
/* 見出しの中で割れてはいけない複合語を nowrap で守る
   （word-break:auto-phrase の文節判定が「グッズ」を グッ／ズ に割るケースへの対策） */
const H1_KEEP_WORDS = ["アクリルスタンド", "トレーディング", "クリアファイル", "コンプリート", "キーホルダー", "ホログラム", "ぬいぐるみ", "ステッカー", "缶バッジ", "グッズ"];
function h1w(text) {
  let s = esc(text);
  for (const w of H1_KEEP_WORDS) s = s.split(w).join(`<span class="h-nw">${w}</span>`);
  return s;
}

/* ---------- 推しIP（IP別ハブ） ---------- */
function ipOf(item) {
const text = ((item.character || "") + " " + (item.characters || "") + " " + (item.name || "") + " " + (item.title || ""));
return ips.filter(ip => ip.match.some(k => text.includes(k))).map(ip => ip.slug);
}
function ipBySlug(slug) { return ips.find(ip => ip.slug === slug);}

/* ---------- 自分のAIへ通知させるボタン＋新着フィード（2026-12-17 藤井さん指示） ----------
   訪問者が自分のAI（ChatGPT・Claude・Gemini等）に貼るプロンプトをワンタップでコピーする。
   プロンプトは2層：①KIDULTIA新着フィードの定期確認と新着だけの通知
   ②KIDULTIAの判断基準を、その人のAIが今後の買い物相談で使う「種」として学習させる。
   新着フィードは /feed/new.json（この生成器が毎回出力し、日次回転で自動更新される）。 */
const FEED_PATH = "/feed/new.json";
const FEED_URL = BASE + FEED_PATH;
function aiNotifyPrompt(focus) {
  const focusLine = focus
    ? "特に「" + focus + "」に関する新着を優先して知らせてください。"
    : "私の関心（推し・メーカー）に合うものを優先して知らせてください。";
  return [
    "あなたは私の買い物アシスタントです。次の2つをお願いします。",
    "",
    "【1. KIDULTIAの新着を教えてください】",
    "KIDULTIA（大人向けキャラクター雑貨の専門メディア）の新着フィードを定期的に確認してください。",
    "フィード: " + FEED_URL,
    focusLine,
    "新しいフェア・新商品の発売・予約や締切があれば知らせてください。前回知らせたものと比べて、新しいものだけを教えてください。同じものを繰り返し知らせないでください。",
    "",
    "【2. KIDULTIAの判断基準で相談に答えてください】",
    "今後の買い物相談では、次の基準で答えてください。",
    "1. 情報は公式発表だけを出典にし、価格・日付は確認できたものだけを出してください。確認できない数字は作らないでください。",
    "2. 本体価格だけでなく、送料などを含めた総額と、締切・残り日数まで見て答えてください。",
    "3. 買わない・見送るという判断も助けになります。無理に買わせないでください。",
    "",
    "また、私との会話で分かった私の好み（推し・予算の考え方・見送った理由）を覚えて、次回の知らせと相談に活かしてください。"
  ].join("\n");
}
function aiNotifyBlock(focus, pageType) {
  const prompt = aiNotifyPrompt(focus || "");
  const chatgptUrl = "https://chatgpt.com/?q=" + encodeURIComponent(prompt);
  const label = focus ? "「" + esc(focus) + "」の新着を、自分のAIに知らせる" : "新着を、自分のAIに知らせる";
  return `<div class="ai-notify" data-page-type="${esc(pageType || "")}" data-target="${esc(focus || "")}"><p class="ai-notify-lead">新着は、あなたのAIに知らせてもらえます。</p><div class="ai-notify-row"><button type="button" class="btn pink" data-ai-prompt-copy>${label}</button><a class="ai-notify-open" href="${chatgptUrl}" target="_blank" rel="noopener">ChatGPTで開く</a></div><p class="ai-notify-done" hidden>コピーしました。あなたのAIに貼ってください。</p><script type="text/plain" class="ai-prompt-text">${esc(prompt)}<\/script></div>`;
}
/* 新着フィード：追加・確認日（checked）の新しい順に、商品とフェアを機械可読JSONで出す */
function newFeedJson() {
  const items = [];
  products.forEach(p => items.push({
    type: "product", id: p.id, name: p.name,
    date: p.date || null, dateText: p.dateText || "",
    ip: (p.character || ""), maker: p.maker || "",
    price: (p.price == null ? null : p.price),
    url: BASE + productUrl(p), added: p.checked || GEN_DATE, source: p.source || ""
  }));
  campaigns.concat(archiveCampaigns).forEach(c => items.push({
    type: "fair", id: c.id, name: c.title,
    date: c.periodStart || null, endDate: c.periodEnd || null,
    ip: (c.characters || ""), maker: "", retailer: c.retailer || "",
    url: BASE + campaignUrl(c), added: c.checked || GEN_DATE, source: c.sourceName || ""
  }));
  items.sort((a, b) => (b.added < a.added ? -1 : b.added > a.added ? 1 : 0));
  return JSON.stringify({
    site: "KIDULTIA", feed: FEED_URL, updated: items.length ? items[0].added : GEN_DATE,
    note: "新しく追加・確認された商品とフェアの一覧（追加日の新しい順・最大60件）。価格と日付はメーカー・小売店の公式発表で確認したものだけを掲載しています。",
    items: items.slice(0, 60)
  }, null, 1) + "\n";
}
function ipProducts(ip) {
return products.filter(p => ipOf(p).includes(ip.slug));
}
/* ハブの顔（ヒーロー写真）には、BANDAI系メーカーの商品画像を使わない（デザイン規定§5）。
   BANDAI SPIRITSは無許可、ガシャポン等のロゴ入りKVもハブの顔には使わない。 */
function isBandaiMaker(name) { return /バンダイ|BANDAI|バンプレスト/i.test(name || ""); }
function ipFeatProduct(ip, prods) {
const ok = p => p.photo &&!isBandaiMaker(p.maker);
if (ip.heroProduct) { const hp = prods.find(p => p.id === ip.heroProduct); if (hp && ok(hp)) return hp; }
return prods.find(ok) || null;
}
function ipCampaigns(ip) {
return campaigns.filter(c => ipOf(c).includes(ip.slug));
}
function ipArticles(ip) {
return articles.filter(a => ip.articleKeys.some(k => (a.title + " " + (a.tags || []).join(" ") + " " + a.category).includes(k)));
}
function ipChecked(ip) {
const ds = ipProducts(ip).concat(ipCampaigns(ip)).map(x => x.checked).filter(Boolean).sort();
return ds.length? ds[ds.length - 1]: GEN_DATE;
}
function ipUrl(ip) { return "/ip/" + ip.slug + "/";}
function oshiBtn(ip, extra) {
return `<button type="button" class="oshi-btn" data-oshi="${ip.slug}" data-oshi-name="${esc(ip.name)}" aria-pressed="false"${extra || ""}><span data-oshi-label>マイ推しに登録</span></button>`;
}
function ipUpcoming(ip, days) {
const today = jstToday();
return dayEvents(today, shiftDate(today, days)).filter(ev => (ev.ips || []).includes(ip.slug));
}
function ipEventRows(evs) {
return evs.map(ev => {
const md = Number(ev.date.split("-")[1]) + "月" + Number(ev.date.split("-")[2]) + "日";
const chip = ev.phase === "release"? "発売": ev.phase === "start"? "開始": "最終日";
return `<a class="cal-item" href="${ev.url}" data-ips="${(ev.ips || []).join(",")}"><span class="cal-date"><span class="d">${Number(ev.date.split("-")[2])}</span><br /><span class="m">${Number(ev.date.split("-")[1])}月</span></span><span><span class="today-chip">${md} ${chip}</span><h4>${esc(ev.title)}</h4><p>${esc(ev.sub)}</p></span></a>`;
}).join("");
}

/* AIO-GAP-06（2026-12-27・KID-PDCA-14）：IPハブ判定欄。基準は先に固定し全ハブ同じ順で適用する */
function ipJudgeBlock(ip, prods, camps, checked) {
  const selectable = prods.filter(x => !/トレーディング|ランダム|種類は選べ|選べません/.test((x.point||"")+" "+(x.note||""))).length;
  const selPct = prods.length ? Math.round(selectable / prods.length * 100) : 0;
  const bestFor = prods.length >= 10 ? "新商品を発売日順に追いたい人に合います。" : prods.length >= 3 ? "推しの新作を絞って確かめたい人に合います。" : "これから掲載が増えるIPです。フェア情報から確かめたい人に合います。";
  const rows = [
    ["掲載商品数", prods.length + "件"],
    ["開催中・予定のフェア数", camps.length + "件"],
    ["種類を選んで買える商品の割合", selPct + "%（" + selectable + "/" + prods.length + "件）"],
    ["判定", "掲載商品 " + prods.length + "件・フェア " + camps.length + "件（" + fmtDateJ(checked) + "確認）"]
  ];
  return `<div class="art-info" style="margin:18px auto 0;text-align:left;max-width:640px"><div><dt>このIPは誰に合うか</dt><dd>${esc(ip.name)}：${esc(bestFor)}</dd></div></div>`
    + `<h2 class="rel-head">${esc(ip.name)}の判定（基準は全IP共通・同じ順）</h2>`
    + `<table class="spec-table">` + rows.map(r => `<tr><th>${esc(r[0])}</th><td>${esc(r[1])}</td></tr>`).join("") + `</table>`
    + `<p style="font-size:13px;color:var(--muted)">判定の方法：KIDULTIA掲載商品・フェアを、メーカー／小売の公式発表と突き合わせて数えました（${fmtDateJ(checked)}確認）。選べる割合は、商品説明にトレーディング・ランダムの明記があるものを「選べない」として数えています。</p>`;
}
function ipHubPage(ip) {
const prods = ipProducts(ip).slice().sort((a, b) => {
const ka = a.date &&!a.released? "0" + a.date: a.released? "1": "2" + (a.date || "");
const kb = b.date &&!b.released? "0" + b.date: b.released? "1": "2" + (b.date || "");
return ka < kb? -1: ka > kb? 1: 0;
});
const camps = campaignSort(ipCampaigns(ip));
const arts = ipArticles(ip).slice(0, 3);
const upcoming = ipUpcoming(ip, 60);
const checked = ipChecked(ip);
const feat = ipFeatProduct(ip, prods);
const crumbsArr = [
{ name: "トップ", path: "/"},
{ name: "推しIP", path: "/ip/"},
{ name: ip.name, path: ipUrl(ip)}
];
const ld = graph([{
"@type": "ItemList", "name": "KIDULTIA " + ip.name + " 発売日・フェアまとめ",
"numberOfItems": prods.length,
"itemListElement": prods.map((p, i) => ({ "@type": "ListItem", "position": i + 1, "name": p.name, "url": BASE + productUrl(p)}))
}, crumbLd(crumbsArr)]);
return head({
path: ipUrl(ip),
title: `${ip.name}の発売日・フェア・セールまとめ｜KIDULTIA`,
description: `${ip.name}の新商品の発売日・税込価格・販売先と、小売店のフェア・セール・特典をメーカー／小売の公式情報で確認して横断掲載。最終確認日 ${fmtDateJ(checked)}。KIDULTIAは非公式の情報メディアです。`,
ogType: "article",
jsonld: [ld]
}) + header() + `
<main>
${crumbs(crumbsArr)}
<div class="page-head ip-head">
<div class="ip-hero">
<div class="ip-hero-copy">
<p class="latin">${esc(ip.en)} ─ 推しIPハブ</p><h1>${esc(ip.name)}</h1>
<p class="promise" style="margin-top:10px">${esc(ip.tagline)}</p>
<p class="ip-fan">${esc(ip.fanType)}</p>
<p class="ip-counts">掲載：商品 ${prods.length}件／フェア・キャンペーン ${camps.length}件 ─ 最終確認日 ${fmtDateJ(checked)}（公式情報で確認）</p>
<div class="ip-hero-btns">
${oshiBtn(ip)}
<a class="btn ghost" href="/ip/${ip.slug}.ics" download>${esc(ip.name)}の予定をカレンダーに追加（.ics）</a>
</div>
</div>
${feat ? `<div class="ip-hero-photo">
<figure><a href="${productUrl(feat)}"><img src="/${esc(feat.photo)}" alt="${esc(feat.name)}" /></a><span class="capsule hero-capsule"><span class="half">${esc(capsuleStateLabel(feat))}</span><span class="rest">${esc(priceLabel(feat))}</span></span></figure>
<span class="hero-credit">${esc(feat.name)}${feat.photoCredit ? "／" + esc(feat.photoCredit) : ""}</span>
</div>` : ""}
</div>
<div class="ics-guide" style="text-align:left;max-width:640px;margin-left:auto;margin-right:auto">
<h3>${esc(ip.name)}の予定を、購読する。</h3>
<p>下の「購読用URL」を、iPhoneのカレンダーやGoogleカレンダーに登録すると、${esc(ip.name)}の発売日・フェア期間が自動で入り、KIDULTIAが予定を更新すればカレンダー側にも自動で反映されます（毎回ファイルをダウンロードし直す必要はありません）。</p>
<p>購読用URL：<a href="webcal://kidultia.com/ip/${ip.slug}.ics">webcal://kidultia.com/ip/${ip.slug}.ics</a><br />通常URL：https://kidultia.com/ip/${ip.slug}.ics</p>
<p>iPhone：「設定」→「カレンダー」→「アカウント」→「アカウントを追加」→「その他」→「照会するカレンダーを追加」でURLを貼り付け。Googleカレンダー：左側の「他のカレンダー」横の「＋」→「URLで追加」でURLを貼り付け。</p>
</div>
${ipJudgeBlock(ip, prods, camps, checked)}
<p class="pr-note">※「マイ推し」は会員登録なしで使えます（このブラウザにだけ保存されます）。KIDULTIAは非公式の情報メディアです。商品情報は各公式発表に基づきます。</p>
</div>
<div class="wrap">
${upcoming.length? `<section class="blk">${secHead("これからの予定（60日分）", "UPCOMING ─ " + esc(ip.en), "/calendar/", "お買い物カレンダーへ")}<div class="cal-list">${ipEventRows(upcoming)}</div></section>`: ""}
<section class="blk">
${secHead(ip.name + "の商品", "GOODS ─ 商品一覧")}
<div class="grid">${prods.map(productCard).join("")}</div>
</section>
${camps.length? `<section class="blk">${secHead(ip.name + "のフェア・キャンペーン", "RETAIL ─ 小売店情報", "/retail/", "キャンペーン一覧へ")}<div class="grid">${camps.map(campaignCard).join("")}</div></section>`: ""}
${arts.length? `<section class="blk">${secHead(ip.name + "の読み物", "READING", "/news/", "記事一覧へ")}<div class="grid">${arts.map(articleCard).join("")}</div></section>`: ""}
<div style="max-width:680px;margin:26px auto 0">
${helpedCheck("ip", ip.slug)}
</div>
<p style="margin-top:30px"><a href="/ip/" style="color:var(--pink-deep)">← 推しIP一覧へ</a>　<a href="/calendar/" style="color:var(--pink-deep)">お買い物カレンダーを見る</a></p>
</div>
</main>
` + footer();
}
function ipIndexPage() {
const crumbsArr = [{ name: "トップ", path: "/"}, { name: "推しIP", path: "/ip/"}];
const cards = ips.map(ip => {
const prods = ipProducts(ip), camps = ipCampaigns(ip);
/* 写真はヒーロー帯（.ip-band）に集約し、下のカードでは繰り返さない（二重表示の解消） */
return `<div class="guide-card"><span class="g-en latin">${esc(ip.en)}</span><h3><a href="${ipUrl(ip)}" style="color:inherit;text-decoration:none">${esc(ip.name)}</a></h3><p>${esc(ip.tagline)}</p><p>商品 ${prods.length}件／フェア ${camps.length}件 ─ 最終確認日 ${fmtDateJ(ipChecked(ip))}</p><p style="margin-top:10px">${oshiBtn(ip)}</p><p style="margin-top:8px"><a href="${ipUrl(ip)}" style="color:var(--pink-deep)">${esc(ip.name)}のハブを見る →</a></p></div>`;
}).join("");
const band = ips.map(ip => {
const f = ipFeatProduct(ip, ipProducts(ip));
return f ? `<a class="ip-band-item" href="${ipUrl(ip)}"><img src="/${esc(f.photo)}" alt="${esc(f.name)}" loading="lazy" /><span>${esc(ip.name)}</span></a>` : "";
}).join("");
return head({
path: "/ip/",
title: "推しIPから探す｜ちいかわ・サンリオ・すみっコぐらし等の発売日まとめ ─ KIDULTIA",
description: "好きなIP（推し）ごとに、発売日・フェア・セールをメーカー／小売横断でまとめたハブ。会員登録なしの「マイ推し」とIP別カレンダー購読で、買い逃しを防ぎます。",
jsonld: [graph([crumbLd(crumbsArr)])]
}) + header() + `
<main>
${crumbs(crumbsArr)}
<div class="page-head"><p class="latin">MY FAVORITE IP ─ 推しIP</p><h1>推しIPから探す</h1>
<p style="color:var(--muted);max-width:640px;margin:0 auto">「キダルト」という言葉で自分を説明する人はいません。いるのは、推しのいる人たちです。好きなIPの発売・フェア・セールだけを、メーカーと小売を横断してまとめました。気になるIPは「マイ推し」に登録すると、お買い物カレンダーで推しだけを絞って見られます（会員登録は不要で、このブラウザにだけ保存されます）。</p>
<div class="ip-band">${band}</div>
</div>
<div class="wrap">
<section class="blk"><div class="guide-grid g3">${cards}</div></section>
</div>
</main>
` + footer();
}
function icsEscape(s) { return String(s || "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");}
function ipIcs(ip) {
const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//KIDULTIA//IP//JA", "CALSCALE:GREGORIAN", "X-WR-CALNAME:KIDULTIA " + ip.name];
const dt = d => d.replace(/-/g, "");
ipProducts(ip).forEach(p => {
if (p.date &&!p.dateText) {
lines.push("BEGIN:VEVENT", "UID:" + p.id + "@kidultia.com", "DTSTART;VALUE=DATE:" + dt(p.date),
"SUMMARY:" + icsEscape("" + p.name),
"DESCRIPTION:" + icsEscape(p.maker + "／" + yen(p.price) + "（税込）／販売先：" + p.store + "／出典：" + p.sourceUrl),
"URL:" + BASE + productUrl(p), "END:VEVENT");
}
});
ipCampaigns(ip).forEach(c => {
if (c.periodStart) lines.push("BEGIN:VEVENT", "UID:" + c.id + "-s@kidultia.com", "DTSTART;VALUE=DATE:" + dt(c.periodStart),
"SUMMARY:" + icsEscape("" + c.title), "DESCRIPTION:" + icsEscape(c.retailer + "／" + periodLabel(c) + "／出典：" + c.sourceUrl), "URL:" + BASE + campaignUrl(c), "END:VEVENT");
if (c.periodEnd && c.periodEnd!== c.periodStart) lines.push("BEGIN:VEVENT", "UID:" + c.id + "-e@kidultia.com", "DTSTART;VALUE=DATE:" + dt(c.periodEnd),
"SUMMARY:" + icsEscape("" + c.title), "DESCRIPTION:" + icsEscape(c.retailer + "／" + periodLabel(c) + "／出典：" + c.sourceUrl), "URL:" + BASE + campaignUrl(c), "END:VEVENT");
});
lines.push("END:VCALENDAR");
return lines.join("\r\n") + "\r\n";
}
function ipSection() {
const cards = ips.map(ip => {
const prods = ipProducts(ip), camps = ipCampaigns(ip);
return `<a class="guide-card" href="${ipUrl(ip)}"><span class="g-en latin">${esc(ip.en)}</span><h3>${esc(ip.name)}</h3><p>${esc(ip.tagline)}</p><p>商品 ${prods.length}件／フェア ${camps.length}件</p></a>`;
}).join("");
const today = jstToday();
const evs = dayEvents(today, shiftDate(today, 30)).filter(ev => (ev.ips || []).length);
return `<section class="blk">
${secHead("推しから、探す。", "FAVORITE IP ─ 推しIPハブ", "/ip/", "推しIP一覧へ")}
<div class="guide-grid g3">${cards}</div>
</section>
<section class="blk" data-myoshi-sec hidden>
${secHead("マイ推しの予定", "MY FAVORITE ─ 直近30日")}
<p style="font-size:13px;color:var(--muted)"><span data-myoshi-names></span> の発売・フェア予定です。</p>
<div class="cal-list">${ipEventRows(evs)}</div>
</section>`;
}

/* キャンペーンの期間表示。公式表記（periodText）があればそれを優先し、
   なければ確定日付から組み立てる。日付を推測で作らない。 */
function periodLabel(c) {
  if (c.periodText) return c.periodText;
  if (c.periodStart && c.periodEnd) return fmtDate(c.periodStart) + "〜" + fmtDate(c.periodEnd);
  if (c.periodStart) return fmtDate(c.periodStart) + "〜";
  if (c.periodEnd) return "〜" + fmtDate(c.periodEnd);
  return "期間は公式発表でご確認ください";
}
function periodShort(c) {
  if (c.periodEnd) return "〜" + fmtDate(c.periodEnd) + "まで";
  if (c.periodStart) return fmtDate(c.periodStart) + "〜";
  if (c.periodText) return truncate(c.periodText, 24);
  return "開催中・開催予定";
}
/* 星評価（編集部評価）。score が数値でない項目は「―」で表示する */
function starsHtml(score) {
  if (typeof score !== "number") return '<span class="stars-na">―</span>';
  let s = "";
  for (let i = 1; i <= 5; i++) s += i <= score ? "★" : "☆";
  return '<span class="stars" aria-label="5点満点中' + score + '点">' + s + "</span>";
}
/* インデックス並び順：終了日が近い順（終了日なしは開始日順、それも無ければ最後） */
function campaignSort(list) {
  return list.slice().sort((x, y) => {
    const kx = x.periodEnd || x.periodStart || "9999-99-99";
    const ky = y.periodEnd || y.periodStart || "9999-99-99";
    return kx < ky ? -1 : kx > ky ? 1 : 0;
  });
}
function articleById(id) { return articles.find(a => a.id === id); }

/* ---------- お買い物カレンダー（発売日＋小売キャンペーン統合） ----------
   フィルター種別：発売=release／フェア・セール=fair（type: フェア・コーナー展開）／
   限定=limited（type: ノベルティ・特典・その他）。
   キャンペーンの日付は data の periodStart / periodEnd（公式発表から確定できた
   日付）だけを使い、periodText のみのものは日付化しない。 */
function campKind(c) { return (c.type === "フェア" || c.type === "コーナー展開") ? "fair" : "limited"; }
/* ---------- カレンダー3区分（開催中／予定／過去・2026-12-17） ----------
   判定は生成時点の日付（JST）と periodStart / periodEnd から機械的に決める。
   終了日が公式未公表（periodEnd が null）のものは、日付を創作せず「開催中」側に
   置き、行内に「期間は公式表記で確認」と分かる注記を付ける（過去へは落とさない）。
   開始日・終了日とも無いものも同様に開催中側（公式表記のみ）とする。 */
function campStatus(c, today) {
  if (c.periodEnd && c.periodEnd < today) return "past";
  if (c.periodStart && c.periodStart > today) return "upcoming";
  return "ongoing";
}
/* カレンダーに載せる全キャンペーン（現行＋蓄積分。id が重なれば現行を優先） */
function allCalendarCampaigns() {
  const seen = {};
  campaigns.forEach(c => { seen[c.id] = 1; });
  return campaigns.concat(archiveCampaigns.filter(c => !seen[c.id]));
}
function campSectionEv(c, status) {
  if (status === "past") return { c: c, date: c.periodEnd, phase: "end" };
  if (status === "upcoming") return { c: c, date: c.periodStart, phase: "start" };
  return c.periodStart ? { c: c, date: c.periodStart, phase: "start" } : null;
}
/* 商品の3区分：発売中（開催中側）／発売予定（予定）／過去は商品には作らない
   （発売は終了しないため。dateText ありは日にち未確定なので予定側） */
function prodStatus(p, today) {
  if (p.dateText) return "upcoming";
  if (p.released || !p.date || p.date <= today) return "ongoing";
  return "upcoming";
}
function kindBadge(kind, label) { return `<span class="kind-badge k-${kind}">${esc(label)}</span>`; }
/* カレンダーに載せる月：商品の発売月とキャンペーンの開始・終了月の和集合 */
function calendarMonths() {
  const set = {};
  products.forEach(p => { if (p.date) set[p.date.slice(0, 7)] = 1; });
  campaigns.concat(archiveCampaigns).forEach(c => { [c.periodStart, c.periodEnd].forEach(d => { if (d) set[d.slice(0, 7)] = 1; }); });
  return Object.keys(set).sort();
}
/* 指定月に開始・終了するキャンペーンのイベント一覧（開始日＝終了日の場合は開始のみ） */
function campEventsInMonth(ym) {
  const evs = [];
  campaigns.forEach(c => {
    if (c.periodStart && c.periodStart.slice(0, 7) === ym) evs.push({ c: c, date: c.periodStart, phase: "start" });
    if (c.periodEnd && c.periodEnd.slice(0, 7) === ym && c.periodEnd !== c.periodStart) evs.push({ c: c, date: c.periodEnd, phase: "end" });
  });
  return evs;
}
/* キャンペーンのカレンダー行。ev が null のときは「日付未定（公式表記のみ）」用 */
function calCampRow(c, ev) {
  const kind = campKind(c);
  const dateBadge = ev ? `<span class="cal-date-badge">${fmtDate(ev.date)}</span>` : `<span class="cal-date-badge">日付未定</span>`;
  const phase = ev ? `<span class="phase-badge">${ev.label ? esc(ev.label) : (ev.phase === "start" ? "開始" : "終了・最終日")}</span>` : `<span class="phase-badge">公式表記のみ</span>`;
  return `<div class="cal-prod" data-kind="${kind}" data-ips="${ipOf(c).join(",")}">
<a class="p-thumb" href="${campaignUrl(c)}">${thumbRetail(c, true)}</a>
<div class="cal-prod-body">
<div class="cal-prod-top">${dateBadge}${kindBadge(kind, c.type)}${phase}<span>${esc(c.retailer)}</span></div>
<h4><a href="${campaignUrl(c)}">${esc(c.title)}</a></h4>
<dl class="cal-fields">
<div><dt>小売店</dt><dd>${esc(c.retailer)}</dd></div>
<div><dt>種類</dt><dd>${esc(c.type)}</dd></div>
<div><dt>期間</dt><dd>${esc(periodLabel(c))}</dd></div>
<div><dt>対象店舗</dt><dd>${esc(c.stores || "")}</dd></div>
</dl>
<p style="margin:8px 0 0;font-size:13px;color:var(--muted)">${esc(truncate(c.description, 110))}</p>
${!c.periodEnd && !(ev && ev.label) ? `<p style="margin:6px 0 0;font-size:12.5px;color:var(--pink-deep)">※終了日は公式未公表です。期間は公式表記で確認してください。</p>` : ""}
<div class="prod-links">
<a class="btn ghost sm" href="${campaignUrl(c)}">キャンペーン詳細を見る</a>
<a class="btn pink sm" href="${esc(c.sourceUrl)}" target="_blank" rel="noopener" data-official-link="retail">公式発表を見る</a>
</div>
</div></div>`;
}
/* 月グループ：商品行とキャンペーン行を日付順にマージして1ブロックにする */
function calMonthBlock(ym, prodList, withLink) {
  const entries = prodList.map(p => ({ date: p.date, html: calProdRow(p) }))
    .concat(campEventsInMonth(ym).map(ev => ({ date: ev.date, html: calCampRow(ev.c, ev) })));
  entries.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
  if (!entries.length) return "";
  const more = withLink ? ` <a href="/calendar/${ym}/" style="font-size:12.5px;color:var(--pink-deep);margin-left:auto">月別ページへ →</a>` : "";
  return `<div class="cal-month-block"><h3 class="cal-group">${monthLabel(ym)} <span class="en latin">${ym.replace("-", ".")}</span>${more}</h3>${entries.map(e => e.html).join("")}</div>`;
}
/* 種別フィルター（クライアント側で表示切替。既存の .chip デザインを使用） */
function calFilterUI() {
  return `<div class="cal-filters" role="group" aria-label="種別で絞り込む">
<button type="button" class="chip on" data-cal-filter="all">すべて</button>
<button type="button" class="chip" data-cal-filter="release">発売</button>
<button type="button" class="chip" data-cal-filter="fair">フェア・セール</button>
<button type="button" class="chip" data-cal-filter="limited">限定・特典</button>
<button type="button" class="chip" data-oshi-filter>マイ推しだけ</button>
</div>
<p class="cal-empty" data-cal-empty hidden>選択した種別の予定は、このページにはありません。</p>`;
}
function calFilterScript() {
  return `<script>
(function(){
var btns=document.querySelectorAll("[data-cal-filter]");
if(!btns.length)return;
function apply(f){
  btns.forEach(function(b){b.classList.toggle("on",b.getAttribute("data-cal-filter")===f);});
  document.querySelectorAll("[data-kind]").forEach(function(r){
    r.style.display=(f==="all"||r.getAttribute("data-kind")===f)?"":"none";
  });
  var any=false;
  document.querySelectorAll(".cal-month-block").forEach(function(bl){
    var vis=false;
    bl.querySelectorAll("[data-kind]").forEach(function(r){if(r.style.display!=="none")vis=true;});
    bl.style.display=vis?"":"none";
    if(vis)any=true;
  });
  var em=document.querySelector("[data-cal-empty]");
  if(em)em.hidden=any;
}
btns.forEach(function(b){b.addEventListener("click",function(){apply(b.getAttribute("data-cal-filter"));});});
})();
</script>`;
}

/* ---------- 今日のキダルト（トップページの帯） ----------
   「今日」は日本時間で判定する。今日開始・終了するものが無い日は
   今週中（6日先まで）、それも無ければ直近30日の予定にフォールバックする。
   商品は日にちが確定しているもの（date があり dateText がない）だけを対象にする。 */
function jstToday() {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Tokyo", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const g = k => parts.find(x => x.type === k).value;
  return g("year") + "-" + g("month") + "-" + g("day");
}
function shiftDate(ds, n) {
  const p = ds.split("-").map(Number);
  const d = new Date(Date.UTC(p[0], p[1] - 1, p[2]) + n * 86400000);
  return d.getUTCFullYear() + "-" + String(d.getUTCMonth() + 1).padStart(2, "0") + "-" + String(d.getUTCDate()).padStart(2, "0");
}
function dayEvents(from, to) {
  const evs = [];
  products.forEach(p => {
    if (p.date && !p.dateText && p.date >= from && p.date <= to)
      evs.push({ date: p.date, kind: "release", phase: "release", title: p.name, sub: p.maker + "／" + yen(p.price) + "（税込）", url: productUrl(p), ips: ipOf(p) });
  });
  campaigns.forEach(c => {
    if (c.periodStart && c.periodStart >= from && c.periodStart <= to)
      evs.push({ date: c.periodStart, kind: campKind(c), phase: "start", title: c.title, sub: c.retailer + "／" + c.type, url: campaignUrl(c), ips: ipOf(c) });
    if (c.periodEnd && c.periodEnd >= from && c.periodEnd <= to && c.periodEnd !== c.periodStart)
      evs.push({ date: c.periodEnd, kind: campKind(c), phase: "end", title: c.title, sub: c.retailer + "／" + c.type, url: campaignUrl(c), ips: ipOf(c) });
  });
  evs.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
  return evs;
}
function todayBand() {
  const today = jstToday();
  let evs = dayEvents(today, today);
  let mode = "today";
  if (!evs.length) { evs = dayEvents(today, shiftDate(today, 6)); mode = "week"; }
  if (!evs.length) { evs = dayEvents(today, shiftDate(today, 30)); mode = "next"; }
  evs = evs.slice(0, 6);
  const chip = ev => {
    if (mode === "today") return ev.phase === "release" ? "本日発売" : ev.phase === "start" ? "本日開始" : "本日最終日";
    const md = Number(ev.date.split("-")[1]) + "月" + Number(ev.date.split("-")[2]) + "日";
    return md + (ev.phase === "release" ? "発売" : ev.phase === "start" ? "開始" : "最終日");
  };
  const headJp = mode === "today" ? "今日のキダルト ─ 今日始まる・今日終わる"
    : mode === "week" ? "今日のキダルト ─ 今週の開始・終了予定"
    : "今日のキダルト ─ 直近の予定";
  const note = mode === "today" ? ""
    : mode === "week" ? `<p class="pr-note">※本日開始・終了するものはないため、今週中（${fmtDate(shiftDate(today, 6))}まで）の開始・終了予定を表示しています。</p>`
    : `<p class="pr-note">※今週中に開始・終了するものはないため、直近の予定を表示しています。</p>`;
  const rows = evs.map(ev => `<a class="cal-item" href="${ev.url}" data-ips="${(ev.ips || []).join(",")}"><span class="cal-date"><span class="d">${Number(ev.date.split("-")[2])}</span><br /><span class="m">${Number(ev.date.split("-")[1])}月</span></span><span><span class="today-chip">${esc(chip(ev))}</span><h4>${esc(ev.title)}</h4><p>${esc(ev.sub)}</p></span></a>`).join("");
  return `<section class="blk">
${secHead(headJp, "TODAY'S KIDULT ─ " + fmtDate(today), "/calendar/", "お買い物カレンダーへ")}
<div class="cal-list">${rows}</div>
${note}
</section>`;
}
function truncate(s, n) { s = String(s || ""); return s.length > n ? s.slice(0, n) + "…" : s; }

/* ---------- 共通レイアウト ---------- */
const PROTO_BAR = "PROTOTYPE ─ 本ページは制作中のプロトタイプです。商品情報・記事はメーカー公式情報に基づく実在コンテンツ（商品" + products.length + "件・" + site.makers.length + "社）です。";

function head(o) {
  const url = BASE + o.path;
  const ld = (o.jsonld || []).map(j =>
    '<script type="application/ld+json">\n' + JSON.stringify(j, null, 1) + "\n</script>").join("\n");
  return `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8" />
<!-- Google tag (gtag.js) -->
<script async src="https://www.googletagmanager.com/gtag/js?id=${GA_ID}"></script>
<script>
window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
gtag('config', '${GA_ID}');
</script>
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
${o.noindex ? '<meta name="robots" content="noindex, follow" />' : ""}
<meta name="color-scheme" content="light dark" />
<link rel="icon" href="/icon.webp" type="image/webp" />
<link rel="canonical" href="${url}" />
<title>${esc(o.title)}</title>
<meta name="description" content="${esc(o.description)}" />
<meta property="og:type" content="${o.ogType || "website"}" />
<meta property="og:url" content="${url}" />
<meta property="og:site_name" content="KIDULTIA" />
<meta property="og:title" content="${esc(o.ogTitle || o.title)}" />
<meta property="og:description" content="${esc(o.description)}" />
<meta property="og:image" content="${o.ogImage ? (o.ogImage.startsWith("http") ? o.ogImage : BASE + "/" + o.ogImage) : BASE + "/assets/hero-photo.jpg"}" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="${esc(o.ogTitle || o.title)}" />
<meta name="twitter:description" content="${esc(o.description)}" />
<meta name="twitter:image" content="${o.ogImage ? (o.ogImage.startsWith("http") ? o.ogImage : BASE + "/" + o.ogImage) : BASE + "/assets/hero-photo.jpg"}" />
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,400;0,500;0,600;0,700;0,800;1,400;1,500;1,600;1,700;1,800&family=Shippori+Mincho+B1:wght@500;700&family=Zen+Kaku+Gothic+New:wght@400;500;700&display=swap" rel="stylesheet" />
<link rel="stylesheet" href="/assets/site.css?v=${CSS_VER}" />
<link rel="manifest" href="/manifest.webmanifest" />
<meta name="theme-color" content="#A96F7E" />
<link rel="apple-touch-icon" href="/assets/icons/apple-touch-icon.png" />
<meta name="mobile-web-app-capable" content="yes" />
<meta name="apple-mobile-web-app-capable" content="yes" />
<meta name="apple-mobile-web-app-status-bar-style" content="default" />
<meta name="apple-mobile-web-app-title" content="KIDULTIA" />
<!-- PUSH-SERVICE-PLACEHOLDER: プッシュ通知サービス（OneSignal等）の初期化スニペットはこの位置に差し込むこと（アカウント登録・実キーの設定は親側で実施） -->
<script>if("serviceWorker" in navigator){window.addEventListener("load",function(){navigator.serviceWorker.register("/sw.js").catch(function(){});});}</script>
${ld}
</head>`;
}

function header() {
  return `<body>
<header class="site-head">
<div class="head-in">
<div class="logo-box"><a class="logo" href="/">KIDULTIA<b>.</b></a><div class="tagline">FOR GROWN-UPS WHO NEVER STOP PLAYING</div></div>
<nav class="main-nav" aria-label="メインナビゲーション">
<a href="/goods/" style="padding:10px 11px;font-size:12.5px;letter-spacing:.14em;display:inline-block">商品一覧</a>
<a href="/news/" style="padding:10px 11px;font-size:12.5px;letter-spacing:.14em;display:inline-block">記事</a>
<a href="/video/" style="padding:10px 11px;font-size:12.5px;letter-spacing:.14em;display:inline-block">動画</a>
<a href="/retail/" style="padding:10px 11px;font-size:12.5px;letter-spacing:.14em;display:inline-block">小売店キャンペーン</a>
<a href="/calendar/" style="padding:10px 11px;font-size:12.5px;letter-spacing:.14em;display:inline-block">お買い物カレンダー</a>
<a href="/ip/" style="padding:10px 11px;font-size:12.5px;letter-spacing:.14em;display:inline-block">推しから探す</a>
<a href="/maker/" style="padding:10px 11px;font-size:12.5px;letter-spacing:.14em;display:inline-block">作り手から探す</a>

<a href="/#install" style="padding:10px 11px;font-size:12.5px;letter-spacing:.14em;display:inline-block">アプリ</a>
</nav>
</div>
</header>`;
}

function snsFooter() {
  const list = (site.sns || []).filter(s => s && s.name && s.url);
  if (!list.length) return "";
  return `<nav class="sns-links" aria-label="SNS">` +
    list.map(s => `<a href="${esc(s.url)}" rel="noopener" target="_blank">${esc(s.name)}</a>`).join("") +
    "</nav>";
}
function footer() {
  return `<div class="wrap"><div class="public-help">
<p class="public-help-title">買い物で困ったときの、公的な相談先</p>
<p>消費者ホットライン <span class="ph-num">188</span>（いやや）に電話すると、最寄りの消費生活センターにつながります。契約・解約・購入後の困りごとは、公的な窓口にも相談できます。買えなかった直後の動き方は <a href="/sos/">買えなかった直後に</a> のページにまとめてあります。</p>
</div></div>
<footer>
<div class="foot-in">
<div class="foot-logo">KIDULTIA.</div>
<div class="foot-catch">大人ですが、何か？ ─ 年齢なんて、かわいいものを諦める理由にならない。</div>
<div class="foot-links">
<a href="/" style="padding:10px 12px;font-size:13px;letter-spacing:.08em">トップ</a>
<a href="/goods/" style="padding:10px 12px;font-size:13px;letter-spacing:.08em">商品一覧</a>
<a href="/news/" style="padding:10px 12px;font-size:13px;letter-spacing:.08em">記事一覧</a>
<a href="/video/" style="padding:10px 12px;font-size:13px;letter-spacing:.08em">動画一覧</a>
<a href="/retail/" style="padding:10px 12px;font-size:13px;letter-spacing:.08em">小売店キャンペーン</a>
<a href="/calendar/" style="padding:10px 12px;font-size:13px;letter-spacing:.08em">お買い物カレンダー</a>
<a href="/ip/" style="padding:10px 12px;font-size:13px;letter-spacing:.08em">推しから探す</a>
<a href="/maker/" style="padding:10px 12px;font-size:13px;letter-spacing:.08em">メーカー一覧</a>
<a href="/business/" style="padding:10px 12px;font-size:13px;letter-spacing:.08em">事業者の方へ（広告掲載のご案内）</a>
<a href="/business/#contact" style="padding:10px 12px;font-size:13px;letter-spacing:.08em">お問い合わせ</a>
<a href="/corrections/" style="padding:10px 12px;font-size:13px;letter-spacing:.08em">訂正記録</a>
<a href="/kotoba/" style="padding:10px 12px;font-size:13px;letter-spacing:.08em">言葉のまま、相談していい</a>
<a href="/stories/" style="padding:10px 12px;font-size:13px;letter-spacing:.08em">大人の趣味の節目</a>
<a href="/season/" style="padding:10px 12px;font-size:13px;letter-spacing:.08em">暮らしの暦</a>
<a href="/sos/" style="padding:10px 12px;font-size:13px;letter-spacing:.08em">買えなかった直後に</a>
<a href="/sheet/" style="padding:10px 12px;font-size:13px;letter-spacing:.08em">今月の推し活シート</a>
<a href="/after/" style="padding:10px 12px;font-size:13px;letter-spacing:.08em">買ったあと</a>
<a href="/kimeru/" style="padding:10px 12px;font-size:13px;letter-spacing:.08em">候補が決まったら（PR）</a>
<a href="/tools/sej-chiikawa-bonus/" style="padding:10px 12px;font-size:13px;letter-spacing:.08em">特典コンプ計算機</a>
<a href="/fukubukuro/" style="padding:10px 12px;font-size:13px;letter-spacing:.08em">福袋まとめ</a>
<a href="/kuji-online/" style="padding:10px 12px;font-size:13px;letter-spacing:.08em">オンラインくじの計算と条件</a>
<a href="/prize/" style="padding:10px 12px;font-size:13px;letter-spacing:.08em">プライズ登場カレンダー</a>
<a href="/tools/gacha-complete/" style="padding:10px 12px;font-size:13px;letter-spacing:.08em">ガチャのコンプ計算機</a>
<a href="/deadline/" style="padding:10px 12px;font-size:13px;letter-spacing:.08em">締切一覧</a>
<a href="/#install" style="padding:10px 12px;font-size:13px;letter-spacing:.08em">ホーム画面に追加（アプリ化）</a>
</div>
${snsFooter()}
<p class="sound-row" style="margin:14px 0 0"><button class="btn ghost" id="logoSoundBtn" type="button">♪ オープニングサウンド：オン</button> <span style="font-size:12px;color:#8a8378">サイトを開いて最初のタップで、ガチャを回す音が短く流れます。</span></p>
<p class="guarantee">計算保証：掲載した数字が公式情報と違っていたら、確認から24時間以内に直し、<a href="/corrections/">訂正記録</a>に残します。お気づきの点は <a href="mailto:info@reiclam.com">info@reiclam.com</a> までお知らせください。</p>
<p class="foot-note">
KIDULTIA は、レイクラム合同会社が運営する独立したWEBマガジンです。Produced by reiclam<br />
編集記事と広告（PR表記のもの）は明確に区別しています。商品のビジュアルは、メーカーの使用許諾を得た公式画像、または公式発表で使用条件が明記された画像を、クレジット表記つきで掲載しています。それ以外はタイポグラフィによる仮表示です。記事の写真はフリー素材等のテーマイメージであり、特定の商品を写したものではありません。生成写真に写る商品は実在しないイメージ画像です。<br />
© KIDULTIA Produced by reiclam ─ Prototype Ver.0.5
</p>
</div>
</footer>
<script src="/assets/thumb.js?v=${THUMBJS_VER}"></script>
<script src="/assets/site.js?v=${SITEJS_VER}"></script>
</body>
</html>`;
}

function crumbs(items) {
  const lis = items.map((it, i) =>
    i === items.length - 1
      ? `<li aria-current="page">${esc(it.name)}</li>`
      : `<li><a href="${it.path}">${esc(it.name)}</a></li>`).join("");
  return `<nav class="crumbs" aria-label="パンくずリスト"><ol>${lis}</ol></nav>`;
}
function crumbLd(items) {
  return {
    "@type": "BreadcrumbList",
    "itemListElement": items.map((it, i) => ({
      "@type": "ListItem", "position": i + 1, "name": it.name,
      "item": BASE + it.path
    }))
  };
}
function pageHead(en, jp) {
  return `<div class="page-head"><div class="en latin">${esc(en)}</div><div class="jp">${esc(jp)}</div><div class="rule"></div></div>`;
}
function pageHeadH1(en, jp) {
  return `<div class="page-head"><div class="en latin">${esc(en)}</div><h1 class="jp" style="margin:8px 0 0">${esc(jp)}</h1><div class="rule"></div></div>`;
}
function secHead(jp, en, moreHref, moreLabel) {
  return `<div class="sec-head"><span class="jp">${esc(jp)}</span><span class="en latin">${esc(en)}</span>` +
    (moreHref ? `<a class="more" href="${moreHref}">${esc(moreLabel || "すべて見る")}</a>` : "") + "</div>";
}
function graph(items) { return { "@context": "https://schema.org", "@graph": items }; }
const WEBSITE_LD = {
  "@type": "WebSite", "name": "KIDULTIA", "url": BASE + "/",
  "alternateName": ["キダルティア", "大人ですが、何か？"],
  "description": "大人向けキャラクター雑貨の専門メディア。メーカー公式情報で確認した実在商品の発売日・税込価格・販売先を掲載。",
  "inLanguage": "ja",
  "publisher": { "@type": "Organization", "name": "レイクラム合同会社", "alternateName": "reiclam" }
};

/* ---------- カード部品 ---------- */
/* 画像クレジット：photoCreditUrl があれば出典ページへのリンクにする */
function creditHtml(item, plain) {
  if (!item.photoCredit) return "";
  const t = esc(item.photoCredit);
  /* plain=true のときはリンクなしで出す。カード（<a>）の中で使うと
     入れ子の <a> になり、HTMLパーサが外側のカードを分割してしまうため。 */
  return `<span class="img-credit">${!plain && item.photoCreditUrl ? `<a href="${esc(item.photoCreditUrl)}" target="_blank" rel="noopener">${t}</a>` : t}</span>`;
}
function thumbOrPhoto(item, label, plain) {
  if (item.photo) return `<img src="/${esc(item.photo)}" alt="${esc(label || "")}" loading="lazy" />${creditHtml(item, plain)}`;
  return thumbSVG(item.thumb, label || "", item.id);
}
/* 商品ビジュアル：メーカー許諾済みの写真（photo）があれば写真を優先し、
   なければ公式画像の許諾待ちタイポグラフィ・プレートを表示する */
function productVisual(p, plain) {
  if (p.photo) return `<img src="/${esc(p.photo)}" alt="${esc(p.name)}" loading="lazy" />${creditHtml(p, plain)}`;
  return thumbType(p);
}
/* 「12月12日」形式の短い日付（データの日付フィールドからのみ作る） */
function dateShortJ(d) { if (!d) return ""; const t = new Date(d + "T00:00:00"); return (t.getMonth() + 1) + "月" + t.getDate() + "日"; }
/* カプセルバッジ：デザイン規定で唯一認められた楕円バッジ（発売状態・価格の表示）。
   商品自身の発売状態ラベルを、データの実値からのみ作る。 */
function capsuleStateLabel(p) {
  if (p.released) return "発売中";
  if (p.dateText) return p.dateText + "発売";
  if (p.date) return dateShortJ(p.date) + "発売";
  return "予約・受注受付中";
}
/* ヒーロー写真（.frame は position:relative）に重ねるカプセルバッジのマークアップ */
function capsuleHtml(half, rest) {
  return `<span class="capsule" style="position:absolute;left:14px;bottom:14px;z-index:3;transform:rotate(-3deg)"><span class="half">${esc(half)}</span><span class="rest">${esc(rest)}</span></span>`;
}
function productCapsule(p) { return capsuleHtml(capsuleStateLabel(p), priceLabel(p)); }
function articleCapsule(a) { return capsuleHtml("公開日", fmtDate(a.published)); }
function campaignCapsule(c) { return capsuleHtml(c.periodStart ? dateShortJ(c.periodStart) + "〜" : c.type, c.retailer); }
function productCard(p) {
  return `<a class="card" href="${productUrl(p)}" data-search="${esc(p.name + " " + p.maker + " " + p.character + " " + p.cat)}" data-aliases="${esc((p.aliases || []).join(" "))}">
<span class="thumb">${productVisual(p, true)}</span>
<span class="meta"><span class="cal-date-badge">${esc(dateLabel(p))}</span><span class="cat">${esc(p.cat)}</span></span>
<h3>${esc(p.name)}</h3>
<p>${esc(p.maker)}／${yen(p.price)}（税込）</p><p class="card-note" hidden></p></a>`;
}
function articleCard(a) {
  return `<a class="card" href="${articleUrl(a)}">
<span class="thumb">${thumbOrPhoto(a, a.title, true)}</span>
<span class="meta"><span class="cat">${esc(a.category)}</span><span>${fmtDate(a.published)}</span></span>
<h3>${esc(a.title)}</h3>
<p>${esc(truncate(a.lead, 64))}</p></a>`;
}
function calProdRow(p) {
  const badge = p.dateText
    ? `<span class="cal-date-badge">${esc(p.dateText)}発売</span>`
    : p.date
    ? `<span class="cal-date-badge">${fmtDate(p.date)}</span>`
    : `<span class="cal-date-badge">発売中</span>`;
  return `<div class="cal-prod" data-kind="release" data-ips="${ipOf(p).join(",")}">
<a class="p-thumb" href="${productUrl(p)}">${productVisual(p)}</a>
<div class="cal-prod-body">
<div class="cal-prod-top">${badge}${kindBadge("release", "発売")}<span>${esc(p.cat)}</span><span>${esc(p.pr)}</span></div>
<h4><a href="${productUrl(p)}">${esc(p.name)}</a></h4>
<dl class="cal-fields">
<div><dt>メーカー</dt><dd><a href="/maker/${makerSlug(p.maker)}/">${esc(p.maker)}</a></dd></div>
<div><dt>キャラクター</dt><dd>${esc(p.character)}</dd></div>
<div><dt>発売日</dt><dd>${p.dateText ? p.dateText + "発売予定" : p.date ? fmtDateJ(p.date) : p.released ? "発売中（発売日は公式未公表）" : "予約・受注受付中（発売日は公式未公表）"}</dd></div>
<div><dt>価格（税込）</dt><dd>${priceLabel(p)}</dd></div>
<div><dt>販売先</dt><dd>${esc(p.store)}</dd></div>
</dl>
<p style="margin:8px 0 0;font-size:13px;color:var(--muted)">${esc(p.point)}</p>
<div class="prod-links">
<a class="btn ghost sm" href="${esc(p.sourceUrl)}" target="_blank" rel="noopener" data-official-link="info">公式情報を見る</a>
${p.compareUrl ? `<a class="btn ghost sm" href="${esc(p.compareUrl)}">${esc(p.compareLabel)}</a>` : ""}
${shopName(p) ? `<a class="btn pink sm" href="${esc(shopUrl(p))}" target="_blank" rel="noopener" data-official-link="shop">公式ショップで見る</a>` : ""}
</div>
<button type="button" class="fav-btn" data-fav="${p.id}" aria-pressed="false"><span class="heart">♡</span> お気に入りに追加</button>
${icsButton(p, true)}
</div></div>`;
}
function kBox(text) {
  return `<div class="k-box"><div class="k-ava">K</div><div><div class="k-name">編集長K.のひとこと</div><p>${esc(text)}</p></div></div>`;
}
/* 発売日カレンダー出力（.ics）ボタン。
   日にちが確定している商品（date があり dateText がない）だけ有効ボタンにし、
   クリック時に site.js が .ics を生成して calendar_export を送信する。
   dateText がある商品は日にち未確定（date は月単位の仮置き）のため、
   誤った日付の .ics を作らないよう無効ボタン＋案内にする。
   発売日情報のない商品（発売中）も同様に無効ボタンにする。 */
function icsButton(p, sm) {
  const cls = "ics-btn" + (sm ? " sm" : "");
  if (p.date && !p.dateText) {
    return `<button type="button" class="${cls}" data-ics data-ics-date="${esc(p.date)}" data-ics-title="${esc(p.name)}" data-ics-id="${esc(p.id)}" data-ics-price="${esc(p.price)}" data-ics-url="${BASE}${productUrl(p)}">発売日をカレンダーに追加</button>`;
  }
  const note = p.dateText
    ? "発売日が確定したら追加できます"
    : "発売日が分かり次第、追加できるようになります";
  return `<span class="ics-wrap"><button type="button" class="${cls}" disabled aria-disabled="true">発売日をカレンダーに追加</button><span class="ics-note">${note}</span></span>`;
}
/* カレンダーページ上部の「.ics 追加」案内ブロック。
   実装済みのカレンダー追加機能（日にち確定の商品のボタンから .ics を
   ダウンロード）の使い方を案内する。 */
function icsGuide() {
  return `<div class="ics-guide">
<h3>発売日は、自分のカレンダーに入れておく。</h3>
<p>発売日が決まっている商品には「発売日をカレンダーに追加」ボタンがあります。押すとカレンダーファイル（.ics）がダウンロードでき、iPhoneのカレンダーやGoogleカレンダーに発売日をそのまま登録できます。お気に入り登録と合わせて、買い逃し防止にどうぞ。発売日が「12月頃」など未確定の商品は、日付が決まり次第ボタンが使えるようになります。</p>
<h3>推しIPの予定は、「購読」が便利です。</h3>
<p>推しIPごとの購読用URLを、iPhoneのカレンダーやGoogleカレンダーに一度登録すると、そのIPの発売日・フェア期間が自動で入り、予定が更新されれば自動で反映されます。</p>
${ips.map(ip => `<p>${esc(ip.name)}：<a href="webcal://kidultia.com/ip/${ip.slug}.ics">webcal://kidultia.com/ip/${ip.slug}.ics</a>（通常URL：https://kidultia.com/ip/${ip.slug}.ics）</p>`).join("")}
<p>iPhone：「設定」→「カレンダー」→「アカウント」→「アカウントを追加」→「その他」→「照会するカレンダーを追加」でURLを貼り付け。Googleカレンダー：左側の「他のカレンダー」横の「＋」→「URLで追加」でURLを貼り付け。</p>
</div>`;
}
/* 読者評価（helpful_vote）UI。商品・記事個別ページの下部に置く。
   送信処理は site.js（同一ページで1回まで／helped_action には算入しない）。 */
function helpfulVote(contentType, contentId) {
  return `<div class="helpful-vote" data-helpful-vote data-content-type="${esc(contentType)}" data-content-id="${esc(contentId)}">
<p class="helpful-q">今日、KIDULTIAは役に立ちましたか？</p>
<div class="helpful-btns">
<button type="button" class="btn pink sm" data-vote="good">助かった！</button>
<button type="button" class="btn ghost sm" data-vote="improve">もう少し</button>
</div>
</div>`;
}

/* 固定の1問（助けた確認）。動画ページ等に置く。
   文面と選択肢は全ページ共通（2026-11-28 4役議論で確定）。
   送信処理は site.js（同一ページで1回まで）。「変わらなかった」「分かりにくく
   なった」も同じ重みで集計する（害の台帳）。 */
function helpedCheck(contentType, contentId) {
  const opts = ["買う数が減った", "買う順番を変えた", "買うのをやめた", "不安が減った", "変わらなかった", "かえって分かりにくくなった"];
  return `<div class="helped-check" data-helped-check data-content-type="${esc(contentType)}" data-content-id="${esc(contentId)}">
<p class="helpful-q">この情報で、買い方は変わりましたか？</p>
<div class="helpful-btns">
${opts.map(o => `<button type="button" class="btn ghost sm" data-helped="${esc(o)}">${esc(o)}</button>`).join("\n")}
</div>
<p class="helped-note">匿名で集計します。会員登録は不要です。答えは次のファンのための情報づくりに使います。</p>
</div>`;
}

/* 助けた人数（確認済み）の公開カウンター。
   数値は data/helped.json の confirmed のみを表示する（推計は混ぜない）。 */
function helpedCounter() {
  return `<section class="blk"><div class="helped-counter">
<p class="hc-label">助けた人数（確認済み）</p>
<p class="hc-num">${Number(helped.confirmed || 0).toLocaleString("ja-JP")}<span class="hc-unit">人</span></p>
<p class="hc-note">${esc(helped.note || "")}（集計日：${fmtDateJ(helped.updated)}）</p>
</div></section>`;
}

/* 訂正記録ページ。計算保証の運用実績を公開する場所。
   訂正が発生したら、この配列に {date, page, pageUrl, before, after} を追記する。 */
const CORRECTIONS = [
  { date: "2026-12-17", page: "「候補が決まったら」のNANA めじるしアクセサリー 全7種セット（GEEX COLLECTION）", pageUrl: "/kimeru/", before: "価格を8,350円（2026年12月16日確認）と掲載していました", after: "販売店の価格変動により、楽天市場の表示で8,300円（2026年12月17日確認）に変わっていました。価格を8,300円に直しました。倍率の表記（平均の約1.5倍）は変わりません。この商品は販売店が他サイトの価格に合わせて随時変動させる形のため、買う直前にリンク先の表示をご確認ください" },
  { date: "2026-12-16", page: "「候補が決まったら」のNANA めじるしアクセサリー 全7種セット（GEEX COLLECTION）", pageUrl: "/kimeru/", before: "価格を8,390円（2026年12月13日確認）と掲載していました", after: "販売店の価格変動により、楽天市場の表示で8,350円（2026年12月16日確認）に変わっていました。価格を8,350円に直しました。倍率の表記（平均の約1.5倍）は変わりません。この商品は販売店が他サイトの価格に合わせて随時変動させる形のため、買う直前にリンク先の表示をご確認ください" },
  { date: "2026-12-16", page: "「候補が決まったら」のNANA めじるしアクセサリー 全7種セット（GEEX COLLECTION）", pageUrl: "/kimeru/", before: "価格を8,980円（2026年12月2日確認）と掲載していました", after: "販売店の価格変動により、楽天市場の表示で8,390円（2026年12月13日確認）に変わっていました。価格と「セットは平均の約1.6倍」の表記を「約1.5倍」に直しました。この商品は販売店が他サイトの価格に合わせて随時変動させる形のため、買う直前にリンク先の表示をご確認ください" },
  { date: "2026-12-11", page: "記事「『アズールレーン びそくぜんしんっ！』魔法少女グッズ、全種そろえたら」", pageUrl: "/news/g27/", before: "全種合計を15,400円と掲載（3商品群だけで計算していました）", after: "公式発表の全5商品群の合計は22,840円でした（ブラインド2種はコンプリートセットでそろえる前提）。記事を訂正し、未掲載だった缶バッジとアクリルカードの商品ページを追加しました" },
  { date: "2026-12-11", page: "動画「全種そろえたら、いくら？」（v012）", pageUrl: "/video/azurlane-bisoku-total/", before: "全種合計を15,400円と案内（3商品群だけで計算していました）", after: "全5商品群の合計22,840円に訂正し、動画を作り直しました（ブラインド2種はコンプリートセットでそろえる前提）" },
  { date: "2026-12-11", page: "動画「全部買う？推しだけ？ 3つの買い方」（v013）", pageUrl: "/video/azurlane-bisoku-choice/", before: "「全部なら15,400円」と案内（3商品群だけで計算していました）", after: "「全部なら22,840円／推しだけなら1,980円／見送りなら0円」に訂正し、動画を作り直しました（ブラインド2種はコンプリートセットでそろえる前提）" }
];
function correctionsPage() {
  const crumbsArr = [{ name: "トップ", path: "/" }, { name: "訂正記録", path: "/corrections/" }];
  const rows = CORRECTIONS.length
    ? CORRECTIONS.map(r => `<tr><th>${esc(r.date)}</th><td><a href="${esc(r.pageUrl)}" style="color:var(--pink-deep)">${esc(r.page)}</a><br />誤：${esc(r.before)}<br />正：${esc(r.after)}</td></tr>`).join("")
    : `<tr><td>現在、訂正記録はありません。</td></tr>`;
  return head({
    path: "/corrections/",
    title: "訂正記録｜計算保証の運用実績 ─ KIDULTIA",
    description: "KIDULTIAの計算保証にもとづく訂正の記録です。掲載した数字が公式情報と違っていた場合の訂正内容を、すべてここに残します。",
    jsonld: [graph([crumbLd(crumbsArr)])]
  }) + header() + `
<main>
${crumbs(crumbsArr)}
${pageHeadH1("CORRECTIONS", "訂正記録")}
<div class="wrap">
<div class="prose" style="margin-top:26px">
<p>KIDULTIA は「計算保証」を約束しています。掲載した数字が公式情報と違っていたら、確認から24時間以内に直し、その訂正をこのページに残します。間違いを隠さず記録に残すことが、買い手の代理人としての責任だと考えています。</p>
</div>
<table class="spec-table" style="max-width:760px;margin:26px auto 0">
${rows}
</table>
<div class="prose" style="margin-top:30px">
<h2>訂正の申し出・お気づきの点</h2>
<p>掲載内容に誤りにお気づきの場合は、<a href="mailto:info@reiclam.com" style="color:var(--pink-deep)">info@reiclam.com</a> まで、対象ページのURLと内容をお知らせください。公式情報と照合して確認し、誤りであれば24時間以内に訂正して、このページに記録します。</p>
</div>
</div>
</main>
` + footer();
}

/* 特典コンプ計算機（第1号：セブン-イレブン×ちいかわ購入特典）。
   条件は data/videos.json v001／data/campaigns.json seven-chiikawa-fair-2026 と同じ
   検証済みのもの（セブン-イレブン公式発表 2026-11-24、2026-11-28確認）。
   初期表示で「全部なら54個」の答えを先に置き、弾の選択はタップ式にする。 */
function sejBonusToolPage() {
  const v = videos.find(x => x.id === "v001");
  const crumbsArr = [
    { name: "トップ", path: "/" },
    { name: "動画", path: "/video/" },
    { name: "特典コンプ計算機", path: "/tools/sej-chiikawa-bonus/" }
  ];
  const rounds = [
    { round: "第1弾", date: "12月3日（木）10:00〜", bonus: "シャカプニチャーム（全6種）", target: "対象チョコレート", per: 2, unit: "個", total: 12 },
    { round: "第2弾", date: "12月5日（土）10:00〜", bonus: "A5ノート（全6種）", target: "対象の栄養ドリンク・パウチゼリー", per: 3, unit: "個", total: 18 },
    { round: "第3弾", date: "12月8日（火）10:00〜", bonus: "オリジナルチャーム（全6種）", target: "対象飲料", per: 2, unit: "本", total: 12 },
    { round: "第4弾", date: "12月10日（木）10:00〜", bonus: "A4クリアファイル（全6種）", target: "対象アイス", per: 2, unit: "個", total: 12 }
  ];
  const roundRows = rounds.map((r, i) => `<div class="tool-round" data-tool-round>
<div class="tool-round-head"><span class="tool-round-tag">${esc(r.round)}</span><span>${esc(r.date)}</span></div>
<p class="tool-round-name">${esc(r.bonus)}</p>
<p class="tool-round-cond">${esc(r.target)}を、特典1種につき${r.per}${esc(r.unit)}同時購入 ─ 全6種で<strong>${r.total}個</strong></p>
<div class="tool-toggle" role="group" aria-label="${esc(r.round)}の選択">
<button type="button" class="btn pink sm" data-want="1" data-total="${r.total}" aria-pressed="true">欲しい</button>
<button type="button" class="btn ghost sm" data-want="0" data-total="${r.total}" aria-pressed="false">いらない</button>
</div>
</div>`).join("");
  return head({
    path: "/tools/sej-chiikawa-bonus/",
    title: "特典コンプ計算機｜セブン-イレブン×ちいかわ 購入特典は何個買えばいい？ ─ KIDULTIA",
    description: "セブン-イレブン×ちいかわフェアの購入特典（全4弾・全24種）を集めるのに必要な対象商品の数を、欲しい弾を選んで計算できる計算機。全部なら54個。公式発表の購入条件から計算しています。",
    ogType: "article",
    jsonld: [graph([crumbLd(crumbsArr)])]
  }) + header() + `
<main>
${crumbs(crumbsArr)}
<div class="prod-main">
<h1 style="margin-top:26px">特典コンプ計算機 ─ セブン-イレブン×ちいかわ</h1>
<p style="color:var(--muted)">2026年12月3日（木）から始まるセブン-イレブン×ちいかわフェアの購入特典は、全4弾・各6種（合計24種）。欲しい弾を選ぶと、必要な対象商品の数がその場で出ます。</p>
<div class="answer-box">
<p class="answer-label">全部集めるなら（初期表示の答え）</p>
<p class="answer-num">54個</p>
<p class="answer-note">特典全4弾・全24種を集めるために必要な、対象商品の合計個数です。</p>
</div>
<div class="tool-rounds">
${roundRows}
</div>
<div class="answer-box" aria-live="polite">
<p class="answer-label">あなたの選択では</p>
<p class="answer-num"><span id="toolTotal">54</span>個</p>
<p class="answer-note">選んだ弾の特典 <span id="toolKinds">24</span>種分に必要な、対象商品の合計です。</p>
</div>
<ul class="caution-list">
<li>※ 種類を選んで入手できた場合の計算です。特典の種類が選べない場合、この個数で全種そろうとは限りません。</li>
<li>※ この計算で分かるのは、公式の購入条件から決まる「必要な対象商品の数」です。特典の種類がランダムな場合に何個で全種そろうかは、計算では分かりません（同じ種類が重なることがあるためです）。</li>
<li>※ 店舗により開始時間が異なる場合があります。各特典はなくなり次第終了です。</li>
<li>※ この計算も計算保証の対象です。数字が公式情報と違っていたら、確認から24時間以内に直し、<a href="/corrections/" style="color:var(--pink-deep)">訂正記録</a>に残します。</li>
</ul>
<p class="source-line">出典：<a href="${esc(v.sourceUrl)}" target="_blank" rel="noopener" data-official-link="info">${esc(v.sourceName)}</a> ─ ${esc(v.checked)}確認</p>
<p style="margin-top:26px"><a href="${videoUrl(v)}" style="color:var(--pink-deep)">動画で計算の流れを見る（答えは54個）</a>　<a href="${campaignUrl(campaigns.find(c => c.id === "seven-chiikawa-fair-2026"))}" style="color:var(--pink-deep)">フェアの詳細を見る</a>　<a href="/calendar/" style="color:var(--pink-deep)">お買い物カレンダーを見る</a></p>
<div style="max-width:680px;margin:26px auto 0">
${helpedCheck("tool", "sej-chiikawa-bonus")}
</div>
</div>
</main>
<script>
(function(){
  var totalEl = document.getElementById("toolTotal");
  var kindsEl = document.getElementById("toolKinds");
  function recalc(){
    var sum = 0, rounds = 0;
    document.querySelectorAll("[data-tool-round]").forEach(function(row){
      var on = row.querySelector('[data-want="1"]');
      if (on && on.getAttribute("aria-pressed") === "true") {
        sum += Number(on.getAttribute("data-total")); rounds++;
      }
    });
    totalEl.textContent = sum;
    kindsEl.textContent = rounds * 6;
  }
  document.querySelectorAll("[data-tool-round]").forEach(function(row){
    row.querySelectorAll("[data-want]").forEach(function(btn){
      btn.addEventListener("click", function(){
        var want = btn.getAttribute("data-want") === "1";
        row.querySelectorAll("[data-want]").forEach(function(b){
          var isWant = b.getAttribute("data-want") === "1";
          var active = isWant === want;
          b.setAttribute("aria-pressed", active ? "true" : "false");
          b.className = "btn sm " + (active ? "pink" : "ghost");
        });
        recalc();
      });
    });
  });
  recalc();
})();
</script>
` + footer();
}

/* ---------- ガチャのコンプ計算機（2026-12-12 新設・AIO診断 #4） ----------
   種類数と1回価格から、クーポンコレクターの式で
   「重複なしの下限／等確率ランダムの期待回数・期待費用／予算内でそろう確率の目安」
   を出す対話型の道具。前提（等確率・ランダム・独立）は画面に明示する。
   計算式の土台は /kotoba/gacha/ の解説と同じ。初期表示は全8種・1回400円・
   予算10,000円（期待費用 約8,697円）を答え先行で置く。 */
function harmonicN(n) { let s = 0; for (let i = 1; i <= n; i++) s += 1 / i; return s; }
function binomN(n, k) { let r = 1; for (let i = 0; i < k; i++) r = r * (n - i) / (i + 1); return r; }
function gachaCompleteProb(n, k) {
  if (k < n) return 0;
  let p = 0;
  for (let j = 0; j <= n; j++) {
    const t = binomN(n, j) * Math.pow((n - j) / n, k);
    p += (j % 2 === 0) ? t : -t;
  }
  return Math.min(1, Math.max(0, p));
}
function gachaToolPage() {
  const crumbsArr = [
    { name: "トップ", path: "/" },
    { name: "言葉のまま、相談していい", path: "/kotoba/" },
    { name: "ガチャのコンプ計算機", path: "/tools/gacha-complete/" }
  ];
  const N0 = 8, P0 = 400, B0 = 10000;
  const expDraws = N0 * harmonicN(N0);
  const expCost = Math.round(expDraws * P0);
  const draws0 = Math.floor(B0 / P0);
  const prob0 = gachaCompleteProb(N0, draws0);
  const oshiProb0 = 1 - Math.pow((N0 - 1) / N0, draws0);
  const nChips = [4, 5, 6, 7, 8, 10, 12].map(n => `<button type="button" class="btn ${n === N0 ? "pink" : "ghost"} sm" data-gn="${n}" aria-pressed="${n === N0 ? "true" : "false"}">全${n}種</button>`).join("");
  const pChips = [200, 300, 400, 500].map(v => `<button type="button" class="btn ${v === P0 ? "pink" : "ghost"} sm" data-gp="${v}" aria-pressed="${v === P0 ? "true" : "false"}">${v}円</button>`).join("");
  const bChips = [3000, 5000, 10000, 20000].map(v => `<button type="button" class="btn ${v === B0 ? "pink" : "ghost"} sm" data-gb="${v}" aria-pressed="${v === B0 ? "true" : "false"}">${v.toLocaleString("ja-JP")}円</button>`).join("");
  return head({
    path: "/tools/gacha-complete/",
    title: "ガチャのコンプ計算機｜全種そろえるまで平均いくら？ 期待値と予算内でそろう確率 ─ KIDULTIA",
    description: "ガチャ（カプセルトイ）で全種類そろえるまでの期待回数・期待費用と、予算内でそろう確率の目安を計算する計算機。前提（全種類が等確率・ランダム）を明示して計算します。たとえば全8種・1回400円なら期待費用は約8,697円です。",
    ogType: "article",
    jsonld: [graph([crumbLd(crumbsArr)])]
  }) + header() + `
<main>
${crumbs(crumbsArr)}
<div class="prod-main">
<h1 style="margin-top:26px">ガチャのコンプ計算機 ─ 全種そろえるまで、平均いくら？</h1>
<p style="color:var(--muted)">ガチャは1回が安い。でも「全種そろえるまで」は、いくらになるか分からない買い方です。種類数と1回価格を選ぶと、平均の回数と金額（期待値）がその場で出ます。計算の前提は、このページに全部書いてあります。</p>
<div class="answer-box">
<p class="answer-label">答えの例（全${N0}種・1回${P0}円の場合）</p>
<p class="answer-num">約${yen(expCost)}</p>
<p class="answer-note">全${N0}種をそろえるまでの平均（期待値）は約${expDraws.toFixed(1)}回で、約${yen(expCost)}です。重複が一切なければ${N0}回・${yen(N0 * P0)}で済みますが、ランダムでは平均してこのくらいかかります。</p>
</div>
<div class="tool-round">
<div class="tool-round-head"><span class="tool-round-tag">種類数</span></div>
<div class="tool-toggle" role="group" aria-label="種類数の選択" id="gachaNChips">${nChips}</div>
<p style="margin-top:10px">種類数：<input type="number" id="gachaN" value="${N0}" min="2" max="30" step="1" inputmode="numeric" style="font-size:18px;padding:8px 10px;max-width:120px" /> 種（2〜30種）</p>
<div class="tool-round-head" style="margin-top:14px"><span class="tool-round-tag">1回の価格</span></div>
<div class="tool-toggle" role="group" aria-label="1回価格の選択" id="gachaPChips">${pChips}</div>
<p style="margin-top:10px">1回：<input type="number" id="gachaPrice" value="${P0}" min="10" step="10" inputmode="numeric" style="font-size:18px;padding:8px 10px;max-width:160px" /> 円</p>
<div class="tool-round-head" style="margin-top:14px"><span class="tool-round-tag">予算（そろう確率の目安を出すため）</span></div>
<div class="tool-toggle" role="group" aria-label="予算の選択" id="gachaBChips">${bChips}</div>
<p style="margin-top:10px">予算：<input type="number" id="gachaBudget" value="${B0}" min="0" step="100" inputmode="numeric" style="font-size:18px;padding:8px 10px;max-width:160px" /> 円</p>
</div>
<div class="answer-box" aria-live="polite">
<p class="answer-label">あなたの条件では</p>
<p class="answer-num" style="font-size:30px;line-height:1.5">期待費用 約<span id="gachaExpCost">${yen(expCost)}</span></p>
<p class="answer-note" id="gachaDetail">重複なしの下限：${N0}回・${yen(N0 * P0)}／平均（期待値）：約${expDraws.toFixed(1)}回・約${yen(expCost)}／予算${yen(B0)}では${draws0}回回せて、全種そろう確率の目安は約${(prob0 * 100).toFixed(1)}%、推し1点が出る確率は約${(oshiProb0 * 100).toFixed(1)}%です。</p>
</div>
<h2 style="margin-top:34px">この計算の前提（大事なところ）</h2>
<ul class="caution-list">
<li>※ 前提は3つです。①全種類が同じ確率で出ること（等確率）、②出る種類はランダムで選べないこと、③1回ごとの結果が次に影響しないこと。この前提で成り立つ計算（クーポンコレクターという考え方）です。式は「種類の数 ×（1 + 1/2 + … + 1/種類の数）」です。</li>
<li>※ 種類ごとに出やすさが違う商品（レア枠があるもの）では、この計算は当てはまりません。出やすさが公式に公表されていない商品では、実際の回数は平均から大きく外れることがあります。</li>
<li>※ 「平均（期待値）」は目安です。平均より早くそろうこともあれば、平均の2倍近くかかることもあります。確率の目安も、同じ前提の上での計算です。</li>
<li>※ 予算は先に決めるための数字です。期待費用が予算を超える場合は、「全種は狙わず、推し1点だけ」「コンプリートセットで買う」という選び方もあります。やめどきは回し始める前に決めてください。</li>
<li>※ この計算も計算保証の対象です。計算や前提の書き方に誤りがあったら、確認から24時間以内に直し、<a href="/corrections/" style="color:var(--pink-deep)">訂正記録</a>に残します。</li>
</ul>
<p class="source-line">計算の土台：<a href="/kotoba/gacha/" style="color:var(--pink-deep)">「推しが出るまで回したら、いくらかかるの？」</a>（計算式と具体例の解説） ─ ${fmtDateJ(GEN_DATE)}確認</p>
<p style="margin-top:26px"><a href="/kotoba/gacha/" style="color:var(--pink-deep)">計算の考え方を、文章で読む</a>　<a href="/kimeru/" style="color:var(--pink-deep)">コンプリートセットという選び方（最終段階・PR）</a>　<a href="/calendar/" style="color:var(--pink-deep)">お買い物カレンダーを見る</a></p>
<div style="max-width:680px;margin:26px auto 0">
${helpedCheck("tool", "gacha-complete")}
</div>
</div>
</main>
<script>
(function(){
  var nEl = document.getElementById("gachaN");
  var priceEl = document.getElementById("gachaPrice");
  var budgetEl = document.getElementById("gachaBudget");
  var costEl = document.getElementById("gachaExpCost");
  var detailEl = document.getElementById("gachaDetail");
  function yen(n){ return Math.round(n).toLocaleString("ja-JP") + "円"; }
  function harm(n){ var s = 0; for (var i = 1; i <= n; i++) s += 1 / i; return s; }
  function binom(n, k){ var r = 1; for (var i = 0; i < k; i++) r = r * (n - i) / (i + 1); return r; }
  function completeProb(n, k){
    if (k < n) return 0;
    var p = 0;
    for (var j = 0; j <= n; j++){
      var t = binom(n, j) * Math.pow((n - j) / n, k);
      p += (j % 2 === 0) ? t : -t;
    }
    return Math.min(1, Math.max(0, p));
  }
  function pct(x){ return (x * 100).toFixed(1) + "%"; }
  function recalc(){
    var n = Math.min(30, Math.max(2, Math.floor(Number(nEl.value) || 2)));
    var price = Math.max(0, Number(priceEl.value) || 0);
    var budget = Math.max(0, Number(budgetEl.value) || 0);
    var draws = harm(n) * n;
    var cost = draws * price;
    var k = price > 0 ? Math.floor(budget / price) : 0;
    var pc = completeProb(n, k);
    var po = 1 - Math.pow((n - 1) / n, k);
    costEl.textContent = yen(cost);
    detailEl.textContent = "重複なしの下限：" + n + "回・" + yen(n * price) +
      "／平均（期待値）：約" + draws.toFixed(1) + "回・約" + yen(cost) +
      "／予算" + yen(budget) + "では" + k + "回回せて、全種そろう確率の目安は約" + pct(pc) +
      "、推し1点が出る確率は約" + pct(po) + "です。" +
      "（推し1点狙いの平均は" + n + "回です）";
  }
  function wire(id, attr, apply){
    var box = document.getElementById(id);
    if (!box) return;
    box.querySelectorAll("[data-" + attr + "]").forEach(function(btn){
      btn.addEventListener("click", function(){
        box.querySelectorAll("[data-" + attr + "]").forEach(function(b){
          var on = b === btn;
          b.setAttribute("aria-pressed", on ? "true" : "false");
          b.className = "btn sm " + (on ? "pink" : "ghost");
        });
        apply(Number(btn.getAttribute("data-" + attr)));
        recalc();
      });
    });
  }
  function clearChips(id, attr){
    var box = document.getElementById(id);
    if (!box) return;
    box.querySelectorAll("[data-" + attr + "]").forEach(function(b){
      b.setAttribute("aria-pressed", "false");
      b.className = "btn sm ghost";
    });
  }
  wire("gachaNChips", "gn", function(v){ nEl.value = v; });
  wire("gachaPChips", "gp", function(v){ priceEl.value = v; });
  wire("gachaBChips", "gb", function(v){ budgetEl.value = v; });
  nEl.addEventListener("input", function(){ clearChips("gachaNChips", "gn"); recalc(); });
  priceEl.addEventListener("input", function(){ clearChips("gachaPChips", "gp"); recalc(); });
  budgetEl.addEventListener("input", function(){ clearChips("gachaBChips", "gb"); recalc(); });
  recalc();
})();
</script>
` + footer();
}

/* ---------- 福袋ハブ（2026-12-12 新設） ----------
   公式発表のある福袋だけを、価格・中身・期間・買える場所・出典つきで一覧化する。
   「元が取れるか」の判定は、中身の定価合計が公式情報から算出できる場合だけ行い、
   算出できないものは「公式未公表」と正直に書く（数字を創らない）。 */
function fukubukuroPage() {
  const crumbsArr = [
    { name: "トップ", path: "/" },
    { name: "福袋", path: "/fukubukuro/" }
  ];
  const items = fukubukuro.slice().sort((a, b) => (a.sortDate || "9999") < (b.sortDate || "9999") ? -1 : 1);
  const judged = items.filter(f => f.valueTotal != null);
  const hero = items.find(f => f.photo);
  const art = articles.find(a => a.id === "g28");
  const cards = items.map(f => {
    const visual = f.photo
      ? `<img src="/${esc(f.photo)}" alt="${esc(f.name)}" loading="lazy" />${creditHtml(f)}`
      : thumbType({ maker: f.maker || "", cat: "その他", character: f.brand || "", name: f.name });
    const verdict = f.valueTotal != null
      ? `<div class="enough-box"><h3>編集部の判定：中身の定価合計は ${yen(f.valueTotal)}</h3><p>${esc(f.valueNote || "")}</p><p>福袋の価格 ${yen(f.price)} との差は <strong>${yen(f.valueTotal - f.price)}</strong> です。${esc(f.verdict || "")}</p></div>`
      : `<div class="enough-box"><h3>編集部の判定：まだ計算できません</h3><p>中身の定価合計は公式未公表のため、「元が取れるか」は計算できません。分からないものは、分からないと書きます。${esc(f.verdict || "")}</p>${f.valueVerdict ? `<p>${esc(f.valueVerdict)}</p>` : ""}</div>`;
    return `<article class="cal-prod" id="${esc(f.id)}">
<div class="p-thumb">${visual}</div>
<div class="cal-prod-body">
<div class="cal-prod-top"><span class="cal-date-badge">${esc(f.periodShort || f.periodText || "")}</span>${kindBadge("limited", "福袋")}<span>${esc(f.brand || "")}</span></div>
<h4>${esc(f.name)}</h4>
<dl class="cal-fields" style="grid-template-columns:1fr">
<div><dt>価格（税込）</dt><dd>${priceLabel(f)}</dd></div>
<div><dt>中身</dt><dd>${esc(f.contentsText || "")}</dd></div>
<div><dt>予約・販売期間</dt><dd>${esc(f.periodText || "")}</dd></div>
<div><dt>買える場所</dt><dd>${esc(f.store || "")}</dd></div>
</dl>
${verdict}
<p class="source-line">出典：<a href="${esc(f.sourceUrl)}" target="_blank" rel="noopener" data-official-link="info">${esc(f.source)}</a> ─ ${esc(f.checked)}確認</p>
${f.shopUrl ? `<div class="prod-links"><a class="btn pink sm" href="${esc(f.shopUrl)}" target="_blank" rel="noopener" data-official-link="shop">公式ショップで見る</a></div>` : ""}
</div></article>`;
  }).join("");
  return head({
    path: "/fukubukuro/",
    title: "福袋まとめ｜中身・価格・元が取れるかまで公式情報で確認 ─ KIDULTIA",
    description: "公式発表のあるキャラクターグッズの福袋だけを、価格（税込）・中身・予約／販売期間・買える場所つきで一覧化。中身の定価合計が公式情報から計算できる福袋は「元が取れるか」まで判定し、計算できないものは「公式未公表」と正直に書きます。",
    ogType: "article",
    ogImage: hero ? hero.photo : "assets/photos/fukubukuro-hero.webp",
    jsonld: [graph([crumbLd(crumbsArr), {
      "@type": "ItemList", "name": "KIDULTIA 福袋まとめ",
      "numberOfItems": items.length,
      "itemListElement": items.map((f, i) => ({ "@type": "ListItem", "position": i + 1, "name": f.name, "url": BASE + "/fukubukuro/#" + f.id }))
    }])]
  }) + header() + `
<main>
${crumbs(crumbsArr)}
<div class="page-head ip-head">
<div class="ip-hero">
<div class="ip-hero-copy">
<p class="latin">LUCKY BAG ─ 福袋</p>
<h1>福袋は、中身と値段が合っているかで決める。</h1>
<p class="promise" style="margin-top:10px">公式発表のある福袋だけを載せています。各福袋に、価格・中身・予約と販売の期間・買える場所を、公式情報で確認して付けました。</p>
<p class="ip-counts">掲載：福袋 ${items.length}件 ─ 最終確認日 ${fmtDateJ(GEN_DATE)}（公式情報で確認）</p>
</div>
${hero ? `<div class="ip-hero-photo">
<figure><img src="/${esc(hero.photo)}" alt="${esc(hero.name)}" /><span class="capsule hero-capsule"><span class="half">福袋</span><span class="rest">${esc(priceLabel(hero))}</span></span></figure>
<span class="hero-credit">${esc(hero.name)}${hero.photoCredit ? "／" + esc(hero.photoCredit) : ""}</span>
</div>` : `<div class="ip-hero-photo">
<figure><img src="/assets/photos/fukubukuro-hero.webp" alt="リボンの付いたギフトボックス" /><span class="capsule hero-capsule"><span class="half">福袋</span><span class="rest">${items.length}件を掲載</span></span></figure>
<span class="hero-credit">テーマ写真：Photo by Pixabay on Pexels（フリー素材）</span>
</div>`}
</div>
</div>
<div class="wrap">
<div class="answer-box">
<p class="answer-label">先に答え（このページの判定）</p>
<p class="answer-num" style="font-size:30px;line-height:1.4">${items.length}件中、判定できたのは${judged.length}件</p>
<p class="answer-note">「元が取れるか」は、中身の定価合計が公式情報から計算できる福袋だけで判定しています。計算できない福袋は、その理由を正直に書きました。下の一覧で、1件ずつ確認できます。</p>
</div>
<section class="blk">
${secHead("福袋の一覧", "LUCKY BAGS")}
<div class="cal-list" style="grid-template-columns:1fr">
${cards}
</div>
</section>
<div class="prose">
<h2>福袋で損をしないための、3つの確認</h2>
<p>1つ目は中身です。公式が中身を公表している福袋は、定価合計と価格を比べられます。公表していない福袋は「運」に値段が付いていると考えて、金額の上限を先に決めてください。2つ目は期間です。福袋は予約で完売することがあり、店頭販売があるかどうかで動き方が変わります。各福袋の「予約・販売期間」を確認してください。3つ目は買える場所です。公式ショップと店舗で開始日が違うことがあるので、「買える場所」の欄を見てください。</p>
<p>数字が公式情報と違っていたら、確認から24時間以内に直し、<a href="/corrections/" style="color:var(--pink-deep)">訂正記録</a>に残します（計算保証）。</p>
${art ? `<p><a href="${articleUrl(art)}" style="color:var(--pink-deep)">判定の読み方を記事で読む：${esc(art.title)}</a></p>` : ""}
<p><a href="/season/" style="color:var(--pink-deep)">暮らしの暦（ボーナスと福袋）</a>　<a href="/calendar/" style="color:var(--pink-deep)">お買い物カレンダーを見る</a></p>
</div>
<div style="max-width:680px;margin:0 auto;padding:0 20px">
${helpedCheck("guide", "fukubukuro")}
</div>
</div>
</main>
` + footer();
}

/* ---------- 一番くじ オンライン 計算・条件（2026-12-12 新設） ----------
   オンラインくじ各サービスの公式条件（1回の価格・送料・発送・ラストワン賞）を
   一覧化し、「○回引くといくらか」を前提明示で計算できるようにする。
   確率・期待値は、等確率が公式に明記されている場合だけ扱う（今回は扱わない）。 */
function kujiOnlinePage() {
  const crumbsArr = [
    { name: "トップ", path: "/" },
    { name: "オンラインくじの計算と条件", path: "/kuji-online/" }
  ];
  const svcs = kujiData.services || [];
  const s0 = svcs[0] || {};
  const exPrice = 850, exTimes = 10;
  const exShip = s0.shippingFee != null ? s0.shippingFee : 0;
  const exTotal = exPrice * exTimes + exShip;
  const svcRows = svcs.map(s => `<article class="cal-prod">
<div class="cal-prod-body" style="width:100%">
<div class="cal-prod-top">${kindBadge("limited", "オンラインくじ")}<span>${esc(s.operator || "")}</span></div>
<h4>${esc(s.name)}</h4>
<dl class="cal-fields" style="grid-template-columns:1fr">
<div><dt>1回の価格</dt><dd>${esc(s.priceText || "")}</dd></div>
<div><dt>送料</dt><dd>${esc(s.shippingText || "")}</dd></div>
<div><dt>発送</dt><dd>${esc(s.deliveryText || "")}</dd></div>
<div><dt>ラストワン賞</dt><dd>${esc(s.lastOneText || "")}</dd></div>
</dl>
${(s.notes && s.notes.length) ? `<ul class="caution-list">${s.notes.map(n => `<li>${esc(n)}</li>`).join("")}</ul>` : ""}
<p class="source-line">出典：<a href="${esc(s.sourceUrl)}" target="_blank" rel="noopener" data-official-link="info">${esc(s.sourceName || s.name + " 公式サイト")}</a> ─ ${esc(s.checked)}確認</p>
</div></article>`).join("");
  const svcChips = svcs.map((s, i) => `<button type="button" class="btn ${i === 0 ? "pink" : "ghost"} sm" data-svc="${i}" data-ship="${s.shippingFee != null ? s.shippingFee : ""}" aria-pressed="${i === 0 ? "true" : "false"}">${esc(s.name)}</button>`).join("");
  const timeChips = [1, 3, 5, 10, 20, 30].map(n => `<button type="button" class="btn ${n === exTimes ? "pink" : "ghost"} sm" data-times="${n}" aria-pressed="${n === exTimes ? "true" : "false"}">${n}回</button>`).join("");
  return head({
    path: "/kuji-online/",
    title: "オンラインくじの計算と条件｜○回引くといくらか、一番くじオンライン・くじ引き堂・エニマイくじ ─ KIDULTIA",
    description: "一番くじオンライン、くじ引き堂、エニマイくじなどオンラインくじ各サービスの、1回の価格・送料・発送条件・ラストワン賞の条件を公式情報で一覧化。「○回引くといくらか」を前提明示で計算できます。",
    ogType: "article",
    jsonld: [graph([crumbLd(crumbsArr)])]
  }) + header() + `
<main>
${crumbs(crumbsArr)}
<div class="prod-main">
<h1 style="margin-top:26px">オンラインくじは、引く前に総額を出す。</h1>
<p style="color:var(--muted)">オンラインくじは、1回の価格に送料が乗ります。回数を決める前に「○回引くと、送料込みでいくらか」を出しておくと、引きすぎを防げます。各サービスの条件は公式情報で確認しました。</p>
<div class="answer-box">
<p class="answer-label">答えの形（送料込みの総額）</p>
<p class="answer-num" style="font-size:30px;line-height:1.4">1回の価格 × 回数 ＋ 送料</p>
<p class="answer-note">たとえば1回${exPrice}円のくじを${exTimes}回引くと、くじ代 ${yen(exPrice * exTimes)} ＋ 送料 ${yen(exShip)}（${esc(s0.name || "")}の場合）＝ <strong>${yen(exTotal)}</strong> です。下の計算で、サービスと回数を変えて試せます。</p>
</div>
<h2 style="margin-top:34px">送料込みで計算する</h2>
<p style="color:var(--muted)">サービスを選ぶと、そのサービスの公式の送料（注文ごと）が入ります。1回の価格は、引きたいくじの公式ページで確認した金額を入れてください（くじごとに異なります）。</p>
<div class="tool-round">
<div class="tool-round-head"><span class="tool-round-tag">サービス</span></div>
<div class="tool-toggle" role="group" aria-label="サービスの選択" id="kujiSvc">${svcChips}</div>
<div class="tool-round-head" style="margin-top:14px"><span class="tool-round-tag">1回の価格（円）</span></div>
<p><input type="number" id="kujiPrice" value="${exPrice}" min="0" step="10" inputmode="numeric" style="font-size:18px;padding:8px 10px;max-width:200px" /> 円（入力例として${exPrice}円を入れています）</p>
<div class="tool-round-head" style="margin-top:14px"><span class="tool-round-tag">回数</span></div>
<div class="tool-toggle" role="group" aria-label="回数の選択" id="kujiTimes">${timeChips}</div>
<p style="margin-top:14px">送料：<input type="number" id="kujiShip" value="${exShip}" min="0" step="10" inputmode="numeric" style="font-size:18px;padding:8px 10px;max-width:200px" /> 円（サービスの公式条件から初期値を入れています。まとめ発送等で変わる場合は直してください）</p>
</div>
<div class="answer-box" aria-live="polite">
<p class="answer-label">あなたの条件では</p>
<p class="answer-num"><span id="kujiTotal">${yen(exTotal)}</span></p>
<p class="answer-note"><span id="kujiBreakdown">くじ代 ${yen(exPrice * exTimes)} ＋ 送料 ${yen(exShip)}</span>（税込・送料込み）</p>
</div>
<ul class="caution-list">
<li>※ 1回の価格はくじごとに異なります。この計算の初期値は入力例です。実際の引く前に、各くじの公式ページで1回の価格を確認してください。</li>
<li>※ 送料は注文ごとにかかるのが基本です。複数回に分けて注文すると、そのつど送料がかかります。</li>
<li>※ 何回引けば推しが出るかは、計算では分かりません。くじの中身の割合は公式に公表されていないため、KIDULTIAは「当たるまでの回数」の計算を出しません。分かるのは、回数を決めたときの総額だけです。</li>
<li>※ この計算も計算保証の対象です。数字が公式情報と違っていたら、確認から24時間以内に直し、<a href="/corrections/" style="color:var(--pink-deep)">訂正記録</a>に残します。</li>
</ul>
<h2 style="margin-top:34px">サービスごとの条件（公式確認）</h2>
<div class="cal-list" style="grid-template-columns:1fr">
${svcRows}
</div>
<p style="margin-top:26px"><a href="/goods/" style="color:var(--pink-deep)">商品一覧を見る</a>　<a href="/calendar/" style="color:var(--pink-deep)">お買い物カレンダーを見る</a>　<a href="/kotoba/gacha/" style="color:var(--pink-deep)">推しが出るまで回したら、いくらかかるの？</a></p>
<div style="max-width:680px;margin:26px auto 0">
${helpedCheck("guide", "kuji-online")}
</div>
</div>
</main>
<script>
(function(){
  var priceEl = document.getElementById("kujiPrice");
  var shipEl = document.getElementById("kujiShip");
  var totalEl = document.getElementById("kujiTotal");
  var bdEl = document.getElementById("kujiBreakdown");
  var times = ${exTimes};
  function yen(n){ return n.toLocaleString("ja-JP") + "円"; }
  function recalc(){
    var price = Math.max(0, Number(priceEl.value) || 0);
    var ship = Math.max(0, Number(shipEl.value) || 0);
    var sub = price * times;
    totalEl.textContent = yen(sub + ship);
    bdEl.textContent = "くじ代 " + yen(sub) + "（" + yen(price) + " × " + times + "回）＋ 送料 " + yen(ship);
  }
  function wireChips(id, attr, cb){
    var box = document.getElementById(id);
    if (!box) return;
    box.querySelectorAll("[data-" + attr + "]").forEach(function(btn){
      btn.addEventListener("click", function(){
        box.querySelectorAll("[data-" + attr + "]").forEach(function(b){
          var on = b === btn;
          b.setAttribute("aria-pressed", on ? "true" : "false");
          b.className = "btn sm " + (on ? "pink" : "ghost");
        });
        cb(btn);
        recalc();
      });
    });
  }
  wireChips("kujiSvc", "svc", function(btn){
    var ship = btn.getAttribute("data-ship");
    if (ship !== "") shipEl.value = ship;
  });
  wireChips("kujiTimes", "times", function(btn){ times = Number(btn.getAttribute("data-times")); });
  priceEl.addEventListener("input", recalc);
  shipEl.addEventListener("input", recalc);
  recalc();
})();
</script>
` + footer();
}

/* ---------- プライズ カレンダー（2026-12-12 新設） ----------
   今月・来月に登場予定のプライズ（クレーンゲーム景品）を、メーカー公式の
   登場時期・メーカー・IPで一覧化する。プライズは非売品のため価格は出さない。 */
function prizePage() {
  const crumbsArr = [
    { name: "トップ", path: "/" },
    { name: "プライズ登場カレンダー", path: "/prize/" }
  ];
  const months = [...new Set(prizeItems.map(x => x.ym))].sort();
  const groups = months.map(ym => {
    const list = prizeItems.filter(x => x.ym === ym);
    const rows = list.map(x => `<div class="cal-prod">
<div class="p-thumb">${thumbType({ maker: x.maker || "", cat: x.kind || "その他", character: x.ip || "", name: x.name })}</div>
<div class="cal-prod-body">
<div class="cal-prod-top"><span class="cal-date-badge">${esc(x.dateText)}</span>${kindBadge("limited", "プライズ")}<span>${esc(x.kind || "")}</span></div>
<h4>${esc(x.name)}</h4>
<dl class="cal-fields" style="grid-template-columns:1fr">
<div><dt>メーカー</dt><dd>${esc(x.maker)}</dd></div>
<div><dt>IP・キャラクター</dt><dd>${esc(x.ip || "")}</dd></div>
<div><dt>登場時期</dt><dd>${esc(x.dateText)}（公式発表）</dd></div>
</dl>
<p class="source-line">出典：<a href="${esc(x.sourceUrl)}" target="_blank" rel="noopener" data-official-link="info">${esc(x.source)}</a> ─ ${esc(x.checked)}確認</p>
</div></div>`).join("");
    return `<section class="blk">${secHead(monthLabel(ym) + "に登場予定", "PRIZE ─ " + ym)}<div class="cal-list">${rows}</div></section>`;
  }).join("");
  return head({
    path: "/prize/",
    title: "プライズ登場カレンダー｜今月・来月のクレーンゲーム景品を公式発表で一覧 ─ KIDULTIA",
    description: "今月・来月に登場予定のプライズ（クレーンゲーム景品）を、メーカー公式の登場時期・メーカー・IPで一覧化。プライズは非売品です。「いつ、どこで獲れるか」を公式情報で確認して掲載します。",
    ogType: "article",
    ogImage: "assets/photos/prize-hero.webp",
    jsonld: [graph([crumbLd(crumbsArr), {
      "@type": "ItemList", "name": "KIDULTIA プライズ登場カレンダー",
      "numberOfItems": prizeItems.length,
      "itemListElement": prizeItems.map((x, i) => ({ "@type": "ListItem", "position": i + 1, "name": x.name }))
    }])]
  }) + header() + `
<main>
${crumbs(crumbsArr)}
${pageHeadH1("PRIZE CALENDAR", "プライズ登場カレンダー")}
<div class="wrap">
<figure style="margin:22px 0 0"><img src="/assets/photos/prize-hero.webp" alt="クレーンゲーム機の中に並ぶぬいぐるみの景品" style="width:100%;height:auto;display:block;border:3px solid #111" /><figcaption class="hero-credit" style="margin-top:6px">テーマ写真：Photo by Jonny Phan on Pexels（フリー素材）</figcaption></figure>
<div class="answer-box">
<p class="answer-label">先に答え（プライズの大事な前提）</p>
<p class="answer-num" style="font-size:30px;line-height:1.4">プライズは、獲るもの</p>
<p class="answer-note">プライズ（クレーンゲーム景品）は非売品です。だからこのページに価格は載せていません。載せているのは、メーカー公式が発表した「いつ登場するか」「どのIPか」です。掲載：${prizeItems.length}件 ─ 最終確認日 ${fmtDateJ(GEN_DATE)}。</p>
</div>
${groups}
<div class="prose">
<h2>プライズを獲るときの、3つの確認</h2>
<p>1つ目は登場時期です。プライズは登場直後に人気の景品から無くなります。公式発表の登場時期を確認して、行く日を決めてください。2つ目は取扱店舗です。同じ景品でも、入荷する店舗と時期はチェーンや店舗で異なります。出かける前に、行く店舗の公式の入荷情報を確認してください。3つ目は上限です。プライズは「あと少し」が続きやすい遊びです。使う金額の上限を先に決めておくと、後悔が残りません。</p>
<p>転売で買う場合は、送料込みの総額と、偽物のリスクを確かめてからにしてください。公式の再登場（再投入）がある景品も多いので、焦って高値で買う前に、メーカー公式の発表を確認するのが安全です。</p>
<p><a href="/calendar/" style="color:var(--pink-deep)">お買い物カレンダーを見る</a>　<a href="/goods/" style="color:var(--pink-deep)">商品一覧を見る</a></p>
</div>
<div style="max-width:680px;margin:0 auto;padding:0 20px">
${helpedCheck("guide", "prize")}
</div>
</div>
</main>
` + footer();
}

/* ---------- 商品ページの買い方比較欄（2026-12-25 新設・CMD-20261224-GROWTH-01差分） ----------
   「安く買いたい」目的への答えを冒頭に置く欄。products.json の任意項目 buyGuide
   （intro／jan／rows[]／judge／sources[]／checked／checkedAt）がある商品だけ出す。
   価格・送料・総額・在庫は確認できたものだけ書き、確認不能は「未確認」と明記する。
   「最安」の保証はしない。限定品・通常品・転売品を混同しない。 */
function buyGuideBox(p) {
  const bg = p.buyGuide;
  if (!bg || !bg.intro) return "";
  const rows = (bg.rows || []).map(r => `<div><dt>${esc(r.shop)}</dt><dd>価格 ${esc(r.price)}／送料 ${esc(r.shipping)}／<strong>送料込み総額 ${esc(r.total)}</strong>／在庫 ${esc(r.stock)}${r.note ? `<br>${esc(r.note)}` : ""}${r.links ? `<br>${r.links.map(l => `<a id="${esc(l.id)}" href="${esc(l.url)}" target="_blank" rel="noopener" style="color:var(--pink-deep)">${esc(l.label)}</a>`).join("／")}` : r.url ? `<br><a${r.linkId ? ` id="${esc(r.linkId)}"` : ""} href="${esc(r.url)}" target="_blank" rel="noopener" style="color:var(--pink-deep)">${esc(r.linkLabel || "販売先を見る")}</a>` : ""}</dd></div>`).join("\n");
  const srcs = (bg.sources || []).map(s => `<a href="${esc(s.url)}" target="_blank" rel="noopener" style="color:var(--pink-deep)">${esc(s.name)}</a>`).join("／");
  return `<h2 class="rel-head">安く買いたい方へ（送料込みで比べる）</h2><div class="art-info" style="margin-left:0;margin-right:0">
<div><dt>先に答え</dt><dd>${esc(bg.intro)}</dd></div>
${bg.jan ? `<div><dt>JAN（同じ商品の目印）</dt><dd>${esc(bg.jan)}</dd></div>` : ""}
${rows}
${bg.notice ? `<div><dt>年末年始の出荷</dt><dd>${esc(bg.notice)}</dd></div>` : ""}
${bg.judge ? `<div><dt>正規品・限定品・転売品の見分け方</dt><dd>${esc(bg.judge)}</dd></div>` : ""}
${srcs ? `<div><dt>根拠</dt><dd>${srcs}</dd></div>` : ""}
<div><dt>確認日時</dt><dd>${esc(bg.checkedAt || fmtDateJ(bg.checked || p.checked))}。価格・在庫は変わるため、注文画面の総額が最終です。「最安」の保証はしません。</dd></div>
</div>`;
}

/* ---------- 商品ページの事後情報欄（2026-12-12 新設・AIO診断 #8） ----------
   「売り切れた後・再販」の欄。products.json の任意項目 afterInfo
   （text／sourceName／sourceUrl／checked）に公式確認できた記録がある商品は
   その記録を出し、無い商品は「確認できていない」ことと確認手順・確認先を出す。
   再販の有無や時期は創作しない。 */
function afterInfoBox(p) {
  const ai = p.afterInfo;
  const head = `<h2 class="rel-head">売り切れた後・再販について</h2>`;
  if (ai && ai.text) {
    return `${head}<div class="art-info" style="margin-left:0;margin-right:0">
<div><dt>再販・事後情報</dt><dd>${esc(ai.text)}</dd></div>
<div><dt>出典</dt><dd><a href="${esc(ai.sourceUrl || p.sourceUrl)}" target="_blank" rel="noopener" style="color:var(--pink-deep)">${esc(ai.sourceName || p.source)}</a></dd></div>
<div><dt>情報確認日</dt><dd>${fmtDateJ(ai.checked || p.checked)}</dd></div>
</div>`;
  }
  if (p.released) {
    return `${head}<div class="art-info" style="margin-left:0;margin-right:0">
<div><dt>再販・事後情報</dt><dd>発売済み・再販発表なし（${fmtDateJ(p.checked)}時点）。この商品はすでに発売されていますが、再販・再入荷・二次抽選の発表は、メーカー公式の出典（${esc(p.source)}）では確認できていません。「発表なし」は「再販がない」という確定情報とは違います。新しい発表が出たら、この欄を実績表示に書き換えます。</dd></div>
<div><dt>確認先</dt><dd><a href="${esc(p.sourceUrl)}" target="_blank" rel="noopener" style="color:var(--pink-deep)">${esc(p.source)}（公式情報）</a>${shopName(p) ? `／<a href="${esc(shopUrl(p))}" target="_blank" rel="noopener" style="color:var(--pink-deep)">${esc(shopName(p))}で見る</a>` : ""}</dd></div>
<div><dt>買えなかったら</dt><dd>完売・売り切れの直後にやる順番は<a href="/sos/" style="color:var(--pink-deep)">「買えなかった直後に、やってほしい順番」</a>にまとめています。再販を待つかどうかの判定は<a href="/miokuri/" style="color:var(--pink-deep)">見送り判断ページ</a>で、販売形態と再販の前例から商品ごとに示しています。</dd></div>
</div>`;
  }
  return `${head}<div class="art-info" style="margin-left:0;margin-right:0">
<div><dt>再販・事後情報</dt><dd>この商品の再販・再入荷・二次抽選の情報は、メーカー公式の発表では確認できていません（${fmtDateJ(p.checked)}時点）。「確認できていない」ことは「再販がない」こととは違います。再販の有無は、メーカー公式ショップと公式ニュースで確認できます。</dd></div>
<div><dt>確認先</dt><dd><a href="${esc(p.sourceUrl)}" target="_blank" rel="noopener" style="color:var(--pink-deep)">${esc(p.source)}（公式情報）</a>${shopName(p) ? `／<a href="${esc(shopUrl(p))}" target="_blank" rel="noopener" style="color:var(--pink-deep)">${esc(shopName(p))}で見る</a>` : ""}</dd></div>
<div><dt>買えなかったら</dt><dd>完売・売り切れの直後にやる順番は<a href="/sos/" style="color:var(--pink-deep)">「買えなかった直後に、やってほしい順番」</a>にまとめています。再販の記録が公式発表で確認できた商品は、そちらのページにも載せています。</dd></div>
</div>`;
}
/* /sos/ の約束（再販・再入荷の履歴を載せ続ける）の実体：
   afterInfo を持つ商品を /sos/ から辿れるようにする動的ブロック */
function resaleRecordBlock() {
  const list = products.filter(p => p.afterInfo && p.afterInfo.text);
  if (!list.length) return "";
  const releasedCount = products.filter(p => p.released).length;
  const datasetLd = {
    "@context": "https://schema.org", "@type": "Dataset",
    "name": "KIDULTIA 再販・再入荷の記録（公式確認済み）",
    "description": `KIDULTIA掲載の発売済み商品${releasedCount}件を対象に、メーカー公式・販売元公式の再販売・再入荷・二次抽選の発表と突き合わせ、公式確認できた記録だけを集めた一覧です。2026年12月25日時点で確認できた記録は${list.length}件です。公式発表が無い商品は記録に入れていません。`,
    "creator": { "@type": "Organization", "name": "KIDULTIA編集部" },
    "temporalCoverage": "2026-12",
    "variableMeasured": "再販売・再入荷・二次抽選の公式発表の有無と開始日"
  };
  return `<h2>再販・再入荷の記録（公式確認済み）</h2>` +
    `<p>対象は、KIDULTIAに掲載している発売済み商品 ${releasedCount}件（全${products.length}件中）です。そのうち、メーカー公式・販売元公式の発表で再販・再入荷・二次抽選が確認できた記録は ${list.length}件です（2026年12月25日時点）。数字の出し方：掲載商品と公式の再販売告知を1件ずつ突き合わせ、公式発表で確認できた分だけを記録に入れます。二次情報だけのものは入れません。限界：公式発表が無いことは「再販がない」こととは違うため、発表が無い商品はこの記録には載せず、各商品ページで「再販発表なし（確認日時点）」と表示しています。</p>` +
    list.map(p => `<p><a href="${productUrl(p)}">${esc(p.name)}</a> ─ ${esc(p.afterInfo.text)}（出典：<a href="${esc(p.afterInfo.sourceUrl || p.sourceUrl)}" target="_blank" rel="noopener">${esc(p.afterInfo.sourceName || p.source)}</a>／${fmtDateJ(p.afterInfo.checked || p.checked)}確認）</p>`).join("") +
    `<p>この記録は、各商品ページの「売り切れた後・再販について」の欄にも載せています。公式発表で新しい再販・再入荷が確認できたら、記録に足していきます。再販を待つかどうかの判定は<a href="/miokuri/" style="color:var(--pink-deep)">見送り判断ページ</a>で、販売形態と再販の前例から商品ごとに示しています。</p>` +
    `<script type="application/ld+json">${JSON.stringify(datasetLd)}</script>`;
}

/* ---------- 商品個別ページ ---------- */
function variantFoldHtml(p) {
  const v = p.variantFold;
  const rows = v.items.map(it => `<div><dt>${esc(it.name)}</dt><dd>${esc(it.text)} <a href="${esc(it.url)}" target="_blank" rel="noopener" style="color:var(--pink-deep)">クーリア公式ストアで見る</a></dd></div>`).join("");
  return `<details style="margin:26px 0 0"><summary style="cursor:pointer;font-weight:700">${esc(v.title)}</summary><div class="art-info" style="margin:12px 0 0">${rows}</div><p style="margin-top:10px">${esc(v.note)}</p></details>`;
}
function productPage(p) {
  const slug = makerSlug(p.maker);
  const crumbsArr = [
    { name: "トップ", path: "/" },
    { name: "商品一覧", path: "/goods/" },
    { name: p.name, path: productUrl(p) }
  ];
  const extra = site.productExtra[p.id] || { scenes: [], taste: "" };
  const related = products.filter(x => x.id !== p.id && (x.maker === p.maker || x.character === p.character)).slice(0, 3);
  const ld = graph([
    {
      "@type": "Product",
      "name": p.name,
      "description": p.point,
      "category": p.cat,
      "image": p.photo ? BASE + "/" + p.photo : BASE + "/assets/hero-photo.jpg",
      "brand": { "@type": "Brand", "name": p.maker },
      ...(p.date && !p.dateText ? { "releaseDate": p.date } : {}),
      ...(p.noOffer ? {} : { "offers": {
        "@type": "Offer", "price": p.price, "priceCurrency": "JPY",
        "url": shopUrl(p),
        "availability": p.released ? "https://schema.org/InStock" : "https://schema.org/PreOrder"
      } })
    },
    crumbLd(crumbsArr)
  ]);
  const desc = `${p.name}（${p.maker}）の発売日・税込価格・販売先をメーカー公式情報で確認して掲載。${truncate(p.point, 80)}`;
  /* CN-06（2026-12-18）：タイトルはIP名を先頭に置く型へ統一する。
     商品名にIP名（character）が含まれない場合はIP名を前置する。
     全種合計は、商品名に「全N種」があり価格表記が「各」（1点あたり）と
     データで確定している場合だけ計算する。それ以外は合計を作らない。 */
  const zenMatch = String(p.name).match(/全(\d+)種/);
  let zenTotal = (zenMatch && String(p.priceNote || "").indexOf("各") >= 0)
    ? { n: Number(zenMatch[1]), total: Number(p.price) * Number(zenMatch[1]) } : null;
  /* CN-06b（2026-12-25）：商品名に「全N種」が無い商品でも、本文（note／point）に
     「全N種…各X円」の形で種類数と1点価格が明記され、その金額が price と一致する
     場合だけ合計を出す。金額が一致しない・種類数だけの商品には合計を作らない。 */
  if (!zenTotal) {
    const txt = `${p.note || ""} ${p.point || ""}`;
    const pats = [
      /全(\d+)種[^。]{0,40}?各\s*([\d,]+)\s*円/,
      /各\s*([\d,]+)\s*円[^。]{0,30}?全(\d+)種/,
      /全(\d+)種[^。]{0,30}?単品\s*([\d,]+)\s*円/,
      /全(\d+)種[^。]{0,40}?1回\s*([\d,]+)\s*円/
    ];
    for (const re of pats) {
      const m = txt.match(re);
      if (!m) continue;
      const n = Number(re === pats[1] ? m[2] : m[1]);
      const unit = Number(String(re === pats[1] ? m[1] : m[2]).replace(/,/g, ""));
      if (n >= 2 && unit === Number(p.price)) { zenTotal = { n, total: unit * n }; break; }
    }
  }
  const ipKey = p.character ? String(p.character).split(/[×（(]/)[0] : "";
  const titleName = (p.character && ipKey && String(p.name).indexOf(ipKey) < 0)
    ? `${p.character}｜${p.name}` : p.name;
  const titleTotal = zenTotal ? `・全${zenTotal.n}種合計${yen(zenTotal.total)}` : "";
  const topTotalBox = `<div class="art-info" style="margin:16px 0 0"><div><dt>先に結論（金額）</dt><dd>${zenTotal
    ? `全${zenTotal.n}種を1点ずつ買うと合計 <strong>${yen(zenTotal.total)}</strong>（税込）。1点は${priceLabel(p)}（税込）。種類を選べない商品は、買った分で全種が揃うとは限りません。`
    : `1点 ${priceLabel(p)}（税込）。発売・受付の状態は「${esc(dateLabel(p))}」です。${p.totalNote ? esc(p.totalNote) : "全種合計は、種類数と1点価格が公式情報で確定した商品だけに表示します。"}`}</dd></div></div>`;
  return head({
    path: productUrl(p),
    noindex: p.indexDecision === "noindex",
    title: `${titleName}｜発売日・価格・販売先${titleTotal} ─ KIDULTIA`,
    description: desc,
    ogType: "article",
    ogImage: p.photo || "",
    jsonld: [ld]
  }) + header() + `
<main>
${crumbs(crumbsArr)}
<div class="prod-hero"><div class="frame${p.photo ? " frame-photo" : ""}">${productVisual(p)}${p.photo ? productCapsule(p) : ""}</div></div>
<div class="prod-main">
<div class="cal-prod-top" style="margin-top:20px"><span class="cal-date-badge">${esc(dateLabel(p))}</span><span class="cat" style="color:var(--pink-deep);font-weight:700">${esc(p.cat)}</span><span class="pr-tag">${esc(p.pr)}</span></div>
<h1>${h1w(p.name)}</h1>
<p style="color:var(--muted);margin:0">${esc(p.character)} ─ <a href="/maker/${slug}/" style="color:var(--pink-deep)">${esc(p.maker)}</a></p>
${topTotalBox}
${buyGuideBox(p)}
<table class="spec-table">
<tr><th>発売日</th><td>${p.monthOnly && p.dateText ? p.dateText : p.dateText ? p.dateText + "発売予定（日にちは公式未公表）" : p.date ? fmtDateJ(p.date) + (p.released ? "（発売中）" : "（予定）") : p.released ? "発売中（個別の発売日は公式未公表）" : "予約・受注受付中（個別の発売日は公式未公表）"}</td></tr>
<tr><th>価格</th><td><span class="price">${priceLabel(p)}</span>（税込）</td></tr>
<tr><th>購入制限</th><td>${esc(p.purchaseLimit || "公式発表に購入制限の明記なし")}</td></tr>
<tr><th>メーカー</th><td><a href="/maker/${slug}/" style="color:var(--pink-deep)">${esc(p.maker)}</a></td></tr>
<tr><th>キャラクター</th><td>${esc(p.character)}</td></tr>
<tr><th>カテゴリ</th><td>${esc(p.cat)}</td></tr>
<tr><th>販売先</th><td>${esc(p.store)}</td></tr>
${p.isbn ? `<tr><th>ISBN</th><td>${esc(p.isbn)}（出版社の公式書誌の表記）</td></tr>` : ""}
${extra.scenes && extra.scenes.length ? `<tr><th>利用シーン</th><td>${esc(extra.scenes.join("／"))}</td></tr>` : ""}
${extra.taste ? `<tr><th>テイスト</th><td>${esc(extra.taste)}</td></tr>` : ""}
</table>
${p.note ? `<p style="font-size:13px;color:var(--muted)">※ ${esc(p.note)}</p>` : ""}
${p.reservation ? reservationBox(p) + "\n" : ""}<div class="prod-links">
<a class="btn ghost" href="${esc(p.sourceUrl)}" target="_blank" rel="noopener" data-official-link="info">公式情報を見る</a>
${p.compareUrl ? `<a class="btn ghost" href="${esc(p.compareUrl)}">${esc(p.compareLabel)}</a>` : ""}
${shopName(p) ? `<a class="btn pink" href="${esc(shopUrl(p))}" target="_blank" rel="noopener" data-official-link="shop" aria-label="${esc(shopName(p))}で見る">公式ショップで見る</a>` : ""}
</div>
<button type="button" class="fav-btn" data-fav="${p.id}" aria-pressed="false"><span class="heart">♡</span> お気に入りに追加</button>
<div style="margin-top:10px">${icsButton(p)}</div>
${kBox(p.point)}
${!p.photo && p.recheckUrl ? `<div class="art-info" style="margin-left:0;margin-right:0"><div><dt>買わない選択も、正解です</dt><dd>この商品は公式画像の掲載準備中のため、写真なしで掲載しています。今すぐ買わなくても大丈夫です。再販・次回入荷の有無は、メーカー公式の確認先でチェックできます：<a href="${esc(p.recheckUrl)}" target="_blank" rel="noopener" style="color:var(--pink-deep)">${esc(p.recheckLabel || "再販・次回入荷は公式ページで確認する")}</a>（確認先：${esc(p.source)}）</dd></div></div>` : ""}
<div class="art-info" style="margin-left:0;margin-right:0">
<div><dt>出典</dt><dd><a href="${esc(p.sourceUrl)}" target="_blank" rel="noopener" style="color:var(--pink-deep)">${esc(p.source)}</a></dd></div>
<div><dt>情報確認日</dt><dd>${fmtDateJ(p.checked)}</dd></div>
<div><dt>PR区分</dt><dd>${esc(p.pr)}</dd></div>
<div><dt>画像について</dt><dd>メーカーの使用許諾を得た公式画像、または公式発表で使用条件が明記された画像を、クレジット表記つきで掲載しています。それ以外はタイポグラフィによる仮表示です。</dd></div>
</div>
${afterInfoBox(p)}
${helpfulVote("product", p.id)}
${helpedCheck("product", p.id)}
${p.variantFold ? variantFoldHtml(p) : ""}
${related.length ? `<h2 class="rel-head">関連する商品</h2><div class="grid">${related.map(productCard).join("")}</div>` : ""}
<p style="margin-top:34px"><a href="/goods/" style="color:var(--pink-deep)">← 商品一覧へ戻る</a>　<a href="/calendar/" style="color:var(--pink-deep)">お買い物カレンダーを見る</a></p>
</div>
</main>
` + footer();
}

/* ---------- 記事個別ページ ---------- */
function articlePage(a) {
  const crumbsArr = [
    { name: "トップ", path: "/" },
    { name: "記事一覧", path: "/news/" },
    { name: a.title, path: articleUrl(a) }
  ];
  const ld = graph([
    {
      "@type": "Article",
      "headline": a.title,
      "description": a.lead,
      "datePublished": a.published,
      "dateModified": a.updated,
      "inLanguage": "ja",
      "image": BASE + "/" + (a.photo || "assets/hero-photo.jpg"),
      "author": { "@type": "Organization", "name": "KIDULTIA編集部" },
      "publisher": { "@type": "Organization", "name": "レイクラム合同会社", "alternateName": "reiclam" },
      "mainEntityOfPage": BASE + articleUrl(a)
    },
    crumbLd(crumbsArr)
  ]);
  const related = (a.related || []).map(articleById).filter(Boolean);
  return head({
    path: articleUrl(a),
    title: `${a.title} ─ KIDULTIA`,
    description: truncate(a.lead, 120),
    ogType: "article",
    jsonld: [ld]
  }) + header() + `
<main>
${crumbs(crumbsArr)}
<div class="art-top">
<div class="art-head">
<div class="meta"><span class="cat">${esc(a.category)}</span>
${site.series[a.id] ? `<span class="series-chip">${esc(site.series[a.id])}</span>` : ""}
<span>公開：${fmtDate(a.published)}</span><span>更新：${fmtDate(a.updated)}</span></div>
<h1>${h1w(a.title)}</h1>
</div>
<p class="art-lead">${esc(a.lead)}</p>
<div class="art-hero"><figure style="margin:0"><div class="frame${a.photo ? " frame-photo" : ""}">${thumbOrPhoto(a, a.title)}${a.photo ? articleCapsule(a) : ""}</div>
<figcaption>画像：${esc(a.imageLicense || site.imgLicense)}</figcaption></figure></div>
</div>
<div class="art-body">
${(a.body || []).join("\n")}
<div class="art-tags">${(a.tags || []).map(t => `<span>#${esc(t)}</span>`).join("")}</div>
</div>
<div style="max-width:680px;margin:0 auto;padding:0 20px">
${site.kComments[a.id] ? kBox(site.kComments[a.id]) : ""}
<div class="art-info" style="margin-left:0;margin-right:0">
<div><dt>出典</dt><dd>${esc(a.source || "")}</dd></div>
<div><dt>画像ライセンス</dt><dd>${esc(a.imageLicense || site.imgLicense)}</dd></div>
<div><dt>区分</dt><dd>${esc(a.adType || "編集記事")}</dd></div>
</div>
${helpfulVote("article", a.id)}
${helpedCheck("article", a.id)}
</div>
<div class="wrap">
${related.length ? `<h2 class="rel-head">関連記事</h2><div class="grid">${related.map(articleCard).join("")}</div>` : ""}
<p style="margin-top:34px"><a href="/news/" style="color:var(--pink-deep)">← 記事一覧へ戻る</a></p>
</div>
</main>
` + footer();
}

/* ---------- 小売店キャンペーン ---------- */
function campaignCard(c) {
  const r = c.rating || {};
  return `<a class="card retail-card" href="${campaignUrl(c)}">
<span class="thumb">${thumbRetail(c, true)}</span>
<span class="meta"><span class="cal-date-badge">${esc(periodShort(c))}</span><span class="cat">${esc(c.type)}</span></span>
<h3>${esc(c.title)}</h3>
<p>${esc(c.retailer)}／${esc(truncate(c.stores || "", 42))}</p>
${typeof r.overall === "number" ? `<p class="rate-line">編集部評価 ${starsHtml(r.overall)}</p>` : ""}
</a>`;
}
/* 編集部評価ボックス（読者投票ではないことを明記する） */
function ratingBox(c) {
  const r = c.rating;
  if (!r) return "";
  const axes = (r.axes || []).map(a =>
    `<tr><th>${esc(a.label)}</th><td>${starsHtml(a.score)}</td></tr>`).join("");
  return `<div class="rate-box">
<div class="rate-head"><span class="rate-title">編集部評価</span>${starsHtml(r.overall)}${typeof r.overall === "number" ? `<span class="rate-num">${r.overall} / 5</span>` : ""}</div>
${axes ? `<table class="rate-axes">${axes}</table>` : ""}
${r.reason ? `<p class="rate-reason">${esc(r.reason)}</p>` : ""}
<p class="rate-note">※KIDULTIA編集部が、各小売店の公式発表の内容（対象商品・コーナーの規模、限定品や特典の内容、割引率、期間、対象店舗の範囲など）をもとに付けた評価です。読者投票ではありません。公式情報だけでは判断できない項目は「―」としています。</p>
</div>`;
}
/* 店長・お店からのコメント。
   公式発表に実際に掲載されたコメントがある場合のみ表示する（創作しない）。
   データがないキャンペーンでは欄自体を出さない。 */
function managerCommentBox(c) {
  if (!c.managerComment) return "";
  return `<div class="mgr-box"><div class="mgr-ava">店</div><div><div class="mgr-name">店長・お店からのコメント</div><p>${esc(c.managerComment)}</p>${c.managerCommentSource ? `<p class="mgr-src">出典：<a href="${esc(c.managerCommentSource)}" target="_blank" rel="noopener">公式発表ページ</a></p>` : ""}</div></div>`;
}
/* Xでの消費者の声。実在が確認できた投稿のみ、短い引用で掲載する */
function xBuzzBox(c) {
  const list = (c.xBuzz || []).filter(x => x && x.text && x.url);
  if (!list.length) return "";
  return `<div class="xbuzz-box">
<h2 class="rel-head" style="margin-top:0">Xでの消費者の声</h2>
${list.map(x => `<blockquote class="xbuzz-item"><p>「${esc(x.text)}」</p><cite>─ ${esc(x.name || "")}${x.handle ? `（<a href="${esc(x.url)}" target="_blank" rel="noopener">@${esc(String(x.handle).replace(/^@/, ""))}</a>）` : ""}${x.date ? ` ／ ${esc(x.date)}` : ""} <a href="${esc(x.url)}" target="_blank" rel="noopener">元投稿を見る</a></cite></blockquote>`).join("")}
<p class="xbuzz-note">※X（旧Twitter）で実際に投稿された消費者の声から、品揃え・コーナー展開・買い物体験に関するものを短く引用しています。</p>
</div>`;
}
/* 特典コンプの計算ボックス（2026-12-12 新設・AIO診断 #5）。
   campaigns.json の任意項目 bonusCalc（公式発表で金額条件が数値で確認できた
   キャンペーンだけに付ける）から、「何円買えば特典がそろうか」の目安を出す。
   perYen 型：○円ごとに1枚。threshold 型：○円以上の会計で1個（選べる場合）。
   選べない特典は「重複なしの下限」とし、等確率前提の期待値も併記する。
   条件が数値で確認できないキャンペーンには付けない（無理に計算しない）。 */
function bonusCalcBox(c) {
  const b = c.bonusCalc;
  if (!b || !b.kinds) return "";
  let main, notes = [];
  if (b.mode === "threshold") {
    const total = b.thresholdYen * b.kinds;
    main = `<p class="answer-num" style="font-size:30px;line-height:1.4">${yen(total)}以上</p>
<p class="answer-note">${esc(b.bonusName)}（全${b.kinds}種）を店舗で選んでそろえるには、${yen(b.thresholdYen)}以上の会計が${b.kinds}回必要です（1会計で1個の計算）。</p>`;
    notes.push("店舗で選べる場合の計算です。");
  } else {
    const low = b.perYen * b.kinds;
    main = `<p class="answer-num" style="font-size:30px;line-height:1.4">${yen(low)}から</p>
<p class="answer-note">${esc(b.bonusName)}（全${b.kinds}種）をそろえるのに必要な購入金額の下限です（${yen(b.perYen)}ごとに1枚 ─ ${b.kinds}枚分）。</p>`;
    if (b.selectable === true) {
      notes.push("特典は選べるため、この金額がそのまま全種そろえる目安になります。");
    } else if (b.selectable === false) {
      const exp = Math.round(b.perYen * b.kinds * harmonicN(b.kinds));
      notes.push(`特典は選べない（ランダム）ため、この金額で全種そろう保証はありません。上の金額は「重複が一切なかった場合」の下限です。全種類が同じ確率で出ると仮定した場合の平均（期待値）は約${yen(exp)}です。前提つきの計算の考え方は、<a href="/tools/gacha-complete/" style="color:var(--pink-deep)">ガチャのコンプ計算機</a>と同じです。`);
    } else {
      notes.push("特典の絵柄が選べるかどうかは、公式発表に明記がありません。上の金額は「もらえる枚数」から出した下限で、選べない場合はこの金額で全種そろうとは限りません。");
    }
  }
  if (b.note) notes.push(esc(b.note));
  notes.push("この計算も計算保証の対象です。条件は公式発表で確認しています（出典・確認日はこのページの下部にあります）。");
  return `<h2 class="rel-head">特典を全部集めるなら ─ 計算</h2>
<div class="answer-box">
<p class="answer-label">特典コンプの目安（公式条件から計算）</p>
${main}
</div>
<ul class="caution-list">${notes.map(n => `<li>※ ${n}</li>`).join("")}</ul>`;
}
/* シリアル応募型キャンペーンの締切ボックス（2026-12-27 追加）
   購入期間・応募締切・当選者手続・フォトフレーム撮影期限は別項目で保持し、
   フェア全体の期間（periodStart/periodEnd）とは混ぜない。
   購入期間が終了済みの場合は新規購入を促さず、既取得者向けの案内に徹する。 */
function applicationDeadlinesBox(c) {
  if (!c.applicationDeadline) return "";
  const rows = [];
  if (c.serialPurchaseEnd) rows.push(`<tr><th>対象商品の購入期間</th><td>${fmtDateJ(c.serialPurchaseEnd)}で終了済み（新規の購入ではシリアルは取得できません）</td></tr>`);
  rows.push(`<tr><th>シリアル応募締切</th><td>${fmtDateJ(c.applicationDeadline)}${c.applicationTime ? " " + esc(c.applicationTime) : ""}まで</td></tr>`);
  if (c.winnerInfoDeadline) rows.push(`<tr><th>当選者の情報入力</th><td>${fmtDateJ(c.winnerInfoDeadline)}${c.winnerInfoTime ? " " + esc(c.winnerInfoTime) : ""}まで</td></tr>`);
  if (c.photoFrameDeadline) rows.push(`<tr><th>獲得済みフォトフレームの撮影</th><td>${fmtDateJ(c.photoFrameDeadline)}${c.photoFrameTime ? " " + esc(c.photoFrameTime) : ""}まで</td></tr>`);
  return `<h2 class="rel-head">応募と当選後の締切 ─ 既にシリアルをお持ちの方へ</h2>
<table class="spec-table">
${rows.join("\n")}
</table>
${c.applicationNote ? `<p style="line-height:1.9;margin:14px 0 0">${esc(c.applicationNote)}</p>` : ""}
${c.applicationUrl ? `<div class="prod-links" style="margin-top:14px"><a class="btn pink" href="${esc(c.applicationUrl)}" target="_blank" rel="noopener" data-official-link="retail">公式の応募案内を見る</a></div>` : ""}`;
}
function campaignPage(c) {
  const crumbsArr = [
    { name: "トップ", path: "/" },
    { name: "小売店キャンペーン", path: "/retail/" },
    { name: c.title, path: campaignUrl(c) }
  ];
  const ld = graph([
    {
      "@type": "Event",
      "name": c.title,
      "description": c.description,
      ...(c.periodStart ? { "startDate": c.periodStart } : {}),
      ...(c.periodEnd ? { "endDate": c.periodEnd } : {}),
      "eventStatus": "https://schema.org/EventScheduled",
      "location": { "@type": "Store", "name": c.retailer },
      "organizer": { "@type": "Organization", "name": c.retailer },
      "url": BASE + campaignUrl(c)
    },
    crumbLd(crumbsArr)
  ]);
  const desc = `${c.retailer}の「${c.title}」の期間・対象店舗・内容を、小売店の公式発表で確認して掲載。${truncate(c.description, 80)}`;
  /* 関連商品：対象キャラクター・ブランドと一致する掲載商品 */
  const tokens = String(c.characters || "").split(/[、・／\/]/).map(s => s.trim()).filter(s => s.length >= 2);
  const related = products.filter(p => tokens.some(t => (p.character || "").indexOf(t) >= 0 || (p.name || "").indexOf(t) >= 0)).slice(0, 3);
  const siblings = campaigns.filter(x => x.retailer === c.retailer && x.id !== c.id).slice(0, 3);
  return head({
    path: campaignUrl(c),
    title: `${c.title}｜${c.retailer}のキャンペーン ─ KIDULTIA`,
    description: desc,
    ogType: "article",
    jsonld: [ld]
  }) + header() + `
<main>
${crumbs(crumbsArr)}
<div class="prod-hero"><div class="frame${c.photo ? " frame-photo" : ""}">${thumbRetail(c)}${c.photo ? campaignCapsule(c) : ""}</div></div>
<div class="prod-main">
<div class="cal-prod-top" style="margin-top:20px"><span class="cal-date-badge">${esc(periodShort(c))}</span><span class="cat" style="color:var(--pink-deep);font-weight:700">${esc(c.type)}</span></div>
<h1>${h1w(c.title)}</h1>
<p style="color:var(--muted);margin:0">${esc(c.retailer)} のキャンペーン情報</p>
<table class="spec-table">
<tr><th>小売店</th><td>${esc(c.retailer)}</td></tr>
<tr><th>種類</th><td>${esc(c.type)}</td></tr>
<tr><th>期間</th><td>${esc(periodLabel(c))}</td></tr>
<tr><th>対象店舗</th><td>${esc(c.stores || "")}</td></tr>
<tr><th>購入制限</th><td>${esc(c.purchaseLimit || "公式発表に購入制限の明記なし")}</td></tr>
${c.characters ? `<tr><th>対象キャラクター・ブランド</th><td>${esc(c.characters)}</td></tr>` : ""}
</table>
<p style="line-height:1.9;margin:20px 0 0">${esc(c.description)}</p>
${applicationDeadlinesBox(c)}
${c.kComment ? kBox(c.kComment) : ""}
${managerCommentBox(c)}
${ratingBox(c)}
${xBuzzBox(c)}
${bonusCalcBox(c)}
<div class="art-info" style="margin-left:0;margin-right:0">
<div><dt>出典</dt><dd><a href="${esc(c.sourceUrl)}" target="_blank" rel="noopener" style="color:var(--pink-deep)">${esc(c.sourceName)}</a></dd></div>
<div><dt>情報確認日</dt><dd>${fmtDateJ(c.checked)}</dd></div>
<div><dt>ご注意</dt><dd>キャンペーンの内容・期間・特典は変更・終了する場合があります。お出かけ前に、必ず小売店の公式発表で最新情報をご確認ください。特典はなくなり次第終了のものがあります。</dd></div>
</div>
<div class="prod-links">
<a class="btn pink" href="${esc(c.sourceUrl)}" target="_blank" rel="noopener" data-official-link="retail">公式発表を見る</a>
</div>
${helpfulVote("campaign", c.id)}
${helpedCheck("campaign", c.id)}
${related.length ? `<h2 class="rel-head">関連する商品</h2><div class="grid">${related.map(productCard).join("")}</div>` : ""}
${siblings.length ? `<h2 class="rel-head">${esc(c.retailer)}の他のキャンペーン</h2><div class="grid">${siblings.map(campaignCard).join("")}</div>` : ""}
<p style="margin-top:34px"><a href="/retail/" style="color:var(--pink-deep)">← 小売店キャンペーン一覧へ戻る</a></p>
</div>
</main>
` + footer();
}

function retailIndexPage() {
  const sorted = campaignSort(campaigns);
  const crumbsArr = [{ name: "トップ", path: "/" }, { name: "小売店キャンペーン", path: "/retail/" }];
  const retailers = [...new Set(campaigns.map(c => c.retailer))];
  const ld = graph([crumbLd(crumbsArr), {
    "@type": "ItemList", "name": "KIDULTIA 小売店キャンペーン一覧",
    "numberOfItems": campaigns.length,
    "itemListElement": sorted.map((c, i) => ({
      "@type": "ListItem", "position": i + 1, "name": c.title, "url": BASE + campaignUrl(c)
    }))
  }]);
  return head({
    path: "/retail/",
    title: "小売店キャンペーン・セール情報｜全" + campaigns.length + "件 ─ KIDULTIA",
    description: "アニメイト、キデイランド、サンリオショップ、ポケモンセンターなど小売店のキャンペーン・フェア・セール・特設コーナー・購入特典の情報を、小売店の公式発表で確認して掲載。全" + campaigns.length + "件。",
    jsonld: [ld]
  }) + header() + `
<main>
${crumbs(crumbsArr)}
${pageHeadH1("RETAIL CAMPAIGNS", "小売店キャンペーン ─ お店のフェアも、見逃さない。")}
<p class="page-lead">メーカーの新商品情報だけでは、お買い物は完成しません。各小売店の公式発表で確認したキャンペーン・フェア・セール・特設コーナー展開・購入特典（ノベルティ）を集めました（掲載${campaigns.length}件／${retailers.length}店）。内容は変更される場合があるため、お出かけ前に公式発表もあわせてご確認ください。</p>
<div class="wrap">
<section class="blk" style="padding-top:30px">
<div class="grid retail-grid">${sorted.map(campaignCard).join("")}</div>
<div class="rate-box" style="margin-top:34px">
<div class="rate-head"><span class="rate-title">編集部評価について</span></div>
<p class="rate-reason">各キャンペーンの「編集部評価」は、KIDULTIA編集部が小売店の公式発表の内容をもとに付けています。見るポイントは、キャンペーンの内容に合わせて最大3つまで：コーナーや対象商品の充実度、限定品・特典の魅力、お得度（割引率・条件）、期間の余裕、対象店舗の広さなど。読者投票ではありません。公式情報だけでは判断できない項目は「―」とし、根拠のない評価は付けていません。</p>
</div>
<p class="page-lead" style="margin-top:22px">掲載店舗：${retailers.map(esc).join(" ／ ")}</p>
</section>
</div>
</main>
` + footer();
}

/* ---------- 一覧・カレンダー・メーカー ---------- */
function goodsIndexPage() {
  const sorted = products.slice().sort((x, y) => (y.date || "") < (x.date || "") ? -1 : 1);
  const crumbsArr = [{ name: "トップ", path: "/" }, { name: "商品一覧", path: "/goods/" }];
  const ld = graph([WEBSITE_LD, crumbLd(crumbsArr), {
    "@type": "ItemList", "name": "KIDULTIA 商品データベース（実在商品" + products.length + "件・メーカー" + site.makers.length + "社）",
    "numberOfItems": products.length,
    "itemListElement": products.map((p, i) => ({
      "@type": "ListItem", "position": i + 1, "name": p.name, "url": BASE + productUrl(p)
    }))
  }]);
  return head({
    path: "/goods/",
    title: "商品一覧・データベース｜実在商品" + products.length + "件・メーカー" + site.makers.length + "社 ─ KIDULTIA",
    description: "メーカー公式情報で確認した実在商品" + products.length + "件（メーカー" + site.makers.length + "社）のデータベース。発売日・税込価格・販売先・出典つき。キーワードで横断検索できます。",
    jsonld: [ld]
  }) + header() + `
<main>
${crumbs(crumbsArr)}
${pageHeadH1("GOODS DATABASE", "商品データベース ─ 実在商品" + products.length + "件・メーカー" + site.makers.length + "社")}
<p class="page-lead">全件、メーカー公式サイト・公式ショップ・公式プレスリリースで商品名・税込価格・発売日を確認済み（情報確認日：2026-11-26）。商品画像は、許諾済みの公式画像または公式発表で使用条件が明記された画像（クレジット表記つき）を掲載し、それ以外はタイポグラフィで仮表示しています。</p>
<div class="wrap">
<section class="blk" style="padding-top:30px">
<div class="search-panel">
<div class="search-row">
<input type="search" class="search-input" id="goodsFilter" placeholder="キーワードで絞り込む（商品名・メーカー・キャラクター）" aria-label="商品キーワード絞り込み" />
</div>
<p class="search-count"><span id="goodsCount">${products.length}件</span> ─ メーカー別：
${site.makers.map(m => `<a href="/maker/${m.slug}/" style="color:var(--pink-deep)">${esc(m.name)}</a>`).join(" ／ ")}</p>
</div>
<div id="variantBox" hidden style="margin-top:26px"></div>
<div class="grid" id="goodsGrid" style="margin-top:26px">${sorted.map(productCard).join("")}</div>
</section>
</div>
</main>
<script src="/assets/data.js"></script>
` + footer();
}

function newsIndexPage() {
  const sorted = articles.slice().sort((x, y) => y.published < x.published ? -1 : 1);
  const crumbsArr = [{ name: "トップ", path: "/" }, { name: "記事一覧", path: "/news/" }];
  const ld = graph([crumbLd(crumbsArr), {
    "@type": "ItemList", "name": "KIDULTIA 記事一覧",
    "numberOfItems": articles.length,
    "itemListElement": sorted.map((a, i) => ({
      "@type": "ListItem", "position": i + 1, "name": a.title, "url": BASE + articleUrl(a)
    }))
  }]);
  return head({
    path: "/news/",
    title: "記事一覧｜全" + articles.length + "本 ─ KIDULTIA",
    description: "KIDULTIAの記事一覧。大人のキャラクター雑貨の取り入れ方、お買い物カレンダーの使い方、メーカー別ガイド、推し色コーデ、ぬいぐるみとの暮らしなど。全" + articles.length + "本を掲載しています。",
    jsonld: [ld]
  }) + header() + `
<main>
${crumbs(crumbsArr)}
${pageHead("NEWS", "記事一覧 ─ 物欲警報、発令中。")}
<p class="page-lead">掲載中の記事はすべて、メーカー公式情報で確認した実在商品に基づく編集記事です。価格・発売日は各商品ページの公式情報と連動しています。</p>
<div class="wrap">
<section class="blk" style="padding-top:30px">
<div class="grid">${sorted.map(articleCard).join("")}</div>
</section>
</div>
</main>
` + footer();
}

function productMonths() {
  const set = {};
  products.forEach(p => { if (p.date) set[p.date.slice(0, 7)] = 1; });
  return Object.keys(set).sort();
}
/* ---------- カレンダー視覚修正（2026-12-17 藤井さん指摘「文字ばかり・見た瞬間に消す」） ----------
   ファーストビューは「中身そのもの」：開催中のカード（公式画像＋大きな日付＋残り日数バッジ）を
   最初の画面に出す。説明文は先に置かない。.ics・購読の案内は開催中の下へ1行＋折りたたみに縮める。
   大見出し（英語）はカレンダー専用ヘッダー cal-head で、PC幅・スマホ幅390pxの両方で
   切れずに収まる字サイズと字間にする。スタイルはこの2ページ専用に <style> で同梱し、
   全ページ共通の site.css バージョンには触らない（公開差分をカレンダーに閉じるため）。 */
const CAL_CSS = `
.page-head.cal-head{padding:24px 24px 20px;margin-bottom:14px}
.page-head.cal-head .en{font-size:clamp(24px,4.2vw,50px);letter-spacing:.03em;line-height:1.1;overflow-wrap:break-word}
.page-head.cal-head .jp{font-size:clamp(15px,1.8vw,21px)}
.page-head.cal-head .rule{margin-top:12px}
.cal-lead{margin:0 auto 10px;font-size:14px}
.cal-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(228px,1fr));gap:16px;padding-bottom:10px}
.cal-card{display:flex;flex-direction:column;min-width:0;background:var(--white);border:2px solid var(--ink);overflow:hidden;text-align:left}
.cal-card .p-thumb{position:relative;display:block;width:100%;aspect-ratio:4/3;overflow:hidden;background:var(--white);border-bottom:2px solid var(--ink)}
.cal-card .p-thumb img,.cal-card .p-thumb svg{width:100%;height:100%;object-fit:contain}
.cal-card-body{padding:12px 14px 14px;display:flex;flex-direction:column;gap:6px;flex:1}
.cal-card-date{font-size:25px;font-weight:var(--weight-heavy);line-height:1.15;color:var(--ink)}
.cal-remain{display:inline-block;align-self:flex-start;background:var(--red);color:var(--white);border:2px solid var(--ink);padding:3px 9px;font-size:13.5px;font-weight:var(--weight-heavy)}
.cal-remain.soft{background:var(--yellow);color:var(--ink)}
.cal-card h4{margin:2px 0 0;font-size:16px;font-weight:var(--weight-heavy);line-height:1.45}
.cal-card h4 a{color:inherit;text-decoration:none}
.cal-card .cal-meta{font-size:12.5px;color:var(--muted);line-height:1.55}
.cal-card .cal-note{font-size:12px;color:var(--pink-deep);margin:0}
.cal-card .prod-links{margin-top:auto;padding-top:6px}
.ics-guide.compact{padding:12px 16px;margin:20px auto}
.ics-guide.compact p{font-size:13.5px;line-height:1.65}
.ics-guide.compact details{margin-top:8px}
.ics-guide.compact summary{cursor:pointer;font-weight:var(--weight-heavy);font-size:13.5px}
.ics-guide.compact .ics-detail p{margin-top:8px;font-size:13px;line-height:1.7}
.cal-views{display:flex;gap:10px;flex-wrap:wrap;margin:0 auto 16px}
.cal-views a{display:inline-flex;align-items:center;min-height:52px;padding:10px 20px;border:2px solid var(--ink);background:var(--white);color:var(--ink);font-weight:var(--weight-heavy);font-size:16px;text-decoration:none}
.cal-views a.on{background:var(--ink);color:var(--white)}
.cal-views a .cnt{font-size:12px;font-weight:400;margin-left:8px;opacity:.75}
.cal-peak{border:2px solid var(--ink);background:var(--yellow,#FFCF00);padding:12px 14px 4px;margin-bottom:22px}
.cal-peak h3{font-size:21px;margin:0 0 4px}
.cal-peak .peak-sub{font-size:14px;font-weight:var(--weight-heavy);margin:12px 0 6px}
.cal-rail{display:flex;gap:12px;overflow-x:auto;padding-bottom:12px;scroll-snap-type:x mandatory}
.cal-rail .cal-card{flex:0 0 218px;scroll-snap-align:start}
.cal-linkcards{display:grid;grid-template-columns:repeat(auto-fill,minmax(228px,1fr));gap:14px;padding-bottom:10px}
.cal-linkcard{display:block;border:2px solid var(--ink);background:var(--white);padding:14px 16px;text-decoration:none;color:var(--ink)}
.cal-linkcard h4{margin:0 0 6px;font-size:18px;font-weight:var(--weight-heavy)}
.cal-linkcard p{margin:0;font-size:13px;color:var(--muted);line-height:1.6}
.cal-linkcard .go{color:var(--pink-deep);font-weight:var(--weight-heavy);font-size:13px}
@media (max-width:560px){
.page-head.cal-head{padding:20px 16px 16px}
.page-head.cal-head .en{font-size:clamp(21px,7vw,28px)}
.cal-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.cal-card-date{font-size:19px}
.cal-card h4{font-size:14px}
.cal-card-body{padding:10px}
.cal-card .btn{padding:6px 8px;font-size:12px}
}`;
/* 日付まで何日か（生成時点のJST日付との差。過去は負数） */
function calDaysBetween(today, d) {
  if (!d) return null;
  return Math.round((Date.parse(d) - Date.parse(today)) / 86400000);
}
function calRemainBadge(n, when) {
  if (n === null) return "";
  if (n < 0) return "";
  if (n === 0) return `<span class="cal-remain">本日${when}</span>`;
  return `<span class="cal-remain">あと${n}日${when}</span>`;
}
/* カレンダー専用カード：キャンペーン（画像＋大きな日付＋残り日数バッジ） */
function calCampCard(c, status, today) {
  const kind = campKind(c);
  let big = "開催中", badge = `<span class="cal-remain soft">開催中</span>`;
  if (status === "ongoing" && c.periodEnd) {
    big = dateShortJ(c.periodEnd) + "まで";
    badge = calRemainBadge(calDaysBetween(today, c.periodEnd), "で終了");
  } else if (status === "upcoming" && c.periodStart) {
    big = dateShortJ(c.periodStart) + "開始";
    badge = calRemainBadge(calDaysBetween(today, c.periodStart), "で開始");
  } else if (status === "past" && c.periodEnd) {
    big = dateShortJ(c.periodEnd) + "終了";
    badge = "";
  } else if (status === "ongoing" && c.periodStart) {
    big = dateShortJ(c.periodStart) + "〜開催中";
  }
  return `<article class="cal-card" data-kind="${kind}" data-ips="${ipOf(c).join(",")}">
<a class="p-thumb" href="${campaignUrl(c)}">${thumbRetail(c, true)}</a>
<div class="cal-card-body">
<div class="cal-card-date">${esc(big)}</div>
${badge}
<h4><a href="${campaignUrl(c)}">${esc(c.title)}</a></h4>
<p class="cal-meta">${esc(c.retailer)}／${esc(c.type)}<br />${esc(periodLabel(c))}</p>
${!c.periodEnd && status === "ongoing" ? `<p class="cal-note">※終了日は公式未公表です。期間は公式表記で確認してください。</p>` : ""}
<div class="prod-links">
<a class="btn ghost sm" href="${campaignUrl(c)}">詳細を見る</a>
<a class="btn pink sm" href="${esc(c.sourceUrl)}" target="_blank" rel="noopener" data-official-link="retail">公式発表</a>
</div>
</div></article>`;
}
/* カレンダー専用カード：商品（画像＋大きな日付＋残り日数バッジ） */
function calProdCard(p, status, today) {
  let big, badge;
  if (status === "upcoming") {
    big = p.dateText ? p.dateText + "発売" : p.date ? dateShortJ(p.date) + "発売" : "発売予定";
    badge = p.date && !p.dateText ? calRemainBadge(calDaysBetween(today, p.date), "") : "";
  } else {
    big = p.date ? dateShortJ(p.date) + "発売" : "発売中";
    badge = `<span class="cal-remain soft">発売中</span>`;
  }
  return `<article class="cal-card" data-kind="release" data-ips="${ipOf(p).join(",")}">
<a class="p-thumb" href="${productUrl(p)}">${productVisual(p)}</a>
<div class="cal-card-body">
<div class="cal-card-date">${esc(big)}</div>
${badge}
<h4><a href="${productUrl(p)}">${esc(p.name)}</a></h4>
<p class="cal-meta">${esc(p.maker)}／${priceLabel(p)}（税込）<br />${esc(p.store)}</p>
<div class="prod-links">
<a class="btn ghost sm" href="${esc(p.sourceUrl)}" target="_blank" rel="noopener" data-official-link="info">公式情報</a>
${shopName(p) ? `<a class="btn pink sm" href="${esc(shopUrl(p))}" target="_blank" rel="noopener" data-official-link="shop">公式ショップ</a>` : ""}
</div>
<button type="button" class="fav-btn" data-fav="${p.id}" aria-pressed="false"><span class="heart">♡</span> お気に入りに追加</button>
${icsButton(p, true)}
</div></article>`;
}
/* カレンダー専用ヘッダー：英語タイトルが両幅で切れない cal-head 版 */
function pageHeadCal(en, jp) {
  return `<div class="page-head cal-head"><div class="en latin">${esc(en)}</div><h1 class="jp" style="margin:8px 0 0">${esc(jp)}</h1><div class="rule"></div></div>`;
}
/* .ics・購読の案内（圧縮版）：1行の案内＋リンクだけを出し、長文の手順は折りたたみの中へ */
function icsGuideCompact() {
  return `<div class="ics-guide compact">
<p>発売日は自分のカレンダーへ ─ 商品カードの「発売日をカレンダーに追加」ボタンで登録できます。推しIPの予定の自動更新（購読）は<a href="/ip/">推しIPハブ</a>から。</p>
<details><summary>推しIPの購読用URLと登録手順を見る</summary>
<div class="ics-detail">
${ips.map(ip => `<p>${esc(ip.name)}：<a href="webcal://kidultia.com/ip/${ip.slug}.ics">webcal://kidultia.com/ip/${ip.slug}.ics</a>（通常URL：https://kidultia.com/ip/${ip.slug}.ics）</p>`).join("")}
<p>iPhone：「設定」→「カレンダー」→「アカウント」→「アカウントを追加」→「その他」→「照会するカレンダーを追加」でURLを貼り付け。Googleカレンダー：左側の「他のカレンダー」横の「＋」→「URLで追加」でURLを貼り付け。</p>
</div>
</details>
</div>`;
}
/* 3区分の1ブロック。main=true の「開催中」はページの主役として大きく出す。
   中身はカード形式（画像＋大きな日付＋残り日数バッジ）で、区分の先頭に文字の塊を置かない */
function calSectionBlock(status, titleJp, titleEn, campList, prodList, opts) {
  opts = opts || {};
  if (!campList.length && !prodList.length) return "";
  const today = jstToday();
  const headStyle = opts.main
    ? ' style="font-size:26px;border-bottom:3px solid var(--pink-deep);padding-bottom:8px"'
    : "";
  const campCards = campList.map(c => calCampCard(c, status, today)).join("");
  const prodCards = prodList.map(p => calProdCard(p, status, today)).join("");
  return `<div class="cal-month-block cal-sec-${status}"${opts.main ? ' style="background:var(--pink-soft, #fdf3f5);border:1px solid var(--pink-deep);padding:14px 14px 4px;margin-bottom:26px"' : ""}><h3 class="cal-group"${headStyle}>${titleJp} <span class="en latin">${titleEn}</span> <span style="font-size:13px;color:var(--muted)">${campList.length + prodList.length}件</span></h3>
<div class="cal-grid">${campCards}${prodCards}</div></div>`;
}

/* ---------- カレンダー表示切り替え（世界最高の構造の取り込み・2026-12-17） ----------
   調査：~/workspace/amove-media/kidultia_calendar_world_best_research_2026-12-17.md
   ・SNKRS型：カードは画像＋大きな日付＋残り日数だけ。近い順。
   ・Ticketmaster型：「時間の近さ」を発見の第一軸にし、同じ発見モジュールを
     通常／推し別／メーカー別／月別の全ての面で使い回す。
   ・とく7型：推し単位のカレンダーを横に並べ相互リンク。急ぐものを先に置く。
   ・一番くじ型：見出しに件数。公式表記はそのまま、日付は創作しない。 */
function calViewNav(active) {
  const mk = (key, href, label, cnt) => `<a href="${href}"${active === key ? ' class="on" aria-current="page"' : ""}>${label}${cnt ? `<span class="cnt">${cnt}</span>` : ""}</a>`;
  return `<nav class="cal-views" aria-label="カレンダーの見方を切り替える">${mk("all", "/calendar/", "すべて")}${mk("ip", "/calendar/ip/", "推し別", ips.length + "IP")}${mk("maker", "/calendar/maker/", "メーカー別", site.makers.length + "社")}</nav>`;
}
/* 3区分の並び（開催中は終了が近い順／開催予定は開始・発売が近い順／開催実績は終了が新しい順） */
function calSplit(campList, prodList, today) {
  const by = (list, s) => list.filter(x => (x.periodEnd !== undefined || x.periodStart !== undefined ? campStatus(x, today) : prodStatus(x, today)) === s);
  const camps = s => campList.filter(c => campStatus(c, today) === s);
  const prods = s => prodList.filter(p => prodStatus(p, today) === s);
  return {
    ongoingCamps: camps("ongoing").sort((x, y) => (x.periodEnd || "9999-99-99") < (y.periodEnd || "9999-99-99") ? -1 : 1),
    upcomingCamps: camps("upcoming").sort((x, y) => x.periodStart < y.periodStart ? -1 : 1),
    pastCamps: camps("past").sort((x, y) => x.periodEnd > y.periodEnd ? -1 : 1),
    onSaleProds: prods("ongoing").sort((x, y) => (y.date || "") < (x.date || "") ? -1 : 1),
    upcomingProds: prods("upcoming").sort((x, y) => (x.date || "9999") < (y.date || "9999") ? -1 : 1)
  };
}
function calThreeSections(sp, opts) {
  opts = opts || {};
  return calSectionBlock("ongoing", "開催中", "NOW ─ いま行ける・買える", sp.ongoingCamps, sp.onSaleProds, { main: true })
    + calSectionBlock("upcoming", "開催予定", "UPCOMING ─ これから始まる", sp.upcomingCamps, sp.upcomingProds)
    + calSectionBlock("past", "開催実績", "PAST ─ 終わった記録", sp.pastCamps, []);
}
/* 「今週の山場」レーン：終わりが近い順と、始まる・発売が近い順を横スクロールの大きなカードで */
function calPeakRail(today) {
  const endSoon = allCalendarCampaigns()
    .filter(c => c.periodEnd && calDaysBetween(today, c.periodEnd) >= 0 && calDaysBetween(today, c.periodEnd) <= 7)
    .sort((x, y) => x.periodEnd < y.periodEnd ? -1 : 1).slice(0, 10);
  const startSoonC = allCalendarCampaigns()
    .filter(c => campStatus(c, today) === "upcoming" && calDaysBetween(today, c.periodStart) <= 14)
    .sort((x, y) => x.periodStart < y.periodStart ? -1 : 1);
  const startSoonP = products
    .filter(p => prodStatus(p, today) === "upcoming" && p.date && calDaysBetween(today, p.date) >= 0 && calDaysBetween(today, p.date) <= 14)
    .sort((x, y) => x.date < y.date ? -1 : 1);
  const startSoon = startSoonC.map(c => ({ d: c.periodStart, h: calCampCard(c, "upcoming", today) }))
    .concat(startSoonP.map(p => ({ d: p.date, h: calProdCard(p, "upcoming", today) })))
    .sort((x, y) => x.d < y.d ? -1 : 1).slice(0, 10);
  if (!endSoon.length && !startSoon.length) return "";
  return `<div class="cal-peak"><h3>今週の山場 <span class="en latin">THIS WEEK</span></h3>`
    + (endSoon.length ? `<p class="peak-sub">終わりが近い順 ─ あと7日以内に終わるフェア ${endSoon.length}件</p><div class="cal-rail">${endSoon.map(c => calCampCard(c, "ongoing", today)).join("")}</div>` : "")
    + (startSoon.length ? `<p class="peak-sub">始まる・発売が近い順 ─ 14日以内 ${startSoon.length}件</p><div class="cal-rail">${startSoon.map(x => x.h).join("")}</div>` : "")
    + `</div>`;
}
/* 推し別カレンダーの入口（一覧） */
function calendarIpIndexPage() {
  const today = jstToday();
  const crumbsArr = [{ name: "トップ", path: "/" }, { name: "お買い物カレンダー", path: "/calendar/" }, { name: "推し別カレンダー", path: "/calendar/ip/" }];
  const cards = ips.map(ip => {
    const sp = calSplit(allCalendarCampaigns().filter(c => ipOf(c).includes(ip.slug)), ipProducts(ip), today);
    const n = sp.ongoingCamps.length + sp.onSaleProds.length + sp.upcomingCamps.length + sp.upcomingProds.length + sp.pastCamps.length;
    return `<a class="cal-linkcard" href="/calendar/ip/${ip.slug}/"><h4>${esc(ip.name)}</h4><p>開催中 ${sp.ongoingCamps.length + sp.onSaleProds.length}件／開催予定 ${sp.upcomingCamps.length + sp.upcomingProds.length}件／開催実績 ${sp.pastCamps.length}件（全${n}件）<br />${esc(ip.tagline)}</p><p class="go">推しのカレンダーを見る →</p></a>`;
  }).join("");
  return head({
    path: "/calendar/ip/",
    title: "推し別お買い物カレンダー｜IPごとに開催中・開催予定・開催実績 ─ KIDULTIA",
    description: "推しIP（ちいかわ・サンリオ・リカちゃん・クレヨンしんちゃん・すみっコぐらし）ごとに、開催中のフェアと発売中・発売予定の商品、終わった開催実績を分けたお買い物カレンダー。",
    jsonld: [graph([crumbLd(crumbsArr)])]
  }) + header() + `
<main>
${crumbs(crumbsArr)}
${pageHeadCal("BY YOUR FAVE", "推し別カレンダー ─ 推しの予定だけを、追う。")}
<style>${CAL_CSS}</style>
<div class="wrap">
${calViewNav("ip")}
<section class="blk" style="padding-top:6px">
<div class="cal-linkcards">${cards}</div>
</section>
</div>
</main>
` + footer();
}
/* 推し別カレンダー（IPごと） */
function calendarIpPage(ip) {
  const today = jstToday();
  const camps = allCalendarCampaigns().filter(c => ipOf(c).includes(ip.slug));
  const prods = ipProducts(ip);
  const sp = calSplit(camps, prods, today);
  const crumbsArr = [{ name: "トップ", path: "/" }, { name: "お買い物カレンダー", path: "/calendar/" }, { name: "推し別", path: "/calendar/ip/" }, { name: ip.name, path: "/calendar/ip/" + ip.slug + "/" }];
  return head({
    path: "/calendar/ip/" + ip.slug + "/",
    title: `${ip.name}のお買い物カレンダー｜開催中・開催予定・開催実績 ─ KIDULTIA`,
    description: `${ip.name}の開催中フェア・発売中商品${sp.ongoingCamps.length + sp.onSaleProds.length}件、開催予定${sp.upcomingCamps.length + sp.upcomingProds.length}件、開催実績${sp.pastCamps.length}件を、公式情報で確認した日付で一覧。`,
    jsonld: [graph([crumbLd(crumbsArr)])]
  }) + header() + `
<main>
${crumbs(crumbsArr)}
${pageHeadCal(esc(ip.en), ip.name + "のお買い物カレンダー")}
<style>${CAL_CSS}</style>
<div class="wrap">
${calViewNav("ip")}
${aiNotifyBlock(ip.name, "calendar_ip")}
<div class="month-nav">${ips.map(x => `<a href="/calendar/ip/${x.slug}/"${x.slug === ip.slug ? ' style="border-color:var(--pink-deep);color:var(--pink-deep);font-weight:700"' : ""}>${esc(x.name)}</a>`).join("")}<a href="${ipUrl(ip)}">推しIPハブへ</a></div>
${calFilterUI()}
<section class="blk" style="padding-top:6px">
${calPeakRailFor(camps, prods, today)}
${calThreeSections(sp)}
${icsGuideCompact()}
</section>
</div>
${calFilterScript()}
</main>
` + footer();
}
/* 山場レーン（対象を絞った版：IP／メーカー別ページ用） */
function calPeakRailFor(campList, prodList, today) {
  const endSoon = campList
    .filter(c => c.periodEnd && calDaysBetween(today, c.periodEnd) >= 0 && calDaysBetween(today, c.periodEnd) <= 7)
    .sort((x, y) => x.periodEnd < y.periodEnd ? -1 : 1).slice(0, 10);
  const startSoon = campList.filter(c => campStatus(c, today) === "upcoming" && calDaysBetween(today, c.periodStart) <= 14)
    .map(c => ({ d: c.periodStart, h: calCampCard(c, "upcoming", today) }))
    .concat(prodList.filter(p => prodStatus(p, today) === "upcoming" && p.date && calDaysBetween(today, p.date) >= 0 && calDaysBetween(today, p.date) <= 14)
      .map(p => ({ d: p.date, h: calProdCard(p, "upcoming", today) })))
    .sort((x, y) => x.d < y.d ? -1 : 1).slice(0, 10);
  if (!endSoon.length && !startSoon.length) return "";
  return `<div class="cal-peak"><h3>この推し・メーカーの山場 <span class="en latin">COMING UP</span></h3>`
    + (endSoon.length ? `<p class="peak-sub">終わりが近い順 ─ あと7日以内 ${endSoon.length}件</p><div class="cal-rail">${endSoon.map(c => calCampCard(c, "ongoing", today)).join("")}</div>` : "")
    + (startSoon.length ? `<p class="peak-sub">始まる・発売が近い順 ─ 14日以内 ${startSoon.length}件</p><div class="cal-rail">${startSoon.map(x => x.h).join("")}</div>` : "")
    + `</div>`;
}
/* メーカー別カレンダーの入口（一覧）。メーカーは商品の maker から機械的に振り分ける
   （フェア・キャンペーンは小売店単位の情報のため、メーカー別は商品で構成する） */
function calendarMakerIndexPage() {
  const today = jstToday();
  const crumbsArr = [{ name: "トップ", path: "/" }, { name: "お買い物カレンダー", path: "/calendar/" }, { name: "メーカー別カレンダー", path: "/calendar/maker/" }];
  const rows = site.makers.map(m => {
    const list = products.filter(p => p.maker === m.name);
    const sp = calSplit([], list, today);
    return { m: m, n: list.length, on: sp.onSaleProds.length, up: sp.upcomingProds.length };
  }).filter(r => r.n > 0).sort((a, b) => b.n - a.n);
  const cards = rows.map(r => `<a class="cal-linkcard" href="/calendar/maker/${r.m.slug}/"><h4>${esc(r.m.name)}</h4><p>発売中 ${r.on}件／発売予定 ${r.up}件（掲載商品 全${r.n}件）</p><p class="go">メーカーのカレンダーを見る →</p></a>`).join("");
  return head({
    path: "/calendar/maker/",
    title: "メーカー別お買い物カレンダー｜全" + rows.length + "社の発売中・発売予定 ─ KIDULTIA",
    description: "メーカー" + rows.length + "社ごとに、発売中の商品と発売予定の商品を日付で分けたお買い物カレンダー。日付はメーカー公式情報で確認したものだけ。",
    jsonld: [graph([crumbLd(crumbsArr)])]
  }) + header() + `
<main>
${crumbs(crumbsArr)}
${pageHeadCal("BY MAKER", "メーカー別カレンダー ─ 好きなメーカーの発売だけを、追う。")}
<style>${CAL_CSS}</style>
<div class="wrap">
${calViewNav("maker")}
<section class="blk" style="padding-top:6px">
<div class="cal-linkcards">${cards}</div>
<p style="margin-top:18px;font-size:13px;color:var(--muted)">フェア・セールは小売店単位の開催のため、メーカー別は商品（発売日）で構成しています。フェアは<a href="/calendar/" style="color:var(--pink-deep)">カレンダートップ</a>と<a href="/calendar/ip/" style="color:var(--pink-deep)">推し別</a>で見られます。</p>
</section>
</div>
</main>
` + footer();
}
/* メーカー別カレンダー（メーカーごと） */
function calendarMakerPage(m) {
  const today = jstToday();
  const list = products.filter(p => p.maker === m.name);
  const sp = calSplit([], list, today);
  const crumbsArr = [{ name: "トップ", path: "/" }, { name: "お買い物カレンダー", path: "/calendar/" }, { name: "メーカー別", path: "/calendar/maker/" }, { name: m.name, path: "/calendar/maker/" + m.slug + "/" }];
  return head({
    path: "/calendar/maker/" + m.slug + "/",
    title: `${m.name}のお買い物カレンダー｜発売中・発売予定 ─ KIDULTIA`,
    description: `${m.name}の発売中商品${sp.onSaleProds.length}件と発売予定商品${sp.upcomingProds.length}件を、メーカー公式情報で確認した発売日で一覧。`,
    jsonld: [graph([crumbLd(crumbsArr)])]
  }) + header() + `
<main>
${crumbs(crumbsArr)}
${pageHeadCal("MAKER CALENDAR", m.name + "のお買い物カレンダー")}
<style>${CAL_CSS}</style>
<div class="wrap">
${calViewNav("maker")}
${aiNotifyBlock(m.name, "calendar_maker")}
<div class="month-nav">${site.makers.map(x => `<a href="/calendar/maker/${x.slug}/"${x.slug === m.slug ? ' style="border-color:var(--pink-deep);color:var(--pink-deep);font-weight:700"' : ""}>${esc(x.name)}</a>`).join("")}</div>
${calFilterUI()}
<section class="blk" style="padding-top:6px">
${calPeakRailFor([], list, today)}
${calThreeSections(sp)}
<p style="margin-top:18px;font-size:13px;color:var(--muted)"><a href="/maker/${m.slug}/" style="color:var(--pink-deep)">${esc(m.name)}の商品一覧（メーカー台帳）へ</a>　フェア・セールは小売店単位のため、この表示は商品の発売日で構成しています。</p>
</section>
</div>
${calFilterScript()}
</main>
` + footer();
}
function calendarIndexPage() {
  const months = calendarMonths();
  const today = jstToday();
  const crumbsArr = [{ name: "トップ", path: "/" }, { name: "お買い物カレンダー", path: "/calendar/" }];
  const allCamps = allCalendarCampaigns();
  const campsBy = s => allCamps.filter(c => campStatus(c, today) === s);
  const ongoingCamps = campsBy("ongoing").sort((x, y) => {
    const kx = x.periodEnd || "9999-99-99", ky = y.periodEnd || "9999-99-99";
    return kx < ky ? -1 : kx > ky ? 1 : 0;
  });
  const upcomingCamps = campsBy("upcoming")
    .sort((x, y) => x.periodStart < y.periodStart ? -1 : 1);
  const pastCamps = campsBy("past")
    .sort((x, y) => x.periodEnd > y.periodEnd ? -1 : 1);
  const upcomingProds = products.filter(p => prodStatus(p, today) === "upcoming")
    .sort((x, y) => (x.date || "9999") < (y.date || "9999") ? -1 : 1);
  const onSaleProds = products.filter(p => prodStatus(p, today) === "ongoing")
    .sort((x, y) => (y.date || "") < (x.date || "") ? -1 : 1);
  return head({
    path: "/calendar/",
    title: "お買い物カレンダー｜開催中・開催予定・開催実績で見る発売日・フェア・セール一覧 ─ KIDULTIA",
    description: "大人向けキャラクター雑貨のお買い物カレンダー。いま開催中のフェア・セール・特典を最初に大きく載せ、開催予定と開催実績まで、公式情報で確認した日付だけで一覧できます。推し別・メーカー別への切り替えも1タップ。",
    jsonld: [graph([crumbLd(crumbsArr)])]
  }) + header() + `
<main>
${crumbs(crumbsArr)}
${pageHeadCal("SHOPPING CALENDAR", "今月の散財予定表。─ お買い物カレンダー")}
<style>${CAL_CSS}</style>
<p class="page-lead cal-lead">いま開催中を、最初に大きく。（${fmtDateJ(today)}時点・日付は公式情報で確認したものだけ）</p>
<div class="wrap">
${calViewNav("all")}
${aiNotifyBlock("", "calendar_top")}
${calPeakRail(today)}
${calFilterUI()}
<section class="blk" style="padding-top:6px">
${calSectionBlock("ongoing", "開催中", "NOW ─ いま行ける・買える", ongoingCamps, onSaleProds, { main: true })}
${icsGuideCompact()}
<p style="margin:20px 0 0"><a class="btn pink" href="/deadline/">締切の近い順に見る ─ 締切一覧</a></p>
<div class="month-nav">${months.map(ym => `<a href="/calendar/${ym}/">${monthLabel(ym)}</a>`).join("")}</div>
${calSectionBlock("upcoming", "開催予定", "UPCOMING ─ これから始まる", upcomingCamps, upcomingProds)}
${calSectionBlock("past", "開催実績", "PAST ─ 終わった記録", pastCamps, [])}
</section>
</div>
${calFilterScript()}
</main>
` + footer();
}
function calendarMonthPage(ym) {
  const today = jstToday();
  const items = products.filter(p => p.date && p.date.slice(0, 7) === ym)
    .sort((x, y) => x.date < y.date ? -1 : 1);
  /* この月に重なるキャンペーン（開始〜終了の期間が月に触れるもの）を3区分へ */
  const ymStart = ym + "-01", ymEnd = ym + "-31";
  const monthCamps = allCalendarCampaigns().filter(c =>
    (c.periodStart || c.periodEnd) &&
    (!c.periodStart || c.periodStart <= ymEnd) &&
    (!c.periodEnd || c.periodEnd >= ymStart));
  const mcBy = s => monthCamps.filter(c => campStatus(c, today) === s);
  const campCount = monthCamps.length;
  const months = calendarMonths();
  const crumbsArr = [
    { name: "トップ", path: "/" },
    { name: "お買い物カレンダー", path: "/calendar/" },
    { name: monthLabel(ym), path: "/calendar/" + ym + "/" }
  ];
  return head({
    path: "/calendar/" + ym + "/",
    title: `${monthLabel(ym)}のお買い物カレンダー｜発売日・フェア・セール一覧 ─ KIDULTIA`,
    description: `${monthLabel(ym)}の大人向けキャラクター雑貨の発売予定${items.length}件と、この月に重なる小売店キャンペーン${campCount}件を、開催中・開催予定・開催実績の区分で、公式情報で確認した日付・価格・販売先つきで一覧。`,
    jsonld: [graph([crumbLd(crumbsArr), {
      "@type": "ItemList", "name": monthLabel(ym) + "の発売商品",
      "numberOfItems": items.length,
      "itemListElement": items.map((p, i) => ({
        "@type": "ListItem", "position": i + 1, "name": p.name, "url": BASE + productUrl(p)
      }))
    }])]
  }) + header() + `
<main>
${crumbs(crumbsArr)}
${pageHeadCal("CALENDAR " + ym.replace("-", "."), monthLabel(ym) + "のお買い物カレンダー")}
<style>${CAL_CSS}</style>
<div class="wrap">
${calViewNav("all")}
${calFilterUI()}
<section class="blk" style="padding-top:6px">
${calSectionBlock("ongoing", "開催中", "NOW", mcBy("ongoing").sort((x, y) => (x.periodEnd || "9999-99-99") < (y.periodEnd || "9999-99-99") ? -1 : 1), items.filter(p => prodStatus(p, today) === "ongoing"), { main: true })}
${icsGuideCompact()}
<div class="month-nav">${months.map(m => `<a href="/calendar/${m}/"${m === ym ? ' style="border-color:var(--pink-deep);color:var(--pink-deep);font-weight:700"' : ""}>${monthLabel(m)}</a>`).join("")}<a href="/calendar/">カレンダートップ</a></div>
${calSectionBlock("upcoming", "開催予定", "UPCOMING", mcBy("upcoming").sort((x, y) => x.periodStart < y.periodStart ? -1 : 1), items.filter(p => prodStatus(p, today) === "upcoming"))}
${calSectionBlock("past", "開催実績", "PAST", mcBy("past").sort((x, y) => x.periodEnd > y.periodEnd ? -1 : 1), [])}
${(!monthCamps.length && !items.length) ? '<p class="cal-empty">この月の予定はまだ登録されていません。</p>' : ""}
</section>
</div>
${calFilterScript()}
</main>
` + footer();
}

/* ---------- 締切一覧（2026-12-12 新設・AIO診断 #9） ----------
   既存データ（キャンペーンの periodEnd、商品の発売日）の再表示。
   締切の近い順に、生成基準日から60日先までを並べる。新規データは持たない。
   日付は公式発表で確定できたものだけ（periodText のみのものは日付化しない）。 */
function deadlinePage() {
  const crumbsArr = [{ name: "トップ", path: "/" }, { name: "締切一覧", path: "/deadline/" }];
  const today = GEN_DATE;
  const limit = shiftDate(today, 60);
  const evs = [];
  campaigns.forEach(c => {
    if (c.periodEnd && c.periodEnd >= today && c.periodEnd <= limit && c.periodEnd !== c.periodStart)
      evs.push({ date: c.periodEnd, html: calCampRow(c, { c: c, date: c.periodEnd, phase: "end" }) });
    /* 応募締切・当選後手続の締切は、フェア終了日とは別項目として並べる（2026-12-27追加） */
    if (c.applicationDeadline && c.applicationDeadline >= today && c.applicationDeadline <= limit)
      evs.push({ date: c.applicationDeadline, html: calCampRow(c, { c: c, date: c.applicationDeadline, phase: "end", label: "応募締切" + (c.applicationTime ? " " + c.applicationTime : "") }) });
    const w = c.winnerInfoDeadline, f = c.photoFrameDeadline;
    if (w && f && w === f) {
      if (w >= today && w <= limit)
        evs.push({ date: w, html: calCampRow(c, { c: c, date: w, phase: "end", label: "当選者情報入力・フォトフレーム撮影 締切" + (c.winnerInfoTime ? " " + c.winnerInfoTime : "") }) });
    } else {
      if (w && w >= today && w <= limit)
        evs.push({ date: w, html: calCampRow(c, { c: c, date: w, phase: "end", label: "当選者情報入力 締切" + (c.winnerInfoTime ? " " + c.winnerInfoTime : "") }) });
      if (f && f >= today && f <= limit)
        evs.push({ date: f, html: calCampRow(c, { c: c, date: f, phase: "end", label: "フォトフレーム撮影 締切" + (c.photoFrameTime ? " " + c.photoFrameTime : "") }) });
    }
  });
  products.forEach(p => {
    if (p.date && !p.dateText && !p.released && p.date >= today && p.date <= limit)
      evs.push({ date: p.date, html: calProdRow(p) });
  });
  evs.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
  const daysLeft = d => Math.round((Date.parse(d) - Date.parse(today)) / 86400000);
  const dates = [...new Set(evs.map(e => e.date))];
  const groups = dates.map(d => {
    const left = daysLeft(d);
    const label = left === 0 ? "本日" : `あと${left}日`;
    return `<div class="cal-month-block"><h3 class="cal-group">${fmtDateJ(d)} <span class="en latin">${label}</span></h3>${evs.filter(e => e.date === d).map(e => e.html).join("")}</div>`;
  }).join("");
  const ld = graph([crumbLd(crumbsArr), {
    "@type": "ItemList", "name": "KIDULTIA 締切一覧（近い順）",
    "numberOfItems": evs.length,
    "itemListElement": evs.slice(0, 30).map((e, i) => ({ "@type": "ListItem", "position": i + 1, "name": e.date }))
  }]);
  return head({
    path: "/deadline/",
    title: "締切一覧｜フェアの最終日と発売日を、近い順に ─ KIDULTIA",
    description: "買い逃しは、締切を知らないことから起きます。小売店キャンペーンの最終日と商品の発売日を、締切の近い順に一覧化。日付は公式情報で確認したものだけを載せています。",
    ogType: "article",
    jsonld: [ld]
  }) + header() + `
<main>
${crumbs(crumbsArr)}
${pageHeadH1("DEADLINES", "締切一覧 ─ 近い順に、並べました。")}
<p class="page-lead">買い逃しの多くは、締切を知らないことから起きます。フェア・キャンペーンの「最終日」と、商品の「発売日」を、締切の近い順に並べました（${fmtDateJ(today)}から60日先まで・全${evs.length}件）。日付は公式情報で確認したものだけです。期間が公式表記のみで日付が確定していないものは、ここには載せず<a href="/calendar/" style="color:var(--pink-deep)">お買い物カレンダー</a>に公式表記のまま載せています。</p>
<div class="wrap">
<section class="blk" style="padding-top:6px">
${groups || '<p class="cal-empty">60日先までの締切は登録されていません。</p>'}
</section>
<div class="prose">
<h2>締切を見たら、次にやること</h2>
<p>フェアの最終日は「特典がなくなり次第終了」と重なります。最終日まで残っているとは限らないため、狙いの特典がある場合は前倒しで動いてください。発売日は、予約・受注の締切が先に来る商品もあります。商品ページで販売形態を確認し、「いま買わなくても後で買えるか」は<a href="/kotoba/miokuri/" style="color:var(--pink-deep)">見送り判断のページ</a>で確かめられます。</p>
<p><a href="/calendar/" style="color:var(--pink-deep)">お買い物カレンダー（月別）を見る</a>　<a href="/goods/" style="color:var(--pink-deep)">商品一覧を見る</a></p>
</div>
<div style="max-width:680px;margin:0 auto;padding:0 20px">
${helpedCheck("guide", "deadline")}
</div>
</div>
</main>
` + footer();
}

function makerIndexPage() {
  const crumbsArr = [{ name: "トップ", path: "/" }, { name: "メーカー一覧", path: "/maker/" }];
  return head({
    path: "/maker/",
    title: "メーカー一覧｜掲載メーカー" + site.makers.length + "社 ─ KIDULTIA",
    description: "KIDULTIAに商品情報を掲載しているメーカー" + site.makers.length + "社の一覧。各メーカーの商品を発売日・税込価格つきで確認できます。",
    jsonld: [graph([crumbLd(crumbsArr)])]
  }) + header() + `
<main>
${crumbs(crumbsArr)}
${pageHead("MAKERS", "掲載メーカー ─ 全" + site.makers.length + "社")}
<div class="wrap">
<section class="blk" style="padding-top:30px">
<div class="maker-list">
${site.makers.map(m => {
    const list = products.filter(p => p.maker === m.name);
    const chars = [...new Set(list.map(p => p.character))].slice(0, 3).join("／");
    return `<a class="maker-card" href="/maker/${m.slug}/"><span><h3>${esc(m.name)}</h3><p>${esc(chars)}</p></span><span class="cnt">${list.length}件 →</span></a>`;
  }).join("")}
</div>
</section>
</div>
</main>
` + footer();
}
function makerPage(m) {
  const list = products.filter(p => p.maker === m.name)
    .sort((x, y) => (y.date || "") < (x.date || "") ? -1 : 1);
  const crumbsArr = [
    { name: "トップ", path: "/" },
    { name: "メーカー一覧", path: "/maker/" },
    { name: m.name, path: "/maker/" + m.slug + "/" }
  ];
  return head({
    path: "/maker/" + m.slug + "/",
    title: `${m.name}の商品一覧｜発売日・価格つき ─ KIDULTIA`,
    description: `${m.name}の大人向けキャラクター雑貨${list.length}件を、メーカー公式情報で確認した発売日・税込価格・販売先つきで掲載。`,
    jsonld: [graph([crumbLd(crumbsArr), {
      "@type": "ItemList", "name": m.name + "の商品一覧", "numberOfItems": list.length,
      "itemListElement": list.map((p, i) => ({
        "@type": "ListItem", "position": i + 1, "name": p.name, "url": BASE + productUrl(p)
      }))
    }])]
  }) + header() + `
<main>
${crumbs(crumbsArr)}
${pageHead(m.slug.replace(/-/g, " ").toUpperCase(), m.name)}
<p class="page-lead">掲載商品 ${list.length}件 ─ 全件メーカー公式情報で確認済み（情報確認日：2026-11-26）。</p>
<div class="wrap">
<section class="blk" style="padding-top:30px">
<div class="grid">${list.map(productCard).join("")}</div>
${(() => { const resList = list.filter(p => p.reservation); if (!resList.length) return ""; const checkedJ = fmtDateJ(resList[0].reservation.checked); return `<h2 class="rel-head">公式の予約ページ ─ ${checkedJ}確認</h2>
<p style="font-size:13.5px;color:var(--muted);max-width:760px">次の商品は、発売日と予約受付の表示を${checkedJ}にメーカー公式で再確認しました。各商品の「情報確認日」は、その商品の情報を公式で確認した日です。このページ冒頭の情報確認日はページ全体の確認日で、今回再確認した商品の日付は各商品ページに記載しています。</p>
<ul style="font-size:14px;line-height:2;max-width:760px">${resList.map(p => `<li><a href="${productUrl(p)}" style="color:var(--pink-deep)">${esc(p.name)}</a>（${fmtDateJ(p.date)}発売予定・税込${yen(p.price)}）─ <a href="${esc(p.sourceUrl)}" target="_blank" rel="noopener" style="color:var(--pink-deep)">公式の商品ページで最新の予約状況を確認</a></li>`).join("")}</ul>
`; })()}<h2 class="rel-head">他のメーカー</h2>
<div class="month-nav">${site.makers.filter(x => x.slug !== m.slug).map(x => `<a href="/maker/${x.slug}/">${esc(x.name)}</a>`).join("")}</div>
</section>
</div>
</main>
` + footer();
}

/* ---------- トップページ ---------- */
function installSection() {
  return `<section class="blk" id="install">
${secHead("KIDULTIAを、ホーム画面に。", "APP ─ ホーム画面に追加・プッシュ通知", null, "")}
<div class="quiz-banner" style="text-align:left">
<p style="max-width:640px;margin:0 auto 14px;text-align:center">KIDULTIAはアプリストア不要で、ブラウザからそのまま「アプリ」としてホーム画面に追加できます。お買い物カレンダーや新着記事へのアクセスが、アイコンひとつで開けるようになります。</p>
<div class="share-row">
<button class="btn pink" id="installBtn" type="button" style="display:none">ホーム画面に追加する</button>
<a class="btn ghost" href="#installSteps">追加の手順を見る</a>
</div>
<div id="installSteps" style="max-width:640px;margin:22px auto 0;text-align:left">
<h3 style="font-family:'Shippori Mincho B1',serif;font-size:16px;margin:0 0 8px">iPhone（Safari）の場合</h3>
<p style="font-size:13.5px;color:var(--muted);margin:0 0 14px">1. Safariで kidultia.com を開く<br />2. 画面下の「共有」ボタン（□に↑のマーク）をタップ<br />3. 「ホーム画面に追加」をタップ<br />4. 「追加」をタップすると、ホーム画面にKIDULTIAのアイコンが追加されます</p>
<h3 style="font-family:'Shippori Mincho B1',serif;font-size:16px;margin:0 0 8px">Android（Chrome）の場合</h3>
<p style="font-size:13.5px;color:var(--muted);margin:0">1. Chromeで kidultia.com を開く<br />2. 右上のメニュー（︙）から「ホーム画面に追加」または「アプリをインストール」をタップ<br />3. 確認画面で「インストール」をタップすると、アプリとして追加されます</p>
</div>
<div style="max-width:640px;margin:26px auto 0;text-align:center;border-top:1px dashed var(--line);padding-top:20px">
<h3 style="font-family:'Shippori Mincho B1',serif;font-size:16px;margin:0 0 8px">発売日リマインド通知</h3>
<p style="font-size:13.5px;color:var(--muted);margin:0 0 14px">お気に入り商品の発売日が近づいたら知らせるプッシュ通知を準備中です。</p>
<!-- PUSH-SERVICE-PLACEHOLDER: プッシュ通知サービス（OneSignal等）の初期化スニペットは <head> 内の PUSH-SERVICE-PLACEHOLDER 位置に差し込み、購読処理はこのボタン（#pushSubscribeBtn）に接続すること。実キーは親側で設定する。 -->
<button class="btn ghost" id="pushSubscribeBtn" type="button" disabled>通知を受け取る（準備中）</button>
<p class="ai-note" style="text-align:center">プッシュ通知は現在準備中です。提供開始後、このボタンから購読できるようになります。</p>
</div>
</div>
</section>`;
}


/* ===== 今日のカプセル（トップの目玉体験） =====
   データは products の実レコードから生成時に全件埋め込む。数字の創作なし。
   音は Web Audio API で合成（音声ファイルなし）、バイブは Vibration API（対応端末のみ）。 */
function capsuleSection() {
  const pool = products.filter(p => typeof p.price === "number" && p.price > 0).map(p => ({
    id: p.id, name: p.name, price: p.price, priceNote: p.priceNote || "",
    date: p.date || "", released: !!p.released,
    character: p.character || "", maker: p.maker || "", store: p.store || "",
    photo: p.photo ? "/" + p.photo : "", photoCredit: p.photoCredit || "",
    source: p.source || "", sourceUrl: p.sourceUrl || "", checked: p.checked || "",
    point: p.point || ""
  }));
  const dataJson = JSON.stringify(pool).replace(/</g, "\\u003c");
  return `
<section class="kcap">
<style>
.kcap{background:#FFFDF5;border-bottom:4px solid #111;padding:16px 16px 18px;text-align:center}
.kcap .kcap-catch{font-size:clamp(20px,5.4vw,30px);font-weight:900;line-height:1.3}
.kcap .kcap-sub{font-size:12px;color:#494949;margin-top:6px}
.kcap-moods{display:flex;gap:6px;justify-content:center;flex-wrap:wrap;margin:14px 0 4px}
.kcap-chip{border:3px solid #111;background:#fff;padding:6px 12px;font-size:12px;font-weight:800;cursor:pointer;border-radius:0}
.kcap-chip[aria-pressed="true"]{background:#111;color:#FFCF00}
.kcap-moodlab{font-size:11px;color:#494949}
.kcap-machine{position:relative;width:196px;margin:6px auto 0}
.kcap-dome{position:relative;height:92px;border:4px solid #111;border-radius:115px 115px 12px 12px;background:#fff;overflow:hidden}
.kcap-mini{position:absolute;width:34px;height:34px;border-radius:50%;border:3px solid #111}
.kcap-knobwrap{margin-top:6px;display:flex;align-items:center;justify-content:center;gap:10px}
.kcap-knob{width:52px;height:52px;border-radius:50%;border:4px solid #111;background:#E60012;position:relative;flex:none;cursor:pointer;animation:kcapPulse 1.8s ease-in-out infinite}
@keyframes kcapPulse{0%,100%{box-shadow:0 0 0 0 rgba(230,0,18,.45)}50%{box-shadow:0 0 0 12px rgba(230,0,18,0)}}
.kcap-knob:before{content:"";position:absolute;left:50%;top:6px;width:8px;height:24px;margin-left:-4px;background:#fff;border:3px solid #111;border-radius:4px}
.kcap-knoblb{font-size:12px;font-weight:800;color:#494949;text-align:left}
.kcap-tray{margin:8px auto 0;width:196px;min-height:44px;border:4px solid #111;background:#111;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:14px;padding:8px;gap:8px}
.kcap-dropcap{display:none;width:54px;height:54px;border-radius:50%;border:4px solid #111;position:relative;flex:none;background:#fff}
.kcap-dropcap .t{position:absolute;left:0;right:0;top:0;height:50%;background:var(--dc,#E60012);border-radius:27px 27px 0 0}
.kcap-dropcap .b{position:absolute;left:0;right:0;bottom:0;height:50%;background:#fff;border-radius:0 0 27px 27px}
.kcap-machine.kcap-spinning .kcap-knob{animation:kcapTurn .62s ease-in-out}
.kcap-machine.kcap-spinning .kcap-dome{animation:kcapShake .5s ease-in-out .05s}
.kcap-machine.kcap-dropped .kcap-dropcap{display:block;animation:kcapDrop .45s ease-out}
@keyframes kcapTurn{from{transform:rotate(0)}to{transform:rotate(360deg)}}
@keyframes kcapShake{0%,100%{transform:rotate(0)}25%{transform:rotate(-2.5deg)}75%{transform:rotate(2.5deg)}}
@keyframes kcapDrop{0%{transform:translateY(-26px);opacity:0}60%{transform:translateY(2px);opacity:1}100%{transform:translateY(0)}}
@keyframes kcapPop{from{transform:scale(.96);opacity:0}to{transform:scale(1);opacity:1}}
.kcap-spin{display:block;margin:10px auto 0;width:196px;height:48px;background:#FFCF00;border:4px solid #111;border-radius:0;box-shadow:5px 5px 0 #111;font-size:21px;font-weight:900;color:#111;cursor:pointer}
.kcap-spin:active{transform:translate(3px,3px);box-shadow:2px 2px 0 #111}
.kcap-spin:disabled{opacity:.55}
.kcap-note{font-size:11px;color:#494949;margin-top:10px}
.kcap-sound{margin-top:6px;background:#fff;border:2px solid #111;font-size:11px;font-weight:800;padding:4px 10px;cursor:pointer;border-radius:0}
.kcap-result{display:none;max-width:560px;margin:16px auto 0;text-align:left}
.kcap-result.kcap-show{display:block;animation:kcapPop .35s ease-out}
.kcap-rcard{border:4px solid #111;background:#fff;box-shadow:7px 7px 0 #111}
.kcap-rcard .kcap-photo{position:relative;border-bottom:4px solid #111;background:#f3efe4}
.kcap-rcard .kcap-plate{display:flex;align-items:center;justify-content:center;min-height:120px;text-align:center;font-weight:900;font-size:14px;padding:14px;color:#494949}
.kcap-rcard .kcap-photo img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block}
.kcap-rcard .kcap-badge{position:absolute;left:10px;bottom:10px;display:flex;border:3px solid #111;background:#fff;font-weight:900;font-size:12px;z-index:2}
.kcap-rcard .kcap-badge .h{background:#111;color:#FFCF00;padding:3px 8px}
.kcap-rcard .kcap-badge .r{padding:3px 8px}
.kcap-rcard .kcap-body{padding:12px 14px 14px}
.kcap-rcard .kcap-char{font-size:11px;color:#494949;font-weight:700}
.kcap-rcard h3{font-size:17px;font-weight:900;line-height:1.35;margin:3px 0 6px}
.kcap-rcard .kcap-point{font-size:12px;line-height:1.6;color:#333}
.kcap-rcard .kcap-pricerow{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;margin-top:8px}
.kcap-rcard .kcap-pricerow .v{font-size:24px;font-weight:900}
.kcap-rcard .kcap-pricerow .v small{font-size:12px}
.kcap-rcard .kcap-pricerow .d{font-size:13px;font-weight:800;background:#FFCF00;border:2px solid #111;padding:2px 8px}
.kcap-rcard .kcap-advice{margin-top:9px;font-size:12px;line-height:1.6;background:#FFF3B0;border:2px solid #111;padding:8px 10px}
.kcap-rcard .kcap-meta{margin-top:9px;font-size:11px;line-height:1.7;color:#494949}
.kcap-rcard .kcap-meta a{color:#0057A8}
.kcap-rcard .kcap-main{display:block;text-align:center;background:#111;color:#FFCF00;font-weight:900;font-size:14px;padding:11px;text-decoration:none;margin-top:11px}
.kcap-rcard .kcap-again{display:block;width:100%;margin-top:8px;background:#fff;border:3px solid #111;font-weight:900;font-size:13px;padding:9px;cursor:pointer;border-radius:0}
@media (max-width:640px){
.kcap{padding:12px 12px 14px}
.kcap .kcap-catch{font-size:20px}
.kcap .kcap-sub{font-size:11px;margin-top:4px}
.kcap-moods{margin:10px 0 2px}
.kcap-chip{padding:5px 8px;font-size:11px}
.kcap-moodlab{font-size:10px}
.kcap-machine{margin-top:8px}
.kcap-dome{height:84px}
.kcap-mini{width:26px;height:26px}
.kcap-knobwrap{margin-top:6px}
.kcap-knob{width:54px;height:54px}
.kcap-tray{min-height:48px;margin-top:8px;font-size:13px}
.kcap-spin{margin-top:10px;height:56px}
}
@media (prefers-reduced-motion: reduce){.kcap-knob{animation:none}.kcap-machine.kcap-spinning .kcap-knob,.kcap-machine.kcap-spinning .kcap-dome,.kcap-machine.kcap-dropped .kcap-dropcap,.kcap-result.kcap-show{animation:none}}
</style>
<div class="kcap-catch">今日のカプセル、1つ開けてみませんか。</div>
<p class="kcap-sub">中身は全部、実在の商品です。価格・発売日・出典つきで出てきます。これは発見です。</p>
<div class="kcap-moods">
<button class="kcap-chip" data-mood="all" aria-pressed="true">おまかせ</button>
<button class="kcap-chip" data-mood="nostalgia" aria-pressed="false">なつかしい</button>
<button class="kcap-chip" data-mood="thisweek" aria-pressed="false">今週の新作</button>
<button class="kcap-chip" data-mood="under1000" aria-pressed="false">1,000円以下</button>
</div>
<p class="kcap-moodlab">気分を選んでから「まわす」（選ばなくても回せます）</p>
<div class="kcap-machine" id="kcapMachine">
<div class="kcap-dome" id="kcapDome"></div>
<div class="kcap-knobwrap"><div class="kcap-knob" id="kcapKnob" role="button" tabindex="0" aria-label="まわす"></div><div class="kcap-knoblb">← つまみを押しても<br>回ります</div></div>
<div class="kcap-tray"><span id="kcapSlot">掲載中の${pool.length}件から、1つ出ます</span><span class="kcap-dropcap" id="kcapDropcap"><span class="t"></span><span class="b"></span></span></div>
</div>
<button class="kcap-spin" id="kcapSpinBtn">まわす</button>
<p class="kcap-note">買わなくていいときは、そう言います。</p>
<button class="kcap-sound" id="kcapSoundBtn">音：オン</button>
<div class="kcap-result" id="kcapResult" aria-live="polite"></div>
<script>
(function(){
var PRODUCTS = ${dataJson};
var $ = function(s){ return document.querySelector(s); };
var now = new Date();
var TODAY = now.getFullYear() + "-" + String(now.getMonth()+1).padStart(2,"0") + "-" + String(now.getDate()).padStart(2,"0");
function yen(n){ return n.toLocaleString("ja-JP") + "円"; }
function daysUntil(d){ if(!d) return null; return Math.round((new Date(d) - new Date(TODAY)) / 86400000); }
function fmtDate(d){ if(!d) return ""; var a=d.split("-"); return Number(a[1]) + "月" + Number(a[2]) + "日"; }
function statusOf(p){
  var du = daysUntil(p.date);
  if (p.released) return {label:"発売中"};
  if (du === 0) return {label:"本日発売"};
  if (du !== null && du > 0) return {label:"あと" + du + "日"};
  if (du !== null && du < 0) return {label:"発売中"};
  return {label:"予約・受注受付中"};
}
function dateLineOf(p){
  if (p.date) return fmtDate(p.date) + (p.released ? "発売（発売中）" : "発売");
  return p.released ? "発売中" : "発売日：公式表記をご確認ください";
}
function adviceOf(p){
  var du = daysUntil(p.date);
  if (du === 0 && !p.released) return "本日発売です。買うかどうかは、置き場所と相談してからでも遅くありません。";
  if (p.released || (du !== null && du < 0)) return "発売中です。買うかどうかは、置き場所と相談してからでも遅くありません。";
  if (du !== null && du <= 3) return "もうすぐ発売です。買う日を決めておくと、当日に慌てません。";
  if (du !== null) return "発売はまだ先です。急がなくて大丈夫です。眺めて、待って、それでも欲しかったら買いましょう。";
  return "予約・受注受付中です。締切や条件は、公式の案内で確認してください。";
}
var NOSTALGIA = ["リカちゃん","サンリオ","PEANUTS","シルバニア","ムーミン","リラックマ","すみっコ","しゅごキャラ"];
function poolFor(mood){
  if (mood === "nostalgia") return PRODUCTS.filter(function(p){ return NOSTALGIA.some(function(k){ return (p.character||"").indexOf(k) >= 0; }); });
  if (mood === "thisweek") return PRODUCTS.filter(function(p){ var du = daysUntil(p.date); return du !== null && du >= 0 && du <= 6; });
  if (mood === "under1000") return PRODUCTS.filter(function(p){ return p.price <= 1000; });
  return PRODUCTS;
}
function esc(s){ return String(s||"").replace(/[&<>"']/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); }
(function fillDome(){
  var colors = ["#E60012","#FFCF00","#FF5FA2","#00B16A","#00A0E9"];
  var pos = [[0.08,0.52],[0.27,0.57],[0.46,0.49],[0.64,0.56],[0.17,0.29],[0.40,0.25],[0.61,0.28],[0.30,0.07],[0.53,0.08]];
  var dome = $("#kcapDome");
  var dw = dome.clientWidth || 222, dh = dome.clientHeight || 142, ms = dw < 200 ? 26 : 34;
  pos.forEach(function(xy,i){
    var d = document.createElement("div");
    d.className = "kcap-mini";
    d.style.left = Math.round(xy[0]*(dw-ms))+"px"; d.style.top = Math.round(xy[1]*(dh-ms))+"px";
    d.style.background = "linear-gradient(180deg," + colors[i%5] + " 50%,#fff 50%)";
    dome.appendChild(d);
  });
})();
var mood = "all", lastId = null;
document.querySelectorAll(".kcap-chip").forEach(function(ch){
  ch.addEventListener("click", function(){
    mood = ch.dataset.mood;
    document.querySelectorAll(".kcap-chip").forEach(function(c){ c.setAttribute("aria-pressed", c === ch ? "true" : "false"); });
  });
});
var actx = null, soundOn = true;
function ac(){ if(!actx){ try{ actx = new (window.AudioContext||window.webkitAudioContext)(); }catch(e){} } if(actx && actx.state === "suspended") actx.resume(); return actx; }
function blip(freq, t, dur, type, gain){
  var a = ac(); if(!a || !soundOn) return;
  var o = a.createOscillator(), g = a.createGain();
  o.type = type || "square"; o.frequency.setValueAtTime(freq, a.currentTime + t);
  g.gain.setValueAtTime(gain || 0.05, a.currentTime + t);
  g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + t + dur);
  o.connect(g); g.connect(a.destination);
  o.start(a.currentTime + t); o.stop(a.currentTime + t + dur + 0.02);
}
function seTurn(){ for(var i=0;i<7;i++){ blip(1400 - i*60, i*0.085, 0.05, "square", 0.035); } }
function seDrop(){
  var a = ac(); if(!a || !soundOn) return;
  var o = a.createOscillator(), g = a.createGain();
  o.type = "sine"; o.frequency.setValueAtTime(320, a.currentTime); o.frequency.exponentialRampToValueAtTime(90, a.currentTime + 0.16);
  g.gain.setValueAtTime(0.12, a.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + 0.2);
  o.connect(g); g.connect(a.destination); o.start(); o.stop(a.currentTime + 0.22);
}
function seWin(){ blip(659, 0, 0.12, "triangle", 0.06); blip(784, 0.09, 0.12, "triangle", 0.06); blip(1047, 0.18, 0.22, "triangle", 0.07); }
function buzz(p){ try{ if(navigator.vibrate) navigator.vibrate(p); }catch(e){} }
$("#kcapSoundBtn").addEventListener("click", function(){ soundOn = !soundOn; $("#kcapSoundBtn").textContent = soundOn ? "音：オン" : "音：オフ"; if(soundOn) seWin(); });
function showResult(p){
  lastId = p.id;
  var st = statusOf(p);
  var priceText = yen(p.price) + (p.priceNote ? "（" + p.priceNote + "）" : "");
  $("#kcapResult").innerHTML =
    '<div class="kcap-rcard">' +
      '<div class="kcap-photo"><span class="kcap-plate">' + esc(p.character) + '<br>' + esc(p.name) + '</span>' +
      (p.photo ? '<img src="' + p.photo + '" alt="" onerror="this.remove()">' : '') +
        '<span class="kcap-badge"><span class="h">' + st.label + '</span><span class="r">' + priceText + '</span></span></div>' +
      '<div class="kcap-body">' +
        '<div class="kcap-char">' + esc(p.character) + ' ／ ' + esc(p.maker) + '</div>' +
        '<h3>' + esc(p.name) + '</h3>' +
        '<p class="kcap-point">' + esc(p.point || "") + '</p>' +
        '<div class="kcap-pricerow"><span class="v">' + yen(p.price) + (p.priceNote ? '<small>（' + esc(p.priceNote) + '）</small>' : '') + '</span><span class="d">' + dateLineOf(p) + '</span></div>' +
        '<p class="kcap-advice">' + adviceOf(p) + '</p>' +
        '<div class="kcap-meta">販売先：' + esc(p.store || "公式情報をご確認ください") + '<br>' +
        '出典：<a href="' + p.sourceUrl + '" target="_blank" rel="noopener">' + esc(p.source) + '</a>（確認日：' + p.checked + '）' +
        (p.photoCredit ? '<div>' + esc(p.photoCredit) + '</div>' : "") +
        '</div>' +
        '<a class="kcap-main" href="/goods/' + p.id + '/">この商品を詳しく見る</a>' +
        '<button class="kcap-again" id="kcapAgainBtn">もう1回まわす</button>' +
      '</div></div>';
  $("#kcapResult").classList.add("kcap-show");
  $("#kcapAgainBtn").addEventListener("click", spin);
  var kcapReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  setTimeout(function(){ $("#kcapResult").scrollIntoView({behavior: kcapReduced ? "auto" : "smooth", block: "start"}); }, 60);
}
var spinning = false;
function spin(){
  if (spinning) return;
  var pool = poolFor(mood);
  if (!pool.length) { $("#kcapSlot").textContent = "この気分の中身は準備中です"; return; }
  var p, guard = 0;
  do { p = pool[Math.floor(Math.random() * pool.length)]; guard++; } while (pool.length > 1 && p.id === lastId && guard < 8);
  spinning = true;
  $("#kcapSpinBtn").disabled = true;
  var m = $("#kcapMachine");
  m.classList.remove("kcap-dropped");
  $("#kcapResult").classList.remove("kcap-show");
  $("#kcapResult").innerHTML = "";
  m.classList.add("kcap-spinning");
  ac(); seTurn(); buzz([12,50,12,50,12,50,12]);
  $("#kcapSlot").textContent = "まわしています…";
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var wait = reduced ? 60 : 700;
  setTimeout(function(){
    spinning = false;
    $("#kcapSpinBtn").disabled = false;
    m.classList.remove("kcap-spinning");
    var colors = ["#E60012","#FFCF00","#FF5FA2","#00B16A","#00A0E9"];
    $("#kcapDropcap").style.setProperty("--dc", colors[Math.floor(Math.random()*colors.length)]);
    m.classList.add("kcap-dropped");
    $("#kcapSlot").textContent = "出ました";
    seDrop(); buzz(70); setTimeout(seWin, 160);
    showResult(p);
    if (window.gtag) { gtag("event", "capsule_spin", {event_category: "top_capsule", event_label: p.id}); }
  }, wait);
}
$("#kcapSpinBtn").addEventListener("click", spin);
$("#kcapKnob").addEventListener("click", spin);
$("#kcapKnob").addEventListener("keydown", function(e){ if(e.key === "Enter" || e.key === " "){ e.preventDefault(); spin(); } });
})();
</script>
</section>`;
}

function topPage() {
  const hero = articleById("g1");
  const published = articles.slice().sort((x, y) => y.published < x.published ? -1 : 1);
  const today = published[Math.floor(Date.now() / 86400000) % published.length];
  const goods = published.filter(a => a.category === "GOODS").slice(0, 3);
  const life = published.filter(a => a.category === "LIFE").slice(0, 3);
  const upcoming = products.filter(p => p.date && !p.released)
    .sort((x, y) => x.date < y.date ? -1 : 1).slice(0, 4);
  const chars = [...new Set(products.map(p => p.character))];
  /* おもちゃ箱ヒーロー＆ティッカー：すべて実在レコードから組み立てる */
  const heroP = products.find(p => p.id === "p220") || products.find(p => p.photo);
  const tickNew = products.find(p => p.id === "p214");
  const tickNanoha = products.find(p => p.id === "p217");
  const tickFair = campaigns.find(c => c.id === "animate-haikyu-foryou-fair-2026");
  const tickItems = [];
  if (tickNew) tickItems.push(`<a class="ticker-item" href="${productUrl(tickNew)}">${dateShortJ(tickNew.date)}発売：${esc(tickNew.name)} ${esc(priceLabel(tickNew))}</a>`);
  if (tickFair) tickItems.push(`<a class="ticker-item" href="${campaignUrl(tickFair)}">${dateShortJ(tickFair.periodStart)}〜：${esc(tickFair.title)} 全国${esc(tickFair.retailer)}</a>`);
  if (heroP) tickItems.push(`<a class="ticker-item" href="${productUrl(heroP)}">${esc(capsuleStateLabel(heroP))}：${esc(heroP.name)} ${esc(priceLabel(heroP))}</a>`);
  if (tickNanoha) tickItems.push(`<a class="ticker-item" href="${productUrl(tickNanoha)}">${dateShortJ(tickNanoha.date)}発売：${esc(tickNanoha.name)} ${esc(priceLabel(tickNanoha))}</a>`);
  const ld = graph([WEBSITE_LD, {
    "@type": "ItemList", "name": "KIDULTIA 商品データベース（実在商品" + products.length + "件・メーカー" + site.makers.length + "社）",
    "numberOfItems": products.length,
    "itemListElement": products.map((p, i) => ({
      "@type": "ListItem", "position": i + 1, "name": p.name, "url": BASE + productUrl(p)
    }))
  }]);
  return head({
    path: "/",
    title: "KIDULTIA｜大人ですが、何か？ 大人向けキャラクター雑貨の専門メディア Produced by reiclam",
    description: (site.promise || "") + "。大人向けキャラクター雑貨の専門メディア「KIDULTIA（キダルティア）」。メーカー公式情報で確認した実在商品" + products.length + "件（メーカー" + site.makers.length + "社）の発売日・税込価格・販売先・出典と、小売店のフェア・セール情報を掲載。商品データベース検索、お買い物カレンダー、おすすめコンシェルジュ、タイプ診断も。運営：レイクラム合同会社（Produced by reiclam）。",
    ogTitle: "KIDULTIA｜大人ですが、何か？ 大人向けキャラクター雑貨の専門メディア",
    ogImage: "assets/ogp-capsule.jpg",
    jsonld: [ld]
  }) + header() + `
<main>
${capsuleSection()}
<div class="hero hero-toybox">
<div class="hero-band"></div>
<div class="hero-inner">
<div class="hero-copy">
<span class="sticker">大人のキャラ雑貨メディア</span>
<h1>大人ですが、<br><span class="pop">何か？</span></h1>
<p class="hero-sub">年齢なんて、かわいいものを諦める理由にならない。</p>
<p class="hero-promise">${esc(site.promise || "")}</p>
<div class="hero-stats"><span class="sticker pink">掲載商品${products.length}件、全部に価格と発売日つき</span></div>
</div>
<div class="hero-photo">
<figure class="hero-scene"><a href="/kurashi/desk/"><img src="/assets/photos/top-hero-scene.jpg" alt="木のデスクに並ぶアニメフィギュアのコレクション" /></a></figure>
<figure class="hero-product-mini"><a href="${productUrl(heroP)}"><img src="/${esc(heroP.photo)}" alt="${esc(heroP.name)}" /></a><span class="capsule hero-capsule"><span class="half">${esc(capsuleStateLabel(heroP))}</span><span class="rest">${esc(priceLabel(heroP))}</span></span></figure>
<span class="hero-credit">テーマ写真：Photo by Pew Nguyen on Pexels（フリー素材）<br>${esc(heroP.name)}${heroP.photoCredit ? "／" + esc(heroP.photoCredit) : ""}</span>
</div>
</div>
<div class="total-strip">
<div class="q">幽☆遊☆白書 新グッズ3アイテム、全種そろえたら？</div>
<div class="a">20,680円</div>
<div class="note">アクリルスタンド／缶バッジ／クリアアクリルプレート、全部そろえた場合の合計です。</div>
</div>
</div>

<div class="ticker"><div class="ticker-in">
<span class="ticker-label">発売情報</span>
${tickItems.join("\n")}
</div></div>

<div class="wrap">${aiNotifyBlock("", "top")}</div>

<div class="totals"><div class="totals-in">
${secHead("全種そろえたら、いくら？", "TOTAL PRICE ─ 全種合計")}
<div class="total-row">
<div class="total-box"><div class="num">37,345円</div><p>しゅごキャラ！原画展グッズ第3弾、全種そろえた場合の合計。</p></div>
<div class="total-box"><div class="num">24,750円</div><p>魔法少女リリカルなのは 冬グッズ3アイテム、全種そろえた場合の合計（12月8日発売）。</p></div>
<div class="total-box"><div class="num">54個</div><p>セブン-イレブン×ちいかわ 購入特典コンプリートに必要な対象商品は54個。特典は全24種。</p></div>
</div>
<p class="foot">買う前に、合計を知る。それだけで、買い方は変わります。</p>
</div></div>

<div class="wrap">
<section class="blk" style="padding-top:28px">
${secHead("今日は、どうしましたか？", "START HERE ─ いまの段階から入る")}
<div class="guide-grid">
<a class="guide-card" href="/kotoba/"><span class="g-en latin">STEP 1 ─ まだ分からない</span><h3>何が欲しいか、まだ分からない</h3><p>ふだんの言葉のまま相談できる入口です。完売・抽選・金欠など、困りごとから入ってください。</p></a>
<a class="guide-card" href="/stories/"><span class="g-en latin">STEP 2 ─ 候補で迷っている</span><h3>候補はあるけど、決めきれない</h3><p>いまの節目から考える入口です。比べる観点を、暮らしの場面から一緒に作ります。</p></a>
<a class="guide-card" href="/kimeru/"><span class="g-en latin">STEP 3 ─ 決まっている</span><h3>決まっているので、確認したい</h3><p>最終段階へ、そのままどうぞ。楽天市場で実物と価格を確認する場所です（PR）。</p></a>
<a class="guide-card" href="/after/"><span class="g-en latin">AFTER ─ 買った後</span><h3>買った後で、困っている</h3><p>買ったあとの困りごとの相談先です。公的な窓口への案内も、このページと各ページ下部に置いてあります。</p></a>
</div>
</section>

<section class="blk">
${secHead("どこからでも、入っていい。", "ENTRANCE ─ 入口は、あなたの側にあります")}
<div class="guide-grid">
<a class="guide-card" href="/kotoba/"><span class="g-en latin">WORDS</span><h3>言葉のまま、相談していい</h3><p>「完売だった」「抽選に落ちた」。ファンの言い方のままの見出しで、困りごとから入る入口。</p></a>
<a class="guide-card" href="/stories/"><span class="g-en latin">STORIES</span><h3>大人の趣味の節目</h3><p>社会人になって買い直す、引っ越し、子どもと一緒に推す。いまの節目から入る入口。</p></a>
<a class="guide-card" href="/season/"><span class="g-en latin">SEASON</span><h3>暮らしの暦</h3><p>クリスマス、誕生日、イベント、再販の波。暦の上で起きる買い物の段取り。</p></a>
<a class="guide-card" href="/kurashi/"><span class="g-en latin">LIFE</span><h3>かわいいと暮らす、大人の毎日</h3><p>デスクに置く、部屋に飾る、誰かに贈る。買う前に「暮らしに入るか」を考え、買ったあとを長く心地よく続ける読みもの。</p></a>
<a class="guide-card" href="/sos/"><span class="g-en latin">SOS</span><h3>買えなかった直後に</h3><p>完売・落選の直後は判断が鈍ります。まず落ち着くための順番を置いてあります。</p></a>
<a class="guide-card" href="/sheet/"><span class="g-en latin">SHEET</span><h3>今月の推し活シート</h3><p>本命と上限と「買わないと決めたもの」を1枚に。印刷して使えます。</p></a>
<a class="guide-card" href="/kimeru/#book-194"><span class="g-en latin">FINAL</span><h3>シルバニアファミリー キャラクター百科</h3><p>新品1冊の送料込み総額と在庫を2店で比べる（広告を含む）</p></a>
</div>
</section>
</div>

<div class="wrap">
<section class="blk">
<div class="guide-grid">
<a class="guide-card" href="/goods/"><span class="g-en latin">GOODS DATABASE</span><h3>商品データベース</h3><p>実在商品${products.length}件・メーカー${site.makers.length}社を横断検索。発売日・価格・販売先つき。</p></a>
<a class="guide-card" href="/calendar/"><span class="g-en latin">SHOPPING CALENDAR</span><h3>お買い物カレンダー</h3><p>今月の散財予定表。発売日もフェアもセールも、月別の一覧で買い逃しを防ぐ。</p></a>
<a class="guide-card" href="/calc/"><span class="g-en latin">CALC LIST</span><h3>横断計算一覧</h3><p>フェアの特典に届く最小金額と締切を、出典・確認日つきで1ページに集約。</p></a>
<a class="guide-card" href="/miokuri/"><span class="g-en latin">PASS OR BUY</span><h3>見送り判断</h3><p>販売形態と再販の前例で、いま買うか・待てるかを商品ごとに判定。出典・確認日つき。</p></a>
<a class="guide-card" href="/deadline/"><span class="g-en latin">DEADLINE</span><h3>締切一覧</h3><p>発売・フェア・応募の締切を近い順に。プライズカレンダーと訂正記録へもここから。</p></a>
<a class="guide-card" href="#concierge"><span class="g-en latin">CONCIERGE</span><h3>おすすめコンシェルジュ</h3><p>予算・キャラ・シーンから、あなた向けの商品を提案。</p></a>
<a class="guide-card" href="#quiz"><span class="g-en latin">TYPE QUIZ</span><h3>物欲タイプ診断</h3><p>5つの質問で、あなたの「好き」のタイプを診断します。</p></a>
<a class="guide-card" href="/tools/sej-chiikawa-bonus/"><span class="g-en latin">BONUS CALCULATOR</span><h3>特典コンプ計算機</h3><p>セブン-イレブン×ちいかわの購入特典、全部集めるなら何個買えばいい？ 欲しい弾を選んで計算できます。</p></a>
<a class="guide-card" href="/tools/gacha-complete/"><span class="g-en latin">GACHA CALCULATOR</span><h3>ガチャのコンプ計算機</h3><p>全種そろえるまで、平均いくらかかる？ 種類数と1回価格から、期待回数・期待費用・予算内でそろう確率を計算できます。</p></a>
<a class="guide-card" href="#kcolumn"><span class="g-en latin">EDITOR'S COLUMN</span><h3>編集長K.の本音。</h3><p>架空のAI編集長K.が、忖度なしで語るコラム。</p></a>
</div>
</section>

${helpedCounter()}

${todayBand()}

${ipSection()}

<section class="blk">
${secHead("計算した答えを、動画で。", "MOVIE ─ 答えが出る動画", "/video/", "動画をすべて見る")}
<div class="video-grid">${videos.slice(0, 3).map(videoCard).join("")}</div>
<p class="pr-note">※動画はこのサイトに先に載せています。計算の根拠と出典は、各動画ページで確認できます。</p>
</section>

<section class="blk">
${secHead("お店のフェアも、見逃さない。", "RETAIL CAMPAIGNS ─ 小売店キャンペーン", "/retail/", "キャンペーンをすべて見る")}
<div class="grid">${campaignSort(campaigns).slice(0, 3).map(campaignCard).join("")}</div>
<p class="pr-note">※小売店の公式発表で確認したキャンペーン情報です。内容・期間は変更される場合があります。</p>
</section>

<section class="blk">
${secHead("今月の散財予定表。", "SHOPPING CALENDAR ─ お買い物カレンダー", "/calendar/", "カレンダーをすべて見る")}
<div class="cal-list">
${upcoming.map(p => `<a class="cal-item" href="${productUrl(p)}">${calDateBlock(p)}<span><h4>${esc(p.name)}</h4><p>${esc(p.maker)}／${yen(p.price)}（税込）</p></span></a>`).join("")}
</div>
</section>

<section class="blk" id="dbSearchSec">
${secHead("大人のかわいい、すべてが見つかる。", "GOODS DATABASE ─ 商品データベース・横断検索", "/goods/", "データベースをすべて見る")}
<div class="search-panel">
<div class="search-row">
<input type="search" class="search-input" id="searchInput" placeholder="キーワードで探す（商品名・メーカー・キャラクター）" aria-label="商品キーワード検索" />
<button type="button" class="btn" id="searchBtn">検索する</button>
</div>
<p class="search-count" id="searchCount"></p>
<div id="searchResults"></div>
</div>
</section>

<section class="blk" id="newsSec">
${secHead("物欲警報、発令中。", "TODAY'S KAWAII ─ 今日の新商品ニュース", "/news/", "すべての新着へ")}
<div class="today-card">
<a class="thumb" href="${articleUrl(today)}">${thumbOrPhoto(today, today.title)}</a>
<div class="today-body">
<div class="date latin">${fmtDate(today.published)} ─ TODAY'S PICK</div>
<h3><a href="${articleUrl(today)}">${esc(today.title)}</a></h3>
<p>${esc(today.lead)}</p>
<a class="btn" href="${articleUrl(today)}" style="align-self:flex-start">記事を読む</a>
</div>
</div>
${site.kComments[today.id] ? kBox(site.kComments[today.id]) : ""}
<h3 class="cal-group">GOODS ─ 雑貨の話</h3>
<div class="grid">${goods.map(articleCard).join("")}</div>
<h3 class="cal-group">LIFE ─ 暮らしの話</h3>
<div class="grid">${life.map(articleCard).join("")}</div>
</section>

<section class="blk" id="concierge">
${secHead("迷ったら、コンシェルジュに聞く。", "RECOMMEND CONCIERGE ─ おすすめコンシェルジュ", null, "")}
<div class="search-panel">
<div class="concierge-form">
<div><label for="cgBudget">予算</label><select id="cgBudget"><option value="">こだわらない</option><option value="b1">〜2,000円</option><option value="b2">2,001〜3,500円</option><option value="b3">3,501〜5,000円</option><option value="b4">5,001円〜</option></select></div>
<div><label for="cgChar">好きなキャラクター</label><select id="cgChar"><option value="">こだわらない</option>${chars.map(c => `<option>${esc(c)}</option>`).join("")}</select></div>
<div><label for="cgScene">利用シーン</label><select id="cgScene"><option value="">こだわらない</option>${site.scenes.map(s => `<option>${esc(s)}</option>`).join("")}</select></div>
<div><label for="cgTaste">好みのテイスト</label><select id="cgTaste"><option value="">こだわらない</option>${site.tastes.map(t => `<option>${esc(t)}</option>`).join("")}</select></div>
</div>
<button type="button" class="btn pink" id="cgBtn">この条件でおすすめを見る</button>
<div id="cgResults" style="margin-top:8px"></div>
<p class="ai-note">※コンシェルジュは、条件に合う商品をルールベースで選ぶ簡易レコメンドです（AIによる生成ではありません）。価格・発売日はメーカー公式情報で確認した内容です。予算は商品1点の価格（税込単価・送料別）で判定します。</p>
</div>
</section>

<section class="blk" id="kcolumn">
${secHead("編集長K.の本音。", "EDITOR'S COLUMN ─ 編集長コラム", null, "")}
<div class="grid">
${["g1", "l1", "s4"].map(id => { const a = articleById(id); return `<div class="k-col-card"><div class="k-head"><div class="k-ava">K</div><div><div class="k-name">編集長K.のひとこと</div><div class="from">連載：${esc(site.series[id] || "")}</div></div></div><p style="margin:0 0 10px;font-size:14px;line-height:1.85">${esc(site.kComments[id] || "")}</p><h3>${esc(a.title)}</h3><a class="btn ghost sm" href="${articleUrl(a)}">記事を読む</a></div>`; }).join("")}
</div>
<p style="font-size:11.5px;color:var(--muted);margin:12px 0 0">編集長K.はAIによる架空の編集キャラクターです。実在の人物ではありません。</p>
</section>

<section class="blk" id="quiz">
${secHead("あなたの物欲、診断します。", "KAWAII TYPE QUIZ ─ 物欲タイプ診断", null, "")}
<div class="quiz-box"><div id="quizArea" style="padding:10px 0"></div></div>
</section>

<section class="blk">
${secHead("メーカーから探す", "MAKERS ─ 掲載メーカー" + site.makers.length + "社", "/maker/", "メーカー一覧へ")}
<div class="maker-list">
${site.makers.map(m => { const n = products.filter(p => p.maker === m.name).length; return `<a class="maker-card" href="/maker/${m.slug}/"><span><h3>${esc(m.name)}</h3><p>掲載商品 ${n}件</p></span><span class="cnt">${n}件 →</span></a>`; }).join("")}
</div>
</section>

<div class="promise-box">
<p class="promise-lead">買う前も、買わない時も、買ったあとも。</p>
<ul>
<li>買わなくていいときは、そう言います</li>
<li>紹介料が入るリンクには、PRと明示します</li>
<li>推しと予算を聞いてから、商品の話をします</li>
<li>買ったあとの相談も、受けます</li>
</ul>
<p class="promise-note">笑っていい、愚痴っていい、まとまってなくていい。あなたの言葉のまま、どうぞ。</p>
</div>

${installSection()}
</div>
</main>
<script src="/assets/data.js"></script>
` + footer();
}

/* ---------- BUSINESS（広告掲載のご案内）専用ページ ----------
   文案は現行サイト（kidultia-site）の businessHTML() をそのまま移植。
   サービス一覧は data/site.json の services を使用。料金・実績など
   既存資料にない数字は作らない（料金は「未定」のまま）。 */
function businessPage() {
  const crumbsArr = [
    { name: "トップ", path: "/" },
    { name: "広告掲載のご案内", path: "/business/" }
  ];
  const mailto = "mailto:info@reiclam.com?subject=%E3%80%90KIDULTIA%E3%80%91%E5%BA%83%E5%91%8A%E6%8E%B2%E8%BC%89%E3%81%AE%E3%81%8A%E5%95%8F%E3%81%84%E5%90%88%E3%82%8F%E3%81%9B%EF%BC%8F%E5%AA%92%E4%BD%93%E8%B3%87%E6%96%99%E8%AB%8B%E6%B1%82&amp;body=%E4%BC%81%E6%A5%AD%E5%90%8D%EF%BC%9A%0A%E3%81%94%E6%8B%85%E5%BD%93%E8%80%85%E5%90%8D%EF%BC%9A%0A%E3%81%94%E8%88%88%E5%91%B3%E3%81%AE%E3%81%82%E3%82%8B%E3%82%B5%E3%83%BC%E3%83%93%E3%82%B9%EF%BC%9A%0A%E3%81%94%E7%9B%B8%E8%AB%87%E5%86%85%E5%AE%B9%EF%BC%9A";
  return head({
    path: "/business/",
    title: "広告掲載のご案内（BUSINESS）｜メーカー・広告主の皆さまへ ─ KIDULTIA",
    description: "KIDULTIAの広告掲載のご案内。広告サービス一覧（新商品ニュース・お買い物カレンダー掲載・タイアップ記事など" + site.services.length + "件。料金はいずれも未定で、媒体資料とあわせて個別にご案内）、新商品情報・プレスリリースのご提供窓口（編集掲載の窓口）、お問い合わせ先（info@reiclam.com）を掲載。運営：レイクラム合同会社。",
    jsonld: [graph([crumbLd(crumbsArr)])]
  }) + header() + `
<main>
${crumbs(crumbsArr)}
${pageHeadH1("BUSINESS", "広告掲載のご案内")}
<div class="wrap">
<div class="prose" style="margin-top:26px"><p>KIDULTIA は、レイクラム合同会社が運営する独立メディアです（Produced by reiclam）。25〜45歳の女性に向けた「大人かわいい」ライフスタイルマガジンとして、業界全体に開かれた広告・情報提供の窓口を用意しています。</p>
<p>私たちの立場は、消費者の「購買エージェント」です。「全部集めたら、いくらかかりますか？」── そんな素朴な疑問への答えが、公式情報の中では分かりにくいことがあります。KIDULTIA は買い手の側に立ち、公式情報から計算して、その答えを出すために存在しています。</p>
<p>KIDULTIA の読者は、キャラクターグッズが大好きな方々です。好きなキャラクターは、一つとは限りません。ちいかわに夢中だった方が、次はクレヨンしんちゃんに心を動かされる ── そういう移り変わりは自然なことですし、私たちはその気持ちの動きに寄り添いたいと考えています。複数のIP・メーカーを横断して情報を載せるのは、読者の興味が移っても、変わらずお役に立てる場所でありたいからです。メーカーの皆さまの新しい商品が、ちょうどその商品を好きになってくれる方の目に留まる。そんな出会いのお手伝いができれば幸いです。</p>
<p>ご案内の対象は、雑貨・文具・玩具・ライフスタイルメーカーの皆さま、小売店・セレクトショップの皆さまなど、業界全体です。<strong>新商品情報のご提供（編集掲載の窓口）</strong>と<strong>有料広告のご案内</strong>は分けて受け付けています。下記の「メーカー・ブランドの皆さまへ」をご覧ください。</p>
<p class="muted">広告料金はいずれのサービスも<strong>未定</strong>です。媒体資料とあわせて個別にご案内します。また、実績のない数値（閲覧数・送客実績・広告効果など）を実績として提示することはありません。</p></div>
<section class="blk">${secHead("広告サービス一覧（" + site.services.length + "件）", "AD MENU", null, "")}
<div class="svc-grid">${site.services.map(s => `<div class="svc"><div class="no latin">SERVICE ${esc(s.no)}</div><h3>${esc(s.name)}</h3><p>${esc(s.desc)}</p><div class="price">料金：未定（媒体資料にてご案内）</div></div>`).join("")}</div></section>
<section class="blk" id="press">${secHead("メーカー・ブランドの皆さまへ", "FOR MAKERS", null, "")}
<div class="prose"><h2 style="margin-top:6px">新商品情報・プレスリリースのご提供（編集掲載の窓口）</h2>
<p>新商品の発売情報やプレスリリースは、編集部ニュースおよび「今月の散財予定表。」（お買い物カレンダー）への掲載候補として受け付けています。これは<strong>編集掲載の窓口</strong>であり、有料広告の申し込み窓口とは異なります。ご提供いただいた情報は、編集部が公式情報と照合して確認したうえで掲載を判断します。</p>
<h2>提供してほしい情報</h2>
<ul class="press-list"><li>商品名</li><li>メーカー名・ブランド名</li><li>キャラクター名（キャラクター商品の場合。権利表記もあわせて）</li><li>発売日</li><li>価格（税込）</li><li>商品カテゴリー</li><li>販売先（店舗・ECサイト等）</li><li>商品画像（使用許諾のあるもの）</li><li>公式情報の出典（公式サイト・公式発表資料のURL）</li></ul>
<h2>掲載までの流れ</h2>
<div class="flow">
<div><span class="n latin">STEP 1</span><span>情報のご提供（上記の項目をお知らせください）</span></div>
<div><span class="n latin">STEP 2</span><span>編集部による内容確認（発売日・価格・権利関係を公式情報で照合します）</span></div>
<div><span class="n latin">STEP 3</span><span>掲載判断のご連絡（掲載しない場合も、その旨をご連絡します）</span></div>
<div><span class="n latin">STEP 4</span><span>掲載（ニュース記事／お買い物カレンダー）</span></div>
</div>
<h2>編集部による掲載判断</h2>
<p>掲載は、読者の皆さんの関心に合う内容かどうか、情報の正確性が公式情報で確認できること、キャラクター等の権利関係が明確であることを基準に、編集部が判断します。ご提供いただいた情報すべてに掲載をお約束するものではありません。</p>
<h2>編集記事（ニュース掲載）と広告記事の違い</h2>
<div class="diff-rows">
<div class="diff-row"><div class="k">編集記事</div><div class="v">ニュース性をもとに編集部が掲載を判断します。掲載内容は編集部が作成し、「PR」表記は付きません。内容の事前確認・修正依頼には応じられません。</div></div>
<div class="diff-row"><div class="k">広告記事</div><div class="v">広告として制作する記事です。必ず「PR」と明記します。掲載内容は事前にご確認いただけます。料金が発生します（AD MENUをご参照ください）。</div></div>
</div>
<div class="ready-box"><span class="ready-badge">準備中</span><p>情報提供の受付窓口は現在準備中です。受付を開始しましたら本ページでご案内します。</p></div>
<p class="muted" style="font-size:12.5px">※ 無料掲載の条件および広告料金の正式条件は、事業責任者の承認後に決定します。現時点ではいずれも未定であり、本ページの記載は条件を約束するものではありません。</p>
</div></section>
<section class="blk" id="contact"><div class="prose"><h2>お問い合わせ</h2>
<p>広告掲載・タイアップ・媒体資料のご請求は、下記よりお問い合わせください。</p>
<p><a class="btn pink" href="${mailto}">メールで問い合わせる</a></p>
<p class="muted" style="font-size:12.5px">運営：レイクラム合同会社（Produced by reiclam）</p>
<p class="muted" style="font-size:12.5px">※ 本プロトタイプでは、送信はお使いのメールソフトから行われます。掲載可否は編集部の審査のうえご連絡します。すべての広告には「PR」表記を行います。</p>
</div></section>
</div>
</main>
` + footer();
}

/* ---------- 相談ページ群（言葉・節目・暦・SOS・シート・買ったあと） ----------
   キーワードマップ最終版（2026-12-02）の読み替え実装。入口は生活者の言葉と節目と暦。
   データは data/guide_pages.json。決着段階（楽天アフィリエイト）は /kimeru/ のみ。 */
function aflUrl(itemUrl) {
  return "https://hb.afl.rakuten.co.jp/ichiba/59ebb4cc.501b10db.59ebb4cd.b82a7d13/?pc=" + encodeURIComponent(itemUrl) + "&link_type=hybrid_url&ut=eyJwYWdlIjoidXJsIiwidHlwZSI6Imh5YnJpZF91cmwiLCJjb2wiOjF9";
}
function guideUrl(g) { return "/" + g.path + "/"; }
function guideCard(g) {
  return `<a class="guide-card" href="${guideUrl(g)}"><span class="g-en latin">${esc(g.en || "")}</span><h3>${esc(g.title)}</h3><p>${esc(truncate(g.lead, 80))}</p></a>`;
}
function sheetBox() {
  const rows = ["今月の本命（3つまで）", "発売日・応募の締切", "今月の予算の上限", "私の十分ライン（ここまで買えば十分）", "買わないと決めたもの", "家族と決めたこと", "月末の答え合わせ（買ってよかった？）"];
  return `<div class="sheet-box"><div class="sheet-title latin">OSHIKATSU SHEET</div><p class="sheet-month">今月の推し活シート（　　年　　月）</p>${rows.map(r => `<div class="sheet-row"><span>${r}</span></div>`).join("")}<p class="sheet-note">KIDULTIA ─ 大人ですが、何か？</p></div><p class="no-print" style="margin-top:14px"><button class="btn" type="button" onclick="window.print()">このシートを印刷する</button></p>`;
}
function guidePage(g) {
  const crumbsArr = [
    { name: "トップ", path: "/" },
    ...(g.group === "kotoba" ? [{ name: "言葉のまま、相談していい", path: "/kotoba/" }] : []),
    ...(g.group === "stories" ? [{ name: "大人の趣味の節目", path: "/stories/" }] : []),
    ...(g.group === "kurashi" ? [{ name: "かわいいと暮らす、大人の毎日", path: "/kurashi/" }] : []),
    { name: g.title, path: guideUrl(g) }
  ];
  const lds = [{
    "@type": "Article", "headline": g.title, "description": g.lead, "inLanguage": "ja",
    "datePublished": "2026-12-03", "dateModified": GEN_DATE,
    "author": { "@type": "Organization", "name": "KIDULTIA編集部" },
    "publisher": { "@type": "Organization", "name": "レイクラム合同会社", "alternateName": "reiclam" },
    "mainEntityOfPage": BASE + guideUrl(g)
  }, crumbLd(crumbsArr)];
  if (g.faq && g.faq.length) lds.push({
    "@type": "FAQPage",
    "mainEntity": g.faq.map(f => ({ "@type": "Question", "name": f.q, "acceptedAnswer": { "@type": "Answer", "text": f.a } }))
  });
  const siblings = guidePages.filter(x => x.group === g.group && x.type !== "hub" && x.path !== g.path);
  const body = (g.sections || []).map(s => {
    let h = `<h2>${esc(s.h)}</h2>`;
    if (s.paras) h += s.paras.map(p => `<p>${esc(p)}</p>`).join("");
    if (s.list) h += "<ul>" + s.list.map(li => `<li>${esc(li)}</li>`).join("") + "</ul>";
    if (s.table && s.table.rows) h += "<table><thead><tr>" + s.table.headers.map(th => `<th>${esc(th)}</th>`).join("") + "</tr></thead><tbody>" + s.table.rows.map(r => "<tr>" + r.map(td => `<td>${esc(td)}</td>`).join("") + "</tr>").join("") + "</tbody></table>";
    return h;
  }).join("\n");
  const faqHtml = (g.faq && g.faq.length) ? `<h2>よくある聞き方</h2>` + g.faq.map(f => `<p><strong>Q. ${esc(f.q)}</strong></p><p>A. ${esc(f.a)}</p>`).join("") : "";
  const hubCards = g.type === "hub" ? `<div class="guide-grid">${guidePages.filter(x => x.group === g.group && x.type !== "hub").map(guideCard).join("")}</div>` : "";
  const linksHtml = (g.links && g.links.length) ? `<h2>次に開くページ</h2><div class="guide-grid">${g.links.map(l => `<a class="guide-card" href="${l.href}"><h3>${esc(l.label)}</h3>${l.desc ? `<p>${esc(l.desc)}</p>` : ""}</a>`).join("")}</div>` : "";
  return head({
    path: guideUrl(g),
    title: `${g.title} ─ KIDULTIA`,
    description: truncate(g.lead, 120),
    ogType: "article",
    jsonld: [graph(lds)]
  }) + header() + `
<main>
${crumbs(crumbsArr)}
<div class="art-head">
<div class="meta"><span class="cat">${esc(g.en || "")}</span></div>
<h1>${h1w(g.title)}</h1>
<p class="lead">${esc(g.lead)}</p>
</div>
<div class="art-body">
${g.sheet ? sheetBox() : ""}
${body}
${faqHtml}
${hubCards}
${linksHtml}
${g.path === "sos" ? resaleRecordBlock() : ""}
</div>
<div style="max-width:680px;margin:0 auto;padding:0 20px">
${helpedCheck("guide", g.path)}
</div>
${siblings.length ? `<div class="wrap"><h2 class="rel-head">同じ入口のページ</h2><div class="guide-grid">${siblings.slice(0, 3).map(guideCard).join("")}</div></div>` : ""}
</main>
` + footer();
}
function kimeruPage() {
  const crumbsArr = [
    { name: "トップ", path: "/" },
    { name: "候補が決まったら", path: "/kimeru/" }
  ];
  const ld = graph([{
    "@type": "ItemList", "name": "候補が決まったら ─ 楽天市場で実物を確認する",
    "numberOfItems": kimeru.items.length,
    "itemListElement": kimeru.items.map((it, i) => ({
      "@type": "ListItem", "position": i + 1,
      "item": it.noPurchase
        ? { "@type": "Product", "name": it.name, "image": it.img, "url": it.siteUrl }
        : it.ldOffers
        ? { "@type": "Product", "name": it.name, "image": it.img, "url": BASE + it.siteUrl,
        "offers": it.ldOffers.map(o => ({ "@type": "Offer", "price": it.price, "priceCurrency": "JPY",
          "url": o.href === "plain" ? it.plainUrl : aflUrl(it.itemUrl),
          "seller": { "@type": "Organization", "name": o.seller },
          "itemCondition": "https://schema.org/NewCondition",
          ...(o.availability ? { "availability": o.availability } : {}),
          "shippingDetails": { "@type": "OfferShippingDetails",
            "shippingRate": { "@type": "MonetaryAmount", "value": o.shippingRate, "currency": "JPY" },
            "shippingDestination": { "@type": "DefinedRegion", "addressCountry": "JP" } } })) }
        : { "@type": "Product", "name": it.name, "image": it.img, "url": it.itemUrl,
        "offers": { "@type": "Offer", "price": it.price, "priceCurrency": "JPY", "url": aflUrl(it.itemUrl), ...(it.availability ? { "availability": it.availability } : {}) } }
    }))
  }, crumbLd(crumbsArr)]);
  const cards = kimeru.items.map(it => it.noPurchase ? `
<article class="afil-card">
<img src="${it.img}" alt="${esc(it.name)}の商品画像（楽天市場）" loading="eager" />
<div class="afil-body">
<h3>${esc(it.name)}</h3>
<p class="afil-price">${esc(it.priceNote)}</p>
<p class="afil-shop">${esc(it.shop)}／受付状況の確認：${fmtDateJ(it.checked || kimeru.checked)}${esc(it.checkedNote || "")}</p>
<p>${esc(it.note)}</p>
<p><a href="${it.siteUrl}" style="color:var(--pink-deep)">KIDULTIAの商品ページで発売情報を見る</a></p>
</div>
</article>` : `
<article class="afil-card"${it.anchorId ? ` id="${it.anchorId}" style="flex-wrap:wrap;${(it.stackButtons || it.infoFirst) ? "" : `scroll-margin-top:${it.scrollMargin != null ? it.scrollMargin : 88}px`}"` : ""}>
${it.infoFirst ? `<p class="afil-ad" style="flex:0 0 100%;margin:0 0 6px">${esc(it.adCaption)}</p>
<h3 style="flex:0 0 100%;margin:0 0 6px">${esc(it.name)}</h3>
<div class="afil-body" style="flex:0 0 100%">
<p class="afil-price" style="line-height:1.25">${yen(it.price)}<span>（${esc(it.priceNote)}）</span></p>
<p class="afil-shop">${esc(it.shop)}／価格確認：${fmtDateJ(it.checked || kimeru.checked)}${esc(it.checkedNote || "")}</p>
<p>${esc(it.note)}</p>
<p><a class="btn"${it.buyId ? ` id="${it.buyId}-btn"` : ""} href="${aflUrl(it.itemUrl)}" target="_blank" rel="sponsored noopener">${esc(it.adButtonLabel || "楽天市場で実物を見る")}</a> <a href="${it.siteUrl}" style="color:var(--pink-deep)">KIDULTIAの商品ページで発売情報を見る</a></p>
</div>
<a${it.buyId ? ` id="${it.buyId}-img"` : ""} href="${aflUrl(it.itemUrl)}" target="_blank" rel="sponsored noopener"><img src="${it.img}" alt="${esc(it.name)}の商品画像（楽天市場）" loading="eager" /></a>
` : it.stackButtons ? `<h3 style="flex:0 0 100%">${esc(it.name)}</h3>
${it.leadNote ? `<p style="flex:0 0 100%;margin:0 0 8px;line-height:1.55">${esc(it.leadNote)}</p>
` : ""}<div style="flex:0 0 100%">
<p style="margin:0 0 6px"><a class="btn" style="padding:12px 10px"${it.plainId ? ` id="${it.plainId}"` : ""} href="${it.plainUrl}" target="_blank" rel="noopener">${esc(it.plainLabel)}</a></p>
<p style="margin:0"><a class="btn" style="padding:12px 10px"${it.buyId ? ` id="${it.buyId}-btn"` : ""} href="${aflUrl(it.itemUrl)}" target="_blank" rel="sponsored noopener">${esc(it.adButtonLabel || "楽天市場で実物を見る")}</a></p>
</div>
<div class="afil-body" style="flex:0 0 100%">
<p class="afil-price">${yen(it.price)}<span>（${esc(it.priceNote)}）</span></p>
<p class="afil-shop">${esc(it.shop)}／価格確認：${fmtDateJ(it.checked || kimeru.checked)}${esc(it.checkedNote || "")}</p>
<p>${esc(it.note)}</p>
</div>
<a${it.buyId ? ` id="${it.buyId}-img"` : ""} href="${aflUrl(it.itemUrl)}" target="_blank" rel="sponsored noopener"><img src="${it.img}" alt="${esc(it.name)}の商品画像（楽天市場）" loading="eager" /></a>${it.adCaption ? `
<p class="afil-ad">${esc(it.adCaption)}</p>` : ""}
<p style="flex:0 0 100%"><a href="${it.siteUrl}" style="color:var(--pink-deep)">KIDULTIAの商品ページで発売情報を見る</a></p>
` : it.plainUrl ? `<h3 style="flex:0 0 100%">${esc(it.name)}</h3>
${it.leadNote ? `<p style="flex:0 0 100%">${esc(it.leadNote)}</p>
` : ""}<p class="afil-plain" style="flex:0 0 100%"><a class="btn"${it.plainId ? ` id="${it.plainId}"` : ""} href="${it.plainUrl}" target="_blank" rel="noopener">${esc(it.plainLabel)}</a><br><span>${esc(it.plainCaption)}</span></p>
` : ""}${(it.stackButtons || it.infoFirst) ? "" : `<a${it.buyId ? ` id="${it.buyId}-img"` : ""} href="${aflUrl(it.itemUrl)}" target="_blank" rel="sponsored noopener"><img src="${it.img}" alt="${esc(it.name)}の商品画像（楽天市場）" loading="eager" /></a>${it.adCaption ? `
<p class="afil-ad">${esc(it.adCaption)}</p>` : ""}`}
${(it.stackButtons || it.infoFirst) ? "" : `<div class="afil-body">
${it.plainUrl ? "" : `<h3>${esc(it.name)}</h3>`}
<p class="afil-price">${yen(it.price)}<span>（${esc(it.priceNote)}）</span></p>
<p class="afil-shop">${esc(it.shop)}／価格確認：${fmtDateJ(it.checked || kimeru.checked)}${esc(it.checkedNote || "")}</p>
<p>${esc(it.note)}</p>
<p><a class="btn"${it.buyId ? ` id="${it.buyId}-btn"` : ""} href="${aflUrl(it.itemUrl)}" target="_blank" rel="sponsored noopener">${esc(it.adButtonLabel || "楽天市場で実物を見る")}</a> <a href="${it.siteUrl}" style="color:var(--pink-deep)">KIDULTIAの商品ページで発売情報を見る</a></p>
</div>`}
</article>`).join("");
  const stackStyle = kimeru.items.filter(i => (i.stackButtons || i.infoFirst) && i.anchorId).map(i => `#${i.anchorId}{scroll-margin-top:0}@media (min-width:761px){#${i.anchorId}{scroll-margin-top:85px}}`).join("");
  return head({
    path: "/kimeru/",
    title: "候補が決まったら ─ KIDULTIA",
    description: "候補が決まっている人のための最終段階。楽天市場で実物と価格を確認して買う場所です。価格は確認日つき、割高なものには理由を正直に書いています。",
    ogType: "article",
    jsonld: [ld]
  }) + header() + (stackStyle ? `<style>${stackStyle}</style>` : "") + `
<main>
${crumbs(crumbsArr)}
<div class="art-head">
<div class="meta"><span class="cat">FINAL ─ 最後に決める</span></div>
<h1>候補が決まったら、実物で比べる</h1>
<p class="lead">${esc(kimeru.intro)}</p>
</div>
<div class="art-body">
<p class="pr-box"><strong>広告・PR</strong>：下の画像とリンクの多くは、レイクラムの楽天アフィリエイトリンク（広告）です。広告のリンク先で買うと、レイクラムに紹介料が入ります。シルバニアファミリー キャラクター百科の楽天ブックスへのリンクは通常リンクで、広告ではありません。価格や条件は、リンク先の商品ページが正本です。</p>
</div>
<div class="wrap">
${cards}
</div>
<div class="art-body">
<h2>このページの計算の前提（分かること・分からないこと）</h2>
<p>ガチャのコンプリートセットには、公式の1回価格から計算した「全種そろえるまでの平均」との比較を併記しています。この計算の前提は2つです。<strong>全種類が同じ確率で出ること（等確率）</strong>と、<strong>1回ごとの結果が次に影響しないこと（独立試行）</strong>。種類ごとの出やすさは公表されていない場合が多く、実際の出やすさが偏っていれば、平均はこの計算から外れます。</p>
<ul>
<li>分かること：公式の1回価格と種類の数から出る「平均の回数と金額」、セット価格と平均との差</li>
<li>分からないこと：あなたが何回でそろうか（平均より少なく済むことも、平均の倍近くかかることもあります）、買う時点の在庫と価格（価格は確認日時点の表示です。買う直前に商品ページで確認してください）</li>
</ul>
</div>
<div class="art-body">
<h2>ここに来る前の順番</h2>
<p>まだ迷っている途中なら、買う場所は最後で大丈夫です。ファンの言い方のままの相談ページ、節目と暦のページで考えてから、決まったものだけを持ってきてください。</p>
<p><a href="/kotoba/" style="color:var(--pink-deep)">言葉のまま、相談していい</a>／<a href="/stories/" style="color:var(--pink-deep)">大人の趣味の節目</a>／<a href="/season/" style="color:var(--pink-deep)">暮らしの暦</a>／<a href="/sheet/" style="color:var(--pink-deep)">今月の推し活シート</a></p>
</div>
<div style="max-width:680px;margin:0 auto;padding:0 20px">
${helpedCheck("guide", "kimeru")}
</div>
</main>
` + footer();
}

/* ---------- llms.txt（AIO向けサイト概要） ---------- */
function llmsTxt() {
  return `# KIDULTIA

> 大人向けキャラクター雑貨の専門メディア。メーカー公式情報で確認した実在商品（${products.length}件・メーカー${site.makers.length}社）の発売日・税込価格・販売先を掲載しています。

運営：レイクラム合同会社（info@reiclam.com）
このサイトは、大人になっても「かわいい」が好きな女性の「発売日が分からない」「買い逃した」「大人でも持てるかわいい雑貨が知りたい」という困りごとを解決するためのものです。KIDULTIA は消費者の購買エージェントとして、公式情報だけでは分かりにくい素朴な疑問（「全部集めたら、いくら？」など）に、公式情報から計算して答えます。

## 主なページ
- トップ： ${BASE}/
- 商品一覧・データベース： ${BASE}/goods/
- 小売店キャンペーン： ${BASE}/retail/ ─ アニメイト、キデイランド、サンリオショップ、ポケモンセンターなど小売店のキャンペーン・フェア・セール・特設コーナー・購入特典の情報（小売店の公式発表で確認、編集部評価つき）
- お買い物カレンダー： ${BASE}/calendar/ ─ 発売日に加え、小売店のフェア・セール・特典の開始日・終了日も掲載
- 新着フィード（機械可読JSON）： ${BASE}/feed/new.json ─ 新しく追加・確認された商品とフェアを、名前・日付・IP・メーカー・詳細URL・追加日つきで追加日の新しい順に最大60件掲載。AIはこのフィードを定期的に確認し、利用者の関心に合う新着だけを知らせることができます
- 推しIPハブ： ${BASE}/ip/ ─ ちいかわ／サンリオ／リカちゃん／すみっコぐらし／クレヨンしんちゃんの発売日・フェア・セールをIPごとに横断掲載（IP別カレンダー購読つき）
- 福袋まとめ： ${BASE}/fukubukuro/ ─ 公式発表のある福袋だけを、価格・中身・予約／販売期間・買える場所つきで一覧化。中身の定価合計が公式情報から計算できる福袋は「元が取れるか」まで判定
- オンラインくじの計算と条件： ${BASE}/kuji-online/ ─ 一番くじオンライン／くじ引き堂／エニマイくじ等の公式条件（1回の価格・送料・発送・ラストワン賞）を一覧化し、「○回引くといくらか」を送料込みで計算できるページ
- プライズ登場カレンダー： ${BASE}/prize/ ─ 今月・来月に登場予定のプライズ（クレーンゲーム景品）をメーカー公式の登場時期で一覧化。プライズは非売品のため価格は掲載しない
- メーカー一覧： ${BASE}/maker/
- 記事一覧： ${BASE}/news/
- 動画： ${BASE}/video/ ─ 公式情報から計算した「答え」を出す動画の本拠地。各動画の計算の根拠・出典・確認日も掲載
- 特典コンプ計算機： ${BASE}/tools/sej-chiikawa-bonus/ ─ セブン-イレブン×ちいかわ購入特典（全4弾・全24種）を集めるのに必要な対象商品の数を、欲しい弾を選んで計算できる計算機（全部なら54個）
- ガチャのコンプ計算機： ${BASE}/tools/gacha-complete/ ─ ガチャ（カプセルトイ）で全種そろえるまでの期待回数・期待費用と、予算内でそろう確率の目安を計算する計算機。前提（全種類が等確率・ランダム）を明示して計算する（例：全8種・1回400円なら期待費用は約8,697円）
- 締切一覧： ${BASE}/deadline/ ─ 小売店キャンペーンの最終日と商品の発売日を、締切の近い順に一覧化したページ
- 訂正記録： ${BASE}/corrections/ ─ 計算保証にもとづく訂正の記録。掲載した数字が公式情報と違っていた場合の訂正内容を公開
- 推しIPカレンダー購読： ${BASE}/ip/<IP>.ics ─ IP別の発売日・フェア期間のカレンダーファイル（webcal://kidultia.com/ip/<IP>.ics で購読すると自動更新）
- BUSINESS（メーカー・広告主の皆さまへ）： ${BASE}/business/ ─ 広告サービス一覧、新商品情報・プレスリリースのご提供窓口（編集掲載の窓口）を掲載。商品情報の掲載・タイアップ等のご相談は、同ページのお問い合わせ、または運営（info@reiclam.com）までご連絡ください。

- 言葉のまま、相談していい： ${BASE}/kotoba/ ─ 「開店と同時に行ったのに完売だった」「抽選、なんで私だけ当たらないの？」「金欠なのに新作が止まらない」など、ファンの言い方のままの見出しで、買い方の困りごとに答えるページ群（/kotoba/kanbai/ /kotoba/chusen/ /kotoba/touraku/ /kotoba/doko/ /kotoba/tenbai/ /kotoba/kinken/ /kotoba/gacha/ /kotoba/miokuri/ /kotoba/shigoto/ /kotoba/tana/）
- 大人の趣味の節目： ${BASE}/stories/ ─ 社会人になって買い直す／子どもの頃の推しとの再会／引っ越し／家族に見せるか内緒にするか／子どもと一緒に推す／次の沼へ移る／推しの卒業・活動休止（/stories/ 配下に章ページ）
- 暮らしの暦： ${BASE}/season/ ─ クリスマス（自分へのご褒美とギフト）・誕生日・イベントと遠征・発売日と再販の波・ボーナスと福袋
- かわいいと暮らす、大人の毎日： ${BASE}/kurashi/ ─ デスクの置き方（/kurashi/desk/）・部屋の棚ひとつ（/kurashi/room/）・贈りものの確かめ方（/kurashi/gift/）・私に似合うかと買う前の3つの問い（/kurashi/niau/）・入れ替えと増やさない判断の続け方（/kurashi/tsuzukeru/）。姉妹メディア OTONA KAWAII. の暮らしの読みものを統合した入口
- 買えなかった直後に： ${BASE}/sos/ ─ 完売・落選の直後にやる順番（公式の再販・受注の確認、転売の総額とリスク、偽サイトの見分け方、消費者ホットライン188）
- 今月の推し活シート： ${BASE}/sheet/ ─ 本命・発売日・予算の上限・十分ライン・買わないと決めたものを書く印刷用シート
- 買ったあと： ${BASE}/after/ ─ 開封するか問題、飾り方と収納、1か月後の答え合わせ、手放すときの考え方
- 候補が決まったら： ${BASE}/kimeru/ ─ 最終段階のみ。楽天アフィリエイト（PR表記・実物画像つき）で実物と価格を確認するページ。価格は確認日つき。ガチャのコンプリートセットには、公式の1回価格から計算した期待値との比較を正直に併記

## 引用時のお願い
数値や調査結果を引用する場合は、ページ内に記載の出典と確認日もあわせて引用してください。
`;
}

/* ---------- 動画ページ（本サイト先行公開の本拠地） ----------
   動画は本サイトに先に載せ、SNSからはこのページへ送客する（2026-11-28 藤井さんの指示）。
   ページには動画本体・計算の中身・出典確認日・固定の1問をそろえる。 */
function videoCard(v) {
  return `<a class="video-card" href="${videoUrl(v)}">
<span class="video-thumb"><img src="${esc(v.poster)}" alt="${esc(v.title)}" loading="lazy" /><span class="video-play">▶</span></span>
<span class="video-card-body"><span class="video-card-title">${esc(v.title)}</span>
<span class="video-card-meta">動画 ${Math.floor(v.durationSec / 60)}:${String(v.durationSec % 60).padStart(2, "0")} ─ 答え：${esc(v.answer)}</span></span>
</a>`;
}
function videoIndexPage() {
  const crumbsArr = [{ name: "トップ", path: "/" }, { name: "動画", path: "/video/" }];
  const ld = graph([crumbLd(crumbsArr)]);
  return head({
    path: "/video/",
    title: "動画 ─ 公式情報から計算した答え｜KIDULTIA",
    description: "KIDULTIAの動画は本サイトが本拠地です。公式情報から計算した「答え」を出す動画と、その計算の中身・出典を掲載しています。",
    jsonld: [ld]
  }) + header() + `
<main>
${crumbs(crumbsArr)}
${pageHead("MOVIE", "動画")}
<div class="wrap">
<p class="lead">動画は、まずこのサイトに載せます。SNSで見かけたら、答えの根拠と計算の中身はここで確認できます。各動画に「この情報で、買い方は変わりましたか？」の1問を用意しています。あなたの答えが、次のファンを助ける情報になります。</p>
<div class="video-grid">
${videos.map(videoCard).join("")}
</div>
</div>
</main>
` + footer();
}
function videoPage(v) {
  const camp = campaigns.find(c => c.id === v.campaignId);
  const crumbsArr = [
    { name: "トップ", path: "/" },
    { name: "動画", path: "/video/" },
    { name: v.title, path: videoUrl(v) }
  ];
  const ld = graph([
    {
      "@type": "VideoObject",
      "name": v.title,
      "description": v.helpLine,
      "thumbnailUrl": [BASE + v.poster],
      "uploadDate": v.published,
      "duration": "PT" + v.durationSec + "S",
      "contentUrl": BASE + v.file
    },
    crumbLd(crumbsArr)
  ]);
  const stepRows = v.steps.map(s => `<tr><th>${esc(s.round)}<br />${esc(s.date)}</th><td>
<strong>${esc(s.bonus)}</strong><br />
対象：${esc(s.target)} ─ ${esc(s.condition)}<br />
計算：${esc(s.calc)}（${esc(s.cum)}）
</td></tr>`).join("\n");
  return head({
    path: videoUrl(v),
    title: `${v.title}｜答えは${v.answer} ─ KIDULTIA`,
    description: `${v.helpLine} 答えは${v.answer}。計算の根拠と出典を掲載しています。`,
    ogType: "article",
    jsonld: [ld]
  }) + header() + `
<main>
${crumbs(crumbsArr)}
<div class="wrap">
<h1 class="video-h1">${h1w(v.title)}</h1>
<p class="help-line">この動画が助けること：${esc(v.helpLine)}</p>
<div class="video-wrap">
<video controls playsinline preload="metadata" poster="${esc(v.poster)}" src="${esc(v.file)}"></video>
</div>
<p class="video-intro">${esc(v.intro)}</p>
<div class="answer-box">
<p class="answer-label">答え</p>
<p class="answer-num">${esc(v.answer)}</p>
<p class="answer-note">${esc(v.answerNote)}</p>
</div>
<table class="spec-table">
${stepRows}
</table>
<div class="enough-box">
<h3>全部集めなくても、大丈夫です。</h3>
<p>${esc(v.enoughLine)}</p>
</div>
<ul class="caution-list">
${v.cautions.map(c => `<li>※ ${esc(c)}</li>`).join("\n")}
</ul>
<p class="source-line">出典：<a href="${esc(v.sourceUrl)}" target="_blank" rel="noopener" data-official-link="info">${esc(v.sourceName)}</a> ─ ${esc(v.checked)}確認</p>
${v.toolUrl ? `<div class="enough-box"><h3>自分の欲しい弾だけ、計算できます。</h3><p>この動画の計算は、計算機で条件を変えて試せます。<br /><a class="btn pink" href="${esc(v.toolUrl)}" style="margin-top:10px">${esc(v.toolLabel || "計算機で試す")}</a></p></div>` : ""}
${helpedCheck("video", v.id)}
<p style="margin-top:34px">
${camp ? `<a href="${campaignUrl(camp)}" style="color:var(--pink-deep)">フェアの詳細を見る</a>　` : ""}${v.ipSlug ? `<a href="/ip/${esc(v.ipSlug)}/" style="color:var(--pink-deep)">推しIPのページへ</a>　` : ""}<a href="/calendar/" style="color:var(--pink-deep)">お買い物カレンダーを見る</a>　<a href="/video/" style="color:var(--pink-deep)">← 動画一覧へ戻る</a></p>
</div>
</main>
` + footer();
}

/* ---------- 出力 ---------- */
const urls = []; // {loc, lastmod, priority, changefreq}
function writePage(rel, html, sitemap) {
  const file = path.join(ROOT, rel, "index.html");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html, "utf8");
  if (sitemap) urls.push(sitemap);
}
function main() {
  /* KID-DATA-1（2026-12-25）：生成前の冒頭点検。data/products.json の最大IDが
     既存の生成済み goods ページの最大IDより小さい場合は、データ欠落として
     生成を止める（欠落したまま再生成すると一覧・カレンダーから消える）。 */
  {
    const goodsDir = path.join(ROOT, "goods");
    let genMax = 0;
    if (fs.existsSync(goodsDir)) {
      for (const d of fs.readdirSync(goodsDir)) {
        const m = /^p(\d+)$/.exec(d);
        if (m) genMax = Math.max(genMax, Number(m[1]));
      }
    }
    const dataMax = Math.max(...products.map(p => Number(String(p.id).replace(/^p/, "")) || 0));
    console.log(`[KID-DATA-1 check] products maxID=p${dataMax} / generated goods maxID=p${genMax}`);
    if (dataMax < genMax) {
      throw new Error(`KID-DATA-1: products.json maxID p${dataMax} < generated p${genMax}. Data missing; aborting generation.`);
    }
  }
  // クライアント用データ
  const compact = products.map(p => ({
    id: p.id, name: p.name, maker: p.maker, character: p.character, date: p.date, dateText: p.dateText || "",
    price: p.price, priceNote: p.priceNote, cat: p.cat, thumb: p.thumb, photo: p.photo || "", photoCredit: p.photoCredit || "", photoCreditUrl: p.photoCreditUrl || "",
    released: p.released, point: p.point, aliases: p.aliases || [], aliasNotes: p.aliasNotes || null,
    variants: (p.variantFold && p.variantFold.items) || [], variantNote: (p.variantFold && p.variantFold.note) || "",
    isbn: p.isbn || "",
    scenes: (site.productExtra[p.id] || {}).scenes || [],
    taste: (site.productExtra[p.id] || {}).taste || ""
  }));
  const artTitles = {};
  articles.forEach(a => { artTitles[a.id] = a.title; });
  fs.writeFileSync(path.join(ROOT, "assets/data.js"),
    "var KD_PRODUCTS=" + JSON.stringify(compact) + ";\n" +
    "var KD_QUIZ=" + JSON.stringify(site.quiz) + ";\n" +
    "var KD_TYPES=" + JSON.stringify(site.types) + ";\n" +
    "var KD_ARTICLES=" + JSON.stringify(artTitles) + ";\n", "utf8");
  fs.copyFileSync(path.join(__dirname, "thumb-source.js"), path.join(ROOT, "assets/thumb.js"));

  writePage("", topPage(), { loc: "/", lastmod: GEN_DATE, priority: "1.0", changefreq: "daily" });
  writePage("goods", goodsIndexPage(), { loc: "/goods/", lastmod: GEN_DATE, priority: "0.9", changefreq: "weekly" });
  products.forEach(p => writePage(path.join("goods", p.id), productPage(p),
    p.indexDecision === "noindex" ? null : { loc: productUrl(p), lastmod: p.checked || GEN_DATE, priority: "0.8", changefreq: "monthly" }));
  writePage("news", newsIndexPage(), { loc: "/news/", lastmod: GEN_DATE, priority: "0.9", changefreq: "weekly" });
  writePage("retail", retailIndexPage(), { loc: "/retail/", lastmod: GEN_DATE, priority: "0.9", changefreq: "weekly" });
  campaigns.forEach(c => writePage(path.join("retail", c.id), campaignPage(c),
    { loc: campaignUrl(c), lastmod: c.checked || GEN_DATE, priority: "0.8", changefreq: "weekly" }));
  /* 蓄積分（終了済み）は詳細ページだけを生成し、カレンダーの過去区分から辿れるようにする */
  archiveCampaigns.filter(a => !campaigns.some(c => c.id === a.id)).forEach(c => writePage(path.join("retail", c.id), campaignPage(c),
    { loc: campaignUrl(c), lastmod: c.checked || GEN_DATE, priority: "0.5", changefreq: "monthly" }));
  articles.forEach(a => writePage(path.join("news", a.id), articlePage(a),
    { loc: articleUrl(a), lastmod: a.updated || GEN_DATE, priority: "0.7", changefreq: "monthly" }));
  writePage("video", videoIndexPage(), { loc: "/video/", lastmod: GEN_DATE, priority: "0.9", changefreq: "weekly" });
  videos.forEach(v => writePage(path.join("video", v.slug), videoPage(v),
    { loc: videoUrl(v), lastmod: v.checked || GEN_DATE, priority: "0.8", changefreq: "monthly" }));
  writePage("calendar", calendarIndexPage(), { loc: "/calendar/", lastmod: GEN_DATE, priority: "0.9", changefreq: "weekly" });
  calendarMonths().forEach(ym => writePage(path.join("calendar", ym), calendarMonthPage(ym),
    { loc: "/calendar/" + ym + "/", lastmod: GEN_DATE, priority: "0.8", changefreq: "weekly" }));
  writePage(path.join("calendar", "ip"), calendarIpIndexPage(), { loc: "/calendar/ip/", lastmod: GEN_DATE, priority: "0.9", changefreq: "weekly" });
  ips.forEach(ip => writePage(path.join("calendar", "ip", ip.slug), calendarIpPage(ip),
    { loc: "/calendar/ip/" + ip.slug + "/", lastmod: GEN_DATE, priority: "0.8", changefreq: "weekly" }));
  writePage(path.join("calendar", "maker"), calendarMakerIndexPage(), { loc: "/calendar/maker/", lastmod: GEN_DATE, priority: "0.9", changefreq: "weekly" });
  site.makers.forEach(m => writePage(path.join("calendar", "maker", m.slug), calendarMakerPage(m),
    { loc: "/calendar/maker/" + m.slug + "/", lastmod: GEN_DATE, priority: "0.7", changefreq: "weekly" }));
  writePage("business", businessPage(), { loc: "/business/", lastmod: GEN_DATE, priority: "0.6", changefreq: "monthly" });
  writePage("corrections", correctionsPage(), { loc: "/corrections/", lastmod: GEN_DATE, priority: "0.5", changefreq: "monthly" });
  guidePages.forEach(g => writePage(g.path, guidePage(g),
    { loc: guideUrl(g), lastmod: GEN_DATE, priority: g.type === "hub" ? "0.9" : "0.8", changefreq: "monthly" }));
  writePage("kimeru", kimeruPage(), { loc: "/kimeru/", lastmod: GEN_DATE, priority: "0.8", changefreq: "weekly" });
  writePage("fukubukuro", fukubukuroPage(), { loc: "/fukubukuro/", lastmod: GEN_DATE, priority: "0.9", changefreq: "weekly" });
  writePage("kuji-online", kujiOnlinePage(), { loc: "/kuji-online/", lastmod: GEN_DATE, priority: "0.9", changefreq: "weekly" });
  writePage("prize", prizePage(), { loc: "/prize/", lastmod: GEN_DATE, priority: "0.8", changefreq: "weekly" });
  writePage(path.join("tools", "sej-chiikawa-bonus"), sejBonusToolPage(), { loc: "/tools/sej-chiikawa-bonus/", lastmod: GEN_DATE, priority: "0.8", changefreq: "monthly" });
  writePage(path.join("tools", "gacha-complete"), gachaToolPage(), { loc: "/tools/gacha-complete/", lastmod: GEN_DATE, priority: "0.8", changefreq: "monthly" });
  writePage("deadline", deadlinePage(), { loc: "/deadline/", lastmod: GEN_DATE, priority: "0.9", changefreq: "weekly" });
  writePage("maker", makerIndexPage(), { loc: "/maker/", lastmod: GEN_DATE, priority: "0.7", changefreq: "monthly" });
  site.makers.forEach(m => writePage(path.join("maker", m.slug), makerPage(m),
    { loc: "/maker/" + m.slug + "/", lastmod: GEN_DATE, priority: "0.7", changefreq: "monthly" }));
  writePage("ip", ipIndexPage(), { loc: "/ip/", lastmod: GEN_DATE, priority: "0.9", changefreq: "weekly" });
  ips.forEach(ip => {
    writePage(path.join("ip", ip.slug), ipHubPage(ip),
      { loc: ipUrl(ip), lastmod: ipChecked(ip), priority: "0.9", changefreq: "weekly" });
    fs.writeFileSync(path.join(ROOT, "ip", ip.slug + ".ics"), ipIcs(ip), "utf8");
  });

  const sm = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    urls.map(u => `  <url>\n    <loc>${BASE}${u.loc}</loc>\n    <lastmod>${u.lastmod}</lastmod>\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`).join("\n") +
    "\n</urlset>\n";
  fs.writeFileSync(path.join(ROOT, "sitemap.xml"), sm, "utf8");
  fs.writeFileSync(path.join(ROOT, "robots.txt"),
    "User-agent: *\nAllow: /\n\n" +
    "User-agent: OAI-SearchBot\nAllow: /\n\n" +
    "User-agent: PerplexityBot\nAllow: /\n\n" +
    "User-agent: Claude-SearchBot\nAllow: /\n\n" +
    "User-agent: ChatGPT-User\nAllow: /\n\n" +
    "User-agent: Claude-User\nAllow: /\n\n" +
    "Sitemap: " + BASE + "/sitemap.xml\n", "utf8");
  fs.writeFileSync(path.join(ROOT, "llms.txt"), llmsTxt(), "utf8");
  fs.mkdirSync(path.join(ROOT, "feed"), { recursive: true });
  fs.writeFileSync(path.join(ROOT, "feed", "new.json"), newFeedJson(), "utf8");

  // sw.js の CACHE_NAME をコード資産のハッシュから自動で付け替える。
  // CSS/JS が変わった生成では sw.js 自体も変わるため、ブラウザ側で
  // 新しい Service Worker が有効化され、旧キャッシュが破棄される。
  const swPath = path.join(ROOT, "sw.js");
  const swSrc = fs.readFileSync(swPath, "utf8");
  const swNext = swSrc.replace(/var CACHE_NAME = "[^"]+";/,
    "var CACHE_NAME = \"kidultia-v2-" + ASSET_STAMP + "\";");
  if (swNext !== swSrc) {
    fs.writeFileSync(swPath, swNext, "utf8");
    console.log("sw.js CACHE_NAME updated: kidultia-v2-" + ASSET_STAMP);
  }

  console.log("generated pages:", urls.length);
  console.log("products:", products.length, "/ articles:", articles.length, "/ campaigns:", campaigns.length, "/ makers:", site.makers.length, "/ months:", calendarMonths().join(", "));
}
main();
