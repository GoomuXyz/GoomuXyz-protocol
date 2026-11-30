// Gate runner. Exit 0 only if every gate passes. Also builds a CA-stated proof variant to .proof/stated.
import { readFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { join, resolve, dirname, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import vm from "node:vm";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const rd = (p) => readFileSync(join(root, p), "utf8");
const PROOF_CA = "0xAbCdEf0123456789aBcDeF0123456789AbCdEf01"; // mixed case, not a real checksum on purpose
execFileSync(process.execPath, [join(root, "scripts/build.mjs"), "--out", ".proof/stated", "--ca", PROOF_CA,
  "--x", "https://x.com/goomu_proof", "--github", "https://github.com/goomu-proof"], { stdio: "pipe" });

function walk(dir, skip, acc = []) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (skip.some((s) => relative(root, p).replace(/\\/g, "/").startsWith(s))) continue;
    statSync(p).isDirectory() ? walk(p, skip, acc) : acc.push(p);
  }
  return acc;
}
const srcText = ["src/index.html", "src/styles.css", "src/js/fx.js", "src/js/market.js", "src/js/app.js", "src/register.core.js"];
function loadRegister(dir) {
  const win = {}; vm.runInNewContext(readFileSync(join(root, dir, "register.js"), "utf8"), { window: win, URL });
  return win.GOOMU;
}
const need = (c, m) => { if (!c) throw new Error(m); };

const gates = [
  ["dist/index.html exists", () => need(existsSync(join(root, "dist/index.html")), "missing")],
  ["logo wordmark copied into dist/brand", () => need(statSync(join(root, "dist/brand/logo-wordmark.png")).size > 1000, "missing or empty")],
  ["logo mark copied into dist/brand", () => need(statSync(join(root, "dist/brand/logo-mark.png")).size > 1000, "missing or empty")],
  ["index.html references logo with correct relative path", () => {
    const h = rd("dist/index.html"); const m = h.match(/<img[^>]+src="(brand\/logo-wordmark\.png)"/);
    need(m, "no relative <img> for wordmark"); need(existsSync(join(root, "dist", m[1])), "path does not resolve");
  }],
  ["no root-absolute asset paths", () => need(!/(src|href)="\/[^/]/.test(rd("dist/index.html")), "found /path reference")],
  ["favicon.svg 32x32, linked, traced rects", () => {
    const s = rd("dist/favicon.svg"); need(/width="32"/.test(s) && /height="32"/.test(s) && /viewBox="0 0 32 32"/.test(s), "size");
    need((s.match(/<rect/g) || []).length > 10, "not traced"); need(/rel="icon"[^>]+favicon\.svg/.test(rd("dist/index.html")), "not linked");
  }],
  ["hero art copied and referenced", () => { need(existsSync(join(root, "dist/assets/hero-mule.jpg")), "missing"); need(rd("dist/index.html").includes("assets/hero-mule.jpg"), "unreferenced"); }],
  ["all dist scripts/styles referenced exist", () => {
    const h = rd("dist/index.html");
    for (const m of h.matchAll(/(?:src|href)="([^"#:]+\.(?:js|css|svg|png|jpg))"/g)) need(existsSync(join(root, "dist", m[1])), "missing " + m[1]);
  }],
  ["colour literals only in tokens.css (assets excluded)", () => {
    for (const f of srcText) { const bad = rd(f).match(/#[0-9a-fA-F]{3,8}\b/g); need(!bad, f + " has " + bad); }
    need(/--color-ink: #[0-9a-f]{6}/.test(rd("src/tokens.css")), "tokens missing");
  }],
  ["palette provenance comment present", () => need(/Provenance/.test(rd("src/tokens.css")) && /sampled from brand/.test(rd("src/tokens.css")), "no provenance")],
  ["gain/loss tokens match brief", () => { const t = rd("src/tokens.css"); need(t.includes("--color-gain: #16a34a") && t.includes("--color-loss: #dc2626"), "mismatch"); }],
  ["no ch units", () => { for (const f of srcText) need(!/\d(?:\.\d+)?ch\b/.test(rd(f)), f); }],
  ["no dates, timestamps or clock strings", () => {
    const re = /new Date|toLocale(?:Date|Time)String|Date\.now|\b(?:19|20)\d\d\b|\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.? \d|\b\d{1,2}:\d{2}\b|as of|checked/i;
    for (const f of srcText) { const m = rd(f).match(re); need(!m, f + " -> " + (m && m[0])); }
  }],
  ["repo hygiene: no CLAUDE.md, .claude, attribution", () => {
    need(!existsSync(join(root, "CLAUDE.md")) && !existsSync(join(root, ".claude")), "forbidden path");
    const files = walk(root, ["node_modules", ".proof", "brand/", "reference/", "dist/", "scripts/verify.mjs", "src/assets/"]);
    for (const f of files) if (!/\.(png|jpe?g)$/i.test(f)) { const m = readFileSync(f, "utf8").match(/claude|anthropic|co-authored|generated (?:by|with)|\bAI\b/i); need(!m, f + " -> " + (m && m[0])); }
  }],
  ["repo docs: README, whitepaper, MIT LICENSE", () => {
    need(/Elysium/.test(rd("README.md")) && /TBA/.test(rd("README.md")) && /img\.shields\.io/.test(rd("README.md")), "README");
    const w = rd("docs/whitepaper.md"); need(/Vision/i.test(w) && /Tokenomics/i.test(w) && /Phase one/.test(w) && /Phase four/.test(w) && /Team/.test(w), "whitepaper");
    need(/MIT License/.test(rd("LICENSE")) && /Copyright \(c\) 2026 GOOMU/.test(rd("LICENSE")), "LICENSE");
  }],
  ["register: dist has CA absent, X stated (Untrace_cash), GitHub absent", () => {
    const g = loadRegister("dist"); need(g.register.ca.state === "absent" && g.register.x.state === "stated" && g.register.github.state === "absent", "state");
    need(g.register.x.url === "https://x.com/Untrace_cash" && g.register.x.handle === "Untrace_cash" && g.register.github.url === null, "urls");
  }],
  ["gain/loss: only tokens #16a34a/#dc2626 drive change text, zero is neutral", () => {
    const c = rd("src/styles.css"), m = rd("src/js/market.js");
    need(/--color-gain: #16a34a/.test(rd("src/tokens.css")) && /--color-loss: #dc2626/.test(rd("src/tokens.css")), "tokens");
    need(/\.up \{ color: var\(--color-gain\); \} \.dn \{ color: var\(--color-loss\); \}/.test(c) && /\.tk \.c\.up \{ color: var\(--color-gain\)/.test(c) && /\.c\.dn \{ color: var\(--color-loss\)/.test(c), "css");
    need(!/\.(?:up|dn)[^{]*\{[^}]*color:\s+(?!var\(--color-(?:gain|loss)\))/.test(c.replace(/\.na[^}]*\}/g, "")) , "stray colour on up/dn");
    need((m.match(/>= 0 \? "up"/g) || []).length === 0 && /value > 0 \? "up" : value < 0 \? "dn" : "na"/.test(m) && /it\.chg > 0 \? "up" : it\.chg < 0 \? "dn" : "na"/.test(m), "sign logic");
  }],
  ["hero shows brand logo", () => { const h = rd("dist/index.html"); const hero = h.slice(h.indexOf('id="top"'), h.indexOf('id="facts"')); need(/<img[^>]+class="hero-logo[^"]*"[^>]+src="brand\/logo-mark\.png"/.test(hero), "no hero logo"); }],
  ["reference motion parity: shimmer 2.4s, travel 3.2s, h2 clip reveal, numeral reveal, line reveal, rail", () => {
    const c = rd("src/styles.css"), f = rd("src/js/fx.js");
    need(/shimmer 2\.4s ease-in-out infinite/.test(c) && /travel 3\.2s linear infinite/.test(c) && /transform 1\.6s var\(--ease\)/.test(c) && /transform 1\.4s var\(--ease\)/.test(c), "css");
    need(/clipPath/.test(f) && /classList\.add\("in"\)/.test(f) && /lines-in/.test(f) && /\.rail/.test(c) && /class="rail"/.test(rd("src/index.html")), "js/html");
  }],
  ["register: market + chain stated in both builds", () => {
    for (const d of ["dist", ".proof/stated"]) { const r = loadRegister(d).register; need(r.market.state === "stated" && r.chain.id === 99901 && r.chain.currency === "HYPE", d); }
  }],
  ["link rule: no static href for any social; GitHub inert in dist", () => {
    const h = rd("dist/index.html"); need(!/href="https?:\/\/(?:www\.)?(?:x|twitter|github)\.com/.test(h), "href leaked");
    need(!/<span class="soc[^>]*href/.test(h) && /data-soc="github"/.test(h), "soc href");
    const a = rd("dist/js/app.js"); const soc = a.slice(a.indexOf("link rule"), a.indexOf("(register view)"));
    need((soc.match(/\.href = rec\.url/g) || []).length === 1 && soc.indexOf('rec.state !== "stated") return') > -1 && soc.indexOf('rec.state !== "stated") return') < soc.indexOf(".href = rec.url"), "href not gated by state");
  }],
  ["social icons: both present, icon only, inert markup, official paths", () => {
    const h = rd("dist/index.html"); need(/data-soc="x"/.test(h) && /data-soc="github"/.test(h), "icons");
    need(h.includes("M18.244 2.25h3.308l-7.227 8.26") && h.includes("M8 0C3.58 0 0 3.58 0 8c0 3.54"), "official paths");
    const bar = h.slice(h.indexOf('id="social"'), h.indexOf("</header>")); need(!/>\s*(?:X|GitHub)\s*</.test(bar.replace(/<svg[\s\S]*?<\/svg>/g, "")), "text labels");
    need(!/\.social\s*\{[^}]*display:\s*none/.test(rd("src/styles.css")) && !/max-width[^{]*\{[^}]*\.social\s*\{[^}]*none/.test(rd("src/styles.css")), "icons hidden at a breakpoint");
  }],
  ["gate: valid 0x accepted in every case mix, bad shape rejected", () => {
    const g = loadRegister("dist");
    const ok = ["0x" + "a".repeat(40), "0x" + "A".repeat(40), PROOF_CA, "0x597E37295E8Ee74d55969def5007dD5Afb3A6b2a", "0x597e37295e8ee74d55969def5007dd5afb3a6b2a"];
    const no = ["0x" + "a".repeat(39), "0x" + "a".repeat(41), "597E37295E8Ee74d55969def5007dD5Afb3A6b2a", "0x" + "g".repeat(40), "", null];
    for (const v of ok) need(g.gateCa(v), "rejected valid " + v); for (const v of no) need(!g.gateCa(v), "accepted bad " + v);
  }],
  ["branch STATED: ca/x/github become stated, handle derived from URL", () => {
    const r = loadRegister(".proof/stated").register;
    need(r.ca.state === "stated" && r.ca.value === PROOF_CA, "ca"); need(r.x.state === "stated" && r.x.handle === "goomu_proof", "x"); need(r.github.state === "stated" && r.github.handle === "goomu-proof", "gh");
  }],
  ["branch UNCONFIRMED: malformed CA and foreign-host URL stay inert", () => {
    const g = loadRegister("dist");
    const r = g.build({ ca: { state: "stated", value: "0x123" }, x: { state: "stated", url: "https://evil.example/x" }, github: { state: "stated", url: "http://github.com/a" } });
    need(r.ca.state === "unconfirmed" && r.ca.value === null && r.x.state === "unconfirmed" && r.github.state === "unconfirmed", "not inert");
  }],
  ["CA slot at top of header, large font, click-to-copy wired", () => {
    const h = rd("dist/index.html"); need(h.indexOf("data-ca") > h.indexOf("<header") && h.indexOf("data-ca") < h.indexOf("</header>"), "not in header");
    need(/\.ca-slot \.addr \{[^}]*font-size: clamp\(16px, 2\.1vw, 26px\)/.test(rd("src/styles.css")), "font"); need(/writeText/.test(rd("src/js/app.js")) && /Copied/.test(rd("src/js/app.js")), "copy feedback");
    need(/\.top \{ position: fixed/.test(rd("src/styles.css")), "not always visible");
  }],
  ["seat one ABSENT: brand logo tile, dots, non-clickable (no letter tile)", () => {
    const m = rd("src/js/market.js"); const a = m.slice(m.indexOf("function buildOwn"), m.indexOf("state.ownRow = buildOwn"));
    need((a.match(/brandTile\(\)/g) || []).length === 2 && !/letterTile/.test(a), "brand tile"); need(/shell\("div", 1\)/.test(a) && /aria-disabled/.test(a) && /DOTS/.test(a), "inert row");
    need(existsSync(join(root, "dist/brand/logo-mark.png")), "asset");
  }],
  ["seat one STATED: dexscreener, pick top volume pair, pinned, dedup", () => {
    const m = rd("src/js/market.js"); need(/token-pairs\/v1\/elysium\//.test(rd("register.config.json")), "endpoint");
    need(/volume && b\.volume\.h24[\s\S]*?volume && a\.volume\.h24/.test(m) || /sort\(function \(a, b\) \{ return \(\(b\.volume/.test(m), "sort"); need(/x\.addr !== ca/.test(m), "dedup"); need(/own-slot/.test(m) && /slice\(0, 9\)/.test(m), "pin");
    need(/border-left: 2px solid var\(--color-accent\)/.test(rd("src/styles.css")) && /ownPulse/.test(rd("src/styles.css")), "style");
    const vmM = {}; vm.runInNewContext(m.replace(/^[\s\S]*?\(function/, "(function"), { window: vmM, document: { addEventListener() {}, hidden: false }, fetch() {} });
    const own = vmM.Market.normOwn([{ priceUsd: "1", volume: { h24: 5 }, liquidity: { usd: 1 }, priceChange: { h24: 1 } }, { priceUsd: "2", volume: { h24: 90 }, liquidity: { usd: 7 }, priceChange: { h24: -3 } }]);
    need(own.price === 2 && own.vol === 90 && own.liq === 7 && own.chg === -3, "pair selection");
  }],
  ["market: top 10 by volume, normaliser handles null logo", () => {
    const vmM = {}; vm.runInNewContext(rd("src/js/market.js"), { window: vmM, document: { addEventListener() {}, hidden: false }, fetch() {} });
    const data = Array.from({ length: 12 }, (_, i) => ({ id: "elysium_t" + i, attributes: { name: "T" + i + " / Q", base_token_price_usd: "1", price_change_percentage: { h24: "2" }, volume_usd: { h24: String(i) }, reserve_in_usd: "9" }, relationships: { base_token: { data: { id: "elysium_0x" + i } } } }));
    const r = vmM.Market.normGecko({ data, included: [{ id: "elysium_0x11", attributes: { symbol: "Z", name: "Zed", image_url: null, address: "0x11" } }] });
    need(r.length === 10 && r[0].vol === 11 && r[0].symbol === "Z" && r[0].img === null, "normalise");
  }],
  ["market poll: 60s, backoff, visibility pause, immediate refetch", () => {
    const m = rd("src/js/market.js"); need(/POLL_MS = 60000/.test(m) && /Math\.pow\(2, fails - 1\)/.test(m) && /visibilitychange/.test(m) && /document\.hidden/.test(m), "poller");
    need(/api\.geckoterminal\.com\/api\/v2\/networks\/elysium\/trending_pools/.test(rd("register.config.json")), "endpoint");
  }],
  ["market independent of CA: trending poller never reads ca", () => {
    const m = rd("src/js/market.js"); const s = m.slice(m.indexOf("if (reg.market.state"), m.indexOf("/* own-token poller"));
    need(!/\bca\b/.test(s.replace(/\/\*[\s\S]*?\*\//g, "")) , "trending poller references ca");
  }],
  ["error path: dash fallback, last good data kept", () => { const m = rd("src/js/market.js"); need(/DASH = "(?:—|\\u2014)"/.test(m) && /state\.trend \? "Stale, retrying"/.test(m) && /if \(!state\.trend\)/.test(m), "fallback"); }],
  ["skeleton loaders and stagger fade-in", () => { const c = rd("src/styles.css"); need(/@keyframes skel/.test(c) && /\.brow\.enter\.show/.test(c) && /n\+\+ \* 50/.test(rd("src/js/market.js")), "skeleton"); }],
  ["count-up + flash on change", () => need(/FX\.tween/.test(rd("src/js/fx.js")) && /flashUp/.test(rd("src/styles.css")) && /FX\.flash\(c/.test(rd("src/js/market.js")), "missing")],
  ["motion set: spring, parallax, mesh, spotlight, progress, pill dot", () => {
    const f = rd("src/js/fx.js"), c = rd("src/styles.css");
    need(/K = 170, C = 20/.test(f) && /data-depth/.test(f) && /createRadialGradient/.test(f) && /\.spot/.test(f) && /prog/.test(f), "fx"); need(/@keyframes ping/.test(c) && /height: 2px; z-index: 40/.test(c) && /\.spot::after/.test(c), "css");
  }],
  ["reduced motion: every animation has an instant fallback", () => {
    const c = rd("src/styles.css"); need(/@media \(prefers-reduced-motion: reduce\)/.test(c), "no media");
    const blk = c.slice(c.indexOf("@media (prefers-reduced-motion")); need(/animation: none !important/.test(blk) && /\.brow\.own \{ animation: none; \}/.test(blk) && /transition: none !important/.test(blk), "blocks");
    need(/matchMedia\("\(prefers-reduced-motion: reduce\)"\)/.test(rd("src/js/fx.js")) && /FX\.reduce/.test(rd("src/js/market.js")), "js");
  }],
  ["tap targets: social, CA slot, buttons >= 44px", () => { const c = rd("src/styles.css"); need(/\.soc \{[^}]*width: 44px; height: 44px/.test(c) && /\.ca-slot \{[^}]*min-height: 56px/.test(c) && /\.btn \{[^}]*min-height: 44px/.test(c), "sizes"); }],
  ["section order mirrors reference (hero, II, marquee, III, IV, V, VI, closing)", () => {
    const h = rd("dist/index.html"); const order = ['id="top"', 'id="facts"', 'class="marquee"', 'id="how"', 'id="reading"', 'id="board"', 'id="token"', 'id="build"'].map((k) => h.indexOf(k));
    need(order.every((v, i) => v > -1 && (i === 0 || v > order[i - 1])), "order " + order);
  }],
];

let pass = 0; const fails = [];
for (const [name, fn] of gates) { try { fn(); pass++; console.log("  PASS", name); } catch (e) { fails.push(name); console.log("  FAIL", name, "->", e.message); } }
console.log(`\nGATES: ${pass}/${gates.length} passed`);
process.exit(fails.length ? 1 : 0);
