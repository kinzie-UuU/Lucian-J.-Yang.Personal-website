#!/usr/bin/env node
// Explicit, read-only release verification. No uploads or site mutations.
const { collectRuntimeAssets } = require("./project-assets");

const main = async () => {
  const supplied = process.argv[2];
  if (!supplied) throw new Error("Usage: node tools/check-deployed-assets.js https://www.lucianyang.cn/");
  const base = new URL(supplied);
  if (!/^https?:$/.test(base.protocol)) throw new Error("Expected an HTTP(S) site URL.");
  const failures = [];
  const assets = ["", ...collectRuntimeAssets().keys()];
  // Three concurrent HEAD requests keep the check bounded without fetching media.
  let cursor = 0;
  await Promise.all(Array.from({ length: 3 }, async () => {
    while (cursor < assets.length) {
      const asset = assets[cursor++];
      const url = new URL(asset, base);
      try {
        const response = await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(20000) });
        if (!response.ok) failures.push(`${response.status} ${url}`);
        else if (asset && /text\/html/i.test(response.headers.get("content-type") || "")) failures.push(`Unexpected HTML for asset ${url}`);
      } catch (error) { failures.push(`${url}: ${error.message}`); }
    }
  }));
  console.log(JSON.stringify({ checked: assets.length, failures }, null, 2));
  if (failures.length) process.exitCode = 1;
};
main().catch((error) => { console.error(error.message); process.exitCode = 1; });
