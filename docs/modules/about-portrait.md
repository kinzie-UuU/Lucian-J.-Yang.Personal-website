# About And Portrait

## Purpose

About presents the portrait media and designer copy. It owns portrait reveal/scrub behavior and flows directly into Services as the next normal page section.

## Owned Files

- `index.html`
- `styles/about.css`
- `scripts/portrait-motion.js`
- `videos/portrait-scrub-60fps-v2.mp4`
- `images/9999.webp`

The v2 runtime video preserves 1244×1660, 60 fps, 180 all-I frames and faststart. H.264 CRF 24 reduces 6884964 bytes to 3531810 bytes; full-clip SSIM against the original was 0.993670. The original `videos/portrait-scrub-60fps.mp4` remains locally as source and is excluded from deployment. The new filename avoids an old immutable-cache entry. Example reproduction: `ffmpeg -i videos/portrait-scrub-60fps.mp4 -an -c:v libx264 -preset veryfast -crf 24 -g 1 -keyint_min 1 -sc_threshold 0 -pix_fmt yuv420p -movflags +faststart videos/portrait-scrub-60fps-v2.mp4`.

## DOM Contracts

- `#about`
- `.portrait-about-wrapper`
- `.portrait-canvas`
- `#portrait-video`
- `.portrait-image`
- About copy nodes using `data-i18n`

## Runtime Contracts

- Defines `window.LucianAboutMotion`.
- Defines `window.LucianAboutScrollReveal`.
- Consumes `lucian:programmatic-section-jump`.
- Consumes `lucian:site-entered`.
- Keeps the video URL in `data-src` during Entry and while About is offscreen. A zero-size hidden section cannot trigger loading. Natural scroll loads only after site entry, within 10% of the viewport; explicit About handoff/jump APIs may prepare it immediately.
- Reduced-motion and Save-Data visitors keep the static portrait fallback. Video metadata alone does not hide that fallback; a playable frame is required.
- The portrait rendering and video-scrub loops each own one animation-frame handle. Both stop offscreen, in hidden tabs, and on `pagehide`; visibility, scroll/handoff, video readiness, and `pageshow` restart them when needed. BFCache restoration reattaches the observer and restores an active centered reveal.

## Change Checklist

- Preserve the fallback image path when changing video behavior.
- If the video asset changes, confirm preload, duration, poster/fallback, and scrub range.
- If wheel or touch behavior changes, test reverse direction and escape from the section.

## QA

- Fallback image is visible before video readiness.
- Portrait scrub works down and up.
- About copy reveals once and remains readable.
- Natural scroll moves directly into Services.
- A fresh Hero load requests no portrait MP4 before scrolling or choosing About (`node tools/loading-performance-check.js --assert-no-eager-media`).
- After visiting About, moving to Contact stops portrait animation work; returning to About resumes the original scroll/scrub behavior.
- Background/foreground and browser back-forward restoration preserve the portrait and do not duplicate animation loops.
- With reduced motion or Save-Data enabled, the fallback remains visible and scrolling can leave About.
- `node tools/portrait-motion-lifecycle.test.js` checks hidden-layout loading, offscreen/visibility stops, repeat-wake idempotence, preference fallbacks, and page lifecycle restoration without downloading media.
