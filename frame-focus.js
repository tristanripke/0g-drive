(function () {
  const W = window.Web;
  const ROWS = "tr, .tile, .folder-tile";
  const NAMES = ".fname-btn, .folder-open, .tile-media";
  const HOLDERS = "[data-file-id], [data-folder-path]";
  const REGIONS = ".modal-backdrop, .assistant-panel, .suggest-panel, .selection-bar, .upload-drawer, .toast-stack, .sidebar, .header, .action-bar, .workspace-pane, main";
  const FOCUSABLE = "a[href], button, input, select, textarea, summary, [tabindex]";
  const PREFERRED = '[data-initial-focus], [aria-current="page"], [role="option"][aria-selected="true"], input:not([type="hidden"], [type="checkbox"], [type="radio"], [readonly], :disabled), textarea:not([readonly], :disabled)';
  const LAYERS = [
    [".modal-backdrop", '.modal-backdrop [aria-modal="true"]'],
    [".nav-backdrop", ".sidebar.open"],
    [".ask-scrim", ".assistant-panel"],
    [".suggest-scrim", ".suggest-panel"],
    [".ui-select-backdrop:not([hidden])", ".ui-select-menu:not([hidden])"],
    [".type-filter-backdrop:not([hidden])", ".type-filter-menu:not([hidden])"],
    [".action-menu-backdrop", ".menu-anchor > .action-menu"],
  ];
  const BACKDROPS = LAYERS.map(([backdrop]) => backdrop).join(", ");

  const visible = (element) => Boolean(element) && element.getClientRects().length > 0 && getComputedStyle(element).visibility !== "hidden";
  const shown = (element) => visible(element) && !element.closest("[inert]");
  const tabbables = (box) => [...box.querySelectorAll(FOCUSABLE)].filter((element) => !element.disabled && element.tabIndex >= 0 && shown(element));
  const nameOf = (element) => (element.getAttribute("aria-label") || element.textContent || "").trim();
  const kindOf = (element) => [element.tagName, element.getAttribute("type") || "", element.getAttribute("role") || "", element.classList[0] || ""].join(" ");
  const regionOf = (element) => {
    const region = element.closest(REGIONS);
    return region ? `${region.tagName} ${region.classList[0] || ""}` : "";
  };
  const holderOf = (element) => {
    const holder = element.closest(HOLDERS);
    return holder ? `${holder.dataset.fileId ?? ""}|${holder.dataset.folderPath ?? ""}` : "";
  };
  const namedRows = (root) => [...root.querySelectorAll(ROWS)].filter((row) => row.querySelector(NAMES));
  const peers = (root, place) => [...root.querySelectorAll(FOCUSABLE)].filter((element) => kindOf(element) === place.kind && regionOf(element) === place.region && holderOf(element) === place.holder);
  const typed = (element) => element.matches?.('input:not([type="checkbox"], [type="radio"]), textarea');

  function take(element, place) {
    if (!element) return false;
    element.focus({ preventScroll: true });
    if (element.ownerDocument.activeElement !== element) return false;
    if (place?.caret && typed(element)) element.setSelectionRange(place.caret[0], place.caret[1]);
    return true;
  }

  function layerOf(root) {
    if (root.querySelector(".spec-page")) return null;
    for (const [backdrop, layer] of LAYERS) {
      const [scrim, surface] = [backdrop, layer].map((selector) => root.querySelector(selector));
      if (surface && visible(scrim)) return { scrim, surface };
    }
    return null;
  }
  const dialogOf = (root) => layerOf(root)?.surface ?? null;

  function intoDialog(root) {
    const dialog = dialogOf(root);
    if (!dialog || dialog.contains(document.activeElement)) return;
    const preferred = [...dialog.querySelectorAll(PREFERRED)].filter(shown);
    [...preferred, ...tabbables(dialog)].some((element) => take(element));
  }

  W.focus = {
    layerOf,
    dialogOf,
    intoDialog,
    keyOf: (element) => `${kindOf(element)}|${regionOf(element)}|${holderOf(element)}`,
    place(root, element) {
      if (!element || element === root || !root.contains(element)) return null;
      const place = { id: element.id, kind: kindOf(element), region: regionOf(element), holder: holderOf(element), name: nameOf(element) };
      const row = element.closest(ROWS);
      return {
        ...place,
        ordinal: peers(root, place).indexOf(element),
        row: row ? namedRows(root).indexOf(row) : -1,
        caret: typed(element) ? [element.selectionStart, element.selectionEnd] : null,
      };
    },
    restore(root, place) {
      if (!place) return false;
      const found = peers(root, place);
      const byId = place.id ? root.querySelector(`#${CSS.escape(place.id)}`) : null;
      const byName = [...root.querySelectorAll(FOCUSABLE)].find((element) => element.tagName === place.kind.split(" ")[0] && nameOf(element) === place.name && regionOf(element) === place.region && holderOf(element) === place.holder);
      const byOrder = found[Math.min(place.ordinal, found.length - 1)];
      const rows = namedRows(root);
      const sameRow = place.row >= 0 && rows.length ? rows[Math.min(place.row, rows.length - 1)].querySelector(NAMES) : null;
      return [byId, byName, byOrder, sameRow].some((element) => take(element, place));
    },
    back(root, place) {
      return W.focus.restore(root, place) || take(root.querySelector(`.files-pane :is(${NAMES})`));
    },
    first(root, selectors) {
      return selectors.some((selector) => [...root.querySelectorAll(selector)].some((element) => shown(element) && take(element)));
    },
    hold(root) {
      for (const element of root.querySelectorAll("[data-held]")) {
        element.inert = false;
        delete element.dataset.held;
      }
      const dialog = dialogOf(root);
      if (!dialog) return;
      for (let node = dialog; node.parentElement && node !== root; node = node.parentElement) {
        for (const sibling of node.parentElement.children) {
          if (sibling === node || sibling.matches(BACKDROPS) || sibling.inert) continue;
          sibling.inert = true;
          sibling.dataset.held = "";
        }
      }
      intoDialog(root);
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
