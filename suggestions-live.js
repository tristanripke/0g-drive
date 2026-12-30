(function () {
  const W = window.Web;
  const UI = W.ui;
  const PANEL = ".suggest-panel:not(.spec-static)";
  const LOOKING_MS = 500;
  const staticStates = new WeakMap();
  let host = null;
  let looking = null;

  const rootOf = () => document.getElementById("root");
  const panelOf = () => rootOf().querySelector(PANEL);
  const isLive = () => Boolean(host?.active());

  function stateOf(panel) {
    if (isLive()) return host.current();
    if (!staticStates.has(panel)) staticStates.set(panel, UI.suggestSample(panel.dataset.sample));
    return staticStates.get(panel);
  }

  function paint(focus) {
    if (isLive()) return host.render(focus);
    const panel = panelOf();
    const state = stateOf(panel);
    const restore = W.view.keep(rootOf());
    panel.previousElementSibling.remove();
    panel.insertAdjacentHTML("beforebegin", UI.suggestPanel(state, { modal: panel.getAttribute("aria-modal") === "true" }));
    panel.remove();
    staticStates.set(panelOf(), state);
    restore();
    W.focus.hold(rootOf());
    if (focus) W.focus.first(rootOf(), [focus].flat());
  }

  function close(view) {
    if (isLive()) host.close();
    else W.navigate(view === "files" ? "list" : "tags");
    W.focus.first(rootOf(), [".suggest-btn"]);
  }

  function open(view) {
    if (!isLive()) return W.navigate(view === "files" ? "organize-suggestions" : "tag-suggestions");
    if (looking) return;
    host.look(true);
    looking = setTimeout(() => {
      looking = null;
      if (isLive()) host.look(false);
    }, LOOKING_MS);
  }

  function leaveTag(state, action) {
    const index = state.groups.findIndex((group) => group.key === state.active);
    state.groups = state.groups.filter((_, at) => at !== index);
    const next = state.groups[index] ?? state.groups[index - 1];
    if (!next) return close("tags");
    state.active = next.key;
    paint([`${PANEL} [data-suggest-act="${action}"]:not(:disabled)`, "#suggest-tag-name"]);
  }

  const ACTS = {
    close: (state) => close(state.view),
    toggle(state, { dataset: { id } }) {
      if (!state.chosen.delete(id)) state.chosen.add(id);
      paint(`${PANEL} [data-suggest-act="toggle"][data-id="${CSS.escape(id)}"]`);
    },
    move(state) {
      const moves = state.moves.filter((move) => state.chosen.has(move.file.id));
      if (isLive()) host.applyMoves(moves);
      close("files");
    },
    open(state, { dataset: { key } }) {
      state.active = state.active === key ? null : key;
      paint(`#suggest-tag-${CSS.escape(key)}`);
    },
    expand(state) {
      state.expanded.add(state.active);
      paint("#suggest-tag-name");
    },
    keep(state) {
      const group = state.groups.find(({ key }) => key === state.active);
      const name = state.names.get(group.key).trim();
      state.taken = [...state.taken, name];
      if (isLive()) host.keepTag(name, group.files);
      leaveTag(state, "keep");
    },
    dismiss(state) {
      if (isLive()) host.dismissTag(state.active);
      leaveTag(state, "dismiss");
    },
  };

  function rename(state, input) {
    const key = state.active;
    state.names.set(key, input.value);
    for (const [name, value] of Object.entries(UI.suggestNameAttrs(state, key))) {
      if (value) input.setAttribute(name, value);
      else input.removeAttribute(name);
    }
    const panel = input.closest(PANEL);
    const notes = panel.querySelector(".suggest-notes");
    const next = document.createElement("div");
    next.innerHTML = UI.suggestNameNotes(state, key);
    const [error, nextError] = [notes, next].map((box) => box.querySelector(".inline-error"));
    if (error.dataset.problem !== nextError.dataset.problem) error.replaceWith(nextError);
    notes.querySelector(".suggest-length")?.remove();
    notes.append(...next.querySelectorAll(".suggest-length"));
    panel.querySelector('[data-suggest-act="keep"]').disabled = Boolean(UI.suggestProblem(state, key));
  }

  function point(event) {
    const id = event.target.closest?.(`${PANEL} [data-points-to]`)?.dataset.pointsTo;
    for (const row of rootOf().querySelectorAll(".files-pane .is-pointed")) row.classList.remove("is-pointed");
    if (id && /over$|in$/.test(event.type)) rootOf().querySelector(`.files-pane [data-file-id="${CSS.escape(id)}"]`)?.classList.add("is-pointed");
  }

  const behaviour = {
    click(event) {
      const trigger = event.target.closest(".suggest-btn");
      if (trigger && !trigger.closest(".spec-page")) {
        event.preventDefault();
        if (panelOf()) close(trigger.dataset.suggest);
        else open(trigger.dataset.suggest);
        return true;
      }
      const panel = panelOf();
      if (!panel) return false;
      if (event.target.closest(".suggest-scrim")) {
        close(panel.dataset.view);
        return true;
      }
      if (!panel.contains(event.target)) return false;
      const control = event.target.closest("[data-suggest-act]");
      if (control && !control.disabled) ACTS[control.dataset.suggestAct](stateOf(panel), control);
      return true;
    },
    input(event) {
      if (event.target.id !== "suggest-tag-name" || !event.target.closest(PANEL)) return false;
      rename(stateOf(panelOf()), event.target);
      return true;
    },
    keydown(event) {
      const panel = event.target.closest?.(PANEL);
      if (!panel) return false;
      if (event.key === "Escape") close(panel.dataset.view);
      else if (event.key === "Enter" && !event.isComposing && event.target.id === "suggest-tag-name") panel.querySelector('[data-suggest-act="keep"]').click();
      else return false;
      event.preventDefault();
      return true;
    },
  };
  W.behaviours = [...(W.behaviours || []), behaviour];

  W.suggestions = {
    attach(root, hooks) {
      host = hooks;
      for (const type of ["mouseover", "mouseout", "focusin", "focusout"]) root.addEventListener(type, point);
    },
  };
})();
