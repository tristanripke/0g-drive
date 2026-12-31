(function () {
  const W = window.Web;
  const UI = W.ui;
  const drive = { crumbs: [["My drive", "list"]], actions: UI.driveActions(), view: "list", suggest: { view: "files" } };
  const firstDrive = { ...drive, suggest: null };
  const grid = { ...drive, view: "grid" };
  const page = (options) => UI.page({ bar: drive, ...options });
  const first = { folders: [], trash: 0 };
  const firstPage = (options) => page({ sidebar: first, bar: firstDrive, ...options });
  const emptyDrive = UI.emptyDrive;

  W.define("empty", () => firstPage({ bar: { ...firstDrive, typeFilter: { files: [] } }, body: emptyDrive() }));
  const drop = () => `<div class="drop-overlay">${UI.empty({ glyph: "upload", text: "Drop to upload to My drive", live: true })}</div>`;
  for (const name of ["drag", "drag-phone"]) W.define(name, () => firstPage({ bar: { ...firstDrive, typeFilter: { files: [] } }, body: emptyDrive() + drop() }));
  const uploadRows = [
    { name: "quarterly-report-q3.pdf", state: "done" },
    { name: "harbour-at-dusk.jpg", state: "uploading", percent: 64, label: "Uploading · 64%", cancelGo: "upload-cancelled-one" },
    { name: "lease-agreement.docx", state: "queued", label: "Encrypting…" },
    { name: "budget-2027.xlsx", state: "queued", label: "Waiting for search models…" },
  ];
  const oneCancelledRows = [
    { name: "quarterly-report-q3.pdf", state: "done" },
    { name: "harbour-at-dusk.jpg", state: "cancelled" },
    { name: "lease-agreement.docx", state: "uploading", percent: 18, label: "Uploading · 18%" },
    { name: "budget-2027.xlsx", state: "queued", label: "Waiting for search models…" },
  ];
  const allCancelledRows = [
    { name: "quarterly-report-q3.pdf", state: "done" },
    { name: "harbour-at-dusk.jpg", state: "cancelled" },
    { name: "lease-agreement.docx", state: "cancelled" },
    { name: "budget-2027.xlsx", state: "cancelled" },
  ];
  const TOGGLES = { uploading: ["uploading", "uploading-closed"], "busy-bottom": ["busy-bottom-open", "busy-bottom"] };
  const running = (open, flow = "uploading") => UI.drawer({ head: "Uploading 2 of 4 · 41%", percent: 41, rows: uploadRows, open, toggle: TOGGLES[flow][open ? 1 : 0] });
  const firstFiles = (count) => UI.list({ files: W.files.slice(0, count), folders: [] });
  const drawerClasses = (open) => (open ? "has-upload-drawer is-upload-drawer-open" : "has-upload-drawer");
  const uploadPage = (open, drawer, { overlay = "", rows = uploadRows, stored = 1, message = "" } = {}) => firstPage({ body: firstFiles(stored), classes: drawerClasses(open), bottom: message + drawer, overlay, announce: UI.uploadState(rows).announcement });
  for (const name of ["uploading", "uploading-phone"]) W.define(name, () => uploadPage(true, running(true)));
  for (const name of ["uploading-closed", "uploading-closed-phone"]) W.define(name, () => uploadPage(false, running(false)));
  for (const name of ["upload-cancelled-one", "upload-cancelled-one-phone"]) W.define(name, () => uploadPage(true, UI.drawer({ head: "Uploading 3 of 4 · 1 canceled", percent: 52, rows: oneCancelledRows, toggle: "upload-cancelled-one" }), { rows: oneCancelledRows }));
  for (const name of ["upload-cancel-confirm", "upload-cancel-confirm-phone"]) W.define(name, () => uploadPage(true, running(true), { overlay: UI.cancelUploadsDialog({ rows: uploadRows, back: "uploading" }) }));
  W.define("upload-cancel-confirm-closed", () => uploadPage(false, running(false), { overlay: UI.cancelUploadsDialog({ rows: uploadRows, back: "uploading-closed" }) }));
  for (const name of ["upload-cancelled-all", "upload-cancelled-all-phone"]) W.define(name, () => uploadPage(true, UI.drawer({ head: "1 of 4 uploaded · 3 canceled", rows: allCancelledRows, toggle: "upload-cancelled-all" }), { rows: allCancelledRows }));
  const doneRows = uploadRows.map(({ name }) => ({ name, state: "done" }));
  for (const name of ["upload-done", "upload-done-phone"]) W.define(name, () => uploadPage(true, UI.drawer({ head: "4 files uploaded", rows: doneRows, toggle: "upload-done", clearGo: "first-list" }), { rows: doneRows, stored: 4 }));
  const synced = () => UI.toasts([{ text: "Your drive is up to date" }]);
  for (const name of ["upload-message", "upload-message-medium", "upload-message-phone"]) W.define(name, () => uploadPage(true, running(true), { message: synced() }));
  for (const name of ["upload-message-closed", "upload-message-closed-phone"]) W.define(name, () => uploadPage(false, running(false), { message: synced() }));
  W.define("first-list", () => firstPage({ bar: { ...firstDrive, typeFilter: { files: W.files.slice(0, 4) } }, body: firstFiles(4) }));
  const failedRows = [
    { name: "quarterly-report-q3.pdf", state: "done" },
    { name: "harbour-at-dusk.jpg", state: "done" },
    { name: "lease-agreement.docx", state: "done" },
    { name: "site-backup.zip", state: "error", error: `Not enough funds in your 0G Storage account. <button class="link"${W.go("add-funds")}>Add funds</button>, then try uploading again.` },
  ];
  for (const name of ["upload-failed", "upload-failed-phone"]) W.define(name, () => page({
    body: UI.list(),
    sidebar: { attention: 1 },
    classes: "has-upload-drawer is-upload-drawer-open",
    bottom: UI.drawer({ head: "3 of 4 uploaded · 1 failed", rows: failedRows, toggle: "upload-failed" }),
    announce: UI.uploadState(failedRows).announcement,
  }));
  W.define("names-taken", () => page({ body: UI.list(), overlay: `<div class="modal-backdrop"><form class="modal" role="dialog" aria-modal="true" aria-labelledby="taken-title">${UI.sheetGrab}<h2 id="taken-title">"budget-2027.xlsx" already exists</h2><div class="form-field"><label class="form-field-label" for="taken-name">New name</label><input class="key-input item-text" id="taken-name" value="budget-2027 (1).xlsx"></div><p class="muted small-print">Replacing moves the existing file to Trash.</p><div class="modal-actions"><button class="btn" type="button"${W.go("list")}>Cancel</button><button class="btn" type="button"${W.go("list")}>Skip</button><button class="btn" type="button"${W.go("uploading")}>Replace</button><button class="btn primary" type="submit"${W.go("uploading")}>Keep both</button></div></form></div>` }));

  for (const name of ["list", "list-medium", "list-narrow"]) W.define(name, () => page({ body: UI.list() }));
  W.define("list-tip", () => page({ body: UI.list({ tip: { file: "f1", label: "Share" } }) }));
  W.define("menu", () => page({ body: UI.list({ touch: true, menuFor: "f1" }) }));
  W.define("menu-narrow", () => page({ body: UI.list({ menuFor: "f1" }) }));
  W.define("folder-menu", () => page({ body: UI.list({ touch: true, menuFor: "Contracts" }) }));
  W.define("grid", () => page({ bar: grid, body: UI.grid() }));
  W.define("grid-phone", () => page({ bar: grid, body: UI.grid({ files: W.files.slice(0, 4) }) }));
  W.define("grid-menu", () => page({ bar: grid, body: UI.grid({ menuFor: "f1" }) }));
  W.define("grid-folder-menu", () => page({ bar: grid, body: UI.grid({ menuFor: "Contracts" }) }));
  W.define("selection", () => page({ body: UI.list({ selected: ["f3", "f4"] }), classes: "has-selection-bar", bottom: UI.selbar({ count: 2 }) }));
  W.define("selection-narrow", () => page({ body: UI.list({ files: W.files.slice(0, 5), selected: ["f3", "f4"] }), classes: "has-selection-bar", bottom: UI.selbar({ count: 2 }) }));
  W.define("grid-selected", () => page({ bar: grid, body: UI.grid({ selected: ["f2", "f6"] }), classes: "has-selection-bar", bottom: UI.selbar({ count: 2 }) }));
  const busy = (open, files = W.files) => page({
    body: UI.list({ files, selected: ["f3", "f4"] }),
    classes: `has-selection-bar ${drawerClasses(open)}`,
    bottom: UI.toasts([{ text: "Moved notes.md to Contracts", action: "Undo" }]) + UI.selbar({ count: 2 }) + running(open, "busy-bottom"),
  });
  for (const [suffix, open] of [["", false], ["-open", true]]) {
    for (const name of [`busy-bottom${suffix}`, `busy-bottom${suffix}-medium`]) W.define(name, () => busy(open));
    W.define(`busy-bottom${suffix}-phone`, () => busy(open, W.files.slice(0, 5)));
  }
  W.define("phone-list", () => page({ body: UI.list({ files: W.files.slice(0, 5) }) }));
  W.define("phone-menu", () => page({ header: { navOpen: true }, sidebar: { open: true }, body: UI.list({ files: W.files.slice(0, 5) }) }));
  const file = (id, name, family, size, date, picture) => ({ id, name, family, size, date, ...(picture ? { picture } : {}) });
  const photo = (id, name, size, date, index) => file(id, name, "image", size, date, index % 2 ? "harbour" : "dusk");
  const FOLDERS = {
    Contracts: { files: [
      file("c1", "service-agreement-2027.pdf", "pdf", "312.4 KB", "12/14/2026, 9:41:12 AM"),
      file("c2", "nda-harbour-studio.docx", "doc", "48.2 KB", "12/2/2026, 3:20:45 PM"),
    ] },
    Photos: {
      folders: [["2026", "1 folder · 12 files", "12/12/2026, 9:10:00 AM"]],
      files: [
        ["harbour-at-dusk.jpg", "3.1 MB", "12/13/2026, 6:18:04 PM"], ["harbour-sunrise.jpg", "2.9 MB", "12/13/2026, 6:17:40 PM"], ["pier-lights.jpg", "2.4 MB", "12/13/2026, 6:16:12 PM"],
        ["fishing-boats.jpg", "3.4 MB", "12/12/2026, 5:02:31 PM"], ["lighthouse.jpg", "2.2 MB", "12/12/2026, 4:58:09 PM"], ["old-town-square.jpg", "2.8 MB", "12/11/2026, 1:45:50 PM"],
        ["market-stalls.jpg", "3.0 MB", "12/11/2026, 1:40:22 PM"], ["river-bend.jpg", "2.6 MB", "12/9/2026, 10:12:03 AM"], ["bridge-at-night.jpg", "3.3 MB", "12/9/2026, 9:58:44 AM"],
        ["garden-path.jpg", "2.1 MB", "12/7/2026, 4:30:18 PM"], ["snow-on-roofs.jpg", "2.7 MB", "12/5/2026, 8:15:36 AM"], ["family-dinner.jpg", "3.5 MB", "12/1/2026, 7:42:10 PM"],
        ["birthday-cake.jpg", "2.0 MB", "11/28/2026, 6:05:57 PM"], ["beach-walk.jpg", "2.5 MB", "11/24/2026, 3:33:21 PM"],
      ].map(([name, size, date], index) => photo(`p${index + 1}`, name, size, date, index)),
    },
    "Photos/2026": { folders: [["Trips", "1 folder", "12/6/2026, 7:40:00 PM"]], files: [
      ["2026-12-advent-market.jpg", "3.2 MB", "12/12/2026, 9:10:00 AM"], ["2026-11-autumn-walk.jpg", "2.6 MB", "11/15/2026, 5:21:44 PM"], ["2026-10-harvest.jpg", "2.9 MB", "10/18/2026, 12:03:27 PM"],
      ["2026-09-first-day.jpg", "2.3 MB", "9/7/2026, 8:12:55 AM"], ["2026-08-sailing.jpg", "3.6 MB", "8/22/2026, 4:47:10 PM"], ["2026-07-lake.jpg", "3.1 MB", "7/19/2026, 6:30:02 PM"],
      ["2026-06-wedding.jpg", "3.8 MB", "6/27/2026, 2:14:39 PM"], ["2026-05-blossom.jpg", "2.4 MB", "5/9/2026, 10:41:18 AM"], ["2026-04-easter.jpg", "2.7 MB", "4/5/2026, 11:26:50 AM"],
      ["2026-03-first-sun.jpg", "2.2 MB", "3/21/2026, 3:05:13 PM"], ["2026-02-snow-day.jpg", "2.8 MB", "2/8/2026, 1:52:31 PM"], ["2026-01-new-year.jpg", "3.0 MB", "1/1/2026, 12:09:47 AM"],
    ].map(([name, size, date], index) => photo(`y${index + 1}`, name, size, date, index)) },
    "Photos/2026/Trips": { folders: [["Coast", "4 files", "12/6/2026, 7:40:00 PM"]], files: [] },
    "Photos/2026/Trips/Coast": { files: [
      ["coast-cliff-path.jpg", "3.4 MB", "12/6/2026, 7:40:00 PM"], ["coast-tide-pools.jpg", "2.8 MB", "12/6/2026, 7:31:12 PM"],
      ["coast-evening-ferry.jpg", "2.5 MB", "12/5/2026, 6:05:30 PM"], ["coast-beach-huts.jpg", "3.1 MB", "12/5/2026, 4:22:48 PM"],
    ].map(([name, size, date], index) => photo(`k${index + 1}`, name, size, date, index)) },
    "Taxes 2026": { files: [
      file("x1", "tax-return-2026.pdf", "pdf", "1.2 MB", "12/10/2026, 2:05:33 PM"),
      file("x2", "income-summary.xlsx", "sheet", "64.3 KB", "12/10/2026, 1:58:10 PM"),
      file("x3", "deductions.xlsx", "sheet", "38.9 KB", "12/8/2026, 11:20:47 AM"),
      file("x4", "receipts-q4.zip", "archive", "18.6 MB", "12/6/2026, 9:02:15 AM"),
      file("x5", "donation-receipts.pdf", "pdf", "420.7 KB", "11/30/2026, 4:44:02 PM"),
      file("x6", "notes-for-advisor.md", "text", "3.1 KB", "11/29/2026, 10:17:39 AM"),
    ] },
  };
  UI.seedFolders = FOLDERS;
  const folderBar = (path, { home, phone, crumbMenu }) => {
    const screenOf = (sub) => (phone && UI.phoneFolderScreen(sub)) || UI.folderScreen(sub);
    const parts = path.split("/");
    const crumbs = parts.map((name, index) => [name, index < parts.length - 1 ? screenOf(parts.slice(0, index + 1).join("/")) : undefined, index < parts.length - 1 ? parts.slice(0, index + 1).join("/") : undefined]);
    return { crumbs: [["My drive", home, ""], ...crumbs], crumbMenu, actions: UI.driveActions(), view: "list", suggest: FOLDERS[path].files.length ? { view: "files" } : null, typeFilter: { files: FOLDERS[path].files } };
  };
  const folderPage = (path, { home = "list", phone = false, crumbMenu = false, sidebar = {}, ...options } = {}) => page({
    sidebar: { folder: path, ...sidebar },
    bar: folderBar(path, { home, phone, crumbMenu }),
    body: UI.list({ files: FOLDERS[path].files, folders: FOLDERS[path].folders ?? [], parent: path }),
    ...options,
  });
  for (const path of Object.keys(FOLDERS)) W.define(UI.folderScreen(path), () => folderPage(path));
  W.define("phone-folder", () => folderPage("Photos", { home: "phone-list", phone: true, sidebar: { back: "phone-folder" } }));
  W.define("phone-folder-menu", () => folderPage("Photos", { home: "phone-list", phone: true, header: { navOpen: true }, sidebar: { open: true, back: "phone-folder" } }));
  const COAST = "Photos/2026/Trips/Coast";
  W.define("folder-deep-menu", () => folderPage(COAST, { crumbMenu: true }));
  W.define("folder-deep-phone", () => folderPage(COAST, { home: "phone-list", phone: true, sidebar: { back: "folder-deep-phone" } }));
  W.define("folder-deep-phone-menu", () => folderPage(COAST, { home: "phone-list", phone: true, crumbMenu: true, sidebar: { back: "folder-deep-phone" } }));
  W.define("phone-row-menu", () => page({ body: UI.list({ files: W.files.slice(0, 5), menuFor: "f1" }) }));

  const download = (toast) => page({ body: UI.list(), bottom: UI.toasts([toast]) });
  W.define("download", () => download({ text: "Downloading quarterly-report-q3.pdf… 41%", progress: 41 }));
  W.define("download-failed", () => download({ text: "Could not download quarterly-report-q3.pdf.", action: "Try again", error: true }));

  const results = [W.files[1], W.files[5]];
  const where = { f2: { folder: "Photos", excerpt: "…harbour at dusk…" }, f6: { folder: "My drive", excerpt: "…harbour berth…" } };
  const searchBar = (view) => ({ crumbs: [["Search results"]], place: "2 files match “harbour”", view, listGo: "search", gridGo: "search-grid", typeFilter: { files: results } });
  const searchPage = (options) => page({ header: { query: "harbour" }, sidebar: { view: "search" }, ...options });
  W.define("search", () => searchPage({ bar: searchBar("list"), body: UI.list({ files: results, folders: [], where }) }));
  W.define("search-grid", () => searchPage({ bar: searchBar("grid"), body: UI.grid({ files: results, folders: [], where }) }));
  W.define("search-empty", () => searchPage({ header: { query: "invoice" }, bar: { crumbs: [["Search results"]] }, body: UI.empty({ glyph: "search", text: "No files match “invoice”.", action: `<button class="btn small"${W.go("list")}>Clear search</button>` }) }));
  W.define("search-phone", () => searchPage({ header: { query: "harbour", searchOpen: true }, bar: searchBar("list"), body: UI.list({ files: results, folders: [], where }) }));

  const trashBar = (view = "list") => ({ crumbs: [["My drive", "list"], ["Trash"]], place: "Files in Trash are permanently deleted after 30 days.", actions: `<div class="drive-fab" role="group" aria-label="Trash actions"><button class="btn small danger"${W.go("empty-trash")}>Empty trash</button></div>`, view, listGo: "trash", gridGo: "trash-grid", typeFilter: { files: W.trashed } });
  const trashPage = (options) => page({ sidebar: { view: "trash" }, bar: trashBar(), ...options });
  const trashList = (options = {}) => UI.list({ files: W.trashed, folders: [], trash: true, ...options });
  for (const name of ["trash", "trash-phone"]) W.define(name, () => trashPage({ body: trashList() }));
  W.define("trash-grid", () => trashPage({ bar: trashBar("grid"), body: UI.grid({ files: W.trashed, folders: [], trash: true }) }));
  W.define("trash-grid-phone", () => trashPage({ bar: trashBar("grid"), body: UI.grid({ files: W.trashed, folders: [], trash: true }) }));
  W.define("trash-grid-menu", () => trashPage({ bar: trashBar("grid"), body: UI.grid({ files: W.trashed, folders: [], trash: true, menuFor: "t1" }) }));
  W.define("trash-selected", () => trashPage({ body: trashList({ selected: ["t1"] }), classes: "has-selection-bar", bottom: UI.selbar({ count: 1, trash: true }) }));
  W.define("trash-selected-phone", () => trashPage({ body: trashList({ selected: ["t1"] }), classes: "has-selection-bar", bottom: UI.selbar({ count: 1, trash: true }) }));
  W.define("trash-menu", () => trashPage({ body: trashList({ touch: true, menuFor: "t1" }) }));
  W.define("delete", () => trashPage({ body: trashList(), overlay: `<div class="modal-backdrop"><div class="modal ask-modal" role="alertdialog" aria-modal="true" aria-labelledby="delete-title" aria-describedby="delete-text">${UI.sheetGrab}<h2 id="delete-title">Delete old-draft.docx forever?</h2><p class="ask-message" id="delete-text">This file will be permanently deleted from 0G Storage, and any share links to it will stop working.</p><div class="modal-actions"><button class="btn"${W.go("trash")}>Cancel</button><button class="btn danger-solid"${W.go("trash")}>Delete forever</button></div></div></div>` }));
  W.define("empty-trash", () => trashPage({ body: trashList(), overlay: `<div class="modal-backdrop"><div class="modal ask-modal" role="alertdialog" aria-modal="true" aria-labelledby="empty-trash-title" aria-describedby="empty-trash-text">${UI.sheetGrab}<h2 id="empty-trash-title">Empty trash?</h2><p class="ask-message" id="empty-trash-text">All 3 files in Trash will be permanently deleted from 0G Storage, and any share links to them will stop working.</p><div class="modal-actions"><button class="btn"${W.go("trash")}>Cancel</button><button class="btn danger-solid"${W.go("trash-empty")}>Empty trash</button></div></div></div>` }));
  W.define("trash-empty", () => trashPage({ sidebar: { view: "trash", trash: 0 }, bar: { ...trashBar(), place: "", actions: "", view: null, typeFilter: false }, body: UI.empty({ glyph: "trash", text: "Deleted files stay here for 30 days." }) }));
  W.define("trash-drag", () => trashPage({ body: trashList() + `<div class="drop-overlay off">${UI.empty({ glyph: "blocked", text: "Open My drive or a folder to upload.", live: true })}</div>` }));

  const tagged = [["Contracts", [W.files[2], W.files[3]]], ["Photos", [W.files[1], W.files[5]]], ["No tag", [W.files[0], W.files[6]]]];
  UI.tagsBar = (suggest = {}) => ({ crumbs: [["Tags"]], actions: UI.suggestButton({ view: "tags", ...suggest }) + UI.newTagButton() });
  UI.tagGroups = () => {
    const one = UI.list({ files: [], folders: [] });
    const groups = tagged.map(([tag, files]) => `<tbody class="tag-group"><tr class="tag-group-row"><th colspan="2" scope="rowgroup"><h2>${tag}</h2></th><td class="col-wide"></td><td class="col-wide"></td><td></td></tr>${UI.list({ files, folders: [] }).match(/<tbody>([\s\S]*)<\/tbody>/)[1]}</tbody>`).join("");
    return one.replace("<tbody></tbody>", groups);
  };
  for (const name of ["tags", "tags-phone"]) W.define(name, () => page({ sidebar: { view: "tags" }, bar: UI.tagsBar(), body: UI.tagGroups() }));
})();
