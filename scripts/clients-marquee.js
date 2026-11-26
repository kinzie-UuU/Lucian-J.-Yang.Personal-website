(() => {
  const CONFIG = {
    smoothTau: 0.25,
    minCopies: 2,
    copyHeadroom: 2,
  };

  document.querySelectorAll(".clients-marquee.logoloop").forEach((root) => {
    const track = root.querySelector(".logoloop__track");
    const sourceList = root.querySelector(".logoloop__list");
    if (!track || !sourceList) return;

    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const speed = Number(root.dataset.speed || 74);
    const hoverSpeed = Number(root.dataset.hoverSpeed || 0);
    let seqWidth = 0;
    let offset = 0;
    let velocity = 0;
    let lastTimestamp = 0;
    let raf = 0;
    let isHovered = false;
    let isInView = false;
    let pageActive = true;

    const shouldAnimate = () => isInView && pageActive && !document.hidden && !prefersReducedMotion.matches;

    const buildList = (hidden = true) => {
      const list = document.createElement("ul");
      list.className = "logoloop__list";
      if (hidden) list.setAttribute("aria-hidden", "true");
      Array.from(sourceList.children).forEach((item) => list.appendChild(item.cloneNode(true)));
      return list;
    };

    const updateCopies = () => {
      track.replaceChildren(sourceList);
      sourceList.removeAttribute("aria-hidden");

      seqWidth = Math.ceil(sourceList.getBoundingClientRect().width);
      if (!seqWidth) return;

      const containerWidth = root.clientWidth || seqWidth;
      const copiesNeeded = Math.max(
        CONFIG.minCopies,
        Math.ceil(containerWidth / seqWidth) + CONFIG.copyHeadroom
      );

      for (let index = 1; index < copiesNeeded; index += 1) {
        track.appendChild(buildList(true));
      }

      offset = ((offset % seqWidth) + seqWidth) % seqWidth;
      track.style.transform = `translate3d(${-offset}px, 0, 0)`;
    };

    const animate = (timestamp) => {
      raf = 0;
      if (!shouldAnimate()) { lastTimestamp = 0; return; }
      if (!lastTimestamp) lastTimestamp = timestamp;
      const delta = Math.min(0.05, Math.max(0, timestamp - lastTimestamp) / 1000);
      lastTimestamp = timestamp;

      const targetVelocity = isHovered ? hoverSpeed : speed;
      const easing = 1 - Math.exp(-delta / CONFIG.smoothTau);
      velocity += (targetVelocity - velocity) * easing;

      if (seqWidth > 0) {
        offset = ((offset + velocity * delta) % seqWidth + seqWidth) % seqWidth;
        track.style.transform = `translate3d(${-offset}px, 0, 0)`;
      }

      raf = window.requestAnimationFrame(animate);
    };

    const syncAnimation = () => {
      if (!shouldAnimate()) {
        window.cancelAnimationFrame(raf);
        raf = 0;
        lastTimestamp = 0;
      } else if (!raf) {
        lastTimestamp = 0;
        raf = window.requestAnimationFrame(animate);
      }
    };

    const restart = () => {
      updateCopies();
      syncAnimation();
    };

    root.addEventListener("mouseenter", () => {
      isHovered = true;
    });
    root.addEventListener("mouseleave", () => {
      isHovered = false;
    });

    if (window.ResizeObserver) {
      const observer = new ResizeObserver(restart);
      observer.observe(root);
      observer.observe(sourceList);
    } else {
      window.addEventListener("resize", restart);
    }

    if (window.IntersectionObserver) {
      const visibilityObserver = new IntersectionObserver((entries) => {
        isInView = entries.some((entry) => entry.isIntersecting);
        syncAnimation();
      });
      visibilityObserver.observe(root);
    } else {
      const checkVisibility = () => {
        const rect = root.getBoundingClientRect();
        isInView = rect.bottom > 0 && rect.top < window.innerHeight;
        syncAnimation();
      };
      window.addEventListener("scroll", checkVisibility, { passive: true });
      window.addEventListener("resize", checkVisibility);
      checkVisibility();
    }
    document.addEventListener("visibilitychange", syncAnimation);
    window.addEventListener("pagehide", () => { pageActive = false; syncAnimation(); });
    window.addEventListener("pageshow", () => { pageActive = true; restart(); });
    prefersReducedMotion.addEventListener?.("change", syncAnimation);
    restart();
  });
})();
