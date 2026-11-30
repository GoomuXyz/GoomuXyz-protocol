/* Market board. Trending feed follows the market-source record only. Seat one follows the CA record only. */
(function () {
  "use strict";
  var DASH = "—", DOTS = "· · · · ·";
  var POLL_MS = 60000, BACKOFF_BASE = 2e3, BACKOFF_MAX = 60000, TIMEOUT_MS = 12000;
  var BRAND_LOGO = "brand/logo-mark.png";

  var num = function (v) { var n = parseFloat(v); return isFinite(n) ? n : null; };
  var fmtPrice = function (p) {
    if (p == null) return DASH;
    if (p >= 1000) return "$" + p.toLocaleString("en-US", { maximumFractionDigits: 2, minimumFractionDigits: 2 });
    if (p >= 1) return "$" + p.toFixed(4);
    if (p === 0) return "$0";
    var dec = Math.min(10, Math.max(4, 3 - Math.floor(Math.log10(p))));
    return "$" + p.toFixed(dec);
  };
  var fmtCompact = function (n) {
    if (n == null) return DASH;
    var a = Math.abs(n);
    if (a >= 1e9) return "$" + (n / 1e9).toFixed(2) + "B";
    if (a >= 1e6) return "$" + (n / 1e6).toFixed(2) + "M";
    if (a >= 1e3) return "$" + (n / 1e3).toFixed(1) + "K";
    return "$" + n.toFixed(0);
  };
  var fmtChg = function (c) { return c == null ? DASH : (c > 0 ? "+" : "") + c.toFixed(2) + "%"; };

  /* ---------- sources ---------- */
  function getJson(url) {
    var ctl = new AbortController(), t = setTimeout(function () { ctl.abort(); }, TIMEOUT_MS);
    return fetch(url, { signal: ctl.signal, headers: { accept: "application/json" } })
      .then(function (r) { if (!r.ok) throw new Error("http " + r.status); return r.json(); })
      .finally(function () { clearTimeout(t); });
  }
  function normGecko(json) {
    var inc = {};
    (json.included || []).forEach(function (i) { inc[i.id] = i.attributes || {}; });
    var rows = (json.data || []).map(function (p) {
      var a = p.attributes || {}, rel = p.relationships && p.relationships.base_token && p.relationships.base_token.data;
      var t = (rel && inc[rel.id]) || {}, parts = String(a.name || "").split(" / ");
      var img = t.image_url && /^https:\/\//.test(t.image_url) ? t.image_url : null;
      return {
        key: p.id, addr: String(t.address || (rel && rel.id ? rel.id.split("_").pop() : "")).toLowerCase(),
        symbol: t.symbol || parts[0] || "?", name: t.name || parts[0] || "", img: img,
        price: num(a.base_token_price_usd), chg: num(a.price_change_percentage && a.price_change_percentage.h24),
        vol: num(a.volume_usd && a.volume_usd.h24), liq: num(a.reserve_in_usd)
      };
    });
    rows.sort(function (x, y) { return (y.vol || 0) - (x.vol || 0); });
    return rows.slice(0, 10);
  }
  function normOwn(arr) {
    if (!Array.isArray(arr) || !arr.length) return null;
    var pairs = arr.slice().sort(function (a, b) { return ((b.volume && b.volume.h24) || 0) - ((a.volume && a.volume.h24) || 0); });
    var p = pairs[0];
    return {
      price: num(p.priceUsd), chg: num(p.priceChange && p.priceChange.h24), vol: num(p.volume && p.volume.h24), liq: num(p.liquidity && p.liquidity.usd),
      url: typeof p.url === "string" && /^https:\/\/dexscreener\.com\//.test(p.url) ? p.url : null,
      symbol: p.baseToken && p.baseToken.symbol, name: p.baseToken && p.baseToken.name
    };
  }

  /* ---------- poller: 60 s cadence, exponential backoff, pause while hidden, immediate on visible ---------- */
  function poller(fetcher, ok, bad) {
    var fails = 0, timer = null, busy = false;
    function schedule() {
      clearTimeout(timer);
      if (document.hidden) return;
      var wait = fails ? Math.min(BACKOFF_MAX, BACKOFF_BASE * Math.pow(2, fails - 1)) + Math.random() * 400 : POLL_MS;
      timer = setTimeout(run, wait);
    }
    function run() {
      if (busy || document.hidden) return;
      busy = true; clearTimeout(timer);
      fetcher().then(function (d) { fails = 0; ok(d); }, function (e) { fails++; bad(e, fails); })
        .then(function () { busy = false; schedule(); });
    }
    document.addEventListener("visibilitychange", function () { if (document.hidden) clearTimeout(timer); else run(); });
    run();
  }

  /* ---------- row building ---------- */
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function letterTile(sym) { var t = el("span", "tile-logo"); t.textContent = (sym || "?").trim().charAt(0).toUpperCase() || "?"; return t; }
  function logoTile(img, sym) {
    if (!img) return letterTile(sym);
    var t = el("span", "tile-logo"), i = new Image();
    i.alt = ""; i.loading = "lazy"; i.referrerPolicy = "no-referrer";
    i.onerror = function () { t.replaceWith(letterTile(sym)); };
    i.src = img; t.appendChild(i); return t;
  }
  function brandTile() {
    var t = el("span", "tile-logo brand"), i = new Image();
    i.alt = ""; i.src = BRAND_LOGO;
    i.onerror = function () { t.className = "tile-logo"; t.textContent = "G"; };
    t.appendChild(i); return t;
  }
  function shell(tag, rank) {
    var r = el(tag, "brow spot");
    r.__cells = {};
    var rk = el("span", "rk"); rk.textContent = String(rank); r.appendChild(rk);
    var tok = el("span", "tok"); r.appendChild(tok);
    [["price", "c-price"], ["chg", "c-chg"], ["vol", "c-vol"], ["liq", "c-liq"]].forEach(function (c) {
      var s = el("span", "num cell " + c[1]); r.appendChild(s); r.__cells[c[0]] = s;
    });
    r.__tok = tok; return r;
  }
  function setName(r, sym, name) { var nm = el("span", "nm"); nm.innerHTML = "<b></b><small></small>"; nm.firstChild.textContent = sym || DASH; nm.lastChild.textContent = name || ""; r.__tok.querySelector(".nm") ? r.__tok.replaceChild(nm, r.__tok.querySelector(".nm")) : r.__tok.appendChild(nm); }
  function setCell(c, value, fmt, signed) {
    var prev = c.__v;
    if (value === prev && c.textContent) return;
    c.className = c.className.replace(/\b(up|dn|na)\b/g, "").trim();
    if (value == null) { c.textContent = DASH; c.classList.add("na"); c.__v = value; return; }
    if (signed) c.classList.add(value > 0 ? "up" : value < 0 ? "dn" : "na");
    if (prev != null && value !== prev) { window.FX.tween(c, prev, value, fmt); window.FX.flash(c, value > prev); }
    else c.textContent = fmt(value);
    c.__v = value;
  }
  function fillRow(r, d) {
    setCell(r.__cells.price, d.price, fmtPrice);
    setCell(r.__cells.chg, d.chg, fmtChg, true);
    setCell(r.__cells.vol, d.vol, fmtCompact);
    setCell(r.__cells.liq, d.liq, fmtCompact);
  }
  function dashRow(r) { var c = r.__cells; Object.keys(c).forEach(function (k) { c[k].textContent = DASH; c[k].classList.add("na"); }); }
  function skeletonRow(rank) {
    var r = el("div", "brow skeleton"); r.setAttribute("aria-hidden", "true");
    r.innerHTML = '<span class="rk">' + rank + '</span><span class="tok"><span class="sk circle"></span><span class="nm"><span class="sk"></span></span></span>' +
      '<span class="num"><span class="sk"></span></span><span class="num"><span class="sk"></span></span><span class="num"><span class="sk"></span></span><span class="num"><span class="sk"></span></span>';
    return r;
  }

  /* ---------- board ---------- */
  function init(reg) {
    var rowsEl = document.getElementById("rows"), ownSlot = document.getElementById("own-slot"), tick = document.getElementById("ticker");
    var pill = document.getElementById("board-pill"), pillText = document.getElementById("board-pill-text"), note = document.getElementById("board-note");
    if (!rowsEl) return;
    var noteBase = note ? note.textContent : "";
    var state = { trend: null, own: null, ownTried: false, rowMap: {}, ownRow: null, trendErr: false, fresh: false };
    var ca = reg.ca.state === "stated" ? reg.ca.value.toLowerCase() : null;

    function setPill(kind, text) { pill.classList.toggle("bad", kind === "bad"); pillText.textContent = text; }

    /* skeletons + placeholders */
    for (var s = 2; s <= 10; s++) rowsEl.appendChild(skeletonRow(s));
    function paintTicker(items) {
      tick.textContent = "";
      for (var g = 0; g < 2; g++) {
        var grpEl = el("span", "grp");
        if (!items.length) { for (var k = 0; k < 6; k++) { var ph = el("span", "tk"); ph.innerHTML = '<span class="s">' + DOTS + "</span>"; grpEl.appendChild(ph); } }
        items.forEach(function (it) {
          var t = el("span", "tk"); t.innerHTML = '<span class="s"></span><span class="c"></span>';
          t.firstChild.textContent = it.symbol;
          t.lastChild.textContent = fmtChg(it.chg);
          t.lastChild.className = "c " + (it.chg == null ? "na" : it.chg > 0 ? "up" : it.chg < 0 ? "dn" : "na");
          grpEl.appendChild(t);
        });
        tick.appendChild(grpEl);
      }
      if (!items.length) tick.setAttribute("aria-busy", "true"); else tick.removeAttribute("aria-busy");
    }
    paintTicker([]);

    /* seat one */
    function buildOwn() {
      var r;
      if (ca) {
        r = shell("a", 1);
        r.href = reg.chain.explorer ? reg.chain.explorer + "/address/" + reg.ca.value : "#";
        r.target = "_blank"; r.rel = "noopener";
        r.className += " own";
        r.__tok.appendChild(brandTile());
        setName(r, "GOOMU", "Seat one");
        dashRow(r);
      } else {
        r = shell("div", 1);
        r.className += " own"; r.setAttribute("aria-disabled", "true");
        r.__tok.appendChild(brandTile());
        setName(r, "GOOMU", "Awaiting contract");
        Object.keys(r.__cells).forEach(function (k) { r.__cells[k].innerHTML = '<span class="dots">' + DOTS + "</span>"; });
      }
      return r;
    }
    state.ownRow = buildOwn(); ownSlot.appendChild(state.ownRow);

    function renderTrend() {
      var list = state.trend || [];
      if (ca) list = list.filter(function (x) { return x.addr !== ca; });           /* dedup own token out of rows 2-10 */
      list = list.slice(0, 9);
      if (!list.length) return;
      var first = !rowsEl.querySelector(".brow:not(.skeleton)");
      var keep = {};
      list.forEach(function (d, i) {
        keep[d.key] = true;
        var r = state.rowMap[d.key];
        if (!r) {
          r = shell("div", i + 2); r.__tok.appendChild(logoTile(d.img, d.symbol)); setName(r, d.symbol, d.name);
          r.classList.add("enter"); state.rowMap[d.key] = r; r.__new = true;
        }
        r.querySelector(".rk").textContent = String(i + 2);
        fillRow(r, d); rowsEl.appendChild(r);
      });
      Object.keys(state.rowMap).forEach(function (k) { if (!keep[k]) { state.rowMap[k].remove(); delete state.rowMap[k]; } });
      [].slice.call(rowsEl.querySelectorAll(".skeleton")).forEach(function (n) { n.remove(); });
      var n = 0;
      Object.keys(state.rowMap).forEach(function (k) {
        var r = state.rowMap[k]; if (!r.__new) return; r.__new = false;
        var delay = window.FX.reduce ? 0 : n++ * 50;
        setTimeout(function () { r.classList.add("show"); }, delay);
      });
      if (first && window.FX.reduce) [].forEach.call(rowsEl.querySelectorAll(".enter"), function (r) { r.classList.add("show"); });
    }
    function renderOwn() {
      if (!ca || !state.own) return;
      var r = state.ownRow, d = state.own;
      fillRow(r, d);
      if (d.url) r.href = d.url;
      if (d.symbol) setName(r, d.symbol, d.name || "Seat one");
    }

    /* trending poller: only the market-source record matters, never the CA */
    if (reg.market.state === "stated") {
      poller(function () { return getJson(reg.market.url).then(normGecko); },
        function (rows) {
          state.trend = rows; state.trendErr = false;
          renderTrend(); paintTicker(rows); setPill("ok", "Live");
          if (note) note.textContent = noteBase;
        },
        function (e, n) {
          state.trendErr = true;
          if (!state.trend) {
            [].slice.call(rowsEl.querySelectorAll(".skeleton")).forEach(function (n) { n.remove(); });
            if (!rowsEl.querySelector(".brow")) for (var i = 2; i <= 10; i++) { var r = shell("div", i); r.__tok.appendChild(letterTile(DASH)); setName(r, DASH, "No data"); dashRow(r); rowsEl.appendChild(r); }
            paintTicker([]);
          }
          setPill("bad", state.trend ? "Stale, retrying" : "Source error, retrying");
          if (note) note.textContent = "Market source unreachable. Keeping the last good numbers where there are any, retrying with growing gaps.";
        });
    } else { setPill("bad", "Source not stated"); }

    /* own-token poller: only the CA record matters */
    if (ca && reg.market.own) {
      poller(function () { return getJson(reg.market.own + reg.ca.value).then(normOwn); },
        function (d) { if (d) { state.own = d; renderOwn(); } },
        function () { if (!state.own) dashRow(state.ownRow); });
    }
  }

  window.Market = { init: init, normGecko: normGecko, normOwn: normOwn, fmtPrice: fmtPrice, fmtCompact: fmtCompact, fmtChg: fmtChg };
})();
