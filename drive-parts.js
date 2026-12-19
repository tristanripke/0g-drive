(function () {
  const W = window.Web;

  W.files = [
    { id: "f1", name: "quarterly-report-q3.pdf", family: "pdf", size: "2.4 MB", date: "12/14/2026, 9:41:12 AM", root: "0x9c41e2…a7b310" },
    { id: "f2", name: "harbour-at-dusk.jpg", family: "image", picture: "dusk", size: "3.1 MB", date: "12/14/2026, 9:40:58 AM", root: "0x4f8a07…1c2d9e" },
    { id: "f3", name: "lease-agreement.docx", family: "doc", size: "184.0 KB", date: "12/13/2026, 4:12:30 PM", root: "0xb27d51…90fe44" },
    { id: "f4", name: "budget-2027.xlsx", family: "sheet", size: "96.5 KB", date: "12/13/2026, 4:11:02 PM", root: "0x31c6aa…5e8b07" },
    { id: "f5", name: "team-offsite.pptx", family: "slides", size: "12.8 MB", date: "12/12/2026, 11:05:47 AM", root: "0xe90b3d…4a61f2" },
    { id: "f6", name: "harbour-walk.jpg", family: "image", picture: "harbour", size: "2.7 MB", date: "12/12/2026, 10:58:20 AM", root: "0x07d2c8…b3e915" },
    { id: "f7", name: "notes.md", family: "text", size: "4.2 KB", date: "12/11/2026, 6:20:14 PM", root: "0x5aa1f9…02cd38" },
    { id: "f8", name: "site-backup.zip", family: "archive", size: "48.0 MB", date: "12/10/2026, 8:02:41 AM", root: "0xc3e0b6…71a4d5" },
  ];
  W.trashed = [
    { id: "t1", name: "old-draft.docx", family: "doc", size: "92.3 KB", date: "12/9/2026, 3:15:09 PM", root: "0x8b1f40…e2c7a9", note: "from Contracts · 27 days left", from: "from Contracts", goes: "in 27 days", left: "27 days left" },
    { id: "t2", name: "receipt-scan.jpg", family: "image", picture: "harbour", size: "1.2 MB", date: "11/20/2026, 1:44:51 PM", root: "0x2de95c…6f0b13", note: "deleted within a day", from: "", goes: "within a day", left: "1 day left" },
    { id: "t3", name: "interview.mp3", family: "audio", size: "7.6 MB", date: "12/2/2026, 10:30:27 AM", root: "0x6c07ad…d95e28", note: "12 days left", from: "", goes: "in 12 days", left: "12 days left" },
  ];
  W.folders = [
    ["Contracts", "2 files", "12/14/2026, 9:41:12 AM"],
    ["Photos", "1 folder · 14 files", "12/13/2026, 6:18:04 PM"],
    ["Taxes 2026", "6 files", "12/10/2026, 2:05:33 PM"],
  ];

  const action = (icon, label, title, screen, danger) =>
    `<button class="btn small${danger ? " danger" : ""}" title="${title}" aria-label="${label}"${W.go(screen)}>${W.icon(icon, "btn-ico")}</button>`;
  W.fileActions = (trash) =>
    trash
      ? action("restore", "Restore", "Restore", "toast") + action("close", "Delete forever", "Delete forever", null, true)
      : action("download", "Download", "Download") + action("share", "Share", "Share this file", "share") + action("move", "Move to…", "Move to…", "move") + action("rename", "Rename", "Rename", "rename") + action("trash", "Move to trash", "Move to trash", "toast", true);

  const treeActs = (name) =>
    `<span class="tree-acts"><button class="tree-act tree-rename" title="Rename ${name}" aria-label="Rename folder">${W.icon("rename")}</button><button class="tree-act tree-move" title="Move ${name}" aria-label="Move folder">${W.icon("move")}</button><button class="tree-act tree-remove" title="Move ${name} (and contents) to trash" aria-label="Trash folder">${W.icon("trash")}</button></span>`;
  const treeRow = ([name], current) =>
    `<div><div class="tree-row${current === name ? " selected" : ""}" style="padding-left: 20px"><button class="tree-caret${name === "Photos" ? "" : " spacer"}" aria-label="expand">${name === "Photos" ? W.icon("chevron", "ico tree-chevron") : ""}</button><button class="tree-label" title="${name}">${W.folderGlyph(false)}<span class="tree-name">${name}</span></button>${treeActs(name)}</div></div>`;
  const secOk = (text) => `<span class="sec-ok"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>${text}</span>`;
  const secOff = (text) => `<span class="sec-off">${text}</span>`;
  const section = (id, title, summary, folded, body) =>
    `<div class="sidebar-sec${folded ? " folded" : ""}" data-guide="${id}"><button class="sec-heading sec-fold" aria-expanded="${!folded}" aria-controls="sec-body-${id}"${W.go(folded ? "list" : "sections-folded")}><svg class="sec-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg><span class="sec-title">${title}</span>${folded && summary ? `<span class="sec-summary">${summary}</span>` : ""}</button><div class="sec-body" id="sec-body-${id}"${folded ? " hidden" : ""}>${body}</div></div>`;
  const row = (id, label, status, act, hint) => {
    const cls = ["sec-status", !label && "sec-wide", !act && "sec-span"].filter(Boolean).join(" ");
    return `<div class="sec-row" data-row="${id}">${label ? `<span class="sec-label" title="${hint}">${label}</span>` : ""}<span class="${cls}"${label ? "" : ` title="${hint}"`}>${status}</span>${act ? `<span class="sec-act">${act}</span>` : ""}</div>`;
  };

  W.sidebar = ({ view = "drive", current = "", stopped = false, folded = false, readOnly = false, open = false, empty, folders = W.folders, trash = W.trashed.length, balance = "$4.82", lasts = "about 3 weeks" } = {}) => {
    if (empty) return `<aside class="sidebar"><div class="sidebar-empty">${empty}</div></aside>`;
    const nav = `<nav class="nav"><button class="nav-item${view === "drive" && current === "" ? " active" : ""}"${W.go("list")}>${W.folderGlyph(false)}<span>My Drive</span></button>${folders.map((f) => treeRow(f, current)).join("")}<button class="nav-item${view === "categories" ? " active" : ""}">${W.icon("tag", "tree-folder-ico")}<span>Tags</span></button><button class="nav-item${view === "trash" ? " active" : ""}" data-guide="trash"${W.go("trash")}><svg class="tree-folder-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13M10 11v6M14 11v6"/></svg><span>Trash</span>${trash ? `<span class="nav-count">${trash}</span>` : ""}</button></nav>`;
    const storageHint = stopped ? "Your 0G Storage account has run out of funds. New uploads are paused until you add funds." : "Your 0G Storage account keeps your files and pays for the space they take. Add funds by card below, or on the testnet send 0G your account id.";
    const storage = readOnly
      ? ""
      : section("storage", "Storage", stopped ? secOff("Stopped") : secOk(`Active · ${balance}`), folded,
          `<div class="sec-grid">${row("storage", null, stopped ? secOff("Stopped · no_funds") : secOk("Active"), '<button class="sec-action" aria-label="Copy your 0G Storage account id" title="acct_01JF8M2Q7R5V9X3K">Copy account id</button>', storageHint)}${row("balance", "Balance", `<span class="sec-balance${stopped ? " low" : ""}"><strong>${stopped ? "$0.00" : balance}</strong>${stopped ? "" : `<span class="muted"> · lasts ${lasts} at today’s use</span>`}</span>`, null, "What your 0G Storage account has left to pay for your files’ space, as 0G last read it.")}${row("funds", "Funds", stopped ? secOff("Needed") : "", `<button class="sec-action"${W.go("add-funds")}>Add funds</button>`, "Add funds to your 0G Storage account by card.")}</div>`);
    const security = section("security", "Security", readOnly ? "" : secOff("Password not set"), folded,
      `<div class="sec-grid">${readOnly ? "" : row("recovery", "Recovery", secOk("On"), null, "Your drive key, locked to a wallet signature and kept with your drive on 0G") + row("password", "Password", secOff("Not set"), `<button class="sec-action" aria-label="Set recovery password"${W.go("password")}>Set</button>`, "Opens your drive read-only if you lose this wallet, after signing in with your email")}${row("key-file", "Key file", "", '<button class="sec-action" aria-label="Export key file">Export</button>', "A copy of your drive key to keep offline")}</div>`);
    const ai = section("on-device-ai", "On-device AI", secOff("Off"), folded,
      `<label class="sec-item sec-toggle"><input type="checkbox"><span>Smart search &amp; organize</span></label><div class="sec-item muted">Off — search matches file names only.</div>`);
    return `${open ? '<div class="nav-backdrop"></div>' : ""}<aside class="sidebar${open ? " open" : ""}">${nav}${storage}${security}${ai}</aside>`;
  };

  W.toolbar = ({ view = "drive", layout = "list", selected = 0, readOnly = false } = {}) => {
    const selBar = !selected
      ? ""
      : view === "trash"
        ? `<div class="sel-bar"><span class="sel-count">${selected} selected</span><button class="btn small"${W.go("toast")}>Restore selected</button><button class="btn small danger">Delete forever</button><button class="btn small"${W.go("trash")}>Clear</button></div>`
        : `<div class="sel-bar"><span class="sel-count">${selected} selected</span><button class="btn small"${W.go("move")}>Move to…</button><button class="btn small">${W.icon("tag")}Add tag</button><button class="btn small danger"${W.go("toast")}>Trash selected</button><button class="btn small"${W.go("list")}>Clear</button></div>`;
    const crumbs = `<nav class="breadcrumb"><button class="crumb"${W.go("list")}>My drive</button>${view === "trash" ? '<span class="crumb-sep">/ Trash</span>' : ""}</nav>`;
    const search = `<div class="searchbox"><svg class="searchbox-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M11 4a7 7 0 105.2 11.7L20 19.5M16.2 15.7A7 7 0 0011 4"/></svg><input type="search" placeholder="Search your drive" aria-label="Search your drive"></div>`;
    const grid = layout === "grid";
    return `<section class="toolbar">${search}${crumbs}<div class="toolbar-actions">${selBar}${view !== "trash" && !readOnly ? `<button class="btn small" data-guide="new-folder">${W.icon("folderPlus")}New folder</button>` : ""}${view === "trash" ? '<button class="btn small danger" data-go="trash-empty">Empty trash</button>' : ""}<button class="btn small" data-guide="sync"${W.go("toast-synced")}>${W.icon("sync")}Sync</button><div class="layout-toggle" role="group" aria-label="Layout"><button class="${grid ? "" : "active"}" title="List view" aria-pressed="${!grid}"${W.go(view === "trash" ? null : "list")}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg></button><button class="${grid ? "active" : ""}" title="Grid view" aria-pressed="${grid}"${W.go(view === "trash" ? null : "grid")}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/></svg></button></div></div></section>`;
  };

  W.dropzone = ({ view = "drive", over = false } = {}) =>
    `<section class="dropzone${over ? " over" : ""}${view === "trash" ? " disabled" : ""}"><label class="upload-label"${W.go(view === "trash" ? null : "uploading")}><input type="file" multiple><div class="dropzone-inner"><div class="dropzone-title">${view === "trash" ? "Trash view — switch to My drive to upload" : '<span class="dz-pointer">Drop files here or click to upload</span><span class="dz-touch">Tap to upload files</span>'}</div><div class="dropzone-sub">Per-file encryption · stored on 0G Storage</div></div></label></section>`;

  W.queue = (items) => {
    const active = items.filter((item) => item.state !== "done" && item.state !== "error").length;
    const state = (item) =>
      ({
        uploading: `${item.percent}%`,
        sealing: `${W.icon("clock")}sealing`,
        registering: `${W.icon("clock")}saving to your drive`,
        done: `${W.icon("check")}${item.message || "stored"}`,
        error: `${W.icon("alert")}${item.message || "failed"}`,
        queued: "queued",
      })[item.state];
    return `<section class="queue"><h2>Uploads <span class="count">${active} active</span>${active ? "" : `<button class="btn small"${W.go("list")}>clear</button>`}</h2>${items.map((item) => `<div class="queue-item q-${item.state}"><span class="q-name">${item.name}</span><span class="q-size">${item.size}</span><span class="q-state s-${item.state}">${state(item)}</span>${item.state === "uploading" && item.message ? `<span class="q-msg muted">${item.message}</span>` : ""}</div>`).join("")}</section>`;
  };

  const selectAll = (total, selected) => `<input type="checkbox" aria-label="select all"${selected && selected === total ? " checked" : ""}${selected && selected < total ? " data-indeterminate" : ""}>`;
  const fileRow = (file, selected, trash) =>
    `<tr class="${selected ? "row-selected" : ""}"><td class="td-check"><input type="checkbox" aria-label="select ${file.name}"${selected ? " checked" : ""}${W.go(selected || trash ? null : "selection")}></td><td class="fname">${W.thumb(file)}<span class="fname-text"><button class="fname-btn" title="Preview"${W.go(file.picture ? "preview" : null)}>${file.name}</button>${trash ? `<span class="muted"> (${file.note})</span>` : ""}<span class="fname-sub muted">${file.size} · ${file.date}</span></span></td><td class="col-wide">${file.size}</td><td class="col-wide">${file.date}</td><td class="col-wide"><span>${file.root}</span></td><td class="row-actions">${W.fileActions(trash)}</td></tr>`;
  const tile = (file, selected, trash) =>
    `<div class="tile${selected ? " tile-selected" : ""}"><button class="tile-media" title="${file.picture ? `Preview ${file.name}` : file.name}"${W.go(file.picture ? "preview" : null)}>${W.thumb(file, "tile-thumb")}</button><input type="checkbox" class="tile-check" aria-label="select ${file.name}"${selected ? " checked" : ""}><div class="tile-info"><span class="tile-name" title="${file.name}">${file.name}</span><span class="tile-meta muted">${file.size} · ${trash ? file.note : file.date}</span></div><div class="tile-actions">${W.fileActions(trash)}</div></div>`;
  const folderActions = () =>
    `<button class="btn small" title="Rename folder" aria-label="Rename folder">${W.icon("rename", "btn-ico")}</button><button class="btn small" title="Move folder" aria-label="Move folder">${W.icon("move", "btn-ico")}</button><button class="btn small danger" title="Move folder (and contents) to trash" aria-label="Trash folder">${W.icon("trash", "btn-ico")}</button>`;
  const folderOpen = ([name, meta]) => `<button class="folder-open" title="${name}">${W.folderGlyph(false)}<span class="folder-text"><span class="folder-name">${name}</span><span class="folder-meta muted">${meta}</span></span></button>`;

  W.filesSection = ({ view = "drive", layout = "list", files = W.files, folders = W.folders, selected = [], empty = false } = {}) => {
    const trash = view === "trash";
    const shownFiles = empty ? [] : files;
    const shownFolders = empty || trash ? [] : folders;
    const head = `<div class="files-head"><h2>${trash ? "Trash" : "My drive"} <span class="count">${shownFiles.length}</span></h2>${!trash && shownFiles.length ? '<label class="group-toggle"><input type="checkbox">Group by tag</label>' : ""}</div>`;
    const note = trash ? '<p class="trash-note muted">Files in trash are deleted forever after 30 days.</p>' : "";
    const folderBlock = !shownFolders.length
      ? ""
      : layout === "grid"
        ? `<div class="folder-grid" aria-label="Folders">${shownFolders.map((f) => `<div class="folder-tile">${folderOpen(f)}<div class="folder-acts">${folderActions()}</div></div>`).join("")}</div>`
        : `<div class="folder-list" aria-label="Folders">${shownFolders.map((f) => `<div class="folder-row">${folderOpen(f)}<div class="folder-acts row-actions">${folderActions()}</div></div>`).join("")}</div>`;
    let body;
    if (!shownFiles.length && !trash) {
      body = `<div class="hero">${W.heroIcon()}<h3>Your drive lives on 0G Storage</h3><p class="hero-sub">Encrypted per file · paid from your storage balance · restorable on any device with one signature</p><p class="hero-hint">Use the upload zone above to store your first file</p></div>`;
    } else if (!shownFiles.length) {
      body = '<p class="empty">Trash is empty.</p>';
    } else if (layout === "grid") {
      body = `<label class="grid-select-all">${selectAll(shownFiles.length, selected.length)}<span>Select all</span></label><div class="grid">${shownFiles.map((f) => tile(f, selected.includes(f.id), trash)).join("")}</div>`;
    } else {
      body = `<table><thead><tr><th class="th-check">${selectAll(shownFiles.length, selected.length)}</th><th>Name</th><th class="col-wide">Size</th><th class="col-wide">Uploaded</th><th class="col-wide">Root</th><th></th></tr></thead><tbody>${shownFiles.map((f) => fileRow(f, selected.includes(f.id), trash)).join("")}</tbody></table>`;
    }
    return `<section class="files">${head}${note}${folderBlock}${body}</section>`;
  };

  W.activity = (lines = []) =>
    `<section class="activity"><h2>Activity</h2>${lines.length ? `<ul>${lines.map(([time, text]) => `<li><span class="ts">${time}</span> ${text}</li>`).join("")}</ul>` : '<p class="empty">Nothing yet.</p>'}</section>`;
  W.firstDrive = { folders: [], trash: 0, balance: "$10.00", lasts: "about 6 weeks" };
  W.firstFiles = { files: W.files.slice(0, 4), folders: [] };
  W.activityLines = [
    ["9:41:15 AM", "quarterly-report-q3.pdf: in your drive"],
    ["9:41:02 AM", "harbour-at-dusk.jpg: in your drive"],
    ["9:38:44 AM", "Drive loaded from 0G Storage."],
  ];

  W.drivePage = ({ header = {}, banners = "", sidebar = {}, toolbar = {}, queue, files = {}, dropzone = {}, overlay = "", toast = "", activity = W.activityLines, progress } = {}) =>
    W.app({
      header: W.header({ drive: true, ...header }),
      banners,
      sidebar: W.sidebar(sidebar),
      content: `${W.toolbar(toolbar)}${queue ? W.queue(queue) : ""}${files.view === "trash" || header.readOnly ? (files.view === "trash" ? W.dropzone({ view: "trash" }) : "") : W.dropzone(dropzone)}${W.filesSection(files)}${W.activity(activity)}`,
      overlay,
      toast,
      progress,
    });
})();
