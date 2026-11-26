// Behavioral lifecycle checks for the real portrait module, with a small DOM
// harness. Browser smoke QA still owns rendering and the natural scroll story.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const source = fs.readFileSync(path.join(__dirname, "../scripts/portrait-motion.js"), "utf8");

const eventTarget = () => {
  const handlers = new Map();
  return {
    addEventListener(name, handler, options) {
      const list = handlers.get(name) || [];
      list.push({ handler, once: options?.once });
      handlers.set(name, list);
    },
    emit(name, extra = {}) {
      for (const entry of [...(handlers.get(name) || [])]) {
        entry.handler({ type: name, ...extra });
        if (entry.once) handlers.set(name, handlers.get(name).filter((item) => item !== entry));
      }
    },
  };
};
const classList = () => {
  const values = new Set();
  return { add: (...items) => items.forEach((item) => values.add(item)),
    remove: (...items) => items.forEach((item) => values.delete(item)),
    contains: (item) => values.has(item),
    toggle(item, state = !values.has(item)) { if (state) values.add(item); else values.delete(item); return state; } };
};

function harness({ reduced = false, saveData = false } = {}) {
  const frames = new Map();
  let frameId = 0;
  let loads = 0;
  let rect = { top: 0, bottom: 0, width: 0, height: 0 };
  const video = Object.assign(eventTarget(), { dataset: { src: "videos/portrait-scrub-60fps-v2.mp4" },
    duration: NaN, readyState: 0, currentTime: 0, seeking: false, pause() {}, load() { loads += 1; } });
  const section = { classList: classList(), style: { setProperty() {} },
    getBoundingClientRect: () => rect, querySelector: () => video, querySelectorAll: () => [] };
  const document = Object.assign(eventTarget(), { hidden: false,
    body: { classList: classList(), scrollTop: 0 }, documentElement: { classList: classList(), scrollTop: 0 },
    querySelector: () => section });
  const preference = Object.assign(eventTarget(), { matches: reduced });
  const connection = Object.assign(eventTarget(), { saveData });
  const requestAnimationFrame = (callback) => { const id = ++frameId; frames.set(id, callback); return id; };
  const cancelAnimationFrame = (id) => frames.delete(id);
  const window = Object.assign(eventTarget(), { innerHeight: 1000, scrollY: 0, pageYOffset: 0,
    requestAnimationFrame, cancelAnimationFrame, matchMedia: () => preference,
    scrollTo({ top }) { window.scrollY = top; }, LucianRuntime: { reducedMotion: reduced } });
  const observers = [];
  class IntersectionObserver {
    constructor(callback) { this.callback = callback; this.observing = false; observers.push(this); }
    observe() { this.observing = true; }
    disconnect() { this.observing = false; }
  }
  window.IntersectionObserver = IntersectionObserver;
  vm.runInNewContext(source, { window, document, navigator: { connection }, IntersectionObserver,
    requestAnimationFrame, cancelAnimationFrame }, { filename: "scripts/portrait-motion.js" });
  return { window, document, video, section, preference, connection, frames, observers,
    get loads() { return loads; },
    enter(top = 1320) { document.body.classList.add("has-entered"); this.position(top); window.emit("lucian:site-entered"); },
    position(top, height = 2600) { rect = { top, height, bottom: top + height, width: 1440 }; },
    tick() { const pending = [...frames]; frames.clear(); pending.forEach(([, callback]) => callback()); },
    ready() { video.duration = 3; video.readyState = 1; video.emit("loadedmetadata"); },
  };
}

{
  const h = harness();
  assert.equal(h.loads, 0, "Entry's display:none rect must not load video");
  assert.equal(h.frames.size, 0, "Entry must not run portrait animation loops");
  h.enter();
  assert.equal(h.loads, 0, "Hero at rest must not preload the later portrait video");
  assert.equal(h.frames.size, 0);
  h.position(1050);
  h.window.emit("resize");
  assert.equal(h.loads, 1, "Approaching About should load video exactly once");
  assert.equal(h.frames.size, 1, "Rendering can start while video metadata is pending");
  h.ready();
  assert.equal(h.frames.size, 2, "Ready video adds one scrub loop");
  assert.equal(h.section.classList.contains("is-portrait-video-ready"), false, "Metadata must not hide the fallback before a frame exists");
  h.video.readyState = 3;
  h.video.emit("canplay");
  assert.equal(h.section.classList.contains("is-portrait-video-ready"), true);
  for (let index = 0; index < 4; index += 1) h.window.emit("resize");
  assert.equal(h.frames.size, 2, "Repeated wake-up events must not duplicate loops");
  h.tick();
  assert.equal(h.frames.size, 2);
  h.position(-4000);
  h.window.emit("resize");
  assert.equal(h.frames.size, 0, "Far-offscreen About must stop both loops");
  h.position(1000);
  h.window.emit("resize");
  assert.equal(h.frames.size, 2);
  h.document.hidden = true;
  h.document.emit("visibilitychange");
  assert.equal(h.frames.size, 0, "Hidden tabs must stop both loops");
  h.document.hidden = false;
  h.document.emit("visibilitychange");
  assert.equal(h.frames.size, 2, "Returning to a visible About must resume both loops");
  h.window.emit("pagehide", { persisted: true });
  assert.equal(h.frames.size, 0);
  assert.equal(h.observers[0].observing, false);
  h.window.emit("pageshow", { persisted: true });
  assert.equal(h.frames.size, 2, "BFCache pageshow must resume rather than leave the scrub cancelled");
  assert.equal(h.observers[0].observing, true);
  assert.equal(h.loads, 1);
}
for (const option of [{ reduced: true }, { saveData: true }]) {
  const h = harness(option);
  h.enter(1000);
  h.window.LucianAboutMotion.primeEntry();
  assert.equal(h.loads, 0, "Reduced motion/Save-Data must retain the image fallback");
  assert.equal(h.frames.size, 1, "No video scrub loop without allowed video playback");
  h.position(-4000);
  h.window.emit("resize");
  assert.equal(h.frames.size, 0);
}
{
  const h = harness();
  h.enter();
  h.window.LucianAboutMotion.primeEntry();
  assert.equal(h.loads, 1, "Explicit Hero handoff preparation can request the video before intersection");
}
console.log("Portrait lifecycle checks passed: loading gates, one loop per function, visibility, BFCache, and preference fallbacks.");
