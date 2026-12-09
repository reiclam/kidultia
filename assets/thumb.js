/* ============================================================
KIDULTIA サムネイル生成（サーバー生成／クライアント共通）
------------------------------------------------------------
商品ビジュアルは、メーカー公式画像の使用許諾を申請中のため、
イラストではなくタイポグラフィによる仮表示プレートにする。

thumbType(item)
  item : 商品オブジェクト { id, maker, cat, character, name }
  メーカー英字名を Playfair Display の大きなタイポグラフィで
  見せる、雑誌の表紙のような意図のあるデザイン。
  「公式画像 許諾申請中」の一文を小さく添える。
  商品に photo フィールドがある場合は呼び出し側が写真を優先する
  （thumbOrPhoto / productVisual / site.js の thumb が担当）。

thumbSVG(key, label, seed)
  写真のない記事などのための汎用フォールバック。
  こちらもイラストは描かず、ワードマークのプレートを返す。
※実在キャラクターの模倣や、実物写真に見せかける表現はしない。
============================================================ */

/* メーカー英字表記（公式の英字表記・一般的なローマ字表記に基づく） */
var MAKER_EN = {
  "株式会社リーメント": "RE-MENT",
  "ベネリック株式会社（どんぐり共和国）": "BENELIC",
  "BANDAI SPIRITS": "BANDAI SPIRITS",
  "株式会社スモール・プラネット": "SMALL PLANET",
  "株式会社ポケモン（ポケモンセンター）": "POKEMON CENTER",
  "株式会社キデイランド（スヌーピータウンショップ）": "KIDDY LAND",
  "株式会社ビー・エヌ（サンエックス公式サイトにて発表）": "BN",
  "株式会社エポック社": "EPOCH",
  "株式会社バンダイ（ガシャポン）": "BANDAI GASHAPON",
  "株式会社サンリオ": "SANRIO",
  "サンスター文具株式会社": "SUN-STAR",
  "株式会社カミオジャパン": "KAMIO JAPAN",
  "株式会社ドリームズ": "DREAMS",
  "サンエックス株式会社": "SAN-X",
  "株式会社クーリア": "QLIA",
  "株式会社タカラトミーアーツ": "TAKARA TOMY A.R.T.S",
  "株式会社ケンエレファント": "KENELEPHANT",
  "スケーター株式会社": "SKATER",
  "株式会社ティーズファクトリー": "T'S FACTORY",
  "株式会社マリモクラフト": "MARIMO CRAFT",
  "株式会社エンスカイ": "ENSKY",
  "株式会社ハシートップイン": "HASHY TOPIN",
  "株式会社ショウワノート": "SHOWA NOTE"
};
/* カテゴリ英字表記 */
var CAT_EN = {
  "バッグ・ポーチ": "BAG & POUCH",
  "キッチン・ダイニング": "KITCHEN & DINING",
  "文具": "STATIONERY",
  "インテリア": "INTERIOR",
  "ファッション小物": "FASHION GOODS",
  "ぬいぐるみ・マスコット": "PLUSH & MASCOT",
  "バス・ビューティー": "BATH & BEAUTY",
  "その他": "SELECTED GOODS"
};
/* 背景トーン（クリーム〜グレージュ系。色数は絞り、種で微妙に変える） */
var TYPE_TONES = [
  ["#F7F2E9", "#EEE4D3"],
  ["#F2EDE3", "#E6DCC9"],
  ["#F5EDE7", "#EBDACE"],
  ["#EDEBE3", "#DFDACB"],
  ["#F4EEE1", "#E9DFC6"]
];
var TYPE_INK = "#463B31";
var TYPE_ACCENT = "#A96F7E";
var SERIF = "'Playfair Display',serif";
var MINCHO = "'Shippori Mincho B1',serif";
var GOTHIC = "'Zen Kaku Gothic New',sans-serif";

function kdHash(s) {
  s = String(s == null ? "" : s);
  var h = 2166136261;
  for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function kdEsc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}
function kdNum(v) { return Math.round(v * 10) / 10; }
/* テキストが幅に収まらない見込みなら textLength で詰める */
function kdFit(text, fs, maxW, charW) {
  var est = String(text).length * fs * (charW || 0.62);
  return est > maxW ? ' textLength="' + maxW + '" lengthAdjust="spacingAndGlyphs"' : "";
}
/* 英字メーカー名を1〜2行に組む */
function kdMakerLines(en) {
  var len = en.length;
  if (len <= 11) return { lines: [en], fs: 62 };
  if (len <= 17) return { lines: [en], fs: 49 };
  var words = en.split(" ");
  if (words.length < 2) return { lines: [en], fs: 40 };
  var best = null;
  for (var i = 1; i < words.length; i++) {
    var a = words.slice(0, i).join(" "), b = words.slice(i).join(" ");
    var score = Math.abs(a.length - b.length);
    if (!best || score < best.score) best = { lines: [a, b], score: score };
  }
  var maxLen = Math.max(best.lines[0].length, best.lines[1].length);
  best.fs = maxLen <= 12 ? 46 : maxLen <= 16 ? 40 : 34;
  return best;
}

function thumbType(item) {
  item = item || {};
  var seed = (item.id || "") + "|" + (item.maker || "") + "|" + (item.cat || "");
  var tone = TYPE_TONES[kdHash(seed) % TYPE_TONES.length];
  var bg = tone[0], panel = tone[1], ink = TYPE_INK;
  var uid = (kdHash(seed) % 1679616).toString(36);
  var gid = "pg" + uid;

  var makerEn = MAKER_EN[item.maker] || "";
  var mainSvg, ghost;
  if (makerEn) {
    var ml = kdMakerLines(makerEn);
    ghost = makerEn.charAt(0);
    if (ml.lines.length === 1) {
      mainSvg = '<text x="200" y="152" text-anchor="middle" font-family="' + SERIF + '" font-weight="600" font-size="' + ml.fs + '" letter-spacing="1" fill="' + ink + '"' + kdFit(ml.lines[0], ml.fs, 322) + '>' + kdEsc(ml.lines[0]) + '</text>';
    } else {
      mainSvg = ml.lines.map(function (ln, i) {
        return '<text x="200" y="' + (i === 0 ? 126 : 172) + '" text-anchor="middle" font-family="' + SERIF + '" font-weight="600" font-size="' + ml.fs + '" letter-spacing="1" fill="' + ink + '"' + kdFit(ln, ml.fs, 322) + '>' + kdEsc(ln) + '</text>';
      }).join("");
    }
  } else {
    /* 英字表記が未登録のメーカーは、和字の明朝で組む（タイポグラフィとして成立させる） */
    var jp = String(item.maker || "KIDULTIA").replace(/株式会社|有限会社/g, "").replace(/（.*?）/g, "");
    ghost = "";
    var jfs = jp.length <= 5 ? 54 : jp.length <= 8 ? 42 : 32;
    mainSvg = '<text x="200" y="150" text-anchor="middle" font-family="' + MINCHO + '" font-weight="700" font-size="' + jfs + '" letter-spacing="2" fill="' + ink + '"' + kdFit(jp, jfs, 318, 1.02) + '>' + kdEsc(jp) + '</text>';
    ml = { lines: [jp] };
  }
  var twoLines = ml.lines.length > 1;
  var catEn = CAT_EN[item.cat] || "SELECTED GOODS";
  var catY = twoLines ? 204 : 192;
  var charY = catY + 22;

  var s = '<svg viewBox="0 0 400 300" role="img" aria-label="' + kdEsc((item.name || "商品") + "（公式画像 許諾申請中）") + '" preserveAspectRatio="xMidYMid slice" style="width:100%;height:100%;display:block">'
    + '<defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="0.35" y2="1"><stop offset="0" stop-color="' + bg + '"/><stop offset="1" stop-color="' + panel + '"/></linearGradient></defs>'
    + '<rect width="400" height="300" fill="url(#' + gid + ')"/>'
    + (ghost ? '<text x="322" y="246" text-anchor="middle" font-family="' + SERIF + '" font-weight="600" font-size="235" fill="' + ink + '" opacity="0.055">' + kdEsc(ghost) + '</text>' : "")
    + '<rect x="13" y="13" width="374" height="274" fill="none" stroke="' + ink + '" stroke-opacity="0.5" stroke-width="1.4"/>'
    + '<rect x="19" y="19" width="362" height="262" fill="none" stroke="' + ink + '" stroke-opacity="0.22" stroke-width="0.8"/>'
    /* 上部キッカー：誌名＋罫 */
    + '<line x1="58" y1="53" x2="138" y2="53" stroke="' + ink + '" stroke-opacity="0.32" stroke-width="1"/>'
    + '<line x1="262" y1="53" x2="342" y2="53" stroke="' + ink + '" stroke-opacity="0.32" stroke-width="1"/>'
    + '<text x="200" y="58" text-anchor="middle" font-family="' + SERIF + '" font-weight="600" font-size="13" letter-spacing="7" fill="' + ink + '" fill-opacity="0.8">KIDULTIA</text>'
    + '<line x1="184" y1="72" x2="216" y2="72" stroke="' + TYPE_ACCENT + '" stroke-width="2.4"/>'
    /* 主役：メーカー名タイポグラフィ */
    + mainSvg
    /* カテゴリ（英字＋キャラクター名） */
    + '<text x="200" y="' + catY + '" text-anchor="middle" font-family="' + SERIF + '" font-weight="500" font-size="13.5" letter-spacing="4" fill="' + ink + '" fill-opacity="0.78">' + kdEsc(catEn) + '</text>'
    + (item.character ? '<text x="200" y="' + charY + '" text-anchor="middle" font-family="' + GOTHIC + '" font-size="12" letter-spacing="1" fill="' + ink + '" fill-opacity="0.62"' + kdFit(item.character, 12, 300, 1.0) + '>' + kdEsc(item.character) + '</text>' : "")
    /* 下部：許諾申請中の表示 */
    + '<text x="200" y="242" text-anchor="middle" font-family="' + SERIF + '" font-size="8.5" letter-spacing="2.6" fill="' + ink + '" fill-opacity="0.55">OFFICIAL IMAGE — PENDING PERMISSION</text>'
    + '<text x="200" y="264" text-anchor="middle" font-family="' + GOTHIC + '" font-weight="500" font-size="15" letter-spacing="3" fill="' + ink + '" fill-opacity="0.9">公式画像 許諾申請中</text>'
    + '</svg>';
  return s;
}

/* 小売店名の英字表記（公式の英字表記・一般的なローマ字表記に基づく） */
var RETAILER_EN = {
  "アニメイト": "ANIMATE",
  "ロフト": "LOFT",
  "ハンズ": "HANDS",
  "ドン・キホーテ": "DON QUIJOTE",
  "ヴィレッジヴァンガード": "VILLAGE VANGUARD",
  "キデイランド": "KIDDY LAND",
  "どんぐり共和国": "DONGURI REPUBLIC",
  "サンリオショップ": "SANRIO",
  "ポケモンセンター": "POKEMON CENTER",
  "ポケモンセンターオンライン": "POKEMON CENTER",
  "PLAZA": "PLAZA",
  "3COINS": "3COINS",
  "サンキューマート": "THANK YOU MART",
  "イオン": "AEON",
  "セリア": "SERIA",
  "ダイソー": "DAISO",
  "ガシャポンバンダイオフィシャルショップ": "GASHAPON",
  "タワーレコード": "TOWER RECORDS"
};
/* キャンペーン種別の英字表記 */
var CAMPAIGN_TYPE_EN = {
  "フェア": "FAIR",
  "セール": "SALE",
  "コーナー展開": "POP-UP CORNER",
  "ノベルティ・特典": "NOVELTY & GIFT",
  "その他": "RETAIL NEWS"
};

/* 小売店キャンペーン用プレート。
   小売店のロゴ・店舗写真は権利未確認のため使わず、商品プレートと
   同じタイポグラフィ方式で小売店名を見せる。
   c : キャンペーンオブジェクト { id, retailer, type, characters } */
function thumbRetail(c, plainCredit) {
  c = c || {};
  if (c.photo) return '<img src="/' + c.photo + '" alt="" loading="lazy" />' + (c.photoCredit ? '<span class="img-credit">' + (!plainCredit && c.photoCreditUrl ? '<a href="' + c.photoCreditUrl + '" target="_blank" rel="noopener">' + c.photoCredit + '</a>' : c.photoCredit) + '</span>' : '');
  var seed = (c.id || "") + "|" + (c.retailer || "") + "|retail";
  var tone = TYPE_TONES[kdHash(seed) % TYPE_TONES.length];
  var bg = tone[0], panel = tone[1], ink = TYPE_INK;
  var uid = (kdHash(seed) % 1679616).toString(36);
  var gid = "rg" + uid;

  var retailerEn = RETAILER_EN[c.retailer] || "";
  var mainSvg, ghost;
  if (retailerEn) {
    var ml = kdMakerLines(retailerEn);
    ghost = retailerEn.charAt(0);
    if (ml.lines.length === 1) {
      mainSvg = '<text x="200" y="152" text-anchor="middle" font-family="' + SERIF + '" font-weight="600" font-size="' + ml.fs + '" letter-spacing="1" fill="' + ink + '"' + kdFit(ml.lines[0], ml.fs, 322) + '>' + kdEsc(ml.lines[0]) + '</text>';
    } else {
      mainSvg = ml.lines.map(function (ln, i) {
        return '<text x="200" y="' + (i === 0 ? 126 : 172) + '" text-anchor="middle" font-family="' + SERIF + '" font-weight="600" font-size="' + ml.fs + '" letter-spacing="1" fill="' + ink + '"' + kdFit(ln, ml.fs, 322) + '>' + kdEsc(ln) + '</text>';
      }).join("");
    }
  } else {
    var jp = String(c.retailer || "RETAIL").replace(/株式会社|有限会社/g, "").replace(/（.*?）/g, "");
    ghost = "";
    var jfs = jp.length <= 5 ? 54 : jp.length <= 8 ? 42 : 32;
    mainSvg = '<text x="200" y="150" text-anchor="middle" font-family="' + MINCHO + '" font-weight="700" font-size="' + jfs + '" letter-spacing="2" fill="' + ink + '"' + kdFit(jp, jfs, 318, 1.02) + '>' + kdEsc(jp) + '</text>';
    ml = { lines: [jp] };
  }
  var twoLines = ml.lines.length > 1;
  var typeEn = CAMPAIGN_TYPE_EN[c.type] || "RETAIL NEWS";
  var typeY = twoLines ? 204 : 192;
  var charY = typeY + 22;
  var charShort = c.characters ? String(c.characters).split("、")[0] : "";

  var s = '<svg viewBox="0 0 400 300" role="img" aria-label="' + kdEsc((c.retailer || "小売店") + "のキャンペーン") + '" preserveAspectRatio="xMidYMid slice" style="width:100%;height:100%;display:block">'
    + '<defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="0.35" y2="1"><stop offset="0" stop-color="' + bg + '"/><stop offset="1" stop-color="' + panel + '"/></linearGradient></defs>'
    + '<rect width="400" height="300" fill="url(#' + gid + ')"/>'
    + (ghost ? '<text x="322" y="246" text-anchor="middle" font-family="' + SERIF + '" font-weight="600" font-size="235" fill="' + ink + '" opacity="0.055">' + kdEsc(ghost) + '</text>' : "")
    + '<rect x="13" y="13" width="374" height="274" fill="none" stroke="' + ink + '" stroke-opacity="0.5" stroke-width="1.4"/>'
    + '<rect x="19" y="19" width="362" height="262" fill="none" stroke="' + ink + '" stroke-opacity="0.22" stroke-width="0.8"/>'
    + '<line x1="58" y1="53" x2="138" y2="53" stroke="' + ink + '" stroke-opacity="0.32" stroke-width="1"/>'
    + '<line x1="262" y1="53" x2="342" y2="53" stroke="' + ink + '" stroke-opacity="0.32" stroke-width="1"/>'
    + '<text x="200" y="58" text-anchor="middle" font-family="' + SERIF + '" font-weight="600" font-size="13" letter-spacing="7" fill="' + ink + '" fill-opacity="0.8">KIDULTIA</text>'
    + '<line x1="184" y1="72" x2="216" y2="72" stroke="' + TYPE_ACCENT + '" stroke-width="2.4"/>'
    + mainSvg
    + '<text x="200" y="' + typeY + '" text-anchor="middle" font-family="' + SERIF + '" font-weight="500" font-size="13.5" letter-spacing="4" fill="' + ink + '" fill-opacity="0.78">' + kdEsc(typeEn) + '</text>'
    + (charShort ? '<text x="200" y="' + charY + '" text-anchor="middle" font-family="' + GOTHIC + '" font-size="12" letter-spacing="1" fill="' + ink + '" fill-opacity="0.62"' + kdFit(charShort, 12, 300, 1.0) + '>' + kdEsc(charShort) + '</text>' : "")
    + '<text x="200" y="242" text-anchor="middle" font-family="' + SERIF + '" font-size="8.5" letter-spacing="2.6" fill="' + ink + '" fill-opacity="0.55">RETAIL CAMPAIGN — OFFICIAL INFO</text>'
    + '<text x="200" y="264" text-anchor="middle" font-family="' + GOTHIC + '" font-weight="500" font-size="15" letter-spacing="3" fill="' + ink + '" fill-opacity="0.9">小売店キャンペーン情報</text>'
    + '</svg>';
  return s;
}

/* 写真のない記事などのための汎用フォールバック（イラストは描かない） */
function thumbSVG(key, label, seed) {
  var tone = TYPE_TONES[kdHash(seed || label || key || "kd") % TYPE_TONES.length];
  var ink = TYPE_INK;
  return '<svg viewBox="0 0 400 300" role="img" aria-label="' + kdEsc(label || "KIDULTIA") + '" preserveAspectRatio="xMidYMid slice" style="width:100%;height:100%;display:block">'
    + '<rect width="400" height="300" fill="' + tone[0] + '"/>'
    + '<rect x="13" y="13" width="374" height="274" fill="none" stroke="' + ink + '" stroke-opacity="0.5" stroke-width="1.4"/>'
    + '<rect x="19" y="19" width="362" height="262" fill="none" stroke="' + ink + '" stroke-opacity="0.22" stroke-width="0.8"/>'
    + '<text x="200" y="146" text-anchor="middle" font-family="' + SERIF + '" font-weight="600" font-size="52" letter-spacing="2" fill="' + ink + '">KIDULTIA.</text>'
    + '<line x1="184" y1="166" x2="216" y2="166" stroke="' + TYPE_ACCENT + '" stroke-width="2.4"/>'
    + '<text x="200" y="192" text-anchor="middle" font-family="' + SERIF + '" font-size="11" letter-spacing="5" fill="' + ink + '" fill-opacity="0.7">EDITORIAL</text>'
    + '</svg>';
}
