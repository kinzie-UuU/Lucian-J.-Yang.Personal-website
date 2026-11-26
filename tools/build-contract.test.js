const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { spawnSync } = require("node:child_process");

test("release build versions standalone files, rejects stale output and fails before writes on missing input", () => {
  const root = path.resolve(__dirname, "..");
  const tempRoot = path.resolve(os.tmpdir());
  const fixture = fs.mkdtempSync(path.join(tempRoot, "lucian-build-contract-"));
  const copy = (file) => {
    const target = path.join(fixture, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(path.join(root, file), target);
  };
  const run = (...args) => spawnSync(process.execPath, [path.join(fixture, "tools/build.js"), ...args], { encoding: "utf8" });
  try {
    copy("tools/build.js");
    copy("index.html");
    const build = fs.readFileSync(path.join(root, "tools/build.js"), "utf8");
    for (const list of build.matchAll(/const \w+Files = \[([\s\S]*?)\];/g)) {
      for (const file of list[1].matchAll(/"([^"]+)"/g)) copy(file[1]);
    }
    copy("scripts/work-carousel.js");
    copy("styles/work-carousel.css");
    assert.equal(run().status, 0, "fixture build should succeed");
    assert.equal(run("--check").status, 0, "fresh release should pass");
    const originalHtml = fs.readFileSync(path.join(fixture, "index.html"), "utf8");
    fs.appendFileSync(path.join(fixture, "scripts/work-carousel.js"), "\n// fixture-only change\n");
    assert.notEqual(run("--check").status, 0, "standalone change must invalidate HTML version");
    assert.equal(run().status, 0);
    assert.notEqual(fs.readFileSync(path.join(fixture, "index.html"), "utf8"), originalHtml, "standalone version should update automatically");
    fs.appendFileSync(path.join(fixture, "site-data.js"), "\n// fixture-only bundle change\n");
    assert.notEqual(run("--check").status, 0, "source change must invalidate bundle");
    assert.equal(run().status, 0);
    assert.equal(run("--check").status, 0);
    const before = fs.readFileSync(path.join(fixture, "dist/bundle.js"), "utf8");
    fs.unlinkSync(path.join(fixture, "scripts/audio-feedback.js"));
    const missing = run();
    assert.notEqual(missing.status, 0, "missing source must fail the build");
    assert.match(missing.stderr, /Required build input is missing/);
    assert.equal(fs.readFileSync(path.join(fixture, "dist/bundle.js"), "utf8"), before, "failed build must preserve prior output");
  } finally {
    const resolved = path.resolve(fixture);
    assert.ok(resolved.startsWith(`${tempRoot}${path.sep}`));
    fs.rmSync(resolved, { recursive: true, force: true });
  }
});
