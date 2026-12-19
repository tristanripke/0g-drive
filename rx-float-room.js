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
      return { visible, content: Math.min(bottom + pane.scrollTop, visible) };
    }
    const scroller = document.scrollingElement;
    const after = scroller.scrollHeight - (box.bottom + scroller.scrollTop);
    const visible = window.innerHeight - after;
    return { visible, content: Math.min(bottom + scroller.scrollTop, visible) };
  }

  function roomFor(app, pane) {
    const parts = [...app.querySelectorAll(FLOATING)].filter(floats);
    for (const part of parts) resizes.observe(part);
    if (!parts.length) return 0;
    const top = Math.min(...parts.map((part) => part.getBoundingClientRect().top));
    const { visible, content } = naturalEnd(pane);
    const clearance = Number.parseFloat(getComputedStyle(pane).getPropertyValue("--scroll-end-room")) || 0;
    const room = Math.ceil(visible - top + clearance);
    return Math.max(0, content <= top ? Math.min(room, Math.floor(visible - content)) : room);
  }

  function measure() {
    pending = false;
    for (const app of document.querySelectorAll(".rx")) {
      const pane = app.querySelector(".rx-pane");
      if (!pane) continue;
      resizes.observe(pane);
      const room = roomFor(app, pane);
      const value = room ? `${room}px` : "";
      if (pane.style.getPropertyValue("--float-room") === value) continue;
      if (room) {
        pane.style.setProperty("--float-room", value);
        pane.dataset.floatRoom = "";
      } else {
        pane.style.removeProperty("--float-room");
        delete pane.dataset.floatRoom;
      }
    }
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
  for (const type of ["animationend", "transitionend", "resize"]) window.addEventListener(type, schedule, true);
  schedule();
})();
