(function () {
  const W = window.Web;
  const BUTTON = ".rx-new, .crumb-more-btn, .rx-ask-more";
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
    if (open && focus === "first") itemsOf(menu)[0]?.focus();
    if (open && focus === "last") itemsOf(menu).at(-1)?.focus();
    if (!open && focus === "button") button.focus();
  }

  const closeAll = (except = null) => {
    for (const button of openButtons()) if (button !== except) setOpen(button, false);
  };
  W.closeMenuButtons = () => closeAll();

  function close(menu) {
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
  const typedKey = (event) => (event.key.length === 1 && event.key !== " " && !event.ctrlKey && !event.metaKey && !event.altKey ? event.key.toLowerCase() : "");

  function typeAhead(items, active, key) {
    const start = items.indexOf(active) + 1;
    return [...items.slice(start), ...items.slice(0, start)].find((item) => item.textContent.trim().toLowerCase().startsWith(key));
  }

  const behaviour = {
    click(event) {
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
      event.preventDefault();
      typeAhead(items, active, key)?.focus();
      return true;
    },
  };
  W.behaviours = [...(W.behaviours || []), behaviour];
})();
