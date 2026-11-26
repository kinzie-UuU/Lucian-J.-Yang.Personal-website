# 2026-10-11 interaction and loading audit

Scope: the existing static portfolio, desktop and mobile layouts, bilingual overlays, navigation, accessibility, deferred media, and release verification. No framework migration, package-manager build dependency, commit, or push.

## Corrected behavior

- Case close/language controls remain fixed after internal scrolling; mobile English covers wrap and stack their description instead of clipping it.
- Gallery isolates background controls, provides its own language buttons, focuses Close / detail Back / originating project, and restores prior inert state on close. Cancelled touch and horizontal drag do not open a project. Close is labelled Close, separately from Back.
- Narrow Gallery uses one complete card column instead of two cropped columns. Resize refreshes layout even with reduced motion enabled.
- Works rows, preview titles and accessible labels update in both languages. Stale initial-hash timers and manual-scroll settling no longer pull navigation back to an older target.
- Services cards fit beside the desktop introduction; smaller widths use the existing single-column section layout. Text refresh runs only when language changes, and keyboard navigation has Home/End and arrow support.
- WeChat is a body-level dialog with focus containment, Escape/backdrop close, scroll lock, focus return and lazy QR loading. Hidden controls are inert. The copy-status live region starts empty.
- Contact's dark background uses light header controls. Header color changes when the light Clients surface actually reaches the controls.
- New visits default to sound off; saved preference is retained. Audio creation requires real activation. Rapid on/off and hidden-page races cannot resurrect muted audio; cancelled fades settle pending handlers. Fullscreen failure reports the actual state.
- Entry's progress/marquee and curtain delays are shortened; its progress fill uses a transform. Interrupted entry restores scroll access after persisted page events.
- Portrait video waits for visible/nearby About, preserving a static fallback until a playable frame exists. Portrait and other affected animations pause offscreen or in background; reduced-motion/Save-Data use the portrait fallback.
- The runtime Portrait video retains its original resolution, 60 fps, 180 all-I frames and faststart, at 3531810 bytes instead of 6884964 (48.7% smaller). Full-clip SSIM is 0.993670; the original is retained locally. No long-GOP seek compromise was introduced.
- Fonts now share the site origin. The original fonts and licenses remain; the normal Inter runtime subset is 80560 bytes rather than 349436 bytes (77% smaller). Hero image has priority and intrinsic dimensions.

## Verification and limits

- Source/build/HTML hash consistency, runtime asset references, touched JavaScript syntax and build-contract tests.
- Deterministic audio race and portrait lifecycle tests; persisted Entry event regression at two transition boundaries. Synthetic lifecycle events do not establish actual browser BFCache eligibility.
- Isolated Chromium desktop/mobile smoke: entry/reload, carousel wheel/touch/keyboard, long case scrolling, bilingual content, Gallery focus/detail/back/close, WeChat Tab/Escape, fullscreen rejection, navigation, overflow, resource and console errors.
- Browser visual review: 320/390px English cases, 1024/1280/1440px Services, WeChat, Contact/Clients header colors, About video scrub and navigation Back/Forward.
- The smoke media server now supports byte ranges and Content-Length. A real-browser portrait-only check confirms seekable 0–3 s and advancing frames on desktop/mobile; the local preview was switched to the existing Node server. Python SimpleHTTP's non-seekable response was a test-environment defect, not an animation-code defect.
- No real iPhone/Safari device or broad geographic/ISP measurements were available. These checks do not claim every possible bug is absent.

## Performance measurements

Cold-cache isolated Chromium samples use the same `tools/loading-performance-check.js` harness. Desktop uses this machine's unthrottled connection with a 12-second observation; mobile uses 390×844, 1.6 Mbps, 150 ms added latency, 4× CPU slowdown, and 20 seconds. No scrolling or sound activation occurs. Lab samples are not real-user Core Web Vitals or a geographic speed guarantee.

| Production cold-cache sample | Before | After |
| --- | ---: | ---: |
| Desktop LCP | 6.148 s | 3.192 s |
| Desktop first contentful paint | 1.616 s | 0.908 s |
| Desktop initial transferred bytes | 960014 | 577004 |
| Desktop initial requests | 19 | 13 |
| Throttled mobile LCP | 11.864 s | 5.244 s |
| Throttled mobile first contentful paint | 1.980 s | 2.228 s |
| Throttled mobile initial transferred bytes | 1392570 | 577015 |
| Throttled mobile initial requests | 18 | 13 |

Desktop LCP fell 48.1%, mobile LCP 55.8%; initial transfer fell 39.9% and 58.6%, respectively. Mobile FCP did not improve in this sample, so these results do not claim every timing metric improved. New production cold loads requested zero MP4/MP3 resources before interaction, with no request/runtime failures in those samples.

The reported post-change samples ran serially after resource verification. An earlier desktop run overlapping the asset sweep recorded LCP 6.020 s; it is retained as evidence but not used as the comparable idle-network sample. Both observations illustrate network variability. Local Python-server transfers are uncompressed and must not be compared directly with production compression.

Raw reports are in the task artifact directory `C:/Users/Yang/.codex/visualizations/2026/10/11/01a12890-2d59-75a0-82d6-6dc4cb4d9204/`: `loading-baseline-desktop.json`, `loading-baseline-mobile.json`, `loading-production-desktop.json`, `loading-production-desktop-serial.json`, and `loading-production-mobile.json`.

## Release verification

- Production deployment: `dpl_D7LjPxND3gWE15hNW8VJsTQPAg9Z`, promoted to `https://www.lucianyang.cn/` on 2026-10-11.
- Live HTML references `bundle.js?v=13d5e0e2`, `bundle.css?v=46f9eb01`, the new Inter font and v2 Portrait video. The downloaded production JS SHA-256 matches the local verified bundle.
- Apex `https://lucianyang.cn/` returns 308 to the www site. The new video reports 3531810 bytes and correctly serves 206 byte-range responses.
- 164 production page/asset URLs were checked. Three transient fetch connection failures (avatar, QR, unversioned bundle URL) returned HTTP 200 with correct MIME types on targeted retry; no unresolved missing asset remains from that check.
- Final production UI check at 390px: one complete Gallery column, background dock hidden, project detail/back restores the originating project focus, no console warnings/errors. Temporary viewport was reset and the public site returned to Hero. Screenshot: `production-mobile-gallery.jpg` in the artifact directory above.
- Working-tree changes remain uncommitted; no Git push was performed. Existing unrelated `images/works/_new2024/` was preserved and excluded from deployment.
