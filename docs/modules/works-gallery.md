# Works And Gallery

## Purpose

Works starts with the six-project fan carousel, followed by project rows and the extended-skills preview. Packaging projects open the editorial case-study overlay. Brand and AI rows open the existing Gallery for category browsing, detail, back, and close.

## Owned Files

- `index.html`
- `styles/works.css`
- `styles/work-gallery.css`
- `styles/work-carousel.css`
- `styles/work-case.css`
- `scripts/work-carousel.js`
- `scripts/work-case.js`
- `scripts/work-case-data.js`
- `scripts/works-hover-preview.js`
- `scripts/work-gallery.js`
- `scripts/section-flow.js`
- `site-data.js`
- `images/works/`

## DOM Contracts

- `#works-infinite` is the first Works surface; `#works` remains the public navigation/hash alias and the project-list DOM id.
- Works category rows and their data attributes
- Works hover preview root
- Directory Works link (`href="#works"`)
- `.wc-stage`, `#wc-strip`, `#wc-title`, `#wc-sub`, `#wc-index`, `#wc-hero-img`, `#wc-dots`
- `.work-case-overlay` and `#work-case-title` are created by the case script.
- Gallery overlay root
- Gallery category/project/detail containers
- Gallery back and close controls

## Runtime Contracts

- Defines `window.LucianWorkGallery`.
- Defines `window.LucianWorkCarousel`: `goTo(index)`, `refreshLanguage()`, `cancelPendingInput()`.
- Defines `window.LucianWorkCase`: `open(key, { trigger })`, `close({ restoreFocus })`, `isOpen()`, `refreshLanguage()`.
- Gallery exposes `isOpen()` and `close({ restoreFocus, restoreScroll })`; navigation disables restoration before its own jump.
- Consumes `lucian:return-to-entry`.
- Consumes `lucian:programmatic-section-jump`.
- Consumes `lucian:site-entered`.
- Language runtime refreshes the carousel, open case, and Gallery. The case overlay has local language buttons because its background is inert.
- The eight Works names/tags use `featured_*` localization keys. Flowing previews and row accessible names are rebuilt from the current translated text; rows advertise a button that opens a dialog.
- Case open makes existing body siblings inert and saves their previous values. Close restores those values and the triggering control; navigation closes overlays without returning focus or scroll to an old project.
- Gallery also saves/restores background inert values through its ancestor branches. Its local `data-gallery-lang` controls remain available while global header controls are inert. Opening focuses Close; detail focuses Back; returning focuses a visible card for the previous project (or Close if unavailable). A language/resize rebuild that removes the focused card falls back to Close. Tab is limited to visible dialog controls/cards.
- Case and Gallery shells fade without a CSS transform, so their fixed close/language controls remain at the viewport after long-detail scrolling. Mobile case covers stack their title and description; long English words may wrap rather than be clipped.
- Case, Gallery, and WeChat dialogs close the previously open dialog before saving background state. Section jumps release every dialog's locks before scrolling.
- Both overlays emit `lucian:work-overlay-change`; the carousel cancels pending input on this event, navigation, visibility change, and entry reset.
- Carousel wheel handling belongs only to `.wc-stage`; overlay input and page scrolling outside that stage do not switch cards. Keyboard arrows operate only with focus inside the carousel; the active card is a native button.
- The card stage uses `touch-action: pan-y pinch-zoom`: horizontal swipes select cards, while vertical scrolling and pinch zoom remain native. Touch pointer-leave does not discard a gesture before touch-end.
- A moved carousel touch suppresses the following compatibility click without blocking keyboard activation. Pagination targets are at least 24 pixels wide; previous/next targets are 44 pixels.
- Gallery runtime modes are category browsing and project detail. Brand/AI rows open their category even when they carry a legacy project index; other non-featured rows with indexes open project detail.
- Gallery does not prefetch on idle page load. Pointer/focus intent on an enabled category entry preloads at most its first two images; save-data skips this optional prefetch.
- Gallery drag cancellation never opens a project. Both horizontal and vertical movement count as dragging; wheel handling is scoped to the image browsing area and leaves Ctrl-wheel zoom untouched. Pinch zoom remains native.
- Gallery decorative motion stops when the page is hidden, reduced motion is requested, or a card holds keyboard focus. Input can still position the grid in reduced-motion mode; cleanup removes frame and preference listeners.
- Gallery uses one column below 600 pixels, two below 980, and three at wider sizes. Card widths account for the shell's side inset, inter-column gaps, animation drift, scale, and focus outline; mobile cards must remain fully inside the horizontal viewport rather than be cropped by the grid.
- A new section jump or opening a work dialog cancels old initial-hash timers. Once entered, manual wheel/touch/page-navigation keys cancel scroll-settle timers so navigation does not pull the reader back against their input or close a newly opened dialog.
- Header tone follows the section behind the top controls: Contact uses the dark treatment; the light Clients treatment begins only when Clients crosses the header reference line, rather than when it appears at the bottom of the viewport.
- `#works-transition` is a zero-height anchor for Services/section flow compatibility.

## Data Contracts

- `worksData`: category labels and descriptions.
- `workGalleryImages`: image entries and category membership.
- `workGalleryProjects`: project groupings.
- `galleryText`: overlay chrome and copy.
- `workCaseData`: six packaging cases keyed by `category:projectIndex`; the top-level object is Chinese and `.en` is the equivalent complete English case, sharing image paths, layout, and confirmed numeric values.
- Unknown metrics and editing placeholders are omitted. Do not invent shipment counts, timings, or unconfirmed results to fill a layout.
- Case hero images load normally; series images use lazy loading and asynchronous decoding.

Category ids must stay aligned across Works rows, case keys, image data, project data, and gallery text. Packaging rows stay featured-only for the case overlay; Brand/AI rows must not be featured-only.

## Change Checklist

- Update both language branches for visible copy.
- Check every category row after data changes.
- Check the Works directory link and existing `#works` deep links.
- If detail schema changes, update Gallery renderer and data contract docs.
- If images move, run project asset checks.

## QA

- Directory Works and a direct `#works` load land at the carousel; Works remains active while scrolling the project list and extended-skills preview.
- Each of the six carousel cards and packaging rows opens its matching case. Tab reaches the active card; arrows select a different card; Enter/Space opens it.
- Open the first case from the carousel and scroll its contents: the case scroll position changes and the carousel index remains unchanged. Page wheel input above/below the card stage must remain natural.
- At a phone viewport, a real horizontal touch swipe advances the carousel; a vertical swipe on the same stage scrolls the page without changing the selected card.
- Case Tab/Shift+Tab stay inside the dialog; Escape and close restore the trigger and release inert/scroll locks. A section jump while open closes it before navigating.
- Scroll a long case/detail several viewport heights and confirm Close/language controls remain visible and clickable. At 320/390 pixels, inspect the English title and side description themselves, not only document-level overflow.
- Brand/AI rows open Gallery; browse, detail, back, Escape, and close work.
- Hover preview follows rows and does not cover controls.
- Gallery close/back/detail flows work.
- Both languages cover the carousel and case prose; case-local language buttons update the open case. Gallery language refresh still works.
- Gallery open/detail/back/language/resize flows retain focus inside the dialog; its background is inert. Cancelled touch and horizontal drag do not open detail. Hidden/reduced-motion Gallery produces no idle animation frames.
- At 320/390 pixels, verify at least one fully visible, clickable single-column card. At 600/760/980 pixels, verify the column switch and that visible card left/right edges stay inside the grid, including decorative motion.
- No visible `[?]`, editing notes, or unconfirmed metrics in case pages.
- Reduced-motion mode uses instant carousel positioning and disables case/image transition animation.
- No desktop/mobile horizontal overflow.
