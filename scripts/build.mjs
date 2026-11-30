// Static build: src/ -> dist/ (or --out). Zero dependencies.
// Optional proof overrides: --ca 0x... --x https://x.com/handle --github https://github.com/name
import { cpSync, mkdirSync, rmSync, readFileSync, writeFileSync, copyFileSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf("--" + n); return i >= 0 ? args[i + 1] : null; };
const out = resolve(root, opt("out") || "dist");
if (out === root || !out.startsWith(root)) throw new Error("output must live inside the project");

const cfg = JSON.parse(readFileSync(join(root, "register.config.json"), "utf8"));
if (opt("ca")) cfg.ca = { state: "stated", value: opt("ca") };
if (opt("x")) cfg.x = { state: "stated", url: opt("x") };
if (opt("github")) cfg.github = { state: "stated", url: opt("github") };

rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, "js"), { recursive: true });
mkdirSync(join(out, "brand"), { recursive: true });
mkdirSync(join(out, "assets"), { recursive: true });

for (const f of ["index.html", "styles.css", "tokens.css", "favicon.svg"].map((n) => (n === "favicon.svg" ? "assets/favicon.svg" : n))) {
  copyFileSync(join(root, "src", f), join(out, f.replace("assets/", "")));
}
for (const f of ["fx.js", "market.js", "app.js"]) copyFileSync(join(root, "src/js", f), join(out, "js", f));

// register.js = generated config + core logic
writeFileSync(join(out, "register.js"), "window.__GOOMU_CONFIG__ = " + JSON.stringify(cfg, null, 2) + ";\n" + readFileSync(join(root, "src/register.core.js"), "utf8"));

// logo files are copied explicitly; index.html references them as brand/<file>
for (const f of ["logo-wordmark.png", "logo-mark.png"]) {
  const from = join(root, "src/assets", f);
  if (!existsSync(from)) throw new Error("missing logo asset " + f);
  copyFileSync(from, join(out, "brand", f));
}
copyFileSync(join(root, "src/assets/hero-mule.jpg"), join(out, "assets/hero-mule.jpg"));

console.log("built ->", out.replace(root, ".") || ".", opt("ca") ? "(proof: CA stated)" : "");
