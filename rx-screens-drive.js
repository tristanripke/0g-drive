(function () {
  const W = window.Web;
  const RX = W.rx;
  const drive = { crumbs: [["My drive", "c-list"]], actions: RX.driveActions(), view: "list" };
  const grid = { ...drive, view: "grid" };
  const page = (options) => RX.page({ bar: drive, ...options });
  const first = { folders: [], trash: 0 };
  const firstPage = (options) => page({ sidebar: first, ...options });
  const emptyDrive = RX.emptyDrive;

  W.define("c-empty", () => firstPage({ bar: { ...drive, typeFilter: { files: [] } }, body: emptyDrive() }));
  const drop = () => `<div class="rx-drop">${RX.empty({ glyph: "upload", text: "Drop to upload to My drive", live: true })}</div>`;
  for (const name of ["c-drag", "c-drag-phone"]) W.define(name, () => firstPage({ bar: { ...drive, typeFilter: { files: [] } }, body: emptyDrive() + drop() }));
  const uploadRows = [
    { name: "quarterly-report-q3.pdf", state: "done" },
    { name: "harbour-at-dusk.jpg", state: "uploading", percent: 64, label: "storing segments · 64%", cancelGo: "c-upload-cancelled-one" },
    { name: "lease-agreement.docx", state: "queued", label: "encrypting…" },
    { name: "budget-2027.xlsx", state: "queued", label: "waiting for search models" },
  ];
  const oneCancelledRows = [
    { name: "quarterly-report-q3.pdf", state: "done" },
    { name: "harbour-at-dusk.jpg", state: "cancelled" },
    { name: "lease-agreement.docx", state: "uploading", percent: 18, label: "storing segments · 18%" },
    { name: "budget-2027.xlsx", state: "queued", label: "waiting for search models" },
  ];
  const allCancelledRows = [
    { name: "quarterly-report-q3.pdf", state: "done" },
    { name: "harbour-at-dusk.jpg", state: "cancelled" },
    { name: "lease-agreement.docx", state: "cancelled" },
    { name: "budget-2027.xlsx", state: "cancelled" },
  ];
  const running = (open) => RX.drawer({ head: "Uploading 2 of 4 · 41%", percent: 41, rows: uploadRows, open, toggle: open ? "c-uploading-closed" : "c-uploading" });
  const firstFiles = (count) => RX.list({ files: W.files.slice(0, count), folders: [] });
  const uploadPage = (open, drawer, overlay = "") => firstPage({ body: firstFiles(1), classes: open ? "rx-with-drawer rx-drawer-open" : "rx-with-drawer", bottom: drawer, overlay });
  for (const name of ["c-uploading", "c-uploading-phone"]) W.define(name, () => uploadPage(true, running(true)));
  for (const name of ["c-uploading-closed", "c-uploading-closed-phone"]) W.define(name, () => uploadPage(false, running(false)));
  for (const name of ["c-upload-cancelled-one", "c-upload-cancelled-one-phone"]) W.define(name, () => uploadPage(true, RX.drawer({ head: "Uploading 3 of 4 · 1 cancelled", percent: 52, rows: oneCancelledRows, toggle: "c-upload-cancelled-one" })));
  for (const name of ["c-upload-cancel-confirm", "c-upload-cancel-confirm-phone"]) W.define(name, () => uploadPage(true, running(true), RX.cancelUploadsDialog({ rows: uploadRows, back: "c-uploading" })));
  W.define("c-upload-cancel-confirm-closed", () => uploadPage(false, running(false), RX.cancelUploadsDialog({ rows: uploadRows, back: "c-uploading-closed" })));
  for (const name of ["c-upload-cancelled-all", "c-upload-cancelled-all-phone"]) W.define(name, () => uploadPage(true, RX.drawer({ head: "1 of 4 uploaded · 3 cancelled", rows: allCancelledRows, toggle: "c-upload-cancelled-all" })));
  W.define("c-first-list", () => firstPage({ bar: { ...drive, typeFilter: { files: W.files.slice(0, 4) } }, body: firstFiles(4) }));
  const failedRows = [
    { name: "quarterly-report-q3.pdf", state: "done" },
    { name: "harbour-at-dusk.jpg", state: "done" },
    { name: "lease-agreement.docx", state: "done" },
    { name: "site-backup.zip", state: "error", error: `Not enough funds in your 0G Storage account. <button class="link"${W.go("c-add-funds")}>Add funds</button>, then try uploading again.` },
  ];
  for (const name of ["c-upload-failed", "c-upload-failed-phone"]) W.define(name, () => page({
    body: RX.list(),
    sidebar: { attention: 1 },
    classes: "rx-with-drawer rx-drawer-open",
    bottom: RX.drawer({ head: "3 of 4 uploaded · 1 failed", rows: failedRows, toggle: "c-upload-failed" }),
  }));
  W.define("c-names-taken", () => page({ body: RX.list(), overlay: `<div class="modal-backdrop"><form class="modal" role="dialog" aria-modal="true" aria-labelledby="taken-title"><h2 id="taken-title">"budget-2027.xlsx" already exists</h2><div class="rx-field"><label class="rx-field-label" for="taken-name">New name</label><input class="key-input rx-text" id="taken-name" value="budget-2027 (1).xlsx"></div><p class="muted small-print">Replacing moves the existing file to Trash.</p><div class="modal-actions"><button class="btn" type="button"${W.go("c-list")}>Cancel</button><button class="btn" type="button"${W.go("c-list")}>Skip</button><button class="btn" type="button"${W.go("c-uploading")}>Replace</button><button class="btn primary" type="submit"${W.go("c-uploading")}>Keep both</button></div></form></div>` }));

  for (const name of ["c-list", "c-list-medium", "c-list-narrow"]) W.define(name, () => page({ body: RX.list() }));
  W.define("c-list-tip", () => page({ body: RX.list({ tip: { file: "f1", label: "Share" } }) }));
  W.define("c-menu", () => page({ body: RX.list({ touch: true, menuFor: "f1" }) }));
  W.define("c-menu-narrow", () => page({ body: RX.list({ menuFor: "f1" }) }));
  W.define("c-folder-menu", () => page({ body: RX.list({ touch: true, menuFor: "Contracts" }) }));
  W.define("c-grid", () => page({ bar: grid, body: RX.grid() }));
  W.define("c-grid-phone", () => page({ bar: grid, body: RX.grid({ files: W.files.slice(0, 4) }) }));
  W.define("c-grid-menu", () => page({ bar: grid, body: RX.grid({ menuFor: "f1" }) }));
  W.define("c-grid-folder-menu", () => page({ bar: grid, body: RX.grid({ menuFor: "Contracts" }) }));
  W.define("c-selection", () => page({ body: RX.list({ selected: ["f3", "f4"] }), classes: "rx-with-bar", bottom: RX.selbar({ count: 2 }) }));
  W.define("c-selection-narrow", () => page({ body: RX.list({ files: W.files.slice(0, 5), selected: ["f3", "f4"] }), classes: "rx-with-bar", bottom: RX.selbar({ count: 2 }) }));
  W.define("c-grid-selected", () => page({ bar: grid, body: RX.grid({ selected: ["f2", "f6"] }), classes: "rx-with-bar", bottom: RX.selbar({ count: 2 }) }));
  const busy = (files) => page({
    body: RX.list({ files, selected: ["f3", "f4"] }),
    classes: "rx-with-bar rx-with-drawer",
    bottom: RX.selbar({ count: 2 }) + running(false) + RX.toasts([{ text: "Moved notes.md to Contracts", action: "Undo" }]),
  });
  for (const name of ["c-busy-bottom", "c-busy-bottom-medium"]) W.define(name, () => busy(W.files));
  W.define("c-busy-bottom-phone", () => busy(W.files.slice(0, 5)));
  W.define("c-phone-list", () => page({ body: RX.list({ files: W.files.slice(0, 5) }) }));
  W.define("c-phone-menu", () => page({ header: { navOpen: true }, sidebar: { open: true }, body: RX.list({ files: W.files.slice(0, 5) }) }));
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
  RX.seedFolders = FOLDERS;
  const folderBar = (path, { home, phone, crumbMenu }) => {
    const screenOf = (sub) => (phone && RX.phoneFolderScreen(sub)) || RX.folderScreen(sub);
    const parts = path.split("/");
    const crumbs = parts.map((name, index) => [name, index < parts.length - 1 ? screenOf(parts.slice(0, index + 1).join("/")) : undefined]);
    return { crumbs: [["My drive", home], ...crumbs], crumbMenu, actions: RX.driveActions(), view: "list", typeFilter: { files: FOLDERS[path].files } };
  };
  const folderPage = (path, { home = "c-list", phone = false, crumbMenu = false, sidebar = {}, ...options } = {}) => page({
    sidebar: { folder: path, ...sidebar },
    bar: folderBar(path, { home, phone, crumbMenu }),
    body: RX.list({ files: FOLDERS[path].files, folders: FOLDERS[path].folders ?? [], parent: path }),
    ...options,
  });
  for (const path of Object.keys(FOLDERS)) W.define(RX.folderScreen(path), () => folderPage(path));
  W.define("c-phone-folder", () => folderPage("Photos", { home: "c-phone-list", phone: true, sidebar: { back: "c-phone-folder" } }));
  W.define("c-phone-folder-menu", () => folderPage("Photos", { home: "c-phone-list", phone: true, header: { navOpen: true }, sidebar: { open: true, back: "c-phone-folder" } }));
  const COAST = "Photos/2026/Trips/Coast";
  W.define("c-folder-deep-menu", () => folderPage(COAST, { crumbMenu: true }));
  W.define("c-folder-deep-phone", () => folderPage(COAST, { home: "c-phone-list", phone: true, sidebar: { back: "c-folder-deep-phone" } }));
  W.define("c-folder-deep-phone-menu", () => folderPage(COAST, { home: "c-phone-list", phone: true, crumbMenu: true, sidebar: { back: "c-folder-deep-phone" } }));
  W.define("c-phone-row-menu", () => page({ body: RX.list({ files: W.files.slice(0, 5), menuFor: "f1" }) }));

  const download = (toast) => page({ body: RX.list(), bottom: RX.toasts([toast]) });
  W.define("c-download", () => download({ text: "Downloading quarterly-report-q3.pdf… 41%", progress: 41 }));
  W.define("c-download-failed", () => download({ text: "Couldn’t download quarterly-report-q3.pdf.", action: "Try again", error: true }));

  const results = [W.files[1], W.files[5]];
  const where = { f2: { folder: "Photos", excerpt: "…harbour at dusk…" }, f6: { folder: "My drive", excerpt: "…harbour berth…" } };
  const searchBar = (view) => ({ crumbs: [["Search results"]], place: "2 files match “harbour”", view, listGo: "c-search", gridGo: "c-search-grid", typeFilter: { files: results } });
  const searchPage = (options) => page({ header: { query: "harbour" }, sidebar: { view: "search" }, ...options });
  W.define("c-search", () => searchPage({ bar: searchBar("list"), body: RX.list({ files: results, folders: [], where }) }));
  W.define("c-search-grid", () => searchPage({ bar: searchBar("grid"), body: RX.grid({ files: results, folders: [], where }) }));
  W.define("c-search-empty", () => searchPage({ header: { query: "invoice" }, bar: { crumbs: [["Search results"]] }, body: RX.empty({ glyph: "search", text: "No files match “invoice”.", action: `<button class="btn small"${W.go("c-list")}>Clear search</button>` }) }));
  W.define("c-search-phone", () => searchPage({ header: { query: "harbour", searchOpen: true }, bar: searchBar("list"), body: RX.list({ files: results, folders: [], where }) }));

  const trashBar = (view = "list") => ({ crumbs: [["My drive", "c-list"], ["Trash"]], place: "Files in trash are deleted forever after 30 days.", actions: `<div class="rx-fab" role="group" aria-label="Trash actions"><button class="btn small danger"${W.go("c-empty-trash")}>Empty trash</button></div>`, view, listGo: "c-trash", gridGo: "c-trash-grid", typeFilter: { files: W.trashed } });
  const trashPage = (options) => page({ sidebar: { view: "trash" }, bar: trashBar(), ...options });
  const trashList = (options = {}) => RX.list({ files: W.trashed, folders: [], trash: true, ...options });
  for (const name of ["c-trash", "c-trash-phone"]) W.define(name, () => trashPage({ body: trashList() }));
  W.define("c-trash-grid", () => trashPage({ bar: trashBar("grid"), body: RX.grid({ files: W.trashed, folders: [], trash: true }) }));
  W.define("c-trash-grid-phone", () => trashPage({ bar: trashBar("grid"), body: RX.grid({ files: W.trashed, folders: [], trash: true }) }));
  W.define("c-trash-grid-menu", () => trashPage({ bar: trashBar("grid"), body: RX.grid({ files: W.trashed, folders: [], trash: true, menuFor: "t1" }) }));
  W.define("c-trash-selected", () => trashPage({ body: trashList({ selected: ["t1"] }), classes: "rx-with-bar", bottom: RX.selbar({ count: 1, trash: true }) }));
  W.define("c-trash-selected-phone", () => trashPage({ body: trashList({ selected: ["t1"] }), classes: "rx-with-bar", bottom: RX.selbar({ count: 1, trash: true }) }));
  W.define("c-trash-menu", () => trashPage({ body: trashList({ touch: true, menuFor: "t1" }) }));
  W.define("c-delete", () => trashPage({ body: trashList(), overlay: `<div class="modal-backdrop"><div class="modal ask-modal" role="alertdialog" aria-modal="true" aria-labelledby="delete-title" aria-describedby="delete-text"><h2 id="delete-title">Delete old-draft.docx forever?</h2><p class="ask-message" id="delete-text">This file will be permanently removed from 0G Storage, and any share links to it will stop working.</p><div class="modal-actions"><button class="btn"${W.go("c-trash")}>Cancel</button><button class="btn danger-solid"${W.go("c-trash")}>Delete forever</button></div></div></div>` }));
  W.define("c-empty-trash", () => trashPage({ body: trashList(), overlay: `<div class="modal-backdrop"><div class="modal ask-modal" role="alertdialog" aria-modal="true" aria-labelledby="empty-trash-title" aria-describedby="empty-trash-text"><h2 id="empty-trash-title">Empty trash?</h2><p class="ask-message" id="empty-trash-text">All 3 files in Trash will be permanently removed from 0G Storage, and any share links to them will stop working.</p><div class="modal-actions"><button class="btn"${W.go("c-trash")}>Cancel</button><button class="btn danger-solid"${W.go("c-trash-empty")}>Empty trash</button></div></div></div>` }));
  W.define("c-trash-empty", () => trashPage({ sidebar: { view: "trash", trash: 0 }, bar: { ...trashBar(), place: "", actions: "", view: null, typeFilter: false }, body: RX.empty({ glyph: "trash", text: "Deleted files stay here for 30 days." }) }));
  W.define("c-trash-drag", () => trashPage({ body: trashList() + `<div class="rx-drop off">${RX.empty({ glyph: "blocked", text: "Switch to My drive or a folder to upload.", live: true })}</div>` }));

  const tagged = [["Contracts", [W.files[2], W.files[3]]], ["Photos", [W.files[1], W.files[5]]], ["No tag", [W.files[0], W.files[6]]]];
  W.define("c-tags", () => {
    const one = RX.list({ files: [], folders: [] });
    const groups = tagged.map(([tag, files]) => `<tbody class="rx-tag-group"><tr><th colspan="2" scope="rowgroup"><h2>${tag}</h2></th><td class="col-wide"></td><td class="col-wide"></td><td></td></tr>${RX.list({ files, folders: [] }).match(/<tbody>([\s\S]*)<\/tbody>/)[1]}</tbody>`).join("");
    return page({ sidebar: { view: "tags" }, bar: { crumbs: [["Tags"]] }, body: one.replace("<tbody></tbody>", groups) });
  });
})();
