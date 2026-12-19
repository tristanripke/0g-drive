(function () {
  const W = window.Web;
  const item = (label, html) => `<div class="spec-item">${html}<small>${label}</small></div>`;
  const group = (title, items) => `<section class="spec-group" aria-label="${title}"><h2>${title}</h2><div class="spec-row">${items.join("")}</div></section>`;
  const page = (groups, extra = "") => `<div class="app spec-page${extra}" data-surface><h1 class="sr-only">Components</h1>${groups.join("")}</div>`;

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
    item("rest, hover, selected", W.filesSection({ files: W.files.slice(0, 3), folders: [], selected: ["f3"] }).replace("<tr class=\"\">", '<tr class="force-hover">')),
  ]);
  const tiles = group("Tile", [
    item("rest, hover, selected", W.filesSection({ files: W.files.slice(0, 3), folders: [], selected: ["f3"], layout: "grid" }).replace('class="tile"', 'class="tile force-hover"')),
  ]);
  const toasts = group("Toast", [
    item("with an action", W.toast({ text: "notes.md moved to trash", action: "Undo" })),
    item("error", W.toast({ text: "Couldn’t move notes.md to trash.", error: true })),
  ]);
  const dialog = group("Dialog", [
    item("title, text, actions", '<div class="modal spec-static" role="dialog" aria-label="Rename file"><h2>Rename file</h2><p class="muted">Links you already shared keep the old name.</p><div class="modal-actions"><button class="btn">Cancel</button><button class="btn primary">Rename</button></div></div>'),
  ]);
  const notices = group("Notice", [
    item("information", '<div class="banner"><span>Your balance lasts about 3 weeks at today’s use.</span></div>'),
    item("warning", `<div class="banner warn">${W.icon("alert")}<span>Anyone who has the link can download the file.</span></div>`),
  ]);
  W.define("components", () => page([...buttons, fields, pills, entries, rows, tiles, toasts, dialog, notices]));

  const RX = W.rx;
  const rxGroups = () => [
    group("State pill", [item("before the drive opens", RX.pill({ text: "Testnet" }, false)), item("rest", RX.pill({ text: "Testnet" })), item("warning", RX.pill({ text: "Uploads paused", icon: "alert", tone: "warn" }))]),
    group("Icon button and tooltip", [
      item("rest", RX.tipButton({ icon: "download", label: "Download" })),
      item("hover", RX.tipButton({ icon: "share", label: "Share", tip: true }).replace("rx-more rx-tip", "rx-more rx-tip force-hover")),
      item("focus", RX.tipButton({ icon: "move", label: "Move to…", tip: true }).replace("rx-more rx-tip", "rx-more rx-tip force-focus")),
      item("danger, hover", RX.tipButton({ icon: "trash", label: "Move to trash", danger: true }).replace("rx-more rx-tip danger", "rx-more rx-tip danger force-hover")),
      item("…", RX.moreButton("notes.md")),
    ]),
    group("Row commands", [item("file", RX.rowCommands("notes.md", "file")), item("deleted file", RX.rowCommands("old-draft.docx", "trash")), item("folder", RX.rowCommands("Photos", "folder")), item("read-only", RX.rowCommands("notes.md", "file", { readOnly: true }))]),
    group("Checkbox target", [item("rest", RX.check("rest")), item("checked", RX.check("checked", { checked: true }))]),
    group("Menu", [item("commands of a file", RX.menu(RX.fileMenu).replace("<button role=\"menuitem\" class=\"\">", '<button role="menuitem" class="force-hover">'))]),
    group("Segmented choice", [item("one chosen", '<div class="rx-seg" role="radiogroup" aria-label="Expires"><button role="radio" aria-checked="true">1 day</button><button role="radio" aria-checked="false">3 days</button><button role="radio" aria-checked="false">7 days</button></div>')]),
    group("Empty state", [item("with an action", RX.empty({ glyph: "search", text: "No files match “invoice”.", action: '<button class="btn small">Clear search</button>' }))]),
    group("Selection bar", [item("2 selected", RX.selbar({ count: 2 }))]),
    group("Upload drawer", [
      item("collapsed", RX.drawer({ head: "Uploading 2 of 4 · 41%", percent: 41, rows: [{ name: "harbour-at-dusk.jpg", state: "uploading", percent: 64 }], open: false })),
      item("open", RX.drawer({ head: "3 of 4 uploaded · 1 failed", rows: [{ name: "quarterly-report-q3.pdf", state: "done" }, { name: "harbour-at-dusk.jpg", state: "uploading", percent: 64 }, { name: "budget-2027.xlsx", state: "queued" }, { name: "site-backup.zip", state: "error", error: "Not enough funds in your 0G Storage account." }] })),
    ]),
    group("Toast", [item("with Undo", RX.toasts([{ text: "Moved notes.md to trash", action: "Undo" }]))]),
    group("Notice", [item("warning", `<div class="rx-notice warn" role="status">${W.icon("alert")}<p>Your balance will last about 3 days at current usage.</p><span class="rx-notice-action"><button class="btn small">Add funds</button></span><button class="btn small ghost icon-only rx-notice-close" aria-label="Hide this notice">${W.icon("close")}</button></div>`)]),
  ];
  W.define("c-components", () => page(rxGroups(), " rx"));
})();
