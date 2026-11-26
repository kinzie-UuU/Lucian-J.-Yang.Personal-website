(() => {
  const runtime = window.LucianRuntime;
  const worksRows = Array.from(document.querySelectorAll(".works-row"));
  const workGallery = document.querySelector("#work-gallery");
  const workGalleryTrack = document.querySelector("#work-gallery-track");
  const workGalleryTitle = document.querySelector("#work-gallery-title");
  const workGalleryIndex = document.querySelector("#work-gallery-index");
  const workGalleryDescription = document.querySelector("#work-gallery-description");
  const workGalleryClose = document.querySelector("#work-gallery-close");
  const workGalleryBack = document.querySelector("#work-gallery-back");
  const workDetail = document.querySelector("#work-detail");
  if (!workGallery) return;
  workGallery.inert = true;
  const backgroundState = new Map();
  const languageControls = document.createElement("div");
  languageControls.className = "work-gallery-language";
  languageControls.setAttribute("role", "group");
  languageControls.setAttribute("aria-label", "Language");
  languageControls.innerHTML = '<button type="button" data-gallery-lang="zh">中</button><button type="button" data-gallery-lang="en">EN</button>';
  workGallery.querySelector(".work-gallery-actions")?.prepend(languageControls);
  languageControls.querySelectorAll("button").forEach((button) => {
    button.addEventListener("click", () => runtime?.switchLanguage?.(button.dataset.galleryLang));
  });

  let galleryOpen = false;
  let galleryMode = "projects";
  let galleryCategory = "oem";
  let galleryStep = 0;
  let projectDetailObserver = null;
  let gallerySourceItems = [];
  let galleryCurrentProject = null;
  let galleryReturnY = 0;
  let galleryReturnFocus = null;

  let circularCleanup = null;
  let circularCurrentIndex = 0;
  const circularImageCache = new Map();
  const prewarmedCategories = new Set();
  const transparentPixel = "data:image/gif;base64,R0lGODlhAQABAAAAACw=";

  const getCurrentLang = () => runtime?.getCurrentLang?.() || "zh";
  const isCircularGallery = () => workGallery?.classList.contains("is-circular");
  const isGalleryBrowsingMode = () => galleryMode === "projects";
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  const localizedValue = (value) => {
    const currentLang = getCurrentLang();
    if (value && typeof value === "object" && !Array.isArray(value)) {
      return value[currentLang] || value.en || value.zh || "";
    }
    return value || "";
  };

  const getAllWorkGalleryItems = () => Object.entries(workGalleryImages).flatMap(([categoryKey, items]) => (
    items.map((item, categoryIndex) => ({ ...item, categoryKey, categoryIndex }))
  ));

  const getCategoryWorkGalleryItems = (categoryKey) => (
    (workGalleryImages[categoryKey] || []).map((item, categoryIndex) => ({ ...item, categoryKey, categoryIndex }))
  );

  const getCategoryBrowseItems = (categoryKey) => {
    const imageItems = getCategoryWorkGalleryItems(categoryKey);
    if (imageItems.length) return imageItems;
    return getGalleryProjects(categoryKey);
  };

  const getGalleryProjects = (categoryKey) => {
    const projectItems = window.workGalleryProjects?.[categoryKey];
    if (projectItems?.length) {
      return projectItems.map((project, projectIndex) => ({
        ...project,
        categoryKey,
        categoryIndex: projectIndex,
        projectIndex,
        isProject: true
      }));
    }

    const fallbackItems = getCategoryWorkGalleryItems(categoryKey);
    return fallbackItems.length ? [{
      isProject: true,
      categoryKey,
      categoryIndex: 0,
      projectIndex: 0,
      projectKey: categoryKey,
      title: galleryText[getCurrentLang()]?.categoryTitles?.[categoryKey] || categoryKey,
      src: fallbackItems[0].src,
      cover: fallbackItems[0].src,
      position: fallbackItems[0].position || "center",
      imageCount: fallbackItems.length,
      items: fallbackItems
    }] : [];
  };

  const getGalleryDisplayIndex = (item, fallbackIndex = 0) => {
    const displayIndex = Number.isFinite(item?.projectIndex)
      ? item.projectIndex
      : Number.isFinite(item?.categoryIndex)
        ? item.categoryIndex
        : fallbackIndex;
    return String(displayIndex + 1).padStart(2, "0");
  };

  const getGalleryItemTitle = (item, index) => {
    const currentLang = getCurrentLang();
    const rawTitle = localizedValue(item?.title);
    if (item?.isProject) return rawTitle || `${galleryText[currentLang].project} ${getGalleryDisplayIndex(item, index)}`;
    const itemCategory = item?.categoryKey || galleryCategory;
    const itemIndex = Number.isFinite(item?.categoryIndex) ? item.categoryIndex : index;
    if (currentLang === "zh") {
      if (item?.title && typeof item.title === "object" && item.title.zh) return rawTitle;
      const giftMatch = rawTitle.match(/^GIFT PROJECT\s+(\d+)/i);
      if (giftMatch) return `${galleryText.zh.giftTitle} ${giftMatch[1]}`;
      const categoryTitle = galleryText.zh.categoryTitles[itemCategory] || galleryText.zh.project;
      return `${categoryTitle} ${getGalleryDisplayIndex(item, index)}`;
    }
    return rawTitle || `${galleryText[currentLang].project} ${getGalleryDisplayIndex(item, index)}`;
  };

  const getGalleryCategoryDescription = (item) => {
    const currentLang = getCurrentLang();
    const itemCategory = item?.categoryKey || galleryCategory;
    if (item?.isProject) {
      const imageCount = item.imageCount || item.items?.length || 0;
      const imageLabel = currentLang === "zh" ? `${imageCount} 张图片` : `${imageCount} images`;
      const categoryDescription = galleryText[currentLang]?.categoryDescriptions?.[itemCategory]
        || galleryText.zh?.categoryDescriptions?.[itemCategory]
        || "";
      return imageCount ? `${categoryDescription} · ${imageLabel}` : categoryDescription;
    }
    return galleryText[currentLang]?.categoryDescriptions?.[itemCategory]
      || galleryText.zh?.categoryDescriptions?.[itemCategory]
      || "";
  };

  const updateGalleryHeader = (item, index, fallbackTitle = "") => {
    if (workGalleryTitle) {
      workGalleryTitle.textContent = item ? getGalleryItemTitle(item, index) : fallbackTitle || galleryText[getCurrentLang()].project;
    }
    if (workGalleryIndex) {
      workGalleryIndex.textContent = getGalleryDisplayIndex(item, index);
    }
    if (workGalleryDescription) {
      workGalleryDescription.textContent = getGalleryCategoryDescription(item);
    }
  };

  const updateGalleryChromeText = () => {
    const currentLang = getCurrentLang();
    languageControls.querySelectorAll("button").forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.galleryLang === currentLang));
    });
    if (workGalleryBack) workGalleryBack.textContent = galleryText[currentLang].back;
    if (workGalleryClose) {
      workGalleryClose.setAttribute("aria-label", galleryText[currentLang].close);
      const label = workGalleryClose.querySelector(".work-gallery-close-label");
      if (label) label.textContent = galleryText[currentLang].close;
    }
  };

  const destroyCircularGallery = () => {
    if (!circularCleanup) return;
    circularCleanup();
    circularCleanup = null;
    workGallery?.classList.remove("is-depth-gallery");
  };

  const teardownProjectDetailMotion = () => {
    if (!projectDetailObserver) return;
    projectDetailObserver.disconnect();
    projectDetailObserver = null;
  };

  const setupProjectDetailMotion = () => {
    teardownProjectDetailMotion();
    if (!workGallery || !workDetail) return;
    const panels = Array.from(workDetail.querySelectorAll("[data-project-panel]"));
    if (!panels.length) return;

    if (!("IntersectionObserver" in window)) {
      panels.forEach((panel) => panel.classList.add("is-visible"));
      return;
    }

    projectDetailObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        entry.target.classList.toggle("is-visible", entry.isIntersecting);
      });
    }, {
      root: workGallery,
      rootMargin: "-8% 0px -16%",
      threshold: [0.18, 0.42, 0.68]
    });

    panels.forEach((panel) => {
      projectDetailObserver.observe(panel);
    });
  };

  const initDomCircularGallery = (root, sourceItems) => {
    root.innerHTML = "";
    root.classList.add("is-dom-fallback", "is-waterfall");

    let raf = 0;
    let disposed = false;
    let isDown = false;
    let didDrag = false;
    let activeCard = null;
    let suppressNextClick = false;
    let startX = 0;
    let startY = 0;
    let scrollTarget = 0;
    let scrollCurrent = scrollTarget;
    let dragStartTarget = scrollTarget;
    let columns = [];
    let columnCount = 3;
    let metrics = { width: 1, height: 1, cardWidth: 320, gap: 30 };
    let lazyImageObserver = null;
    const startedAt = performance.now();
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

    const getLoopIndex = (index) => {
      const total = Math.max(1, sourceItems.length);
      return ((index % total) + total) % total;
    };

    const getColumnCount = () => {
      const width = root.clientWidth || window.innerWidth;
      if (width >= 980) return 3;
      return width >= 600 ? 2 : 1;
    };

    const getCardFromEvent = (event) => {
      const directCard = event.target.closest?.(".work-waterfall-card");
      if (directCard) return directCard;

      const pointStack = document.elementsFromPoint?.(event.clientX, event.clientY) || [];
      const pointCard = pointStack
        .map((element) => element.closest?.(".work-waterfall-card"))
        .find(Boolean);
      return pointCard || null;
    };

    const openCard = (card) => {
      if (!card || galleryMode !== "projects") return;
      const index = Number.parseInt(card.dataset.index || "0", 10);
      openProjectDetail(index);
    };

    const loadCardImage = (image) => {
      if (!image?.dataset?.src) return;
      image.src = image.dataset.src;
      image.removeAttribute("data-src");
      image.classList.add("is-loading");
      image.decode?.()
        .then(() => image.classList.remove("is-loading"))
        .catch(() => image.classList.remove("is-loading"));
    };

    const observeLazyImage = (image, eager = false) => {
      if (!image) return;
      if (eager || !lazyImageObserver) {
        loadCardImage(image);
        return;
      }
      lazyImageObserver.observe(image);
    };

    const makeCard = (item, index, options = {}) => {
      const eager = Boolean(options.eager);
      const card = document.createElement("button");
      card.className = "work-waterfall-card";
      if (item.isProject) card.classList.add("is-project-card");
      card.type = "button";
      card.dataset.index = String(index);
      card.style.setProperty("--gallery-position", item.position || "center");
      const imageCount = item.imageCount || item.items?.length || 0;
      const imageCountLabel = getCurrentLang() === "zh" ? `${imageCount} 张图片` : `${imageCount} IMAGES`;
      card.innerHTML = `
        <span class="work-waterfall-image">
          <img
            src="${eager ? item.src : transparentPixel}"
            ${eager ? "" : `data-src="${item.src}"`}
            alt=""
            draggable="false"
            decoding="async"
            loading="${eager ? "eager" : "lazy"}"
            fetchpriority="${eager ? "high" : "low"}"
          >
        </span>
        <span class="work-waterfall-title">${getGalleryItemTitle(item, index)}</span>
        ${item.isProject ? `<span class="work-waterfall-count">${imageCountLabel}</span>` : ""}
      `;
      observeLazyImage(card.querySelector("img"), eager);
      card.addEventListener("click", (event) => {
        if (!isGalleryBrowsingMode()) return;
        if (didDrag || suppressNextClick) {
          suppressNextClick = false;
          return;
        }
        event.preventDefault();
        event.stopPropagation();
        openCard(card);
      });
      card.addEventListener("keydown", (event) => {
        if (!isGalleryBrowsingMode() || (event.key !== "Enter" && event.key !== " ")) return;
        event.preventDefault();
        event.stopPropagation();
        openCard(card);
      });
      return card;
    };

    const buildColumns = () => {
      columnCount = getColumnCount();
      root.innerHTML = "";
      lazyImageObserver?.disconnect();
      lazyImageObserver = "IntersectionObserver" in window
        ? new IntersectionObserver((entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            lazyImageObserver?.unobserve(entry.target);
            loadCardImage(entry.target);
          });
        }, {
          root: workGallery,
          rootMargin: "140% 0px",
          threshold: 0.01,
        })
        : null;
      const shell = document.createElement("div");
      shell.className = "work-waterfall";
      root.appendChild(shell);

      columns = Array.from({ length: columnCount }, (_, columnIndex) => {
        const box = document.createElement("div");
        box.className = "work-waterfall-column";
        box.style.setProperty("--column-index", String(columnIndex));
        const list = document.createElement("div");
        list.className = "work-waterfall-list";
        box.appendChild(list);
        shell.appendChild(box);
        return { box, list, height: 1, speed: 0.62 + (columnIndex % 3) * 0.1 };
      });

      const repeated = Array.from({ length: 4 }, () => sourceItems).flat();
      repeated.forEach((item, repeatedIndex) => {
        const realIndex = getLoopIndex(repeatedIndex);
        const column = columns[realIndex % columnCount];
        column.list.appendChild(makeCard(item, realIndex, {
          eager: repeatedIndex < columnCount * 2,
        }));
      });

      columns.forEach((column) => {
        column.height = Math.max(1, column.list.scrollHeight / 4);
      });
    };

    const resize = () => {
      const nextColumnCount = getColumnCount();
      const width = Math.max(1, root.clientWidth || window.innerWidth);
      const inset = width <= 768 ? 18 : clamp(width * 0.044, 28, 88);
      const gap = clamp(width * 0.026, 24, 48);
      // Reserve horizontal space for the 10px drift, scale and focus outline.
      const availableCardWidth = Math.max(1, (width - inset * 2 - 28 - gap * (nextColumnCount - 1)) / nextColumnCount);
      const preferredCardWidth = nextColumnCount === 1 ? Math.min(360, width - 72) : clamp(width * 0.22, 260, 430);
      metrics = {
        width,
        height: Math.max(1, root.clientHeight || window.innerHeight),
        cardWidth: Math.min(preferredCardWidth, availableCardWidth),
        gap,
      };
      root.style.setProperty("--waterfall-card-width", `${metrics.cardWidth}px`);
      root.style.setProperty("--waterfall-gap", `${metrics.gap}px`);
      if (!columns.length || nextColumnCount !== columnCount) {
        const focusWasInTrack = root.contains(document.activeElement);
        buildColumns();
        if (focusWasInTrack) workGalleryClose?.focus({ preventScroll: true });
      } else {
        columns.forEach((column) => {
          column.height = Math.max(1, column.list.scrollHeight / 4);
        });
      }
    };

    const render = () => {
      raf = 0;
      if (disposed || document.hidden) return;
      scrollCurrent += (scrollTarget - scrollCurrent) * (reducedMotion.matches ? 1 : 0.055);
      const animateDecorations = !reducedMotion.matches && !root.contains(document.activeElement);
      const elapsed = animateDecorations ? (performance.now() - startedAt) / 1000 : 0;

      columns.forEach((column, columnIndex) => {
        const direction = columnIndex % 2 === 0 ? 1 : -1;
        const offset = columnIndex * column.height * 0.21;
        const raw = scrollCurrent * column.speed * direction + offset;
        const loop = ((raw % column.height) + column.height) % column.height;
        const driftX = animateDecorations ? Math.sin(elapsed * 0.24 + columnIndex * 1.7) * 10 : 0;
        const driftY = animateDecorations ? Math.sin(elapsed * 0.34 + columnIndex * 2.1) * 22 : 0;
        column.list.style.transform = `translate3d(${driftX.toFixed(2)}px, ${(-column.height + loop + driftY).toFixed(2)}px, 0)`;

        const cards = column.list.children;
        for (let index = 0; index < cards.length; index += 1) {
          const card = cards[index];
          const wave = animateDecorations ? Math.sin(elapsed * 0.52 + index * 0.74 + columnIndex * 1.25) * 5.2 : 0;
          const breathe = animateDecorations ? 1 + Math.sin(elapsed * 0.38 + index * 0.41) * 0.006 : 1;
          card.style.transform = `translate3d(0, ${wave.toFixed(2)}px, 0) scale(${breathe.toFixed(4)})`;
          const img = card.querySelector("img");
          if (img) {
            img.style.transform = `translate3d(0, ${(wave * -0.42).toFixed(2)}px, 0) scale(1.055)`;
          }
        }
      });

      if (animateDecorations || Math.abs(scrollTarget - scrollCurrent) > 0.1) raf = window.requestAnimationFrame(render);
    };

    const refreshMotion = () => {
      if (raf) window.cancelAnimationFrame(raf);
      raf = 0;
      if (!disposed && !document.hidden) raf = window.requestAnimationFrame(render);
    };
    const onResize = () => {
      resize();
      refreshMotion();
    };

    const onWheel = (event) => {
      if (!isCircularGallery() || !isGalleryBrowsingMode() || event.ctrlKey || !root.contains(event.target)) return;
      event.preventDefault();
      event.stopPropagation();
      const delta = Math.abs(event.deltaY) > Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
      scrollTarget += delta * 0.68;
      refreshMotion();
    };

    const onPointerDown = (event) => {
      if (!isGalleryBrowsingMode()) return;
      if (event.pointerType === "mouse" && event.button !== 0) return;
      isDown = true;
      didDrag = false;
      activeCard = getCardFromEvent(event);
      startX = event.clientX;
      startY = event.clientY;
      dragStartTarget = scrollTarget;
      root.classList.add("is-dragging");
      root.setPointerCapture?.(event.pointerId);
    };

    const onPointerMove = (event) => {
      if (!isDown) return;
      const dy = event.clientY - startY;
      if (Math.hypot(event.clientX - startX, dy) > 14) {
        didDrag = true;
        scrollTarget = dragStartTarget - dy * 1.4;
        refreshMotion();
      }
    };

    const onPointerUp = (event) => {
      if (!isDown) return;
      isDown = false;
      root.classList.remove("is-dragging");
      root.releasePointerCapture?.(event.pointerId);
      if (didDrag) {
        activeCard = null;
        return;
      }

      const card = activeCard || getCardFromEvent(event);
      activeCard = null;
      if (!card) return;
      suppressNextClick = true;
      openCard(card);
    };

    const onPointerCancel = (event) => {
      isDown = false;
      didDrag = true;
      activeCard = null;
      root.classList.remove("is-dragging");
      if (root.hasPointerCapture?.(event.pointerId)) root.releasePointerCapture(event.pointerId);
    };

    const onClick = (event) => {
      if (!isGalleryBrowsingMode()) return;
      const card = getCardFromEvent(event);
      if (!card) return;
      event.preventDefault();
      event.stopPropagation();
      if (suppressNextClick) {
        suppressNextClick = false;
        event.stopImmediatePropagation?.();
        return;
      }
      if (didDrag) return;
      openCard(card);
    };

    resize();
    window.addEventListener("resize", onResize);
    window.addEventListener("wheel", onWheel, { passive: false, capture: true });
    root.addEventListener("pointerdown", onPointerDown);
    root.addEventListener("pointermove", onPointerMove);
    root.addEventListener("pointerup", onPointerUp);
    root.addEventListener("pointercancel", onPointerCancel);
    root.addEventListener("click", onClick, true);
    root.addEventListener("focusin", refreshMotion);
    root.addEventListener("focusout", refreshMotion);
    document.addEventListener("visibilitychange", refreshMotion);
    reducedMotion.addEventListener("change", refreshMotion);
    render();

    circularCleanup = () => {
      disposed = true;
      if (raf) window.cancelAnimationFrame(raf);
      lazyImageObserver?.disconnect();
      lazyImageObserver = null;
      window.removeEventListener("resize", onResize);
      window.removeEventListener("wheel", onWheel, { capture: true });
      root.removeEventListener("pointerdown", onPointerDown);
      root.removeEventListener("pointermove", onPointerMove);
      root.removeEventListener("pointerup", onPointerUp);
      root.removeEventListener("pointercancel", onPointerCancel);
      root.removeEventListener("click", onClick, true);
      root.removeEventListener("focusin", refreshMotion);
      root.removeEventListener("focusout", refreshMotion);
      document.removeEventListener("visibilitychange", refreshMotion);
      reducedMotion.removeEventListener("change", refreshMotion);
      root.classList.remove("is-dom-fallback", "is-waterfall");
      root.innerHTML = "";
    };
  };

  const initCircularGallery = (items) => {
    destroyCircularGallery();
    const root = workGalleryTrack?.querySelector(".work-circular-root");
    if (!root) return;

    const sourceItems = items.length ? items : getAllWorkGalleryItems();
    if (!sourceItems.length) return;

    root.innerHTML = "";
    initDomCircularGallery(root, sourceItems);
  };

  const buildGalleryItems = (items, { defer = false } = {}) => {
    if (!workGalleryTrack) return;
    gallerySourceItems = items;
    destroyCircularGallery();
    workGallery?.classList.add("is-circular");
    workGalleryTrack.style.transform = "translate3d(0, 0, 0)";
    workGalleryTrack.innerHTML = `
      <div class="work-circular-root">
      </div>
    `;
    if (defer) {
      window.requestAnimationFrame(() => {
        if (!galleryOpen || !isGalleryBrowsingMode()) return;
        initCircularGallery(items);
      });
      return;
    }
    initCircularGallery(items);
  };

  const prewarmCircularGallery = (category) => {
    if (prewarmedCategories.has(category) || navigator.connection?.saveData) return;
    prewarmedCategories.add(category);
    // A pointer/focus on an actual entry is intent; idle page load is not.
    getCategoryBrowseItems(category).slice(0, 2).forEach((item) => {
        const src = item.cover || item.src;
        if (src && !circularImageCache.has(src)) {
          const img = new Image();
          img.decoding = "async";
          img.fetchPriority = "low";
          img.src = src;
          circularImageCache.set(src, img);
          if (img.decode) img.decode().catch(() => {});
        }
    });
  };

  const renderProjectDetail = (project, index) => {
    if (!workDetail || !project) return;
    const currentLang = getCurrentLang();
    const copy = galleryText[currentLang];
    const items = project.items || [];
    const cover = items[0] || project;
    const title = getGalleryItemTitle(project, index);
    const categoryTitle = copy.categoryTitles?.[project.categoryKey] || copy.project;
    const summary = getGalleryCategoryDescription(project);
    const detailItems = items.length ? items : [cover];
    const imageLabel = currentLang === "zh" ? `${detailItems.length} 张图片` : `${detailItems.length} IMAGES`;
    const getProjectFrameClass = (item) => (
      /\.png(?:[?#].*)?$/i.test(item?.src || "") ? " is-png-frame" : ""
    );
    workDetail.innerHTML = `
      <section class="work-project-case">
        <aside class="work-detail-side work-project-info">
          <div>
            <p class="work-detail-kicker">${categoryTitle} ${getGalleryDisplayIndex(project, index)}</p>
            <h4 class="work-detail-name">${title}</h4>
            <div class="work-detail-tags">
              <span class="work-detail-tag">${categoryTitle}</span>
              <span class="work-detail-tag">${imageLabel}</span>
            </div>
          </div>
          <div class="work-detail-body">
            <p class="work-detail-copy">${summary}</p>
            <p>${copy.summary}</p>
          </div>
        </aside>
        <div class="work-project-stream" aria-label="${title}">
            ${detailItems.map((item, itemIndex) => `
              <section class="work-detail-full work-project-panel${itemIndex === 0 ? " is-hero-panel" : ""}${itemIndex % 3 === 1 ? " is-split-panel" : ""}" data-project-panel style="--project-image-index: ${itemIndex};">
                <figure class="work-detail-full-figure${getProjectFrameClass(item)}" style="--gallery-position: ${item.position || "center"};">
                  <img
                    src="${item.src}"
                    alt=""
                    decoding="async"
                    loading="${itemIndex === 0 ? "eager" : "lazy"}"
                    ${itemIndex === 0 ? 'fetchpriority="high"' : 'fetchpriority="low"'}
                  >
                  <figcaption class="work-project-image-caption">${String(itemIndex + 1).padStart(2, "0")} / ${getGalleryItemTitle(item, itemIndex)}</figcaption>
                </figure>
              </section>
            `).join("")}
        </div>
      </section>
    `;
    setupProjectDetailMotion();
  };

  const openProjectDetail = (index, { playTone = true } = {}) => {
    if (!workGallery) return;
    const projects = gallerySourceItems.length ? gallerySourceItems : getGalleryProjects(galleryCategory);
    const project = projects[index] || projects[0];
    if (!project) return;
    galleryStep = Math.max(0, Math.min(projects.length - 1, index));
    galleryCurrentProject = project;
    galleryMode = "project-detail";
    destroyCircularGallery();
    renderProjectDetail(project, galleryStep);
    workGallery.classList.add("is-detail", "is-project-detail");
    workGallery.classList.remove("is-circular");
    updateGalleryChromeText();
    updateGalleryHeader(project, galleryStep);
    workGallery.scrollTo({ top: 0, behavior: "auto" });
    workGalleryBack?.focus({ preventScroll: true });
    if (playTone) runtime?.playUiTone?.("click");
  };

  const returnToGalleryIndex = () => {
    if (!workGallery) return;
    galleryMode = "projects";
    teardownProjectDetailMotion();
    workGallery.classList.remove("is-detail", "is-project-detail");
    if (workDetail) workDetail.innerHTML = "";
    galleryCurrentProject = null;
    const projects = gallerySourceItems.length ? gallerySourceItems : getGalleryProjects(galleryCategory);
    buildGalleryItems(projects);
    const activeProject = projects[galleryStep] || projects[0];
    updateGalleryHeader(activeProject, galleryStep);
    const candidates = Array.from(workGalleryTrack.querySelectorAll(`.work-waterfall-card[data-index="${galleryStep}"]`))
      .map((element) => {
        const box = element.getBoundingClientRect();
        const width = Math.max(0, Math.min(box.right, window.innerWidth) - Math.max(box.left, 0));
        const height = Math.max(0, Math.min(box.bottom, window.innerHeight) - Math.max(box.top, 0));
        return { element, visibleArea: width * height };
      })
      .sort((a, b) => b.visibleArea - a.visibleArea);
    const returnCard = candidates[0]?.visibleArea > 0 ? candidates[0].element : null;
    (returnCard || workGalleryClose)?.focus({ preventScroll: true });
  };

  const refreshLanguage = () => {
    updateGalleryChromeText();
    if (!workGallery || !galleryOpen) return;
    const focusWasInTrack = workGalleryTrack?.contains(document.activeElement);

    const items = gallerySourceItems.length ? gallerySourceItems : getGalleryProjects(galleryCategory);

    if (galleryMode === "project-detail") {
      const project = galleryCurrentProject || items[galleryStep] || items[0];
      renderProjectDetail(project, galleryStep);
      updateGalleryHeader(project, galleryStep);
      return;
    }

    buildGalleryItems(items);
    const activeItem = items[galleryStep];
    updateGalleryHeader(activeItem, galleryStep);
    if (focusWasInTrack) workGalleryClose?.focus({ preventScroll: true });
  };

  const showGallery = () => {
    window.LucianWechatModal?.close?.({ restoreFocus: false });
    window.LucianWorkCase?.close?.({ restoreFocus: false });
    runtime?.hideWorksPreview?.();
    if (!galleryOpen) {
      galleryReturnFocus = document.activeElement;
      let branch = workGallery;
      while (branch.parentElement) {
        Array.from(branch.parentElement.children).forEach((element) => {
          if (element === branch) return;
          backgroundState.set(element, element.inert);
          element.inert = true;
        });
        branch = branch.parentElement;
        if (branch === document.body) break;
      }
    }
    galleryReturnY = window.scrollY || window.pageYOffset || 0;
    document.body.classList.add("work-gallery-open");
    document.documentElement.classList.add("work-gallery-open");
    workGallery.setAttribute("aria-hidden", "false");
    workGallery.classList.remove("is-open");
    void workGallery.offsetWidth;
    workGallery.classList.add("is-open");
    galleryOpen = true;
    workGallery.inert = false;
    void workGallery.offsetWidth;
    workGalleryClose?.focus({ preventScroll: true });
    window.dispatchEvent(new CustomEvent("lucian:work-overlay-change", { detail: { type: "gallery", open: true } }));
    runtime?.playUiTone?.("click");
  };

  const getCategoryTitle = (category) => {
    const currentLang = getCurrentLang();
    return galleryText[currentLang]?.categoryTitles?.[category]
      || galleryText.zh?.categoryTitles?.[category]
      || "Project";
  };

  const openCategory = (category = "oem", title = getCategoryTitle(category)) => {
    if (!workGallery || !workGalleryTrack) return;
    const browseItems = getCategoryBrowseItems(category);
    const initialIndex = 0;
    galleryCategory = category;
    galleryMode = "projects";
    galleryStep = initialIndex;
    galleryCurrentProject = null;
    teardownProjectDetailMotion();
    workGallery.classList.remove("is-detail");
    workGallery.classList.remove("is-project-detail");
    if (workDetail) workDetail.innerHTML = "";
    updateGalleryChromeText();
    updateGalleryHeader(browseItems[initialIndex], initialIndex, title);
    buildGalleryItems(browseItems, { defer: true });
    showGallery();
  };

  const openWorkGallery = (row) => {
    if (row.dataset.featuredOnly === "true") return;
    const category = row.dataset.category || "oem";
    const title = row.querySelector(".works-row-name")?.textContent.trim() || getCategoryTitle(category);
    if (["brand", "aigc"].includes(category)) {
      openCategory(category, title);
      return;
    }
    if (row.dataset.projectIndex) {
      openProject({ category, projectIndex: row.dataset.projectIndex, title });
      return;
    }
    openCategory(category, title);
  };

  const openProject = ({ category = "oem", projectIndex = 0, title = "" } = {}) => {
    const parsedIndex = Number.parseInt(projectIndex, 10);
    const projects = getGalleryProjects(category);
    if (!projects.length) {
      openCategory(category, title || getCategoryTitle(category));
      return;
    }

    galleryCategory = category;
    gallerySourceItems = projects;
    galleryCurrentProject = null;
    galleryStep = Math.max(0, Math.min(projects.length - 1, Number.isFinite(parsedIndex) ? parsedIndex : 0));
    teardownProjectDetailMotion();
    destroyCircularGallery();
    if (workGalleryTrack) workGalleryTrack.innerHTML = "";
    updateGalleryChromeText();
    showGallery();
    openProjectDetail(galleryStep, { playTone: false });
  };

  const close = ({ restoreFocus = true, restoreScroll = true } = {}) => {
    if (!workGallery || !galleryOpen) return;
    const restorePageScroll = () => {
      if (!restoreScroll || galleryReturnY <= 0) return;
      window.scrollTo(0, galleryReturnY);
    };

    galleryOpen = false;
    galleryMode = "projects";
    galleryCurrentProject = null;
    teardownProjectDetailMotion();
    destroyCircularGallery();
    workGallery.classList.remove("is-open");
    workGallery.classList.remove("is-detail");
    workGallery.classList.remove("is-project-detail");
    workGallery.classList.remove("is-circular");
    document.body.classList.remove("work-gallery-open");
    document.documentElement.classList.remove("work-gallery-open");
    backgroundState.forEach((inert, element) => { element.inert = inert; });
    backgroundState.clear();
    if (workDetail) workDetail.innerHTML = "";
    if (workGalleryTrack) workGalleryTrack.innerHTML = "";
    if (workGalleryDescription) workGalleryDescription.textContent = "";
    restorePageScroll();
    if (restoreFocus && galleryReturnFocus?.isConnected) galleryReturnFocus.focus({ preventScroll: true });
    if (workGallery.contains(document.activeElement)) document.activeElement.blur();
    workGallery.inert = true;
    workGallery.setAttribute("aria-hidden", "true");
    galleryReturnFocus = null;
    window.dispatchEvent(new CustomEvent("lucian:work-overlay-change", { detail: { type: "gallery", open: false } }));
  };

  worksRows.forEach((row) => {
    if (row.dataset.featuredOnly === "true") return;
    const prewarm = () => prewarmCircularGallery(row.dataset.category || "oem");
    row.addEventListener("pointerenter", prewarm, { once: true });
    row.addEventListener("focus", prewarm, { once: true });
    row.addEventListener("click", () => openWorkGallery(row));
    row.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      openWorkGallery(row);
    });
  });

  workGalleryBack?.addEventListener("click", returnToGalleryIndex);
  workGalleryClose?.addEventListener("click", close);
  window.addEventListener("keydown", (event) => {
    if (!galleryOpen) return;
    if (event.key === "Escape" && document.querySelector("#wechat-qr-modal.is-open")) return;
    if (event.key === "Escape") {
      event.preventDefault();
      close();
    } else if (event.key === "Tab") {
      const focusable = Array.from(workGallery.querySelectorAll('button:not([disabled]), a[href], [tabindex="0"]'))
        .filter((element) => {
          const box = element.getBoundingClientRect();
          return box.width && box.height && box.bottom > 0 && box.top < window.innerHeight
            && box.right > 0 && box.left < window.innerWidth && getComputedStyle(element).visibility !== "hidden";
        });
      const index = focusable.indexOf(document.activeElement);
      const next = index < 0 ? (event.shiftKey ? focusable.length - 1 : 0)
        : (index + (event.shiftKey ? -1 : 1) + focusable.length) % focusable.length;
      event.preventDefault();
      (focusable[next] || workGalleryClose)?.focus({ preventScroll: true });
    }
  });
  document.addEventListener("focusin", (event) => {
    if (galleryOpen && !workGallery.contains(event.target)) workGalleryClose?.focus({ preventScroll: true });
  });

  updateGalleryChromeText();

  window.LucianWorkGallery = {
    close,
    isOpen: () => galleryOpen,
    openCategory,
    openProject,
    refreshLanguage,
  };
})();
