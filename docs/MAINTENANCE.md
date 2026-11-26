# Documentation and release maintenance

## Change workflow

1. Run `git status --short`; preserve unrelated user files and changes.
2. Identify the affected system and edit its source under `scripts/`, `styles/`, or the appropriate data/HTML file. Do not hand-edit `dist/`.
3. Update current architecture, QA, and any relevant module/API contracts in the same change.
4. Run `node tools/build.js`. This regenerates the bundles and updates every local CSS/JS version in HTML automatically.
5. Run `node tools/check-project.js`, `node tools/build.js --check`, and `node --check` for touched JavaScript files.
6. Run `node tools/runtime-smoke-check.js` and focused visual QA for changed interactions. Do not claim visual approval from static checks alone.
7. Commit/push/deploy only when authorized. After deployment, verify the real domain and expected release, then optionally run `node tools/check-deployed-assets.js https://www.lucianyang.cn/`.

## Release gates

- Missing build inputs fail the build; do not silently omit modules.
- Changes to release tooling should pass `node --test tools/build-contract.test.js`, which checks stale detection, automatic standalone-file versions, and fail-before-write behavior in a temporary fixture.
- Source, generated bundles, manifest, and HTML versions must agree. LF/CRLF differences are normalized for checks and hashes.
- The current `index.html` CSS/JS references determine the runtime entry. All referenced media must exist and survive `.vercelignore`.
- `check-project.js` includes literal media references inside loaded scripts and same-site social preview images. It does not execute arbitrary URL-building code, verify external font/CDN availability, or prove accessibility.
- The smoke server honors `.vercelignore`, so deployment-only missing assets fail locally as well.
- Changing a fixed media URL in place cannot invalidate old immutable browser cache entries. Prefer a new filename for a replacement needed immediately by returning visitors. Current media headers require revalidation; versioned bundles retain long caching.
- `check-deployed-assets.js` is read-only, takes an explicit domain, sends at most three concurrent HEAD requests, and reports bad statuses or HTML returned for an asset. It does not publish or compare asset contents.
- Windows Vercel CLI 63.1.2 has an ignore-path separator issue for non-ASCII names. Keep source-image/TTF exclusions as basename globs and excluded directories without a trailing slash; verify the actual `npx --yes vercel@63.1.2 deploy --dry` file list before upload. The local checker alone is not proof of the CLI upload set.

## Relevant checks

- Entry: auto-entry on desktop/mobile, repeat after reload, avatar Hero return.
- Hero/About: CRT image, curtain handoffs, portrait fallback and scrub.
- Services: six panels, focus/click, language refresh, natural scrolling.
- Works: six-card carousel navigation, touch, keyboard, wheel boundaries, and image loading.
- Cases: opening from list/carousel, internal wheel scrolling, background isolation, bilingual refresh, Escape/close, focus return.
- Brand/AI: keyboard/click entry, Gallery browse/detail/back/close, open-overlay language refresh.
- Contact: visible address, clipboard success/failure feedback, draft handoff URL. Automated tests must not send email or open real compose applications.
- Layout: desktop/mobile horizontal overflow and readable controls.

Update `ARCHITECTURE.md` for the build/entry contract, `06_QA_CHECKLIST.md` for acceptance, and the relevant module document for cross-module APIs. Keep historical notes clearly separate from current instructions.

## Font and loading checks

- Runtime fonts are served from this deployment. `styles/fonts.css` uses relative URLs that resolve correctly from both `styles/` and the generated `dist/` stylesheet; HTML preloads match those exact URLs.
- Inter's original variable WOFF2 and license are preserved. `Inter-Latin.var.woff2` and `Inter-Latin-Italic.var.woff2` retain current Latin text, punctuation, currency, arrows, variable axes, and numeric/case features. The normal face shrank from 349436 to 80560 bytes; italic from 385120 to 90360 bytes.
- Optional font maintenance: install `fonttools[woff]` outside this repository, then run `python tools/subset-inter-fonts.py`. It validates source glyph coverage and variable axes. This is not a site build/install dependency. Expand its Unicode ranges if supported languages expand.
- `node tools/loading-performance-check.js --url URL --assert-no-eager-media --output ABSOLUTE_REPORT_PATH` records a 12-second cold-cache desktop sample. Add `--mobile --slow --sample-ms 20000` for a 390×844 viewport, 1.6 Mbps download, 150 ms latency and 4× CPU slowdown. Run comparable samples serially to avoid CPU contention. This is lab evidence, not real-user Core Web Vitals.
- `node --test tools/portrait-motion-lifecycle.test.js` protects deferred loading, a single RAF per loop, visibility/BFCache restart, and reduced-motion/Save-Data fallback. Browser verification remains necessary for actual rendering and history restoration.
