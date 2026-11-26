# Architecture

This is a single-page static portfolio. `index.html` is the only entry. There is no application framework or runtime package installation. `tools/build.js` uses Node built-ins to concatenate the ordered source files into committed `dist/` files.

## Runtime entry

1. `dist/bundle.css`, then `styles/work-carousel.css`.
2. `dist/vendor.js`: local GSAP and MorphSVGPlugin.
3. `dist/bundle.js`: site data, runtime bridges, bootstrap, language, sections, overlays, navigation, and Entry lifecycle in the exact `appFiles` order in `tools/build.js`.
4. `scripts/work-carousel.js`: DOM carousel, loaded after GSAP and the app bridges.

Plain scripts communicate through `window.*` APIs. `site-data.js` precedes language and Gallery consumers; `work-case-data.js` precedes `work-case.js`. Do not reorder these dependencies without runtime QA. The current entry does not load Three.js, `hero-glb-model.js`, or `work-infinite-gallery.js`; their source/model assets remain available for historical reference.

## Page systems

- Entry: year marquee, progress indicator, automatic or gesture entry. Reload plays Entry again. The bottom avatar returns to Hero, not the loading screen.
- Hero: CRT-style featured packaging image, wordmark, Hero/About curtain handoff.
- About: portrait fallback and lazily loaded scroll-scrub video.
- Services: statement plus six accordion panels, followed by natural scrolling.
- Works: six featured projects in the DOM/GSAP carousel and list; selected project clicks open the case overlay. Brand and AI entries open the Gallery overlay.
- Gallery: browse images/projects, detail, back, close, language refresh. Its scroll/focus state is separate from the packaging case overlay.
- Contact: email-draft handoff, visible/copyable address, Gmail alternative, social links, QR modal, toast. Creating a draft is not evidence of sending mail.
- Clients/navigation: client marquee, top controls, language controls, clock, and bottom dock.

Source ownership remains under `styles/` and `scripts/`; `dist/` is generated. The historical module/numbered notes may describe removed visual systems; use this file, `AGENTS.md`, the build lists, and the current QA checklist for active contracts.

## Build and cache contract

`node tools/build.js` fails on missing inputs, emits bundles with consistent LF newlines, writes `dist/manifest.json`, and updates the content-hash query for every local CSS/JS reference in `index.html`, including the standalone carousel files. It does not install dependencies or upload anything.

`node tools/build.js --check` performs the same computation in memory and verifies source → bundles → manifest → HTML versions without writing. Do not edit generated bundles by hand. `node tools/check-project.js` includes this gate and validates local references plus deployment exclusions.

Versioned bundles can be cached for one year. Media/font/model URLs are not content-addressed, so `vercel.json` requires revalidation and permits unchanged content to return 304. Existing client responses previously cached as immutable cannot be recalled; use a new filename when replacing such an asset in a release that must reach existing visitors immediately.

## Deployment verification

The repository includes `vercel.json` and `.vercelignore`. Local checks must reject a referenced resource that exists locally but is excluded from deployment. The asset collector follows the actual HTML CSS/JS entry, literal runtime media paths, and same-site Open Graph/Twitter image URLs. Dynamic URL construction still needs browser QA.

Before release, build and pass source/version, asset, syntax, and runtime checks. After an authorized deployment, `node tools/check-deployed-assets.js https://www.lucianyang.cn/` performs bounded HEAD requests against the expected local asset set. This proves availability, not content identity or UX; compare the released HTML/bundle versions and run focused live interaction checks separately.
