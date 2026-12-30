(function () {
  const W = window.Web;
  const DRAG_MIME = "application/x-0gdrive-items";
  const EXCLUDE_DRAG_START = '.item-check, input[type="checkbox"], .row-actions, .row-act-icons, .row-more-btn, .app-overlay, .corner-slot, .menu-anchor, .more-btn, .action-menu, .acts, .tile-actions, .tile-acts, .kebab, .menu, .link.in-text';
  const noop = () => {};
  let resetCurrent = noop;
  let detachCurrent = noop;
  let emptyDragImage = null;

  function getEmptyDragImage() {
    if (!emptyDragImage) {
      emptyDragImage = document.createElement("canvas");
      emptyDragImage.width = 1;
      emptyDragImage.height = 1;
      emptyDragImage.className = "drag-empty";
      emptyDragImage.setAttribute("aria-hidden", "true");
      try { emptyDragImage.getContext("2d"); } catch {}
    }
    return emptyDragImage;
  }

  function attach(root, api) {
    if (typeof document.addEventListener !== "function") return;
    detachCurrent();
    let activeDrag = null;
    let currentDropTarget = null;
    let dragBadgeEl = null;
    let dragBadgeMetrics = null;
    let externalDropOverlay = null;
    let suppressClick = false;

    function readDragBadgeMetrics() {
      if (!dragBadgeEl) return null;
      const style = window.getComputedStyle(dragBadgeEl);
      const offset = parseFloat(style.getPropertyValue("--drag-badge-offset")) || 14;
      const pad = parseFloat(style.getPropertyValue("--gap")) || 0;
      const rect = dragBadgeEl.getBoundingClientRect();
      return { width: rect.width, height: rect.height, offset, pad };
    }

    function positionDragBadge(clientX, clientY) {
      if (!dragBadgeEl) return;
      if (!dragBadgeMetrics || !dragBadgeMetrics.width || !dragBadgeMetrics.height) {
        dragBadgeMetrics = readDragBadgeMetrics();
      }
      if (!dragBadgeMetrics) return;
      const { width, height, offset, pad } = dragBadgeMetrics;
      const maxX = Math.max(pad, window.innerWidth - width - pad);
      const maxY = Math.max(pad, window.innerHeight - height - pad);
      const x = Math.round(Math.min(Math.max(pad, clientX + offset), maxX));
      const y = Math.round(Math.min(Math.max(pad, clientY + offset), maxY));
      dragBadgeEl.style.setProperty("--drag-x", `${x}px`);
      dragBadgeEl.style.setProperty("--drag-y", `${y}px`);
    }

    function armSuppressClick() {
      suppressClick = true;
      requestAnimationFrame(() => {
        suppressClick = false;
      });
    }

    function setDropTarget(next) {
      if (currentDropTarget === next) return;
      if (currentDropTarget) currentDropTarget.classList.remove("is-drop-target");
      currentDropTarget = next || null;
      if (currentDropTarget) currentDropTarget.classList.add("is-drop-target");
    }

    function setExternalDropVisible(visible) {
      if (!visible) {
        if (externalDropOverlay) {
          externalDropOverlay.remove();
          externalDropOverlay = null;
        }
        return;
      }
      if (externalDropOverlay && root.contains(externalDropOverlay)) return;
      if (!api.isLive() || root.querySelector(".spec-page")) return;
      const session = api.getSession();
      if (!session || session.modal) return;
      const content = root.querySelector(".app .content");
      if (!content) return;
      const allowed = session.view === "drive";
      const overlay = document.createElement("div");
      overlay.className = allowed ? "drop-overlay" : "drop-overlay off";
      overlay.dataset.liveDropOverlay = "1";
      overlay.innerHTML = allowed
        ? W.ui.empty({ glyph: "upload", text: `Drop to upload to ${W.esc(api.nameOf(session.folder))}`, live: true })
        : W.ui.empty({ glyph: "blocked", text: "Open My drive or a folder to upload.", live: true });
      content.append(overlay);
      externalDropOverlay = overlay;
    }

    function reset() {
      activeDrag = null;
      setDropTarget(null);
      setExternalDropVisible(false);
      for (const el of root.querySelectorAll(".is-dragging")) el.classList.remove("is-dragging");
      if (dragBadgeEl) {
        dragBadgeEl.remove();
        dragBadgeEl = null;
      }
      dragBadgeMetrics = null;
      if (emptyDragImage?.isConnected) emptyDragImage.remove();
    }

    resetCurrent = reset;

    function isDragDisabled(pane) {
      if (root.querySelector(".spec-page")) return true;
      if (!pane) return true;
      if (pane.classList.contains("trash-view") || pane.classList.contains("is-read-only") || pane.classList.contains("is-touch")) return true;
      if (api.isTouch()) return true;
      const session = api.getSession();
      if (api.isLive() && (!session || session.view === "trash" || Boolean(session.modal))) return true;
      return false;
    }

    function hasInternalType(event) {
      if (activeDrag) return true;
      const types = event.dataTransfer?.types;
      return Boolean(types && [...types].includes(DRAG_MIME));
    }

    function hasExternalFiles(event) {
      if (hasInternalType(event)) return false;
      const types = event.dataTransfer?.types;
      return Boolean(types && [...types].includes("Files"));
    }

    function readDragPayload(event) {
      if (activeDrag) return activeDrag;
      try {
        const raw = event.dataTransfer?.getData?.(DRAG_MIME);
        return raw ? JSON.parse(raw) : null;
      } catch {
        return null;
      }
    }

    function canDropInto(drag, destPath) {
      if (!drag || destPath === undefined || destPath === null) return false;
      if (!api.isLive()) return false;
      const session = api.getSession();
      if (!session || session.view === "trash" || session.modal) return false;
      if (destPath !== "" && !session.folders.some((f) => f.path === destPath)) return false;
      if (drag.kind === "folder") {
        if (!drag.path) return false;
        if (destPath === api.parentOf(drag.path)) return false;
        if (destPath === drag.path || destPath.startsWith(`${drag.path}/`)) return false;
        const base = api.nameOf(drag.path).toLowerCase();
        if (session.folders.some((f) => api.parentOf(f.path) === destPath && f.path !== drag.path && api.nameOf(f.path).toLowerCase() === base)) return false;
        return true;
      }
      if (drag.kind === "files") {
        const files = session.files.filter((f) => drag.ids.includes(f.id));
        return files.length > 0 && files.some((f) => f.folder !== destPath);
      }
      return false;
    }

    root.addEventListener("dragstart", (event) => {
      const pane = event.target?.closest?.(".files-pane");
      if (isDragDisabled(pane)) {
        if (pane || event.target?.closest?.(".files-pane, .spec-page")) event.preventDefault();
        return;
      }
      if (event.target?.closest?.(EXCLUDE_DRAG_START)) {
        event.preventDefault();
        return;
      }
      const folderHolder = event.target?.closest?.(".files-pane tr.folder-row[data-folder-path], .files-pane .folder-tile[data-folder-path]");
      const fileHolder = !folderHolder && event.target?.closest?.(".files-pane tr[data-file-id], .files-pane .tile[data-file-id]");
      if (!folderHolder && !fileHolder) return;
      const session = api.getSession();
      let payload = null;
      let badgeLabel = "";
      let badgeKind = "file";
      const draggedEls = [];
      if (folderHolder) {
        const folderPath = folderHolder.dataset.folderPath;
        if (!folderPath) {
          event.preventDefault();
          return;
        }
        payload = { kind: "folder", path: folderPath };
        badgeLabel = api.nameOf(folderPath);
        badgeKind = "folder";
        draggedEls.push(folderHolder);
      } else if (fileHolder) {
        const fileId = fileHolder.dataset.fileId;
        if (!fileId) {
          event.preventDefault();
          return;
        }
        let ids = [fileId];
        if (api.isLive() && session?.selected.has(fileId)) {
          ids = [...session.selected].filter((id) => session.files.some((f) => f.id === id));
        } else if (!api.isLive() && fileHolder.matches(".row-selected, .tile-selected")) {
          ids = [...new Set([...root.querySelectorAll(".files-pane .row-selected[data-file-id], .files-pane .tile-selected[data-file-id]")].map((el) => el.dataset.fileId))];
        }
        if (!ids.length) ids = [fileId];
        payload = { kind: "files", ids };
        if (ids.length > 1) {
          badgeLabel = `${ids.length} items`;
        } else {
          const file = api.isLive() ? session?.files.find((f) => f.id === ids[0]) : W.files.find((f) => f.id === ids[0]);
          badgeLabel = file?.name || fileHolder.querySelector(".fname-btn, .tile-name")?.textContent?.trim() || "1 item";
        }
        badgeKind = "file";
        for (const id of ids) {
          for (const el of root.querySelectorAll(`.files-pane tr[data-file-id="${CSS.escape(id)}"], .files-pane .tile[data-file-id="${CSS.escape(id)}"]`)) {
            draggedEls.push(el);
          }
        }
      }
      reset();
      activeDrag = payload;
      for (const el of draggedEls) el.classList.add("is-dragging");
      if (event.dataTransfer) {
        event.dataTransfer.effectAllowed = "move";
        try { event.dataTransfer.setData(DRAG_MIME, JSON.stringify(payload)); } catch {}
        if (event.dataTransfer.setDragImage) {
          const emptyCanvas = getEmptyDragImage();
          if (!emptyCanvas.isConnected) document.body.append(emptyCanvas);
          try { event.dataTransfer.setDragImage(emptyCanvas, 0, 0); } catch {}
        }
      }
      const holder = document.createElement("div");
      holder.innerHTML = W.ui.dragBadge({ label: badgeLabel, kind: badgeKind });
      dragBadgeEl = holder.firstElementChild;
      if (dragBadgeEl) {
        dragBadgeEl.dataset.activeDragBadge = "1";
        document.body.append(dragBadgeEl);
        dragBadgeMetrics = readDragBadgeMetrics();
        positionDragBadge(event.clientX || 0, event.clientY || 0);
      }
    });

    function handleDragHover(event) {
      if (hasInternalType(event)) {
        setExternalDropVisible(false);
        const drag = readDragPayload(event);
        const target = event.target?.closest?.("[data-drop-folder]");
        if (target && root.contains(target) && canDropInto(drag, target.dataset.dropFolder)) {
          event.preventDefault();
          if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
          setDropTarget(target);
        } else {
          if (event.dataTransfer) event.dataTransfer.dropEffect = "none";
          setDropTarget(null);
        }
        return;
      }
      if (hasExternalFiles(event)) {
        if (!api.isLive() || root.querySelector(".spec-page") || api.getSession()?.modal) return;
        event.preventDefault();
        if (event.dataTransfer) event.dataTransfer.dropEffect = api.getSession()?.view === "drive" ? "copy" : "none";
        setExternalDropVisible(true);
      }
    }

    root.addEventListener("dragenter", handleDragHover);
    root.addEventListener("dragover", handleDragHover);

    root.addEventListener("dragleave", (event) => {
      if (hasInternalType(event)) {
        if (currentDropTarget && (!event.relatedTarget || !currentDropTarget.contains(event.relatedTarget))) {
          setDropTarget(null);
        }
        return;
      }
      if (externalDropOverlay && (!event.relatedTarget || !root.contains(event.relatedTarget))) {
        setExternalDropVisible(false);
      }
    });

    root.addEventListener("drop", (event) => {
      if (hasInternalType(event)) {
        event.preventDefault();
        const drag = readDragPayload(event);
        const target = event.target?.closest?.("[data-drop-folder]");
        const destPath = target && root.contains(target) ? target.dataset.dropFolder : null;
        reset();
        if (destPath !== null && canDropInto(drag, destPath)) {
          api.commitMove({ kind: drag.kind, ids: drag.ids || [], path: drag.path || "", destPath });
        }
        return;
      }
      if (hasExternalFiles(event) || externalDropOverlay) {
        event.preventDefault();
        setExternalDropVisible(false);
        if (api.isLive() && api.getSession()?.view === "drive" && !api.getSession()?.modal) api.uploadExternal();
      }
    });

    function onDocumentDragOverCapture(event) {
      if (!activeDrag || !dragBadgeEl) return;
      if (event.clientX || event.clientY) {
        dragBadgeEl.classList.remove("is-hidden");
        positionDragBadge(event.clientX, event.clientY);
      }
    }

    function onDocumentDragLeave(event) {
      if (!activeDrag || !dragBadgeEl) return;
      if (!event.relatedTarget) dragBadgeEl.classList.add("is-hidden");
    }

    function onKeydownCapture(event) {
      if (event.key !== "Escape" || (!activeDrag && !externalDropOverlay)) return;
      const hadInternal = Boolean(activeDrag);
      event.preventDefault();
      event.stopImmediatePropagation();
      reset();
      if (hadInternal) armSuppressClick();
    }

    function onClickCapture(event) {
      if (!suppressClick) return;
      suppressClick = false;
      event.preventDefault();
      event.stopImmediatePropagation();
    }

    document.addEventListener("dragover", onDocumentDragOverCapture, true);
    document.addEventListener("dragleave", onDocumentDragLeave);
    document.addEventListener("dragend", reset);
    window.addEventListener("blur", reset);
    document.addEventListener("keydown", onKeydownCapture, true);
    root.addEventListener("click", onClickCapture, true);

    detachCurrent = () => {
      reset();
      document.removeEventListener("dragover", onDocumentDragOverCapture, true);
      document.removeEventListener("dragleave", onDocumentDragLeave);
      document.removeEventListener("dragend", reset);
      window.removeEventListener("blur", reset);
      document.removeEventListener("keydown", onKeydownCapture, true);
      root.removeEventListener("click", onClickCapture, true);
      detachCurrent = noop;
    };
  }

  W.dragDrop = {
    MIME: DRAG_MIME,
    attach,
    reset: () => resetCurrent(),
  };
})();
