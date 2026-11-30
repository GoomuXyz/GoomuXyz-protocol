/* Hydrates register-driven UI: contract strip, social icons, facts list. Then starts reveal and market. */
(function () {
  "use strict";
  var reg = window.GOOMU.register;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };

  /* header height drives hero offset */
  var hdr = document.getElementById("hdr");
  function setHdr() { document.documentElement.style.setProperty("--hdr", hdr.offsetHeight + "px"); }
  setHdr(); addEventListener("resize", setHdr);
  if (window.ResizeObserver) new ResizeObserver(setHdr).observe(hdr);

  /* ---- contract address slots ---- */
  function copyText(t) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(t);
    return new Promise(function (res, rej) {
      var ta = document.createElement("textarea"); ta.value = t; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy") ? res() : rej(); } catch (e) { rej(e); } ta.remove();
    });
  }
  $$("[data-ca]").forEach(function (btn) {
    var txt = $("[data-ca-text]", btn), act = $("[data-ca-act]", btn);
    if (reg.ca.state === "stated") {
      var v = reg.ca.value;
      txt.textContent = v; txt.classList.remove("wait");
      btn.disabled = false; btn.removeAttribute("aria-disabled");
      btn.setAttribute("aria-label", "Contract address " + v + ". Activate to copy.");
      var timer = null;
      btn.addEventListener("click", function () {
        copyText(v).then(function () {
          btn.classList.add("copied"); act.textContent = "Copied ✓";
        }, function () { act.textContent = "Press Ctrl+C"; var r = document.createRange(); r.selectNodeContents(txt); var s = getSelection(); s.removeAllRanges(); s.addRange(r); });
        clearTimeout(timer);
        timer = setTimeout(function () { btn.classList.remove("copied"); act.textContent = "Copy"; }, 1600);
      });
    } else {
      txt.textContent = reg.ca.state === "unconfirmed" ? "Unconfirmed" : "Not stated yet";
    }
  });

  /* ---- social icons: link rule, no href unless stated ---- */
  var LABEL = { x: "X", github: "GitHub" };
  $$(".soc[data-soc]").forEach(function (node) {
    var k = node.dataset.soc, rec = reg[k];
    if (rec.state !== "stated") return;
    var a = document.createElement("a");
    a.className = "soc"; a.href = rec.url; a.target = "_blank"; a.rel = "noopener noreferrer";
    a.setAttribute("aria-label", LABEL[k] + " @" + rec.handle);
    a.setAttribute("data-soc", k);
    a.innerHTML = node.innerHTML;
    node.replaceWith(a);
  });

  /* ---- facts list (register view) ---- */
  var facts = $("#facts-list");
  function row(label, valueNode, state) {
    var d = document.createElement("div"), l = document.createElement("span"), v = document.createElement("span");
    l.textContent = label; v.appendChild(valueNode);
    var st = document.createElement("span"); st.className = "st"; st.textContent = state; v.appendChild(st);
    d.appendChild(l); d.appendChild(v); facts.appendChild(d);
  }
  var text = function (t, wait) { var s = document.createElement("span"); s.textContent = t; if (wait) s.className = "wait-val"; return s; };
  var ch = reg.chain;
  row("Chain", text(ch.name + ", id " + ch.id + " (" + ch.idHex + ")"), "stated");
  row("Currency", text(ch.currency), "stated");
  var ex = document.createElement("a"); ex.href = ch.explorer; ex.target = "_blank"; ex.rel = "noopener"; ex.textContent = ch.explorer.replace("https://", "");
  row("Explorer", ex, "stated");
  row("Contract", reg.ca.state === "stated" ? text(reg.ca.value) : text(reg.ca.state === "unconfirmed" ? "Unconfirmed" : "Not stated yet", true), reg.ca.state);
  ["x", "github"].forEach(function (k) {
    var rec = reg[k], node;
    if (rec.state === "stated") { node = document.createElement("a"); node.href = rec.url; node.target = "_blank"; node.rel = "noopener noreferrer"; node.textContent = "@" + rec.handle; }
    else node = text(rec.state === "unconfirmed" ? "Unconfirmed" : "Not stated yet", true);
    row(LABEL[k], node, rec.state);
  });
  row("Market feed", text(reg.market.state === "stated" ? "GeckoTerminal trending, Elysium" : "Not stated yet", reg.market.state !== "stated"), reg.market.state);

  window.FX.reveal();
  window.Market.init(reg);
})();
