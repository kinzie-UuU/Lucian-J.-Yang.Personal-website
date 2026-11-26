# Core Runtime

## Purpose

The core runtime makes the static page behave like a coordinated application while staying framework-free. It initializes global state, language, Hero runtime state, shared audio/cursor helpers, and the bridge used by later feature scripts.

## Owned Files

- `index.html`
- `three.min.js`
- `site-data.js`
- `script.js`
- `scripts/app-bootstrap.js`
- `scripts/runtime-bridge.js`
- `scripts/hero-state-runtime.js`
- `scripts/hero-sequence-runtime.js`

## Load Dependencies

- `three.min.js` must load before Three.js-dependent modules.
- `site-data.js` must load before language, Services, Works, and Gallery consumers.
- `runtime-bridge.js` must load before `app-bootstrap.js`.
- `script.js` must load after `app-bootstrap.js`, because it calls `window.initLucianApp?.()`.

## Runtime APIs

- `window.initLucianApp`
- `window.LucianApp`
- `window.initLucianRuntimeBridge`
- `window.LucianRuntime`
- `window.initHeroStateRuntime`
- `window.initHeroSequenceRuntime`

`window.LucianRuntime` is the shared bridge for sound, language, gallery closing, precision cursor state, field pointer state, Hero reset, Hero resize, and entered-state helpers.

## Audio Lifecycle

- `scripts/audio-feedback.js` exposes `window.LucianAudio`; the runtime bridge preserves its existing sound, tone, background-music, and pause/resume APIs.
- Sound defaults to OFF. Header controls may restore a stored ON preference, but the MP3 and AudioContext are created only on a visible page after real user activation. Entry may record a background-music request without fetching the file.
- Pending `audio.play()` results are checked against the latest playback request, preference, and page visibility. A quick OFF/ON toggle cannot let an earlier Promise restart muted music or pause newer playback.
- Cancelling a volume fade settles its Promise. This prevents an older header mute handler from waiting indefinitely or suspending a newer ON interaction.
- Hidden tabs and `pagehide` immediately pause music and suspend the AudioContext while remembering the request. Automatic visible/pageshow restoration requires the ON preference, previous user activation, and the remembered music request.
- `node tools/audio-runtime.test.js` verifies these lifecycle and race behaviors using the real module with silent media stubs. Browser QA should still toggle SOUND rapidly and check background/foreground restoration.

## Change Checklist

- Keep `index.html` as the single page entry.
- Preserve script order unless all dependent globals are re-audited.
- Add new shared APIs to `docs/RUNTIME_CONTRACTS.md`.
- Avoid making feature modules depend on globals that load later.
- Prefer optional chaining for cross-feature calls.

## QA

```bash
node tools/check-project.js
node --check script.js
node --check site-data.js
```

Then open the page through a local server and confirm the console has no site errors on first load.
