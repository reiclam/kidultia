/* ============================================================
KIDULTIA v2 — 共通インタラクション
（商品検索 / 一覧フィルタ / コンシェルジュ / 物欲診断 /
  お気に入り / ホーム画面に追加ボタン）
データは assets/data.js（生成器が data/*.json から出力）を参照。
============================================================ */
(function () {
  "use strict";
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function yen(n) { return Number(n).toLocaleString("ja-JP") + "円"; }
  function prodUrl(p) { return "/goods/" + p.id + "/"; }
  function dateLabel(p) {
    if (p.dateText) { if (p.dateText.indexOf("発売") >= 0) return p.dateText + (p.released ? "（発売中）" : ""); return p.dateText + (p.released ? "発売（発売中）" : "発売"); }
    if (!p.date) return "発売中";
    var d = p.date.split("-");
    return d[0] + "." + d[1] + "." + d[2] + (p.released ? "発売（発売中）" : "発売");
  }
  function thumb(p, label) {
    if (p.photo) return '<img src="/' + esc(p.photo) + '" alt="' + esc(label || p.name) + '" loading="lazy" />' + (p.photoCredit ? '<span class="img-credit">' + (p.photoCreditUrl ? '<a href="' + esc(p.photoCreditUrl) + '" target="_blank" rel="noopener">' + esc(p.photoCredit) + '</a>' : esc(p.photoCredit)) + '</span>' : '');
    if (typeof thumbType === "function") return thumbType(p);
    if (typeof thumbSVG === "function") return thumbSVG(p.thumb, label || p.name, p.id);
    return "";
  }
  function prodRow(p, note) {
    return '<div class="prod-row"><a class="p-thumb" href="' + prodUrl(p) + '">' + thumb(p) +
      '</a><div>' +
      '<div class="p-meta">' + esc(dateLabel(p)) + "｜" + esc(p.cat) + "</div>" +
      '<h4><a href="' + prodUrl(p) + '">' + esc(p.name) + "</a></h4>" +
      '<div class="p-meta">' + esc(p.maker) + "／" + esc(p.character) + "<br>" +
      '<span class="p-price">' + yen(p.price) + (p.priceNote ? "（" + esc(p.priceNote) + "）" : "") + "</span>（税込）</div>" +
      (note ? '<div class="p-reason unit-note">' + esc(note) + "</div>" : "") +
      '<div class="p-reason">' + esc(p.point) + "</div></div></div>";
  }
  function aliasNoteFor(p, words) {
    if (!p.aliasNotes) return "";
    var matched = [], seen = {};
    for (var i = 0; i < words.length; i++) {
      for (var k in p.aliasNotes) {
        if (k.toLowerCase() === words[i] && !seen[k]) { seen[k] = 1; matched.push(k); }
      }
    }
    if (matched.length >= 2) return "柄別の在庫・送料は詳細へ";
    if (matched.length === 1) return p.aliasNotes[matched[0]];
    return "";
  }
  /* ISBNで一意に特定できた商品には、購入条件の注記（登録が1件だけの場合）を共用する */
  function isbnNoteFor(p, words) {
    var n = aliasNoteFor(p, words);
    if (n) return n;
    if (p.aliasNotes) {
      var ks = Object.keys(p.aliasNotes);
      if (ks.length === 1) return p.aliasNotes[ks[0]];
    }
    return "";
  }

  /* ---------- 「助かった数」イベント（GA4） ----------
     仕様: ~/workspace/ai-web-taskset/kit/helped-events.md（KIDULTIA分）
     helped_action（site / action_type）に算入するイベントは
     HELPED_ACTION_TYPES で定義する（ここを変えれば算入対象を切り替えられる）。
     算入対象: favorite_added / official_link_click / calendar_export
     算入しない: calendar_view（単独イベントとして送信のみ）/
                helpful_vote（読者評価・別集計）
     個人を特定する情報はパラメータに入れない。
     第3引数 helped を真偽値で渡すと、定義より優先して算入可否を指定できる。 */
  var HELPED_ACTION_TYPES = ["favorite_added", "official_link_click", "calendar_export"];
  function kdEvent(name, params, helped) {
    if (typeof gtag !== "function") return;
    gtag("event", name, params || {});
    var counts = (typeof helped === "boolean")
      ? helped
      : HELPED_ACTION_TYPES.indexOf(name) >= 0;
    if (counts) gtag("event", "helped_action", { site: "kidultia", action_type: name });
  }
  /* 別IIFE（自分のAIへ通知させるボタンのコピー処理等）からも同じ計測ヘルパーを使えるよう公開する */
  window.kdEvent = kdEvent;
  /* calendar_view：発売カレンダー（/calendar/ 配下）の閲覧時に発火 */
  if (location.pathname.indexOf("/calendar/") === 0) kdEvent("calendar_view");
  /* official_link_click：「公式情報を見る」「公式ショップで見る」（data-official-link 属性つき）のクリック時に発火 */
  document.addEventListener("click", function (e) {
    var a = (e.target && e.target.closest) ? e.target.closest("a[data-official-link]") : null;
    if (a) {
      kdEvent("official_link_click");
      kdEvent("affiliate_click", { site: "kidultia", program_name: "official", link_position: "official_link" });
    }
  });

  /* ---------- お気に入り（localStorage） ---------- */
  var FKEY = "kidultiaFavs";
  function loadFavs() {
    try { return JSON.parse(localStorage.getItem(FKEY) || "[]"); } catch (e) { return []; }
  }
  function saveFavs(f) { try { localStorage.setItem(FKEY, JSON.stringify(f)); } catch (e) {} }
  function paintFav(btn, on) {
    btn.classList.toggle("on", on);
    btn.setAttribute("aria-pressed", on ? "true" : "false");
    btn.innerHTML = '<span class="heart">' + (on ? "♥" : "♡") + "</span> " + (on ? "お気に入り済み" : "お気に入りに追加");
  }
  document.querySelectorAll("[data-fav]").forEach(function (btn) {
    var id = btn.getAttribute("data-fav");
    paintFav(btn, loadFavs().indexOf(id) >= 0);
    btn.addEventListener("click", function () {
      var favs = loadFavs(), i = favs.indexOf(id);
      if (i >= 0) { favs.splice(i, 1); } else { favs.push(id); kdEvent("favorite_added"); }
      saveFavs(favs);
      document.querySelectorAll('[data-fav="' + id + '"]').forEach(function (b) {
        paintFav(b, favs.indexOf(id) >= 0);
      });
    });
  });

  var PRODUCTS = (typeof KD_PRODUCTS !== "undefined") ? KD_PRODUCTS : null;

  /* ---------- 別柄の公式販売先（登録商品0件のときだけ） ----------
     登録商品に無い柄名が指定された場合に、公式販売先を登録商品と区別して出す。
     許容する語は、完全一致の柄名（1点だけ）と、シリーズ名・メーカー名のみ。
     それ以外の語（在庫あり等の未確認条件を含む）があれば出さない。 */
  var VARIANTS = [];
  if (PRODUCTS) PRODUCTS.forEach(function (p) {
    (p.variants || []).forEach(function (v) { VARIANTS.push({ name: v.name, text: v.text, url: v.url, jan: v.jan || "", note: p.variantNote || "" }); });
  });
  function normWords(v) {
    return (v || "").normalize("NFKC").toLowerCase().split(/\s+/).filter(Boolean);
  }
  function variantFor(words) {
    if (!words.length || !VARIANTS.length) return null;
    var hit = null;
    for (var i = 0; i < words.length; i++) {
      var w = words[i], found = null;
      for (var j = 0; j < VARIANTS.length; j++) {
        if (VARIANTS[j].name.normalize("NFKC").toLowerCase() === w) { found = VARIANTS[j]; break; }
      }
      if (found) {
        if (hit && hit.url !== found.url) return null;
        hit = found;
      } else if (w !== "ボンボンドロップシール" && w !== "クーリア") {
        return null;
      }
    }
    return hit;
  }
  /* ---------- ISBN貼り付け検索（出版社の表記のまま） ----------
     受け付けるのは、登録済みの13桁そのもの・出版社の区切り（ハイフン）・
     同じ区切りの空白版だけで、先頭の「ISBN＋空白／コロン」も許容する。
     違う区切り・違う数字・複数の番号・他の語が混ざる場合は一致させない。 */
  function isbnProductFor(raw) {
    if (!PRODUCTS) return null;
    var q = (raw || "").normalize("NFKC").trim().toLowerCase();
    if (q.indexOf("isbn") === 0) {
      var rest = q.slice(4);
      if (!/^[\s:]/.test(rest)) return null;
      q = rest.replace(/^[\s:]+/, "");
    }
    if (!q) return null;
    for (var i = 0; i < PRODUCTS.length; i++) {
      var p = PRODUCTS[i];
      if (!p.isbn) continue;
      var hyph = p.isbn.toLowerCase();
      if (q === hyph.replace(/-/g, "") || q === hyph || q === hyph.replace(/-/g, " ")) return p;
    }
    /* 数字と区切りだけでできた入力はISBNの貼り付けとみなし、
       受け付ける形に一致しないもの（違う数字・複数の番号など）は一致なしにする */
    if (/^[0-9\-\s]+$/.test(q) && q.replace(/[^0-9]/g, "").length >= 10) return false;
    return null;
  }
  /* ---------- JAN貼り付け検索（13桁の完全一致だけ） ----------
     先頭の「JAN＋空白／コロン」を許容し、末尾の質問語（送料・在庫）は
     baseQueryFor が外してから渡される。登録は商品の jan と別柄の jan で、
     シリーズ共通の番号は商品そのものへ、別柄の番号は公式の同柄1点へ。
     複数の番号・違う数字・他の語が混ざる場合は一致させない。 */
  function janProductFor(raw) {
    if (!PRODUCTS) return null;
    var q = (raw || "").normalize("NFKC").trim().toLowerCase();
    if (q.indexOf("jan") === 0) {
      var rest = q.slice(3);
      if (!/^[\s:]/.test(rest)) return null;
      q = rest.replace(/^[\s:]+/, "");
    }
    if (!q) return null;
    if (/^\d{13}$/.test(q)) {
      for (var i = 0; i < PRODUCTS.length; i++) { if (PRODUCTS[i].jan === q) return { p: PRODUCTS[i] }; }
      for (var j = 0; j < VARIANTS.length; j++) { if (VARIANTS[j].jan === q) return { v: VARIANTS[j] }; }
      return false;
    }
    if (/^[0-9\-\s]+$/.test(q) && q.replace(/[^0-9]/g, "").length >= 10) return false;
    return null;
  }
  function exactNameHit(base) {
    var bn = (base || "").normalize("NFKC").toLowerCase().replace(/\s+/g, "");
    if (!bn) return null;
    var found = null, ambig = false;
    PRODUCTS.forEach(function (p) {
      if (((p.name || "").normalize("NFKC").toLowerCase().replace(/\s+/g, "")) === bn) { if (found) ambig = true; else found = p; }
    });
    return ambig ? null : found;
  }
  function nameNoteFor(p) {
    var n = janNoteFor(p);
    if (n) return n;
    if (p.nameNoteAlias && p.aliasNotes && p.aliasNotes[p.nameNoteAlias]) return p.aliasNotes[p.nameNoteAlias];
    return p.stockNote || "";
  }
  function janNoteFor(p) {
    var parts = [];
    if (p.janNote) parts.push(p.janNote);
    if (p.janNoteAlias && p.aliasNotes && p.aliasNotes[p.janNoteAlias]) parts.push(p.aliasNotes[p.janNoteAlias]);
    if (p.totalNote) parts.push(p.totalNote);
    return parts.join(" ");
  }

  function variantHtml(v) {
    return '<div class="cal-empty">' +
      '<p style="font-weight:var(--weight-heavy);margin:0 0 8px">別柄の公式販売先（登録商品ではありません）</p>' +
      '<p style="font-size:17px;margin:0 0 8px"><a href="' + v.url + '">' + esc(v.name) + "（クーリア公式ストア）</a></p>" +
      '<p style="font-size:13.5px;line-height:1.65;margin:0">ボンボンドロップシール ころじいちゃんとは別の柄の商品です。' + esc(v.text) + "。" + esc(v.note) + "</p></div>";
  }

  /* ---------- 比較欄の見出しの受け渡し ----------
     比較欄に載っている見出しは、そのままでは検索に一致しない。
     見出しの原文（空白の有無を問わない）を、NFKC・小文字化・空白除去のうえで
     完全一致したときだけ、対応する既存の検索語へ渡す。一般の入力は変えない。 */
  var HEADLINE_QUERIES = {
    "リーメントサンリオポチャッコのふんわりレシピbox(全8種)": "ポチャッコのふんわりレシピ 全8種BOX",
    "シルバニアファミリーキャラクター百科": "シルバニアファミリー キャラクター百科",
    "nanaめじるしアクセサリー全7種セット": "NANA めじるしアクセサリー 全7種セット"
  };
  function headlineQueryFor(raw) {
    var n = (raw || "").normalize("NFKC").toLowerCase().replace(/\s+/g, "");
    return HEADLINE_QUERIES[n] || null;
  }
  /* 購入条件を確かめる末尾の質問語（送料・在庫）は、残りの語で既存検索へ渡す。
     質問語だけの入力や、語の途中に含まれる場合は変えない。 */
  function baseQueryFor(raw) {
    var t = (raw || "").trim();
    var parts = t.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      var last = parts[parts.length - 1].normalize("NFKC").toLowerCase();
      if (last === "送料" || last === "在庫") return parts.slice(0, -1).join(" ");
    }
    return t;
  }

  /* ---------- 商品キーワード検索（トップ） ---------- */
  var sIn = document.getElementById("searchInput"),
      sBtn = document.getElementById("searchBtn"),
      sCount = document.getElementById("searchCount"),
      sRes = document.getElementById("searchResults");
  if (PRODUCTS && sIn && sRes) {
    function runSearch() {
      var base = baseQueryFor(sIn.value);
      var kw = headlineQueryFor(base) || base;
      var ip = isbnProductFor(base);
      var jp = janProductFor(base);
      var codeP = (jp && jp.p) || (ip && ip.id ? ip : null);
      var list = (jp && jp.v) ? [] : codeP ? [codeP] : (ip === false || jp === false) ? [] : PRODUCTS.filter(function (p) {
        if (!kw) return true;
        var hay = (p.name + " " + p.maker + " " + p.character + " " + p.cat).toLowerCase();
        return kw.toLowerCase().split(/\s+/).every(function (w) { return hay.indexOf(w) >= 0 || (p.aliases || []).some(function (a) { return a.toLowerCase() === w; }); });
      });
      var vHit = list.length === 0 ? ((jp && jp.v) || variantFor(normWords(base))) : null;
      if (sCount) sCount.textContent = vHit
        ? "登録商品 0件／別柄の公式販売先 1件（「" + kw + "」で検索）"
        : "商品データベース " + list.length + "件" + (kw ? "（「" + kw + "」で検索）" : "（全件）");
      var words = kw.toLowerCase().split(/\s+/).filter(Boolean);
      var np = exactNameHit(base);
      sRes.innerHTML = list.length ? list.map(function (p) { var nn = (np === p) ? nameNoteFor(p) : ""; return prodRow(p, nn || ((jp && jp.p === p) ? janNoteFor(p) : ip ? isbnNoteFor(p, words) : aliasNoteFor(p, words))); }).join("") : (vHit ? variantHtml(vHit) : '<p class="cal-empty">条件に合う商品が見つかりませんでした。</p>');
    }
    if (sBtn) sBtn.addEventListener("click", runSearch);
    sIn.addEventListener("input", runSearch);
    runSearch();
  }

  /* ---------- 商品一覧フィルタ ---------- */
  var gIn = document.getElementById("goodsFilter"),
      gGrid = document.getElementById("goodsGrid"),
      gCount = document.getElementById("goodsCount"),
      gVariant = document.getElementById("variantBox");
  var byId = {};
  if (PRODUCTS) PRODUCTS.forEach(function (p) { byId[p.id] = p; });
  if (gIn && gGrid) {
    gIn.addEventListener("input", function () {
      var gBase = baseQueryFor(gIn.value);
      var words = (headlineQueryFor(gBase) || gBase).toLowerCase().split(/\s+/).filter(Boolean), n = 0;
      var ip = isbnProductFor(gBase);
      var jp = janProductFor(gBase);
      var codeP = (jp && jp.p) || (ip && ip.id ? ip : null);
      gGrid.querySelectorAll("[data-search]").forEach(function (el) {
        var hay = el.getAttribute("data-search").toLowerCase();
        var aliases = (el.getAttribute("data-aliases") || "").toLowerCase().split(/\s+/).filter(Boolean);
        var mm = (el.getAttribute("href") || "").match(/\/(p\d+)\//);
        var hit = codeP ? (mm && byId[mm[1]] === codeP) : (ip === false || jp === false) ? false : words.every(function (w) { return hay.indexOf(w) >= 0 || aliases.indexOf(w) >= 0; });
        el.style.display = hit ? "" : "none";
        var noteEl = el.querySelector(".card-note");
        if (noteEl) {
          var m = (el.getAttribute("href") || "").match(/\/(p\d+)\//);
          var note = (hit && m && byId[m[1]]) ? aliasNoteFor(byId[m[1]], words) : "";
          if (!note && ip && m && byId[m[1]] === ip) note = isbnNoteFor(ip, words);
          if (!note && jp && jp.p && m && byId[m[1]] === jp.p) note = janNoteFor(jp.p);
          var npg = exactNameHit(gBase);
          if (npg && m && byId[m[1]] === npg) { var nng = nameNoteFor(npg); if (nng) note = nng; }
          noteEl.textContent = note;
          noteEl.hidden = !note;
        }
        if (hit) n++;
      });
      var gv = n === 0 ? ((jp && jp.v) || variantFor(normWords(gBase))) : null;
      if (gVariant) {
        gVariant.innerHTML = gv ? variantHtml(gv) : "";
        gVariant.hidden = !gv;
      }
      if (gCount) gCount.textContent = gv ? "登録商品 0件／別柄の公式販売先 1件" : n + "件";
    });
  }

  /* ---------- コンシェルジュ（ルールベース） ---------- */
  var cgBtn = document.getElementById("cgBtn"), cgRes = document.getElementById("cgResults");
  if (PRODUCTS && cgBtn && cgRes) {
    var BUDGETS = { b1: [0, 2000], b2: [2001, 3500], b3: [3501, 5000], b4: [5001, Infinity] };
    var BAND_ORDER = ["b1", "b2", "b3", "b4"];
    var BAND_LABEL = { b1: "〜2,000円", b2: "2,001〜3,500円", b3: "3,501〜5,000円", b4: "5,001円〜" };
    function runCg() {
      var b = document.getElementById("cgBudget").value,
          ch = document.getElementById("cgChar").value,
          sc = document.getElementById("cgScene").value,
          ta = document.getElementById("cgTaste").value;
      var range = (b && BUDGETS[b]) ? BUDGETS[b] : null;
      var filtered = PRODUCTS.filter(function (p) {
        if (range && !(p.price >= range[0] && p.price <= range[1])) return false;
        if (ch && p.character !== ch) return false;
        return true;
      });
      var scored = (!b && !ch && !sc && !ta) ? [] : filtered.map(function (p) {
        var s = 0;
        if (sc && (p.scenes || []).indexOf(sc) >= 0) s += 2;
        if (ta && p.taste === ta) s += 2;
        return { p: p, s: s };
      }).sort(function (x, y) { return y.s - x.s; }).slice(0, 5);
      if (scored.length) {
        cgRes.innerHTML = '<p class="search-count">おすすめ ' + scored.length + "件</p>" + scored.map(function (x) { return prodRow(x.p); }).join("");
        return;
      }
      var html = '<p class="cal-empty">条件に合う商品が見つかりませんでした。条件をゆるめてお試しください。</p>';
      if (b && ch) {
        var alts = [];
        for (var i = BAND_ORDER.indexOf(b) - 1; i >= 0; i--) {
          var lb = BAND_ORDER[i], lr = BUDGETS[lb];
          var n = PRODUCTS.filter(function (p) { return p.character === ch && p.price >= lr[0] && p.price <= lr[1]; }).length;
          if (n > 0) alts.push({ band: lb, n: n });
        }
        if (alts.length) {
          html += '<p class="cal-empty">同じキャラクターの商品は、低い価格帯にあります。予算を切り替えると、その価格帯のおすすめを表示します。</p><p class="cg-alts">' + alts.map(function (a) {
            return '<button type="button" class="btn ghost cg-alt-btn" data-band="' + a.band + '">' + BAND_LABEL[a.band] + "に変更（該当" + a.n + "件）</button>";
          }).join(" ") + "</p>";
        }
      }
      cgRes.innerHTML = html;
      cgRes.querySelectorAll(".cg-alt-btn").forEach(function (btn) {
        btn.addEventListener("click", function () {
          document.getElementById("cgBudget").value = btn.getAttribute("data-band");
          runCg();
        });
      });
    }
    cgBtn.addEventListener("click", runCg);
    ["cgBudget", "cgChar", "cgScene", "cgTaste"].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.addEventListener("change", function () { cgRes.innerHTML = ""; });
    });
  }

  /* ---------- 物欲診断 ---------- */
  var quizArea = document.getElementById("quizArea");
  if (quizArea && typeof KD_QUIZ !== "undefined" && typeof KD_TYPES !== "undefined") {
    var step = 0, scores = {};
    function renderQ() {
      if (step >= KD_QUIZ.length) return renderResult();
      var q = KD_QUIZ[step];
      quizArea.innerHTML =
        '<div class="q-progress"><i style="width:' + Math.round(step / KD_QUIZ.length * 100) + '%"></i></div>' +
        '<div class="q-count">QUESTION ' + (step + 1) + " / " + KD_QUIZ.length + "</div>" +
        '<div class="q-text">' + esc(q.q) + "</div>" +
        '<div class="q-opts">' + q.opts.map(function (o, i) {
          return '<button type="button" class="q-opt" data-i="' + i + '">' + esc(o.t) + "</button>";
        }).join("") + "</div>";
      quizArea.querySelectorAll(".q-opt").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var t = q.opts[Number(btn.getAttribute("data-i"))].type;
          scores[t] = (scores[t] || 0) + 1;
          step++; renderQ();
        });
      });
    }
    function renderResult() {
      var best = null, bs = -1;
      Object.keys(scores).forEach(function (k) { if (scores[k] > bs) { bs = scores[k]; best = k; } });
      var T = KD_TYPES[best] || KD_TYPES.collector;
      quizArea.innerHTML =
        '<div class="result-card"><div class="en">' + esc(T.en) + "</div>" +
        "<h3>" + esc(T.name) + '</h3><div class="kw">' + esc(T.kw) + "</div>" +
        '<p class="desc">' + esc(T.desc) + "</p>" +
        '<div class="mt" style="text-align:left"><h4 style="font-family:\'Shippori Mincho B1\',serif;margin:0 0 8px">あなたへのおすすめ記事</h4>' +
        T.articles.map(function (id) {
          var a = (typeof KD_ARTICLES !== "undefined") ? KD_ARTICLES[id] : null;
          return a ? '<p style="margin:4px 0"><a href="/news/' + id + '/" style="color:var(--pink-deep)">・' + esc(a) + "</a></p>" : "";
        }).join("") + "</div>" +
        '<div class="mt"><button class="btn ghost" id="retryBtn" type="button">もう一度診断する</button></div></div>';
      var r = document.getElementById("retryBtn");
      if (r) r.addEventListener("click", function () { step = 0; scores = {}; renderQ(); });
    }
    renderQ();
  }

  /* ---------- ホーム画面に追加（beforeinstallprompt） ---------- */
  var deferredPrompt = null;
  var installBtn = document.getElementById("installBtn");
  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault();
    deferredPrompt = e;
    if (installBtn) installBtn.style.display = "";
  });
  if (installBtn) {
    installBtn.addEventListener("click", function () {
      if (deferredPrompt) {
        deferredPrompt.prompt();
        deferredPrompt.userChoice.then(function () { deferredPrompt = null; });
      } else {
        var el = document.getElementById("installSteps");
        if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    });
  }

  /* ---------- 発売日カレンダー出力（.ics） ----------
     生成器が data-ics 属性つきボタン（日にち確定の商品のみ有効）を出力する。
     クリックで、その商品の発売日（終日イベント）の .ics をクライアント側で
     生成してダウンロードする。日にち未確定（dateText）の商品には
     無効ボタン＋案内文が出力され、.ics は作られない。 */
  function icsEscape(s) {
    return String(s == null ? "" : s)
      .replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,")
      .replace(/\r?\n/g, "\\n");
  }
  function icsFold(line) {
    var out = "";
    while (line.length > 70) { out += line.slice(0, 70) + "\r\n "; line = line.slice(70); }
    return out + line;
  }
  function icsDate(d) { return d.replace(/-/g, ""); } // YYYY-MM-DD -> YYYYMMDD
  function icsNextDay(d) {
    var t = new Date(d + "T00:00:00Z");
    t.setUTCDate(t.getUTCDate() + 1);
    return t.toISOString().slice(0, 10).replace(/-/g, "");
  }
  function icsStamp() {
    return new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  }
  document.addEventListener("click", function (e) {
    var b = (e.target && e.target.closest) ? e.target.closest("[data-ics]") : null;
    if (!b || b.disabled) return;
    var date = b.getAttribute("data-ics-date"),
        title = b.getAttribute("data-ics-title") || "",
        id = b.getAttribute("data-ics-id") || "",
        price = b.getAttribute("data-ics-price") || "",
        url = b.getAttribute("data-ics-url") || "";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date || "")) return;
    var desc = "発売日です。\n商品ページ: " + url + (price ? "\n価格: " + Number(price).toLocaleString("ja-JP") + "円（税込）" : "");
    var lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//KIDULTIA//Release Calendar//JA",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      "BEGIN:VEVENT",
      "UID:" + id + "-" + icsDate(date) + "@kidultia.com",
      "DTSTAMP:" + icsStamp(),
      "DTSTART;VALUE=DATE:" + icsDate(date),
      "DTEND;VALUE=DATE:" + icsNextDay(date),
      "SUMMARY:" + icsEscape(title),
      "DESCRIPTION:" + icsEscape(desc),
      "URL:" + url,
      "END:VEVENT",
      "END:VCALENDAR"
    ];
    var ics = lines.map(icsFold).join("\r\n") + "\r\n";
    var blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    var objUrl = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = objUrl;
    a.download = "kidultia-" + id + "-" + icsDate(date) + ".ics";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(objUrl); }, 4000);
    kdEvent("calendar_export", { content_type: "product", content_id: id });
  });

  /* ---------- 読者評価（helpful_vote） ----------
     商品・記事個別ページ下部の評価UI。送信は同一ページで1回まで。
     helpful_vote は helped_action に算入しない（別集計）。 */
  document.querySelectorAll("[data-helpful-vote]").forEach(function (box) {
    var ctype = box.getAttribute("data-content-type") || "",
        cid = box.getAttribute("data-content-id") || "";
    box.querySelectorAll("[data-vote]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (box.getAttribute("data-voted")) return;
        box.setAttribute("data-voted", "1");
        kdEvent("helpful_vote", {
          vote: btn.getAttribute("data-vote"),
          content_type: ctype,
          content_id: cid
        });
        box.innerHTML = '<p class="helpful-thanks">ありがとうございます。編集部の参考にします。</p>';
      });
    });
  });

  /* ---------- 固定の1問（helped_check） ----------
     「この情報で、買い方は変わりましたか？」を全ページ同じ文面で聞く。
     「助けた人数」（北極星）の確認済みカウントの入口。回答は同一ページで1回まで。
     helped_check は現時点では helped_action に算入せず、GA4で別集計する。 */
  document.querySelectorAll("[data-helped-check]").forEach(function (box) {
    var ctype = box.getAttribute("data-content-type") || "",
        cid = box.getAttribute("data-content-id") || "";
    box.querySelectorAll("[data-helped]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (box.getAttribute("data-answered")) return;
        box.setAttribute("data-answered", "1");
        kdEvent("helped_check", {
          answer: btn.getAttribute("data-helped"),
          content_type: ctype,
          content_id: cid
        });
        box.innerHTML = '<p class="helpful-thanks">ありがとうございます。あなたの答えが、次のファンを助ける情報になります。</p>';
      });
    });
  });
})();

/* オープニングサウンド（ガチャを回す音）。ブラウザの仕様で開いた瞬間には鳴らせないため、最初のタップ／クリックで1回だけ鳴らす。1回の訪問（セッション）につき1回まで。フッターのボタンでオフにできる。 */
(function () {
  var KEY = "kidultia_sound";
  var played = false;
  try { played = sessionStorage.getItem("kidultia_logo_played") === "1"; } catch (e) {}
  function enabled() {
    try { return localStorage.getItem(KEY) !== "off"; } catch (e) { return true; }
  }
  var audio = null;
  function play() {
    if (!audio) { audio = new Audio("/assets/audio/logo.mp3"); audio.volume = 0.7; }
    audio.currentTime = 0;
    var p = audio.play();
    if (p && p.catch) p.catch(function () {});
  }
  function onFirstTap() {
    if (played || !enabled()) return;
    played = true;
    try { sessionStorage.setItem("kidultia_logo_played", "1"); } catch (e) {}
    play();
  }
  document.addEventListener("pointerdown", onFirstTap, { once: false });
  document.addEventListener("DOMContentLoaded", function () {
    var btn = document.getElementById("logoSoundBtn");
    if (!btn) return;
    function label() { btn.textContent = enabled() ? "♪ オープニングサウンド：オン" : "♪ オープニングサウンド：オフ"; }
    label();
    btn.addEventListener("click", function () {
      var next = !enabled();
      try { localStorage.setItem(KEY, next ? "on" : "off"); } catch (e) {}
      label();
      if (next) { played = true; try { sessionStorage.setItem("kidultia_logo_played", "1"); } catch (e) {} play(); }
    });
  });
})();

/* 自分のAIへ通知させるボタン：プロンプトをクリップボードへコピー（2026-12-17） */
(function () {
  document.addEventListener("click", function (e) {
    var btn = e.target.closest ? e.target.closest("[data-ai-prompt-copy]") : null;
    if (!btn) return;
    var box = btn.closest(".ai-notify");
    if (!box) return;
    var src = box.querySelector(".ai-prompt-text");
    var text = src ? src.textContent.trim() : "";
    if (!text) return;
    function done() {
      /* GA4: コピー成功時に ai_prompt_copy を1回だけ発火する（2026-12-17）。
         ページ種類・対象は .ai-notify の data-page-type / data-target から取り、
         無い場合はURLパスから判定する。計測は既存ヘルパー kdEvent を使う。 */
      if (!btn.getAttribute("data-ai-copy-tracked")) {
        btn.setAttribute("data-ai-copy-tracked", "1");
        var pageType = box.getAttribute("data-page-type") || "";
        var target = box.getAttribute("data-target") || "";
        if (!pageType) {
          var path = location.pathname || "";
          var mIp = path.match(/^\/calendar\/ip\/([^/]+)\//);
          var mMaker = path.match(/^\/calendar\/maker\/([^/]+)\//);
          if (mIp) { pageType = "calendar_ip"; target = target || mIp[1]; }
          else if (mMaker) { pageType = "calendar_maker"; target = target || mMaker[1]; }
          else if (path === "/calendar/" || path === "/calendar") { pageType = "calendar_top"; }
          else if (path === "/" || path === "/index.html") { pageType = "top"; }
          else { pageType = "other"; }
        }
        var params = { site: "kidultia", page_type: pageType, target: target, page_path: location.pathname };
        if (typeof window.kdEvent === "function") { window.kdEvent("ai_prompt_copy", params); }
        else if (typeof gtag === "function") { gtag("event", "ai_prompt_copy", params); }
        setTimeout(function () { btn.removeAttribute("data-ai-copy-tracked"); }, 1000);
      }
      var d = box.querySelector(".ai-notify-done");
      if (d) { d.hidden = false; }
      btn.textContent = "コピーしました";
      setTimeout(function () { btn.textContent = btn.getAttribute("data-label") || btn.textContent; }, 4000);
    }
    if (!btn.getAttribute("data-label")) btn.setAttribute("data-label", btn.textContent);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallback(); });
    } else { fallback(); }
    function fallback() {
      var ta = document.createElement("textarea");
      ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); } catch (err) {}
      document.body.removeChild(ta); done();
    }
  });
})();
