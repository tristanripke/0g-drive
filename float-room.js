(function () {
  if (typeof ResizeObserver === "undefined" || typeof MutationObserver === "undefined") return;

  const FLOATING = ".dock-parts > *, .drive-fab";
  const floats = (element) => element.offsetHeight > 0 && getComputedStyle(element).visibility !== "hidden" && (element.offsetParent?.matches(".bottom-dock") || getComputedStyle(element).position === "fixed");
  const topOf = (element) => (element.offsetParent?.matches(".bottom-dock") ? element.offsetParent.getBoundingClientRect().top + element.offsetTop : element.getBoundingClientRect().top);
  const inFlow = (element) => element.getClientRects().length > 0 && !/absolute|fixed/.test(getComputedStyle(element).position);
  const resizes = new ResizeObserver(() => schedule());
  let pending = false;
  let watchingScroll = false;

  function setScrollWatch(on) {
    if (on === watchingScroll) return;
    watchingScroll = on;
    if (on) window.addEventListener("scroll", schedule, { capture: true, passive: true });
    else window.removeEventListener("scroll", schedule, true);
  }

  function naturalEnd(pane) {
    const flow = [...pane.children].filter(inFlow);
    for (const child of flow) resizes.observe(child);
    const box = pane.getBoundingClientRect();
    const bottom = flow.length ? Math.max(...flow.map((child) => child.getBoundingClientRect().bottom)) : box.top;
    if (/auto|scroll/.test(getComputedStyle(pane).overflowY)) {
      const visible = box.top + pane.clientTop + pane.clientHeight;
      return { visible, bottom, content: Math.min(bottom + pane.scrollTop, visible) };
    }
    const scroller = document.scrollingElement;
    const after = scroller.scrollHeight - (box.bottom + scroller.scrollTop);
    const visible = window.innerHeight - after;
    return { visible, bottom, content: Math.min(bottom + scroller.scrollTop, visible) };
  }

  const scrollsInside = (pane) => /auto|scroll/.test(getComputedStyle(pane).overflowY);

  function roomFor(app, pane) {
    const parts = [...app.querySelectorAll(FLOATING)].filter(floats);
    for (const part of parts) resizes.observe(part);
    const { visible, bottom, content } = naturalEnd(pane);
    const kept = "floatRoom" in pane.dataset ? Math.max(0, Math.floor(visible - bottom)) : 0;
    if (!parts.length) return { end: kept, base: 0, cover: 0 };
    const top = Math.min(...parts.map(topOf));
    const clearance = Number.parseFloat(getComputedStyle(pane).getPropertyValue("--scroll-end-room")) || 0;
    const cover = Math.max(0, Math.ceil(visible - top + clearance));
    const base = content <= top ? Math.min(cover, Math.floor(visible - content)) : cover;
    return { end: Math.max(kept, base), base, cover };
  }

  function hold(element, name, flag, room) {
    const value = room > 0 ? `${room}px` : "";
    if (element.style.getPropertyValue(name) === value) return;
    if (value) {
      element.style.setProperty(name, value);
      element.dataset[flag] = "";
    } else {
      element.style.removeProperty(name);
      delete element.dataset[flag];
    }
  }

  function measure() {
    pending = false;
    let pageCover = 0;
    let needsScroll = false;
    for (const app of document.querySelectorAll(".app")) {
      const pane = app.querySelector(".workspace-pane");
      if (!pane) continue;
      resizes.observe(pane);
      const { end, base, cover } = roomFor(app, pane);
      hold(pane, "--float-room", "floatRoom", end);
      hold(pane, "--float-cover", "floatCover", cover);
      if (end > base) needsScroll = true;
      if (!scrollsInside(pane)) pageCover = Math.max(pageCover, cover);
    }
    hold(document.documentElement, "--float-cover", "floatCover", pageCover);
    setScrollWatch(needsScroll);
  }

  function reach(scroller, top) {
    const pagePane = [...document.querySelectorAll(".app .workspace-pane")].find((pane) => !scrollsInside(pane));
    const pane = scroller.matches(".workspace-pane") ? scroller : scroller === document.scrollingElement ? pagePane : null;
    if (!pane) return;
    const missing = Math.ceil(top - (scroller.scrollHeight - scroller.clientHeight));
    if (missing <= 0) return;
    const padding = Number.parseFloat(getComputedStyle(pane).paddingBlockEnd) || 0;
    hold(pane, "--float-room", "floatRoom", padding + missing);
    setScrollWatch(true);
  }

  function schedule() {
    if (pending) return;
    pending = true;
    queueMicrotask(measure);
  }

  const onMotionEnd = (event) => {
    if (event.target instanceof Element && event.target.closest(FLOATING)) schedule();
  };

  const changesLayout = (record) => record.type === "attributes" || [...record.addedNodes, ...record.removedNodes].some((node) => node.nodeType === Node.ELEMENT_NODE);
  new MutationObserver((records) => { if (records.some(changesLayout)) measure(); })
    .observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ["class", "hidden"] });
  resizes.observe(document.documentElement);
  window.Web.floatRoom = { measure, reach };
  window.addEventListener("resize", schedule, true);
  window.addEventListener("animationend", onMotionEnd, true);
  window.addEventListener("transitionend", onMotionEnd, true);
  schedule();
})();
