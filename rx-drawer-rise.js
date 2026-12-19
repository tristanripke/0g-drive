(function () {
  if (typeof ResizeObserver === "undefined" || typeof MutationObserver === "undefined") return;

  const rises = new ResizeObserver((entries) => { for (const entry of entries) place(entry.target); });

  function place(drawer) {
    const app = drawer.closest(".rx");
    if (!app || !drawer.isConnected) return;
    const rise = `${drawer.offsetHeight + (Number.parseFloat(getComputedStyle(drawer).bottom) || 0)}px`;
    if (app.style.getPropertyValue("--drawer-rise") !== rise) app.style.setProperty("--drawer-rise", rise);
  }

  function watch() {
    for (const drawer of document.querySelectorAll(".rx .rx-drawer")) {
      rises.observe(drawer);
      place(drawer);
    }
  }

  const addsElements = (record) => [...record.addedNodes].some((node) => node.nodeType === Node.ELEMENT_NODE);
  new MutationObserver((records) => { if (records.some(addsElements)) watch(); }).observe(document.documentElement, { subtree: true, childList: true });
  watch();
})();
