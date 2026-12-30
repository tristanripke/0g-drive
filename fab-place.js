(function () {
  if (typeof window.matchMedia !== "function") return;

  const W = window.Web;
  const floating = window.matchMedia("(max-width: 760px)");
  const STAND_INS = [".sidebar .new-btn", ".nav-toggle"];
  let lastFocused = null;
  document.addEventListener("focusin", (event) => { lastFocused = event.target; });
  const shown = (element) => Boolean(element) && element.getClientRects().length > 0 && !element.closest("[inert]");

  function keep(focused, app) {
    if (shown(focused)) return focused.focus({ preventScroll: true });
    const standIn = STAND_INS.map((selector) => app.querySelector(selector)).find(shown);
    standIn?.focus({ preventScroll: true });
  }

  function place(root) {
    for (const cluster of root.querySelectorAll(".drive-fab")) {
      const content = cluster.closest(".content");
      const actions = content?.querySelector(".action-bar .view-actions");
      if (!actions) continue;
      const atHome = floating.matches ? content.lastElementChild === cluster : actions.firstElementChild === cluster;
      if (atHome) continue;
      const lost = document.activeElement === document.body && cluster.contains(lastFocused);
      const focused = cluster.contains(document.activeElement) ? document.activeElement : lost ? lastFocused : null;
      if (floating.matches) content.append(cluster);
      else actions.prepend(cluster);
      if (focused) keep(focused, cluster.closest(".app") || root);
    }
  }

  W.floatActions = { place };
  floating.addEventListener("change", () => place(document));
})();
