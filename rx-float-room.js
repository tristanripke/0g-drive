(function () {
  if (typeof ResizeObserver === "undefined" || typeof MutationObserver === "undefined") return;

  const FLOATING = ".rx-selbar, .rx-drawer, .rx-fab, .rx-toasts";
  const floats = (element) => element.getClientRects().length > 0 && element.getBoundingClientRect().height > 0 && getComputedStyle(element).visibility !== "hidden" && getComputedStyle(element).position === "fixed";
  const inFlow = (element) => element.getClientRects().length > 0 && !/absolute|fixed/.test(getComputedStyle(element).position);
  const resizes = new ResizeObserver(() => schedule());
  let pending = false;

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
    if (!parts.length) return { end: kept, cover: 0 };
    const top = Math.min(...parts.map((part) => part.getBoundingClientRect().top));
    const clearance = Number.parseFloat(getComputedStyle(pane).getPropertyValue("--scroll-end-room")) || 0;
    const cover = Math.max(0, Math.ceil(visible - top + clearance));
    return { end: Math.max(kept, content <= top ? Math.min(cover, Math.floor(visible - content)) : cover), cover };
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
    for (const app of document.querySelectorAll(".rx")) {
      const pane = app.querySelector(".rx-pane");
      if (!pane) continue;
      resizes.observe(pane);
      const { end, cover } = roomFor(app, pane);
      hold(pane, "--float-room", "floatRoom", end);
      hold(pane, "--float-cover", "floatCover", cover);
      if (!scrollsInside(pane)) pageCover = Math.max(pageCover, cover);
    }
    hold(document.documentElement, "--float-cover", "floatCover", pageCover);
  }

  function reach(scroller, top) {
    const pagePane = [...document.querySelectorAll(".rx .rx-pane")].find((pane) => !scrollsInside(pane));
    const pane = scroller.matches(".rx-pane") ? scroller : scroller === document.scrollingElement ? pagePane : null;
    if (!pane) return;
    const missing = Math.ceil(top - (scroller.scrollHeight - scroller.clientHeight));
    if (missing <= 0) return;
    const padding = Number.parseFloat(getComputedStyle(pane).paddingBlockEnd) || 0;
    hold(pane, "--float-room", "floatRoom", padding + missing);
  }

  function schedule() {
    if (pending) return;
    pending = true;
    queueMicrotask(measure);
  }

  const changesLayout = (record) => record.type === "attributes" || [...record.addedNodes, ...record.removedNodes].some((node) => node.nodeType === Node.ELEMENT_NODE);
  new MutationObserver((records) => { if (records.some(changesLayout)) measure(); })
    .observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ["class", "hidden"] });
  resizes.observe(document.documentElement);
  window.Web.floatRoom = { measure, reach };
  for (const type of ["animationend", "transitionend", "resize", "scroll"]) window.addEventListener(type, schedule, true);
  schedule();
})();
