(() => {
  const runtime = window.LucianRuntime;
  if (!runtime) return;

  const contactEmail = "y1156813759@gmail.com";
  const contactSection = document.querySelector("#contact");
  const contactTitle = contactSection?.querySelector(".contact-title");
  const copyItems = document.querySelectorAll(".contact-copy-item");
  const contactForm = document.querySelector("#contact-form");
  const copyEmailButton = document.querySelector("#contact-copy-email");
  const emailAddress = document.querySelector("#contact-email-address");
  const gmailLink = document.querySelector("#contact-gmail-link");
  const wechatTrigger = document.querySelector("#wechat-qr-trigger");
  const wechatModal = document.querySelector("#wechat-qr-modal");
  const wechatBackdrop = document.querySelector("#wechat-qr-backdrop");
  const wechatClose = document.querySelector("#wechat-qr-close");
  const circularTexts = document.querySelectorAll(".contact-circular-text");

  const getLang = () => runtime.getCurrentLang();
  const clamp01 = (value) => Math.min(1, Math.max(0, value));
  const smootherStep = (value) => value * value * value * (value * (value * 6 - 15) + 10);

  const initContactPaperMotion = () => {
    if (!contactSection) return;

    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let ticking = false;
    let titleFlipTimer = 0;
    let titleFlipLoopTimer = 0;
    let programmaticEntryTimer = 0;
    let pageActive = true;

    const setVar = (name, value) => {
      contactSection.style.setProperty(name, value.toFixed(4));
    };

    const setPxVar = (name, value) => {
      contactSection.style.setProperty(name, `${value.toFixed(2)}px`);
    };

    const runProgrammaticEntry = () => {
      if (prefersReducedMotion.matches) return;
      window.clearTimeout(programmaticEntryTimer);
      contactSection.classList.add("is-contact-jump-entering");
      requestUpdate();
      programmaticEntryTimer = window.setTimeout(() => {
        contactSection.classList.remove("is-contact-jump-entering");
        programmaticEntryTimer = 0;
      }, 980);
    };

    const triggerTitleFlip = () => {
      if (!contactTitle || titleFlipTimer) return;
      contactTitle.classList.add("is-flipping");
      titleFlipTimer = window.setTimeout(() => {
        contactTitle.classList.remove("is-flipping");
        titleFlipTimer = 0;
      }, 1600);
    };

    const titleReadyToFlip = () => {
      if (!contactTitle || prefersReducedMotion.matches || document.hidden || !pageActive) return false;
      const vh = Math.max(1, window.innerHeight);
      const rect = contactSection.getBoundingClientRect();
      return rect.top < vh * 0.22 && rect.bottom > vh * 0.42;
    };

    const maybeFlipTitle = () => {
      if (!titleReadyToFlip()) return;
      triggerTitleFlip();
    };

    const stopTitleFlipLoop = () => {
      window.clearTimeout(titleFlipLoopTimer);
      titleFlipLoopTimer = 0;
    };

    const scheduleTitleFlipLoop = (delay = 0) => {
      if (!contactTitle || prefersReducedMotion.matches || document.hidden || !pageActive || titleFlipLoopTimer) return;
      titleFlipLoopTimer = window.setTimeout(() => {
        titleFlipLoopTimer = 0;
        if (!titleReadyToFlip()) return;
        maybeFlipTitle();
        scheduleTitleFlipLoop(5600);
      }, delay);
    };

    const update = () => {
      ticking = false;

      if (prefersReducedMotion.matches) {
        stopTitleFlipLoop();
        window.clearTimeout(titleFlipTimer);
        titleFlipTimer = 0;
        contactTitle?.classList.remove("is-flipping");
        setVar("--contact-paper-place", 1);
        setVar("--contact-paper-settle", 1);
        setVar("--contact-form-reveal", 1);
        setVar("--contact-form-alpha", 1);
        setVar("--contact-social-alpha", 1);
        setPxVar("--contact-form-y", 0);
        setPxVar("--contact-social-y", 0);
        return;
      }

      const vh = Math.max(1, window.innerHeight);
      const rect = contactSection.getBoundingClientRect();
      const enter = smootherStep(clamp01((vh * 1.12 - rect.top) / (vh * 1.08)));
      const settle = smootherStep(clamp01((vh * 0.56 - rect.top) / (vh * 0.92)));
      const form = smootherStep(clamp01((vh * 0.18 - rect.top) / (vh * 0.82)));
      const social = smootherStep(clamp01((vh * -0.02 - rect.top) / (vh * 0.72)));

      setVar("--contact-paper-place", enter);
      setVar("--contact-paper-settle", settle);
      setVar("--contact-form-reveal", form);
      setVar("--contact-form-alpha", form);
      setVar("--contact-social-alpha", social);
      setPxVar("--contact-form-y", (1 - form) * 48);
      setPxVar("--contact-social-y", (1 - social) * 34);
      if (titleReadyToFlip()) scheduleTitleFlipLoop(400);
      else stopTitleFlipLoop();
    };

    const requestUpdate = () => {
      if (ticking || !pageActive || document.hidden) return;
      ticking = true;
      window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", requestUpdate, { passive: true });
    window.addEventListener("resize", requestUpdate);
    window.addEventListener("lucian:programmatic-section-jump", (event) => {
      if (event.detail?.targetId !== "contact") return;
      runProgrammaticEntry();
    });
    prefersReducedMotion.addEventListener?.("change", requestUpdate);
    const pauseMotion = () => {
      stopTitleFlipLoop();
      window.clearTimeout(programmaticEntryTimer);
      window.clearTimeout(titleFlipTimer);
      programmaticEntryTimer = 0;
      titleFlipTimer = 0;
      contactTitle?.classList.remove("is-flipping");
      contactSection.classList.remove("is-contact-jump-entering");
    };
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) pauseMotion();
      else requestUpdate();
    });
    window.addEventListener("pagehide", () => { pageActive = false; pauseMotion(); });
    window.addEventListener("pageshow", () => { pageActive = true; requestUpdate(); });
    if ("IntersectionObserver" in window && contactTitle) {
      const titleObserver = new IntersectionObserver((entries) => {
        const entry = entries[0];
        if (entry?.isIntersecting) scheduleTitleFlipLoop(400);
        else stopTitleFlipLoop();
      }, { threshold: 0.18 });
      titleObserver.observe(contactSection);
    }
  };

  initContactPaperMotion();

  circularTexts.forEach((circle) => {
    const text = circle.dataset.circularText || "";
    const letters = Array.from(text);
    if (!letters.length || circle.querySelector(".contact-circular-letter")) return;

    const fragment = document.createDocumentFragment();
    letters.forEach((letter, index) => {
      const span = document.createElement("span");
      span.className = "contact-circular-letter";
      span.textContent = letter;
      span.style.setProperty("--letter-angle", `${(360 / letters.length) * index}deg`);
      fragment.appendChild(span);
    });
    circle.appendChild(fragment);
    circle.style.setProperty("--letter-count", String(letters.length));
  });

  let toastTimer = 0;
  const showContactToast = (message) => {
    const toast = document.getElementById("contact-toast");
    if (!toast) return;

    toast.textContent = message;
    toast.classList.add("is-visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove("is-visible"), 4000);
  };

  const buildGmailComposeUrl = ({ subject = "", body = "" } = {}) => {
    const params = new URLSearchParams({
      view: "cm",
      fs: "1",
      to: contactEmail,
      su: subject,
      body,
    });
    return `https://mail.google.com/mail/?${params.toString()}`;
  };

  copyEmailButton?.addEventListener("click", async () => {
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(contactEmail);
      showContactToast(getLang() === "zh" ? "邮箱已复制" : "Email address copied");
    } catch (_) {
      // Leave the address visible and selected for manual copying.
      if (emailAddress) {
        const range = document.createRange();
        range.selectNodeContents(emailAddress);
        const selection = window.getSelection();
        selection?.removeAllRanges();
        selection?.addRange(range);
      }
      showContactToast(getLang() === "zh"
        ? "无法自动复制，请手动复制已选中的邮箱。"
        : "Could not copy automatically. Please copy the selected address.");
    }
  });

  copyItems.forEach((item) => {
    let hoverTimer = null;

    item.addEventListener("mouseenter", () => {
      hoverTimer = setTimeout(() => {
        const text = item.dataset.copy;
        if (!text || !navigator.clipboard?.writeText) return;
        navigator.clipboard.writeText(text).then(() => {
          item.classList.add("copied");
          setTimeout(() => item.classList.remove("copied"), 1600);
        }).catch(() => null);
      }, 400);
    });

    item.addEventListener("mouseleave", () => {
      clearTimeout(hoverTimer);
    });
  });

  const getDraft = () => {
    const lang = getLang();
    const formData = new FormData(contactForm);
    const name = String(formData.get("name") || "").trim();
    const company = String(formData.get("company") || "").trim();
    const contact = String(formData.get("contact") || "").trim();
    const message = String(formData.get("message") || "").trim();
    const subject = lang === "zh"
      ? "\u5305\u88c5\u8bbe\u8ba1\u9700\u6c42\u54a8\u8be2"
      : "Packaging Design Inquiry";
    const body = [
      `${i18n[lang].contact_form_name}: ${name}`,
      `${i18n[lang].contact_form_company}: ${company || "-"}`,
      `${i18n[lang].contact_form_contact}: ${contact}`,
      "",
      `${i18n[lang].contact_form_message}:`,
      message,
    ].join("\n");

    return { subject, body };
  };

  contactForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    const { subject, body } = getDraft();
    window.location.href = `mailto:${contactEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    runtime.playUiTone("click");
    showContactToast(getLang() === "zh"
      ? "已请求打开邮件应用，请在应用中确认发送。若未打开，可复制邮箱或使用 Gmail。"
      : "Requested your email app. Review and send there, or copy the address / use Gmail if it did not open.");
  });

  gmailLink?.addEventListener("click", () => {
    if (contactForm) gmailLink.href = buildGmailComposeUrl(getDraft());
  });

  let wechatOpen = false;
  let wechatReturnFocus = null;
  let wechatBackground = [];
  if (wechatModal) {
    // Keep fixed positioning and inert isolation outside Contact's animated ancestors.
    document.body.appendChild(wechatModal);
    wechatModal.inert = true;
    wechatModal.tabIndex = -1;
  }

  const closeWechatModal = ({ restoreFocus = true } = {}) => {
    if (!wechatOpen || !wechatModal) return;
    wechatOpen = false;
    wechatBackground.forEach(([element, wasInert]) => { element.inert = wasInert; });
    wechatBackground = [];
    document.body.classList.remove("wechat-qr-open");
    document.documentElement.classList.remove("wechat-qr-open");
    if (restoreFocus && wechatReturnFocus?.isConnected) wechatReturnFocus.focus({ preventScroll: true });
    if (wechatModal.contains(document.activeElement)) document.activeElement.blur();
    wechatModal.classList.remove("is-open");
    wechatModal.inert = true;
    wechatModal.setAttribute("aria-hidden", "true");
    wechatTrigger?.setAttribute("aria-expanded", "false");
    wechatReturnFocus = null;
  };

  const openWechatModal = () => {
    if (!wechatModal || wechatOpen) return;
    window.LucianWorkCase?.close?.({ restoreFocus: false });
    window.LucianWorkGallery?.close?.({ restoreFocus: false, restoreScroll: false });
    wechatReturnFocus = document.activeElement;
    wechatOpen = true;
    wechatModal.inert = false;
    wechatModal.classList.add("is-open");
    wechatModal.setAttribute("aria-hidden", "false");
    const qrImage = wechatModal.querySelector("img[data-src]");
    if (qrImage) {
      qrImage.src = qrImage.dataset.src;
      qrImage.removeAttribute("data-src");
    }
    wechatTrigger?.setAttribute("aria-expanded", "true");
    document.body.classList.add("wechat-qr-open");
    document.documentElement.classList.add("wechat-qr-open");
    (wechatClose || wechatModal).focus({ preventScroll: true });
    wechatBackground = Array.from(document.body.children)
      .filter((element) => element !== wechatModal)
      .map((element) => [element, element.inert]);
    wechatBackground.forEach(([element]) => { element.inert = true; });
  };

  window.LucianWechatModal = { close: closeWechatModal, isOpen: () => wechatOpen };
  wechatTrigger?.addEventListener("click", openWechatModal);
  wechatClose?.addEventListener("click", () => closeWechatModal());
  wechatBackdrop?.addEventListener("click", () => closeWechatModal());
  wechatModal?.addEventListener("keydown", (event) => {
    if (!wechatOpen) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closeWechatModal();
    } else if (event.key === "Tab") {
      // The QR dialog has one action; keep both Tab directions inside it.
      event.preventDefault();
      (wechatClose || wechatModal).focus({ preventScroll: true });
    }
  });
})();
