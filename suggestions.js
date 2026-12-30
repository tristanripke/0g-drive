(function () {
  const W = window.Web;
  const UI = W.ui;
  const PANEL_ID = "suggest-panel";
  const FILES_SHOWN = 3;
  const NAME_MAX = 40;
  const COUNT_FROM = 30;
  const VIEWS = {
    files: { trigger: "Suggest organization", busy: "Thinking…", title: "Organize suggestions", close: "Dismiss suggestions", empty: "All files here look organized." },
    tags: { trigger: "Suggest tags", busy: "Looking…", title: "Suggested tags", close: "Close suggestions", empty: "No new tag suggestions found. Suggestions require at least 3 indexed files with readable text." },
  };
  const plural = (count, one, other) => (count === 1 ? one : other).replace("{count}", String(count));
  const slug = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const spaced = (path) => W.esc(path.split("/").join(" / "));

  UI.suggestState = {
    files: (moves, extra = {}) => ({ view: "files", moves, chosen: new Set(moves.map((move) => move.file.id)), ...extra }),
    tags: (groups, taken = [], extra = {}) => ({ view: "tags", groups, taken, names: new Map(groups.map((group) => [group.key, group.name])), expanded: new Set(), active: groups[0]?.key ?? null, ...extra }),
  };
  UI.suggestProblem = (state, key) => {
    const name = state.names.get(key).trim().toLowerCase();
    if (!name) return "Enter a tag name.";
    return state.taken.some((taken) => taken.toLowerCase() === name) ? "A tag with that name already exists." : "";
  };

  UI.suggestButton = ({ view = "files", open = false, busy = false } = {}) => {
    const text = busy ? VIEWS[view].busy : VIEWS[view].trigger;
    const name = view === "files" ? ` aria-label="${text}" title="${text}"` : "";
    return `<button type="button" class="btn small suggest-btn" data-suggest="${view}"${name} aria-expanded="${open}"${open ? ` aria-controls="${PANEL_ID}"` : ""}${busy ? ' aria-disabled="true" aria-busy="true"' : ""}>${UI.icon("sparkles")}<span${view === "files" ? ' class="label"' : ""}>${text}</span></button>`;
  };
  UI.newTagButton = () => `<button type="button" class="btn small new-tag-btn">${UI.icon("plus")}<span>New tag</span></button>`;

  const moveLabel = (count) => (count ? plural(count, "Move {count} file", "Move {count} files") : "Move files");
  const moveRow = (state, { file }) =>
    `<li><label class="suggest-move" data-points-to="${file.id}"><span class="item-check"><input type="checkbox" data-suggest-act="toggle" data-id="${file.id}"${state.chosen.has(file.id) ? " checked" : ""}></span>${W.fileIcon(file)}<span class="suggest-name" title="${W.esc(file.name)}">${W.esc(file.name)}</span></label></li>`;
  const place = (state, path, moves) => {
    const id = `suggest-place-${slug(path)}`;
    return `<section class="suggest-place"><h3 id="${id}">${UI.folderGlyph(false)}<span class="suggest-name" title="${spaced(path)}">${spaced(path)}</span></h3><ul class="suggest-rows" aria-labelledby="${id}">${moves.map((move) => moveRow(state, move)).join("")}</ul></section>`;
  };
  const filesBody = (state) => {
    const places = new Map();
    for (const move of state.moves) places.set(move.to, [...(places.get(move.to) ?? []), move]);
    return [...places].map(([path, moves]) => place(state, path, moves)).join("");
  };
  const filesFoot = (state) => `<footer class="suggest-foot"><button type="button" class="btn primary" data-suggest-act="move"${state.chosen.size ? "" : " disabled"}>${moveLabel(state.chosen.size)}</button></footer>`;

  UI.suggestNameNotes = (state, key) => {
    const problem = UI.suggestProblem(state, key);
    const length = state.names.get(key).length;
    return `<div class="inline-error" data-problem="${problem}">${problem ? `<p class="error-text" id="suggest-problem" role="alert">${W.icon("alert")}${problem}</p>` : ""}</div>${length >= COUNT_FROM ? `<p class="suggest-length muted" id="suggest-length">${length} of ${NAME_MAX} characters</p>` : ""}`;
  };
  UI.suggestNameAttrs = (state, key) => {
    const described = [UI.suggestProblem(state, key) ? "suggest-problem" : "", state.names.get(key).length >= COUNT_FROM ? "suggest-length" : ""].filter(Boolean).join(" ");
    return { "aria-invalid": UI.suggestProblem(state, key) ? "true" : null, "aria-describedby": described || null };
  };
  const review = (state, group) => {
    const { key, files } = group;
    const shown = state.expanded.has(key) ? files : files.slice(0, FILES_SHOWN);
    const rest = files.length - shown.length;
    const attrs = Object.entries(UI.suggestNameAttrs(state, key)).filter(([, value]) => value).map(([name, value]) => ` ${name}="${value}"`).join("");
    const rows = shown.map((file) => `<li data-points-to="${file.id}">${W.fileIcon(file)}<span class="suggest-name" title="${W.esc(file.name)}">${W.esc(file.name)}</span></li>`).join("");
    const more = rest ? `<button type="button" class="link suggest-more" data-suggest-act="expand">+${rest} more</button>` : "";
    return `<div class="suggest-review" id="suggest-review" role="group" aria-labelledby="suggest-tag-${key}"><div class="suggest-field"><input class="key-input item-text" id="suggest-tag-name" aria-label="Tag name" value="${W.esc(state.names.get(key))}" placeholder="Tag name" maxlength="${NAME_MAX}" autocomplete="off" spellcheck="false"${attrs}><div class="suggest-notes">${UI.suggestNameNotes(state, key)}</div></div><ul class="suggest-rows suggest-files" aria-label="${plural(files.length, "{count} file", "{count} files")}">${rows}</ul>${more}<div class="suggest-acts"><button type="button" class="btn small ghost" data-suggest-act="dismiss">Dismiss</button><button type="button" class="btn small primary" data-suggest-act="keep"${UI.suggestProblem(state, key) ? " disabled" : ""}>Keep</button></div></div>`;
  };
  const tagRow = (state, group) => {
    const open = state.active === group.key;
    return `<li class="suggest-tag"><h3><button type="button" class="suggest-tag-btn" id="suggest-tag-${group.key}" data-suggest-act="open" data-key="${group.key}" aria-expanded="${open}"${open ? ' aria-controls="suggest-review"' : ""}>${W.icon("tag")}${open ? '<span class="suggest-label">Tag name</span>' : `<span class="suggest-name">${W.esc(state.names.get(group.key).trim() || group.name)}</span>`}<span class="suggest-count">${plural(group.files.length, "{count} file", "{count} files")}</span>${UI.icon("chevronDown", "ico suggest-chevron")}</button></h3>${open ? review(state, group) : ""}</li>`;
  };
  const tagsBody = (state) => `<ul class="suggest-tags">${state.groups.map((group) => tagRow(state, group)).join("")}</ul>`;

  UI.suggestPanel = (state, { modal = false } = {}) => {
    const { view } = state;
    const words = VIEWS[view];
    const filled = view === "files" ? state.moves.length > 0 : state.groups.length > 0;
    const body = !filled ? `<p class="suggest-empty">${words.empty}</p>` : view === "files" ? filesBody(state) : tagsBody(state);
    return `<div class="suggest-scrim" aria-hidden="true"></div><section class="suggest-panel" id="${PANEL_ID}" data-view="${view}"${state.sample ? ` data-sample="${state.sample}"` : ""} role="${modal ? "dialog" : "region"}"${modal ? ' aria-modal="true"' : ""} aria-labelledby="suggest-title"><div class="suggest-grab" aria-hidden="true"></div><header class="suggest-head"><h2 id="suggest-title" tabindex="-1" data-initial-focus>${UI.icon("sparkles")}${words.title}</h2><button type="button" class="btn small ghost icon-only suggest-close" data-suggest-act="close" aria-label="${words.close}" title="${words.close}">${W.icon("close")}</button>${filled ? '<p class="suggest-note muted">Suggested by on-device AI.</p>' : ""}</header><div class="suggest-body">${body}</div>${filled && view === "files" ? filesFoot(state) : ""}</section>`;
  };
})();
