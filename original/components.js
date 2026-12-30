(function () {
  const W = window.Web;
  const O = window.WebOriginal;
  const item = (label, html) => `<div class="spec-item">${html}<small>${label}</small></div>`;
  const group = (title, items) => `<section class="spec-group" aria-label="${title}"><h2>${title}</h2><div class="spec-row">${items.join("")}</div></section>`;
  const page = (groups) => `<div class="app spec-page" data-surface><h1 class="sr-only">Components</h1>${groups.join("")}</div>`;

  const buttons = [["", "Button"], [" primary", "Main action"], [" danger", "Danger"], [" danger-solid", "Delete forever"], [" ghost", "Ghost"]].map(([kind, label]) =>
    group(label, [
      item("rest", `<button class="btn${kind}">${label}</button>`),
      item("hover", `<button class="btn${kind} force-hover">${label}</button>`),
      item("focus", `<button class="btn${kind} force-focus">${label}</button>`),
      item("off", `<button class="btn${kind}" disabled>${label}</button>`),
      item("loading", `<button class="btn${kind}" disabled aria-busy="true">Working…</button>`),
      item("small", `<button class="btn small${kind}">${label}</button>`),
    ]));
  const fields = group("Field", [
    item("rest", '<input class="key-input" aria-label="Rest" placeholder="you@example.com">'),
    item("filled", '<input class="key-input" aria-label="Filled" value="ana@example.com">'),
    item("focus", '<input class="key-input force-focus" aria-label="Focus" value="ana@example.com">'),
    item("error", `<span class="spec-stack"><input class="key-input" aria-label="Error" aria-invalid="true" aria-describedby="spec-error" value="ana@"><span class="error-text" id="spec-error">${W.icon("alert")}Enter a full email address.</span></span>`),
    item("off", '<input class="key-input" aria-label="Off" value="ana@example.com" disabled>'),
  ]);
  const pills = group("Pill and count", [
    item("network", '<span class="network-badge">Testnet</span>'),
    item("count", '<span class="nav-count">3</span>'),
  ]);
  const entries = group("Sidebar entry", [
    item("rest", `<button class="nav-item">${W.folderGlyph(false)}<span>Trash</span></button>`),
    item("hover", `<button class="nav-item force-hover">${W.folderGlyph(false)}<span>Trash</span></button>`),
    item("focus", `<button class="nav-item force-focus">${W.folderGlyph(false)}<span>Trash</span></button>`),
    item("selected", `<button class="nav-item active" aria-current="page">${W.folderGlyph(false)}<span>My Drive</span></button>`),
  ]);
  const rows = group("Table row", [
    item("rest, hover, selected", O.filesSection({ files: W.files.slice(0, 3), folders: [], selected: ["f3"] }).replace("<tr class=\"\">", '<tr class="force-hover">')),
  ]);
  const tiles = group("Tile", [
    item("rest, hover, selected", O.filesSection({ files: W.files.slice(0, 3), folders: [], selected: ["f3"], layout: "grid" }).replace('class="tile"', 'class="tile force-hover"')),
  ]);
  const toasts = group("Toast", [
    item("with an action", O.toast({ text: "notes.md moved to trash", action: "Undo" })),
    item("error", O.toast({ text: "Couldn’t move notes.md to trash.", error: true })),
  ]);
  const dialog = group("Dialog", [
    item("title, text, actions", '<div class="modal spec-static" role="dialog" aria-label="Rename file"><h2>Rename file</h2><p class="muted">Links you already shared keep the old name.</p><div class="modal-actions"><button class="btn">Cancel</button><button class="btn primary">Rename</button></div></div>'),
  ]);
  const notices = group("Notice", [
    item("information", '<div class="banner"><span>Your balance lasts about 3 weeks at today’s use.</span></div>'),
    item("warning", `<div class="banner warn">${W.icon("alert")}<span>Anyone who has the link can download the file.</span></div>`),
  ]);

  O.define("components", () => page([...buttons, fields, pills, entries, rows, tiles, toasts, dialog, notices]));
})();
