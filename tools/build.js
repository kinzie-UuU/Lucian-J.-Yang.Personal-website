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

const REGEX_PREV_KEYWORDS = new Set([
  "return", "case", "throw", "in", "of", "typeof", "void", "delete",
  "else", "do", "new", "yield", "await", "instanceof",
]);
const REGEX_PREV_CHARS = new Set("=(,[!&|?:;{}~^+-*%<>".split(""));

const minifyJs = (source) => {
  const out = [];
  const templateBraceDepths = [];
  let i = 0;
  const len = source.length;
  let lastToken = "";
  let lineStart = true;

  const isIdentChar = (ch) => /[A-Za-z0-9_$]/.test(ch);
  const canStartRegex = () => (
    !lastToken
    || REGEX_PREV_CHARS.has(lastToken)
    || REGEX_PREV_KEYWORDS.has(lastToken)
  );

  while (i < len) {
    const ch = source[i];
    const next = source[i + 1];

    // Single-line comment
    if (ch === "/" && next === "/") {
      i += 2;
      while (i < len && source[i] !== "\n") i += 1;
      continue;
    }

    // Multi-line comment
    if (ch === "/" && next === "*") {
      i += 2;
      while (i < len && !(source[i] === "*" && source[i + 1] === "/")) i += 1;
      i += 2;
      if (!lineStart && out.length && out[out.length - 1] !== " " && out[out.length - 1] !== "\n") {
        out.push(" ");
      }
      continue;
    }

    // Strings
    if (ch === "'" || ch === '"') {
      const quote = ch;
      let token = ch;
      i += 1;
      while (i < len) {
        const c = source[i];
        token += c;
        i += 1;
        if (c === "\\" && i < len) {
          token += source[i];
          i += 1;
        } else if (c === quote) {
          break;
        }
      }
      out.push(token);
      lastToken = "STR";
      lineStart = false;
      continue;
    }

    // Template literal start or continuation
    if (ch === "`") {
      let token = ch;
      i += 1;
      while (i < len) {
        const c = source[i];
        if (c === "\\" && i + 1 < len) {
          token += c + source[i + 1];
          i += 2;
        } else if (c === "$" && source[i + 1] === "{") {
          token += "${";
          i += 2;
          templateBraceDepths.push(0);
          break;
        } else if (c === "`") {
          token += "`";
          i += 1;
          break;
        } else {
          token += c;
          i += 1;
        }
      }
      out.push(token);
      lastToken = token.endsWith("${") ? "{" : "STR";
      lineStart = false;
      continue;
    }

    // Track braces inside template literal expressions
    if (templateBraceDepths.length > 0) {
      if (ch === "{") {
        templateBraceDepths[templateBraceDepths.length - 1] += 1;
      } else if (ch === "}") {
        if (templateBraceDepths[templateBraceDepths.length - 1] === 0) {
          templateBraceDepths.pop();
          let token = "}";
          i += 1;
          while (i < len) {
            const c = source[i];
            if (c === "\\" && i + 1 < len) {
              token += c + source[i + 1];
              i += 2;
            } else if (c === "$" && source[i + 1] === "{") {
              token += "${";
              i += 2;
              templateBraceDepths.push(0);
              break;
            } else if (c === "`") {
              token += "`";
              i += 1;
              break;
            } else {
              token += c;
              i += 1;
            }
          }
          out.push(token);
          lastToken = token.endsWith("${") ? "{" : "STR";
          lineStart = false;
          continue;
        }
        templateBraceDepths[templateBraceDepths.length - 1] -= 1;
      }
    }

    // Regex literal
    if (ch === "/" && canStartRegex()) {
      let token = ch;
      let inClass = false;
      i += 1;
      while (i < len) {
        const c = source[i];
        token += c;
        i += 1;
        if (c === "\\" && i < len) {
          token += source[i];
          i += 1;
        } else if (c === "[") {
          inClass = true;
        } else if (c === "]") {
          inClass = false;
        } else if (c === "/" && !inClass) {
          while (i < len && /[a-z]/i.test(source[i])) {
            token += source[i];
            i += 1;
          }
          break;
        }
      }
      out.push(token);
      lastToken = "REGEX";
      lineStart = false;
      continue;
    }

    // Newlines: collapse blank lines and trailing spaces
    if (ch === "\n") {
      while (out.length && out[out.length - 1] === " ") out.pop();
      if (out.length && out[out.length - 1] !== "\n") out.push("\n");
      lineStart = true;
      i += 1;
      continue;
    }

    // Horizontal whitespace: drop leading indentation, collapse runs to single space
    if (ch === " " || ch === "\t" || ch === "\r") {
      i += 1;
      if (!lineStart && out.length && out[out.length - 1] !== " " && out[out.length - 1] !== "\n") {
        out.push(" ");
      }
      continue;
    }

    // Identifiers / keywords
    if (isIdentChar(ch)) {
      let word = ch;
      i += 1;
      while (i < len && isIdentChar(source[i])) {
        word += source[i];
        i += 1;
      }
      out.push(word);
      lastToken = word;
      lineStart = false;
      continue;
    }

    // Other punctuation / operators
    out.push(ch);
    lastToken = ch;
    lineStart = false;
    i += 1;
  }

  return out.join("").trim() + "\n";
};

const concat = (files, label, { minify = false, minifyMode = null } = {}) => {
  const parts = files.map((f) => {
    const src = read(f);
    if (!src) return "";
    return `/* --- ${f} --- */\n${src}\n`;
  });
  const joined = parts.join("\n");
  const mode = minifyMode || (minify ? "css" : null);
  const result = mode === "css" ? minifyCss(joined) : mode === "js" ? minifyJs(joined) : joined;
  const hash = hashOf(result);
  const sourceHash = hashOf(joined);
  console.log(`  ${label}: ${files.length} files, ${(result.length / 1024).toFixed(1)} KB, hash=${hash}`);
  return { result, hash, sourceHash };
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
const app    = concat(appFiles,    "bundle.js",  { minifyMode: "js" });
const css    = concat(cssFiles,    "bundle.css", { minifyMode: "css" });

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
  bundleSource: app.sourceHash,
  css:    css.hash,
  cssSource: css.sourceHash,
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
