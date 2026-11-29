(() => {
  const runtime = window.LucianRuntime;
  if (!runtime) return;

  const soundToggle = document.querySelector("#sound-toggle");
  const soundStateNode = soundToggle?.querySelector(".top-meta-sound-state");
  const fullscreenToggle = document.querySelector("#fullscreen-toggle");
  const SOUND_STORAGE_KEY = "lucianYangSoundEnabled";

  const readStoredBoolean = (key, fallback) => {
    try {
      const value = window.localStorage.getItem(key);
      if (value === null) return fallback;
      return value === "1";
    } catch {
      return fallback;
    }
  };

  const writeStoredBoolean = (key, value) => {
    try {
      window.localStorage.setItem(key, value ? "1" : "0");
    } catch {
      // Ignore storage failures and keep the in-memory preference.
    }
  };

  const applySoundState = () => {
    const enabled = runtime.isSoundEnabled();
    const isEn = runtime.getCurrentLang() === "en";
    document.body.classList.toggle("sound-muted", !enabled);
    soundToggle?.setAttribute("aria-pressed", String(enabled));
    soundToggle?.setAttribute(
      "aria-label",
      enabled
        ? (isEn ? "Mute site sound" : "关闭网站声音")
        : (isEn ? "Enable site sound" : "开启网站声音")
    );
    if (soundStateNode) {
      soundStateNode.textContent = enabled ? "ON" : "OFF";
    }
  };

  soundToggle?.addEventListener("click", async () => {
    const enabled = !runtime.isSoundEnabled();
    runtime.setSoundEnabled(enabled);
    applySoundState();
    writeStoredBoolean(SOUND_STORAGE_KEY, enabled);

    if (enabled) {
      // Start both gesture-gated APIs before awaiting either (notably on Safari).
      const audioReady = runtime.getAudioContext().catch(() => null);
      const musicReady = document.body.classList.contains("has-entered")
        ? runtime.startBackgroundMusic?.({ fade: true })?.catch(() => null)
        : null;
      await Promise.all([audioReady, musicReady]);
      runtime.playUiTone("click");
      return;
    }

    await runtime.pauseBackgroundMusic?.({ remember: true });
    await runtime.suspendAudioContext();
  });

  const isFullscreenActive = () => Boolean(document.fullscreenElement);
  const fullscreenAvailable = typeof document.documentElement.requestFullscreen === "function"
    && document.fullscreenEnabled !== false;
  let fullscreenStatusTimer = 0;
  let fullscreenStatus;
  const announceFullscreenError = () => {
    if (!fullscreenStatus) {
      fullscreenStatus = document.createElement("div");
      fullscreenStatus.className = "site-control-status";
      fullscreenStatus.setAttribute("role", "status");
      document.body.appendChild(fullscreenStatus);
    }
    fullscreenStatus.textContent = runtime.getCurrentLang() === "en"
      ? "Fullscreen is unavailable in this browser. You can keep browsing normally."
      : "当前浏览器无法开启全屏，可继续正常浏览。";
    fullscreenStatus.hidden = false;
    window.clearTimeout(fullscreenStatusTimer);
    fullscreenStatusTimer = window.setTimeout(() => { fullscreenStatus.hidden = true; }, 4500);
  };

  const updateFullscreenState = () => {
    const active = isFullscreenActive();
    const isEn = runtime.getCurrentLang() === "en";
    document.body.classList.toggle("is-fullscreen", active);
    fullscreenToggle?.setAttribute("aria-pressed", String(active));
    fullscreenToggle?.setAttribute(
      "aria-label",
      active
        ? (isEn ? "Exit fullscreen" : "退出全屏")
        : (isEn ? "Enter fullscreen" : "进入全屏")
    );
    if (fullscreenToggle && !fullscreenAvailable) {
      fullscreenToggle.disabled = true;
      fullscreenToggle.title = isEn
        ? "Fullscreen is not supported in this browser"
        : "当前浏览器不支持全屏";
      fullscreenToggle.setAttribute("aria-label", fullscreenToggle.title);
    }
  };

  fullscreenToggle?.addEventListener("click", async () => {
    try {
      if (isFullscreenActive()) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen({ navigationUI: "hide" });
      }
    } catch {
      announceFullscreenError();
    } finally {
      updateFullscreenState();
    }
  });

  document.addEventListener("fullscreenchange", updateFullscreenState);

  runtime.setSoundEnabled(readStoredBoolean(SOUND_STORAGE_KEY, false));
  applySoundState();
  updateFullscreenState();

  window.LucianHeaderControls = {
    refreshLanguage() {
      applySoundState();
      updateFullscreenState();
    },
  };
})();
