window.initLanguageRuntime = ({
  initialLang = "zh",
  langButtons = [],
  onChange,
} = {}) => {
  let currentLang = initialLang;

  const switchLanguage = (lang) => {
    currentLang = lang;
    window.LucianScrambledText?.restore?.();
    window.LucianStaticText?.update?.(currentLang, { langButtons });
    window.LucianFlipText?.refresh?.();
    window.LucianScrambledText?.init?.();
    window.LucianAboutScrollReveal?.refresh?.();
    window.LucianWorksFlowingMenu?.refresh?.();
    window.rebuildServicesStoryText?.();
    onChange?.(currentLang);
    window.LucianWorkGallery?.refreshLanguage?.();
    window.LucianWorkCarousel?.refreshLanguage?.();
    window.LucianWorkCase?.refreshLanguage?.();
    window.LucianWorkInfiniteGallery?.refreshLanguage?.();
    window.LucianWorkCategoryShowcase?.refreshLanguage?.();
    window.LucianHeaderControls?.refreshLanguage?.();
  };

  return {
    switchLanguage,
    getCurrentLang() {
      return currentLang;
    },
  };
};
