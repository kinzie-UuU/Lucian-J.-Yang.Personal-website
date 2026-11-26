/* Work carousel — the fan animation stays local to the card stage. */
(() => {
  const section = document.querySelector(".work-carousel-section");
  const stage = section?.querySelector(".wc-stage");
  const strip = section?.querySelector("#wc-strip");
  if (!section || !stage || !strip || !window.gsap) return;

  const cards = [
    { key: "oem:2", zh: ["24 年中秋", "节令礼盒 · OEM"], en: ["Mid-Autumn 2024", "Seasonal gift boxes · OEM"], src: "images/works/oem/24nianzhongqiu/3.webp" },
    { key: "oem:1", zh: ["24 年端午", "OEM 包装"], en: ["Dragon Boat 2024", "OEM packaging"], src: "images/works/oem/24nianduanwu/2.webp" },
    { key: "oem:3", zh: ["超级粽棒", "IP 包装 · OEM"], en: ["Super Zongbang", "Character packaging · OEM"], src: "images/works/oem/chaojizongbang/03.webp" },
    { key: "gift:3", zh: ["顾家家居", "礼品福利"], en: ["KUKA Home", "Corporate gifts"], src: "images/works/gift/gujia/方案2效果q.webp" },
    { key: "gift:7", zh: ["追觅科技", "礼品福利 · 科技"], en: ["Dreame", "Corporate gifts · Technology"], src: "images/works/gift/zhuimi/8888.webp" },
    { key: "gift:1", zh: ["安吉尔", "礼品福利"], en: ["Angel", "Corporate gifts"], src: "images/works/gift/anjier/1.1新.webp" },
  ];
  const getLang = () => document.documentElement.lang.startsWith("en") ? "en" : "zh";
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const titleEl = section.querySelector("#wc-title");
  const subEl = section.querySelector("#wc-sub");
  const indexEl = section.querySelector("#wc-index");
  const heroImg = section.querySelector("#wc-hero-img");
  const dotTrack = section.querySelector("#wc-dots");
  const prev = section.querySelector(".wc-prev");
  const next = section.querySelector(".wc-next");
  let active = 0;
  let heroTimer = 0;
  let wheelAcc = 0;
  let wheelTimer = 0;
  let touchStart = null;
  let suppressPointerClickUntil = 0;

  const overlayOpen = () => document.body.matches(".work-case-open, .work-gallery-open")
    || Boolean(document.querySelector("#wechat-qr-modal.is-open"));
  const cancelPendingInput = () => {
    window.clearTimeout(wheelTimer);
    wheelTimer = 0;
    wheelAcc = 0;
    touchStart = null;
  };

  const cardEls = cards.map((card, i) => {
    const wrapper = document.createElement("div");
    wrapper.className = "wc-perspective";
    wrapper.innerHTML = `<button class="wc-card" type="button" data-i="${i}">
      <img class="wc-img" src="${card.src}" alt="" loading="lazy" decoding="async" draggable="false">
      <span class="wc-card-overlay"><span class="wc-card-name"></span>
      <span class="wc-card-tag"></span><span class="wc-card-cta"></span></span>
    </button>`;
    strip.appendChild(wrapper);
    return wrapper.querySelector(".wc-card");
  });
  const dots = cards.map((_, i) => {
    const dot = document.createElement("button");
    dot.type = "button";
    dot.className = "wc-dot";
    dot.addEventListener("click", () => { cancelPendingInput(); update(i); });
    dotTrack?.appendChild(dot);
    return dot;
  });

  const updateCopy = () => {
    const lang = getLang();
    const [title, sub] = cards[active][lang];
    section.setAttribute("aria-label", lang === "en" ? "Selected packaging projects" : "精选包装项目");
    if (titleEl) titleEl.textContent = title;
    if (subEl) subEl.textContent = sub;
    if (indexEl) indexEl.textContent = `${String(active + 1).padStart(2, "0")} / ${String(cards.length).padStart(2, "0")}`;
    cards.forEach((card, i) => {
      const [name, tag] = card[lang];
      const el = cardEls[i];
      el.querySelector(".wc-card-name").textContent = name;
      el.querySelector(".wc-card-tag").textContent = tag;
      el.querySelector(".wc-card-cta").textContent = lang === "en" ? "→ View case study" : "→ 查看案例";
      el.setAttribute("aria-label", lang === "en" ? `View case study: ${name}` : `查看案例：${name}`);
      el.tabIndex = i === active ? 0 : -1;
      dots[i].setAttribute("aria-label", lang === "en" ? `Show project ${i + 1}: ${name}` : `显示项目 ${i + 1}：${name}`);
      dots[i].setAttribute("aria-current", i === active ? "true" : "false");
      dots[i].classList.toggle("is-active", i === active);
    });
    prev?.setAttribute("aria-label", lang === "en" ? "Previous project" : "上一个项目");
    next?.setAttribute("aria-label", lang === "en" ? "Next project" : "下一个项目");
    prev?.setAttribute("aria-disabled", String(active === 0));
    next?.setAttribute("aria-disabled", String(active === cards.length - 1));
    const hint = section.querySelector(".wc-hint");
    if (hint) hint.textContent = lang === "en" ? "SWIPE / ARROWS / SELECT" : "滑动 / 方向键 / 选择案例";
    if (heroImg) heroImg.alt = title;
  };

  const update = (idx, instant = false) => {
    if (!Number.isFinite(idx)) return;
    active = Math.max(0, Math.min(cards.length - 1, Math.trunc(idx)));
    instant = instant || reducedMotion.matches;
    const duration = instant ? 0 : 0.8;
    const cardWidth = cardEls[0].offsetWidth || 280;
    const gap = Number.parseFloat(getComputedStyle(strip).columnGap) || 0;
    const x = stage.clientWidth / 2 - active * (cardWidth + gap) - cardWidth / 2;
    window.gsap.to(strip, { x, duration, ease: "power2.out", overwrite: true });
    cardEls.forEach((el, i) => {
      window.gsap.to(el, {
        rotateY: (active - i) * 55, scale: i === active ? 1 : 0.85,
        duration, ease: instant ? "none" : "elastic.out(1, 0.2)", overwrite: true,
      });
      window.gsap.to(el.querySelector(".wc-card-cta"), { opacity: i === active ? 1 : 0, duration: instant ? 0 : 0.3, overwrite: true });
    });
    updateCopy();
    window.clearTimeout(heroTimer);
    if (!heroImg) return;
    const card = cards[active];
    if (heroImg.getAttribute("src") === card.src) {
      heroImg.classList.remove("is-changing");
      return;
    }
    const setHeroImage = () => {
      heroImg.src = card.src;
      heroImg.alt = card[getLang()][0];
      heroImg.classList.remove("is-changing");
    };
    if (instant) setHeroImage();
    else {
      heroImg.classList.add("is-changing");
      heroTimer = window.setTimeout(setHeroImage, 260);
    }
  };

  prev?.addEventListener("click", () => { cancelPendingInput(); update(active - 1); });
  next?.addEventListener("click", () => { cancelPendingInput(); update(active + 1); });
  cardEls.forEach((el, i) => el.addEventListener("click", (event) => {
    if (event.detail > 0 && performance.now() < suppressPointerClickUntil) {
      event.preventDefault();
      return;
    }
    if (overlayOpen()) return;
    cancelPendingInput();
    if (i !== active) { update(i); return; }
    window.LucianWorkCase?.open?.(cards[i].key, { trigger: el });
  }));

  stage.addEventListener("wheel", (event) => {
    if (overlayOpen() || event.defaultPrevented || event.ctrlKey) { cancelPendingInput(); return; }
    if ((event.deltaY > 0 && active === cards.length - 1) || (event.deltaY < 0 && active === 0)) {
      cancelPendingInput();
      return;
    }
    if (!event.deltaY) return;
    event.preventDefault();
    wheelAcc += event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? stage.clientHeight : 1);
    window.clearTimeout(wheelTimer);
    wheelTimer = window.setTimeout(() => {
      const delta = wheelAcc;
      cancelPendingInput();
      if (!overlayOpen() && Math.abs(delta) > 40) update(active + Math.sign(delta));
    }, 60);
  }, { passive: false });
  stage.addEventListener("pointerleave", (event) => {
    if (event.pointerType !== "touch") cancelPendingInput();
  });
  stage.addEventListener("touchstart", (event) => {
    cancelPendingInput();
    if (!overlayOpen() && event.touches.length === 1) touchStart = { x: event.touches[0].clientX, y: event.touches[0].clientY };
  }, { passive: true });
  stage.addEventListener("touchend", (event) => {
    const start = touchStart;
    cancelPendingInput();
    if (!start || overlayOpen()) return;
    const dx = start.x - event.changedTouches[0].clientX;
    const dy = start.y - event.changedTouches[0].clientY;
    if (Math.hypot(dx, dy) > 14) suppressPointerClickUntil = performance.now() + 400;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)) update(active + Math.sign(dx));
  }, { passive: true });
  stage.addEventListener("touchcancel", cancelPendingInput, { passive: true });
  section.addEventListener("keydown", (event) => {
    if (overlayOpen() || event.defaultPrevented || !["ArrowRight", "ArrowLeft", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    cancelPendingInput();
    const focusCard = cardEls.includes(document.activeElement);
    update(event.key === "Home" ? 0 : event.key === "End" ? cards.length - 1 : active + (event.key === "ArrowRight" ? 1 : -1));
    if (focusCard) cardEls[active].focus({ preventScroll: true });
  });

  window.addEventListener("lucian:work-overlay-change", cancelPendingInput);
  window.addEventListener("lucian:programmatic-section-jump", cancelPendingInput);
  window.addEventListener("lucian:return-to-entry", cancelPendingInput);
  window.addEventListener("resize", () => update(active, true));
  reducedMotion.addEventListener("change", () => update(active, true));
  document.addEventListener("visibilitychange", cancelPendingInput);
  window.LucianWorkCarousel = { goTo: update, refreshLanguage: updateCopy, cancelPendingInput };
  update(0, true);
})();
