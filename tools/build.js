#!/usr/bin/env node
/**
 * Simple concatenation bundler.
 * Merges app scripts + vendor scripts into two JS files,
 * and all stylesheets into one CSS file:
 *   dist/vendor.js   — GSAP and MorphSVGPlugin
 *   dist/bundle.js   — all app scripts in exact HTML load order
 *   dist/bundle.css  — all stylesheets in exact HTML load order
 *
 * Run: node tools/build.js (write) / node tools/build.js --check (read only)
 */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const ROOT = path.resolve(__dirname, "..");
const DIST = path.join(ROOT, "dist");

const checkOnly = process.argv.includes("--check");
const normalize = (source) => source.replace(/\r\n/g, "\n");
const hashOf = (source) => crypto.createHash("md5").update(normalize(source)).digest("hex").slice(0, 8);

const read = (rel) => {
  const full = path.join(ROOT, rel);
  if (!fs.existsSync(full)) {
    throw new Error(`Required build input is missing: ${rel}`);
  }
  return normalize(fs.readFileSync(full, "utf8"));
};

const minifyCss = (css) => css
  .replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/\s*\n\s*/g, " ")
  .replace(/\s{2,}/g, " ")
  .replace(/\s*([{};,])\s*/g, "$1")
  .replace(/:\s+/g, ":")
  .replace(/;}/g, "}")
  .trim();

const concat = (files, label, { minify = false } = {}) => {
  const parts = files.map((f) => {
    const src = read(f);
    if (!src) return "";
    return `/* --- ${f} --- */\n${src}\n`;
  });
  const joined = parts.join("\n");
  const result = minify ? minifyCss(joined) : joined;
  const hash = hashOf(result);
  console.log(`  ${label}: ${files.length} files, ${(result.length / 1024).toFixed(1)} KB, hash=${hash}`);
  return { result, hash };
};

// ── Vendor bundle (current DOM carousel needs GSAP, not Three.js) ─────────
const vendorFiles = [
  "scripts/vendor/gsap/gsap.min.js",
  "scripts/vendor/gsap/MorphSVGPlugin.min.js",
];

// ── App bundle (exact order from index.html) ──────────────────────────────
const appFiles = [
  "site-data.js",
  "scripts/audio-feedback.js",
  "scripts/hero-state-runtime.js",
  "scripts/hero-sequence-runtime.js",
  "scripts/runtime-bridge.js",
  "scripts/app-bootstrap.js",
  "scripts/static-text-runtime.js",
  "scripts/language-runtime.js",
  "scripts/flip-text.js",
  "script.js",
  "scripts/services-scroll-story.js",
  "scripts/work-gallery.js",
  "scripts/work-case-data.js",
  "scripts/work-case.js",
  "scripts/scrambled-text.js",
  "scripts/header-controls.js",
  "scripts/hero-tv-controls.js",
  "scripts/language-controls.js",
  "scripts/contact-interactions.js",
  "scripts/scroll-type-effects.js",
  "scripts/reveal-effects.js",
  "scripts/precision-cursor.js",
  "scripts/works-hover-preview.js",
  "scripts/work-category-showcase.js",
  "scripts/section-flow.js",
  "scripts/site-clock.js",
  "scripts/bottom-nav-scroll-spy.js",
  "scripts/clients-marquee.js",
  "scripts/clients-title-interaction.js",
  "scripts/portrait-motion.js",
  "scripts/scroll-curtain-transitions.js",
  "scripts/entry-key-model.js",
  "scripts/entry-hero-experience.js",
];

// ── CSS bundle ────────────────────────────────────────────────────────────
const cssFiles = [
  "styles/fonts.css",
  "styles.css",
  "styles/cursor.css",
  "styles/typography.css",
  "styles/home.css",
  "styles/entry-hero-experience.css",
  "styles/about.css",
  "styles/services.css",
  "styles/works.css",
  "styles/clients.css",
  "styles/work-gallery.css",
  "styles/work-case.css",
  "styles/contact.css",
  "styles/navigation.css",
  "styles/responsive.css",
  "styles/shared-motion.css",
];

console.log(checkOnly ? "Checking source, bundles and HTML versions…" : "Building bundles…");

const vendor = concat(vendorFiles, "vendor.js");
const app    = concat(appFiles,    "bundle.js");
const css    = concat(cssFiles,    "bundle.css", { minify: true });

const outputs = new Map([
  ["dist/vendor.js", vendor.result],
  ["dist/bundle.js", app.result],
  ["dist/bundle.css", css.result],
]);
const indexPath = path.join(ROOT, "index.html");
const html = read("index.html");
const versionedHtml = html.replace(/(<(?:script|link)\b[^>]*?\b(?:src|href)=["'])([^"']+)(["'])/gi, (match, prefix, ref, suffix) => {
  if (/^(?:https?:|data:|\/\/)/i.test(ref)) return match;
  const url = new URL(ref, "https://local.invalid/");
  if (!/\.(?:js|css)$/i.test(url.pathname)) return match;
  const relative = decodeURIComponent(url.pathname).replace(/^\/+/, "");
  const content = outputs.has(relative) ? outputs.get(relative) : read(relative);
  url.searchParams.set("v", hashOf(content));
  const rawPath = ref.split(/[?#]/)[0];
  return `${prefix}${rawPath}${url.search}${url.hash}${suffix}`;
});
const manifest = {
  vendor: vendor.hash,
  bundle: app.hash,
  css:    css.hash,
};
if (checkOnly) {
  const mismatches = [];
  for (const [file, expected] of outputs) {
    if (!fs.existsSync(path.join(ROOT, file)) || read(file) !== expected) mismatches.push(file);
  }
  if (html !== versionedHtml) mismatches.push("index.html CSS/JS versions");
  let saved = {};
  try { saved = JSON.parse(read("dist/manifest.json")); } catch (_) { /* reported below */ }
  if (Object.entries(manifest).some(([key, value]) => saved[key] !== value)) mismatches.push("dist/manifest.json");
  if (mismatches.length) throw new Error(`Build is stale: ${mismatches.join(", ")}. Run node tools/build.js.`);
  console.log("Build check passed: source → dist → HTML versions.");
} else {
  fs.mkdirSync(DIST, { recursive: true });
  for (const [file, content] of outputs) fs.writeFileSync(path.join(ROOT, file), content, "utf8");
  fs.writeFileSync(path.join(DIST, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
  fs.writeFileSync(indexPath, versionedHtml, "utf8");
  console.log("Built dist files and updated every local CSS/JS version in index.html.");
}
