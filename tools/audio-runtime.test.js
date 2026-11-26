// Exercise the real audio runtime without downloading media or making sound.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const source = fs.readFileSync(path.join(__dirname, "../scripts/audio-feedback.js"), "utf8");

const eventTarget = () => {
  const listeners = new Map();
  return {
    addEventListener(name, fn) { const list = listeners.get(name) || []; list.push(fn); listeners.set(name, list); },
    emit(name, detail = {}) { (listeners.get(name) || []).forEach((fn) => fn({ type: name, ...detail })); },
  };
};
const flush = async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); };
const mustSettle = async (promise) => {
  let timer;
  try { return await Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("Cancelled audio fade left its Promise pending")), 100); })]); }
  finally { clearTimeout(timer); }
};
function harness() {
  const audio = [];
  const contexts = [];
  const frames = new Map();
  const classes = new Set();
  let now = 1000;
  let frameId = 0;
  class Audio {
    constructor() { this.volume = 1; this.paused = true; this.pending = []; audio.push(this); }
    play() { return new Promise((resolve, reject) => this.pending.push({ resolve, reject })); }
    pause() { this.paused = true; }
    finish(index = 0) { const [pending] = this.pending.splice(index, 1); assert.ok(pending, "Expected a pending play()"); this.paused = false; pending.resolve(); }
  }
  class AudioContext {
    constructor() { this.state = "suspended"; contexts.push(this); }
    async resume() { this.state = "running"; }
    async suspend() { this.state = "suspended"; }
  }
  const navigator = { userActivation: { isActive: false, hasBeenActive: false } };
  const document = Object.assign(eventTarget(), { hidden: false, body: { classList: {
    add(name) { classes.add(name); }, remove(name) { classes.delete(name); }, contains(name) { return classes.has(name); },
  } } });
  const requestAnimationFrame = (fn) => { const id = ++frameId; frames.set(id, fn); return id; };
  const cancelAnimationFrame = (id) => frames.delete(id);
  const window = Object.assign(eventTarget(), { AudioContext });
  vm.runInNewContext(source, { window, document, navigator, Audio, performance: { now: () => now },
    requestAnimationFrame, cancelAnimationFrame }, { filename: "scripts/audio-feedback.js" });
  return { api: window.LucianAudio, window, document, navigator, audio, contexts, frames, classes,
    activate() { navigator.userActivation.hasBeenActive = true; },
    tick(ms = 1000) { now += ms; const pending = [...frames.values()]; frames.clear(); pending.forEach((fn) => fn(now)); },
  };
}

(async () => {
  {
    const h = harness();
    assert.equal(h.api.isSoundEnabled(), false, "Default preference must be OFF");
    assert.equal(await h.api.startBackgroundMusic(), false);
    assert.equal(h.api.isBackgroundMusicRequested(), true, "Entry can preserve its future music request");
    h.api.setSoundEnabled(true); // Simulate a previously stored ON preference, with no gesture.
    assert.equal(await h.api.getAudioContext(), null);
    h.document.hidden = true;
    h.document.emit("visibilitychange");
    h.document.hidden = false;
    h.document.emit("visibilitychange");
    h.window.emit("pageshow");
    assert.equal(h.audio.length, 0, "Stored preference alone must not create/download the MP3");
    assert.equal(h.contexts.length, 0);
    h.activate();
    h.document.hidden = true;
    assert.equal(await h.api.startBackgroundMusic(), false);
    assert.equal(h.audio.length, 0, "Hidden pages must not create the MP3 even after activation");
  }
  {
    const h = harness();
    h.activate();
    h.api.setSoundEnabled(true);
    const first = h.api.startBackgroundMusic();
    h.api.setSoundEnabled(false);
    h.audio[0].finish();
    assert.equal(await first, false, "An old play() completion must lose to OFF");
    h.tick();
    assert.equal(h.audio[0].paused, true);
    assert.equal(h.audio[0].volume, 0);
    assert.equal(h.classes.has("music-active"), false);
  }
  {
    const h = harness();
    h.activate();
    h.api.setSoundEnabled(true);
    const playing = h.api.startBackgroundMusic({ fade: false });
    h.audio[0].finish();
    assert.equal(await playing, true);
    await h.api.getAudioContext();
    const pause = h.api.pauseBackgroundMusic({ remember: true });
    const resumed = h.api.resumeBackgroundMusic();
    await mustSettle(pause);
    await h.api.suspendAudioContext(); // A stale header OFF handler continuing after a new ON click.
    assert.equal(h.contexts[0].state, "running");
    h.audio[0].finish();
    assert.equal(await resumed, true);
    h.tick();
    assert.equal(h.audio[0].volume, 0.24);
    assert.equal(h.audio[0].paused, false);
  }
  {
    const h = harness();
    h.activate();
    h.api.setSoundEnabled(true);
    const stale = h.api.startBackgroundMusic();
    h.api.setSoundEnabled(false);
    h.api.setSoundEnabled(true);
    h.audio[0].finish(1); // New ON resolves before the older request.
    await flush();
    h.audio[0].finish();
    assert.equal(await stale, false);
    h.tick();
    assert.equal(h.audio[0].paused, false, "Stale completion must not pause a newer ON request");
    assert.equal(h.audio[0].volume, 0.24);
  }
  {
    const h = harness();
    h.activate();
    h.api.setSoundEnabled(true);
    const playing = h.api.startBackgroundMusic({ fade: false });
    h.audio[0].finish();
    await playing;
    await h.api.getAudioContext();
    h.document.hidden = true;
    h.document.emit("visibilitychange");
    await flush();
    assert.equal(h.audio[0].paused, true);
    assert.equal(h.contexts[0].state, "suspended");
    assert.equal(h.frames.size, 0);
    assert.equal(h.api.isBackgroundMusicRequested(), true);
    h.document.hidden = false;
    h.document.emit("visibilitychange");
    h.audio[0].finish();
    await flush();
    assert.equal(h.audio[0].paused, false);
    assert.equal(h.contexts[0].state, "running");
    h.window.emit("pagehide", { persisted: true });
    await flush();
    assert.equal(h.audio[0].paused, true);
    h.window.emit("pageshow", { persisted: true });
    h.audio[0].finish();
    await flush();
    assert.equal(h.audio[0].paused, false);
    h.document.hidden = true;
    h.document.emit("visibilitychange");
    h.api.setSoundEnabled(false);
    h.document.hidden = false;
    h.document.emit("visibilitychange");
    h.window.emit("pageshow", { persisted: true });
    assert.equal(h.audio[0].pending.length, 0, "Returning to the page must not override OFF");
    assert.equal(h.audio[0].paused, true);
  }
  console.log("Audio runtime checks passed: default OFF, activation/visibility gates, play races, cancelled fades, and lifecycle restoration.");
})().catch((error) => { console.error(error); process.exitCode = 1; });
