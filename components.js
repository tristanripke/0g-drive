(function () {
  const W = window.Web;
  const UI = W.ui;
  const item = (label, html) => `<div class="spec-item">${html}<small>${label}</small></div>`;
  const specGroup = (title, items) => `<section class="spec-group" aria-label="${title}"><h3>${title}</h3><div class="spec-row">${items.join("")}</div></section>`;
  const specSection = (title, groups) => `<section class="spec-section" aria-label="${title}"><div class="spec-section-head"><h2>${title}</h2></div>${groups.join("")}</section>`;
  const page = (groups, extra = "") => `<div class="app spec-page${extra}" data-surface><h1 class="sr-only">Components</h1>${groups.join("")}</div>`;
  const scroll = (html) => `<div class="spec-scroll">${html}</div>`;
  const unwrapDialog = (html) => html
    .replace(/^<div class="modal-backdrop">/, "")
    .replace(/<\/div>$/, "")
    .replace(/class="(modal[^"]*|tag-dialog)"/, 'class="$1 spec-static"');
  const markStatic = (html, cls) => html.replace(new RegExp(`class="(${cls})"`), 'class="$1 spec-static"');

  const seg = (options, chosen, label, id = "") =>
    `<div class="segmented" role="radiogroup"${id ? ` aria-labelledby="${id}"` : ` aria-label="${label}"`}>${options.map((option) => `<button type="button" role="radio" aria-checked="${option === chosen}" tabindex="${option === chosen ? 0 : -1}">${option}</button>`).join("")}</div>`;

  const FAMILIES = [
    { name: "report.pdf", family: "pdf" },
    { name: "notes.docx", family: "doc" },
    { name: "budget.xlsx", family: "sheet" },
    { name: "deck.pptx", family: "slides" },
    { name: "readme.md", family: "text" },
    { name: "backup.zip", family: "archive" },
    { name: "dusk.jpg", family: "image" },
    { name: "audio.mp3", family: "audio" },
  ];

  const foundations = () => specSection("Foundations", [
    specGroup("Surfaces", [
      item("--bg", '<div class="spec-swatch spec-swatch-bg" aria-hidden="true"></div>'),
      item("--panel", '<div class="spec-swatch spec-swatch-panel" aria-hidden="true"></div>'),
      item("--panel-2", '<div class="spec-swatch spec-swatch-panel-2" aria-hidden="true"></div>'),
      item("--panel-3", '<div class="spec-swatch spec-swatch-panel-3" aria-hidden="true"></div>'),
    ]),
    specGroup("Hairline borders", [
      item("--border-soft", '<div class="spec-swatch spec-swatch-border-soft" aria-hidden="true"></div>'),
      item("--border", '<div class="spec-swatch spec-swatch-border" aria-hidden="true"></div>'),
      item("--border-strong", '<div class="spec-swatch spec-swatch-border-strong" aria-hidden="true"></div>'),
    ]),
    specGroup("Accents and status", [
      item("--accent", '<div class="spec-swatch spec-swatch-accent" aria-hidden="true"></div>'),
      item("--accent-strong", '<div class="spec-swatch spec-swatch-accent-strong" aria-hidden="true"></div>'),
      item("--primary", '<div class="spec-swatch spec-swatch-primary" aria-hidden="true"></div>'),
      item("--ok", '<div class="spec-swatch spec-swatch-ok" aria-hidden="true"></div>'),
      item("--warn", '<div class="spec-swatch spec-swatch-warn" aria-hidden="true"></div>'),
      item("--danger", '<div class="spec-swatch spec-swatch-danger" aria-hidden="true"></div>'),
      item("--danger-strong", '<div class="spec-swatch spec-swatch-danger-strong" aria-hidden="true"></div>'),
    ]),
    specGroup("Type scale", [
      `<div class="spec-type-list">${[
        ["--fs-xs", "spec-type-xs", "spec-w-400", "400 · Labels and captions"],
        ["--fs-sm", "spec-type-sm", "spec-w-500", "500 · Controls and metadata"],
        ["--fs-md", "spec-type-md", "spec-w-400", "400 · Body and file rows"],
        ["--fs-lg", "spec-type-lg", "spec-w-500", "500 · Panel and section titles"],
        ["--fs-xl", "spec-type-xl", "spec-w-600", "600 · Dialog and step titles"],
        ["--fs-2xl", "spec-type-2xl", "spec-w-600", "600 · Hero heading"],
      ].map(([tok, size, weight, sample]) => `<div class="spec-type-row"><span class="spec-type-meta">${tok}</span><span class="${size} ${weight}">${sample}</span></div>`).join("")}</div>`,
    ]),
    specGroup("Corner radii", [
      item("--r-sm", '<div class="spec-radius spec-radius-sm" aria-hidden="true"></div>'),
      item("--r-md", '<div class="spec-radius spec-radius-md" aria-hidden="true"></div>'),
      item("--r-lg", '<div class="spec-radius spec-radius-lg" aria-hidden="true"></div>'),
      item("--r-pill", '<div class="spec-radius spec-radius-pill" aria-hidden="true"></div>'),
    ]),
    specGroup("System icons", [
      item("Ask", `<div class="spec-icon-box">${UI.icon("sparkles")}</div>`),
      item("Activity", `<div class="spec-icon-box">${W.icon("clock")}</div>`),
      item("Share", `<div class="spec-icon-box">${UI.icon("share")}</div>`),
      item("More", `<div class="spec-icon-box">${UI.icons.more}</div>`),
      item("Delete forever", `<div class="spec-icon-box">${UI.icon("deleteForever")}</div>`),
      item("Folder", `<div class="spec-icon-box">${UI.folderGlyph(false)}</div>`),
      item("Upload", `<div class="spec-icon-box">${UI.icons.upload}</div>`),
      item("Search", `<div class="spec-icon-box">${UI.icons.search}</div>`),
    ]),
    specGroup("File icons (compact)", FAMILIES.map((file) => item(file.family, `<div class="spec-icon-box">${W.fileIcon(file, false)}</div>`))),
    specGroup("File icons (large)", FAMILIES.map((file) => item(file.family, W.fileIcon(file, true)))),
    specGroup("Hero icons", [
      item("into-the-cloud", UI.heroIcon("into-the-cloud")),
      item("zero-gravity", UI.heroIcon("zero-gravity")),
    ]),
  ]);

  const actionsSection = () => specSection("Buttons and icon actions", [
    specGroup("Button variants", [
      item("default", '<button type="button" class="btn">Cancel</button>'),
      item("primary", '<button type="button" class="btn primary">Create link</button>'),
      item("ghost", '<button type="button" class="btn ghost">Ghost</button>'),
      item("danger", '<button type="button" class="btn danger">Disconnect</button>'),
      item("danger-solid", '<button type="button" class="btn danger-solid">Delete forever</button>'),
      item("small", '<button type="button" class="btn small">Add funds</button>'),
      item("icon-only", `<button type="button" class="btn small ghost icon-only" aria-label="Close">${W.icon("close")}</button>`),
      item(".is-disabled", '<button type="button" class="btn small is-disabled" aria-disabled="true">Upload</button>'),
      item("disabled", '<button type="button" class="btn primary" disabled>Apply</button>'),
    ]),
    specGroup("Specialized controls", [
      item("Ask button", `<button type="button" class="btn small ghost ask-btn" aria-label="Ask the assistant" aria-expanded="false">${UI.icon("sparkles")}<span class="label">Ask</span></button>`),
      item("Link button", '<button type="button" class="link">Lost access to your wallet?</button>'),
      item("Layout toggle", `<div class="layout-toggle" role="group" aria-label="Layout preview"><button type="button" class="active" aria-label="List view" aria-pressed="true"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg></button><button type="button" aria-label="Grid view" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/></svg></button></div>`),
      item("Upload button", UI.uploadButton("uploading")),
      item("New folder button", UI.folderButton()),
      item("Suggest organization", UI.suggestButton()),
      item("Suggest organization, open", UI.suggestButton({ open: true }).replace(/ aria-controls="[^"]*"/, "")),
      item("Suggest organization, busy", UI.suggestButton({ busy: true })),
      item("Suggest tags", UI.suggestButton({ view: "tags" })),
      item("New tag", UI.newTagButton()),
    ]),
    specGroup("Tooltip and overflow buttons", [
      item("rest", UI.tipButton({ icon: "download", label: "Download" })),
      item("hover", UI.tipButton({ icon: "share", label: "Share", tip: true }).replace("more-btn tooltip-trigger", "more-btn tooltip-trigger force-hover")),
      item("focus", UI.tipButton({ icon: "move", label: "Move to…", tip: true }).replace("more-btn tooltip-trigger", "more-btn tooltip-trigger force-focus")),
      item("danger hover", UI.tipButton({ icon: "trash", label: "Move to trash", danger: true }).replace("more-btn tooltip-trigger danger", "more-btn tooltip-trigger danger force-hover")),
      item("more closed", UI.moreButton("notes.md")),
      item("more expanded", UI.moreButton("budget.xlsx", "menu", UI.commandMenu("file"))),
    ]),
  ]);

  const codeError = (id) => `<span class="inline-error"><span class="error-text" id="${id}" role="alert">${W.icon("alert")}That code is wrong or has expired. Check it, or send a new code.</span></span>`;

  const inputsSection = () => specSection("Inputs and selection controls", [
    specGroup("Text inputs", [
      item("rest", '<input class="key-input item-text spec-field" aria-label="Email rest" placeholder="you@example.com">'),
      item("filled", '<input class="key-input item-text spec-field" aria-label="Email filled" value="ana@example.com">'),
      item("focus", '<input class="key-input item-text force-focus spec-field" aria-label="Email focus" value="ana@example.com">'),
      item("error", `<span class="spec-stack spec-field"><input class="key-input item-text" aria-label="Folder name error" aria-invalid="true" aria-describedby="spec-field-error" value="budget/2027.xlsx"><span class="inline-error"><span class="error-text" id="spec-field-error" role="alert">${W.icon("alert")}The name cannot contain “/”.</span></span></span>`),
      item("disabled", '<input class="key-input item-text spec-field" aria-label="Email disabled" value="ana@example.com" disabled>'),
      item("mono", '<input class="key-input item-text mono spec-field" aria-label="Wallet address" value="0x5b2e8c…41d9a0" readonly>'),
    ]),
    specGroup("Verification code", [
      ["empty", {}],
      ["focus", { focused: true }],
      ["typing", { value: "482", focused: true }],
      ["filled", { value: "482913" }],
      ["selected digit", { value: "482913", focused: true, selection: [2, 3] }],
      ["selected code", { value: "482913", focused: true, selection: [0, 6] }],
      ["error", { value: "482931", errorId: "spec-code-error" }],
      ["disabled", { value: "482913", disabled: true }],
    ].map(([state, options], index) => item(state, `<div class="spec-stack spec-code">${UI.codeEntry({ id: `spec-code-${index}`, label: `Verification code ${state}`, ...options })}${options.errorId ? codeError("spec-code-error") : ""}</div>`))),
    specGroup("Verification code, compact", [
      ["empty", {}],
      ["typing", { value: "482", focused: true }],
      ["filled", { value: "482913" }],
      ["error", { value: "482931", errorId: "spec-code-compact-error" }],
      ["disabled", { value: "482913", disabled: true }],
    ].map(([state, options], index) => item(state, `${UI.codeEntry({ id: `spec-code-compact-${index}`, label: `Verification code compact ${state}`, compact: true, ...options })}${options.errorId ? codeError("spec-code-compact-error") : ""}`))),
    specGroup("Composite inputs", [
      item("funds amount", '<label class="funds-amount"><span aria-hidden="true">$</span><input class="key-input item-text" inputmode="decimal" aria-label="Amount in US dollars" value="25"></label>'),
      item("searchbox", `<div class="searchbox spec-field"><svg class="searchbox-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M11 4a7 7 0 105.2 11.7L20 19.5M16.2 15.7A7 7 0 0011 4"/></svg><input type="search" placeholder="Search your drive" aria-label="Search preview"></div>`),
      item("assistant composer", `<div class="ask-field spec-static"><textarea rows="1" placeholder="Ask about 0G Drive or 0G" aria-label="Assistant question preview"></textarea><button type="button" class="ask-send" aria-label="Send question">${UI.icon("send")}</button></div>`),
    ]),
    specGroup("Checkboxes and segmented radio group", [
      item("rest", UI.check("Select item")),
      item("checked", UI.check("Selected item", { checked: true })),
      item("indeterminate", UI.check("Partially selected", { indeterminate: true })),
      item("with label", UI.check("Failures only", { text: "Failures only" })),
      item("segmented choice", seg(["1 day", "3 days", "7 days"], "1 day", "Expires preview")),
    ]),
    specGroup("Select and type filter", [
      item("select closed", UI.select({ label: "Language", value: "English", options: ["English", "Deutsch"], id: "spec-select-closed" })),
      item("type inactive", UI.typeFilter({ value: null })),
      item("type active pill", UI.typeFilter({ value: new Set(["images", "documents"]) })),
      item("select open", UI.select({ label: "Expiry", value: "1 day", options: ["1 day", "3 days", "7 days"], id: "spec-select-open" }).replace('class="ui-select-menu" hidden', 'class="ui-select-menu spec-static-menu"').replace('aria-expanded="false"', 'aria-expanded="true"')),
    ]),
  ]);

  const badgesSection = () => specSection("Pills, badges and notices", [
    specGroup("Pills and marks", [
      item("bare", UI.pill(UI.testnetPill, false)),
      item("Testnet", UI.pill(UI.testnetPill)),
      item("balance", UI.pill(UI.balancePill(UI.account.healthy))),
      item("balance low", UI.pill(UI.balancePill(UI.account.low))),
      item("balance out of funds", UI.pill(UI.balancePill(UI.account.stopped))),
      item("read-only", UI.pill(UI.readOnlyPill)),
      item("nav count", '<span class="nav-count" aria-label="3 items">3</span>'),
      item("failure mark", `<span class="item-mark">${W.icon("alert")}1 failed</span>`),
      item("status ok", '<span class="sec-ok"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>Active</span>'),
    ]),
    specGroup("Notices", [
      item("warning with action", `<div class="standing-notice warn" role="status">${W.icon("alert")}<p>Your balance will last about 2 days at current usage.</p><span class="standing-notice-action"><button type="button" class="btn small">Add funds</button></span><button type="button" class="btn small ghost icon-only standing-notice-close" aria-label="Hide this notice">${W.icon("close")}</button></div>`),
      item("danger with action", `<div class="standing-notice danger" role="status">${W.icon("alert")}<p>Your 0G Storage account has run out of funds.</p><span class="standing-notice-action"><button type="button" class="btn primary small">Add funds</button></span><button type="button" class="btn small ghost icon-only standing-notice-close" aria-label="Hide this notice">${W.icon("close")}</button></div>`),
      item("neutral", `<div class="standing-notice" role="status">${W.icon("clock")}<p>Opened with a recovery password (read and delete access).</p></div>`),
    ]),
  ]);

  const menusSection = () => specSection("Menus", [
    specGroup("Action menus", [
      item("file commands", UI.menu(UI.fileMenu, "quarterly-report-q3.pdf").replace('<button type="button" role="menuitem" class="">', '<button type="button" role="menuitem" class="force-hover">')),
      item("folder commands", UI.menu(UI.folderMenu, "Contracts")),
      item("trash commands", UI.menu(UI.commandMenu("trash"), "old-draft.docx")),
      item("disabled item", UI.menu([{ icon: "folderPlus", label: "New folder" }, { icon: "upload", label: "Upload files", disabled: true }], "New actions")),
    ]),
    specGroup("Trigger menus", [
      item("New menu open", UI.newMenu({ id: "spec-new-menu" }).replace('id="spec-new-menu" role="menu" aria-label="New" hidden', 'id="spec-new-menu" role="menu" aria-label="New"').replace('aria-expanded="false"', 'aria-expanded="true"')),
      item("Breadcrumb folded menu", `<div class="action-bar-slot">${UI.bar({ crumbs: [["My drive", "list"], ["Photos", "folder-photos"], ["2026", "folder-photos-2026"], ["Trips", "folder-trips"], ["Coast"]], crumbMenu: true, menuId: "spec-crumb-menu", typeFilter: false })}</div>`),
    ]),
  ]);

  const navSection = () => specSection("Navigation and bars", [
    specGroup("Header and sidebar", [
      item("header", scroll(`<div class="header-slot">${UI.header({ pills: UI.accountPills(UI.account.healthy), askOpen: false }).replace('class="header"', 'class="header spec-static"')}</div>`)),
      item("sidebar", markStatic(UI.sidebar({ view: "drive", folder: "Photos/2026/Trips/Coast", trash: 3, attention: 1, create: true }), "sidebar")),
    ]),
    specGroup("Content bars and floating actions", [
      item("short breadcrumb", scroll(`<div class="action-bar-slot">${UI.bar({ crumbs: [["My drive", "list"], ["Contracts"]], view: "list", typeFilter: { value: null } })}</div>`)),
      item("drive actions FAB", markStatic(UI.driveActions(), "drive-fab drive-fab-narrow")),
    ]),
  ]);

  const dataSection = () => specSection("Data display", [
    specGroup("File list", [
      item("list with folders and files", scroll(UI.list({ files: W.files.slice(0, 3), folders: W.folders.slice(0, 2), selected: ["f3"] }))),
    ]),
    specGroup("Row commands", [
      item("file", UI.rowCommands("notes.md", "file")),
      item("trash", UI.rowCommands("old-draft.docx", "trash")),
      item("folder", UI.rowCommands("Photos", "folder")),
      item("read-only", UI.rowCommands("notes.md", "file", { readOnly: true })),
      item("touch", `<div class="is-touch">${UI.rowCommands("notes.md", "file")}</div>`),
    ]),
    specGroup("Grid", [
      item("folder and file tiles", scroll(UI.grid({ files: W.files.slice(0, 2), folders: W.folders.slice(0, 1), selected: ["f2"] }))),
    ]),
    specGroup("Activity entries", [
      item("added, shared, changed, failed", scroll(`<div class="activity-view spec-static">${UI.activity([
        { day: "Today", date: "2026-12-17", icon: "alert", failed: true, text: "<b>site-backup.zip</b> failed to upload.", more: "Add funds, then try again.", time: "10:06 AM" },
        { day: "Today", date: "2026-12-17", icon: "check", text: "<b>quarterly-report-q3.pdf</b> uploaded to My drive.", time: "10:05 AM" },
        { day: "Today", date: "2026-12-17", icon: "share", text: "Share link created for <b>notes.md</b>.", time: "9:52 AM" },
        { day: "Today", date: "2026-12-17", icon: "move", text: "<b>lease-agreement.docx</b> moved to Contracts.", time: "9:47 AM" },
      ]).replace(/^<div class="activity-view">/, "").replace(/<\/div>$/, "")}</div>`)),
    ]),
    specGroup("Tag group", [
      item("tag group", `<div class="tag-group spec-static" role="group" aria-labelledby="spec-tag-head"><div class="tag-head" id="spec-tag-head" role="presentation">Your tags</div><ul class="tag-items" role="presentation"><li class="tag-item" role="presentation"><div class="tag-opt" role="option" aria-selected="true"><span class="tag-box" data-state="all" aria-hidden="true">${UI.icon("check", "ico", "3")}</span>${UI.icon("tag")}<span class="tag-name" title="Clients">Clients</span></div></li><li class="tag-item" role="presentation"><div class="tag-opt" role="option" aria-selected="false" data-state="mixed" aria-description="Partially applied"><span class="tag-box" data-state="some" aria-hidden="true">${UI.icon("minus", "ico", "3")}</span>${UI.icon("tag")}<span class="tag-name" title="Harbour project">Harbour project</span><span class="tag-meta">On 1 of 2</span></div></li></ul></div>`),
    ]),
    specGroup("Settings section", [
      item("settings section", scroll(`<section class="list-section spec-static" aria-labelledby="spec-sec-head"><h3 id="spec-sec-head">Account and funds</h3><dl class="file-rows"><div class="file-row-item"><div class="row-info"><dt>Balance</dt><dd><strong>$4.80</strong> <span class="muted">· about 4 months left</span></dd></div><dd class="row-icon-btn"><button type="button" class="btn small primary">Add funds</button></dd></div><div class="file-row-item row-no-act"><div class="row-info"><dt>Recovery</dt><dd><span class="sec-ok"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>On</span></dd></div><dd class="row-icon-btn"></dd></div></dl></section>`)),
    ]),
  ]);

  const dockDrawer = (open) => UI.drawer({ head: "Uploading 1 of 2 · 32%", percent: 32, rows: [{ name: "harbour-at-dusk.jpg", state: "uploading", percent: 64 }, { name: "lease-agreement.docx", state: "queued" }], open });
  const dockToast = UI.toasts([{ text: "Moved notes.md to Contracts", action: "Undo" }]);
  const specPanel = (name, id, patch = {}) => UI.suggestPanel({ ...UI.suggestSample(name), ...patch })
    .replace(/^<div class="suggest-scrim" aria-hidden="true"><\/div>/, "")
    .replace('class="suggest-panel"', 'class="suggest-panel spec-static"')
    .replace(/ (id|for|aria-labelledby|aria-controls|aria-describedby)="suggest-/g, ` $1="${id}-`)
    .replace(" data-initial-focus", "");

  const feedbackSection = () => specSection("Floating and feedback patterns", [
    specGroup("Selection bar", [
      item("drive", UI.selbar({ count: 2 })),
      item("trash", UI.selbar({ count: 2, trash: true })),
    ]),
    specGroup("Upload drawer", [
      item("collapsed", UI.drawer({ head: "Uploading 2 of 4 · 41%", percent: 41, rows: [{ name: "harbour-at-dusk.jpg", state: "uploading", percent: 64 }], open: false })),
      item("open", UI.drawer({ head: "Uploading 2 of 4 · 1 canceled", rows: [{ name: "quarterly-report-q3.pdf", state: "done" }, { name: "harbour-at-dusk.jpg", state: "uploading", percent: 64 }, { name: "budget-2027.xlsx", state: "cancelled" }, { name: "site-backup.zip", state: "error", error: "Not enough funds in your 0G Storage account." }] })),
    ]),
    specGroup("Toasts", [
      item("confirmation", UI.toasts([{ text: "Link copied" }])),
      item("Undo", UI.toasts([{ text: "Moved notes.md to trash", action: "Undo" }])),
      item("download progress", UI.toasts([{ text: "Downloading quarterly-report-q3.pdf… 41%", progress: 41 }])),
      item("error", UI.toasts([{ text: "Could not move notes.md to trash.", action: "Details", error: true }])),
    ]),
    specGroup("Bottom dock", [
      item("bar, open upload list, message", scroll(UI.dock(dockToast + UI.selbar({ count: 2 }) + dockDrawer(true)))),
      item("bar, collapsed upload list, message", scroll(UI.dock(dockToast + UI.selbar({ count: 2 }) + dockDrawer(false)))),
      item("open upload list, message", scroll(UI.dock(dockToast + dockDrawer(true)))),
    ]),
    specGroup("Empty states", [
      item("empty drive", UI.emptyDrive()),
      item("search empty", UI.empty({ glyph: "search", text: "No files match “invoice”.", action: '<button type="button" class="btn small">Clear search</button>' })),
    ]),
    specGroup("Drop overlays", [
      item("active drop", `<div class="drop-overlay spec-static">${UI.empty({ glyph: "upload", text: "Drop to upload to My drive" })}</div>`),
      item("disallowed drop", `<div class="drop-overlay bad spec-static">${UI.empty({ glyph: "blocked", text: "Open My drive or a folder to upload." })}</div>`),
    ]),
    specGroup("Drag and drop reorganization", [
      item("drag badge (file)", UI.dragBadge({ label: "quarterly-report-q3.pdf", kind: "file", staticPreview: true })),
      item("drag badge (multi)", UI.dragBadge({ label: "3 items", kind: "file", staticPreview: true })),
      item("drag badge (folder)", UI.dragBadge({ label: "Contracts", kind: "folder", staticPreview: true })),
      item("drop target (folder tile)", `<div class="spec-drop-tile">${UI.folderTile(["Contracts", "2 files"], "v1", false, "").replace('class="folder-tile ', 'class="folder-tile is-drop-target ')}</div>`),
      item("drop target (sidebar and crumb)", `<div class="spec-drop-targets"><div class="tree-row is-drop-target"><span class="tree-caret spacer" aria-hidden="true"></span><button type="button" class="tree-label">${UI.folderGlyph(false)}<span class="tree-name">Contracts</span></button></div><button type="button" class="crumb is-drop-target"><span class="crumb-text">My drive</span></button></div>`),
      item("dragged item (dimmed)", `<div class="spec-drop-tile" inert>${UI.folderTile(["Photos", "1 folder · 14 files"], "v1", false, "").replace('class="folder-tile ', 'class="folder-tile is-dragging ')}</div>`),
    ]),
  ]);

  const dialogsSection = () => specSection("Dialogs, assistant and standalone cards", [
    specGroup("Phone tray", [
      item("grab handle", UI.sheetGrab.replace('class="sheet-grab"', 'class="sheet-grab spec-static"')),
    ]),
    specGroup("Dialogs", [
      item("form modal", unwrapDialog(UI.dialog('<h3>Rename file</h3><div class="form-field"><label class="form-field-label" for="spec-rename">New name</label><input class="key-input wide item-text" id="spec-rename" value="budget-2027.xlsx"></div><div class="modal-actions"><button type="button" class="btn">Cancel</button><button type="button" class="btn primary">Rename</button></div>', "Rename file preview", "modal rename-modal"))),
      item("storage sign-in with a code", `<form class="modal funds-modal spec-static" role="dialog" aria-labelledby="spec-funds-title">${UI.sheetGrab}<h3 id="spec-funds-title">Enter the code</h3><p class="field-reason">We sent a code to ana@example.com.</p><div class="code-row">${UI.codeEntry({ id: "spec-funds-code", label: "Verification code", value: "482913", compact: true })}<button type="button" class="link">Send a new code</button></div><div class="modal-actions"><button type="button" class="btn">Back</button><button type="submit" class="btn primary">Continue</button></div></form>`),
      item("destructive alertdialog", '<div class="modal ask-modal spec-static" role="alertdialog" aria-labelledby="spec-del-title" aria-describedby="spec-del-text">' + UI.sheetGrab + '<h3 id="spec-del-title">Empty trash?</h3><p class="ask-message" id="spec-del-text">All 3 files in Trash will be permanently deleted.</p><div class="modal-actions"><button type="button" class="btn">Cancel</button><button type="button" class="btn danger-solid">Empty trash</button></div></div>'),
      item("cancel uploads dialog", unwrapDialog(UI.cancelUploadsDialog({ rows: [{ state: "done" }, { state: "uploading" }, { state: "queued" }], back: "uploading" }))),
      item("move dialog", unwrapDialog(UI.moveDialog({ title: "Move “lease-agreement.docx”" }))),
      item("tag picker", `<div class="tag-dialog spec-static" role="dialog" aria-labelledby="spec-tag-title">${UI.sheetGrab}<h3 id="spec-tag-title">Tag 2 files</h3><label class="searchbox tag-search">${UI.icons.search}<input id="spec-tag-q" type="text" role="combobox" aria-expanded="true" aria-controls="spec-tag-list" aria-autocomplete="list" aria-label="Tag name preview" placeholder="Find or create a tag" value=""></label><div class="tag-list" id="spec-tag-list" role="listbox" tabindex="-1" aria-multiselectable="true" aria-labelledby="spec-tag-title">${UI.tagListHtml()}</div><div class="modal-actions"><button type="button" class="btn">Cancel</button><button type="button" class="btn primary" disabled>Apply</button></div></div>`),
      item("share dialog", unwrapDialog(UI.dialog(`<h3>Create a link to quarterly-report-q3.pdf</h3>${UI.shareCreate({ ends: "12/18/2026, 9:52 AM", labelId: "spec-expires-label", choice: (labelId) => seg(["1 day", "3 days", "7 days"], "1 day", "Expires", labelId) })}<div class="modal-actions"><button type="button" class="btn">Cancel</button><button type="button" class="btn primary">Create link</button></div>`, "Share link preview", "modal share-view"))),
    ]),
    specGroup("Assistant panel", [
      item("desktop region preview", UI.assist({ mode: "chat" }).replace('<div class="ask-scrim" aria-hidden="true"></div>', "").replace('class="assistant-panel"', 'class="assistant-panel spec-static"')),
    ]),
    specGroup("Suggestions panel", [
      item("organize suggestions", specPanel("organize-suggestions", "spec-organize")),
      item("no organize suggestions", specPanel("organize-suggestions-empty", "spec-organize-empty")),
      item("suggested tags", specPanel("tag-suggestions", "spec-tags")),
      item("suggested tag, name taken", specPanel("tag-suggestions-taken", "spec-tags-taken")),
    ]),
    `<section class="spec-group spec-cards" aria-label="Standalone cards"><h3>Standalone cards</h3><div class="spec-row">${[
      item("welcome card", `<section class="hero welcome start-card spec-static" aria-labelledby="spec-welcome-title">${UI.heroIcon("into-the-cloud")}<h3 id="spec-welcome-title">Your files, for your eyes only</h3><p class="welcome-sub">Encrypted on this device before upload.</p><button type="button" class="btn primary welcome-cta">Get started</button></section>`),
      item("wallet picker", `<section class="step-card wallet-picker spec-static" aria-labelledby="spec-wallet-title"><p class="step-back"><button type="button" class="link"><svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>Back</button></p><div class="step-body"><h3 id="spec-wallet-title">Choose a wallet</h3><div class="app-main"><ul class="wallet-list">${[["MetaMask"], ["Rabby"], ["Phantom"], ["WalletConnect", "Scan with a phone wallet"]].map(([name, hint]) => `<li><button type="button" class="wallet-option"><img class="wallet-field-icon" src="${W.walletIcon(name)}" alt="" width="32" height="32"><span class="wallet-name">${name}${hint ? `<span class="wallet-hint">${hint}</span>` : ""}</span></button></li>`).join("")}</ul><p class="muted small-print">Any of these apps can open your drive using the same wallet address.</p></div></div></section>`),
      item("step card", '<section class="step-card spec-static" aria-labelledby="spec-step-title"><div class="step-body"><h3 id="spec-step-title">Sign in to 0G Storage</h3><p class="field-reason">Your 0G Storage account stores your files and covers storage costs.</p><div class="form-field-row"><div class="form-field"><label class="sr-only" for="spec-step-email">Email address</label><input class="key-input item-text" id="spec-step-email" type="email" value="ana@example.com"></div></div><div class="app-main"><button type="button" class="btn primary">Send code</button></div></div></section>'),
      item("shared file card", `<section class="start-card shared-card spec-static" aria-labelledby="spec-shared-title"><span class="shared-icon">${W.fileIcon({ name: "quarterly-report-q3.pdf", family: "pdf" }, true)}</span><h3 id="spec-shared-title" title="quarterly-report-q3.pdf">quarterly-report-q3.pdf</h3><p class="field-reason shared-facts">2.4 MB · PDF</p><p class="shared-until">Expires on 12/18/2026, 9:52 AM</p><div class="shared-action"><button type="button" class="btn primary">Download file</button></div></section>`),
      ...["quiet", "status", "stalled"].map((stage) => item(`boot splash, ${stage}`, UI.bootSplash({ stage, specimen: true }))),
    ].join("")}</div></section>`,
  ]);

  W.define("components", () => page([
    foundations(),
    actionsSection(),
    inputsSection(),
    badgesSection(),
    menusSection(),
    navSection(),
    dataSection(),
    feedbackSection(),
    dialogsSection(),
  ]));
})();
