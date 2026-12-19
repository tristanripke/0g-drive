(function () {
  const W = window.Web;
  const BUTTON = ".rx-new, .crumb-more-btn";
  const root = () => document.getElementById("root");
  const menuOf = (button) => document.getElementById(button.getAttribute("aria-controls"));
  const buttonOf = (menu) => root()?.querySelector(`[aria-controls="${menu.id}"]`);
  const itemsOf = (menu) => [...menu.querySelectorAll('[role="menuitem"]')].filter((item) => item.getClientRects().length);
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

  const MOVES = { ArrowDown: (index, count) => (index + 1) % count, ArrowUp: (index, count) => (index - 1 + count) % count, Home: () => 0, End: (index, count) => count - 1 };
  const OPENERS = { Enter: "first", " ": "first", ArrowDown: "first", ArrowUp: "last" };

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
      const item = event.target.closest?.('[role="menuitem"]');
      const menu = item?.closest('[role="menu"]');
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
      const menu = active?.closest?.('[role="menu"]');
      const owner = menu && buttonOf(menu);
      if (!owner?.matches(BUTTON)) {
        const open = openButtons();
        if (event.key !== "Escape" || !open.length) return false;
        event.preventDefault();
        setOpen(open[0], false, "button");
        return true;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(owner, false, "button");
        return true;
      }
      if (event.key === "Tab") {
        setOpen(owner, false);
        return false;
      }
      if (!MOVES[event.key]) return false;
      event.preventDefault();
      const items = itemsOf(menu);
      items[MOVES[event.key](items.indexOf(active), items.length)]?.focus();
      return true;
    },
  };
  W.behaviours = [...(W.behaviours || []), behaviour];
})();