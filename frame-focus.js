(function () {
  const W = window.Web;
  const ROWS = "tr, .tile, .folder-tile";
  const NAMES = ".fname-btn, .folder-open, .tile-media";
  const PREFERRED = '[role="option"][aria-selected="true"], input:not([type="hidden"], [type="checkbox"], [type="radio"], [readonly], :disabled), textarea:not([readonly], :disabled)';

  const signature = (element) => `${element.cloneNode(false).outerHTML}${element.textContent.trim()}`;
  const rowKey = (element) => element.closest(ROWS)?.querySelector(NAMES)?.getAttribute("title") ?? null;
  const namedRows = (root) => [...root.querySelectorAll(ROWS)].filter((row) => row.querySelector(NAMES));
  const peers = (root, sig, key) => [...root.querySelectorAll("*")].filter((element) => rowKey(element) === key && signature(element) === sig);
  const shown = (element) => element.getClientRects().length > 0 && getComputedStyle(element).visibility !== "hidden" && !element.closest("[inert]");
  const tabbables = (box) => [...box.querySelectorAll("a[href], button, input, select, textarea, [tabindex]")].filter((element) => !element.disabled && element.tabIndex >= 0 && shown(element));
  const dialogOf = (root) => (root.querySelector(".spec-page") ? null : root.querySelector('.modal-backdrop [aria-modal="true"]'));

  W.focus = {
    dialogOf,
    place(root, element) {
      if (!element || element === root || !root.contains(element)) return null;
      const sig = signature(element);
      const key = rowKey(element);
      const row = element.closest(ROWS);
      return { sig, key, ordinal: peers(root, sig, key).indexOf(element), row: row ? namedRows(root).indexOf(row) : -1 };
    },
    back(root, place) {
      const found = place ? peers(root, place.sig, place.key) : [];
      const rows = namedRows(root);
      const sameRow = place && place.row >= 0 ? rows[Math.min(place.row, rows.length - 1)]?.querySelector(NAMES) : null;
      const target = found[Math.min(place?.ordinal ?? 0, found.length - 1)] ?? sameRow ?? root.querySelector(`.rx-files :is(${NAMES})`);
      target?.focus();
    },
    intoDialog(root) {
      const dialog = dialogOf(root);
      if (!dialog || dialog.contains(document.activeElement)) return;
      const preferred = [...dialog.querySelectorAll(PREFERRED)].find(shown);
      (preferred ?? tabbables(dialog)[0])?.focus();
    },
    trap(root, event) {
      const dialog = dialogOf(root);
      if (event.key !== "Tab" || !dialog) return false;
      const items = tabbables(dialog);
      const index = items.indexOf(document.activeElement);
      const wraps = index === -1 || (event.shiftKey ? index === 0 : index === items.length - 1);
      if (!items.length || !wraps) return false;
      event.preventDefault();
      items[event.shiftKey ? items.length - 1 : 0].focus();
      return true;
    },
  };
})();
