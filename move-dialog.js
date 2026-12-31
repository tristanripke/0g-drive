(function () {
  const W = window.Web;
  const UI = W.ui;
  const HERE = "";
  const DEEPEST = 4;

  const parentOf = (path) => (path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : HERE);
  const nameOf = (path) => (path === HERE ? "My drive" : path.slice(path.lastIndexOf("/") + 1));
  const depthOf = (path) => (path === HERE ? 0 : path.split("/").length);
  const where = (path) => (path === HERE ? "My drive" : `“${W.esc(nameOf(path))}”`);
  const ordered = (paths) => {
    const children = (parent) => paths.filter((path) => path !== HERE && parentOf(path) === parent).sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
    const walk = (path) => [path, ...children(path).flatMap(walk)];
    return walk(HERE);
  };

  const option = (path, { selected, isNew, isCurrent = path === HERE, isDisabled = isCurrent }) => {
    const note = isCurrent ? "Current folder" : isNew ? "New" : "";
    const place = path === HERE ? "" : `<span class="sr-only">, in ${W.esc(nameOf(parentOf(path)))}</span>`;
    return `<button type="button" role="option" aria-selected="${selected}" tabindex="${selected ? 0 : -1}" data-path="${W.esc(path)}" class="move-opt tree-depth-${Math.min(depthOf(path), DEEPEST)}${selected ? " selected" : ""}"${isDisabled ? ' aria-disabled="true"' : ""}${isNew ? " data-new" : ""}>${UI.folderGlyph(false)}<span class="move-name">${W.esc(nameOf(path))}</span>${place}${note ? `<span class="sr-only">, </span><span class="move-note">${note}</span>` : ""}</button>`;
  };
  const parentLabel = (path) => `New folder in “<span class="move-parent">${W.esc(nameOf(path))}</span>”`;
  const newButton = (parent) => `<button type="button" class="btn small move-new"${W.go("move-new")}>${UI.icon("folderPlus")}<span>${parentLabel(parent)}</span></button>`;
  const errorLine = (problem) => `<p class="error-text" id="move-new-error" role="alert">${W.icon("alert")}${problem}</p>`;
  const field = (parent, naming, problem) =>
    `<div class="form-field move-new-field"><label class="form-field-label" for="move-new-name">${parentLabel(parent)}</label><div class="move-new-row"><input class="key-input item-text" id="move-new-name" placeholder="Folder name" value="${W.esc(naming)}" maxlength="300" autocomplete="off" spellcheck="false"${problem ? ' aria-invalid="true" aria-describedby="move-new-error"' : ""}><button type="button" class="btn move-add"${naming.trim() && !problem ? "" : " disabled"}${W.go("move-added")}>Add</button><button type="button" class="btn ghost icon-only move-new-cancel" aria-label="Cancel new folder" title="Cancel new folder"${W.go("move")}>${W.icon("close")}</button></div><div class="inline-error" aria-live="polite">${problem ? errorLine(problem) : ""}</div></div>`;
  const problemOf = (paths, parent, naming) => {
    const name = naming.trim();
    if (!name) return "";
    if (name.includes("/")) return "The name cannot contain “/”.";
    const taken = paths.some((path) => path !== HERE && parentOf(path) === parent && nameOf(path).toLowerCase() === name.toLowerCase());
    return taken ? `A folder named “${W.esc(name)}” already exists in ${where(parent)}.` : "";
  };

  UI.moveDialog = ({ into, added = [], naming = null, title = "Move “lease-agreement.docx”", paths: basePaths = null, currentPath = HERE, disabledPaths = null } = {}) => {
    const paths = ordered([...new Set([...[HERE, ...(basePaths || UI.folderPaths())], ...added])]);
    const disabledSet = new Set(disabledPaths || [currentPath]);
    const defaultInto = into !== undefined && paths.includes(into) && !disabledSet.has(into)
      ? into
      : (paths.find((path) => !disabledSet.has(path)) ?? HERE);
    const list = paths.map((path) => option(path, { selected: path === defaultInto, isNew: added.includes(path), isCurrent: path === currentPath, isDisabled: disabledSet.has(path) })).join("");
    const create = naming === null ? newButton(defaultInto) : field(defaultInto, naming, problemOf(paths, defaultInto, naming));
    const canMove = !disabledSet.has(defaultInto);
    return `<div class="modal-backdrop"><form class="modal move-modal" role="dialog" aria-modal="true" aria-label="${W.esc(title)}">${UI.sheetGrab}<h2>${W.esc(title)}</h2><div class="move-list" role="listbox" aria-label="Destination folder">${list}</div>${create}<div class="modal-actions"><button class="btn" type="button" data-action="close-modal"${W.go("list")}>Cancel</button><button class="btn primary" type="submit"${canMove ? W.go(added.includes(defaultInto) ? "moved-new" : "moved") : " disabled"}>Move here</button></div></form></div>`;
  };

  const openDialog = () => document.getElementById("root")?.querySelector(".move-modal");
  const options = (modal) => [...modal.querySelectorAll(".move-opt")];
  const chosenOf = (modal) => modal.querySelector('.move-opt[aria-selected="true"]');
  const pathsOf = (modal) => options(modal).map((element) => element.dataset.path);

  function check(modal) {
    const input = modal.querySelector("#move-new-name");
    if (!input) return;
    const problem = problemOf(pathsOf(modal), chosenOf(modal).dataset.path, input.value);
    const box = modal.querySelector(".move-new-field .inline-error");
    if (problem) {
      input.setAttribute("aria-invalid", "true");
      input.setAttribute("aria-describedby", "move-new-error");
    } else {
      input.removeAttribute("aria-invalid");
      input.removeAttribute("aria-describedby");
    }
    if (box.dataset.problem !== problem) {
      box.dataset.problem = problem;
      box.innerHTML = problem ? errorLine(problem) : "";
    }
    modal.querySelector(".move-add").disabled = !input.value.trim() || Boolean(problem);
  }

  function choose(modal, chosen) {
    for (const element of options(modal)) {
      const selected = element === chosen;
      element.setAttribute("aria-selected", String(selected));
      element.classList.toggle("selected", selected);
      element.tabIndex = selected ? 0 : -1;
    }
    for (const label of modal.querySelectorAll(".move-parent")) label.textContent = nameOf(chosen.dataset.path);
    check(modal);
  }

  function startNaming(modal) {
    modal.querySelector(".move-new").outerHTML = field(chosenOf(modal).dataset.path, "", "");
    modal.querySelector("#move-new-name").focus();
  }

  function endNaming(modal) {
    modal.querySelector(".move-new-field").outerHTML = newButton(chosenOf(modal).dataset.path);
    modal.querySelector(".move-new").focus();
  }

  function add(modal) {
    check(modal);
    if (modal.querySelector(".move-add").disabled) return;
    const parent = chosenOf(modal).dataset.path;
    const name = modal.querySelector("#move-new-name").value.trim();
    const path = parent === HERE ? name : `${parent}/${name}`;
    const order = ordered([...pathsOf(modal), path]);
    const next = options(modal).find((element) => element.dataset.path === order[order.indexOf(path) + 1]);
    const html = option(path, { selected: false, isNew: true, isCurrent: false, isDisabled: false });
    if (next) next.insertAdjacentHTML("beforebegin", html);
    else modal.querySelector(".move-list").insertAdjacentHTML("beforeend", html);
    const added = options(modal).find((element) => element.dataset.path === path);
    choose(modal, added);
    const submitBtn = modal.querySelector('.modal-actions button[type="submit"]');
    if (submitBtn) submitBtn.disabled = false;
    endNaming(modal);
    added.focus();
    added.scrollIntoView({ block: "nearest" });
  }

  function moveHere(modal) {
    const chosen = chosenOf(modal);
    if (!chosen || chosen.getAttribute("aria-disabled") === "true") return;
    const addedPaths = options(modal).filter((element) => element.hasAttribute("data-new")).map((element) => element.dataset.path);
    if (W.onMoveCommit?.(chosen.dataset.path, addedPaths)) return;
    W.navigate(chosen.hasAttribute("data-new") ? "moved-new" : "moved", { folder: nameOf(chosen.dataset.path) });
  }

  const STEP = { ArrowDown: 1, ArrowUp: -1 };
  let moveTyped = "";
  let moveTypedAt = 0;
  let moveTypedModal = null;

  function arrow(modal, from, key) {
    const open = options(modal).filter((element) => element.getAttribute("aria-disabled") !== "true");
    const index = open.indexOf(from);
    const next = key === "Home" ? open[0] : key === "End" ? open[open.length - 1] : open[Math.min(open.length - 1, Math.max(0, index + STEP[key]))];
    choose(modal, next);
    next.focus();
    next.scrollIntoView({ block: "nearest" });
  }

  function typeAhead(modal, from, key) {
    const open = options(modal).filter((element) => element.getAttribute("aria-disabled") !== "true");
    if (!open.length) return false;
    const now = Date.now();
    if (moveTypedModal !== modal || now - moveTypedAt > 600) moveTyped = "";
    if (key === " " && !moveTyped) return false;
    moveTypedModal = modal;
    moveTypedAt = now;
    moveTyped += key;
    const textOf = (element) => (element.querySelector(".move-name")?.textContent || element.textContent).trim().toLowerCase();
    const start = open.indexOf(from) + (moveTyped.length === 1 ? 1 : 0);
    const ordered = [...open.slice(start), ...open.slice(0, start)];
    let hit = ordered.find((element) => textOf(element).startsWith(moveTyped));
    if (!hit && moveTyped.length > 1 && key !== " ") {
      moveTyped = key;
      const singleStart = open.indexOf(from) + 1;
      hit = [...open.slice(singleStart), ...open.slice(0, singleStart)].find((element) => textOf(element).startsWith(key));
    }
    if (hit) {
      choose(modal, hit);
      hit.focus();
      hit.scrollIntoView({ block: "nearest" });
    }
    return true;
  }

  const behaviour = {
    click(event) {
      const modal = event.target.closest?.(".move-modal");
      if (!modal) return false;
      const chosen = event.target.closest(".move-opt");
      if (chosen) {
        if (chosen.getAttribute("aria-disabled") !== "true") choose(modal, chosen);
      } else if (event.target.closest(".move-new")) startNaming(modal);
      else if (event.target.closest(".move-new-cancel")) endNaming(modal);
      else if (event.target.closest(".move-add")) add(modal);
      else if (event.target.closest('.modal-actions button[type="submit"]')) moveHere(modal);
      else return false;
      event.preventDefault();
      return true;
    },
    keydown(event) {
      const modal = openDialog();
      if (!modal) return false;
      if (event.key === "Escape" && modal.querySelector(".move-new-field")) endNaming(modal);
      else if (event.key === "Enter" && !event.isComposing && event.target.id === "move-new-name") add(modal);
      else if ((event.key in STEP || event.key === "Home" || event.key === "End") && event.target.matches?.(".move-opt")) arrow(modal, event.target, event.key);
      else if (event.target.matches?.(".move-opt") && event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
        if (!typeAhead(modal, event.target, event.key.toLowerCase())) return false;
      } else return false;
      event.preventDefault();
      return true;
    },
    input(event) {
      if (event.target.id !== "move-new-name") return false;
      check(event.target.closest(".move-modal"));
      return true;
    },
  };
  W.behaviours = [...(W.behaviours || []), behaviour];
})();
