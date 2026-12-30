(function () {
  const W = window.Web;
  const TRAY = ".bottom-dock .upload-drawer";
  const HOLDING_PARTS = ".bottom-dock :is(.selection-bar, .upload-drawer)";
  const COVERING_SHEET = ':is(.assistant-panel, .suggest-panel)[aria-modal="true"]';

  W.uploadTray = {
    attach(root, { current, onClosed }) {
      let seen = null;
      let fade = null;
      let pointer = null;
      let keyboardLast = false;
      const trayElement = () => root.querySelector(TRAY);
      const timer = new W.TrayTimer(() => fadeOut());

      function stopFade() {
        fade?.cancel();
        fade = null;
      }

      function hold(reason, on) {
        if (on) stopFade();
        timer.hold(reason, on);
      }

      function refreshHolds() {
        const under = pointer && document.elementFromPoint(pointer.x, pointer.y);
        hold("pointer", Boolean(under?.closest(HOLDING_PARTS)));
        hold("keyboard focus", keyboardLast && Boolean(document.activeElement?.closest(HOLDING_PARTS)));
        hold("hidden tab", document.hidden);
        hold("covering sheet", Boolean(root.querySelector(COVERING_SHEET)));
      }

      function fadeOut() {
        const tray = trayElement();
        if (!tray) return;
        if (W.motion.reduced()) return close();
        fade = tray.animate({ opacity: [1, 0] }, { ...W.motion.timing(tray), fill: "forwards" });
        fade.onfinish = close;
      }

      function close() {
        const tray = trayElement();
        const hadFocus = Boolean(tray?.contains(document.activeElement));
        const slide = W.dockMotion.keep(root);
        fade = null;
        seen = null;
        timer.arm(false);
        tray?.remove();
        root.querySelector(".app")?.classList.remove("has-upload-drawer", "is-upload-drawer-open");
        onClosed({ hadFocus });
        slide();
        refreshHolds();
      }

      function sync() {
        const uploads = current();
        if (fade && fade.effect.target !== trayElement()) {
          stopFade();
          timer.restart();
        }
        if (uploads !== seen) {
          seen = uploads;
          stopFade();
          timer.arm(Boolean(uploads) && W.ui.uploadState(uploads.rows).succeeded);
        }
        refreshHolds();
      }

      const point = (event) => {
        pointer = { x: event.clientX, y: event.clientY };
        refreshHolds();
      };
      const unpoint = () => {
        pointer = null;
        refreshHolds();
      };
      document.addEventListener("pointermove", point);
      document.addEventListener("pointerdown", (event) => {
        keyboardLast = false;
        point(event);
      }, true);
      document.addEventListener("pointerup", (event) => { if (event.pointerType === "touch") unpoint(); });
      document.addEventListener("pointercancel", unpoint);
      document.documentElement.addEventListener("pointerleave", unpoint);
      document.addEventListener("keydown", () => {
        keyboardLast = true;
        refreshHolds();
      }, true);
      document.addEventListener("focusin", refreshHolds);
      document.addEventListener("focusout", () => queueMicrotask(refreshHolds));
      document.addEventListener("visibilitychange", refreshHolds);
      window.addEventListener("resize", refreshHolds);

      return {
        sync,
        close,
        keepOpen() {
          stopFade();
          timer.arm(false);
        },
      };
    },
  };

  const behaviour = {
    keydown(event) {
      if (event.key !== "Escape") return false;
      const tray = event.target.closest?.(TRAY);
      const control = tray?.querySelector(".upload-drawer-clear") ?? tray?.querySelector('.upload-drawer-toggle[aria-expanded="true"]');
      if (!control) return false;
      event.preventDefault();
      control.click();
      return true;
    },
  };
  W.behaviours = [...(W.behaviours || []), behaviour];
})();
