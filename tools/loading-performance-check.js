#!/usr/bin/env node
/* Read-only cold-load sampling, with a fresh headless Chrome profile per run.
 * node tools/loading-performance-check.js [--url URL] [--mobile] [--slow] [--output FILE] [--after-directory]
 * Optional regression guard: --assert-no-eager-media
 * Measurements describe this machine/network, not field Core Web Vitals.
 * No clicks/scrolling: later media and case assets are intentionally excluded.
 */
const fs = require("fs");
const path = require("path");
const os = require("os");
const net = require("net");
const { spawn } = require("child_process");

const args = process.argv.slice(2);
const value = (name, fallback) => args.includes(name) ? args[args.indexOf(name) + 1] : fallback;
const target = new URL(value("--url", "http://127.0.0.1:4180/index.html"));
if (!["http:", "https:"].includes(target.protocol)) throw new Error("Use an HTTP(S) URL.");
const mobile = args.includes("--mobile");
const slow = args.includes("--slow");
const outputFile = value("--output", null);
const assertNoEagerMedia = args.includes("--assert-no-eager-media");
const sampleMs = Number(value("--sample-ms", slow ? "20000" : "12000"));
if (!Number.isFinite(sampleMs) || sampleMs < 1000 || sampleMs > 60000) throw new Error("Sample duration must be 1000–60000 ms.");
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const candidates = [process.env.CHROME_BIN,
  ...[process.env.ProgramFiles, process.env["ProgramFiles(x86)"], process.env.LOCALAPPDATA].filter(Boolean)
    .map((base) => path.join(base, "Google", "Chrome", "Application", "chrome.exe")),
  ...[process.env.ProgramFiles, process.env["ProgramFiles(x86)"]].filter(Boolean)
    .map((base) => path.join(base, "Microsoft", "Edge", "Application", "msedge.exe")),
].filter(Boolean);
const chrome = candidates.find((candidate) => fs.existsSync(candidate));
if (!chrome) throw new Error("Chrome/Edge was not found; set CHROME_BIN.");

const freePort = () => new Promise((resolve, reject) => {
  const server = net.createServer();
  server.on("error", reject);
  server.listen(0, "127.0.0.1", () => { const port = server.address().port; server.close(() => resolve(port)); });
});
const connect = (url) => new Promise((resolve, reject) => {
  const socket = new WebSocket(url);
  const pending = new Map();
  const listeners = new Map();
  let id = 0;
  socket.addEventListener("error", reject);
  socket.addEventListener("open", () => resolve({
    send(method, params = {}) {
      const requestId = ++id;
      return new Promise((res, rej) => {
        pending.set(requestId, { res, rej });
        socket.send(JSON.stringify({ id: requestId, method, params }));
      });
    },
    on(method, fn) { listeners.set(method, fn); },
    close() { socket.close(); },
  }));
  socket.addEventListener("message", ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) {
      const callback = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) callback?.rej(new Error(message.error.message));
      else callback?.res(message.result);
    } else listeners.get(message.method)?.(message.params);
  });
});

(async () => {
  const port = await freePort();
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "lucian-load-check-"));
  const child = spawn(chrome, ["--headless=new", "--no-first-run", "--no-default-browser-check",
    "--disable-background-networking", "--disable-extensions", "--disable-component-update",
    `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "about:blank"], { windowsHide: true, stdio: "ignore" });
  let client;
  try {
    let debuggerUrl;
    for (let n = 0; n < 100; n += 1) {
      try {
        const tabs = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
        debuggerUrl = tabs.find((tab) => tab.type === "page")?.webSocketDebuggerUrl;
        if (debuggerUrl) break;
      } catch (_) { /* Chrome has not started yet. */ }
      await delay(100);
    }
    if (!debuggerUrl) throw new Error("Chrome did not expose the isolated debugging target.");
    client = await connect(debuggerUrl);
    const requests = new Map();
    const errors = [];
    let phase = "initial";
    client.on("Network.requestWillBeSent", (event) => {
      requests.set(event.requestId, { url: event.request.url, type: event.type, start: event.timestamp,
        priority: event.request.initialPriority, transferBytes: 0, phase });
    });
    client.on("Network.responseReceived", (event) => {
      Object.assign(requests.get(event.requestId) || {}, { status: event.response.status,
        mime: event.response.mimeType, cache: event.response.fromDiskCache || false,
        protocol: event.response.protocol, ttfbMs: Math.round((event.timestamp - requests.get(event.requestId)?.start) * 1000) });
    });
    client.on("Network.dataReceived", (event) => {
      const item = requests.get(event.requestId);
      if (item) item.transferBytes += event.encodedDataLength;
    });
    client.on("Network.loadingFinished", (event) => {
      const item = requests.get(event.requestId);
      if (item) Object.assign(item, { complete: true, transferBytes: event.encodedDataLength,
        durationMs: Math.round((event.timestamp - item.start) * 1000) });
    });
    client.on("Network.loadingFailed", (event) => {
      const item = requests.get(event.requestId);
      if (item) Object.assign(item, { failed: event.errorText });
    });
    client.on("Runtime.exceptionThrown", (event) => errors.push(event.exceptionDetails.exception?.description || event.exceptionDetails.text));
    await client.send("Page.enable");
    await client.send("Runtime.enable");
    await client.send("Network.enable");
    await client.send("Network.setCacheDisabled", { cacheDisabled: true });
    await client.send("Emulation.setDeviceMetricsOverride", { width: mobile ? 390 : 1440, height: mobile ? 844 : 900, deviceScaleFactor: mobile ? 2 : 1, mobile });
    if (slow) {
      await client.send("Network.emulateNetworkConditions", { offline: false, latency: 150,
        downloadThroughput: 1.6 * 1024 * 1024 / 8, uploadThroughput: 750 * 1024 / 8, connectionType: "cellular4g" });
      await client.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    }
    await client.send("Page.addScriptToEvaluateOnNewDocument", { source: `
      window.__loadMeasurements = { lcp: [], longTasks: [], shifts: [] };
      for (const [type, field] of [['largest-contentful-paint','lcp'],['longtask','longTasks'],['layout-shift','shifts']]) {
        new PerformanceObserver(list => { for (const entry of list.getEntries()) {
          window.__loadMeasurements[field].push({ startTime:entry.startTime, duration:entry.duration,
            value:entry.value, hadRecentInput:entry.hadRecentInput, size:entry.size,
            element:entry.element?.id || entry.element?.className || '', url:entry.url });
        }}).observe({ type, buffered:true });
      }` });
    await client.send("Page.navigate", { url: target.href });
    await delay(sampleMs);
    const metrics = await client.send("Runtime.evaluate", { returnByValue: true, expression: `(() => {
      const n=performance.getEntriesByType('navigation')[0];
      return { title:document.title, readyState:document.readyState, elapsedMs:performance.now(),
        entryActive:document.body.classList.contains('entry-active'),
        entryVisible:!!document.querySelector('#entry-screen') && getComputedStyle(document.querySelector('#entry-screen')).display !== 'none',
        navigation:n ? { ttfbMs:n.responseStart, domContentLoadedMs:n.domContentLoadedEventEnd, loadMs:n.loadEventEnd } : null,
        paint:performance.getEntriesByType('paint').map(p=>({name:p.name,startTime:p.startTime})),
        measurements:window.__loadMeasurements,
        portrait:(() => {const section=document.querySelector('.portrait-about-wrapper'); const v=section?.querySelector('video');
          const r=section?.getBoundingClientRect(); return {src:v?.getAttribute('src'),readyState:v?.readyState,
            top:r?.top,height:r?.height,fallbackVisible:!section?.classList.contains('is-portrait-video-ready')};})(),
        fonts:[...document.fonts].map(f=>({family:f.family,status:f.status})),
        images:[...document.images].filter(i=>{const r=i.getBoundingClientRect();return r.bottom>0 && r.top<innerHeight;})
          .map(i=>({src:i.currentSrc,complete:i.complete,naturalWidth:i.naturalWidth,renderedWidth:Math.round(i.getBoundingClientRect().width)})) };
    })()` });
    const initialItems = [...requests.values()].filter((item) => /^https?:/.test(item.url));
    const initial = { requestCount: initialItems.length, transferBytes: initialItems.reduce((sum, item) => sum + item.transferBytes, 0) };
    if (args.includes("--after-directory")) {
      const rect = await client.send("Runtime.evaluate", { returnByValue: true,
        expression: `(() => {const b=document.querySelector('[aria-label="Open directory"]'); if(!b)return null; const r=b.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};})()` });
      if (!rect.result.value) throw new Error("The directory button was not found for the optional interaction sample.");
      phase = "after-directory";
      await client.send("Input.dispatchMouseEvent", { type: "mousePressed", button: "left", clickCount: 1, ...rect.result.value });
      await client.send("Input.dispatchMouseEvent", { type: "mouseReleased", button: "left", clickCount: 1, ...rect.result.value });
      await delay(4000);
    }
    const items = [...requests.values()].filter((item) => /^https?:/.test(item.url));
    const total = items.reduce((sum, item) => sum + item.transferBytes, 0);
    const prematureMedia = items.filter(i => i.phase === "initial" && i.type === "Media");
    const violations = assertNoEagerMedia && prematureMedia.length
      ? [`Media requested before interaction: ${prematureMedia.map(i => i.url).join(", ")}`] : [];
    const report = { url: target.href, viewport: mobile ? "390x844@2" : "1440x900@1", sampleMs,
      network: slow ? "simulated 1.6Mbps / 150ms latency / CPU 4x" : "unthrottled local machine connection",
      initial, requestCount: items.length, transferBytes: total, completeRequests: items.filter(i => i.complete).length,
      errors, violations, ...metrics.result.value, requests: items.map(({start, ...item}) => item) };
    if (outputFile) {
      const absoluteOutput = path.resolve(outputFile);
      fs.mkdirSync(path.dirname(absoluteOutput), { recursive: true });
      fs.writeFileSync(absoluteOutput, `${JSON.stringify(report, null, 2)}\n`);
      console.log(JSON.stringify({ output: absoluteOutput, initial, requestCount: report.requestCount,
        transferBytes: total, navigation: report.navigation, paint: report.paint,
        lcp: report.measurements?.lcp.at(-1), longTasks: report.measurements?.longTasks.length,
        failures: items.filter(i => (i.failed && i.failed !== "net::ERR_ABORTED") || i.status >= 400),
        cancelled: items.filter(i => i.failed === "net::ERR_ABORTED").map(i => i.url), errors, violations }, null, 2));
    } else console.log(JSON.stringify(report, null, 2));
    if (violations.length || errors.length || items.some(i => i.status >= 400 || (i.failed && i.failed !== "net::ERR_ABORTED"))) process.exitCode = 1;
  } finally {
    if (client) { await client.send("Browser.close").catch(() => {}); client.close(); }
    child.kill();
    await delay(300);
    // Only this newly-created isolated profile is eligible for cleanup.
    if (path.dirname(profile) === path.resolve(os.tmpdir()) && path.basename(profile).startsWith("lucian-load-check-")) {
      fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
  }
})().catch((error) => { console.error(error.stack || error); process.exitCode = 1; });
