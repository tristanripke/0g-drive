(function () {
  const W = window.Web;
  const GRAB = ":scope > .sheet-grab";
  const FIELDS = 'input:not([type="checkbox"], [type="radio"]), textarea, select, [contenteditable="true"]';
  const SLOP = 4;
  const CLOSE_DISTANCE = 100;
  const CLOSE_SHARE = 1 / 3;
  const FLICK_SPEED = 0.5;
  const FLICK_DISTANCE = 24;
  const SPEED_WINDOW_MS = 100;

  const shown = (element) => Boolean(element) && element.getClientRects().length > 0;
  const scrolls = (box, style) => /auto|scroll/.test(style.overflowY) && box.scrollHeight > box.clientHeight;
  const roomAbove = (box, style) => (style.flexDirection === "column-reverse" ? box.scrollHeight - box.clientHeight + box.scrollTop : box.scrollTop);

  function isScrolledDown(target, sheet) {
    for (let box = target; box && sheet.contains(box); box = box.parentElement) {
      const style = getComputedStyle(box);
      if (scrolls(box, style) && roomAbove(box, style) >= 1) return true;
    }
    return false;
  }

  function swallowNextClick() {
    const swallow = (event) => {
      if (!event.isTrusted) return;
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener("click", swallow, true);
    requestAnimationFrame(() => window.removeEventListener("click", swallow, true));
  }

  const speedOf = (marks, time) => {
    const recent = marks.filter((mark) => time - mark.time <= SPEED_WINDOW_MS);
    if (recent.length < 2) return 0;
    const [first, last] = [recent[0], recent.at(-1)];
    return (last.y - first.y) / Math.max(1, time - first.time);
  };

  const closesAt = ({ distance, height, speed }) =>
    distance >= Math.min(CLOSE_DISTANCE, height * CLOSE_SHARE) || (distance >= FLICK_DISTANCE && speed >= FLICK_SPEED);

  function place({ sheet, scrim, height }, offset) {
    sheet.style.setProperty("--sheet-y", `${offset}px`);
    scrim.style.setProperty("--sheet-shown", String(1 - offset / height));
  }

  function clear({ sheet, scrim }) {
    sheet.classList.remove("sheet-moving", "is-released");
    scrim.classList.remove("scrim-moving", "is-released");
    sheet.style.removeProperty("--sheet-y");
    scrim.style.removeProperty("--sheet-shown");
    if (!shown(sheet)) for (const part of [sheet, scrim]) part.classList.remove("is-settled");
  }

  W.sheetDrag = {
    attach(root) {
      let drag = null;
      let closing = false;

      function begin(target, x, y, time) {
        drag = null;
        const layer = closing ? null : W.focus.layerOf(root);
        if (!layer?.surface.contains(target) || !shown(layer.surface.querySelector(GRAB))) return;
        if (target.closest(FIELDS) || isScrolledDown(target, layer.surface)) return;
        drag = { sheet: layer.surface, scrim: layer.scrim, x, y, origin: null, height: layer.surface.offsetHeight, marks: [{ y, time }] };
      }

      function claim(x, y) {
        const across = Math.abs(x - drag.x);
        const down = y - drag.y;
        if (Math.hypot(across, down) < SLOP) return false;
        if (down <= across) {
          drag = null;
          return false;
        }
        const { sheet, scrim } = drag;
        drag.origin = y - new DOMMatrix(getComputedStyle(sheet).transform).m42;
        for (const part of [sheet, scrim]) {
          part.classList.remove("is-released");
          part.classList.add("is-settled");
        }
        sheet.classList.add("sheet-moving");
        scrim.classList.add("scrim-moving");
        if (getSelection()?.type === "Range") getSelection().empty();
        return true;
      }

      function move(x, y, time) {
        if (drag && !drag.sheet.isConnected) drag = null;
        if (!drag || (drag.origin === null && !claim(x, y))) return false;
        drag.marks.push({ y, time });
        place(drag, Math.max(0, y - drag.origin));
        return true;
      }

      async function release(moved, closes) {
        closing = closes;
        for (const part of [moved.sheet, moved.scrim]) part.classList.add("is-released");
        place(moved, closes ? moved.height : 0);
        await Promise.allSettled([moved.sheet, moved.scrim].flatMap((part) => part.getAnimations()).map((animation) => animation.finished));
        if (!moved.sheet.classList.contains("is-released")) return;
        closing = false;
        if (closes) {
          const layer = W.focus.layerOf(root);
          if (layer?.surface.classList[0] === moved.sheet.classList[0]) layer.scrim.click();
        }
        clear(moved);
      }

      function end(time) {
        const moved = drag;
        drag = null;
        if (!moved || moved.origin === null) return;
        swallowNextClick();
        const distance = moved.marks.at(-1).y - moved.y;
        release(moved, closesAt({ distance, height: moved.height, speed: speedOf(moved.marks, time) }));
      }

      function cancel() {
        const moved = drag;
        drag = null;
        if (moved && moved.origin !== null) release(moved, false);
      }

      root.addEventListener("touchstart", (event) => {
        if (event.touches.length > 1) return cancel();
        const [touch] = event.touches;
        begin(event.target, touch.clientX, touch.clientY, event.timeStamp);
      }, { passive: true });
      root.addEventListener("touchmove", (event) => {
        if (!drag) return;
        if (!event.cancelable) return cancel();
        const [touch] = event.touches;
        if (move(touch.clientX, touch.clientY, event.timeStamp)) event.preventDefault();
      }, { passive: false });
      root.addEventListener("touchend", (event) => end(event.timeStamp));
      root.addEventListener("touchcancel", cancel);

      const byTouch = (event) => event.pointerType === "touch";
      root.addEventListener("pointerdown", (event) => {
        if (byTouch(event) || event.button !== 0) return;
        begin(event.target, event.clientX, event.clientY, event.timeStamp);
      });
      root.addEventListener("pointermove", (event) => {
        if (byTouch(event) || !move(event.clientX, event.clientY, event.timeStamp)) return;
        event.preventDefault();
        drag.sheet.setPointerCapture(event.pointerId);
      });
      root.addEventListener("pointerup", (event) => {
        if (!byTouch(event)) end(event.timeStamp);
      });
      root.addEventListener("pointercancel", (event) => {
        if (!byTouch(event)) cancel();
      });
      root.addEventListener("dragstart", (event) => {
        if (!drag) return;
        event.preventDefault();
        event.stopPropagation();
      }, true);
    },
  };
})();
