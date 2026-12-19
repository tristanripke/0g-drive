(function () {
  const W = window.Web;
  const RX = W.rx;
  const drive = { crumbs: [["My drive", "c-list"]], actions: RX.driveActions(), view: "list" };
  const over = (overlay, options = {}) => RX.page({ bar: drive, body: RX.list(), overlay, ...options });
  const firstOver = (overlay, options = {}) => RX.page({ sidebar: { folders: [], trash: 0 }, bar: drive, body: RX.list({ files: W.files.slice(0, 4), folders: [] }), overlay, ...options });
  const dialog = (inner, label, className = "modal") => `<div class="modal-backdrop"><div class="${className}" role="dialog" aria-modal="true" aria-label="${label}">${inner}</div></div>`;
  const seg = (options, chosen, label) => `<div class="rx-seg" role="radiogroup" aria-label="${label}">${options.map((option) => `<button role="radio" aria-checked="${option === chosen}" tabindex="${option === chosen ? 0 : -1}">${option}</button>`).join("")}</div>`;
  const ENDS = "12/18/2026, 9:52 AM";

  W.define("c-preview", () => over(dialog(`<div class="preview-head"><div class="preview-title"><span class="preview-name" title="harbour-at-dusk.jpg">harbour-at-dusk.jpg</span><span class="muted rx-preview-meta" title="root 0x4f8a07…1c2d9e">3.1 MB · 12/14/2026 · root 0x4f8a07…1c2d9e</span></div><div class="preview-actions"><button class="btn small" aria-label="Download" title="Download"${W.go("c-download")}>${RX.icon("download")}<span class="label">Download</span></button><button class="btn small" aria-label="Share" title="Share"${W.go("c-share")}>${RX.icon("share")}<span class="label">Share</span></button><button class="btn small icon-only" aria-label="Close preview" title="Close preview"${W.go("c-list")}>${W.icon("close")}</button></div></div><div class="preview-body"><img class="preview-media" src="${W.pictures.dusk}" alt="harbour-at-dusk.jpg" width="800" height="600"></div>`, "harbour-at-dusk.jpg", "modal preview-modal")));

  const shareBody = `<div class="banner warn">${W.icon("alert")}<span>Anyone with this link can download the file.</span></div><div class="field-row"><span class="field-label" id="expires-label">Expires</span>${seg(["1 day", "3 days", "7 days"], "1 day", "Expires")}<small>Expires on ${ENDS}. This cannot be changed after the link is created.</small></div><p class="small-print">Your account pays for downloads made through this link.</p>`;
  W.define("c-share", () => over(dialog(`<h2>Create a link to quarterly-report-q3.pdf</h2>${shareBody}<div class="modal-actions"><button class="btn"${W.go("c-list")}>Cancel</button><button class="btn primary"${W.go("c-share-done")}>Create link</button></div>`, "Create a link", "modal rx-share")));
  W.define("c-share-done", () => firstOver(dialog(`<h2>Link to quarterly-report-q3.pdf</h2><div class="share-link-box"><input class="key-input wide mono" readonly aria-label="Link" value="https://drive.example.com/#s=Q8xT2v-mN4pL7cR1…"></div><p class="small-print">Expires on ${ENDS}.</p><div class="modal-actions"><button class="btn"${W.go("c-first-list")}>Done</button><button class="btn primary"${W.go("c-share-copied")}>${RX.icons.copy}Copy link and close</button></div>`, "Link to quarterly-report-q3.pdf", "modal rx-share")));
  W.define("c-share-copied", () => RX.page({ sidebar: { folders: [], trash: 0 }, bar: drive, body: RX.list({ files: W.files.slice(0, 4), folders: [] }), bottom: RX.toasts([{ text: "Link copied" }]) }));

  const shareView = ({ name = "quarterly-report-q3.pdf", until = `Expires on ${ENDS}`, button = "Download file", busy = false, off = false, message = "" } = {}) =>
    `<div class="app rx rx-standalone" data-surface>${RX.header({ search: false, drive: false, ask: false, pills: [], extra: `<button class="btn small"${W.go("c-start")}>Open my drive</button>` })}<main class="main rx-stage"><section class="rx-card rx-shared" aria-labelledby="shared-title"><span class="rx-shared-icon">${W.fileIcon({ name, family: "pdf" }, true)}</span><h1 id="shared-title" title="${name}">${name}</h1><p class="rx-reason rx-shared-facts">2.4 MB · PDF</p><p class="rx-shared-until">${until}</p><div class="rx-shared-action"><button class="btn primary"${busy || off ? " disabled" : ""}${message ? ' aria-describedby="shared-message"' : ""}${W.go(busy || off ? null : "c-share-loading")}>${button}</button><div class="rx-error" aria-live="polite">${message ? `<p class="error-text" id="shared-message" role="alert">${W.icon("alert")}${message}</p>` : ""}</div></div><p class="rx-card-foot">Files are decrypted in your browser.</p></section></main></div>`;
  const ended = () => shareView({ until: `Expired on ${ENDS}`, off: true, message: "Ask the sender for a new link." });
  const old = () => shareView({ until: "This link no longer works.", off: true, message: "Ask the sender for a new link." });
  const unread = () => shareView({ button: "Try again", message: "Could not load this file right now." });
  for (const name of ["c-share-view", "c-share-view-phone"]) W.define(name, () => shareView());
  W.define("c-share-loading", () => shareView({ button: "Downloading…", busy: true }));
  for (const name of ["c-share-ended", "c-share-ended-phone"]) W.define(name, ended);
  for (const name of ["c-share-old", "c-share-old-phone"]) W.define(name, old);
  for (const name of ["c-share-unread", "c-share-unread-phone"]) W.define(name, unread);
  for (const name of ["c-share-view-long", "c-share-view-long-phone"]) W.define(name, () => shareView({ name: "minutes-of-the-annual-general-meeting-of-the-harbour-district-residents-association-with-all-appendices-and-the-revised-budget-2027-final.pdf" }));

  const rename = (error) => over(`<div class="modal-backdrop"><form class="modal rename-modal" role="dialog" aria-modal="true" aria-labelledby="rename-title"><h2 id="rename-title">Rename file</h2><label class="sr-only" for="rename-name">New name</label><input class="key-input wide rx-text" id="rename-name" value="${error ? "budget/2027.xlsx" : "budget-2027.xlsx"}"${error ? ' aria-invalid="true" aria-describedby="rename-error"' : ""}><div class="rx-error" aria-live="polite">${error ? `<p class="error-text" id="rename-error" role="alert">${W.icon("alert")}The name can’t contain “/”.</p>` : ""}</div><p class="muted small-print">Existing share links keep the old name.</p><div class="modal-actions"><button class="btn" type="button"${W.go("c-list")}>Cancel</button><button class="btn primary" type="submit"${error ? " disabled" : W.go("c-renamed")}>Rename</button></div></form></div>`);
  W.define("c-rename-ok", () => rename(false));
  W.define("c-rename", () => rename(true));
  W.define("c-renamed", () => RX.page({ bar: drive, body: RX.list({ files: W.files.map((file) => (file.id === "f4" ? { ...file, name: "budget-2027-final.xlsx" } : file)) }), bottom: RX.toasts([{ text: "Renamed to budget-2027-final.xlsx", action: "Undo" }]) }));
  W.define("c-rename-folder", () => over(`<div class="modal-backdrop"><form class="modal rename-modal" role="dialog" aria-modal="true" aria-labelledby="rename-folder-title"><h2 id="rename-folder-title">Rename folder</h2><label class="sr-only" for="rename-folder-name">New name</label><input class="key-input wide rx-text" id="rename-folder-name" value="Contracts"><div class="rx-error" aria-live="polite"></div><div class="modal-actions"><button class="btn" type="button"${W.go("c-list")}>Cancel</button><button class="btn primary" type="submit"${W.go("c-list")}>Rename</button></div></form></div>`));
  const withoutContracts = W.folders.filter(([name]) => name !== "Contracts");
  W.define("c-folder-trash", () => over(`<div class="modal-backdrop"><div class="modal ask-modal" role="alertdialog" aria-modal="true" aria-labelledby="folder-trash-title" aria-describedby="folder-trash-text"><h2 id="folder-trash-title">Move Contracts and its 2 files to trash?</h2><p class="ask-message" id="folder-trash-text">The 2 files move to Trash and stay there for 30 days.</p><div class="modal-actions"><button class="btn"${W.go("c-list")}>Cancel</button><button class="btn danger-solid"${W.go("c-folder-trashed")}>Move to trash</button></div></div></div>`));
  W.define("c-folder-trashed", () => RX.page({ sidebar: { folders: withoutContracts, trash: W.trashed.length + 2 }, bar: drive, body: RX.list({ folders: withoutContracts }), bottom: RX.toasts([{ text: "Moved Contracts to trash" }]) }));
  const newFolder = ({ name = "", taken = false } = {}) => over(`<div class="modal-backdrop"><form class="modal new-folder-modal" role="dialog" aria-modal="true" aria-labelledby="new-folder-title" data-name-scope><h2 id="new-folder-title">New folder</h2><label class="sr-only" for="new-folder-name">Folder name</label><input class="key-input wide rx-text" id="new-folder-name" placeholder="Folder name" value="${name}" maxlength="300" autocomplete="off" spellcheck="false" data-creates="c-new-folder-done"${taken ? ' aria-invalid="true" aria-describedby="new-folder-error"' : ""}><div class="rx-error" aria-live="polite">${taken ? `<p class="error-text" id="new-folder-error" role="alert">${W.icon("alert")}A folder named “${name}” already exists here.</p>` : ""}</div><div class="modal-actions"><button class="btn" type="button"${W.go("c-list")}>Cancel</button><button class="btn primary" type="submit" data-create${name && !taken ? W.go("c-new-folder-done") : " disabled"}>Create</button></div></form></div>`);
  W.define("c-new-folder", () => newFolder());
  W.define("c-new-folder-taken", () => newFolder({ name: "Contracts", taken: true }));
  const withLeases = [W.folders[0], ["Leases", "0 files", "12/18/2026, 10:02:00 AM"], ...W.folders.slice(1)];
  W.define("c-new-folder-done", () => RX.page({ sidebar: { folders: withLeases }, bar: drive, body: `${RX.list({ folders: withLeases })}<span hidden data-announce="Folder Leases created."></span>` }));
  W.define("c-move", () => over(RX.moveDialog()));
  W.define("c-move-new", () => over(RX.moveDialog({ naming: "" })));
  W.define("c-move-new-taken", () => over(RX.moveDialog({ into: "Photos", naming: "2026" })));
  W.define("c-move-added", () => over(RX.moveDialog({ into: "Contracts/Leases", added: ["Contracts/Leases"] })));
  const moved = (folder) => RX.page({ bar: drive, body: RX.list({ files: W.files.filter((file) => file.id !== "f3") }), bottom: RX.toasts([{ text: `Moved lease-agreement.docx to ${folder}`, action: "Undo" }]) });
  W.define("c-moved", (shown) => moved(shown?.folder ?? "Contracts"));
  W.define("c-moved-new", (shown) => moved(shown?.folder ?? "Leases"));
  W.define("c-add-tag", () => RX.page({
    bar: drive,
    body: RX.list({ selected: ["f3", "f4"] }),
    classes: "rx-with-bar",
    bottom: RX.selbar({ count: 2 }),
    overlay: `<div class="modal-backdrop"><div class="rx-tag-dialog" role="dialog" aria-modal="true" aria-labelledby="tag-title"><h2 id="tag-title">Tag 2 files</h2><label class="searchbox rx-tag-search">${RX.icons.search}<input id="rx-tag-q" type="text" role="combobox" aria-expanded="true" aria-controls="rx-tag-list" aria-autocomplete="list" aria-label="Tag name" placeholder="Find or create a tag" maxlength="40" autocomplete="off" spellcheck="false" value=""></label><div class="rx-tag-list" id="rx-tag-list" role="listbox" tabindex="-1" aria-multiselectable="true" aria-labelledby="tag-title">${RX.tagListHtml()}</div><div class="modal-actions"><button type="button" class="btn"${W.go("c-selection")}>Cancel</button><button type="button" class="btn primary" id="rx-tag-apply" disabled${W.go("c-tagged")}>Apply</button></div></div></div>`,
  }));
  W.define("c-tagged", () => RX.page({ bar: drive, body: RX.list(), bottom: RX.toasts([{ text: "Tagged 2 files with Contracts" }]) }));
  const trashBar = { crumbs: [["My drive", "c-list"], ["Trash"]], place: "Files in trash are deleted forever after 30 days.", actions: `<div class="rx-fab" role="group" aria-label="Trash actions"><button class="btn small danger"${W.go("c-empty-trash")}>Empty trash</button></div>`, view: "list", listGo: "c-trash", gridGo: "c-trash-grid", typeFilter: { files: W.trashed.filter((file) => file.id !== "t1") } };
  W.define("c-restored", () => RX.page({ sidebar: { view: "trash", trash: W.trashed.length - 1 }, bar: trashBar, body: RX.list({ files: W.trashed.filter((file) => file.id !== "t1"), folders: [], trash: true }), bottom: RX.toasts([{ text: "Restored old-draft.docx" }]) }));

  const funds = (target) => `<div class="account-funds"><div class="funds-balance" role="status"><span class="muted">Account ID</span><span><code>acct-4f8a…1c2d</code> <button class="btn small" type="button"${W.go("c-copied")}>${RX.icons.copy}Copy</button></span></div><div class="funds-balance" role="status"><span class="muted">Balance</span><span><strong>$4.82</strong><span class="muted"> · about 3 weeks left at current usage</span></span></div><form class="banner-actions funds-form"><label class="funds-amount"><span aria-hidden="true">$</span><input class="key-input rx-text" inputmode="decimal" aria-label="Amount in US dollars" value="25"></label><button class="btn primary" type="submit"${W.go(target)}>Add funds by card</button></form><p class="muted small-print">Card payments are processed by 0G Pay and Stripe. Use your account ID to request testnet funds from 0G.</p></div>`;
  W.define("c-add-funds", () => over(dialog(`<h2>Add funds</h2>${funds("c-settings")}<div class="modal-actions"><button class="btn" type="button"${W.go("c-settings")}>Close</button></div>`, "Add funds", "modal funds-modal")));

  const pills = { readOnly: { text: "Read-only", icon: "wallet", tone: "warn", go: "c-read-only" }, paused: { text: "Uploads paused", icon: "paused", tone: "warn", go: "c-stopped" }, low: { text: "Low balance", icon: "alert", tone: "warn", go: "c-low" }, testnet: { text: "Testnet" } };
  const notice = (text, action, closeTo) => `<div class="rx-notice warn" role="status">${W.icon("alert")}<p id="state-notice">${text}</p>${action ? `<span class="rx-notice-action">${action}</span>` : ""}<button class="btn small ghost icon-only rx-notice-close" aria-label="Hide this notice" title="Hide this notice"${W.go(closeTo)}>${W.icon("close")}</button></div>`;
  const upOff = (described) => RX.driveActions(`<button class="btn small rx-off rx-upload" aria-disabled="true" aria-describedby="${described}" aria-label="Upload">${RX.icons.upload}<span class="label">Upload</span></button>`);
  const readOnlySidebar = { create: false, settings: "c-settings-read-only" };
  const readOnly = () => RX.page({ header: { pills: [pills.readOnly, pills.testnet] }, notice: notice("Opened with a recovery password. Connect your wallet to upload or edit files.", `<button class="btn small"${W.go("c-start")}>Connect wallet</button>`, "c-read-only-closed"), sidebar: readOnlySidebar, bar: { ...drive, actions: "" }, body: RX.list({ readOnly: true }) });
  const readOnlyClosed = () => RX.page({ header: { pills: [pills.readOnly, pills.testnet] }, sidebar: readOnlySidebar, bar: { ...drive, place: "Connect your wallet to upload or edit files.", actions: "" }, body: RX.list({ readOnly: true }) });
  const stopped = () => RX.page({ header: { pills: [pills.paused, pills.testnet] }, notice: notice("Your 0G Storage account has run out of funds.", `<button class="btn primary small"${W.go("c-add-funds")}>Add funds</button>`, "c-stopped-closed"), sidebar: { uploadOff: "state-notice" }, bar: { ...drive, actions: upOff("state-notice") }, body: RX.list() });
  const stoppedClosed = () => RX.page({ header: { pills: [pills.paused, pills.testnet] }, sidebar: { uploadOff: "upload-off" }, bar: { ...drive, place: "Add funds to upload.", placeId: "upload-off", actions: upOff("upload-off") }, body: RX.list() });
  const low = () => RX.page({ header: { pills: [pills.low, pills.testnet] }, notice: notice("Your balance will last about 3 days at current usage.", `<button class="btn small"${W.go("c-add-funds")}>Add funds</button>`, "c-low-closed"), body: RX.list(), bar: drive });
  for (const [name, render] of [["c-read-only", readOnly], ["c-read-only-closed", readOnlyClosed], ["c-stopped", stopped], ["c-stopped-closed", stoppedClosed], ["c-low", low]]) {
    W.define(name, render);
    W.define(`${name}-phone`, render);
  }
  W.define("c-low-closed", () => RX.page({ header: { pills: [pills.low, pills.testnet] }, body: RX.list(), bar: drive }));
  W.define("c-stopped-budget", () => RX.page({ header: { pills: [pills.paused, pills.testnet] }, notice: notice("Your 0G Storage account reached its spending limit until 12/20/2026, 9:00 AM. Uploads resume when the limit resets or the account owner raises it.", "", "c-stopped-closed"), sidebar: { uploadOff: "state-notice" }, bar: { ...drive, actions: upOff("state-notice") }, body: RX.list() }));

  RX.activityToday = { day: "Today", date: "2026-12-17" };
  const yesterday = { day: "Yesterday", date: "2026-12-16" };
  const earlier = { day: "12/15/2026", date: "2026-12-15" };
  const entries = [
    { ...RX.activityToday, icon: "alert", failed: true, text: "<b>site-backup.zip</b> failed to upload: not enough funds in your 0G Storage account.", more: `<button class="link"${W.go("c-add-funds")}>Add funds</button>, then try uploading again.`, time: "10:06 AM" },
    { ...RX.activityToday, icon: "check", text: "<b>quarterly-report-q3.pdf</b> uploaded to My drive.", time: "10:05 AM" },
    { ...RX.activityToday, icon: "share", text: `Share link created for <b>quarterly-report-q3.pdf</b>. Expires on ${ENDS}.`, time: "9:52 AM" },
    { ...RX.activityToday, icon: "move", text: "<b>notes.md</b> moved to Contracts.", time: "9:47 AM" },
    { ...RX.activityToday, icon: "sync", text: "Synced changes from another device.", time: "9:40 AM" },
    { ...yesterday, icon: "check", text: "<b>lease-agreement.docx</b> uploaded to Contracts.", time: "4:12 PM" },
    { ...yesterday, icon: "rename", text: "Renamed <b>draft-budget.xlsx</b> to <b>budget-2027.xlsx</b>.", time: "4:08 PM" },
    { ...yesterday, icon: "folderPlus", text: "Created folder <b>Taxes 2026</b>.", time: "2:05 PM" },
    { ...yesterday, icon: "trash", text: "<b>old-draft.docx</b> moved to trash.", time: "11:30 AM" },
    { ...earlier, icon: "restore", text: "Restored <b>team-offsite.pptx</b> from trash.", time: "3:20 PM" },
    { ...earlier, icon: "share", text: "Share link created for <b>harbour-at-dusk.jpg</b>. Expires on 12/22/2026, 10:58 AM.", time: "10:58 AM" },
    { ...earlier, icon: "tag", text: "Tagged 2 files with Contracts.", time: "9:15 AM" },
  ];
  RX.seedActivity = entries;
  const activityBar = (failed) => ({ crumbs: [["Activity"]], actions: `${failed ? RX.check("Failures only", { text: "Failures only" }) : ""}<button class="btn small">${W.icon("sync")}Check now</button>` });
  for (const name of ["c-activity", "c-activity-phone"]) W.define(name, () => RX.page({ sidebar: { view: "activity", attention: 1 }, bar: activityBar(true), body: RX.activity(entries) }));
  W.define("c-activity-empty", () => RX.page({ sidebar: { view: "activity" }, bar: activityBar(false), body: RX.empty({ glyph: "activity", text: "Uploads, moves, and shared links will appear here." }) }));

  const ok = (text) => `<span class="sec-ok"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>${text}</span>`;
  const row = (label, value, act = "") => `<div class="rx-row${act ? "" : " rx-row-no-act"}"><div class="rx-row-info"><dt>${label}</dt>${value !== "" ? `<dd>${value}</dd>` : ""}</div>${act ? `<dd class="rx-act">${act}</dd>` : '<dd class="rx-act"></dd>'}</div>`;
  const labelPair = (wide, phone) => `<span class="rx-wide-label">${wide}</span><span class="rx-phone-label">${phone}</span>`;
  const section = (id, title, intro, rows, target) => `<section class="rx-section${target === id ? " target" : ""}" id="${id}" aria-labelledby="s-${id}"><h2 id="s-${id}">${title}</h2>${intro ? `<p>${intro}</p>` : ""}<dl class="rx-rows">${rows.join("")}</dl></section>`;
  const appearance = () => section("appearance", "Appearance", "", [
    row("Theme", "", seg(["Dark", "Light"], W.dark() ? "Dark" : "Light", "Theme")),
    row("Language", "", RX.select({ label: "Language", value: "English", options: ["English"] })),
  ]);
  const network = (target) => section("network", "Network", "", [row("Chain", "0G Galileo Testnet (16602) · Storage V2", '<a class="btn small" href="#" target="_blank" rel="noreferrer">Get testnet 0G</a>')], target);
  const settings = (target, email = "ana@example.com") => `<div class="rx-settings">
    ${section("account", "Account and funds", "Your 0G Storage account stores your files and covers storage costs.", [
      row("Account", `${ok("Active")} · ${email}`, `<button class="btn small" aria-label="Copy account ID"${W.go("c-copied")}>${labelPair("Copy account ID", "Copy ID")}</button>`),
      row("Balance", `<strong>$4.82</strong> <span class="muted">· about 3 weeks left<span class="rx-wide-label"> at current usage</span></span>`, `<button class="btn small primary"${W.go("c-add-funds")}>Add funds</button>`),
      row("Wallet", `<span class="rx-wallet-val"><span class="rx-wallet-addr"><code title="0x5b2e8c7d19a4f03b6e21c58d7a90b4e3f141d9a0">0x5b2e8c…41d9a0</code>${RX.tipButton({ icon: "copy", label: "Copy wallet address", go: "c-copied-wallet" }).replace("data-tip=", 'title="Copy wallet address" data-tip=')}</span><span class="muted rx-wallet-bal">· 0.2500 0G</span></span>`, `<button class="btn small" aria-label="Switch wallet or account"${W.go("c-wallet-picker")}>${labelPair("Switch wallet or account", "Switch")}</button>`),
      row("Session", "This browser", `<button class="btn small danger"${W.go("c-start")}>Disconnect</button>`),
    ], target)}
    ${section("security", "Security and recovery", "", [
      row("Recovery", `${ok("On")} <span class="muted">· open this drive on a new device with your wallet</span>`),
      row("Password", 'Not set <span class="muted">· opens this drive in read-only mode if you lose your wallet</span>', `<button class="btn small"${W.go("c-password")}>Set</button>`),
      row("Key file", '<span class="muted">Anyone with this file can read all your files. Store it offline.</span>', '<button class="btn small">Export</button>'),
    ])}
    ${section("search", "Search and on-device AI", "", [`<div class="rx-row rx-row-toggle"><div class="rx-row-info"><dt>${RX.check("Smart search and organize", { text: "Smart search and organize" })}</dt><dd class="muted">When off, search matches file names only. When on, downloads about 250 MB of models once and runs them on this device.</dd></div></div>`])}
    ${appearance()}
    ${network(target)}
  </div>`;
  const settingsPage = (body, options = {}) => RX.page({ sidebar: { view: "settings" }, bar: { crumbs: [["Settings"]] }, body, ...options });
  for (const name of ["c-settings", "c-settings-800"]) W.define(name, () => settingsPage(settings()));
  W.define("c-settings-network", () => settingsPage(settings("network")));
  for (const name of ["c-settings-phone", "c-settings-phone-320"]) W.define(name, () => settingsPage(settings(null, "ana.maria.rodrigues-fernandes@example.com")));
  W.define("c-copied", () => settingsPage(settings(), { bottom: RX.toasts([{ text: "Account ID copied" }]) }));
  W.define("c-copied-wallet", () => settingsPage(settings(), { bottom: RX.toasts([{ text: "Wallet address copied" }]) }));
  W.define("c-settings-read-only", () => settingsPage(`<div class="rx-settings">${section("account", "Account and funds", "", [
    row("Account", `${ok("Active")} · ana@example.com`, `<button class="btn small" aria-label="Copy account ID"${W.go("c-copied")}>${labelPair("Copy account ID", "Copy ID")}</button>`),
    row("This drive", '<span class="muted">Removes the drive key from this device.</span>', `<button class="btn small"${W.go("c-start")}>Close this drive</button>`),
    row("Delete everything", '<span class="muted">Permanently deletes all files in this account and stops storage charges. This cannot be undone.</span>', `<button class="btn small danger"${W.go("c-lost-delete")}>Delete everything…</button>`),
  ])}${section("security", "Security and recovery", "", [row("Key file", '<span class="muted">Anyone with this file can read all your files. Store it offline.</span>', '<button class="btn small">Export</button>')])}${section("search", "Search and on-device AI", "", [`<div class="rx-row rx-row-toggle"><div class="rx-row-info"><dt>${RX.check("Smart search and organize", { text: "Smart search and organize" })}</dt><dd class="muted">When off, search matches file names only. When on, downloads about 250 MB of models once and runs them on this device.</dd></div></div>`])}${appearance()}${network()}</div>`, { header: { pills: [pills.readOnly, pills.testnet] }, sidebar: { ...readOnlySidebar, view: "settings" } }));
  W.define("c-password", () => settingsPage(settings(), { overlay: `<div class="modal-backdrop"><form class="modal" role="dialog" aria-modal="true" aria-labelledby="pw-title"><h2 id="pw-title">Set a recovery password</h2><p class="muted">Opens your drive in read-only mode if you lose your wallet. Because anyone can try to guess it and no one can reset it, use several unrelated words.</p><div class="rx-field"><label class="rx-field-label" for="pw-new">New password (at least 12 characters)</label><input class="key-input wide rx-text" id="pw-new" type="password"></div><div class="rx-field"><label class="rx-field-label" for="pw-again">Confirm password</label><input class="key-input wide rx-text" id="pw-again" type="password"></div><div class="modal-actions"><button class="btn" type="button"${W.go("c-settings")}>Cancel</button><button class="btn primary" type="submit" disabled>Set password</button></div></form></div>` }));

  W.define("c-toast", () => RX.page({ bar: drive, body: RX.list({ files: W.files.filter((file) => file.id !== "f7") }), bottom: RX.toasts([{ text: "Moved notes.md to trash", action: "Undo" }]) }));
  W.define("c-ask-setup", () => RX.page({ bar: drive, body: RX.list(), assist: RX.assist({ mode: "setup" }) }));
  W.define("c-ask-empty", () => RX.page({ bar: drive, body: RX.list(), assist: RX.assist({ mode: "empty" }) }));
  W.define("c-ask", () => RX.page({ bar: drive, body: RX.list(), assist: RX.assist({ mode: "chat" }) }));
  W.define("c-ask-source", () => RX.page({ bar: drive, body: RX.list(), assist: RX.assist({ mode: "source" }) }));
  const kind = (list) => RX.toasts(list).replace('class="rx-toasts"', 'class="rx-toasts rx-toasts-static"');
  W.define("c-toast-kinds", () => `<div class="app rx" data-surface><div class="rx-specimen"><h1 class="sr-only">Every kind of toast</h1>
    <h2>Undo after a change</h2>${kind([{ text: "Moved notes.md to trash", action: "Undo" }, { text: "Moved notes.md to Contracts", action: "Undo" }, { text: "Renamed to budget-2027-final.xlsx", action: "Undo" }])}
    <h2>Confirmation</h2>${kind([{ text: "Restored lease-agreement.docx" }, { text: "Deleted old-draft.docx forever" }, { text: "Your drive is up to date" }, { text: "Link copied" }, { text: "Tagged 2 files with Contracts" }])}
    <h2>A download</h2>${kind([{ text: "Downloading quarterly-report-q3.pdf… 41%", progress: 41 }, { text: "Downloaded quarterly-report-q3.pdf" }])}
    <h2>A file is ready to save (iPhone)</h2>${kind([{ text: "harbour-at-dusk.jpg is ready", action: "Save" }])}
    <h2>A change failed, nothing to decide</h2>${kind([{ text: "Couldn’t move notes.md to trash.", action: "Details", error: true }])}
  </div></div>`);
})();
