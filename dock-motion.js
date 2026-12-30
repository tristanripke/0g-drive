(function () {
  const W = window.Web;
  const MOVING = [".dock-parts > .selection-bar", ".dock-parts > .toast-stack"];
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  const placeOf = (part) => {
    const dock = part?.offsetParent?.getBoundingClientRect();
    return dock ? { x: dock.left + part.offsetLeft + part.offsetWidth / 2, y: dock.top + part.offsetTop + part.offsetHeight } : null;
  };

  const trayStateOf = (root) => {
    const tray = root.querySelector(".bottom-dock .upload-drawer");
    return tray ? (tray.classList.contains("open") ? "open" : "collapsed") : "none";
  };

  W.motion = {
    reduced: () => Boolean(reduced?.matches),
    timing(element) {
      const style = getComputedStyle(element);
      return { duration: Number.parseFloat(style.getPropertyValue("--drawer-motion")) * 1000, easing: style.getPropertyValue("--drawer-ease").trim() };
    },
  };

  W.dockMotion = {
    keep(root) {
      const trayWas = trayStateOf(root);
      const before = MOVING.map((selector) => placeOf(root.querySelector(selector)));
      return () => {
        if (W.motion.reduced() || trayWas === trayStateOf(root)) return;
        MOVING.forEach((selector, index) => {
          const part = root.querySelector(selector);
          const [from, to] = [before[index], placeOf(part)];
          if (!from || !to || (from.x === to.x && from.y === to.y)) return;
          part.animate({ translate: [`${from.x - to.x}px ${from.y - to.y}px`, "0 0"] }, W.motion.timing(part));
        });
      };
    },
  };
})();
