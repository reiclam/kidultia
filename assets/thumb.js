/* ============================================================
KIDULTIA サムネイル生成（サーバー生成／クライアント共通）
------------------------------------------------------------
商品ビジュアルは、メーカー公式画像の使用許諾を申請中のため、
イラストではなくタイポグラフィによる仮表示プレートにする。

様式はブランドデザイン規定 v1「おもちゃ箱」に統一する：
カプセル原色のベタ塗り地＋ゴシックのタイポグラフィ＋太い黒枠＋
斜めの色帯＋黒帯。グラデーション・ベージュ・明朝は使わない。

thumbType(item)
  item : 商品オブジェクト { id, maker, cat, character, name }
  メーカー英字名をゴシックの大きなタイポグラフィで見せる。
  下部の黒帯に「公式画像 許諾申請中」を白のゴシックで置く。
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
/* おもちゃ箱プレートのパレット（規定 §2 のカプセル色のみ。地色は種で選ぶ） */
var PLATE_FIELDS = ["#FFCF00", "#00A0E9", "#FF5FA2", "#00B16A", "#E60012"];
var PLATE_INK = "#111111";
/* 太い黒枠（写真の黒枠＋ハードシャドウの見せ方に揃える） */
var PLATE_FRAME = '<rect x="8" y="8" width="384" height="284" fill="none" stroke="#111111" stroke-width="6"/>';
var GOTHIC = "'Hiragino Kaku Gothic ProN','Hiragino Sans','Noto Sans JP','Zen Kaku Gothic New',sans-serif";

/* 種からプレートの地色と文字色を決める（赤地のときだけ文字は白） */
function kdPlate(seed) {
  var field = PLATE_FIELDS[kdHash(seed) % PLATE_FIELDS.length];
  return { field: field, ink: field === "#E60012" ? "#FFFFFF" : PLATE_INK };
}
/* 斜めの色帯：右上の角に、パレットで次の色を斜めに通す */
function kdSlash(field) {
  var next = PLATE_FIELDS[(PLATE_FIELDS.indexOf(field) + 1) % PLATE_FIELDS.length];
  return '<polygon points="258,-5 332,-5 405,68 405,142" fill="' + next + '"/>';
}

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
/* 英字メーカー名を1〜2行に組む（ゴシック太字の幅に合わせたサイズ） */
function kdMakerLines(en) {
  var len = en.length;
  if (len <= 11) return { lines: [en], fs: 56 };
  if (len <= 17) return { lines: [en], fs: 46 };
  var words = en.split(" ");
  if (words.length < 2) return { lines: [en], fs: 38 };
  var best = null;
  for (var i = 1; i < words.length; i++) {
    var a = words.slice(0, i).join(" "), b = words.slice(i).join(" ");
    var score = Math.abs(a.length - b.length);
    if (!best || score < best.score) best = { lines: [a, b], score: score };
  }
  var maxLen = Math.max(best.lines[0].length, best.lines[1].length);
  best.fs = maxLen <= 12 ? 44 : maxLen <= 16 ? 38 : 32;
  return best;
}

function thumbType(item) {
  item = item || {};
  var seed = (item.id || "") + "|" + (item.maker || "") + "|" + (item.cat || "");
  var plate = kdPlate(seed);
  var field = plate.field, ink = plate.ink;

  var makerEn = MAKER_EN[item.maker] || "";
  var mainSvg, ghost;
  if (makerEn) {
    var ml = kdMakerLines(makerEn);
    ghost = makerEn.charAt(0);
    if (ml.lines.length === 1) {
      mainSvg = '<text x="200" y="148" text-anchor="middle" font-family="' + GOTHIC + '" font-weight="800" font-size="' + ml.fs + '" letter-spacing="1" fill="' + ink + '"' + kdFit(ml.lines[0], ml.fs, 330, 0.68) + '>' + kdEsc(ml.lines[0]) + '</text>';
    } else {
      mainSvg = ml.lines.map(function (ln, i) {
        return '<text x="200" y="' + (i === 0 ? 120 : 166) + '" text-anchor="middle" font-family="' + GOTHIC + '" font-weight="800" font-size="' + ml.fs + '" letter-spacing="1" fill="' + ink + '"' + kdFit(ln, ml.fs, 330, 0.68) + '>' + kdEsc(ln) + '</text>';
      }).join("");
    }
  } else {
    /* 英字表記が未登録のメーカーは、和字のゴシックで組む（タイポグラフィとして成立させる） */
    var jp = String(item.maker || "KIDULTIA").replace(/株式会社|有限会社/g, "").replace(/（.*?）/g, "");
    ghost = "";
    var jfs = jp.length <= 5 ? 54 : jp.length <= 8 ? 42 : 32;
    mainSvg = '<text x="200" y="148" text-anchor="middle" font-family="' + GOTHIC + '" font-weight="800" font-size="' + jfs + '" letter-spacing="2" fill="' + ink + '"' + kdFit(jp, jfs, 322, 1.02) + '>' + kdEsc(jp) + '</text>';
    ml = { lines: [jp] };
  }
  var twoLines = ml.lines.length > 1;
  var catEn = CAT_EN[item.cat] || "SELECTED GOODS";
  var catY = twoLines ? 198 : 190;
  var charY = catY + 22;

  var s = '<svg viewBox="0 0 400 300" role="img" aria-label="' + kdEsc((item.name || "商品") + "（公式画像 許諾申請中）") + '" preserveAspectRatio="xMidYMid slice" style="width:100%;height:100%;display:block">'
    + '<rect width="400" height="300" fill="' + field + '"/>'
    + kdSlash(field)
    + (ghost ? '<text x="330" y="240" text-anchor="middle" font-family="' + GOTHIC + '" font-weight="800" font-size="220" fill="' + ink + '" opacity="0.07">' + kdEsc(ghost) + '</text>' : "")
    /* 下部：黒帯（枠より先に置き、枠の線が帯の上でも途切れないようにする） */
    + '<rect x="0" y="240" width="400" height="60" fill="#111111"/>'
    + PLATE_FRAME
    /* 上部キッカー：誌名＋太い下線 */
    + '<text x="200" y="58" text-anchor="middle" font-family="' + GOTHIC + '" font-weight="800" font-size="14" letter-spacing="6" fill="' + ink + '">KIDULTIA.</text>'
    + '<rect x="174" y="70" width="52" height="6" fill="' + ink + '"/>'
    /* 主役：メーカー名タイポグラフィ */
    + mainSvg
    /* カテゴリ（英字＋キャラクター名） */
    + '<text x="200" y="' + catY + '" text-anchor="middle" font-family="' + GOTHIC + '" font-weight="700" font-size="13" letter-spacing="4" fill="' + ink + '" fill-opacity="0.8">' + kdEsc(catEn) + '</text>'
    + (item.character ? '<text x="200" y="' + charY + '" text-anchor="middle" font-family="' + GOTHIC + '" font-weight="700" font-size="12" letter-spacing="1" fill="' + ink + '" fill-opacity="0.65"' + kdFit(item.character, 12, 300, 1.0) + '>' + kdEsc(item.character) + '</text>' : "")
    /* 黒帯の中：許諾申請中の表示（16/10枠で上下が切り取られても読める位置に置く） */
    + '<text x="200" y="272" text-anchor="middle" font-family="' + GOTHIC + '" font-weight="700" font-size="16" letter-spacing="4" fill="#FFFFFF">公式画像 許諾申請中</text>'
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
  var plate = kdPlate(seed);
  var field = plate.field, ink = plate.ink;

  var retailerEn = RETAILER_EN[c.retailer] || "";
  var mainSvg, ghost;
  if (retailerEn) {
    var ml = kdMakerLines(retailerEn);
    ghost = retailerEn.charAt(0);
    if (ml.lines.length === 1) {
      mainSvg = '<text x="200" y="148" text-anchor="middle" font-family="' + GOTHIC + '" font-weight="800" font-size="' + ml.fs + '" letter-spacing="1" fill="' + ink + '"' + kdFit(ml.lines[0], ml.fs, 330, 0.68) + '>' + kdEsc(ml.lines[0]) + '</text>';
    } else {
      mainSvg = ml.lines.map(function (ln, i) {
        return '<text x="200" y="' + (i === 0 ? 120 : 166) + '" text-anchor="middle" font-family="' + GOTHIC + '" font-weight="800" font-size="' + ml.fs + '" letter-spacing="1" fill="' + ink + '"' + kdFit(ln, ml.fs, 330, 0.68) + '>' + kdEsc(ln) + '</text>';
      }).join("");
    }
  } else {
    var jp = String(c.retailer || "RETAIL").replace(/株式会社|有限会社/g, "").replace(/（.*?）/g, "");
    ghost = "";
    var jfs = jp.length <= 5 ? 54 : jp.length <= 8 ? 42 : 32;
    mainSvg = '<text x="200" y="148" text-anchor="middle" font-family="' + GOTHIC + '" font-weight="800" font-size="' + jfs + '" letter-spacing="2" fill="' + ink + '"' + kdFit(jp, jfs, 322, 1.02) + '>' + kdEsc(jp) + '</text>';
    ml = { lines: [jp] };
  }
  var twoLines = ml.lines.length > 1;
  var typeEn = CAMPAIGN_TYPE_EN[c.type] || "RETAIL NEWS";
  var typeY = twoLines ? 198 : 190;
  var charY = typeY + 22;
  var charShort = c.characters ? String(c.characters).split("、")[0] : "";

  var s = '<svg viewBox="0 0 400 300" role="img" aria-label="' + kdEsc((c.retailer || "小売店") + "のキャンペーン") + '" preserveAspectRatio="xMidYMid slice" style="width:100%;height:100%;display:block">'
    + '<rect width="400" height="300" fill="' + field + '"/>'
    + kdSlash(field)
    + (ghost ? '<text x="330" y="240" text-anchor="middle" font-family="' + GOTHIC + '" font-weight="800" font-size="220" fill="' + ink + '" opacity="0.07">' + kdEsc(ghost) + '</text>' : "")
    + '<rect x="0" y="240" width="400" height="60" fill="#111111"/>'
    + PLATE_FRAME
    + '<text x="200" y="58" text-anchor="middle" font-family="' + GOTHIC + '" font-weight="800" font-size="14" letter-spacing="6" fill="' + ink + '">KIDULTIA.</text>'
    + '<rect x="174" y="70" width="52" height="6" fill="' + ink + '"/>'
    + mainSvg
    + '<text x="200" y="' + typeY + '" text-anchor="middle" font-family="' + GOTHIC + '" font-weight="700" font-size="13" letter-spacing="4" fill="' + ink + '" fill-opacity="0.8">' + kdEsc(typeEn) + '</text>'
    + (charShort ? '<text x="200" y="' + charY + '" text-anchor="middle" font-family="' + GOTHIC + '" font-weight="700" font-size="12" letter-spacing="1" fill="' + ink + '" fill-opacity="0.65"' + kdFit(charShort, 12, 300, 1.0) + '>' + kdEsc(charShort) + '</text>' : "")
    + '<text x="200" y="272" text-anchor="middle" font-family="' + GOTHIC + '" font-weight="700" font-size="16" letter-spacing="4" fill="#FFFFFF">小売店キャンペーン情報</text>'
    + '</svg>';
  return s;
}

/* 写真のない記事などのための汎用フォールバック（イラストは描かない） */
function thumbSVG(key, label, seed) {
  var plate = kdPlate(seed || label || key || "kd");
  var field = plate.field, ink = plate.ink;
  return '<svg viewBox="0 0 400 300" role="img" aria-label="' + kdEsc(label || "KIDULTIA") + '" preserveAspectRatio="xMidYMid slice" style="width:100%;height:100%;display:block">'
    + '<rect width="400" height="300" fill="' + field + '"/>'
    + kdSlash(field)
    + PLATE_FRAME
    + '<text x="200" y="152" text-anchor="middle" font-family="' + GOTHIC + '" font-weight="800" font-size="54" letter-spacing="2" fill="' + ink + '">KIDULTIA.</text>'
    + '<rect x="172" y="172" width="56" height="7" fill="' + ink + '"/>'
    + '<text x="200" y="206" text-anchor="middle" font-family="' + GOTHIC + '" font-weight="700" font-size="11" letter-spacing="5" fill="' + ink + '" fill-opacity="0.75">EDITORIAL</text>'
    + '</svg>';
}
