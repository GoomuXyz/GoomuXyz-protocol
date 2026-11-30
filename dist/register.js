window.__GOOMU_CONFIG__ = {
  "chain": {
    "state": "stated",
    "name": "Elysium",
    "id": 99901,
    "idHex": "0x1863d",
    "currency": "HYPE",
    "rpc": "https://rpc.elysium.kinetiq.xyz",
    "explorer": "https://explorer.elysium.kinetiq.xyz"
  },
  "ca": {
    "state": "absent",
    "value": null
  },
  "x": {
    "state": "stated",
    "url": "https://x.com/Untrace_cash"
  },
  "github": {
    "state": "absent",
    "url": null
  },
  "market": {
    "state": "stated",
    "url": "https://api.geckoterminal.com/api/v2/networks/elysium/trending_pools?include=base_token",
    "own": "https://api.dexscreener.com/token-pairs/v1/elysium/"
  }
};
/* Register pattern. Every external fact is one record with a state: stated | absent | unconfirmed.
   Absent and unconfirmed records render inert. The build prepends window.__GOOMU_CONFIG__ (from register.config.json). */
(function () {
  "use strict";
  var CA_RE = /^0x[0-9a-fA-F]{40}$/;

  /* Gate: a 0x hex address of 40 digits passes in any case mix. Mixed case is never rejected for checksum, only wrong shape is. */
  function gateCa(v) { return typeof v === "string" && CA_RE.test(v.trim()); }

  function handleOf(url, host) {
    try {
      var u = new URL(url);
      if (u.protocol !== "https:") return null;
      var h = u.hostname.replace(/^www\./, "");
      if (h !== host && !(host === "x.com" && h === "twitter.com")) return null;
      var seg = u.pathname.split("/").filter(Boolean)[0];
      return seg ? seg.replace(/^@/, "") : null;
    } catch (e) { return null; }
  }

  function link(rec, host) {
    var out = { state: "absent", url: null, handle: null };
    if (!rec || rec.state !== "stated" || !rec.url) return out;
    var handle = handleOf(rec.url, host);
    if (!handle) { out.state = "unconfirmed"; return out; }
    return { state: "stated", url: rec.url, handle: handle };
  }

  function build(cfg) {
    cfg = cfg || {};
    var ca = { state: "absent", value: null };
    if (cfg.ca && cfg.ca.state === "stated") {
      ca = gateCa(cfg.ca.value) ? { state: "stated", value: cfg.ca.value.trim() } : { state: "unconfirmed", value: null };
    }
    var chain = cfg.chain || {};
    return {
      chain: chain,
      ca: ca,
      x: link(cfg.x, "x.com"),
      github: link(cfg.github, "github.com"),
      market: cfg.market && cfg.market.state === "stated" ? cfg.market : { state: "absent", url: null, own: null }
    };
  }

  window.GOOMU = { gateCa: gateCa, build: build, register: build(window.__GOOMU_CONFIG__) };
})();
