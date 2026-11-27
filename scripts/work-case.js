/* ============================================================================
   Work case — 深度案例浮层逻辑
   点击带有案例数据 (window.workCaseData[category:projectIndex]) 的 works-row，
   渲染编辑式案例页并以全屏浮层打开。ESC / 关闭按钮 / 背景关闭，锁背景滚动。
   仅对有数据的行接管点击；无数据的行保持原状。
   ============================================================================ */
(() => {
  const data = window.workCaseData;
  if (!data) return;

  const rows = Array.from(document.querySelectorAll(".works-row"));
  if (!rows.length) return;

  const keyOf = (row) => {
    const cat = row.dataset.category || "";
    const idx = row.dataset.projectIndex;
    return idx != null && idx !== "" ? `${cat}:${idx}` : "";
  };

  const playTone = (type) => window.LucianRuntime?.playUiTone?.(type);
  const getLang = () => document.documentElement.lang.startsWith("en") ? "en" : "zh";

  // ---- overlay shell ----
  const overlay = document.createElement("div");
  overlay.className = "work-case-overlay";
  overlay.setAttribute("aria-hidden", "true");
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-labelledby", "work-case-title");
  overlay.inert = true;
  overlay.innerHTML =
    '<button class="work-case-close" type="button" aria-label="关闭案例">✕</button>' +
    '<div class="work-case-language" role="group" aria-label="Language"><button type="button" data-case-lang="zh">中</button><button type="button" data-case-lang="en">EN</button></div>' +
    '<div class="work-case-body"></div>';
  document.body.appendChild(overlay);
  const body = overlay.querySelector(".work-case-body");
  const closeBtn = overlay.querySelector(".work-case-close");

  const esc = (s) => String(s == null ? "" : s);

  const renderSeriesRow = (block) => {
    if (block.layout === "half-pair") {
      return (
        '<div class="work-case-series-row">' +
        block.items
          .map(
            (it) =>
              '<figure class="work-case-fig work-case-col-half">' +
              `<img src="${esc(it.src)}" alt="${esc(it.name)}" loading="lazy" decoding="async">` +
              '<figcaption class="work-case-fig-lbl">' +
              `<span class="n">${esc(it.name)}</span><span class="c">${esc(it.caption)}</span>` +
              "</figcaption></figure>"
          )
          .join("") +
        "</div>"
      );
    }
    const rev = block.layout === "wide-text-rev" ? " rev" : "";
    return (
      `<div class="work-case-series-row${rev}">` +
      '<figure class="work-case-fig work-case-col-wide">' +
      `<img src="${esc(block.src)}" alt="${esc(block.name)}" loading="lazy" decoding="async">` +
      '<figcaption class="work-case-fig-lbl">' +
      `<span class="n">${esc(block.name)}</span><span class="c">${esc(block.caption)}</span>` +
      "</figcaption></figure>" +
      `<div class="work-case-col-rest"><p>${esc(block.note)}</p></div>` +
      "</div>"
    );
  };

  const renderStats = (stats) =>
    (stats || [])
      .map(
        (s) =>
          '<div class="work-case-data-row">' +
          `<span class="n">${esc(s.n)}${s.plus ? '<span style="font-size:0.5em">+</span>' : ""}</span>` +
          `<span class="l">${esc(s.l)}</span>` +
          "</div>"
      )
      .join("");

  const render = (c) => {
    const english = getLang() === "en";
    body.innerHTML =
      // RUNNING HEAD (fixed)
      '<div class="work-case-runhead">' +
        `<span>${esc(c.eyebrowRight || "LUCIAN J. YANG")}</span>` +
        `<span>${esc(c.eyebrowLeft || c.coverIdx)}</span>` +
      "</div>" +
      // COVER
      '<section class="work-case-cover">' +
        `<div class="work-case-cover-idx">${esc(c.coverIdx)}</div>` +
        '<div class="work-case-cover-headline">' +
          '<div class="work-case-cover-main">' +
            `<h1 class="work-case-cover-title" id="work-case-title">${esc(c.coverTitle)}</h1>` +
            `<p class="work-case-cover-year">${esc(c.coverYear)}</p>` +
          "</div>" +
          '<div class="work-case-cover-side">' +
            `<span class="work-case-cover-en">${esc(c.coverEn)}</span>` +
            `<div class="work-case-cover-meta">${esc(c.coverMeta)}</div>` +
          "</div>" +
        "</div>" +
      "</section>" +
      // HERO
      (c.hero
        ? '<section class="work-case-bleed">' +
          `<img src="${esc(c.hero.src)}" alt="${esc(c.hero.title)}" decoding="async">` +
          '<div class="work-case-bleed-cap">' +
          `<div class="t">${esc(c.hero.title)}</div><div class="s">${esc(c.hero.sub)}</div>` +
          "</div></section>"
        : "") +
      // STATEMENT
      (c.statement
        ? '<section class="work-case-stmt">' +
          `<span class="work-case-mono work-case-stmt-kick">${english ? "THE JUDGMENT" : "判断 — THE JUDGMENT"}</span>` +
          `<blockquote>${esc(c.statement.quote)}</blockquote>` +
          `<p class="work-case-stmt-sup">${esc(c.statement.support)}</p>` +
          "</section>"
        : "") +
      // SERIES
      (c.series && c.series.length
        ? '<section class="work-case-series">' + c.series.map(renderSeriesRow).join("") + "</section>"
        : "") +
      // FACTS
      '<section class="work-case-facts">' +
        "<div>" +
          `<div class="work-case-facts-lab">${english ? "CONTEXT" : "背景 — CONTEXT"}</div>` +
          `<p>${esc(c.context)}</p>` +
        "</div>" +
        "<div>" +
          `<div class="work-case-facts-lab">${english ? "IN MARKET" : "落地 — IN MARKET"}</div>` +
          `<div class="work-case-data">${renderStats(c.stats)}</div>` +
        "</div>" +
      "</section>" +
      '<div class="work-case-end">' +
        "<span>LUCIAN J. YANG — PACKAGING</span>" +
        `<span>${esc(c.coverYear)}</span>` +
      "</div>";
  };

  let lastFocus = null;
  let currentCase = null;
  const backgroundState = new Map();

  const isOpen = () => overlay.classList.contains("is-open");
  const notifyOverlay = (open) => window.dispatchEvent(new CustomEvent("lucian:work-overlay-change", {
    detail: { type: "case", open },
  }));
  const refreshLanguage = () => {
    const lang = getLang();
    closeBtn.setAttribute("aria-label", lang === "en" ? "Close case study" : "关闭案例");
    overlay.querySelectorAll("[data-case-lang]").forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.caseLang === lang));
    });
    if (!currentCase) return;
    const scrollTop = overlay.scrollTop;
    render(lang === "en" ? currentCase.en || currentCase : currentCase);
    overlay.scrollTop = scrollTop;
  };

  const open = (key, { trigger = document.activeElement } = {}) => {
    const c = typeof key === "string" ? data[key] : key;
    if (!c) return false;
    window.LucianWechatModal?.close?.({ restoreFocus: false });
    if (window.LucianWorkGallery?.isOpen?.()) window.LucianWorkGallery.close({ restoreFocus: false });
    if (!isOpen()) {
      lastFocus = trigger;
      Array.from(document.body.children).forEach((element) => {
        if (element === overlay) return;
        backgroundState.set(element, element.inert);
        element.inert = true;
      });
    }
    currentCase = c;
    refreshLanguage();
    overlay.scrollTop = 0;
    document.body.classList.add("work-case-open");
    document.documentElement.classList.add("work-case-open");
    overlay.classList.add("is-open");
    overlay.setAttribute("aria-hidden", "false");
    overlay.inert = false;
    closeBtn.focus({ preventScroll: true });
    notifyOverlay(true);
    playTone("click");
    return true;
  };

  const close = ({ restoreFocus = true } = {}) => {
    if (!isOpen()) return;
    overlay.classList.remove("is-open");
    document.body.classList.remove("work-case-open");
    document.documentElement.classList.remove("work-case-open");
    backgroundState.forEach((inert, element) => { element.inert = inert; });
    backgroundState.clear();
    if (restoreFocus && lastFocus?.isConnected && typeof lastFocus.focus === "function") {
      lastFocus.focus({ preventScroll: true });
    }
    if (overlay.contains(document.activeElement)) document.activeElement.blur();
    overlay.inert = true;
    overlay.setAttribute("aria-hidden", "true");
    lastFocus = null;
    currentCase = null;
    notifyOverlay(false);
  };

  closeBtn.addEventListener("click", close);
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) close();
  });
  document.addEventListener("keydown", (e) => {
    if (!isOpen()) return;
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopImmediatePropagation();
      close();
    } else if (e.key === "Tab") {
      const focusable = Array.from(overlay.querySelectorAll('button:not([disabled]), a[href], [tabindex="0"]'))
        .filter((element) => element.getClientRects().length);
      const first = focusable[0] || closeBtn;
      const last = focusable[focusable.length - 1] || closeBtn;
      if (e.shiftKey && (document.activeElement === first || !overlay.contains(document.activeElement))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (document.activeElement === last || !overlay.contains(document.activeElement))) {
        e.preventDefault();
        first.focus();
      }
    }
  }, true);
  document.addEventListener("focusin", (event) => {
    if (isOpen() && !overlay.contains(event.target)) closeBtn.focus({ preventScroll: true });
  });
  overlay.querySelectorAll("[data-case-lang]").forEach((button) => {
    button.addEventListener("click", () => window.LucianRuntime?.switchLanguage?.(button.dataset.caseLang));
  });
  window.addEventListener("lucian:programmatic-section-jump", () => close({ restoreFocus: false }));
  window.addEventListener("lucian:return-to-entry", () => close({ restoreFocus: false }));

  // ---- wire rows that have case data ----
  rows.forEach((row) => {
    const c = data[keyOf(row)];
    if (!c) return;
    row.classList.add("works-row--has-case");
    row.style.cursor = "pointer";
    row.addEventListener(
      "click",
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        open(c, { trigger: row });
      },
      true
    );
    row.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      open(c, { trigger: row });
    });
  });
  window.LucianWorkCase = { open, close, isOpen, refreshLanguage };
  refreshLanguage();
})();
