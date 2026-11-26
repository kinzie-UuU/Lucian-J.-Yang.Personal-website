# AGENTS.md

## Project Overview

This is Lucian J. Yang's personal packaging-design portfolio. It is a static site with `index.html` as the only page entry. Source CSS and plain JavaScript are concatenated by `tools/build.js` into committed `dist/` assets. Images, portrait video, audio, and fonts remain static assets.

Do not migrate it to React, Vue, Next, Vite, or any other framework. The build and verification tools use Node built-ins and need no install step. `package.json` only retains optional font-conversion tooling.

## Current Stack

- HTML: `index.html`
- CSS: `styles.css` plus modules under `styles/`
- JavaScript: ordered plain scripts with `window.*` bridges, concatenated in the explicit `tools/build.js` order
- Data: `site-data.js`
- Works: DOM/GSAP carousel and HTML case/gallery overlays; legacy Three.js/model sources are retained but not loaded by the current entry
- Vendor: local GSAP files under `scripts/vendor/gsap/` for scroll curtain morphing
- Assets: `images/`, `models/`, `videos/`, `audio/`, `fonts/`
- Tools: `tools/build.js`, `tools/check-project.js`, `tools/runtime-smoke-check.js`, `tools/check-deployed-assets.js`, `tools/local-proxy-server.js`

## Local Run

Use the included server for media/interaction QA (it supports HTTP byte ranges):

```bash
node tools/local-proxy-server.js
```

Open:

```text
http://127.0.0.1:4180/index.html
```

`python -m http.server 4180` is sufficient for basic static preview, but Python's SimpleHTTP server does not provide the byte-range responses needed for reliable portrait-video seeking. Do not diagnose a scrub failure from that server alone.

## Checks

```bash
node tools/build.js
node tools/build.js --check
node tools/check-project.js
node --check script.js
node --check site-data.js
```

After JS edits, run `node --check` on every touched `scripts/*.js` file.

The build updates every local CSS/JS version in `index.html`. `--check` is read-only and fails for missing inputs, stale bundles, manifest hashes, or HTML versions. `check-project.js` also checks runtime asset literals, same-site social images, and `.vercelignore` exclusions.

For fuller browser smoke QA:

```bash
node tools/runtime-smoke-check.js
```

## Current Page Systems

- Top meta header: identity, Beijing clock, language switch, sound, fullscreen, contact arrow.
- Entry: `#entry-screen`, archive year marquee, progress text/bar, auto-enter, scroll/touch enter. Reload starts Entry again; the avatar returns to Hero.
- Hero: dark CRT-style featured-work image, wordmark layer, Hero-to-About curtain.
- About/Portrait: portrait video/fallback, scroll reveal, video scrub, About-to-Services curtain.
- Services: statement and six service accordion panels with natural page scrolling.
- Works: six-card DOM carousel, six packaging case rows, and Brand/AI gallery entries.
- Scroll curtains: Hero/About and Works/Contact handoffs.
- Gallery: category/project browsing, detail, back/close; selected packaging projects use a separate case overlay.
- Contact: email-draft form, visible/copyable email, Gmail alternative, social links, WeChat QR modal, toast.
- Clients: selected-client marquee and credibility copy.
- Bottom nav: collapsed avatar dock that expands on hover/click to About / Services / Works / Contact. Works is also reached through natural scroll and Services completion.

## CSS Modules

- `styles/fonts.css`: local font declarations.
- `styles.css`: global tokens, reset, body/page states.
- `styles/cursor.css`: precision cursor.
- `styles/typography.css`: shared type and section styles.
- `styles/home.css`: Entry and Hero base layout.
- `styles/entry-hero-experience.css`: Entry-to-Hero reveal and Hero-to-About black curtain.
- `styles/about.css`: About/Portrait.
- `styles/services.css`: Services.
- `styles/works.css`: Works and transition; `styles/work-carousel.css`: standalone DOM carousel.
- `styles/clients.css`: Clients.
- `styles/work-gallery.css`: Gallery; `styles/work-case.css`: packaging case overlay.
- `styles/contact.css`: Contact.
- `styles/navigation.css`: top controls and bottom nav.
- `styles/responsive.css`: cross-section responsive corrections.
- `styles/shared-motion.css`: reveal helpers and scroll curtain styles.

## Visual Rules

- Do not use text shadows anywhere in this project. Typography should rely on color, contrast, size, weight, spacing, and background treatment instead of `text-shadow`.

## JS Load Order

Keep the explicit source order in `tools/build.js` unless the dependency chain is re-audited. HTML loads `dist/vendor.js` (GSAP + MorphSVGPlugin), `dist/bundle.js` (data/runtime/features), then `scripts/work-carousel.js`. HTML loads `dist/bundle.css` then `styles/work-carousel.css`. `entry-key-model.js` now owns marquee/progress timing, despite its historical filename.

## High-Risk Areas

- `index.html` structure, IDs, and script order.
- `site-data.js` data schema and image paths.
- `scripts/work-gallery.js`.
- Hero CRT/video/entry scripts.
- Curtain scripts: `entry-hero-experience.js`, `about-curtain.js`, `scroll-curtain-transitions.js`.
- Services WebGL/scroll scripts.
- Large visual CSS modules: `home.css`, `about.css`, `services.css`, `work-gallery.css`, `navigation.css`, `shared-motion.css`.
- `three.min.js` and minified vendor files.

## Safer Areas

- `docs/`
- `tools/`
- Small copy changes in `site-data.js`
- Small section-local CSS changes in the matching module
- Small accessibility labels that preserve DOM contracts

## Collaboration Rules

- Start by checking `git status --short`.
- Do not revert or delete changes you did not make unless explicitly requested.
- Do not commit or push unless explicitly requested.
- Change one system at a time.
- Before edits, say which files will be touched and which high-risk areas will not be touched.
- If a code change affects structure, behavior, dependencies, asset paths, or QA standards, update the relevant docs.
- Do not put temporary verification files in the project root.

## Minimum QA After Code Changes

- `node tools/check-project.js` passes.
- Touched JS files pass `node --check`.
- Page opens through a local server.
- Entry auto-enters on first load and reload; avatar returns to Hero.
- Console has no site errors.
- If Hero changed, verify CRT image and scroll handoff.
- If Services changed, verify the six accordion panels and natural scrolling.
- If Works/Gallery changed, verify carousel click/keyboard/touch/wheel, case scrolling without background navigation, Brand/AI Gallery open/close/detail/back.
- If copy/language changed, verify `zh-CN` / `en` switching and open Gallery text refresh.
- If layout changed, verify desktop/mobile horizontal overflow.
