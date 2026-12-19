(function () {
  const W = window.Web;
  const recent = W.files.slice(0, 3);

  W.define("empty", () => W.drivePage({ sidebar: W.firstDrive, files: { empty: true, folders: [] }, activity: [["10:02:40 AM", "Drive created: recovery and share key (3 signatures)."]] }));
  W.define("uploading", () => W.drivePage({
    sidebar: W.firstDrive,
    queue: [
      { name: "quarterly-report-q3.pdf", size: "2.4 MB", state: "done", message: "in your drive" },
      { name: "harbour-at-dusk.jpg", size: "3.1 MB", state: "uploading", percent: 64, message: "storing segments…" },
      { name: "lease-agreement.docx", size: "184.0 KB", state: "registering" },
      { name: "budget-2027.xlsx", size: "96.5 KB", state: "queued" },
    ],
    files: { files: W.files.slice(0, 1), folders: [] },
    activity: [["10:05:12 AM", "quarterly-report-q3.pdf: in your drive"]],
    progress: true,
  }).replace('<section class="queue">', `<section class="queue"${W.go("list")}>`));
  W.define("duplicate", () => W.drivePage({
    files: {},
    overlay: `<div class="modal-backdrop"><form class="modal dup-modal" role="dialog" aria-label="Files with the same name"><h2>“notes.md” is already here</h2><p class="muted">Upload them under new names (edit them below), replace the files already here, or skip them.</p><ul class="dup-list"><li><label class="dup-from" for="dup-name-0">notes.md</label><input id="dup-name-0" class="key-input wide" aria-label="New name for notes.md" value="notes (1).md"></li></ul><p class="muted small-print">Replace moves the file already here to trash (you can restore it), in the same change.</p><div class="modal-actions"><button class="btn" type="button"${W.go("list")}>Cancel</button><button class="btn" type="button"${W.go("list")}>Skip</button><button class="btn" type="button"${W.go("uploading")}>Replace</button><button class="btn primary" type="submit"${W.go("uploading")}>Upload with these names</button></div></form></div>`,
  }));
  W.define("list", () => W.drivePage({ files: {} }));
  W.define("first-list", () => W.drivePage({ sidebar: W.firstDrive, files: W.firstFiles, activity: [["10:05:40 AM", "budget-2027.xlsx: in your drive"], ["10:05:12 AM", "quarterly-report-q3.pdf: in your drive"]] }));
  W.define("grid", () => W.drivePage({ toolbar: { layout: "grid" }, files: { layout: "grid" } }));
  W.define("selection", () => W.drivePage({ toolbar: { selected: 2 }, files: { selected: ["f3", "f4"] } }));
  W.define("phone-list", () => W.drivePage({ files: { files: recent.concat(W.files.slice(5, 7)) } }));
  W.define("phone-menu", () => W.drivePage({ header: { navOpen: true }, sidebar: { open: true }, files: {} }));

  W.define("trash", () => W.drivePage({ sidebar: { view: "trash" }, toolbar: { view: "trash" }, files: { view: "trash", files: W.trashed } }));
  W.define("trash-selected", () => W.drivePage({ sidebar: { view: "trash" }, toolbar: { view: "trash", selected: 1 }, files: { view: "trash", files: W.trashed, selected: ["t1"] } }));
  W.define("trash-empty", () => W.drivePage({ sidebar: { view: "trash" }, toolbar: { view: "trash" }, files: { view: "trash", files: [] } }).replace(/<span class="nav-count">\d+<\/span>/, ""));

  W.define("stopped", () => W.drivePage({
    banners: `<div class="banner warn stopped-banner" role="status">${W.icon("alert")}<div class="stopped-text"><strong>Your 0G Storage account has run out of funds.</strong> New uploads are paused until you add funds.</div><div class="banner-actions"><button class="btn primary"${W.go("add-funds")}>Add funds</button><button class="btn small" aria-label="Hide this notice" title="Hide"${W.go("list")}>${W.icon("close")}</button></div></div>`,
    sidebar: { stopped: true },
    files: {},
  }));
  W.define("sections-folded", () => W.drivePage({ sidebar: { folded: true }, files: {} }));
  W.define("wallet-menu", () => W.drivePage({ header: { menu: true }, files: {} }));
  W.define("read-only", () => W.drivePage({
    header: { readOnly: true },
    banners: `<div class="banner"><strong>Read-only.</strong> This drive was opened with its recovery password: you can browse, preview, download and share files, and delete them (to trash, then forever) so your account stops paying for them. Uploading or changing anything else needs the drive’s wallet. Export the key file from the sidebar to keep a copy of the drive key.<div class="banner-actions"><button class="btn danger">Delete everything…</button></div></div>`,
    sidebar: { readOnly: true },
    toolbar: { readOnly: true },
    files: {},
  }));
  W.define("toast", () => W.drivePage({ files: { files: W.files.filter((f) => f.id !== "f7") }, toast: W.toast({ text: "notes.md moved to trash", action: "Undo" }) }));
  W.define("toast-synced", () => W.drivePage({ files: {}, toast: W.toast({ text: "Your drive is up to date" }) }));
  W.define("toast-error", () => W.drivePage({ files: {}, toast: W.toast({ text: "Couldn’t move notes.md to trash. Please try again.", error: true }) }));
})();
