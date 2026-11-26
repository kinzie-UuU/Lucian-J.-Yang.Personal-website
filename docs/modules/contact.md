# Contact

## Purpose

Contact owns the user-facing contact surface: an email-draft form, visible email and explicit copy button, optional Gmail compose link, social links, WeChat QR modal, and toast feedback. The site does not send mail itself.

## Owned Files

- `index.html`
- `styles/contact.css`
- `scripts/contact-interactions.js`
- `images/wechat-qr.webp`

## DOM Contracts

- Contact section root.
- Contact form fields.
- Submit button.
- Toast node.
- WeChat trigger, modal, backdrop, and close button.

## Runtime Contracts

- Uses `window.LucianRuntime` for sound where available.
- Form opens a `mailto:` draft using the system email handler. A separately labeled Gmail link carries the same fields to Gmail when explicitly clicked.
- `#contact-email-address` remains readable without clipboard or email-app support. `#contact-copy-email` reports success only after the Clipboard promise resolves; on failure it selects the address for manual copying.
- The QR modal is moved to a direct child of `body` at startup so Contact transforms cannot contain its fixed positioning. Hidden dialogs are `inert`; opening locks background scrolling, preserves/restores sibling inert states, and traps both Tab directions. Closing restores the trigger focus before hiding the dialog.
- `window.LucianWechatModal.close({ restoreFocus })` is called before case/gallery opening and programmatic section navigation. QR opening closes any work overlay first.
- The QR image uses `data-src` until the first explicit opening; its download is not part of the initial page load.
- Contact title timers stop while the document is hidden or in the back-forward cache, resume on return, and respect reduced motion.

## Change Checklist

- Keep form field names aligned with both email draft URL builders.
- If QR asset changes, update asset path and run project check.
- Keep modal focus and close behavior accessible.
- Keep external links using safe `noopener` behavior.

## QA

- Form builds the expected mailto subject/body; confirm the browser handoff without sending actual mail.
- Gmail fallback builds the same subject/body with URL encoding.
- Copy success and clipboard rejection produce different, truthful feedback.
- QR modal opens and closes by all supported methods.
- QR remains fixed in the viewport after scrolling Contact. Background cannot scroll or receive Tab focus, and the 44px close control works on touch screens.
- Tab / Shift+Tab stay inside the open QR dialog; Escape restores trigger focus. The hidden close button is not tabbable.
- QR and case/gallery overlays never remain open together; no page element stays inert after closing.
- Toast appears and clears correctly.
- Keyboard Escape closes the modal.
