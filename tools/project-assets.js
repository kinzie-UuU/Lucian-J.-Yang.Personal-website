// Shared by local release checks and the optional read-only online asset check.
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const assetExtension = /\.(?:css|js|png|jpe?g|webp|gif|svg|mp4|webm|mp3|wav|woff2?|ttf|otf|ico|glb|gltf)(?:[?#].*)?$/i;

const collectRuntimeAssets = () => {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const canonical = html.match(/<link\b[^>]*rel=["']canonical["'][^>]*href=["']([^"']+)/i)?.[1];
  const site = new URL(canonical || "https://www.lucianyang.cn/");
  const references = new Map();
  const queue = [];
  const add = (raw, source, base = "") => {
    if (!raw || /^(?:data:|blob:|#)/i.test(raw) || /\$\{/.test(raw) || !assetExtension.test(raw)) return;
    let url;
    try { url = new URL(raw, new URL(base || "index.html", site)); } catch (_) { return; }
    if (url.hostname.replace(/^www\./, "") !== site.hostname.replace(/^www\./, "")) return;
    const relative = decodeURIComponent(url.pathname).replace(/^\/+/, "");
    if (!references.has(relative)) {
      references.set(relative, new Set());
      if (/\.(?:css|js)$/.test(relative)) queue.push(relative);
    }
    references.get(relative).add(source);
  };
  // Includes data-src/data-featured-src and same-site Open Graph/Twitter URLs.
  for (const match of html.matchAll(/\b(?:[\w-]*src|poster|href|content)=["']([^"']+)["']/gi)) add(match[1], "index.html");
  for (const match of html.matchAll(/\bsrcset=["']([^"']+)["']/gi)) {
    match[1].split(",").forEach((item) => add(item.trim().split(/\s+/)[0], "index.html srcset"));
  }
  const visited = new Set();
  while (queue.length) {
    const file = queue.shift();
    if (visited.has(file)) continue;
    visited.add(file);
    const full = path.join(root, file);
    if (!fs.existsSync(full)) continue;
    const content = fs.readFileSync(full, "utf8");
    if (file.endsWith(".css")) {
      for (const match of content.matchAll(/url\(\s*["']?([^\s)"']+)["']?\s*\)/gi)) add(match[1], file, file);
    } else {
      // JS asset literals resolve against the page, including data objects in bundles.
      for (const match of content.matchAll(/["'`]((?:\/?(?:images|videos|audio|fonts|models)\/|https?:\/\/)[^"'`\r\n]+)["'`]/g)) add(match[1], file);
    }
  }
  return references;
};

const deploymentExclusions = () => {
  const ignorePath = path.join(root, ".vercelignore");
  if (!fs.existsSync(ignorePath)) return () => false;
  const rules = fs.readFileSync(ignorePath, "utf8").split(/\r?\n/)
    .map((line) => line.trim()).filter((line) => line && !line.startsWith("#"))
    .map((line) => {
      const include = line.startsWith("!");
      let pattern = (include ? line.slice(1) : line).replace(/^\//, "");
      // Slashless gitignore rules match basenames at any depth.
      const basename = !pattern.replace(/\/$/, "").includes("/") && !(include ? line.slice(1) : line).startsWith("/");
      if (pattern.endsWith("/")) pattern += "**";
      let expression = "";
      for (let i = 0; i < pattern.length; i += 1) {
        if (pattern.slice(i, i + 3) === "**/") { expression += "(?:.*/)?"; i += 2; }
        else if (pattern.slice(i, i + 2) === "**") { expression += ".*"; i += 1; }
        else if (pattern[i] === "*") expression += "[^/]*";
        else if (pattern[i] === "?") expression += "[^/]";
        else expression += pattern[i].replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      }
      // A rule matching a directory also excludes its descendants.
      return { include, regex: new RegExp(`${basename ? "(?:^|/)" : "^"}${expression}(?:/|$)`) };
    });
  return (file) => {
    let excluded = false;
    for (const rule of rules) if (rule.regex.test(file)) excluded = !rule.include;
    return excluded;
  };
};

module.exports = { root, collectRuntimeAssets, deploymentExclusions };
