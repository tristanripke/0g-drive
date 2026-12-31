(function () {
  const W = window.Web;
  const UI = W.ui;
  const drive = { crumbs: [["My drive", "list"]], actions: UI.driveActions(), view: "list", suggest: { view: "files" } };
  const firstDrive = { ...drive, suggest: null };
  const over = (overlay, options = {}) => UI.page({ bar: drive, body: UI.list(), overlay, ...options });
  const firstOver = (overlay, options = {}) => UI.page({ sidebar: { folders: [], trash: 0 }, bar: firstDrive, body: UI.list({ files: W.files.slice(0, 4), folders: [] }), overlay, ...options });
  const dialog = UI.dialog;
  const seg = (options, chosen, label, labelledBy = "") => `<div class="segmented" role="radiogroup"${labelledBy ? ` aria-labelledby="${labelledBy}"` : ` aria-label="${label}"`}>${options.map((option) => `<button role="radio" aria-checked="${option === chosen}" tabindex="${option === chosen ? 0 : -1}">${option}</button>`).join("")}</div>`;
  const ENDS = "12/18/2026, 9:52 AM";

  W.define("preview", () => over(dialog(`<div class="preview-head"><div class="preview-title"><span class="preview-name" title="harbour-at-dusk.jpg">harbour-at-dusk.jpg</span><span class="muted preview-meta" title="root 0x4f8a07…1c2d9e">3.1 MB · 12/14/2026 · root 0x4f8a07…1c2d9e</span></div><div class="preview-actions"><button class="btn small" aria-label="Download" title="Download"${W.go("download")}>${UI.icon("download")}<span class="label">Download</span></button><button class="btn small" aria-label="Share" title="Share"${W.go("share")}>${UI.icon("share")}<span class="label">Share</span></button><button class="btn small icon-only" aria-label="Close preview" title="Close preview"${W.go("list")}>${W.icon("close")}</button></div></div><div class="preview-body"><img class="preview-media" src="${W.pictures.dusk}" alt="harbour-at-dusk.jpg" width="800" height="600"></div>`, "harbour-at-dusk.jpg", "modal preview-modal")));

  const shareBody = `<div class="banner warn">${W.icon("alert")}<span>Anyone with this link can download the file.</span></div><div class="field-row"><span class="field-label" id="expires-label">Expires</span>${seg(["1 day", "3 days", "7 days"], "1 day", "Expires", "expires-label")}<small>Expires on ${ENDS}. This cannot be changed after the link is created.</small></div><p class="small-print">Your account pays for downloads made through this link.</p>`;
  W.define("share", () => over(dialog(`<h2>Create a link to quarterly-report-q3.pdf</h2>${shareBody}<div class="modal-actions"><button class="btn"${W.go("list")}>Cancel</button><button class="btn primary"${W.go("share-done")}>Create link</button></div>`, "Create a link", "modal share-view")));
  W.define("share-done", () => firstOver(dialog(`<h2>Link to quarterly-report-q3.pdf</h2><div class="share-link-box"><input class="key-input wide mono" readonly aria-label="Link" value="https://drive.example.com/#s=Q8xT2v-mN4pL7cR1…"></div><p class="small-print">Expires on ${ENDS}.</p><div class="modal-actions"><button class="btn tray-close"${W.go("first-list")}>Done</button><button class="btn primary"${W.go("share-copied")}>${UI.icons.copy}Copy link and close</button></div>`, "Link to quarterly-report-q3.pdf", "modal share-view")));
  W.define("share-copied", () => UI.page({ sidebar: { folders: [], trash: 0 }, bar: firstDrive, body: UI.list({ files: W.files.slice(0, 4), folders: [] }), bottom: UI.toasts([{ text: "Link copied" }]) }));

  const shareView = ({ name = "quarterly-report-q3.pdf", until = `Expires on ${ENDS}`, button = "Download file", busy = false, off = false, message = "" } = {}) =>
    `<div class="app standalone-view" data-surface>${UI.header({ search: false, drive: false, ask: false, pills: [], extra: `<button class="btn small"${W.go("start")}>Open my drive</button>` })}<main class="main start-stage"><section class="start-card shared-card" aria-labelledby="shared-title"><span class="shared-icon">${W.fileIcon({ name, family: "pdf" }, true)}</span><h1 id="shared-title" title="${name}">${name}</h1><p class="field-reason shared-facts">2.4 MB · PDF</p><p class="shared-until">${until}</p><div class="shared-action"><button class="btn primary"${busy || off ? " disabled" : ""}${message ? ' aria-describedby="shared-message"' : ""}${W.go(busy || off ? null : "share-loading")}>${button}</button><div class="inline-error" aria-live="polite">${message ? `<p class="error-text" id="shared-message" role="alert">${W.icon("alert")}${message}</p>` : ""}</div></div><p class="card-foot">Files are decrypted in your browser.</p></section></main></div>`;
  const ended = () => shareView({ until: `Expired on ${ENDS}`, off: true, message: "Ask the sender for a new link." });
  const old = () => shareView({ until: "This link no longer works.", off: true, message: "Ask the sender for a new link." });
  const unread = () => shareView({ button: "Try again", message: "Could not load this file right now." });
  for (const name of ["share-view", "share-view-phone"]) W.define(name, () => shareView());
  W.define("share-loading", () => shareView({ button: "Downloading…", busy: true }));
  for (const name of ["share-ended", "share-ended-phone"]) W.define(name, ended);
  for (const name of ["share-old", "share-old-phone"]) W.define(name, old);
  for (const name of ["share-unread", "share-unread-phone"]) W.define(name, unread);
  for (const name of ["share-view-long", "share-view-long-phone"]) W.define(name, () => shareView({ name: "minutes-of-the-annual-general-meeting-of-the-harbour-district-residents-association-with-all-appendices-and-the-revised-budget-2027-final.pdf" }));

  const rename = (error) => over(`<div class="modal-backdrop"><form class="modal rename-modal" role="dialog" aria-modal="true" aria-labelledby="rename-title">${UI.sheetGrab}<h2 id="rename-title">Rename file</h2><label class="sr-only" for="rename-name">New name</label><input class="key-input wide item-text" id="rename-name" value="${error ? "budget/2027.xlsx" : "budget-2027.xlsx"}"${error ? ' aria-invalid="true" aria-describedby="rename-error"' : ""}><div class="inline-error" aria-live="polite">${error ? `<p class="error-text" id="rename-error" role="alert">${W.icon("alert")}The name cannot contain “/”.</p>` : ""}</div><p class="muted small-print">Existing share links keep the old name.</p><div class="modal-actions"><button class="btn" type="button"${W.go("list")}>Cancel</button><button class="btn primary" type="submit"${error ? " disabled" : W.go("renamed")}>Rename</button></div></form></div>`);
  W.define("rename-ok", () => rename(false));
  W.define("rename", () => rename(true));
  W.define("renamed", () => UI.page({ bar: drive, body: UI.list({ files: W.files.map((file) => (file.id === "f4" ? { ...file, name: "budget-2027-final.xlsx" } : file)) }), bottom: UI.toasts([{ text: "Renamed to budget-2027-final.xlsx", action: "Undo" }]) }));
  W.define("rename-folder", () => over(`<div class="modal-backdrop"><form class="modal rename-modal" role="dialog" aria-modal="true" aria-labelledby="rename-folder-title">${UI.sheetGrab}<h2 id="rename-folder-title">Rename folder</h2><label class="sr-only" for="rename-folder-name">New name</label><input class="key-input wide item-text" id="rename-folder-name" value="Contracts"><div class="inline-error" aria-live="polite"></div><div class="modal-actions"><button class="btn" type="button"${W.go("list")}>Cancel</button><button class="btn primary" type="submit"${W.go("list")}>Rename</button></div></form></div>`));
  const withoutContracts = W.folders.filter(([name]) => name !== "Contracts");
  W.define("folder-trash", () => over(`<div class="modal-backdrop"><div class="modal ask-modal" role="alertdialog" aria-modal="true" aria-labelledby="folder-trash-title" aria-describedby="folder-trash-text">${UI.sheetGrab}<h2 id="folder-trash-title">Move Contracts and its 2 files to trash?</h2><p class="ask-message" id="folder-trash-text">The 2 files move to Trash and stay there for 30 days.</p><div class="modal-actions"><button class="btn"${W.go("list")}>Cancel</button><button class="btn danger-solid"${W.go("folder-trashed")}>Move to trash</button></div></div></div>`));
  W.define("folder-trashed", () => UI.page({ sidebar: { folders: withoutContracts, trash: W.trashed.length + 2 }, bar: drive, body: UI.list({ folders: withoutContracts }), bottom: UI.toasts([{ text: "Moved Contracts to trash" }]) }));
  const newFolder = ({ name = "", taken = false } = {}) => over(`<div class="modal-backdrop"><form class="modal new-folder-modal" role="dialog" aria-modal="true" aria-labelledby="new-folder-title" data-name-scope>${UI.sheetGrab}<h2 id="new-folder-title">New folder</h2><label class="sr-only" for="new-folder-name">Folder name</label><input class="key-input wide item-text" id="new-folder-name" placeholder="Folder name" value="${name}" maxlength="300" autocomplete="off" spellcheck="false" data-creates="new-folder-done"${taken ? ' aria-invalid="true" aria-describedby="new-folder-error"' : ""}><div class="inline-error" aria-live="polite">${taken ? `<p class="error-text" id="new-folder-error" role="alert">${W.icon("alert")}A folder named “${name}” already exists here.</p>` : ""}</div><div class="modal-actions"><button class="btn" type="button"${W.go("list")}>Cancel</button><button class="btn primary" type="submit" data-create${name && !taken ? W.go("new-folder-done") : " disabled"}>Create</button></div></form></div>`);
  W.define("new-folder", () => newFolder());
  W.define("new-folder-taken", () => newFolder({ name: "Contracts", taken: true }));
  const withLeases = [W.folders[0], ["Leases", "0 files", "12/18/2026, 10:02:00 AM"], ...W.folders.slice(1)];
  W.define("new-folder-done", () => UI.page({ sidebar: { folders: withLeases }, bar: drive, body: `${UI.list({ folders: withLeases })}<span hidden data-announce="Folder Leases created."></span>` }));
  W.define("move", () => over(UI.moveDialog()));
  W.define("move-new", () => over(UI.moveDialog({ naming: "" })));
  W.define("move-new-taken", () => over(UI.moveDialog({ into: "Photos", naming: "2026" })));
  W.define("move-added", () => over(UI.moveDialog({ into: "Contracts/Leases", added: ["Contracts/Leases"] })));
  const moved = (folder) => UI.page({ bar: drive, body: UI.list({ files: W.files.filter((file) => file.id !== "f3") }), bottom: UI.toasts([{ text: `Moved lease-agreement.docx to ${folder}`, action: "Undo" }]) });
  W.define("moved", (shown) => moved(shown?.folder ?? "Contracts"));
  W.define("moved-new", (shown) => moved(shown?.folder ?? "Leases"));
  W.define("add-tag", () => UI.page({
    bar: drive,
    body: UI.list({ selected: ["f3", "f4"] }),
    classes: "has-selection-bar",
    bottom: UI.selbar({ count: 2 }),
    overlay: `<div class="modal-backdrop"><div class="tag-dialog" role="dialog" aria-modal="true" aria-labelledby="tag-title">${UI.sheetGrab}<h2 id="tag-title">Tag 2 files</h2><label class="searchbox tag-search">${UI.icons.search}<input id="tag-picker-q" type="text" role="combobox" aria-expanded="true" aria-controls="tag-list" aria-autocomplete="list" aria-label="Tag name" placeholder="Find or create a tag" maxlength="40" autocomplete="off" spellcheck="false" value=""></label><div class="tag-list" id="tag-list" role="listbox" tabindex="-1" aria-multiselectable="true" aria-labelledby="tag-title">${UI.tagListHtml()}</div><div class="modal-actions"><button type="button" class="btn"${W.go("selection")}>Cancel</button><button type="button" class="btn primary" id="tag-picker-apply" disabled${W.go("tagged")}>Apply</button></div></div></div>`,
  }));
  W.define("tagged", () => UI.page({ bar: drive, body: UI.list(), bottom: UI.toasts([{ text: "Tagged 2 files with Contracts" }]) }));
  const trashBar = { crumbs: [["My drive", "list"], ["Trash"]], place: "Files in Trash are permanently deleted after 30 days.", actions: `<div class="drive-fab" role="group" aria-label="Trash actions"><button class="btn small danger"${W.go("empty-trash")}>Empty trash</button></div>`, view: "list", listGo: "trash", gridGo: "trash-grid", typeFilter: { files: W.trashed.filter((file) => file.id !== "t1") } };
  W.define("restored", () => UI.page({ sidebar: { view: "trash", trash: W.trashed.length - 1 }, bar: trashBar, body: UI.list({ files: W.trashed.filter((file) => file.id !== "t1"), folders: [], trash: true }), bottom: UI.toasts([{ text: "Restored old-draft.docx" }]) }));

  const funds = (target) => `<div class="account-funds"><div class="funds-balance" role="status"><span class="muted">Account ID</span><span><code>acct-4f8a…1c2d</code> <button class="btn small" type="button"${W.go("copied")}>${UI.icons.copy}Copy</button></span></div><div class="funds-balance" role="status"><span class="muted">Balance</span><span><strong>$4.82</strong><span class="muted"> · about 3 weeks left at current usage</span></span></div><form class="banner-actions funds-form"><label class="funds-amount"><span aria-hidden="true">$</span><input class="key-input item-text" inputmode="decimal" aria-label="Amount in US dollars" value="25"></label><button class="btn primary" type="submit"${W.go(target)}>Pay by card</button></form><p class="muted small-print">Card payments are processed by 0G Pay and Stripe. On testnet, copy your Account ID above to request funds from 0G.</p></div>`;
  W.define("add-funds", () => over(dialog(`<h2>Add funds</h2>${funds("settings")}<div class="modal-actions"><button class="btn tray-close" type="button"${W.go("settings")}>Close</button></div>`, "Add funds", "modal funds-modal")));

  const pills = { readOnly: { text: "Read and delete", icon: "wallet", tone: "warn", go: "read-only" }, paused: { text: "Uploads paused", icon: "paused", tone: "warn", go: "stopped" }, low: { text: "Low balance", icon: "alert", tone: "warn", go: "low" }, testnet: { text: "Testnet" } };
  const notice = (text, action, closeTo) => `<div class="standing-notice warn" role="status">${W.icon("alert")}<p id="state-notice">${text}</p>${action ? `<span class="standing-notice-action">${action}</span>` : ""}<button class="btn small ghost icon-only standing-notice-close" aria-label="Hide this notice" title="Hide this notice"${W.go(closeTo)}>${W.icon("close")}</button></div>`;
  const upOff = (described) => UI.driveActions(`<button class="btn small is-disabled upload-target" aria-disabled="true" aria-describedby="${described}" aria-label="Upload">${UI.icons.upload}<span class="label">Upload</span></button>`);
  const readOnlySidebar = { create: false, settings: "settings-read-only" };
  const readOnly = () => UI.page({ header: { pills: [pills.readOnly, pills.testnet] }, notice: notice("Opened with a recovery password. Connect your wallet to upload or edit files.", `<button class="btn small"${W.go("start")}>Connect wallet</button>`, "read-only-closed"), sidebar: readOnlySidebar, bar: { ...drive, suggest: null, actions: "" }, body: UI.list({ readOnly: true }) });
  const readOnlyClosed = () => UI.page({ header: { pills: [pills.readOnly, pills.testnet] }, sidebar: readOnlySidebar, bar: { ...drive, suggest: null, place: "Connect your wallet to upload or edit files.", actions: "" }, body: UI.list({ readOnly: true }) });
  const stopped = () => UI.page({ header: { pills: [pills.paused, pills.testnet] }, notice: notice("Your 0G Storage account has run out of funds.", `<button class="btn primary small"${W.go("add-funds")}>Add funds</button>`, "stopped-closed"), sidebar: { uploadOff: "state-notice" }, bar: { ...drive, actions: upOff("state-notice") }, body: UI.list() });
  const stoppedClosed = () => UI.page({ header: { pills: [pills.paused, pills.testnet] }, sidebar: { uploadOff: "upload-off" }, bar: { ...drive, place: "Add funds to upload.", placeId: "upload-off", actions: upOff("upload-off") }, body: UI.list() });
  const low = () => UI.page({ header: { pills: [pills.low, pills.testnet] }, notice: notice("Your balance will last about 3 days at current usage.", `<button class="btn small"${W.go("add-funds")}>Add funds</button>`, "low-closed"), body: UI.list(), bar: drive });
  for (const [name, render] of [["read-only", readOnly], ["read-only-closed", readOnlyClosed], ["stopped", stopped], ["stopped-closed", stoppedClosed], ["low", low]]) {
    W.define(name, render);
    W.define(`${name}-phone`, render);
  }
  W.define("low-closed", () => UI.page({ header: { pills: [pills.low, pills.testnet] }, body: UI.list(), bar: drive }));
  W.define("stopped-budget", () => UI.page({ header: { pills: [pills.paused, pills.testnet] }, notice: notice("Your 0G Storage account reached its spending limit until 12/20/2026, 9:00 AM. Uploads resume when the limit resets or the account owner raises it.", "", "stopped-closed"), sidebar: { uploadOff: "state-notice" }, bar: { ...drive, actions: upOff("state-notice") }, body: UI.list() }));

  UI.activityToday = { day: "Today", date: "2026-12-17" };
  const yesterday = { day: "Yesterday", date: "2026-12-16" };
  const earlier = { day: "12/15/2026", date: "2026-12-15" };
  const entries = [
    { ...UI.activityToday, icon: "alert", failed: true, text: "<b>site-backup.zip</b> failed to upload: not enough funds in your 0G Storage account.", more: `<button class="link"${W.go("add-funds")}>Add funds</button>, then try uploading again.`, time: "10:06 AM" },
    { ...UI.activityToday, icon: "check", text: "<b>quarterly-report-q3.pdf</b> uploaded to My drive.", time: "10:05 AM" },
    { ...UI.activityToday, icon: "share", text: `Share link created for <b>quarterly-report-q3.pdf</b>. Expires on ${ENDS}.`, time: "9:52 AM" },
    { ...UI.activityToday, icon: "move", text: "<b>notes.md</b> moved to Contracts.", time: "9:47 AM" },
    { ...UI.activityToday, icon: "sync", text: "Synced changes from another device.", time: "9:40 AM" },
    { ...yesterday, icon: "check", text: "<b>lease-agreement.docx</b> uploaded to Contracts.", time: "4:12 PM" },
    { ...yesterday, icon: "rename", text: "Renamed <b>draft-budget.xlsx</b> to <b>budget-2027.xlsx</b>.", time: "4:08 PM" },
    { ...yesterday, icon: "folderPlus", text: "Created folder <b>Taxes 2026</b>.", time: "2:05 PM" },
    { ...yesterday, icon: "trash", text: "<b>old-draft.docx</b> moved to trash.", time: "11:30 AM" },
    { ...earlier, icon: "restore", text: "Restored <b>team-offsite.pptx</b> from Trash.", time: "3:20 PM" },
    { ...earlier, icon: "share", text: "Share link created for <b>harbour-at-dusk.jpg</b>. Expires on 12/22/2026, 10:58 AM.", time: "10:58 AM" },
    { ...earlier, icon: "tag", text: "Tagged 2 files with Contracts.", time: "9:15 AM" },
  ];
  UI.seedActivity = entries;
  const activityBar = (failed) => ({ crumbs: [["Activity"]], place: "Checked at 9:41 AM", actions: `${failed ? UI.check("Failures only", { text: "Failures only" }) : ""}<button class="btn small">${W.icon("sync")}Check now</button>` });
  for (const name of ["activity", "activity-phone"]) W.define(name, () => UI.page({ sidebar: { view: "activity", attention: 1 }, bar: activityBar(true), body: UI.activity(entries) }));
  W.define("activity-empty", () => UI.page({ sidebar: { view: "activity" }, bar: activityBar(false), body: UI.empty({ glyph: "activity", text: "Uploads, moves and links show here." }) }));

  const ok = (text) => `<span class="sec-ok"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>${text}</span>`;
  const row = (label, value, act = "") => `<div class="file-row-item${act ? "" : " row-no-act"}"><div class="row-info"><dt>${label}</dt>${value !== "" ? `<dd>${value}</dd>` : ""}</div>${act ? `<dd class="row-icon-btn">${act}</dd>` : '<dd class="row-icon-btn"></dd>'}</div>`;
  const labelPair = (wide, phone) => `<span class="wide-label">${wide}</span><span class="phone-label">${phone}</span>`;
  const section = (id, title, intro, rows, target) => `<section class="list-section${target === id ? " target" : ""}" id="${id}" aria-labelledby="s-${id}"><h2 id="s-${id}">${title}</h2>${intro ? `<p>${intro}</p>` : ""}<dl class="file-rows">${rows.join("")}</dl></section>`;
  const appearance = () => section("appearance", "Appearance", "", [
    row("Theme", "", seg(["Dark", "Light"], W.dark() ? "Dark" : "Light", "Theme")),
    row("Language", "", UI.select({ label: "Language", value: "English", options: ["English"] })),
  ]);
  const network = (target) => section("network", "Network", "", [row("Chain", "0G Galileo Testnet (16602) · Storage V2", '<a class="btn small" href="#" target="_blank" rel="noreferrer">Get testnet 0G</a>')], target);
  const settings = (target, email = "ana@example.com") => `<div class="settings-view">
    ${section("account", "Account and funds", "", [
      row("Account", `${ok("Active")} · ${email}`, `<button class="btn small"${W.go("copied")}>${labelPair("Copy Account ID", "Copy ID")}</button>`),
      row("Balance", `<strong>$4.82</strong> <span class="muted">· about 3 weeks left<span class="wide-label"> at current usage</span></span>`, `<button class="btn small primary"${W.go("add-funds")}>Add funds</button>`),
      row("Wallet", `<span class="wallet-field-val"><span class="wallet-field-addr"><code title="0x5b2e8c7d19a4f03b6e21c58d7a90b4e3f141d9a0">0x5b2e8c…41d9a0</code>${UI.tipButton({ icon: "copy", label: "Copy wallet address", go: "copied-wallet" }).replace("data-tip=", 'title="Copy wallet address" data-tip=')}</span><span class="muted wallet-field-bal">· 0.2500 0G</span></span>`, `<button class="btn small" aria-label="Switch wallet or account"${W.go("wallet-picker")}>${labelPair("Switch wallet or account", "Switch")}</button>`),
      row("Session", "This browser", `<button class="btn small danger"${W.go("start")}>Disconnect</button>`),
    ], target)}
    ${section("security", "Security and recovery", "", [
      row("Recovery", `${ok("On")} <span class="muted">· Unlocks this drive on new devices with your wallet.</span>`),
      row("Password", 'Not set <span class="muted">· Lets you open your drive with read and delete access if you lose your wallet.</span>', `<button class="btn small"${W.go("password")}>Set</button>`),
      row("Key file", '<span class="muted">Anyone with this file can read all your files. Store it offline.</span>', '<button class="btn small">Export</button>'),
    ])}
    ${section("search", "Search and on-device AI", "", [`<div class="file-row-item row-toggle"><div class="row-info"><dt>${UI.check("Smart search and organize", { text: "Smart search and organize", checked: true })}</dt><dd class="muted">When off, search matches file names only. When on, downloads about 250 MB of models once and runs them on this device.</dd></div></div>`])}
    ${appearance()}
    ${network(target)}
  </div>`;
  const settingsPage = (body, options = {}) => UI.page({ sidebar: { view: "settings" }, bar: { crumbs: [["Settings"]] }, body, ...options });
  for (const name of ["settings", "settings-800"]) W.define(name, () => settingsPage(settings()));
  W.define("settings-network", () => settingsPage(settings("network")));
  for (const name of ["settings-phone", "settings-phone-320"]) W.define(name, () => settingsPage(settings(null, "ana.maria.rodrigues-fernandes@example.com")));
  W.define("copied", () => settingsPage(settings(), { bottom: UI.toasts([{ text: "Account ID copied" }]) }));
  W.define("copied-wallet", () => settingsPage(settings(), { bottom: UI.toasts([{ text: "Wallet address copied" }]) }));
  W.define("settings-read-only", () => settingsPage(`<div class="settings-view">${section("account", "Account and funds", "", [
    row("Account", `${ok("Active")} · ana@example.com`, `<button class="btn small"${W.go("copied")}>${labelPair("Copy Account ID", "Copy ID")}</button>`),
    row("This drive", '<span class="muted">Closes this drive view. Its key is not stored on this device.</span>', `<button class="btn small"${W.go("start")}>Close this drive</button>`),
    row("Delete everything", '<span class="muted">Permanently deletes all files in this account and stops storage charges. This cannot be undone.</span>', `<button class="btn small danger"${W.go("lost-delete")}>Delete everything…</button>`),
  ])}${section("security", "Security and recovery", "", [row("Key file", '<span class="muted">Anyone with this file can read all your files. Store it offline.</span>', '<button class="btn small">Export</button>')])}${section("search", "Search and on-device AI", "", [`<div class="file-row-item row-toggle"><div class="row-info"><dt>${UI.check("Smart search and organize", { text: "Smart search and organize" })}</dt><dd class="muted">When off, search matches file names only. When on, downloads about 250 MB of models once and runs them on this device.</dd></div></div>`])}${appearance()}${network()}</div>`, { header: { pills: [pills.readOnly, pills.testnet] }, sidebar: { ...readOnlySidebar, view: "settings" } }));
  W.define("password", () => settingsPage(settings(), { overlay: `<div class="modal-backdrop"><form class="modal" role="dialog" aria-modal="true" aria-labelledby="pw-title">${UI.sheetGrab}<h2 id="pw-title">Set a recovery password</h2><p class="muted">Use a recovery password to open your drive with read and delete access if you lose your wallet. Choose several unrelated words, because this password cannot be reset.</p><div class="form-field"><label class="form-field-label" for="pw-new">New password (at least 12 characters)</label><input class="key-input wide item-text" id="pw-new" type="password"></div><div class="form-field"><label class="form-field-label" for="pw-again">Confirm password</label><input class="key-input wide item-text" id="pw-again" type="password"></div><div class="modal-actions"><button class="btn" type="button"${W.go("settings")}>Cancel</button><button class="btn primary" type="submit" disabled>Set password</button></div></form></div>` }));

  W.define("toast", () => UI.page({ bar: drive, body: UI.list({ files: W.files.filter((file) => file.id !== "f7") }), bottom: UI.toasts([{ text: "Moved notes.md to trash", action: "Undo" }]) }));
  W.define("ask-setup", () => UI.page({ bar: drive, body: UI.list(), assist: UI.assist({ mode: "setup" }) }));
  W.define("ask-empty", () => UI.page({ bar: drive, body: UI.list(), assist: UI.assist({ mode: "empty" }) }));
  W.define("ask", () => UI.page({ bar: drive, body: UI.list(), assist: UI.assist({ mode: "chat" }) }));
  W.define("ask-source", () => UI.page({ bar: drive, body: UI.list(), assist: UI.assist({ mode: "source" }) }));
  const kind = (list) => UI.toasts(list).replace('class="toast-stack"', 'class="toast-stack toast-stack-static"');
  W.define("toast-kinds", () => `<div class="app" data-surface><div class="specimen-frame"><h1 class="sr-only">Every kind of toast</h1>
    <h2>Undo after a change</h2>${kind([{ text: "Moved notes.md to trash", action: "Undo" }, { text: "Moved notes.md to Contracts", action: "Undo" }, { text: "Renamed to budget-2027-final.xlsx", action: "Undo" }])}
    <h2>Confirmation</h2>${kind([{ text: "Restored lease-agreement.docx" }, { text: "Deleted old-draft.docx forever" }, { text: "Your drive is up to date" }, { text: "Link copied" }, { text: "Tagged 2 files with Contracts" }])}
    <h2>A download</h2>${kind([{ text: "Downloading quarterly-report-q3.pdf… 41%", progress: 41 }, { text: "Downloaded quarterly-report-q3.pdf" }])}
    <h2>A file is ready to save (iPhone)</h2>${kind([{ text: "harbour-at-dusk.jpg is ready", action: "Save" }])}
    <h2>A change failed, nothing to decide</h2>${kind([{ text: "Could not move notes.md to trash.", action: "Details", error: true }])}
  </div></div>`);
})();
