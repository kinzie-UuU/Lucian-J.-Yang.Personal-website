const fs = require("fs");
const path = require("path");
const http = require("http");
const net = require("net");
const { spawn } = require("child_process");
const { deploymentExclusions } = require("./project-assets");

const root = path.resolve(__dirname, "..");
const chromeCandidates = [
  process.env.CHROME_BIN,
  path.join(process.env.ProgramFiles || "", "Google", "Chrome", "Application", "chrome.exe"),
  path.join(process.env["ProgramFiles(x86)"] || "", "Google", "Chrome", "Application", "chrome.exe"),
  path.join(process.env.LOCALAPPDATA || "", "Google", "Chrome", "Application", "chrome.exe"),
  path.join(process.env.ProgramFiles || "", "Microsoft", "Edge", "Application", "msedge.exe"),
  path.join(process.env["ProgramFiles(x86)"] || "", "Microsoft", "Edge", "Application", "msedge.exe"),
].filter(Boolean);

const mime = new Map([
  [".html", "text/html; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"],
  [".css", "text/css; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".png", "image/png"],
  [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"],
  [".webp", "image/webp"],
  [".svg", "image/svg+xml"],
  [".mp4", "video/mp4"],
  [".mp3", "audio/mpeg"],
  [".woff2", "font/woff2"],
]);

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const getFreePort = () => new Promise((resolve, reject) => {
  const server = net.createServer();
  server.listen(0, "127.0.0.1", () => {
    const { port } = server.address();
    server.close(() => resolve(port));
  });
  server.on("error", reject);
});

const startServer = () => {
  const isExcluded = deploymentExclusions();
  const server = http.createServer((request, response) => {
    const requested = decodeURIComponent((request.url || "/").split("?")[0]);
    const safe = path.normalize(requested).replace(/^([/\\])+/, "");
    const filePath = path.resolve(root, safe || "index.html");

    if (filePath !== root && !filePath.startsWith(`${root}${path.sep}`)) {
      response.writeHead(403);
      response.end("Forbidden");
      return;
    }

    const finalPath = fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()
      ? path.join(filePath, "index.html")
      : filePath;

    if (isExcluded(path.relative(root, finalPath).split(path.sep).join("/"))) {
      response.writeHead(404);
      response.end("Excluded from deployment");
      return;
    }

    fs.readFile(finalPath, (error, content) => {
      if (error) {
        response.writeHead(404);
        response.end("Not found");
        return;
      }

      const headers = {
        "Content-Type": mime.get(path.extname(finalPath).toLowerCase()) || "application/octet-stream",
        "Accept-Ranges": "bytes",
      };
      // Media scrub needs the same byte-range contract provided by production.
      if (request.headers.range) {
        const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.range);
        const start = range?.[1] ? Number(range[1]) : Math.max(0, content.length - Number(range?.[2]));
        const end = range?.[1] && range[2] ? Math.min(Number(range[2]), content.length - 1) : content.length - 1;
        if (!range || !(range[1] || range[2]) || !Number.isSafeInteger(start) || start < 0 || start > end) {
          response.writeHead(416, {...headers, 'Content-Range': `bytes */${content.length}`});
          response.end();
          return;
        }
        response.writeHead(206, {...headers, 'Content-Range': `bytes ${start}-${end}/${content.length}`, 'Content-Length': end-start+1});
        response.end(request.method === 'HEAD' ? undefined : content.subarray(start, end+1));
        return;
      }
      response.writeHead(200, {...headers, 'Content-Length': content.length});
      response.end(request.method === 'HEAD' ? undefined : content);
    });
  });

  return new Promise((resolve, reject) => {
    server.listen(0, "127.0.0.1", () => resolve(server));
    server.on("error", reject);
  });
};

const getJson = (url) => new Promise((resolve, reject) => {
  http.get(url, (response) => {
    let body = "";
    response.setEncoding("utf8");
    response.on("data", (chunk) => {
      body += chunk;
    });
    response.on("end", () => {
      try {
        resolve(JSON.parse(body));
      } catch (error) {
        reject(error);
      }
    });
  }).on("error", reject);
});

const waitForCdp = async (port) => {
  const url = `http://127.0.0.1:${port}/json/list`;
  let lastError;

  for (let attempt = 0; attempt < 80; attempt += 1) {
    try {
      const json = await getJson(url);
      const page = Array.isArray(json)
        ? json.find((target) => target.type === "page" && target.webSocketDebuggerUrl)
        : null;
      if (page) return page.webSocketDebuggerUrl;
    } catch (error) {
      lastError = error;
    }

    await delay(100);
  }

  throw lastError || new Error("Chrome DevTools page target did not become ready.");
};

const createCdp = (webSocketUrl) => new Promise((resolve, reject) => {
  const socket = new WebSocket(webSocketUrl);
  let id = 0;
  const pending = new Map();
  const onceListeners = new Map();
  const listeners = new Map();

  socket.addEventListener("open", () => {
    resolve({
      send(method, params = {}) {
        const messageId = ++id;
        socket.send(JSON.stringify({ id: messageId, method, params }));
        return new Promise((res, rej) => pending.set(messageId, { res, rej, method }));
      },
      once(method) {
        return new Promise((res) => {
          if (!onceListeners.has(method)) onceListeners.set(method, []);
          onceListeners.get(method).push(res);
        });
      },
      on(method, callback) {
        if (!listeners.has(method)) listeners.set(method, new Set());
        listeners.get(method).add(callback);
        return () => listeners.get(method)?.delete(callback);
      },
      close() {
        socket.close();
      },
    });
  });

  socket.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);

    if (message.id && pending.has(message.id)) {
      const entry = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) entry.rej(new Error(`${entry.method}: ${message.error.message}`));
      else entry.res(message.result || {});
      return;
    }

    if (message.method && listeners.has(message.method)) {
      listeners.get(message.method).forEach((listener) => listener(message.params || {}));
    }

    if (message.method && onceListeners.has(message.method)) {
      const methodListeners = onceListeners.get(message.method);
      onceListeners.delete(message.method);
      methodListeners.forEach((listener) => listener(message.params || {}));
    }
  });

  socket.addEventListener("error", reject);
});

const evaluate = async (client, expression) => {
  const result = await client.send("Runtime.evaluate", {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });

  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text || "Runtime.evaluate failed.");
  }

  return result.result.value;
};

const describeRemoteValue = (remoteValue) => {
  if ("value" in remoteValue) return String(remoteValue.value);
  if (remoteValue.unserializableValue) return String(remoteValue.unserializableValue);
  return remoteValue.description || remoteValue.type || "";
};

const assert = (condition, message) => {
  if (!condition) throw new Error(message);
};

const waitForState = async (read, predicate, {
  timeoutMs = 3600,
  intervalMs = 80,
  message = "State did not settle.",
} = {}) => {
  const startedAt = Date.now();
  let snapshot = await read();

  while (!predicate(snapshot)) {
    if (Date.now() - startedAt >= timeoutMs) {
      const renderedMessage = typeof message === "function" ? await message(snapshot) : message;
      throw new Error(`${renderedMessage}: ${JSON.stringify(snapshot)}`);
    }
    await delay(intervalMs);
    snapshot = await read();
  }

  return snapshot;
};

const main = async () => {
  const chrome = chromeCandidates.find((candidate) => fs.existsSync(candidate));
  assert(chrome, "Chrome or Edge was not found. Set CHROME_BIN to run this check.");
  assert(typeof WebSocket === "function", "Use Node.js 22+ for the smoke check.");
  const cdpPort = await getFreePort();
  const profile = path.join(require("os").tmpdir(), `lucian-cdp-${Date.now()}`);
  fs.mkdirSync(profile, { recursive: true });
  const server = await startServer();
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = spawn(chrome, [
    "--headless=new", "--disable-dev-shm-usage", "--no-first-run",
    "--no-default-browser-check", `--user-data-dir=${profile}`,
    `--remote-debugging-port=${cdpPort}`, "about:blank",
  ], { stdio: "ignore", windowsHide: true });
  let client;
  try {
    client = await createCdp(await waitForCdp(cdpPort));
    const consoleErrors = [], pageErrors = [], resourceErrors = [];
    await client.send("Page.enable");
    await client.send("Runtime.enable");
    await client.send("Network.enable");
    await client.send("Log.enable");
    client.on("Runtime.consoleAPICalled", ({ type, args = [] }) => {
      if (["error", "assert"].includes(type)) consoleErrors.push(args.map(describeRemoteValue).join(" "));
    });
    client.on("Runtime.exceptionThrown", ({ exceptionDetails }) => {
      pageErrors.push(exceptionDetails?.exception?.description || exceptionDetails?.text || "Runtime exception");
    });
    client.on("Network.responseReceived", ({ response }) => {
      if (response.status >= 400 && response.url.startsWith(base)) resourceErrors.push(`${response.status} ${response.url}`);
    });
    client.on("Log.entryAdded", ({ entry }) => {
      if (entry?.level === "error" && !/favicon\.ico/.test(`${entry.url} ${entry.text}`)) pageErrors.push(entry.text);
    });
    const read = (expression) => evaluate(client, expression);
    const click = (selector) => read(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) throw new Error('Missing control: ' + ${JSON.stringify(selector)}); el.click(); return true; })()`);
    const press = async (key, code = key) => {
      await client.send("Input.dispatchKeyEvent", { type: "keyDown", key, code });
      await client.send("Input.dispatchKeyEvent", { type: "keyUp", key, code });
    };
    const stateUntil = (expression, predicate, message, timeoutMs = 5000) => waitForState(() => read(expression), predicate, { message, timeoutMs });
    const entered = () => stateUntil("({ entered: document.body.classList.contains('has-entered'), locked: document.body.classList.contains('is-entry-scroll-locked') })", (state) => state.entered && !state.locked, "Entry did not complete", 15000);
    const navigate = async () => {
      const loaded = client.once("Page.loadEventFired");
      await client.send("Page.navigate", { url: `${base}/index.html` });
      await Promise.race([loaded, delay(20000).then(() => { throw new Error("Page load timed out"); })]);
      await entered();
      await click('.lang-button[data-lang="zh"]');
    };
    const scrollTo = async (selector) => {
      await read(`document.querySelector(${JSON.stringify(selector)}).scrollIntoView({ block: 'start', behavior: 'instant' }); true;`);
      await delay(400);
    };
    const health = async (label) => {
      const snapshot = await read(`(() => ({
        width: innerWidth,
        overflow: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - innerWidth,
        brokenImages: [...document.images].filter(img => img.currentSrc && img.complete && img.naturalWidth === 0).map(img => img.currentSrc),
        entryLocked: document.body.classList.contains('is-entry-scroll-locked'),
      }))()`);
      assert(snapshot.overflow <= 2, `${label}: horizontal overflow ${JSON.stringify(snapshot)}`);
      assert(!snapshot.brokenImages.length, `${label}: broken images ${JSON.stringify(snapshot)}`);
      assert(!snapshot.entryLocked, `${label}: entry scroll remains locked`);
      return snapshot;
    };
    const carouselIndex = () => read("document.querySelector('#wc-index').textContent.trim()");
    const wheel = async (selector, deltaY) => {
      const point = await read(`(() => { const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return { x: Math.max(2, Math.min(innerWidth - 2, r.left + r.width / 2)), y: Math.max(2, Math.min(innerHeight - 2, r.top + Math.min(r.height / 2, innerHeight / 2))) }; })()`);
      await client.send("Input.dispatchMouseEvent", { type: "mouseMoved", ...point });
      await read("window.__smokeWheel = null; window.addEventListener('wheel', event => { setTimeout(() => { window.__smokeWheel = { target: event.target.className, prevented: event.defaultPrevented, y: scrollY, classes: document.body.className }; }, 0); }, {once:true,capture:true}); true;");
      await client.send("Input.dispatchMouseEvent", { type: "mouseWheel", ...point, deltaX: 0, deltaY });
      await delay(500);
      return await read("window.__smokeWheel");
    };
    const results = [];
    for (const viewport of [{ label: "desktop", width: 1440, height: 1000, mobile: false }, { label: "mobile", width: 390, height: 844, mobile: true }]) {
      await client.send("Emulation.setDeviceMetricsOverride", { width: viewport.width, height: viewport.height, deviceScaleFactor: viewport.mobile ? 2 : 1, mobile: viewport.mobile });
      await client.send("Emulation.setTouchEmulationEnabled", { enabled: viewport.mobile });
      await navigate();
      assert(await read("document.documentElement.lang === 'zh-CN'"), "Chinese language not applied");
      assert(await read("document.querySelectorAll('.wc-card').length === 6"), "Expected six carousel cards");
      assert(await read("document.querySelectorAll('.services-accordion-item').length === 6"), "Expected six services");
      const fullscreenFailure = await read(`(async () => {
        const root = document.documentElement, original = root.requestFullscreen;
        try {
          root.requestFullscreen = async () => { throw new Error('Simulated fullscreen refusal'); };
          document.querySelector('#fullscreen-toggle').click();
          await new Promise(resolve => setTimeout(resolve, 0));
          return {pressed:document.querySelector('#fullscreen-toggle').getAttribute('aria-pressed'),
            notice:document.querySelector('.site-control-status')?.textContent};
        } finally { root.requestFullscreen = original; }
      })()`);
      assert(fullscreenFailure.pressed === 'false' && fullscreenFailure.notice?.includes('无法开启全屏'), 'Fullscreen refusal was not reported truthfully');
      await health(`${viewport.label} entry`);
      if (process.argv.includes('--portrait-only')) {
        await click('.bottom-nav-item[href="#about"]');
        await stateUntil("document.querySelector('#portrait-video').readyState", value => value >= 2, 'Portrait video did not become playable');
        for (let step = 0; step < 4; step += 1) await wheel('.portrait-about-wrapper', 130);
        const portrait = await stateUntil("(() => { const v=document.querySelector('#portrait-video'), s=document.querySelector('.portrait-about-wrapper'); return {time:v.currentTime,duration:v.duration,ready:v.readyState,seeking:v.seeking,seekable:Array.from({length:v.seekable.length},(_,i)=>[v.seekable.start(i),v.seekable.end(i)]),buffered:Array.from({length:v.buffered.length},(_,i)=>[v.buffered.start(i),v.buffered.end(i)]),hidden:document.hidden,reduce:matchMedia('(prefers-reduced-motion: reduce)').matches,top:s.getBoundingClientRect().top,style:s.getAttribute('style'),classes:document.body.className,src:v.currentSrc}; })()", value => value.time > 0.05, 'Portrait scrub did not advance', 6000);
        results.push({viewport:viewport.label, portrait});
        continue;
      }
      if (process.argv.includes('--navigation-only')) {
        await click('.bottom-nav-item[href="#works"]');
        await stateUntil("Math.abs(document.querySelector('#works-infinite').getBoundingClientRect().top)", value => value < 100, "Immediate Entry → Works nav failed");
        await click('#bottom-nav-avatar');
        await stateUntil("Math.abs(document.querySelector('.hero-section').getBoundingClientRect().top)", value => value < 4, "Quick avatar return failed");
        await click('.bottom-nav-item[href="#works"]');
        await stateUntil("Math.abs(document.querySelector('#works-infinite').getBoundingClientRect().top)", value => value < 100, "Immediate Hero → Works nav failed");
        await delay(1000);
        assert(await read("Math.abs(document.querySelector('#works-infinite').getBoundingClientRect().top) < 100"), "Hero guard pulled quick navigation back");
        results.push({ viewport: viewport.label, quickNavigation: true, health: await health(viewport.label) });
        continue;
      }
      if (viewport.mobile) {
        const overlap = await read("(() => { const a = document.querySelector('.hero-footer-clock').getBoundingClientRect(); const b = document.querySelector('.top-meta-tools').getBoundingClientRect(); return Math.max(0, Math.min(a.right,b.right)-Math.max(a.left,b.left)) * Math.max(0, Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)); })()");
        assert(overlap === 0, "Mobile clock overlaps header controls");
      }
      // A fresh page load must replay the entry; the avatar is intentionally Hero return.
      await navigate();
      await click('.bottom-nav-item[href="#works"]');
      await stateUntil("Math.abs(document.querySelector('#works-infinite').getBoundingClientRect().top)", value => value < 100, "Works nav did not reach carousel");
      await click('.wc-next');
      await stateUntil("document.querySelector('#wc-index').textContent.trim()", text => /^02/.test(text), "Carousel next did not advance");
      await read("document.querySelector('.wc-next').focus({preventScroll:true}); true;");
      await press("ArrowRight");
      await stateUntil("document.querySelector('#wc-index').textContent.trim()", text => /^03/.test(text), "Carousel keyboard did not advance");
      await scrollTo('.wc-stage');
      if (viewport.mobile) {
        await read("window.__smokeTouches = []; ['touchstart','touchmove','touchend','touchcancel'].forEach(type => window.addEventListener(type, event => window.__smokeTouches.push({ type, target:event.target.className, y:scrollY }), {once:true,capture:true})); true;");
        const point = await read("(() => { const r = document.querySelector('.wc-stage').getBoundingClientRect(); return { y: Math.max(60, Math.min(innerHeight - 60, r.top + r.height / 2)) }; })()");
        await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 310, y: point.y }] });
        await delay(50);
        await client.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 100, y: point.y }] });
        await delay(50);
        await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
        await stateUntil("({index:document.querySelector('#wc-index').textContent.trim(), events:window.__smokeTouches})", state => /^04/.test(state.index), "Carousel touch did not advance");
        const beforeVertical = await read("scrollY");
        await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 195, y: point.y }] });
        await delay(50);
        await client.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 195, y: Math.max(5, point.y - 140) }] });
        await delay(50);
        await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
        await stateUntil("scrollY", y => y > beforeVertical + 5, "Vertical carousel swipe did not scroll the page");
        assert(/^04/.test(await carouselIndex()), "Vertical swipe changed carousel selection");
      } else {
        const wheelEvent = await wheel('.wc-stage', 160);
        assert(/^04/.test(await carouselIndex()), `Carousel wheel did not advance: ${JSON.stringify(wheelEvent)}`);
      }
      await health(`${viewport.label} carousel`);
      await click('.wc-card[data-i="3"]');
      await stateUntil("document.querySelector('.work-case-overlay')?.classList.contains('is-open')", Boolean, "Carousel card did not open case");
      const beforeCaseWheel = await read("({ y: scrollY, top: document.querySelector('.work-case-overlay').scrollTop, index: document.querySelector('#wc-index').textContent })");
      await wheel('.work-case-overlay', 480);
      const afterCaseWheel = await read("({ y: scrollY, top: document.querySelector('.work-case-overlay').scrollTop, index: document.querySelector('#wc-index').textContent })");
      assert(afterCaseWheel.top > beforeCaseWheel.top, `Case wheel did not scroll case: ${JSON.stringify({beforeCaseWheel, afterCaseWheel})}`);
      assert(afterCaseWheel.index === beforeCaseWheel.index && Math.abs(afterCaseWheel.y - beforeCaseWheel.y) <= 2, "Case wheel moved background carousel/page");
      await wheel('.work-case-overlay', 1100);
      assert(await read("(() => { const r = document.querySelector('[data-case-lang=\"en\"]').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; })()"), "Case language control disappeared after long scroll");
      await press("ArrowRight");
      assert(await carouselIndex() === beforeCaseWheel.index, "Case keyboard moved background carousel");
      const chineseCase = await read("document.querySelector('.work-case-body').textContent");
      await click('[data-case-lang="en"]');
      assert(await read("document.documentElement.lang === 'en'"), "English language not applied");
      assert(await read("document.querySelector('.work-case-body').textContent") !== chineseCase, "Open case did not refresh language");
      assert(await read("[...document.querySelectorAll('.work-case-cover-title, .work-case-cover-side')].every(el => { const r = el.getBoundingClientRect(); return r.left >= -1 && r.right <= innerWidth + 1; })"), "English case cover content extends outside viewport");
      await press("Escape");
      await stateUntil("document.body.classList.contains('work-case-open')", value => !value, "Case Escape did not close");
      await click('.lang-button[data-lang="zh"]');
      for (const category of ['brand', 'aigc']) {
        const selector = `.works-row[data-category="${category}"]`;
        await scrollTo(selector);
        await read(`document.querySelector(${JSON.stringify(selector)}).focus({preventScroll:true}); true;`);
        await press("Enter");
        await stateUntil("document.querySelector('#work-gallery').classList.contains('is-open') && document.querySelectorAll('.work-waterfall-card').length > 0", Boolean, `${category} gallery did not open via keyboard`);
        const chineseGallery = await read("document.querySelector('#work-gallery').textContent");
        assert(await read("document.activeElement.id === 'work-gallery-close'"), "Gallery did not focus its close button");
        assert(await read("document.querySelector('.top-meta').inert"), "Gallery background header is not inert");
        assert(await read("Number.parseFloat(getComputedStyle(document.querySelector('.bottom-nav-dock')).opacity) === 0"), "Gallery background directory remained visible above overlay");
        await click('[data-gallery-lang="en"]');
        assert(await read("document.querySelector('#work-gallery').textContent") !== chineseGallery, `${category} open gallery did not refresh language`);
        assert(await read("document.querySelector('#work-gallery').contains(document.activeElement)"), "Gallery language change lost focus");
        if (viewport.mobile && category === 'brand') {
          const cardPoint = await read("(() => { const rs=[...document.querySelectorAll('.work-waterfall-card')].map(el=>el.getBoundingClientRect()); const r=rs.find(r=>r.bottom>160 && r.top<innerHeight-80 && r.left>=0 && r.right<=innerWidth); if(!r) throw new Error('No visible gallery card: '+JSON.stringify(rs)); return {x:r.left+r.width/2,y:(Math.max(100,r.top)+Math.min(innerHeight-40,r.bottom))/2}; })()");
          await client.send('Input.dispatchTouchEvent', {type:'touchStart',touchPoints:[cardPoint]});
          await client.send('Input.dispatchTouchEvent', {type:'touchCancel',touchPoints:[]});
          assert(await read("!document.querySelector('#work-gallery').classList.contains('is-detail')"), 'Cancelled gallery gesture opened a detail');
          await client.send('Input.dispatchTouchEvent', {type:'touchStart',touchPoints:[cardPoint]});
          await client.send('Input.dispatchTouchEvent', {type:'touchMove',touchPoints:[{x:cardPoint.x+40,y:cardPoint.y}]});
          await client.send('Input.dispatchTouchEvent', {type:'touchEnd',touchPoints:[]});
          assert(await read("!document.querySelector('#work-gallery').classList.contains('is-detail')"), 'Horizontal gallery drag opened a detail');
          // A new keyboard action must work after a cancelled/dragged pointer gesture.
          await read("document.querySelector('.work-waterfall-card').focus({preventScroll:true}); true;");
          await press('Enter');
        } else {
          await click('.work-waterfall-card');
        }
        await stateUntil("document.querySelector('#work-gallery').classList.contains('is-detail')", Boolean, `${category} gallery detail did not open`);
        assert(await read("document.activeElement.id === 'work-gallery-back'"), "Gallery detail did not focus back button");
        await click('#work-gallery-back');
        await stateUntil("document.querySelector('#work-gallery').classList.contains('is-detail')", value => !value, "Gallery back did not return");
        assert(await read("document.activeElement.classList.contains('work-waterfall-card')"), "Gallery back did not restore project focus");
        await click('#work-gallery-close');
        await stateUntil("document.body.classList.contains('work-gallery-open')", value => !value, "Gallery close failed");
        await click('.lang-button[data-lang="zh"]');
      }
      await health(`${viewport.label} galleries`);
      await click('.bottom-nav-item[href="#contact"]');
      await stateUntil("Math.abs(document.querySelector('#contact').getBoundingClientRect().top)", value => value < 100, "Contact nav did not reach section");
      await health(`${viewport.label} contact`);
      await read("document.querySelector('#wechat-qr-trigger').focus({preventScroll:true}); true;");
      await click('#wechat-qr-trigger');
      await stateUntil("document.querySelector('#wechat-qr-modal').getAttribute('aria-hidden') === 'false'", Boolean, "WeChat did not open");
      for (let tab = 0; tab < 4; tab += 1) {
        await press('Tab');
        assert(await read("document.querySelector('#wechat-qr-modal').contains(document.activeElement)"), "WeChat focus escaped to background");
      }
      await press('Escape');
      assert(await read("document.querySelector('#wechat-qr-modal').inert && document.activeElement.matches('#wechat-qr-trigger')"), "WeChat close did not hide controls and restore focus");
      const contact = await read(`(async () => {
        const email = document.querySelector('#contact-email-address');
        const button = document.querySelector('#contact-copy-email');
        const original = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
        let copied = '';
        try {
          Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async text => { copied = text; } } });
          button.click();
          await new Promise(resolve => setTimeout(resolve, 0));
          const success = document.querySelector('#contact-toast').textContent;
          Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => { throw new Error('Simulated clipboard refusal'); } } });
          button.click();
          await new Promise(resolve => setTimeout(resolve, 0));
          const failure = document.querySelector('#contact-toast').textContent;
          return { email: email.textContent.trim(), href: email.getAttribute('href'), formAction: document.querySelector('#contact-form').getAttribute('action'), gmail: document.querySelector('#contact-gmail-link').href, copied, success, failure, selected: getSelection().toString(), width: email.getBoundingClientRect().width };
        } finally { if (original) Object.defineProperty(navigator, 'clipboard', original); else delete navigator.clipboard; }
      })()`);
      assert(contact.width > 0 && contact.email === contact.copied && contact.href === `mailto:${contact.email}`, `Email address/copy mismatch: ${JSON.stringify(contact)}`);
      assert(contact.formAction === contact.href && contact.gmail.startsWith('https://mail.google.com/mail/'), "Contact draft/link target mismatch");
      assert(contact.success.includes('已复制') && contact.failure.includes('无法自动复制') && contact.selected === contact.email, `Clipboard feedback was not truthful: ${JSON.stringify(contact)}`);
      await click('#bottom-nav-avatar');
      await stateUntil("Math.abs(document.querySelector('.hero-section').getBoundingClientRect().top)", value => value < 4, "Avatar did not return to Hero");
      assert(await read("document.body.classList.contains('has-entered')"), "Avatar unexpectedly reset entry");
      await click('.bottom-nav-item[href="#works"]');
      await stateUntil("Math.abs(document.querySelector('#works-infinite').getBoundingClientRect().top)", value => value < 100, "Immediate Hero → Works nav failed");
      await delay(1000);
      assert(await read("Math.abs(document.querySelector('#works-infinite').getBoundingClientRect().top) < 100"), "Hero settle guard pulled Works navigation back");
      if (!viewport.mobile) {
        await click('#bottom-nav-avatar');
        await stateUntil("Math.abs(document.querySelector('.hero-section').getBoundingClientRect().top)", value => value < 4, "Hero return failed before handoff check");
        await delay(1000);
        await wheel('.hero-stage', 160);
        await stateUntil("({active:document.body.classList.contains('hero-about-handoff-active'),settled:document.body.classList.contains('hero-about-handoff-settled'),y:scrollY})", state => !state.active && state.settled && state.y > 0, "Normal Hero/About scroll handoff failed", 6000);
      }
      results.push({ viewport: viewport.label, entryAndReload: true, carousel: true, case: true, gallery: true, health: await health(viewport.label) });
      console.log(`Smoke passed: ${viewport.label}`);
    }
    // Exercise a frozen-document lifecycle at both entry transition boundaries.
    // Synthetic persisted events test our handlers; they do not prove browser BFCache eligibility.
    if (!process.argv.includes('--navigation-only') && !process.argv.includes('--portrait-only')) {
      for (const phase of ['is-entering', 'has-entered']) {
        const injection = await client.send('Page.addScriptToEvaluateOnNewDocument', { source: `
          addEventListener('DOMContentLoaded', () => {
            const observer = new MutationObserver(() => {
              if (!document.body.classList.contains(${JSON.stringify(phase)})) return;
              observer.disconnect();
              setTimeout(() => {
                dispatchEvent(new PageTransitionEvent('pagehide', {persisted:true}));
                dispatchEvent(new PageTransitionEvent('pageshow', {persisted:true}));
                window.__entryRestoreExercised = true;
              }, 50);
            });
            observer.observe(document.body, {attributes:true, attributeFilter:['class']});
          }, {once:true});` });
        await navigate();
        assert(await read('window.__entryRestoreExercised === true'), `Entry restore hook did not run at ${phase}`);
        await click('.bottom-nav-item[href="#works"]');
        await stateUntil("Math.abs(document.querySelector('#works-infinite').getBoundingClientRect().top)", value => value < 100, `Restored ${phase} entry left navigation locked`);
        await client.send('Page.removeScriptToEvaluateOnNewDocument', {identifier:injection.identifier});
      }
      results.push({ entryPersistedLifecycle: true });
      await client.send('Emulation.setEmulatedMedia', {features:[{name:'prefers-reduced-motion',value:'reduce'}]});
      await navigate();
      assert(await read("!document.querySelector('#portrait-video').getAttribute('src')"), 'Reduced-motion entry eagerly loaded portrait video');
      await click('.bottom-nav-item[href="#works"]');
      await stateUntil("Math.abs(document.querySelector('#works-infinite').getBoundingClientRect().top)", value => value < 100, 'Reduced-motion Works navigation failed');
      await click('.works-row[data-category="brand"]');
      await stateUntil("document.querySelector('#work-gallery').classList.contains('is-open')", Boolean, 'Reduced-motion Gallery did not open');
      await delay(100);
      const stillTransform = await read("document.querySelector('.work-waterfall-card').style.transform");
      await delay(180);
      assert(await read("document.querySelector('.work-waterfall-card').style.transform") === stillTransform, 'Reduced-motion Gallery decorations are still moving');
      await client.send('Emulation.setDeviceMetricsOverride', {width:320,height:844,deviceScaleFactor:2,mobile:true});
      await delay(150);
      assert(await read("[...document.querySelectorAll('.work-waterfall-card')].every(el=>{const r=el.getBoundingClientRect(); return r.left>=0 && r.right<=innerWidth;})"), 'Reduced-motion resize clips mobile Gallery cards');
      await click('#work-gallery-close');
      await client.send('Emulation.setEmulatedMedia', {features:[]});
      results.push({ reducedMotionAndMobileGalleryResize: true });
      const deepLoaded = client.once('Page.loadEventFired');
      await client.send('Page.navigate', {url:`${base}/index.html?smoke=deep-link#works`});
      await Promise.race([deepLoaded, delay(15000).then(() => { throw new Error('Deep-link load timed out'); })]);
      await entered();
      await scrollTo('.works-row[data-category="brand"]');
      await read("document.querySelector('.works-row[data-category=\"brand\"]').focus({preventScroll:true}); true;");
      await press('Enter');
      await stateUntil("document.querySelector('#work-gallery').classList.contains('is-open')", Boolean, 'Direct Works link did not open Gallery');
      await delay(2800);
      assert(await read("document.querySelector('#work-gallery').classList.contains('is-open')"), 'Initial hash settle timer closed the open Gallery');
      await click('#work-gallery-close');
      results.push({ initialHashKeepsOverlayOpen: true });
    }
    assert(!resourceErrors.length, `Local resource failures: ${resourceErrors.join(' | ')}`);
    assert(!pageErrors.length, `Page errors: ${pageErrors.join(' | ')}`);
    assert(!consoleErrors.length, `Console errors: ${consoleErrors.join(' | ')}`);
    console.log(JSON.stringify({ ok: true, results, resourceErrors, pageErrors, consoleErrors }, null, 2));
  } finally {
    client?.close();
    browser.kill();
    server.close();
    await delay(300);
    const resolvedProfile = path.resolve(profile);
    const safeTemp = path.resolve(require("os").tmpdir());
    if (resolvedProfile.startsWith(`${safeTemp}${path.sep}`) && fs.existsSync(resolvedProfile)) {
      fs.rmSync(resolvedProfile, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 });
    }
  }
};
main().catch((error) => { console.error(error.stack || error.message); process.exitCode = 1; });
