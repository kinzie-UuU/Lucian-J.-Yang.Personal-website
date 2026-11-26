# Current QA checklist

## Build and deployment resources

- [ ] `node tools/build.js` regenerates bundles and HTML content versions.
- [ ] `node tools/build.js --check` passes without writing.
- [ ] If the release tools changed, `node --test tools/build-contract.test.js` passes (isolated fixture; no project build writes).
- [ ] `node tools/check-project.js` passes, including deployment exclusions and social images.
- [ ] All touched JavaScript passes `node --check`.
- [ ] Local server opens the page without site console errors or missing resources.
- [ ] After an authorized deployment, verify the actual domain/release and run `node tools/check-deployed-assets.js https://www.lucianyang.cn/` as appropriate.

## Entry / Hero / About

- [ ] Year marquee and progress appear, then auto-enter on desktop and mobile.
- [ ] Reload starts Entry again and releases scroll normally after entry.
- [ ] Entry wheel/touch gesture also enters.
- [ ] Avatar returns to Hero; it does not promise Entry replay.
- [ ] CRT packaging image and wordmark fit the screen.
- [ ] Hero/About down/up curtain handoffs finish without stuck scroll or overlay.
- [ ] Portrait fallback displays; video loads near About and scrubs as expected.
- [ ] Fresh idle entry requests no MP4/MP3. Sound defaults off, respects saved preference, and starts only after activation.
- [ ] Back/Forward and background-tab return preserve navigation, scroll release, and a single portrait animation loop.

## Services / Works

- [ ] Six service accordion panels react to hover/focus/click and language change.
- [ ] Natural scrolling reaches Works.
- [ ] Six carousel cards respond to arrows, keyboard, wheel, and mobile swipe.
- [ ] First/last carousel boundaries release wheel scrolling.
- [ ] Clicking an active card opens the matching case; selecting another card updates the image/title coherently.
- [ ] Every featured row shows a working hover image; no excluded JPG is referenced.
- [ ] Case overlay scrolls internally with wheel/touch/keyboard; the background carousel/page does not move.
- [ ] Open case copy refreshes between Chinese and English.
- [ ] Case Escape/close works and returns focus without a stuck page lock.
- [ ] Brand and AI rows/cards open their Gallery by click and keyboard.
- [ ] Gallery browse/detail/back/close works; open Gallery text refreshes on language change.
- [ ] Case close/language controls remain on screen after long internal scrolling; English cover title/description fit 320px and 390px widths.
- [ ] Gallery focuses close on entry, back on detail, and the originating project on return. Internal language buttons remain usable while background controls are inert.
- [ ] Gallery horizontal drag or pointer cancellation does not open a detail; browser Ctrl-wheel zoom is not intercepted.
- [ ] Services intro and cards do not overlap at 1280/1440px; English details fit mobile, and keyboard arrows/Home/End select panels.

## Navigation / Contact / Clients

- [ ] Bottom dock expands and reaches About, Services, Works, and Contact.
- [ ] Chinese/English update the header, carousel, rows, overlays, Services, and Contact.
- [ ] Email address is visible; copy success and clipboard refusal produce truthful feedback.
- [ ] Contact form creates an email draft with the expected recipient/subject/body; no sent-mail claim appears.
- [ ] Gmail alternative, social links, and QR modal work. Automation must not send mail or launch actual compose applications.
- [ ] Client marquee stops when outside the viewport or reduced motion is requested.
- [ ] WeChat loads its QR image on demand, traps focus, closes with Escape/backdrop, and restores focus to its trigger. Closed modal controls are not tabbable.
- [ ] Rapid sound toggles and switching tabs do not restart muted music; unsupported/refused fullscreen reports its actual state.

## Desktop / mobile

- [ ] No horizontal document overflow at 1440px or 390px widths.
- [ ] Top controls remain readable and do not overlap the clock.
- [ ] Carousel, rows, portrait, Services, case/gallery, and Contact fit the viewport.
- [ ] Touch scrolling stays in the active overlay.

## Automated browser smoke

Run `node tools/runtime-smoke-check.js` with Node.js 22+ and Chrome/Edge installed (`CHROME_BIN` may override its location). It creates an isolated temporary browser profile and a local server that honors `.vercelignore`.

The check covers desktop/mobile Entry and reload, carousel controls, real CDP wheel/touch/key input, case internal scrolling/background isolation, language refresh, Brand/AI Gallery detail/back/close, avatar Hero return, overflow, resource failures, and runtime/console errors. It does not substitute for visual inspection, real iPhone/Safari testing, or live deployment verification.

Regression assertions also cover long-case control visibility, English case cover bounds, Gallery focus restoration and internal language controls, and WeChat Tab/Escape focus behavior. Run `node --test tools/portrait-motion-lifecycle.test.js tools/audio-runtime.test.js` for deterministic lifecycle/race checks and the cold-cache performance command in `MAINTENANCE.md` for loading evidence.

After an isolated Entry/navigation correction, `node tools/runtime-smoke-check.js --navigation-only` checks immediate Entry → Works and Hero → Works on both viewports. It is a targeted regression check, not a substitute for the complete smoke run.

For portrait media changes, `node tools/runtime-smoke-check.js --portrait-only` checks real browser seekability and scroll-driven frame advancement on both viewports. The smoke server serves Content-Length and byte-range (206) responses, like production. Use `node tools/local-proxy-server.js` for manual video QA; Python SimpleHTTP may report a ready video with `seekable=[[0,0]]` and fail every seek.
