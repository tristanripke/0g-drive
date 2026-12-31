(function () {
  const W = window.Web;
  const BUTTON = ".new-btn, .crumb-more-btn, .ask-more-btn";
  const MENU = '[role="menu"]';
  const ITEM = '[role="menuitem"]';
  const root = () => document.getElementById("root");
  const menuOf = (button) => document.getElementById(button.getAttribute("aria-controls"));
  const buttonOf = (menu) => (menu.id ? root()?.querySelector(`[aria-controls="${CSS.escape(menu.id)}"]`) : null);
  const usable = (item) => item.getClientRects().length > 0 && !item.disabled && item.getAttribute("aria-disabled") !== "true";
  const itemsOf = (menu) => [...menu.querySelectorAll(ITEM)].filter(usable);
  const openButtons = () => [...(root()?.querySelectorAll(BUTTON) || [])].filter((button) => button.getAttribute("aria-expanded") === "true");

  function setOpen(button, open, focus = "") {
    const menu = menuOf(button);
    if (!menu) return;
    menu.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
    if (!open) resetTypeAhead();
    if (open && focus === "first") itemsOf(menu)[0]?.focus();
    if (open && focus === "last") itemsOf(menu).at(-1)?.focus();
    if (!open && focus === "button") button.focus();
  }

  const closeAll = (except = null) => {
    for (const button of openButtons()) if (button !== except) setOpen(button, false);
  };
  W.closeMenuButtons = () => closeAll();

  function close(menu) {
    resetTypeAhead();
    const button = buttonOf(menu);
    if (button?.matches(BUTTON)) setOpen(button, false, "button");
    else W.closeRowMenu?.();
  }

  const MOVES = {
    ArrowDown: (index, count) => (index + 1) % count,
    ArrowUp: (index, count) => (index <= 0 ? count - 1 : index - 1),
    Home: () => 0,
    End: (index, count) => count - 1,
  };
  const OPENERS = { Enter: "first", " ": "first", ArrowDown: "first", ArrowUp: "last" };
  const typedKey = (event) => (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey ? event.key.toLowerCase() : "");
  let menuTyped = "";
  let menuTypedAt = 0;
  let menuTypedEl = null;

  function resetTypeAhead() {
    menuTyped = "";
    menuTypedAt = 0;
    menuTypedEl = null;
  }

  function typeAhead(menu, items, active, key) {
    const now = Date.now();
    if (menuTypedEl !== menu || now - menuTypedAt > 600) menuTyped = "";
    if (key === " " && !menuTyped) return null;
    menuTypedEl = menu;
    menuTypedAt = now;
    menuTyped += key;
    const textOf = (item) => item.textContent.trim().toLowerCase();
    const start = items.indexOf(active) + (menuTyped.length === 1 ? 1 : 0);
    const ordered = [...items.slice(start), ...items.slice(0, start)];
    const hit = ordered.find((item) => textOf(item).startsWith(menuTyped));
    if (hit) return hit;
    if (menuTyped.length > 1 && key !== " ") {
      menuTyped = key;
      const singleStart = items.indexOf(active) + 1;
      return [...items.slice(singleStart), ...items.slice(0, singleStart)].find((item) => textOf(item).startsWith(key)) || null;
    }
    return null;
  }

  const behaviour = {
    click(event) {
      if (event.target.closest?.(".action-menu-backdrop")) {
        event.preventDefault();
        W.closeRowMenu?.();
        return true;
      }
      const button = event.target.closest?.(BUTTON);
      if (button) {
        event.preventDefault();
        const open = button.getAttribute("aria-expanded") !== "true";
        closeAll(button);
        setOpen(button, open, open ? "first" : "");
        return true;
      }
      const item = event.target.closest?.(ITEM);
      const menu = item?.closest(MENU);
      const owner = menu && buttonOf(menu);
      if (owner?.matches(BUTTON)) {
        if (item.getAttribute("aria-disabled") === "true") {
          event.preventDefault();
          return true;
        }
        setOpen(owner, false, "button");
        return false;
      }
      closeAll();
      return false;
    },
    keydown(event) {
      const active = document.activeElement;
      if (active?.matches?.(BUTTON) && OPENERS[event.key]) {
        event.preventDefault();
        closeAll(active);
        setOpen(active, true, OPENERS[event.key]);
        return true;
      }
      const menu = active?.matches?.(ITEM) ? active.closest(MENU) : null;
      if (!menu || !root()?.contains(menu)) {
        const open = openButtons();
        if (event.key !== "Escape" || !open.length) return false;
        event.preventDefault();
        setOpen(open[0], false, "button");
        return true;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        close(menu);
        return true;
      }
      if (event.key === "Tab") {
        close(menu);
        return true;
      }
      const items = itemsOf(menu);
      if (!items.length) return false;
      if (MOVES[event.key]) {
        event.preventDefault();
        items[MOVES[event.key](items.indexOf(active), items.length)].focus();
        return true;
      }
      const key = typedKey(event);
      if (!key) return false;
      const hit = typeAhead(menu, items, active, key);
      if (key === " " && !hit) return false;
      event.preventDefault();
      hit?.focus();
      return true;
    },
  };
  W.behaviours = [...(W.behaviours || []), behaviour];
})();
