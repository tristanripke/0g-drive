(function () {
  const W = window.Web;
  const O = (window.WebOriginal = { screens: {} });
  O.define = (name, render) => { O.screens[name] = render; };

  O.heroIcon = () => `<svg class="hero-icon" viewBox="0 0 48 48" fill="none" aria-hidden="true"><defs><linearGradient id="og-grad" x1="0" y1="0" x2="48" y2="48"><stop offset="0" stop-color="#b75fff"/><stop offset="1" stop-color="#4932c4"/></linearGradient></defs><path d="M14 16a9 9 0 0 1 17.6-2.6A7.5 7.5 0 0 1 38 20.5c0 4.1-3.4 7.5-7.5 7.5H16a6.5 6.5 0 0 1-2-12.7z" fill="url(#og-grad)" opacity="0.16"/><path d="M14 16a9 9 0 0 1 17.6-2.6A7.5 7.5 0 0 1 38 20.5c0 4.1-3.4 7.5-7.5 7.5H16a6.5 6.5 0 0 1-2-12.7z" stroke="url(#og-grad)" stroke-width="1.8"/><path d="M18 24h12v9a3 3 0 0 1-3 3h-6a3 3 0 0 1-3-3z" fill="url(#og-grad)" opacity="0.9"/><path d="M21 28h6M21 31h6" stroke="#0a0a0c" stroke-width="1.2" stroke-linecap="round"/></svg>`;

  O.header = ({ wallet = true, menu = false, readOnly = false, connect, drive = false, navOpen = false } = {}) => {
    const dark = W.dark();
    const switchButton = `<button class="btn small ghost icon-only theme-switch${wallet && !readOnly ? " in-menu-on-phones" : ""}" aria-label="${dark ? "Switch to light theme" : "Switch to dark theme"}" title="${dark ? "Light theme" : "Dark theme"}">${W.icon(dark ? "sun" : "moon")}</button>`;
    const navToggle = drive ? `<button class="nav-toggle" aria-label="Folders and settings" aria-expanded="${navOpen}"${W.go(navOpen ? "phone-list" : "phone-menu")}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button>` : "";
    const walletMenu = menu
      ? `<div class="wallet-menu" role="menu"><div class="wallet-menu-balance">Wallet balance: 0.2500 0G</div><button role="menuitem" class="wallet-menu-theme">${W.icon(dark ? "sun" : "moon")}${dark ? "Light theme" : "Dark theme"}</button><button role="menuitem">Switch wallet or account</button><button role="menuitem" class="danger"${W.go("start")}>Disconnect</button></div>`
      : "";
    const right = readOnly
      ? `<span class="network-badge ro-badge" title="Opened with the recovery password, no wallet connected">read-only</span><button class="btn small" title="Close this drive (its key is not kept on this device)"${W.go("start")}>Exit</button>`
      : wallet
        ? `<span class="balance" title="0.25 0G"><span class="balance-label">Balance: </span>0.2500 0G</span><span class="address-wrap"><span class="address" title="0x5b2e8c4f07a1d93e6b20c7f1a84d5e3b9041d9a0">0x5b2e8c…41d9a0<button class="copy-btn" title="Copy address" aria-label="Copy wallet address"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg></button><button class="copy-btn wallet-menu-btn" title="Switch wallet or disconnect" aria-label="Wallet menu" aria-haspopup="menu" aria-expanded="${menu}"${W.go(menu ? "list" : "wallet-menu")}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button></span>${walletMenu}</span>`
        : `<button class="btn primary" data-guide="connect"${W.go(connect)}>Connect wallet</button>`;
    return `<header class="header"><div class="brand">${navToggle}${W.logo()}<span class="brand-name">Drive</span><span class="network-badge">0G Galileo Testnet · Storage V2</span></div><div class="header-right">${right}${switchButton}</div></header>`;
  };

  O.footer = () => `<footer class="footer">0GDrive · 0G Galileo Testnet (16602) · <a href="#" target="_blank" rel="noreferrer">Get testnet 0G</a></footer>`;
  O.fab = () => `<button class="assist-fab" aria-label="Ask the assistant" title="Ask about 0GDrive"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-6l-4 3.5V17H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z"/><path d="M9.5 9.2a2.5 2.5 0 1 1 3.3 2.4c-.5.2-.8.6-.8 1.1v.3M12 15.2v.1"/></svg><span>Ask</span></button>`;

  O.toast = ({ text, action, error }) =>
    `<div class="toast-slot" role="status" aria-live="polite"><div class="toast${error ? " error" : ""}">${error ? '<svg class="toast-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5v.01"/></svg>' : ""}<span class="toast-text">${W.esc(text)}</span>${action ? `<button class="toast-btn">${action}</button>` : ""}${error ? '<button class="toast-btn">Details</button>' : ""}<button class="toast-close" aria-label="Dismiss"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div></div>`;

  O.modal = (inner, className = "modal", label) =>
    `<div class="modal-backdrop"><div class="${className}" role="dialog"${label ? ` aria-label="${label}"` : ""}>${inner}</div></div>`;

  O.app = ({ header, banners = "", sidebar = "", content = "", overlay = "", toast = "", progress = false }) =>
    `<div class="app" data-surface><div class="progress-line${progress ? " on" : ""}" role="progressbar" aria-hidden="${!progress}"></div>${toast}${header}${banners}<main class="main"><div class="layout">${sidebar}<div class="content">${content}</div></div></main>${overlay}${O.fab()}${O.footer()}</div>`;

  const action = (icon, label, title, screen, danger) =>
    `<button class="btn small${danger ? " danger" : ""}" title="${title}" aria-label="${label}"${W.go(screen)}>${W.icon(icon, "btn-ico")}</button>`;
  O.fileActions = (trash) =>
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

  O.sidebar = ({ view = "drive", current = "", stopped = false, folded = false, readOnly = false, open = false, empty, folders = W.folders, trash = W.trashed.length, balance = "$4.82", lasts = "about 3 weeks" } = {}) => {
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
      `<label class="sec-item sec-toggle"><input type="checkbox"><span>Smart search &amp; organize</span></label><div class="sec-item muted">Off, search matches file names only.</div>`);
    return `${open ? '<div class="nav-backdrop"></div>' : ""}<aside class="sidebar${open ? " open" : ""}">${nav}${storage}${security}${ai}</aside>`;
  };

  O.toolbar = ({ view = "drive", layout = "list", selected = 0, readOnly = false } = {}) => {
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

  O.dropzone = ({ view = "drive", over = false } = {}) =>
    `<section class="dropzone${over ? " over" : ""}${view === "trash" ? " disabled" : ""}"><label class="upload-label"${W.go(view === "trash" ? null : "uploading")}><input type="file" multiple><div class="dropzone-inner"><div class="dropzone-title">${view === "trash" ? "Trash view, switch to My drive to upload" : '<span class="dz-pointer">Drop files here or click to upload</span><span class="dz-touch">Tap to upload files</span>'}</div><div class="dropzone-sub">Per-file encryption · stored on 0G Storage</div></div></label></section>`;

  O.queue = (items) => {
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
    `<tr class="${selected ? "row-selected" : ""}"><td class="td-check"><input type="checkbox" aria-label="select ${file.name}"${selected ? " checked" : ""}${W.go(selected || trash ? null : "selection")}></td><td class="fname">${W.thumb(file)}<span class="fname-text"><button class="fname-btn" title="Preview"${W.go(file.picture ? "preview" : null)}>${file.name}</button>${trash ? `<span class="muted"> (${file.note})</span>` : ""}<span class="fname-sub muted">${file.size} · ${file.date}</span></span></td><td class="col-wide">${file.size}</td><td class="col-wide">${file.date}</td><td class="col-wide"><span>${file.root}</span></td><td class="row-actions">${O.fileActions(trash)}</td></tr>`;
  const tile = (file, selected, trash) =>
    `<div class="tile${selected ? " tile-selected" : ""}"><button class="tile-media" title="${file.picture ? `Preview ${file.name}` : file.name}"${W.go(file.picture ? "preview" : null)}>${W.thumb(file, "tile-thumb")}</button><input type="checkbox" class="tile-check" aria-label="select ${file.name}"${selected ? " checked" : ""}><div class="tile-info"><span class="tile-name" title="${file.name}">${file.name}</span><span class="tile-meta muted">${file.size} · ${trash ? file.note : file.date}</span></div><div class="tile-actions">${O.fileActions(trash)}</div></div>`;
  const folderActions = () =>
    `<button class="btn small" title="Rename folder" aria-label="Rename folder">${W.icon("rename", "btn-ico")}</button><button class="btn small" title="Move folder" aria-label="Move folder">${W.icon("move", "btn-ico")}</button><button class="btn small danger" title="Move folder (and contents) to trash" aria-label="Trash folder">${W.icon("trash", "btn-ico")}</button>`;
  const folderOpen = ([name, meta]) => `<button class="folder-open" title="${name}">${W.folderGlyph(false)}<span class="folder-text"><span class="folder-name">${name}</span><span class="folder-meta muted">${meta}</span></span></button>`;

  O.filesSection = ({ view = "drive", layout = "list", files = W.files, folders = W.folders, selected = [], empty = false } = {}) => {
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
      body = `<div class="hero">${O.heroIcon()}<h3>Your drive lives on 0G Storage</h3><p class="hero-sub">Encrypted per file · paid from your storage balance · restorable on any device with one signature</p><p class="hero-hint">Use the upload zone above to store your first file</p></div>`;
    } else if (!shownFiles.length) {
      body = '<p class="empty">Trash is empty.</p>';
    } else if (layout === "grid") {
      body = `<label class="grid-select-all">${selectAll(shownFiles.length, selected.length)}<span>Select all</span></label><div class="grid">${shownFiles.map((f) => tile(f, selected.includes(f.id), trash)).join("")}</div>`;
    } else {
      body = `<table><thead><tr><th class="th-check">${selectAll(shownFiles.length, selected.length)}</th><th>Name</th><th class="col-wide">Size</th><th class="col-wide">Uploaded</th><th class="col-wide">Root</th><th></th></tr></thead><tbody>${shownFiles.map((f) => fileRow(f, selected.includes(f.id), trash)).join("")}</tbody></table>`;
    }
    return `<section class="files">${head}${note}${folderBlock}${body}</section>`;
  };

  O.activity = (lines = []) =>
    `<section class="activity"><h2>Activity</h2>${lines.length ? `<ul>${lines.map(([time, text]) => `<li><span class="ts">${time}</span> ${text}</li>`).join("")}</ul>` : '<p class="empty">Nothing yet.</p>'}</section>`;

  O.drivePage = ({ header = {}, banners = "", sidebar = {}, toolbar = {}, queue, files = {}, dropzone = {}, overlay = "", toast = "", activity = W.activityLines, progress } = {}) =>
    O.app({
      header: O.header({ drive: true, ...header }),
      banners,
      sidebar: O.sidebar(sidebar),
      content: `${O.toolbar(toolbar)}${queue ? O.queue(queue) : ""}${files.view === "trash" || header.readOnly ? (files.view === "trash" ? O.dropzone({ view: "trash" }) : "") : O.dropzone(dropzone)}${O.filesSection(files)}${O.activity(activity)}`,
      overlay,
      toast,
      progress,
    });
})();
