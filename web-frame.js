(function () {
  const W = window.Web;
  const html = document.documentElement;
  const root = document.getElementById("root");
  const capture = W.query.has("capture");
  const inShell = W.query.has("shell");
  const catalogs = [window.WebCatalog, window.RxCatalog];
  const entries = catalogs.flat().flatMap((row) => row.screens);
  const placementOf = (entry) => entry.find((item, index) => index > 0 && item !== null && typeof item === "object") || {};
  const placements = new Map(entries.map((entry) => [entry[0], placementOf(entry)]));
  const isListed = (state) => !placements.get(state)?.variantOf && !placements.get(state)?.under;
  const listedEntryOf = (state) => placements.get(state)?.variantOf || placements.get(state)?.under || state;
  const PHONE_WIDTH = 430;
  const MIN_HEIGHT = { 1280: 860, 1024: 768, 800: 700, 390: 844, 320: 640, 844: 390, 1920: 1080 };
  let current = null;
  let currentArgs;
  let menuOpener = null;
  let modalOpener = null;
  let announced = 0;
  let beforeMenu = null;
  let beforeModal = null;
  let beforeAsk = null;
  let tagState = null;
  let renderedPlace = null;
  let renderedSelection = 0;
  const PLACE_TARGET = '.rx-bar .crumb[aria-current="page"]';
  const SELECT_ALL = '.rx-pane [data-select-all="1"]';
  const LIST_START = '.rx-pane :is(thead input[type="checkbox"], .fname-btn, .folder-open, .tile-media)';
  const ASK_TARGET = [".rx-assist .rx-ask-field textarea", ".rx-assist #ask-api-key", ".rx-assist .rx-ask-close", ".rx-assist .rx-ask-vw-head .rx-ask-icon"];
  const ASK_OPENER = [".header .rx-ask", ".nav-toggle"];
  const openAsk = () => W.focus.first(root, W.focus.dialogOf(root)?.matches(".rx-assist") ? [".rx-assist #ask-title", ...ASK_TARGET] : ASK_TARGET);
  const ASK_STATES = new Set(["c-ask-setup", "c-ask-empty", "c-ask", "c-ask-source", "c-list-long-ask", "c-ask-latest", "c-grid-long-ask", "c-list-long-ask-1920"]);
  const liveEnabled = inShell && W.look !== "upstream";
  const TOAST_AUTO_MS = 12000;
  let session = null;
  let toastTimer = null;
  let toastTimerId = 0;
  let toastRemaining = TOAST_AUTO_MS;
  let toastStartedAt = 0;
  let toastPaused = false;
  const liveActive = () => Boolean(liveEnabled && session?.active);

  function clearToastTimer() {
    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
    toastTimerId = 0;
    toastRemaining = TOAST_AUTO_MS;
    toastStartedAt = 0;
    toastPaused = false;
  }

  function setToast(toast) {
    clearToastTimer();
    if (!session) return;
    if (!toast) {
      session.toast = null;
      session.toastId = 0;
      return;
    }
    session.toast = toast;
    session.toastId = ++session.toastSeq;
  }

  function scheduleToastDismiss(toastId, delay) {
    if (toastTimer) clearTimeout(toastTimer);
    toastTimerId = toastId;
    toastRemaining = Math.max(0, delay);
    toastStartedAt = Date.now();
    toastTimer = setTimeout(() => {
      toastTimer = null;
      if (!liveActive() || !session?.toast || session.toastId !== toastId) return;
      setToast(null);
      renderLive();
    }, toastRemaining);
  }

  function pauseToastTimer() {
    if (!toastTimer || toastPaused) return;
    clearTimeout(toastTimer);
    toastTimer = null;
    toastRemaining = Math.max(0, toastRemaining - (Date.now() - toastStartedAt));
    toastPaused = true;
  }

  function resumeToastTimer() {
    if (!toastPaused || !liveActive() || !session?.toast || session.toast.progress !== undefined) return;
    toastPaused = false;
    scheduleToastDismiss(session.toastId, toastRemaining);
  }

  function syncToastTimer() {
    if (!liveActive() || !session?.toast || session.modal || session.toast.progress !== undefined) {
      clearToastTimer();
      return;
    }
    if (toastTimerId !== session.toastId) {
      toastPaused = false;
      scheduleToastDismiss(session.toastId, TOAST_AUTO_MS);
    }
    const toastEl = root.querySelector(".rx-toasts .toast");
    if (!toastEl) return;
    if (toastEl.matches(":hover") || toastEl.contains(document.activeElement)) pauseToastTimer();
    else if (toastPaused) resumeToastTimer();
  }

  const parentOf = (path) => (path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "");
  const nameOf = (path) => (path ? (path.includes("/") ? path.slice(path.lastIndexOf("/") + 1) : path) : "My drive");
  const ancestorsOf = (path) => {
    const out = [];
    for (let cur = parentOf(path); cur; cur = parentOf(cur)) out.push(cur);
    return out;
  };
  const nowStamp = () => {
    const d = new Date();
    const h = d.getHours();
    const ap = h >= 12 ? "PM" : "AM";
    const hh = h % 12 || 12;
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()}, ${hh}:${pad(d.getMinutes())}:${pad(d.getSeconds())} ${ap}`;
  };
  const nowTime = () => {
    const d = new Date();
    const h = d.getHours();
    const ap = h >= 12 ? "PM" : "AM";
    return `${h % 12 || 12}:${String(d.getMinutes()).padStart(2, "0")} ${ap}`;
  };
  const expiryDate = (days) => {
    const d = new Date(2026, 11, 17 + days, 9, 52, 0);
    return `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()}, 9:52 AM`;
  };

  const ASK_SOURCES = {
    recovery: W.rx?.ASK_SOURCE,
    backup: {
      path: "docs/user-guide.md",
      from: 42,
      to: 52,
      start: 40,
      lines: [
        "## How your files are stored",
        "",
        "Every file is encrypted on your device before upload, then erasure-coded across independent 0G Storage nodes.",
        "",
        "- Nodes hold encrypted shards and cannot read file names, contents, or folder structure.",
        "- Redundancy lets 0G Storage reconstruct your file even if several nodes go offline.",
        "- Your drive key is never sent unencrypted; keep a recovery password or an offline key file in **Settings**.",
        "",
        "### Local key file",
        "",
        "Exporting a key file saves a local backup of your drive key so you can recover access without a wallet.",
        "",
        "## Storage account",
      ],
    },
    funds: {
      path: "docs/user-guide.md",
      from: 68,
      to: 78,
      start: 66,
      lines: [
        "## Adding funds to your 0G Storage account",
        "",
        "Your 0G Storage account pays for uploading files and keeping them available on the network.",
        "",
        "1. Open **Settings** and go to **Account and funds**.",
        "2. Select **Add funds**, enter an amount in US dollars, and complete payment by card.",
        "3. On testnet, copy your **Account ID** to request testnet 0G from the faucet.",
        "",
        "When your balance runs low, a **Low balance** pill appears in the header.",
        "If the balance reaches $0.00, new uploads pause while existing files stay readable.",
        "",
        "## Security and recovery",
      ],
    },
    verify: {
      path: "docs/architecture.md",
      from: 21,
      to: 31,
      start: 19,
      lines: [
        "## Storage verification",
        "",
        "Each uploaded file is hashed into a Merkle tree whose **root hash** identifies the encrypted data.",
        "",
        "- 0G Storage nodes submit regular **Proof of Random Access (PoRA)** proofs on-chain.",
        "- Proofs verify that nodes still hold the erasure-coded chunks for each root hash.",
        "- Your client verifies the root hash on download before decrypting any bytes.",
        "",
        "You can inspect a file's root hash inside the file preview header.",
        "",
        "## Encryption",
      ],
    },
  };

  function buildAskTurn(question) {
    const RX = W.rx;
    const q = question.trim();
    const low = q.toLowerCase();
    if (/backup|backed up|redundan|copies|safe/.test(low)) {
      return {
        question: W.esc(q),
        steps: ["Searched the user guide for “backup redundancy storage nodes”", "Read docs/user-guide.md (lines 42 to 52)"],
        answer: `<p>Your files are encrypted on your device and erasure-coded across independent 0G Storage nodes so they remain available even if nodes go offline. ${RX.askCite("User guide, lines 42 to 52", "backup")}</p><p>To back up access to your drive key, set a <strong>recovery password</strong> or export a <strong>key file</strong> in <strong>Settings</strong>.</p>`,
        meta: "5,410 tokens · about 0.062 0G",
      };
    }
    if (/fund|balance|pay|cost|stripe|testnet|deposit/.test(low)) {
      return {
        question: W.esc(q),
        steps: ["Searched the user guide for “add funds storage account”", "Read docs/user-guide.md (lines 68 to 78)"],
        answer: `<p>Open <strong>Settings</strong>, go to <strong>Account and funds</strong>, and choose <strong>Add funds</strong> to top up by card. ${RX.askCite("User guide, lines 68 to 78", "funds")}</p><p>On testnet, copy your <strong>Account ID</strong> to request testnet funds from 0G.</p>`,
        meta: "4,890 tokens · about 0.056 0G",
      };
    }
    if (/verify|proof|pora|stored|merkle|hash/.test(low)) {
      return {
        question: W.esc(q),
        steps: ["Searched architecture docs for “verify proof stored PoRA”", "Read docs/architecture.md (lines 21 to 31)"],
        answer: `<p>0G Storage nodes submit on-chain <strong>Proof of Random Access (PoRA)</strong> proofs against each file’s Merkle root hash. ${RX.askCite("Architecture, lines 21 to 31", "verify")}</p><p>When you download a file, 0G Drive checks that root hash before decrypting.</p>`,
        meta: "6,120 tokens · about 0.071 0G",
      };
    }
    if (/recover|wallet|password|lose|lost/.test(low)) {
      return {
        question: W.esc(q),
        steps: ["Searched the user guide for “lost wallet recovery password”", "Read docs/user-guide.md (lines 104 to 114)", "Highlighted Security and recovery in your drive"],
        answer: `<p>Set a <strong>recovery password</strong> in <strong>Settings</strong> under Security and recovery while you still have your wallet. ${RX.askCite("User guide, lines 104 to 114", "recovery")}</p><ol><li>Choose <strong>Lost access to your wallet?</strong> on the start screen.</li><li>Sign in with your email, wallet address, and recovery password to open read-only.</li></ol>`,
        meta: "7,184 tokens · about 0.083 0G",
      };
    }
    return {
      question: W.esc(q),
      steps: [`Searched 0G Drive docs for “${W.esc(q.slice(0, 48))}”`, "Read docs/user-guide.md (lines 104 to 114)"],
      answer: `<p>0G Drive encrypts every file locally before storing it on 0G Storage, and your drive key never leaves your device unencrypted. ${RX.askCite("User guide, lines 104 to 114", "recovery")}</p><p>You can manage recovery, funds, and on-device search settings in <strong>Settings</strong>.</p>`,
      meta: "5,120 tokens · about 0.059 0G",
    };
  }

  const LIVE_FILE_MENU = [
    { icon: "download", label: "Download", go: "c-download" },
    { icon: "share", label: "Share", go: "c-share" },
    { icon: "move", label: "Move to…", go: "c-move", write: true },
    { icon: "tag", label: "Add tag", go: "c-add-tag", write: true },
    { icon: "rename", label: "Rename", go: "c-rename-ok", write: true },
    "-",
    { icon: "trash", label: "Move to trash", danger: true, go: "c-toast" },
  ];

  const UPLOAD_SAMPLES = [
    { base: "project-brief", ext: "pdf", family: "pdf", size: "1.4 MB" },
    { base: "meeting-notes", ext: "docx", family: "doc", size: "62.8 KB" },
    { base: "q4-forecast", ext: "xlsx", family: "sheet", size: "118.2 KB" },
    { base: "harbour-view", ext: "jpg", family: "image", picture: "harbour", size: "2.6 MB" },
  ];

  function createSession() {
    const initialTags = {
      f2: ["own:photos"],
      f3: ["own:contracts", "own:clients", "own:harbour"],
      f4: ["own:contracts", "own:clients"],
      f6: ["own:photos"],
    };
    const files = W.files.map((file) => ({ ...file, folder: "", tags: [...(initialTags[file.id] || [])] }));
    const seedFolders = W.rx?.seedFolders || {};
    for (const [path, data] of Object.entries(seedFolders)) {
      for (const file of data.files || []) {
        files.push({ ...file, root: file.root || `0x${file.id}a8f…3c19e0`, folder: path, tags: [] });
      }
    }
    const trash = W.trashed.map((item) => ({
      ...item,
      origFolder: item.id === "t1" ? "Contracts" : "",
      origTags: [],
    }));
    return {
      active: false,
      folders: [
        { path: "Contracts", modified: "12/14/2026, 9:41:12 AM" },
        { path: "Photos", modified: "12/13/2026, 6:18:04 PM" },
        { path: "Photos/2026", modified: "12/12/2026, 9:10:00 AM" },
        { path: "Photos/2026/Trips", modified: "12/6/2026, 7:40:00 PM" },
        { path: "Photos/2026/Trips/Coast", modified: "12/6/2026, 7:40:00 PM" },
        { path: "Taxes 2026", modified: "12/10/2026, 2:05:33 PM" },
      ],
      files,
      trash,
      ownTags: [
        { id: "own:contracts", name: "Contracts" },
        { id: "own:photos", name: "Photos" },
        { id: "own:clients", name: "Clients" },
        { id: "own:harbour", name: "Harbour project" },
        { id: "own:home", name: "Home" },
      ],
      topicTags: [
        { id: "topic:finance", name: "Finance" },
        { id: "topic:work", name: "Work" },
        { id: "topic:legal", name: "Contracts & legal" },
      ],
      activity: (W.rx?.seedActivity || []).map((entry) => ({ ...entry })),
      failuresOnly: false,
      checkedAt: "9:41 AM",
      view: "drive",
      folder: "",
      layout: "list",
      typeFilter: new Set(),
      typeMenuOpen: false,
      selected: new Set(),
      selectionAnchorId: null,
      selectionAnchorIdx: -1,
      lastToggled: null,
      searchQuery: "",
      searchOpen: false,
      navOpen: false,
      expandedFolders: new Set(),
      driveTreeOpen: true,
      menu: null,
      modal: null,
      toast: null,
      toastId: 0,
      toastSeq: 0,
      drawer: null,
      ask: { open: false, mode: "chat", hasKey: true, turns: W.rx?.ASK_TURN ? [W.rx.ASK_TURN] : [], source: ASK_SOURCES.recovery },
      sort: { files: { key: "date", dir: "descending" }, folders: { key: "name", dir: "ascending" } },
      balance: 4.82,
      hasPassword: false,
      smartSearch: false,
      announceText: "",
      uploadSeq: 0,
      fileSeq: 100,
      tagSeq: 0,
    };
  }

  const LIVE_ENTRY_STATES = new Set([
    "c-list", "c-list-medium", "c-list-narrow", "c-phone-list", "c-grid", "c-grid-phone",
    "c-folder-contracts", "c-folder-photos", "c-folder-photos-2026", "c-folder-trips", "c-folder-deep", "c-folder-deep-phone", "c-folder-taxes",
    "c-phone-folder", "c-phone-menu", "c-phone-folder-menu",
    "c-trash", "c-trash-phone", "c-trash-grid", "c-trash-grid-phone", "c-trash-selected", "c-trash-selected-phone",
    "c-tags", "c-activity", "c-settings", "c-settings-800", "c-settings-phone", "c-settings-phone-320",
    "c-ask", "c-ask-empty", "c-ask-setup", "c-ask-source",
    "c-new-folder", "c-move", "c-rename-ok", "c-rename-folder", "c-folder-trash",
    "c-add-tag", "c-selection", "c-selection-narrow", "c-grid-selected",
    "c-search", "c-search-grid", "c-search-phone", "c-search-empty",
    "c-preview", "c-share", "c-add-funds", "c-delete", "c-empty-trash", "c-password",
  ]);

  const LIVE_FOLDER_STATES = { "c-folder-photos-2026": "Photos/2026", "c-folder-trips": "Photos/2026/Trips", "c-folder-deep": "Photos/2026/Trips/Coast", "c-folder-deep-phone": "Photos/2026/Trips/Coast" };

  function seedSessionFor(state) {
    if (!session) session = createSession();
    session.active = true;
    session.menu = null;
    session.modal = null;
    setToast(null);
    session.navOpen = false;
    session.searchOpen = false;
    session.typeFilter = new Set();
    session.typeMenuOpen = false;
    if (state === "c-list" || state === "c-list-medium" || state === "c-list-narrow" || state === "c-phone-list") {
      session.view = "drive"; session.folder = ""; session.layout = "list"; clearSelection(); session.searchQuery = "";
    } else if (state === "c-grid" || state === "c-grid-phone") {
      session.view = "drive"; session.folder = ""; session.layout = "grid"; clearSelection(); session.searchQuery = "";
    } else if (state === "c-folder-contracts") {
      session.view = "drive"; session.folder = "Contracts"; clearSelection();
    } else if (state === "c-folder-photos" || state === "c-phone-folder") {
      session.view = "drive"; session.folder = "Photos"; clearSelection();
    } else if (state === "c-folder-photos-2026" || state === "c-folder-trips" || state === "c-folder-deep" || state === "c-folder-deep-phone") {
      session.view = "drive"; session.folder = LIVE_FOLDER_STATES[state]; clearSelection();
      for (const path of W.rx.ancestorsOf(session.folder)) session.expandedFolders.add(path);
    } else if (state === "c-folder-taxes") {
      session.view = "drive"; session.folder = "Taxes 2026"; clearSelection();
    } else if (state === "c-phone-menu") {
      session.view = "drive"; session.folder = ""; session.navOpen = true;
    } else if (state === "c-phone-folder-menu") {
      session.view = "drive"; session.folder = "Photos"; session.navOpen = true;
    } else if (state === "c-trash" || state === "c-trash-phone") {
      session.view = "trash"; session.layout = "list"; clearSelection();
    } else if (state === "c-trash-grid" || state === "c-trash-grid-phone") {
      session.view = "trash"; session.layout = "grid"; clearSelection();
    } else if (state === "c-trash-selected" || state === "c-trash-selected-phone") {
      session.view = "trash"; session.layout = "list"; session.selected = new Set(session.trash[0] ? [session.trash[0].id] : []); session.selectionAnchorId = null; session.selectionAnchorIdx = -1;
    } else if (state === "c-tags") {
      session.view = "tags"; clearSelection();
    } else if (state === "c-activity") {
      session.view = "activity"; clearSelection();
    } else if (state.startsWith("c-settings")) {
      session.view = "settings"; clearSelection();
    } else if (state === "c-ask") {
      session.ask.open = true; session.ask.hasKey = true; session.ask.mode = "chat";
      if (!session.ask.turns.length && W.rx?.ASK_TURN) session.ask.turns = [W.rx.ASK_TURN];
    } else if (state === "c-ask-empty") {
      session.ask.open = true; session.ask.hasKey = true; session.ask.mode = "empty"; session.ask.turns = [];
    } else if (state === "c-ask-setup") {
      session.ask.open = true; session.ask.hasKey = false; session.ask.mode = "setup";
    } else if (state === "c-ask-source") {
      session.ask.open = true; session.ask.hasKey = true; session.ask.mode = "source";
    } else if (state === "c-new-folder") {
      session.modal = { type: "new-folder" };
    } else if (state === "c-move") {
      session.modal = { type: "move", kind: "file", ids: ["f3"] };
    } else if (state === "c-rename-ok") {
      session.modal = { type: "rename-file", id: "f4" };
    } else if (state === "c-rename-folder") {
      session.modal = { type: "rename-folder", path: "Contracts" };
    } else if (state === "c-folder-trash") {
      session.modal = { type: "folder-trash", path: "Contracts" };
    } else if (state === "c-add-tag") {
      session.selected = new Set(["f3", "f4"]); session.selectionAnchorId = null; session.selectionAnchorIdx = -1; session.modal = { type: "add-tag", ids: ["f3", "f4"] };
    } else if (state === "c-selection" || state === "c-selection-narrow") {
      session.view = "drive"; session.selected = new Set(["f3", "f4"]); session.selectionAnchorId = null; session.selectionAnchorIdx = -1;
    } else if (state === "c-grid-selected") {
      session.view = "drive"; session.layout = "grid"; session.selected = new Set(["f2", "f6"]); session.selectionAnchorId = null; session.selectionAnchorIdx = -1;
    } else if (state === "c-search" || state === "c-search-grid" || state === "c-search-phone") {
      session.view = "search"; session.searchQuery = "harbour"; session.layout = state === "c-search-grid" ? "grid" : "list"; session.searchOpen = state === "c-search-phone"; clearSelection();
    } else if (state === "c-search-empty") {
      session.view = "search"; session.searchQuery = "invoice"; clearSelection();
    } else if (state === "c-preview") {
      session.modal = { type: "preview", id: "f2" };
    } else if (state === "c-share") {
      session.modal = { type: "share", id: "f1", days: 1 };
    } else if (state === "c-add-funds") {
      session.modal = { type: "add-funds" };
    } else if (state === "c-delete") {
      session.view = "trash"; session.modal = { type: "delete", ids: [session.trash[0]?.id || "t1"] };
    } else if (state === "c-empty-trash") {
      session.view = "trash"; session.modal = { type: "empty-trash" };
    } else if (state === "c-password") {
      session.view = "settings"; session.modal = { type: "password" };
    }
  }

  function addActivity(icon, text, { failed = false, more = "" } = {}) {
    if (!session) return;
    session.activity.unshift({ ...W.rx.activityToday, icon, text, failed, more, time: nowTime() });
  }

  function folderMeta(path) {
    const subCount = session.folders.filter((f) => parentOf(f.path) === path).length;
    const fileCount = session.files.filter((f) => f.folder === path).length;
    const fLabel = `${subCount} ${subCount === 1 ? "folder" : "folders"}`;
    const iLabel = `${fileCount} ${fileCount === 1 ? "file" : "files"}`;
    if (subCount && fileCount) return `${fLabel} · ${iLabel}`;
    if (subCount) return fLabel;
    return iLabel;
  }

  function sortFilesList(list, isTrash = false) {
    const { key, dir } = session.sort.files;
    if (isTrash && key === "none") return list;
    const factor = dir === "ascending" ? 1 : -1;
    return [...list].sort((a, b) => {
      if (key === "name") return a.name.toLowerCase().localeCompare(b.name.toLowerCase()) * factor;
      if (key === "size") return (parseSize(a.size) - parseSize(b.size)) * factor;
      return (parseDateValue(isTrash ? a.goes : a.date) - parseDateValue(isTrash ? b.goes : b.date)) * factor;
    });
  }

  function sortFoldersList(list) {
    const { key, dir } = session.sort.folders;
    const factor = dir === "ascending" ? 1 : -1;
    return [...list].sort((a, b) => {
      if (key === "date") return (parseDateValue(a[2] || "") - parseDateValue(b[2] || "")) * factor;
      return a[0].toLowerCase().localeCompare(b[0].toLowerCase()) * factor;
    });
  }

  function baseFilesForSession() {
    if (session.view === "trash") return sortFilesList(session.trash, true);
    if (session.view === "search") {
      const low = session.searchQuery.trim().toLowerCase();
      if (!low) return [];
      const tagMap = new Map([...session.ownTags, ...session.topicTags].map((t) => [t.id, t.name.toLowerCase()]));
      return sortFilesList(session.files.filter((file) =>
        file.name.toLowerCase().includes(low) ||
        file.folder.toLowerCase().includes(low) ||
        file.tags.some((id) => (tagMap.get(id) || "").includes(low))
      ));
    }
    if (session.view === "tags") return session.files;
    if (session.view === "drive") return sortFilesList(session.files.filter((f) => f.folder === session.folder));
    return [];
  }

  function visibleFilesForSession() {
    const base = baseFilesForSession();
    if (session.view === "drive" || session.view === "search" || session.view === "trash") {
      return W.rx.filterByType(base, session.typeFilter);
    }
    return base;
  }

  function pruneSelectionToVisible() {
    const visibleIds = new Set(visibleFilesForSession().map((f) => f.id));
    for (const id of [...session.selected]) {
      if (!visibleIds.has(id)) session.selected.delete(id);
    }
    if (!session.selected.size || (session.selectionAnchorId && !visibleIds.has(session.selectionAnchorId))) {
      session.selectionAnchorId = null;
      session.selectionAnchorIdx = -1;
    }
  }

  function setTypeFilter(nextTypes, { focusTrigger = true } = {}) {
    if (!session) return;
    const next = new Set();
    if (typeof nextTypes === "string") {
      if (nextTypes && nextTypes !== "all") next.add(nextTypes);
    } else if (nextTypes) {
      for (const id of nextTypes) if (id && id !== "all") next.add(id);
    }
    session.typeFilter = next;
    session.typeMenuOpen = false;
    pruneSelectionToVisible();
    session.menu = null;
    renderLive({ focus: focusTrigger ? ".rx-type-trigger" : null });
  }

  function toggleTypeFilter(typeId) {
    if (!session) return;
    if (!typeId || typeId === "all") {
      setTypeFilter([], { focusTrigger: true });
      return;
    }
    if (session.typeFilter.has(typeId)) session.typeFilter.delete(typeId);
    else session.typeFilter.add(typeId);
    session.typeMenuOpen = true;
    pruneSelectionToVisible();
    session.menu = null;
    renderLive({ focus: `.rx-type-menu button[data-type-value="${CSS.escape(typeId)}"]` });
  }

  function selectAllStateOf(files) {
    if (!files.length) return "none";
    const count = files.filter((f) => session.selected.has(f.id)).length;
    return count === 0 ? "none" : count === files.length ? "all" : "some";
  }

  function reportStateForSession() {
    if (session.modal) {
      const map = {
        preview: "c-preview",
        share: "c-share",
        "share-done": "c-share-done",
        "new-folder": "c-new-folder",
        move: "c-move",
        "rename-file": "c-rename-ok",
        "rename-folder": "c-rename-folder",
        "folder-trash": "c-folder-trash",
        "add-tag": "c-add-tag",
        delete: "c-delete",
        "empty-trash": "c-empty-trash",
        "add-funds": "c-add-funds",
        password: "c-password",
      };
      return map[session.modal.type] || "c-list";
    }
    if (session.ask.open) {
      if (session.ask.mode === "setup") return "c-ask-setup";
      if (session.ask.mode === "empty") return "c-ask-empty";
      if (session.ask.mode === "source") return "c-ask-source";
      return "c-ask";
    }
    if (session.menu) {
      if (session.view === "trash") return session.layout === "grid" ? "c-trash-grid-menu" : "c-trash-menu";
      if (session.menu.kind === "folder") return session.layout === "grid" ? "c-grid-folder-menu" : "c-folder-menu";
      return session.layout === "grid" ? "c-grid-menu" : "c-menu";
    }
    if (session.navOpen) return session.folder ? "c-phone-folder-menu" : "c-phone-menu";
    if (session.selected.size > 0) {
      if (session.view === "trash") return "c-trash-selected";
      return session.layout === "grid" ? "c-grid-selected" : "c-selection";
    }
    if (session.view === "search") {
      if (!baseFilesForSession().length) return "c-search-empty";
      return session.layout === "grid" ? "c-search-grid" : "c-search";
    }
    if (session.view === "trash") {
      if (!session.trash.length) return "c-trash-empty";
      return session.layout === "grid" ? "c-trash-grid" : "c-trash";
    }
    if (session.view === "tags") return "c-tags";
    if (session.view === "activity") return session.activity.length ? "c-activity" : "c-activity-empty";
    if (session.view === "settings") return "c-settings";
    if (session.folder) return W.rx.folderScreen(session.folder) || (session.layout === "grid" ? "c-grid" : "c-list");
    return session.layout === "grid" ? "c-grid" : "c-list";
  }

  function renderLiveModal() {
    const RX = W.rx;
    const m = session.modal;
    if (!m) return "";
    if (m.type === "new-folder") {
      return `<div class="modal-backdrop"><form class="modal new-folder-modal" role="dialog" aria-modal="true" aria-labelledby="new-folder-title" data-name-scope data-live-form="new-folder"><h2 id="new-folder-title">New folder</h2><label class="sr-only" for="new-folder-name">Folder name</label><input class="key-input wide rx-text" id="new-folder-name" placeholder="Folder name" value="" maxlength="300" autocomplete="off" spellcheck="false"><div class="rx-error" aria-live="polite"></div><div class="modal-actions"><button class="btn" type="button" data-action="close-modal">Cancel</button><button class="btn primary" type="submit" data-create disabled>Create</button></div></form></div>`;
    }
    if (m.type === "rename-file") {
      const file = session.files.find((f) => f.id === m.id);
      if (!file) return "";
      return `<div class="modal-backdrop"><form class="modal rename-modal" role="dialog" aria-modal="true" aria-labelledby="rename-title" data-live-form="rename-file"><h2 id="rename-title">Rename file</h2><label class="sr-only" for="rename-name">New name</label><input class="key-input wide rx-text" id="rename-name" value="${W.esc(file.name)}" maxlength="300" autocomplete="off" spellcheck="false"><div class="rx-error" aria-live="polite"></div><p class="muted small-print">Existing share links keep the old name.</p><div class="modal-actions"><button class="btn" type="button" data-action="close-modal">Cancel</button><button class="btn primary" type="submit" disabled>Rename</button></div></form></div>`;
    }
    if (m.type === "rename-folder") {
      const base = nameOf(m.path);
      return `<div class="modal-backdrop"><form class="modal rename-modal" role="dialog" aria-modal="true" aria-labelledby="rename-folder-title" data-live-form="rename-folder"><h2 id="rename-folder-title">Rename folder</h2><label class="sr-only" for="rename-folder-name">New name</label><input class="key-input wide rx-text" id="rename-folder-name" value="${W.esc(base)}" maxlength="300" autocomplete="off" spellcheck="false"><div class="rx-error" aria-live="polite"></div><div class="modal-actions"><button class="btn" type="button" data-action="close-modal">Cancel</button><button class="btn primary" type="submit" disabled>Rename</button></div></form></div>`;
    }
    if (m.type === "move") {
      const allPaths = session.folders.map((f) => f.path);
      if (m.kind === "folder") {
        const currentPath = parentOf(m.path);
        const disabledPaths = [currentPath, m.path, ...allPaths.filter((p) => p.startsWith(`${m.path}/`))];
        return RX.moveDialog({ title: `Move “${nameOf(m.path)}”`, paths: allPaths, currentPath, disabledPaths });
      }
      const targets = session.files.filter((f) => m.ids.includes(f.id));
      const title = targets.length === 1 ? `Move “${targets[0].name}”` : `Move ${targets.length} files`;
      const uniqueFolders = [...new Set(targets.map((f) => f.folder))];
      const currentPath = uniqueFolders.length === 1 ? uniqueFolders[0] : "__none__";
      const disabledPaths = uniqueFolders.length === 1 ? [uniqueFolders[0]] : [];
      return RX.moveDialog({ title, paths: allPaths, currentPath, disabledPaths });
    }
    if (m.type === "folder-trash") {
      const name = nameOf(m.path);
      const count = session.files.filter((f) => f.folder === m.path || f.folder.startsWith(`${m.path}/`)).length;
      const heading = count > 0 ? `Move ${name} and its ${count} ${count === 1 ? "file" : "files"} to trash?` : `Move ${name} to trash?`;
      const msg = count > 0 ? `The ${count} ${count === 1 ? "file moves" : "files move"} to Trash and stay there for 30 days.` : "This empty folder will be removed.";
      return `<div class="modal-backdrop"><div class="modal ask-modal" role="alertdialog" aria-modal="true" aria-labelledby="folder-trash-title" aria-describedby="folder-trash-text"><h2 id="folder-trash-title">${W.esc(heading)}</h2><p class="ask-message" id="folder-trash-text">${W.esc(msg)}</p><div class="modal-actions"><button class="btn" type="button" data-action="close-modal">Cancel</button><button class="btn danger-solid" type="button" data-action="confirm-folder-trash">Move to trash</button></div></div></div>`;
    }
    if (m.type === "delete") {
      const targets = session.trash.filter((f) => m.ids.includes(f.id));
      const heading = targets.length === 1 ? `Delete ${targets[0].name} forever?` : `Delete ${targets.length} files forever?`;
      const msg = targets.length === 1
        ? "This file will be permanently removed from 0G Storage, and any share links to it will stop working."
        : `These ${targets.length} files will be permanently removed from 0G Storage, and any share links to them will stop working.`;
      return `<div class="modal-backdrop"><div class="modal ask-modal" role="alertdialog" aria-modal="true" aria-labelledby="delete-title" aria-describedby="delete-text"><h2 id="delete-title">${W.esc(heading)}</h2><p class="ask-message" id="delete-text">${W.esc(msg)}</p><div class="modal-actions"><button class="btn" type="button" data-action="close-modal">Cancel</button><button class="btn danger-solid" type="button" data-action="confirm-delete">Delete forever</button></div></div></div>`;
    }
    if (m.type === "empty-trash") {
      const n = session.trash.length;
      const msg = `All ${n} ${n === 1 ? "file" : "files"} in Trash will be permanently removed from 0G Storage, and any share links to ${n === 1 ? "it" : "them"} will stop working.`;
      return `<div class="modal-backdrop"><div class="modal ask-modal" role="alertdialog" aria-modal="true" aria-labelledby="empty-trash-title" aria-describedby="empty-trash-text"><h2 id="empty-trash-title">Empty trash?</h2><p class="ask-message" id="empty-trash-text">${W.esc(msg)}</p><div class="modal-actions"><button class="btn" type="button" data-action="close-modal">Cancel</button><button class="btn danger-solid" type="button" data-action="confirm-empty-trash">Empty trash</button></div></div></div>`;
    }
    if (m.type === "add-tag") {
      const targets = session.files.filter((f) => m.ids.includes(f.id));
      const total = targets.length;
      const title = total === 1 ? `Tag ${targets[0].name}` : `Tag ${total} files`;
      const toOpt = (kind) => (tag) => {
        const n = targets.filter((f) => f.tags.includes(tag.id)).length;
        return { id: tag.id, name: tag.name, kind, state: n === 0 ? "none" : n === total ? "all" : "some", n, total };
      };
      const model = RX.tagModel({ own: session.ownTags.map(toOpt("own")), topics: session.topicTags.map(toOpt("topic")) });
      return `<div class="modal-backdrop"><div class="rx-tag-dialog" role="dialog" aria-modal="true" aria-labelledby="tag-title"><h2 id="tag-title">${W.esc(title)}</h2><label class="searchbox rx-tag-search">${RX.icons.search}<input id="rx-tag-q" type="text" role="combobox" aria-expanded="true" aria-controls="rx-tag-list" aria-autocomplete="list" aria-label="Tag name" placeholder="Find or create a tag" maxlength="40" autocomplete="off" spellcheck="false" value=""></label><div class="rx-tag-list" id="rx-tag-list" role="listbox" tabindex="-1" aria-multiselectable="true" aria-labelledby="tag-title">${RX.tagListHtml({ model })}</div><div class="modal-actions"><button type="button" class="btn" data-action="close-modal">Cancel</button><button type="button" class="btn primary" id="rx-tag-apply" disabled data-action="apply-tags">Apply</button></div></div></div>`;
    }
    if (m.type === "preview") {
      const file = session.files.find((f) => f.id === m.id) || session.trash.find((f) => f.id === m.id);
      if (!file) return "";
      const day = file.date.split(",")[0];
      const media = file.picture
        ? `<img class="preview-media" src="${W.pictures[file.picture]}" alt="${W.esc(file.name)}" width="800" height="600">`
        : `<div class="rx-empty">${W.fileIcon(file, true)}<p>${W.esc(file.name)}</p></div>`;
      return `<div class="modal-backdrop"><div class="modal preview-modal" role="dialog" aria-modal="true" aria-label="${W.esc(file.name)}"><div class="preview-head"><div class="preview-title"><span class="preview-name" title="${W.esc(file.name)}">${W.esc(file.name)}</span><span class="muted rx-preview-meta" title="root ${W.esc(file.root || "0x4f8a07…1c2d9e")}">${file.size} · ${day} · root ${W.esc(file.root || "0x4f8a07…1c2d9e")}</span></div><div class="preview-actions"><button class="btn small" aria-label="Download" title="Download" data-action="preview-download">${RX.icon("download")}<span class="label">Download</span></button><button class="btn small" aria-label="Share" title="Share" data-action="preview-share">${RX.icon("share")}<span class="label">Share</span></button><button class="btn small icon-only" aria-label="Close preview" title="Close preview" data-action="close-modal">${W.icon("close")}</button></div></div><div class="preview-body">${media}</div></div></div>`;
    }
    if (m.type === "share") {
      const file = session.files.find((f) => f.id === m.id);
      if (!file) return "";
      const days = m.days || 1;
      const ends = expiryDate(days);
      const seg = [1, 3, 7].map((d) => `<button type="button" role="radio" aria-checked="${d === days}" tabindex="${d === days ? 0 : -1}" data-share-days="${d}">${d === 1 ? "1 day" : `${d} days`}</button>`).join("");
      return `<div class="modal-backdrop"><div class="modal rx-share" role="dialog" aria-modal="true" aria-label="Create a link"><h2>Create a link to ${W.esc(file.name)}</h2><div class="banner warn">${W.icon("alert")}<span>Anyone with this link can download the file.</span></div><div class="field-row"><span class="field-label" id="expires-label">Expires</span><div class="rx-seg" role="radiogroup" aria-label="Expires">${seg}</div><small>Expires on ${ends}. This cannot be changed after the link is created.</small></div><p class="small-print">Your account pays for downloads made through this link.</p><div class="modal-actions"><button class="btn" type="button" data-action="close-modal">Cancel</button><button class="btn primary" type="button" data-action="confirm-share">Create link</button></div></div></div>`;
    }
    if (m.type === "share-done") {
      const file = session.files.find((f) => f.id === m.id);
      if (!file) return "";
      const ends = expiryDate(m.days || 1);
      return `<div class="modal-backdrop"><div class="modal rx-share" role="dialog" aria-modal="true" aria-label="Link to ${W.esc(file.name)}"><h2>Link to ${W.esc(file.name)}</h2><div class="share-link-box"><input class="key-input wide mono" readonly aria-label="Link" value="https://drive.example.com/#s=Q8xT2v-mN4pL7cR1…"></div><p class="small-print">Expires on ${ends}.</p><div class="modal-actions"><button class="btn" type="button" data-action="close-modal">Done</button><button class="btn primary" type="button" data-action="copy-share-link">${RX.icons.copy}Copy link and close</button></div></div></div>`;
    }
    if (m.type === "add-funds") {
      return `<div class="modal-backdrop"><div class="modal funds-modal" role="dialog" aria-modal="true" aria-label="Add funds"><h2>Add funds</h2><div class="account-funds"><div class="funds-balance" role="status"><span class="muted">Account ID</span><span><code>acct-4f8a…1c2d</code> <button class="btn small" type="button" data-action="copy-account-id">${RX.icons.copy}Copy</button></span></div><div class="funds-balance" role="status"><span class="muted">Balance</span><span><strong>$${session.balance.toFixed(2)}</strong><span class="muted"> · about ${Math.max(1, Math.round(session.balance / 1.5))} weeks left at current usage</span></span></div><form class="banner-actions funds-form" data-live-form="add-funds"><label class="funds-amount"><span aria-hidden="true">$</span><input class="key-input rx-text" id="funds-amount" inputmode="decimal" aria-label="Amount in US dollars" value="25"></label><button class="btn primary" type="submit">Add funds by card</button></form><p class="muted small-print">Card payments are processed by 0G Pay and Stripe. Use your account ID to request testnet funds from 0G.</p></div><div class="modal-actions"><button class="btn" type="button" data-action="close-modal">Close</button></div></div></div>`;
    }
    if (m.type === "password") {
      return `<div class="modal-backdrop"><form class="modal" role="dialog" aria-modal="true" aria-labelledby="pw-title" data-live-form="password"><h2 id="pw-title">${session.hasPassword ? "Change recovery password" : "Set a recovery password"}</h2><p class="muted">Opens your drive in read-only mode if you lose your wallet. Because anyone can try to guess it and no one can reset it, use several unrelated words.</p><div class="rx-field"><label class="rx-field-label" for="pw-new">New password (at least 12 characters)</label><input class="key-input wide rx-text" id="pw-new" type="password"></div><div class="rx-field"><label class="rx-field-label" for="pw-again">Confirm password</label><input class="key-input wide rx-text" id="pw-again" type="password"></div><div class="rx-error" aria-live="polite"></div><div class="modal-actions"><button class="btn" type="button" data-action="close-modal">Cancel</button><button class="btn primary" type="submit" disabled>Set password</button></div></form></div>`;
    }
    return "";
  }

  function renderLiveSettings() {
    const RX = W.rx;
    const ok = (text) => `<span class="sec-ok"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>${text}</span>`;
    const row = (label, value, act = "") => `<div class="rx-row${act ? "" : " rx-row-no-act"}"><div class="rx-row-info"><dt>${label}</dt>${value !== "" ? `<dd>${value}</dd>` : ""}</div>${act ? `<dd class="rx-act">${act}</dd>` : '<dd class="rx-act"></dd>'}</div>`;
    const labelPair = (wide, phone) => `<span class="rx-wide-label">${wide}</span><span class="rx-phone-label">${phone}</span>`;
    const section = (id, title, intro, rows) => `<section class="rx-section" id="${id}" aria-labelledby="s-${id}"><h2 id="s-${id}">${title}</h2>${intro ? `<p>${intro}</p>` : ""}<dl class="rx-rows">${rows.join("")}</dl></section>`;
    const seg = (options, chosen, label) => `<div class="rx-seg" role="radiogroup" aria-label="${label}">${options.map((option) => `<button role="radio" aria-checked="${option === chosen}" tabindex="${option === chosen ? 0 : -1}">${option}</button>`).join("")}</div>`;
    const weeks = Math.max(1, Math.round(session.balance / 1.5));
    return `<div class="rx-settings">
      ${section("account", "Account and funds", "", [
        row("Account", `${ok("Active")} · ana@example.com`, `<button class="btn small" data-action="copy-account-id">${labelPair("Copy account ID", "Copy ID")}</button>`),
        row("Balance", `<strong>$${session.balance.toFixed(2)}</strong> <span class="muted">· about ${weeks} weeks left<span class="rx-wide-label"> at current usage</span></span>`, '<button class="btn small primary" data-action="open-add-funds">Add funds</button>'),
        row("Wallet", `<span class="rx-wallet-val"><span class="rx-wallet-addr"><code title="0x5b2e8c7d19a4f03b6e21c58d7a90b4e3f141d9a0">0x5b2e8c…41d9a0</code><button class="rx-more rx-tip" aria-label="Copy wallet address" title="Copy wallet address" data-tip="Copy wallet address" data-action="copy-wallet">${RX.icon("copy")}</button></span><span class="muted rx-wallet-bal">· 0.2500 0G</span></span>`, `<button class="btn small" aria-label="Switch wallet or account"${W.go("c-wallet-picker")}>${labelPair("Switch wallet or account", "Switch")}</button>`),
        row("Session", "This browser", `<button class="btn small danger"${W.go("c-start")}>Disconnect</button>`),
      ])}
      ${section("security", "Security and recovery", "", [
        row("Recovery", `${ok("On")} <span class="muted">· open this drive on a new device with your wallet</span>`),
        row("Password", `${session.hasPassword ? ok("Set") : "Not set"} <span class="muted">· opens this drive in read-only mode if you lose your wallet</span>`, `<button class="btn small" data-action="open-password">${session.hasPassword ? "Change" : "Set"}</button>`),
        row("Key file", '<span class="muted">Anyone with this file can read all your files. Store it offline.</span>', '<button class="btn small" data-action="export-key">Export</button>'),
      ])}
      ${section("search", "Search and on-device AI", "", [`<div class="rx-row rx-row-toggle"><div class="rx-row-info"><dt>${RX.check("Smart search and organize", { text: "Smart search and organize", checked: session.smartSearch, attrs: 'data-action="smart-search"' })}</dt><dd class="muted">When off, search matches file names only. When on, downloads about 250 MB of models once and runs them on this device.</dd></div></div>`])}
      ${section("appearance", "Appearance", "", [
        row("Theme", "", seg(["Dark", "Light"], W.dark() ? "Dark" : "Light", "Theme")),
        row("Language", "", RX.select({ label: "Language", value: "English", options: ["English"] })),
      ])}
      ${section("network", "Network", "", [row("Chain", "0G Galileo Testnet (16602) · Storage V2", '<a class="btn small" href="#">Get testnet 0G</a>')])}
    </div>`;
  }

  function selectionEndTarget(endedSelection) {
    if (!endedSelection) return [];
    const toggled = session.lastToggled ? [`[data-file-id="${CSS.escape(session.lastToggled)}"] input[type="checkbox"]`] : [];
    return [...toggled, SELECT_ALL];
  }

  function keepFocus(kept, { moved, fromModal, fromSidebar, endedSelection }) {
    if (fromModal && modalOpener) {
      const opener = modalOpener;
      modalOpener = null;
      if (W.focus.restore(root, opener)) return;
    }
    if (moved && !fromSidebar && W.focus.first(root, [PLACE_TARGET])) return;
    if (W.focus.restore(root, kept)) return;
    W.focus.first(root, moved ? [PLACE_TARGET] : [...selectionEndTarget(endedSelection), LIST_START, PLACE_TARGET]);
  }

  function renderLive({ focus = null, scrollAsk = false, initial = false } = {}) {
    const RX = W.rx;
    const active = document.activeElement;
    const kept = focus || initial ? null : W.focus.place(root, active);
    const fromModal = Boolean(kept && active.closest(".modal-backdrop"));
    const fromSidebar = Boolean(kept && active.closest(".sidebar"));
    const restoreView = initial ? null : W.view.keep(root);
    const menuFor = session.menu ? session.menu.id : null;
    const selectedArr = [...session.selected];
    const failedCount = session.activity.filter((e) => e.failed).length;
    const sidebar = {
      view: session.view === "search" ? "search" : session.view,
      folder: session.view === "drive" && session.folder ? session.folder : null,
      trash: session.trash.length,
      attention: failedCount,
      open: session.navOpen,
      tree: session.folders.map((f) => f.path),
      expanded: session.expandedFolders,
      treeOpen: session.driveTreeOpen,
    };
    const header = {
      pills: [{ text: "Testnet" }],
      navOpen: session.navOpen,
      query: session.searchQuery,
      searchOpen: session.searchOpen || Boolean(session.searchQuery),
    };
    let bar = {};
    let body = "";
    if (session.view === "search") {
      const q = session.searchQuery.trim();
      const baseMatches = baseFilesForSession();
      const matches = visibleFilesForSession();
      const typeFilter = { value: session.typeFilter, counts: RX.typeCounts(baseMatches) };
      const where = Object.fromEntries(matches.map((f) => [f.id, { folder: f.folder ? nameOf(f.folder) : "My drive", path: f.folder }]));
      if (!baseMatches.length) {
        bar = { crumbs: [["Search results"]] };
        body = RX.empty({ glyph: "search", text: `No files match “${W.esc(q)}”.`, action: '<button class="btn small" data-action="clear-search">Clear search</button>' });
      } else if (!matches.length) {
        bar = { crumbs: [["Search results"]], place: `0 files match “${W.esc(q)}”`, view: session.layout, listGo: "c-search", gridGo: "c-search-grid", typeFilter };
        const emptyText = session.typeFilter.size === 1
          ? `No ${RX.typeEmptyNoun(session.typeFilter)} match “${W.esc(q)}”.`
          : `No matching files for “${W.esc(q)}”.`;
        body = RX.empty({ glyph: "filter", text: emptyText, action: '<button type="button" class="btn small" data-action="clear-type-filter">Clear filter</button>' });
      } else {
        bar = { crumbs: [["Search results"]], place: `${matches.length} ${matches.length === 1 ? "file matches" : "files match"} “${W.esc(q)}”`, view: session.layout, listGo: "c-search", gridGo: "c-search-grid", typeFilter };
        body = session.layout === "grid"
          ? RX.grid({ files: matches, folders: [], selected: selectedArr, where, menuFor, selectAllState: selectAllStateOf(matches), fileMenuItems: LIVE_FILE_MENU })
          : RX.list({ files: matches, folders: [], selected: selectedArr, where, menuFor, sortBy: session.sort.files.key, sortDir: session.sort.files.dir, selectAllState: selectAllStateOf(matches), fileMenuItems: LIVE_FILE_MENU });
      }
    } else if (session.view === "trash") {
      if (!session.trash.length) {
        bar = { crumbs: [["My drive", "c-list", ""], ["Trash"]] };
        body = RX.empty({ glyph: "trash", text: "Deleted files stay here for 30 days." });
      } else {
        const baseTrash = baseFilesForSession();
        const curTrash = visibleFilesForSession();
        const typeFilter = { value: session.typeFilter, counts: RX.typeCounts(baseTrash) };
        bar = { crumbs: [["My drive", "c-list", ""], ["Trash"]], place: "Files in trash are deleted forever after 30 days.", actions: '<div class="rx-fab" role="group" aria-label="Trash actions"><button class="btn small danger" data-action="empty-trash">Empty trash</button></div>', view: session.layout, listGo: "c-trash", gridGo: "c-trash-grid", typeFilter };
        if (!curTrash.length && session.typeFilter.size > 0) {
          const emptyText = session.typeFilter.size === 1
            ? `No ${RX.typeEmptyNoun(session.typeFilter)} in Trash.`
            : "No matching files in Trash.";
          body = RX.empty({ glyph: "filter", text: emptyText, action: '<button type="button" class="btn small" data-action="clear-type-filter">Clear filter</button>' });
        } else {
          body = session.layout === "grid"
            ? RX.grid({ files: curTrash, folders: [], selected: selectedArr, trash: true, menuFor, selectAllState: selectAllStateOf(curTrash) })
            : RX.list({ files: curTrash, folders: [], selected: selectedArr, trash: true, menuFor, sortBy: session.sort.files.key, sortDir: session.sort.files.dir, selectAllState: selectAllStateOf(curTrash) });
        }
      }
    } else if (session.view === "tags") {
      const allTags = [...session.ownTags, ...session.topicTags];
      const groupsData = [];
      for (const tag of allTags) {
        const tagged = sortFilesList(session.files.filter((f) => f.tags.includes(tag.id)));
        if (tagged.length) groupsData.push([tag.name, tagged]);
      }
      const untagged = sortFilesList(session.files.filter((f) => f.folder === "" && !f.tags.length));
      if (untagged.length) groupsData.push(["No tag", untagged]);
      bar = { crumbs: [["Tags"]] };
      if (!groupsData.length) {
        body = RX.empty({ glyph: "folder", text: "No files in your drive yet." });
      } else {
        const shell = RX.list({ files: [], folders: [], selectAllState: selectAllStateOf(session.files), sortBy: session.sort.files.key, sortDir: session.sort.files.dir });
        const groups = groupsData.map(([tagName, files]) => `<tbody class="rx-tag-group"><tr><th colspan="2" scope="rowgroup"><h2>${W.esc(tagName)}</h2></th><td class="col-wide"></td><td class="col-wide"></td><td></td></tr>${RX.list({ files, folders: [], selected: selectedArr, menuFor, fileMenuItems: LIVE_FILE_MENU }).match(/<tbody>([\s\S]*)<\/tbody>/)[1]}</tbody>`).join("");
        body = shell.replace("<tbody></tbody>", groups);
      }
    } else if (session.view === "activity") {
      const hasFailed = session.activity.some((e) => e.failed);
      const list = session.failuresOnly ? session.activity.filter((e) => e.failed) : session.activity;
      bar = { crumbs: [["Activity"]], place: `Checked at ${session.checkedAt}`, actions: `${hasFailed ? RX.check("Failures only", { text: "Failures only", checked: session.failuresOnly, attrs: 'data-action="failures-only"' }) : ""}<button class="btn small" data-action="check-now">${W.icon("sync")}Check now</button>` };
      body = list.length
        ? RX.activity(list)
        : RX.empty({ glyph: "activity", text: session.failuresOnly ? "No failed activity." : "Uploads, moves and links show here." });
    } else if (session.view === "settings") {
      bar = { crumbs: [["Settings"]] };
      body = renderLiveSettings();
    } else {
      const crumbs = [["My drive", "c-list", ""]];
      if (session.folder) {
        const parts = session.folder.split("/");
        parts.forEach((part, index) => {
          const sub = parts.slice(0, index + 1).join("/");
          crumbs.push([part, index < parts.length - 1 ? (RX.folderScreen(sub) || "c-list") : undefined, index < parts.length - 1 ? sub : undefined]);
        });
      }
      const childFolders = sortFoldersList(
        session.folders.filter((f) => parentOf(f.path) === session.folder).map((f) => [nameOf(f.path), folderMeta(f.path), f.modified])
      );
      const baseFiles = baseFilesForSession();
      const curFiles = visibleFilesForSession();
      const filtering = session.typeFilter.size > 0;
      const shownFolders = childFolders;
      const typeFilter = { value: session.typeFilter, counts: RX.typeCounts(baseFiles) };
      bar = { crumbs, actions: RX.driveActions(), view: session.layout, listGo: "c-list", gridGo: "c-grid", typeFilter };
      const emptyFilterHtml = filtering && !curFiles.length
        ? RX.empty({
            glyph: "filter",
            text: session.typeFilter.size === 1 ? `No ${RX.typeEmptyNoun(session.typeFilter)} in this folder.` : "No matching files in this folder.",
            action: '<button type="button" class="btn small" data-action="clear-type-filter">Clear filter</button>',
            live: true,
          })
        : "";
      if (!shownFolders.length && !curFiles.length) {
        body = emptyFilterHtml || (session.folder ? RX.empty({ glyph: "folder", text: "This folder is empty." }) : RX.emptyDrive());
      } else {
        body = session.layout === "grid"
          ? RX.grid({ files: curFiles, folders: shownFolders, selected: selectedArr, menuFor, parent: session.folder, selectAllState: selectAllStateOf(curFiles), fileMenuItems: LIVE_FILE_MENU, emptyFiles: emptyFilterHtml })
          : RX.list({ files: curFiles, folders: shownFolders, selected: selectedArr, menuFor, sortBy: session.sort.files.key, sortDir: session.sort.files.dir, folderSortBy: session.sort.folders.key, folderSortDir: session.sort.folders.dir, parent: session.folder, selectAllState: selectAllStateOf(curFiles), fileMenuItems: LIVE_FILE_MENU, emptyFiles: emptyFilterHtml });
      }
    }
    if (session.announceText) body += `<span hidden data-announce="${W.esc(session.announceText)}"></span>`;
    const classes = [
      session.selected.size ? "rx-with-bar" : "",
      session.drawer ? "rx-with-drawer" : "",
      session.drawer?.open ? "rx-drawer-open" : "",
    ].filter(Boolean).join(" ");
    const hadSidebar = Boolean(root.querySelector(".sidebar.open"));
    const hadAsk = Boolean(root.querySelector(".rx-assist"));
    const hadTagDialog = Boolean(root.querySelector(".rx-tag-dialog"));
    const hadTypeMenu = Boolean(root.querySelector(".rx-type-menu:not([hidden])"));
    const prevToastId = Number(root.querySelector(".rx-toasts .toast")?.dataset.toastId || 0);
    const bottom = [
      session.selected.size ? RX.selbar({ count: session.selected.size, trash: session.view === "trash" }) : "",
      session.drawer ? RX.drawer({ ...session.drawer, toggle: "c-uploading" }) : "",
      session.toast && !session.modal ? RX.toasts([session.toast]) : "",
    ].join("");
    const assist = session.ask.open ? RX.assist({ mode: session.ask.mode, turns: session.ask.turns, source: session.ask.source }) : "";
    const overlay = renderLiveModal();
    root.innerHTML = RX.page({ header, sidebar, bar, body, assist, overlay, bottom, classes });
    W.floatActions.place(root);
    if (session.typeMenuOpen) {
      const typeWrap = root.querySelector(".rx-type-wrap");
      if (typeWrap) {
        setTypeMenuOpen(typeWrap, true);
        if (hadTypeMenu) {
          typeWrap.querySelector(".rx-type-menu")?.classList.add("rx-settled");
          typeWrap.querySelector(".rx-type-backdrop")?.classList.add("rx-settled");
        }
      } else {
        session.typeMenuOpen = false;
      }
    }
    if (hadSidebar && session.navOpen) {
      root.querySelector(".sidebar.open")?.classList.add("rx-settled");
      root.querySelector(".nav-backdrop")?.classList.add("rx-settled");
    }
    if (hadAsk && session.ask.open) {
      root.querySelector(".rx-assist")?.classList.add("rx-settled");
      root.querySelector(".rx-ask-scrim")?.classList.add("rx-settled");
    }
    if (hadTagDialog && session.modal?.type === "add-tag") {
      root.querySelector(".rx-tag-dialog")?.classList.add("rx-settled");
    }
    if (session.toast && !session.modal) {
      const toastEl = root.querySelector(".rx-toasts .toast");
      if (toastEl) {
        toastEl.dataset.toastId = String(session.toastId);
        if (prevToastId && prevToastId === session.toastId) toastEl.classList.add("rx-settled");
      }
    }
    syncToastTimer();
    for (const box of root.querySelectorAll("[data-indeterminate]")) box.indeterminate = true;
    initTagPicker();
    current = reportStateForSession();
    currentArgs = undefined;
    if (inShell) window.parent.postMessage({ source: "0gdrive-web-review", state: current, standalone: false }, "*");
    const place = `${session.view}|${session.folder}|${session.searchQuery}`;
    const moved = renderedPlace !== null && place !== renderedPlace;
    renderedPlace = place;
    const endedSelection = renderedSelection > 0 && session.selected.size === 0;
    renderedSelection = session.selected.size;
    if (restoreView && !moved) restoreView();
    if (typeof focus === "function") focus();
    else if (focus) W.focus.first(root, [focus].flat());
    else if (session.modal) {
      if (session.modal.type === "new-folder") root.querySelector("#new-folder-name")?.focus();
      else if (session.modal.type === "rename-file") { const inp = root.querySelector("#rename-name"); inp?.focus(); inp?.select(); }
      else if (session.modal.type === "rename-folder") { const inp = root.querySelector("#rename-folder-name"); inp?.focus(); inp?.select(); }
      else if (session.modal.type === "add-tag") root.querySelector("#rx-tag-q")?.focus({ preventScroll: true });
      else W.focus.intoDialog(root);
    } else if (kept) keepFocus(kept, { moved, fromModal, fromSidebar, endedSelection });
    W.focus.hold(root);
    W.view.reveal(document.activeElement);
    if (scrollAsk) {
      const log = root.querySelector(".rx-ask-log");
      if (log) log.scrollTop = log.scrollHeight;
    }
    announce();
    session.announceText = "";
    if (!initial) report(undefined);
  }

  function openLiveModal(modal) {
    const active = document.activeElement;
    modalOpener = W.focus.place(root, active?.closest?.(".rx-menu") ? active.closest(".rx-anchor").querySelector(":scope > .rx-more") : active);
    session.menu = null;
    session.typeMenuOpen = false;
    setToast(null);
    session.modal = modal;
    renderLive();
  }

  const FIRST_ROW_MENU_ITEM = '.rx-menu [role="menuitem"]';
  const rowMenuButton = ({ kind, id }) => `${kind === "folder" ? `[data-folder-path="${CSS.escape(id)}"]` : `[data-file-id="${CSS.escape(id)}"]`} .rx-anchor > .rx-more`;

  function closeLiveMenu() {
    const button = rowMenuButton(session.menu);
    session.menu = null;
    renderLive({ focus: button });
  }

  function closeLiveModal() {
    if (!session?.modal) return false;
    session.modal = null;
    const restore = modalOpener;
    modalOpener = null;
    renderLive({ focus: () => W.focus.back(root, restore) });
    return true;
  }

  const SELECTION_ACTION_EXCLUDE = ".row-actions, .rx-row-icons, .rx-row-more, .rx-overlay, .rx-corner, .rx-anchor, .rx-more, .rx-menu, .acts, .tile-actions, .tile-acts, .kebab, .menu, .link.in-text";

  function clearSelection() {
    if (!session) return;
    session.selected.clear();
    session.selectionAnchorId = null;
    session.selectionAnchorIdx = -1;
  }

  function getVisibleSelectableItems() {
    return [...root.querySelectorAll(".rx-files tr[data-file-id], .rx-files .tile[data-file-id]")];
  }

  function applyFileSelection(holder, event) {
    const id = holder.dataset.fileId;
    if (!id) return;
    session.lastToggled = id;
    const items = getVisibleSelectableItems();
    const clickedIdx = items.indexOf(holder);
    const hasCtrlOrMeta = Boolean(event.ctrlKey || event.metaKey);
    if (event.shiftKey) {
      let anchorIdx = -1;
      if (session.selectionAnchorId) {
        if (
          session.selectionAnchorIdx >= 0 &&
          session.selectionAnchorIdx < items.length &&
          items[session.selectionAnchorIdx].dataset.fileId === session.selectionAnchorId
        ) {
          anchorIdx = session.selectionAnchorIdx;
        } else {
          anchorIdx = items.findIndex((el) => el.dataset.fileId === session.selectionAnchorId);
        }
      }
      if (anchorIdx === -1 || clickedIdx === -1) {
        if (hasCtrlOrMeta) session.selected.add(id);
        else session.selected = new Set([id]);
        session.selectionAnchorId = id;
        session.selectionAnchorIdx = clickedIdx;
      } else {
        const start = Math.min(anchorIdx, clickedIdx);
        const end = Math.max(anchorIdx, clickedIdx);
        const rangeIds = [];
        for (let i = start; i <= end; i++) {
          const rid = items[i].dataset.fileId;
          if (rid) rangeIds.push(rid);
        }
        if (hasCtrlOrMeta) {
          for (const rid of rangeIds) session.selected.add(rid);
        } else {
          session.selected = new Set(rangeIds);
        }
      }
    } else {
      if (session.selected.has(id)) session.selected.delete(id);
      else session.selected.add(id);
      if (session.selected.size === 0) {
        session.selectionAnchorId = null;
        session.selectionAnchorIdx = -1;
      } else {
        session.selectionAnchorId = id;
        session.selectionAnchorIdx = clickedIdx;
      }
    }
    session.menu = null;
    renderLive();
  }

  function openFolder(path) {
    session.view = "drive";
    session.folder = path;
    session.typeFilter = new Set();
    session.typeMenuOpen = false;
    clearSelection();
    session.menu = null;
    session.navOpen = false;
    session.searchQuery = "";
    session.searchOpen = false;
    for (const anc of ancestorsOf(path)) session.expandedFolders.add(anc);
    renderLive();
  }

  function validateNewFolder(input) {
    const scope = input.closest("[data-name-scope]");
    const btn = scope?.querySelector("[data-create]");
    const errBox = scope?.querySelector(".rx-error");
    if (!btn || !errBox) return false;
    const name = input.value.trim();
    let problem = "";
    if (name.includes("/")) problem = "The name can’t contain “/”.";
    else if (name && session.folders.some((f) => parentOf(f.path) === session.folder && nameOf(f.path).toLowerCase() === name.toLowerCase())) {
      problem = `A folder named “${W.esc(name)}” already exists here.`;
    }
    if (problem) {
      input.setAttribute("aria-invalid", "true");
      input.setAttribute("aria-describedby", "new-folder-error");
      errBox.innerHTML = `<p class="error-text" id="new-folder-error" role="alert">${W.icon("alert")}${problem}</p>`;
    } else {
      input.removeAttribute("aria-invalid");
      input.removeAttribute("aria-describedby");
      errBox.replaceChildren();
    }
    btn.disabled = !name || Boolean(problem);
    return !btn.disabled;
  }

  function submitNewFolder() {
    const input = root.querySelector("#new-folder-name");
    if (!input || !validateNewFolder(input)) return;
    const name = input.value.trim();
    const newPath = session.folder ? `${session.folder}/${name}` : name;
    session.folders.push({ path: newPath, modified: nowStamp() });
    if (session.folder) {
      session.expandedFolders.add(session.folder);
      for (const anc of ancestorsOf(session.folder)) session.expandedFolders.add(anc);
    }
    addActivity("folderPlus", `Created folder <b>${W.esc(name)}</b>${session.folder ? ` in ${W.esc(nameOf(session.folder))}` : ""}.`);
    session.modal = null;
    session.announceText = `Folder ${name} created.`;
    renderLive({ focus: () => root.querySelector(`.folder-open[data-folder-path="${CSS.escape(newPath)}"]`)?.focus() });
  }

  function validateRename(input) {
    const form = input.closest("form");
    const btn = form?.querySelector('button[type="submit"]');
    const errBox = form?.querySelector(".rx-error");
    if (!btn || !errBox || !session.modal) return false;
    const name = input.value.trim();
    let problem = "";
    let unchanged = false;
    if (session.modal.type === "rename-file") {
      const file = session.files.find((f) => f.id === session.modal.id);
      unchanged = Boolean(file && name === file.name);
      if (name.includes("/")) problem = "The name can’t contain “/”.";
      else if (name && !unchanged && session.files.some((f) => f.id !== file?.id && f.folder === file?.folder && f.name.toLowerCase() === name.toLowerCase())) {
        problem = `A file named “${W.esc(name)}” already exists here.`;
      }
    } else if (session.modal.type === "rename-folder") {
      const oldPath = session.modal.path;
      const oldBase = nameOf(oldPath);
      const parent = parentOf(oldPath);
      unchanged = name === oldBase;
      if (name.includes("/")) problem = "The name can’t contain “/”.";
      else if (name && !unchanged && session.folders.some((f) => f.path !== oldPath && parentOf(f.path) === parent && nameOf(f.path).toLowerCase() === name.toLowerCase())) {
        problem = `A folder named “${W.esc(name)}” already exists here.`;
      }
    }
    if (problem) {
      input.setAttribute("aria-invalid", "true");
      input.setAttribute("aria-describedby", "rename-error");
      errBox.innerHTML = `<p class="error-text" id="rename-error" role="alert">${W.icon("alert")}${problem}</p>`;
    } else {
      input.removeAttribute("aria-invalid");
      input.removeAttribute("aria-describedby");
      errBox.replaceChildren();
    }
    btn.disabled = !name || unchanged || Boolean(problem);
    return !btn.disabled;
  }

  function submitRename() {
    const input = root.querySelector("#rename-name, #rename-folder-name");
    if (!input || !validateRename(input)) return;
    const newName = input.value.trim();
    if (session.modal.type === "rename-file") {
      const file = session.files.find((f) => f.id === session.modal.id);
      if (!file) return;
      const oldName = file.name;
      file.name = newName;
      addActivity("rename", `Renamed <b>${W.esc(oldName)}</b> to <b>${W.esc(newName)}</b>.`);
      session.modal = null;
      setToast({
        text: `Renamed to ${newName}`,
        action: "Undo",
        undo: () => { file.name = oldName; },
      });
      renderLive();
    } else if (session.modal.type === "rename-folder") {
      const oldPath = session.modal.path;
      const parent = parentOf(oldPath);
      const newPath = parent ? `${parent}/${newName}` : newName;
      const rewrite = (p) => (p === oldPath ? newPath : p.startsWith(`${oldPath}/`) ? `${newPath}${p.slice(oldPath.length)}` : p);
      const snapFolders = session.folders.map((f) => ({ ...f }));
      const snapFiles = session.files.map((f) => ({ ...f, tags: [...f.tags] }));
      const snapFolder = session.folder;
      for (const f of session.folders) f.path = rewrite(f.path);
      for (const f of session.files) f.folder = rewrite(f.folder);
      session.folder = rewrite(session.folder);
      session.expandedFolders = new Set([...session.expandedFolders].map(rewrite));
      addActivity("rename", `Renamed folder <b>${W.esc(nameOf(oldPath))}</b> to <b>${W.esc(newName)}</b>.`);
      session.modal = null;
      setToast({
        text: `Renamed to ${newName}`,
        action: "Undo",
        undo: () => { session.folders = snapFolders; session.files = snapFiles; session.folder = snapFolder; },
      });
      renderLive();
    }
  }

  W.onMoveCommit = (destPath, addedPaths) => {
    if (!liveActive() || session.modal?.type !== "move") return false;
    const snapFolders = session.folders.map((f) => ({ ...f }));
    const snapFiles = session.files.map((f) => ({ ...f, tags: [...f.tags] }));
    const snapFolder = session.folder;
    const snapExpanded = new Set(session.expandedFolders);
    const stamp = nowStamp();
    for (const p of addedPaths || []) {
      if (!session.folders.some((f) => f.path === p)) {
        session.folders.push({ path: p, modified: stamp });
        for (const anc of ancestorsOf(p)) session.expandedFolders.add(anc);
      }
    }
    const destLabel = nameOf(destPath);
    if (session.modal.kind === "folder") {
      const oldPath = session.modal.path;
      const base = nameOf(oldPath);
      const newPath = destPath ? `${destPath}/${base}` : base;
      const rewrite = (p) => (p === oldPath ? newPath : p.startsWith(`${oldPath}/`) ? `${newPath}${p.slice(oldPath.length)}` : p);
      for (const f of session.folders) f.path = rewrite(f.path);
      for (const f of session.files) f.folder = rewrite(f.folder);
      session.folder = rewrite(session.folder);
      session.expandedFolders = new Set([...session.expandedFolders].map(rewrite));
      if (destPath) session.expandedFolders.add(destPath);
      addActivity("move", `<b>${W.esc(base)}</b> moved to ${W.esc(destLabel)}.`);
      session.modal = null;
      setToast({
        text: `Moved ${base} to ${destLabel}`,
        action: "Undo",
        undo: () => { session.folders = snapFolders; session.files = snapFiles; session.folder = snapFolder; session.expandedFolders = snapExpanded; },
      });
      renderLive();
      return true;
    }
    const movedFiles = session.files.filter((f) => session.modal.ids.includes(f.id));
    for (const file of movedFiles) file.folder = destPath;
    clearSelection();
    const label = movedFiles.length === 1 ? movedFiles[0].name : `${movedFiles.length} files`;
    addActivity("move", `<b>${W.esc(label)}</b> moved to ${W.esc(destLabel)}.`);
    session.modal = null;
    setToast({
      text: `Moved ${label} to ${destLabel}`,
      action: "Undo",
      undo: () => { session.folders = snapFolders; session.files = snapFiles; session.folder = snapFolder; session.expandedFolders = snapExpanded; },
    });
    renderLive();
    return true;
  };

  function trashFiles(ids) {
    const toTrash = session.files.filter((f) => ids.includes(f.id));
    if (!toTrash.length) return;
    const snapFiles = session.files.map((f) => ({ ...f, tags: [...f.tags] }));
    const snapTrash = session.trash.map((t) => ({ ...t }));
    const idSet = new Set(ids);
    session.files = session.files.filter((f) => !idSet.has(f.id));
    const added = toTrash.map((file) => ({
      ...file,
      origFolder: file.folder,
      origTags: [...file.tags],
      from: file.folder ? `from ${nameOf(file.folder)}` : "",
      goes: "in 30 days",
      left: "30 days left",
    }));
    session.trash = [...added, ...session.trash];
    clearSelection();
    session.menu = null;
    const label = toTrash.length === 1 ? toTrash[0].name : `${toTrash.length} files`;
    addActivity("trash", `<b>${W.esc(label)}</b> moved to trash.`);
    setToast({
      text: `Moved ${label} to trash`,
      action: "Undo",
      undo: () => { session.files = snapFiles; session.trash = snapTrash; },
    });
    renderLive();
  }

  function confirmFolderTrash() {
    if (session.modal?.type !== "folder-trash") return;
    const path = session.modal.path;
    const name = nameOf(path);
    const affected = session.files.filter((f) => f.folder === path || f.folder.startsWith(`${path}/`));
    session.folders = session.folders.filter((f) => f.path !== path && !f.path.startsWith(`${path}/`));
    session.files = session.files.filter((f) => f.folder !== path && !f.folder.startsWith(`${path}/`));
    const added = affected.map((file) => ({
      ...file,
      origFolder: "",
      origTags: [...file.tags],
      from: `from ${name}`,
      goes: "in 30 days",
      left: "30 days left",
    }));
    session.trash = [...added, ...session.trash];
    if (session.folder === path || session.folder.startsWith(`${path}/`)) {
      session.folder = parentOf(path);
      clearSelection();
    }
    session.modal = null;
    addActivity("trash", `<b>${W.esc(name)}</b> moved to trash.`);
    setToast({ text: `Moved ${name} to trash` });
    renderLive();
  }

  function restoreFiles(ids) {
    const toRestore = session.trash.filter((f) => ids.includes(f.id));
    if (!toRestore.length) return;
    const idSet = new Set(ids);
    session.trash = session.trash.filter((f) => !idSet.has(f.id));
    for (const item of toRestore) {
      const targetFolder = item.origFolder && session.folders.some((f) => f.path === item.origFolder) ? item.origFolder : "";
      session.files.unshift({
        id: item.id,
        name: item.name,
        family: item.family,
        size: item.size,
        date: item.date,
        root: item.root,
        ...(item.picture ? { picture: item.picture } : {}),
        folder: targetFolder,
        tags: [...(item.origTags || [])],
      });
    }
    clearSelection();
    session.menu = null;
    const label = toRestore.length === 1 ? toRestore[0].name : `${toRestore.length} files`;
    addActivity("restore", `Restored <b>${W.esc(label)}</b> from trash.`);
    setToast({ text: `Restored ${label}` });
    renderLive();
  }

  function confirmDeleteForever() {
    if (session.modal?.type !== "delete") return;
    const targets = session.trash.filter((f) => session.modal.ids.includes(f.id));
    const idSet = new Set(session.modal.ids);
    session.trash = session.trash.filter((f) => !idSet.has(f.id));
    clearSelection();
    session.modal = null;
    const label = targets.length === 1 ? targets[0].name : `${targets.length} files`;
    addActivity("trash", `Deleted <b>${W.esc(label)}</b> forever.`);
    setToast({ text: `Deleted ${label} forever` });
    renderLive();
  }

  function confirmEmptyTrash() {
    const n = session.trash.length;
    session.trash = [];
    clearSelection();
    session.modal = null;
    addActivity("trash", `Emptied trash (${n} ${n === 1 ? "file" : "files"} deleted forever).`);
    setToast({ text: "Trash emptied" });
    renderLive();
  }

  function commitTags() {
    if (!tagState || session.modal?.type !== "add-tag") return;
    const targets = session.files.filter((f) => session.modal.ids.includes(f.id));
    session.tagSeq = Math.max(session.tagSeq, tagState.seq);
    const addedNames = [];
    let removedCount = 0;
    for (const created of tagState.created) {
      if (tagState.staged.get(created.id) === "all" && !session.ownTags.some((t) => t.id === created.id)) {
        session.ownTags.push({ id: created.id, name: created.name });
      }
    }
    const allTagLookup = new Map([...session.ownTags, ...session.topicTags].map((t) => [t.id, t.name]));
    for (const [id, nextState] of tagState.staged.entries()) {
      if (nextState === "all") {
        for (const file of targets) if (!file.tags.includes(id)) file.tags.push(id);
        const label = allTagLookup.get(id);
        if (label) addedNames.push(label);
      } else if (nextState === "none") {
        for (const file of targets) file.tags = file.tags.filter((t) => t !== id);
        removedCount++;
      }
    }
    const who = targets.length === 1 ? targets[0].name : `${targets.length} files`;
    const toastText = addedNames.length
      ? `Tagged ${who} with ${addedNames.join(", ")}`
      : removedCount
        ? `Updated tags on ${who}`
        : `Updated tags on ${who}`;
    addActivity("tag", `${W.esc(toastText)}.`);
    session.modal = null;
    clearSelection();
    setToast({ text: toastText });
    renderLive();
  }

  function triggerSimulatedUpload({ focus = null } = {}) {
    const sample = UPLOAD_SAMPLES[session.uploadSeq % UPLOAD_SAMPLES.length];
    session.uploadSeq++;
    const dest = session.view === "drive" ? session.folder : "";
    let name = `${sample.base}.${sample.ext}`;
    let suffix = 1;
    while (session.files.some((f) => f.folder === dest && f.name.toLowerCase() === name.toLowerCase())) {
      name = `${sample.base}-${suffix++}.${sample.ext}`;
    }
    const newFile = {
      id: `u${++session.fileSeq}`,
      name,
      family: sample.family,
      size: sample.size,
      date: nowStamp(),
      root: `0x${session.fileSeq.toString(16)}c4b…8e2a1f`,
      ...(sample.picture ? { picture: sample.picture } : {}),
      folder: dest,
      tags: [],
    };
    session.files.unshift(newFile);
    const prevRows = session.drawer ? session.drawer.rows : [];
    const rows = [...prevRows, { name, state: "done" }];
    session.drawer = { head: `${rows.length} of ${rows.length} uploaded`, rows, open: true };
    addActivity("check", `<b>${W.esc(name)}</b> uploaded to ${W.esc(nameOf(dest))}.`);
    renderLive({ focus });
  }

  function downloadFiles(ids) {
    const targets = session.files.filter((f) => ids.includes(f.id));
    if (!targets.length) return;
    const label = targets.length === 1 ? targets[0].name : `${targets.length} files`;
    session.menu = null;
    setToast({ text: `Downloaded ${label}` });
    renderLive();
  }

  function submitAskQuestion(text) {
    const q = (text || "").trim();
    if (!q) return;
    session.ask.open = true;
    session.ask.hasKey = true;
    session.ask.mode = "chat";
    const turn = buildAskTurn(q);
    session.ask.turns = [...session.ask.turns, turn];
    const answer = turn.answer.replace(/<button type="button" class="rx-ask-cite[\s\S]*?<\/button>|<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    session.announceText = `Answer ready: ${answer.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? answer}`;
    renderLive({ scrollAsk: true, focus: ASK_TARGET });
  }

  function handleLiveRowCommand(commandLabel, { kind, fileId, folderPath }) {
    session.menu = null;
    if (kind === "folder") {
      if (commandLabel === "Move to…") openLiveModal({ type: "move", kind: "folder", path: folderPath });
      else if (commandLabel === "Rename") openLiveModal({ type: "rename-folder", path: folderPath });
      else if (commandLabel === "Move to trash") openLiveModal({ type: "folder-trash", path: folderPath });
      return;
    }
    if (kind === "trash") {
      if (commandLabel === "Restore") restoreFiles([fileId]);
      else if (commandLabel === "Delete forever") openLiveModal({ type: "delete", ids: [fileId] });
      return;
    }
    if (commandLabel === "Download") downloadFiles([fileId]);
    else if (commandLabel === "Share") openLiveModal({ type: "share", id: fileId, days: 1 });
    else if (commandLabel === "Move to…") openLiveModal({ type: "move", kind: "file", ids: [fileId] });
    else if (commandLabel === "Add tag") openLiveModal({ type: "add-tag", ids: [fileId] });
    else if (commandLabel === "Rename") openLiveModal({ type: "rename-file", id: fileId });
    else if (commandLabel === "Move to trash") trashFiles([fileId]);
  }
  const MENU_PARENT = {
    "c-menu": "c-list",
    "c-menu-narrow": "c-list-narrow",
    "c-folder-menu": "c-list",
    "c-grid-menu": "c-grid",
    "c-grid-folder-menu": "c-grid",
    "c-trash-menu": "c-trash",
    "c-trash-grid-menu": "c-trash-grid",
    "c-phone-row-menu": "c-phone-list",
  };

  const widthOf = (state) => entries.find(([name]) => name === state)?.[2] ?? 1280;

  W.size = () => {
    const app = root.querySelector(".app");
    app.style.minHeight = "0";
    const height = Math.ceil(app.getBoundingClientRect().height);
    app.style.minHeight = "";
    const width = widthOf(current);
    return { w: width, h: Math.max(height, MIN_HEIGHT[width] ?? 0) };
  };

  function show(state, args) {
    root.innerHTML = W.screens[state](args);
    W.floatActions.place(root);
    for (const box of root.querySelectorAll("[data-indeterminate]")) box.indeterminate = true;
    initTagPicker();
    current = state;
    currentArgs = args;
    if (inShell) window.parent.postMessage({ source: "0gdrive-web-review", state, standalone: Boolean(root.querySelector(".rx-standalone")) }, "*");
    if (html.classList.contains("window")) {
      const size = W.size();
      Object.assign(root.style, { width: `${size.w}px`, height: `${size.h}px` });
    }
    W.focus.hold(root);
  }
  W.show = show;
  window.addEventListener("resize", () => W.focus.hold(root));

  function report(state) {
    requestAnimationFrame(() => window.MockupFrame.ready({ size: W.size(), state }));
  }

  const live = capture ? document.body.appendChild(Object.assign(document.createElement("div"), { className: "sr-only live-region" })) : null;
  live?.setAttribute("role", "status");

  function announce() {
    if (!live) return;
    const toasts = [...root.querySelectorAll(".rx-toasts:not(.rx-toasts-static) .toast-text")].map((toast) => toast.textContent.trim());
    const text = [root.querySelector("[data-announce]")?.dataset.announce, ...toasts].filter(Boolean).join(" ");
    const serial = ++announced;
    live.textContent = "";
    if (text) requestAnimationFrame(() => {
      if (serial === announced) live.textContent = text;
    });
  }

  function navigate(state, args) {
    if (liveEnabled && LIVE_ENTRY_STATES.has(state)) {
      const from = W.focus.place(root, document.activeElement);
      seedSessionFor(state);
      if (session.modal) modalOpener = from;
      renderLive();
      return;
    }
    if (session) session.active = false;
    clearToastTimer();
    const prev = current;
    const from = W.focus.place(root, document.activeElement);
    const prevWasModal = Boolean(!root.querySelector(".spec-page") && root.querySelector(".modal-backdrop"));
    const prevWasAsk = ASK_STATES.has(prev);
    if (MENU_PARENT[state] && !MENU_PARENT[prev]) menuOpener = from;
    beforeMenu = MENU_PARENT[state] && !MENU_PARENT[prev] ? prev : MENU_PARENT[state] ? beforeMenu : null;
    show(state, args);
    const nowIsModal = Boolean(!root.querySelector(".spec-page") && root.querySelector(".modal-backdrop"));
    const nowIsAsk = ASK_STATES.has(state);
    if (nowIsModal && !prevWasModal) {
      beforeModal = MENU_PARENT[prev] ? (beforeMenu || MENU_PARENT[prev]) : prev;
      modalOpener = MENU_PARENT[prev] ? menuOpener : from;
    } else if (!nowIsModal) beforeModal = null;
    if (nowIsAsk && !prevWasAsk) beforeAsk = prev === "c-phone-menu" ? "c-phone-list" : MENU_PARENT[prev] ? (beforeMenu || MENU_PARENT[prev]) : prev;
    else if (!nowIsAsk) beforeAsk = null;
    const placed = focusStep(state);
    if (nowIsModal && !placed) W.focus.intoDialog(root);
    else if (prevWasModal && !nowIsModal && !placed) W.focus.back(root, modalOpener);
    if (!nowIsModal) modalOpener = null;
    if (!root.contains(document.activeElement) || document.activeElement === root) {
      if (!W.focus.restore(root, from)) W.focus.first(root, [PLACE_TARGET, LIST_START, "main :is(.btn.primary, button, a[href], input, textarea)"]);
    }
    W.focus.hold(root);
    announce();
    report(undefined);
  }
  W.navigate = navigate;

  function focusStep(state) {
    const into = (selector) => {
      root.querySelector(selector)?.focus();
      return true;
    };
    if (state === "c-new-folder" || state === "c-new-folder-taken") return into("#new-folder-name");
    if (state === "c-new-folder-done") return into('.folder-row .folder-open[title="Leases"]');
    if (state === "c-move-new" || state === "c-move-new-taken") return into("#move-new-name");
    if (state.startsWith("c-upload-cancelled-all")) return into(".rx-drawer-clear");
    if (MENU_PARENT[state]) return into(FIRST_ROW_MENU_ITEM);
    if (state === "c-add-tag") {
      root.querySelector("#rx-tag-q")?.focus({ preventScroll: true });
      return true;
    }
    if (ASK_STATES.has(state)) return openAsk();
    return false;
  }

  function focusAfterCancel(at) {
    const cancels = [...root.querySelectorAll(".rx-drawer-row")].map((row) => row.querySelector(".rx-drawer-cancel"));
    const order = [...cancels.slice(at + 1), ...cancels.slice(0, Math.max(at, 0)).reverse(), root.querySelector(".rx-drawer-cancel-all"), root.querySelector(".rx-drawer-clear")];
    order.some((button) => {
      button?.focus();
      return Boolean(button) && document.activeElement === button;
    });
  }

  function initTagPicker() {
    const list = root.querySelector("#rx-tag-list");
    if (!list || !W.rx?.tagPickerData) {
      tagState = null;
      return;
    }
    if (liveActive() && session.modal?.type === "add-tag") {
      const targets = session.files.filter((f) => session.modal.ids.includes(f.id));
      const total = targets.length;
      const toOpt = (kind) => (tag) => {
        const n = targets.filter((f) => f.tags.includes(tag.id)).length;
        return { id: tag.id, name: tag.name, kind, state: n === 0 ? "none" : n === total ? "all" : "some", n, total };
      };
      tagState = {
        own: session.ownTags.map(toOpt("own")),
        topics: session.topicTags.map(toOpt("topic")),
        created: [],
        staged: new Map(),
        query: "",
        active: -1,
        opts: [],
        seq: session.tagSeq,
        total,
      };
      tagState.opts = W.rx.tagModel(tagState).opts;
      return;
    }
    const data = W.rx.tagPickerData();
    tagState = {
      own: data.own,
      topics: data.topics,
      created: [],
      staged: new Map(),
      query: "",
      active: -1,
      opts: [],
      seq: 0,
      total: 2,
    };
    tagState.opts = W.rx.tagModel(tagState).opts;
  }

  function renderTagPicker() {
    if (!tagState) return;
    const list = root.querySelector("#rx-tag-list");
    const input = root.querySelector("#rx-tag-q");
    const apply = root.querySelector("#rx-tag-apply");
    if (!list || !input || !apply) return;
    const model = W.rx.tagModel(tagState);
    tagState.opts = model.opts;
    if (tagState.active >= model.opts.length) tagState.active = model.opts.length - 1;
    list.innerHTML = W.rx.tagListHtml({ model, staged: tagState.staged, active: tagState.active });
    if (tagState.active >= 0 && tagState.active < model.opts.length) {
      input.setAttribute("aria-activedescendant", `rx-tag-opt-${tagState.active}`);
      list.querySelector(`#rx-tag-opt-${tagState.active}`)?.scrollIntoView({ block: "nearest" });
    } else {
      input.removeAttribute("aria-activedescendant");
    }
    apply.disabled = tagState.staged.size === 0;
  }

  function toggleTagOption(id) {
    if (!tagState) return;
    const created = tagState.created.find((t) => t.id === id);
    if (created) {
      tagState.created = tagState.created.filter((t) => t.id !== id);
      tagState.staged.delete(id);
      renderTagPicker();
      return;
    }
    const tag = [...tagState.own, ...tagState.topics].find((t) => t.id === id);
    if (!tag) return;
    const orig = tag.state;
    const cur = tagState.staged.has(id) ? tagState.staged.get(id) : orig;
    const next = cur === "all" ? "none" : cur === "none" && orig === "some" ? "some" : "all";
    if (next === orig) tagState.staged.delete(id);
    else tagState.staged.set(id, next);
    renderTagPicker();
  }

  function createTagFromQuery() {
    if (!tagState) return;
    const name = tagState.query.trim();
    const low = name.toLowerCase();
    if (!name) return;
    if ([...tagState.own, ...tagState.created, ...tagState.topics].some((t) => t.name.toLowerCase() === low)) return;
    const id = `own:new-${++tagState.seq}`;
    tagState.created.push({ id, name, kind: "own", state: "none", n: 0, total: tagState.total || 2 });
    tagState.staged.set(id, "all");
    tagState.query = "";
    const input = root.querySelector("#rx-tag-q");
    if (input) input.value = "";
    const model = W.rx.tagModel(tagState);
    tagState.active = model.opts.findIndex((o) => o.id === id);
    renderTagPicker();
  }

  function activateTagOption(index) {
    if (!tagState) return;
    const opt = tagState.opts[index];
    if (!opt) return;
    tagState.active = index;
    if (opt.create) createTagFromQuery();
    else toggleTagOption(opt.id);
  }

  function closeAsk() {
    navigate(beforeAsk || "c-list");
    W.focus.first(root, ASK_OPENER);
  }

  function closeMenu({ refocus = false } = {}) {
    const opener = menuOpener;
    navigate(beforeMenu || MENU_PARENT[current] || "c-list");
    if (refocus) W.focus.back(root, opener);
  }

  W.closeRowMenu = () => {
    if (liveActive() && session.menu) return closeLiveMenu();
    const button = !root.querySelector(".spec-page") && root.querySelector(".rx-anchor:has(> .rx-menu) > .rx-more");
    if (!button) return;
    const label = button.getAttribute("aria-label");
    closeMenu();
    root.querySelector(`.rx-anchor > .rx-more[aria-label="${CSS.escape(label)}"]`)?.focus();
  };

  function closeDrawer() {
    navigate(root.querySelector('.rx-nav-head [aria-label="Close navigation"]')?.dataset.go || "c-phone-list");
    W.focus.first(root, [".nav-toggle"]);
  }

  function closeModal() {
    const backdrop = !root.querySelector(".spec-page") && root.querySelector(".modal-backdrop");
    if (!backdrop) return false;
    const closeBtn = backdrop.querySelector('.preview-actions [aria-label="Close preview"][data-go], .modal-actions .btn:not(.primary, .danger-solid)[data-go]');
    if (!closeBtn) return false;
    navigate(beforeModal || closeBtn.dataset.go);
    return true;
  }

  let selectTyped = "";
  let selectTypedAt = 0;
  let selectTypedWrap = null;

  function setSelectOpen(wrap, open) {
    const btn = wrap?.querySelector(".rx-select");
    const backdrop = wrap?.querySelector(".rx-select-backdrop");
    const menu = wrap?.querySelector(".rx-select-menu");
    if (!menu) return;
    if (open) closeSelects(wrap);
    menu.hidden = !open;
    if (backdrop) backdrop.hidden = !open;
    if (btn) btn.setAttribute("aria-expanded", String(open));
  }

  function closeSelects(except = null) {
    for (const wrap of root.querySelectorAll(".rx-select-wrap")) {
      if (wrap === except) continue;
      setSelectOpen(wrap, false);
    }
  }

  function chooseSelectOption(wrap, option, { close = true, refocus = true } = {}) {
    const btn = wrap?.querySelector(".rx-select");
    const val = btn?.querySelector(".rx-select-value");
    for (const item of wrap.querySelectorAll('.rx-select-menu button[role="option"]')) {
      const selected = item === option;
      item.setAttribute("aria-selected", String(selected));
      item.classList.toggle("selected", selected);
    }
    if (val) val.textContent = option.querySelector(".rx-select-opt")?.textContent || option.textContent.trim();
    if (close) {
      setSelectOpen(wrap, false);
      if (refocus) btn?.focus();
    }
  }

  function setDriveTreeOpen(caret, open) {
    caret.setAttribute("aria-expanded", String(open));
    caret.setAttribute("aria-label", W.rx.driveTreeLabel(open));
    document.getElementById(caret.getAttribute("aria-controls"))?.classList.toggle("rx-folded", !open);
    if (liveActive()) session.driveTreeOpen = open;
  }

  function showDrive() {
    session.menu = null;
    if (session.view === "drive") return;
    session.view = "drive";
    session.searchQuery = "";
    session.searchOpen = false;
    session.typeFilter = new Set();
    session.typeMenuOpen = false;
    clearSelection();
  }

  function startNewFolder() {
    showDrive();
    openLiveModal({ type: "new-folder" });
  }

  function startUpload() {
    showDrive();
    triggerSimulatedUpload({ focus: ".sidebar .rx-new" });
  }

  function handlePlacesClick(event) {
    const t = event.target;
    const caret = t.closest(".rx-drive-caret");
    if (caret) {
      event.preventDefault();
      setDriveTreeOpen(caret, caret.getAttribute("aria-expanded") !== "true");
      return true;
    }
    const item = t.closest('.rx-new-menu [role="menuitem"]');
    if (!item || !liveActive()) return false;
    event.preventDefault();
    if (item.dataset.new === "folder") startNewFolder();
    else startUpload();
    return true;
  }

  function setTypeMenuOpen(wrap, open) {
    const btn = wrap?.querySelector(".rx-type-trigger");
    const backdrop = wrap?.querySelector(".rx-type-backdrop");
    const menu = wrap?.querySelector(".rx-type-menu");
    if (!menu) return;
    if (open) {
      closeSelects();
      closeTypeMenus(wrap);
      W.closeMenuButtons();
    }
    menu.hidden = !open;
    if (backdrop) backdrop.hidden = !open;
    if (btn) btn.setAttribute("aria-expanded", String(open));
    if (liveActive() && wrap === root.querySelector(".rx-type-wrap")) session.typeMenuOpen = Boolean(open);
    if (open && window.innerWidth <= 760) {
      menu.setAttribute("role", "dialog");
      menu.setAttribute("aria-modal", "true");
      menu.setAttribute("aria-label", "Filter by type");
    } else {
      menu.removeAttribute("role");
      menu.removeAttribute("aria-modal");
      menu.removeAttribute("aria-label");
    }
  }

  function closeTypeMenus(except = null) {
    for (const wrap of root.querySelectorAll(".rx-type-wrap")) {
      if (wrap === except) continue;
      setTypeMenuOpen(wrap, false);
    }
    if (!except && liveActive()) session.typeMenuOpen = false;
  }

  function chooseTypeOption(wrap, option) {
    const value = option?.dataset.typeValue || "all";
    if (liveActive()) {
      if (value === "all") {
        setTypeMenuOpen(wrap, false);
        setTypeFilter([], { focusTrigger: true });
      } else {
        toggleTypeFilter(value);
      }
      return;
    }
    const btn = wrap?.querySelector(".rx-type-trigger");
    if (value === "all") {
      setTypeMenuOpen(wrap, false);
      for (const item of wrap.querySelectorAll('.rx-type-menu button[role="option"]')) {
        const selected = item === option;
        item.setAttribute("aria-selected", String(selected));
        item.classList.toggle("selected", selected);
        const box = item.querySelector(".rx-type-box");
        if (box) {
          box.dataset.state = "none";
          box.replaceChildren();
        }
      }
      btn?.focus();
      return;
    }
    const next = option.getAttribute("aria-selected") !== "true";
    option.setAttribute("aria-selected", String(next));
    option.classList.toggle("selected", next);
    const box = option.querySelector(".rx-type-box");
    if (box) {
      box.dataset.state = next ? "all" : "none";
      box.innerHTML = next ? W.rx.icon("check", "ico", "3") : "";
    }
    const anyActive = [...wrap.querySelectorAll('.rx-type-menu button[role="option"]:not([data-type-value="all"])')].some((el) => el.getAttribute("aria-selected") === "true");
    const allBtn = wrap.querySelector('.rx-type-menu button[data-type-value="all"]');
    if (allBtn) {
      allBtn.setAttribute("aria-selected", String(!anyActive));
      allBtn.classList.toggle("selected", !anyActive);
    }
  }

  function applyTheme(nextTheme) {
    const scrollY = window.scrollY;
    html.dataset.theme = nextTheme;
    html.style.colorScheme = nextTheme;
    if (liveActive()) renderLive();
    else show(current, currentArgs);
    window.scrollTo(0, scrollY);
    if (inShell) window.parent.postMessage({ source: "0gdrive-web-review", theme: nextTheme }, "*");
  }

  const SORT_DOWN_PATH = "M12 5v14M7 14l5 5 5-5";
  const SORT_UP_PATH = "M12 19V5M7 10l5-5 5 5";

  function parseSize(text) {
    const match = /([\d.]+)\s*(B|KB|MB|GB|TB)/i.exec(text);
    if (!match) return 0;
    const units = { B: 1, KB: 1024, MB: 1024 ** 2, GB: 1024 ** 3, TB: 1024 ** 4 };
    return Number(match[1]) * (units[match[2].toUpperCase()] || 1);
  }

  function parseDateValue(text) {
    const ts = Date.parse(text);
    if (!Number.isNaN(ts)) return ts;
    if (/within a day/i.test(text)) return 0;
    const days = /(\d+)\s+day/i.exec(text);
    return days ? Number(days[1]) : 0;
  }

  function sortTable(sortBtn) {
    const th = sortBtn.closest("th");
    const table = sortBtn.closest("table");
    const key = sortBtn.dataset.sort;
    if (!th || !table || !key) return;
    const currentSort = th.getAttribute("aria-sort");
    const nextDir = currentSort === "ascending" ? "descending" : currentSort === "descending" ? "ascending" : key === "name" ? "ascending" : "descending";
    for (const head of table.querySelectorAll("thead th[aria-sort]")) {
      const active = head === th;
      head.setAttribute("aria-sort", active ? nextDir : "none");
      const path = head.querySelector(".rx-sort-ico path");
      if (path) path.setAttribute("d", active && nextDir === "ascending" ? SORT_UP_PATH : SORT_DOWN_PATH);
    }
    const factor = nextDir === "ascending" ? 1 : -1;
    for (const tbody of table.querySelectorAll("tbody")) {
      const rows = [...tbody.querySelectorAll("tr")].filter((tr) => !tr.querySelector("th[colspan]"));
      const val = (tr) => key === "name"
        ? ((tr.querySelector(".fname-btn, .folder-name")?.textContent || "").trim().toLowerCase())
        : key === "size"
          ? parseSize(tr.cells[2]?.textContent || "")
          : parseDateValue(tr.cells[3]?.textContent || "");
      rows.sort((a, b) => {
        const va = val(a);
        const vb = val(b);
        return typeof va === "string" ? va.localeCompare(vb) * factor : (va - vb) * factor;
      });
      for (const tr of rows) tbody.append(tr);
    }
  }

  root.addEventListener("mousedown", (event) => {
    if (document.activeElement?.id === "rx-tag-q" && event.target.closest(".rx-tag-opt")) event.preventDefault();
    if (liveActive() && event.shiftKey) {
      const holder = event.target.closest(".rx-files tr[data-file-id], .rx-files .tile[data-file-id]");
      if (holder && !event.target.closest(SELECTION_ACTION_EXCLUDE)) event.preventDefault();
    }
  });
  root.addEventListener("mouseover", (event) => {
    const toastEl = event.target.closest?.(".rx-toasts .toast");
    if (toastEl && liveActive() && session?.toast) pauseToastTimer();
  });
  root.addEventListener("mouseout", (event) => {
    const toastEl = event.target.closest?.(".rx-toasts .toast");
    if (!toastEl || !liveActive() || !session?.toast) return;
    const next = event.relatedTarget;
    if (next && toastEl.contains(next)) return;
    if (!toastEl.contains(document.activeElement)) resumeToastTimer();
  });
  root.addEventListener("focusin", (event) => {
    const toastEl = event.target.closest?.(".rx-toasts .toast");
    if (toastEl && liveActive() && session?.toast) pauseToastTimer();
  });
  root.addEventListener("focusout", (event) => {
    const toastEl = event.target.closest?.(".rx-toasts .toast");
    if (!toastEl || !liveActive() || !session?.toast) return;
    const next = event.relatedTarget;
    if (next && toastEl.contains(next)) return;
    if (!toastEl.matches(":hover")) resumeToastTimer();
  });

  const behave = (kind, event) => (W.behaviours || []).some((behaviour) => behaviour[kind]?.(event));

  let treeLabelPress = null;

  function foldableAt(target) {
    const label = target.closest(".tree-label[data-folder-path]");
    if (label) {
      const path = label.dataset.folderPath;
      return {
        key: `folder:${path}`,
        expanded: () => session.expandedFolders.has(path),
        foldable: () => session.folders.some((f) => parentOf(f.path) === path),
        expand: (open) => (open ? session.expandedFolders.add(path) : session.expandedFolders.delete(path)),
      };
    }
    if (target.closest(".sidebar .rx-nav-row:has(.rx-drive-caret) > .nav-item")) {
      return { key: "drive", expanded: () => session.driveTreeOpen, foldable: () => true, expand: (open) => { session.driveTreeOpen = open; } };
    }
    return null;
  }

  function toggleTreeFolderOnDoubleClick(event) {
    const foldable = foldableAt(event.target);
    if (!foldable) return;
    if (event.detail <= 1) {
      treeLabelPress = { key: foldable.key, expanded: foldable.expanded() };
      return;
    }
    const press = treeLabelPress;
    treeLabelPress = null;
    if (event.detail !== 2 || press?.key !== foldable.key || !foldable.foldable()) return;
    foldable.expand(!press.expanded);
  }

  function handleLiveClick(event) {
    if (!liveActive()) return false;
    toggleTreeFolderOnDoubleClick(event);
    const t = event.target;
    const treeToggle = t.closest(".tree-caret[data-tree-toggle]");
    if (treeToggle) {
      event.preventDefault();
      const path = treeToggle.dataset.treeToggle;
      if (session.expandedFolders.has(path)) session.expandedFolders.delete(path);
      else session.expandedFolders.add(path);
      renderLive();
      return true;
    }
    const sortBtn = t.closest("th .rx-sort[data-sort]");
    if (sortBtn) {
      event.preventDefault();
      const key = sortBtn.dataset.sort;
      const isFolder = Boolean(sortBtn.closest("table.folder-list"));
      const cur = isFolder ? session.sort.folders : session.sort.files;
      const nextDir = cur.key === key
        ? (cur.dir === "ascending" ? "descending" : "ascending")
        : (key === "name" ? "ascending" : "descending");
      if (isFolder) session.sort.folders = { key, dir: nextDir };
      else {
        session.sort.files = { key, dir: nextDir };
        session.selectionAnchorIdx = -1;
      }
      renderLive();
      return true;
    }
    if (!t.closest(".rx-select-wrap")) closeSelects();
    if (!t.closest(".rx-type-wrap")) closeTypeMenus();
    if (t.closest(".rx-ask-menu .danger")) {
      event.preventDefault();
      session.ask.hasKey = false;
      session.ask.mode = "setup";
      renderLive();
      return true;
    }
    if (t.closest(".rx-ask-key-row .btn.primary")) {
      event.preventDefault();
      session.ask.hasKey = true;
      session.ask.mode = "empty";
      session.ask.turns = [];
      renderLive();
      return true;
    }
    if (t.closest(".rx-ask-new")) {
      event.preventDefault();
      session.ask.mode = "empty";
      session.ask.turns = [];
      renderLive();
      return true;
    }
    const askSug = t.closest(".rx-ask-sug");
    if (askSug) {
      event.preventDefault();
      submitAskQuestion(askSug.textContent.trim());
      return true;
    }
    const askCite = t.closest(".rx-ask-cite");
    if (askCite) {
      event.preventDefault();
      const srcId = askCite.dataset.sourceId || "recovery";
      session.ask.source = ASK_SOURCES[srcId] || ASK_SOURCES.recovery;
      session.ask.mode = "source";
      renderLive();
      return true;
    }
    if (t.closest(".rx-ask-vw-head .rx-ask-icon")) {
      event.preventDefault();
      session.ask.mode = "chat";
      renderLive();
      return true;
    }
    if (t.closest(".rx-ask-send")) {
      event.preventDefault();
      const ta = root.querySelector(".rx-ask-field textarea");
      submitAskQuestion(ta?.value || "How does 0G Drive protect my files?");
      return true;
    }
    if (t.closest(".rx-ask-close, .rx-ask-scrim")) {
      event.preventDefault();
      session.ask.open = false;
      renderLive({ focus: ASK_OPENER });
      return true;
    }
    if (t.closest(".rx-ask") || t.closest('.sidebar .nav-item[data-go="c-ask"]')) {
      event.preventDefault();
      session.navOpen = false;
      if (session.ask.open) {
        session.ask.open = false;
      } else {
        session.ask.open = true;
        if (!session.ask.hasKey) session.ask.mode = "setup";
        else if (!session.ask.turns.length) session.ask.mode = "empty";
        else session.ask.mode = "chat";
      }
      renderLive(session.ask.open ? { focus: openAsk } : {});
      return true;
    }
    const selectClose = t.closest(".rx-select-backdrop");
    if (selectClose) {
      event.preventDefault();
      const btn = selectClose.closest(".rx-select-wrap")?.querySelector(".rx-select");
      closeSelects();
      btn?.focus();
      return true;
    }
    const selectBtn = t.closest(".rx-select");
    if (selectBtn) {
      event.preventDefault();
      const wrap = selectBtn.closest(".rx-select-wrap");
      const menu = wrap?.querySelector(".rx-select-menu");
      if (menu) {
        const open = menu.hidden;
        setSelectOpen(wrap, open);
        if (open) (menu.querySelector('button[role="option"][aria-selected="true"]') || menu.querySelector('button[role="option"]'))?.focus({ preventScroll: true });
      }
      return true;
    }
    const selectOpt = t.closest('.rx-select-menu button[role="option"]');
    if (selectOpt) {
      event.preventDefault();
      chooseSelectOption(selectOpt.closest(".rx-select-wrap"), selectOpt);
      return true;
    }
    if (t.closest('[data-action="clear-type-filter"]')) {
      event.preventDefault();
      closeTypeMenus();
      setTypeFilter([], { focusTrigger: true });
      return true;
    }
    const typeClose = t.closest('.rx-type-backdrop, [data-action="close-type-menu"]');
    if (typeClose) {
      event.preventDefault();
      const btn = typeClose.closest(".rx-type-wrap")?.querySelector(".rx-type-trigger");
      closeTypeMenus();
      btn?.focus();
      return true;
    }
    const typeTrigger = t.closest(".rx-type-trigger");
    if (typeTrigger) {
      event.preventDefault();
      const wrap = typeTrigger.closest(".rx-type-wrap");
      const menu = wrap?.querySelector(".rx-type-menu");
      if (menu) {
        const open = menu.hidden;
        setTypeMenuOpen(wrap, open);
        if (open) (menu.querySelector('button[role="option"][aria-selected="true"]') || menu.querySelector('button[role="option"]'))?.focus({ preventScroll: true });
      }
      return true;
    }
    const typeOpt = t.closest('.rx-type-menu button[role="option"]');
    if (typeOpt) {
      event.preventDefault();
      chooseTypeOption(typeOpt.closest(".rx-type-wrap"), typeOpt);
      return true;
    }
    if (t.closest(".theme-switch, .wallet-menu-theme")) {
      event.preventDefault();
      applyTheme(W.dark() ? "light" : "dark");
      return true;
    }
    const shareDaysBtn = t.closest(".rx-share .rx-seg button[data-share-days]");
    if (shareDaysBtn && session.modal?.type === "share") {
      event.preventDefault();
      session.modal.days = Number(shareDaysBtn.dataset.shareDays);
      renderLive();
      return true;
    }
    const segBtn = t.closest('.rx-seg button[role="radio"]');
    if (segBtn) {
      if (segBtn.closest("#appearance")) {
        applyTheme(segBtn.textContent.trim().toLowerCase() === "light" ? "light" : "dark");
        return true;
      }
      const group = segBtn.closest(".rx-seg");
      for (const option of group.querySelectorAll('button[role="radio"]')) {
        const selected = option === segBtn;
        option.setAttribute("aria-checked", String(selected));
        option.tabIndex = selected ? 0 : -1;
      }
      return true;
    }
    const tagOpt = t.closest(".rx-tag-opt");
    if (tagOpt && tagState) {
      event.preventDefault();
      activateTagOption(Number(tagOpt.dataset.i));
      return true;
    }
    if (t.closest('[data-action="apply-tags"]')) {
      event.preventDefault();
      commitTags();
      return true;
    }
    if (t.closest('[data-action="close-modal"]') || t.classList.contains("modal-backdrop")) {
      event.preventDefault();
      closeLiveModal();
      return true;
    }
    if (t.closest('[data-action="confirm-folder-trash"]')) {
      event.preventDefault();
      confirmFolderTrash();
      return true;
    }
    if (t.closest('[data-action="confirm-delete"]')) {
      event.preventDefault();
      confirmDeleteForever();
      return true;
    }
    if (t.closest('[data-action="confirm-empty-trash"]')) {
      event.preventDefault();
      confirmEmptyTrash();
      return true;
    }
    if (t.closest('[data-action="preview-download"]') && session.modal?.type === "preview") {
      event.preventDefault();
      const id = session.modal.id;
      session.modal = null;
      downloadFiles([id]);
      return true;
    }
    if (t.closest('[data-action="preview-share"]') && session.modal?.type === "preview") {
      event.preventDefault();
      openLiveModal({ type: "share", id: session.modal.id, days: 1 });
      return true;
    }
    if (t.closest('[data-action="confirm-share"]') && session.modal?.type === "share") {
      event.preventDefault();
      session.modal = { type: "share-done", id: session.modal.id, days: session.modal.days };
      renderLive();
      return true;
    }
    if (t.closest('[data-action="copy-share-link"]') && session.modal?.type === "share-done") {
      event.preventDefault();
      const file = session.files.find((f) => f.id === session.modal.id);
      if (file) addActivity("share", `Share link created for <b>${W.esc(file.name)}</b>. Expires on ${expiryDate(session.modal.days || 1)}.`);
      session.modal = null;
      setToast({ text: "Link copied" });
      renderLive();
      return true;
    }
    if (t.closest('[data-action="copy-account-id"]')) {
      event.preventDefault();
      session.modal = null;
      setToast({ text: "Account ID copied" });
      renderLive();
      return true;
    }
    if (t.closest('[data-action="copy-wallet"]')) {
      event.preventDefault();
      setToast({ text: "Wallet address copied" });
      renderLive();
      return true;
    }
    if (t.closest('[data-action="open-add-funds"]')) {
      event.preventDefault();
      openLiveModal({ type: "add-funds" });
      return true;
    }
    if (t.closest('[data-action="open-password"]')) {
      event.preventDefault();
      openLiveModal({ type: "password" });
      return true;
    }
    if (t.closest('[data-action="export-key"]')) {
      event.preventDefault();
      setToast({ text: "Key file exported" });
      renderLive();
      return true;
    }
    if (t.closest('[data-action="empty-trash"]')) {
      event.preventDefault();
      openLiveModal({ type: "empty-trash" });
      return true;
    }
    if (t.closest('[data-action="clear-search"]') || t.closest(".rx-search-close")) {
      event.preventDefault();
      session.searchQuery = "";
      session.searchOpen = false;
      session.view = "drive";
      session.typeFilter = new Set();
      session.typeMenuOpen = false;
      clearSelection();
      renderLive();
      return true;
    }
    if (t.closest(".rx-search-open")) {
      event.preventDefault();
      session.searchOpen = true;
      session.menu = null;
      session.navOpen = false;
      renderLive({ focus: ".header .searchbox input" });
      return true;
    }
    if (t.closest('[data-action="check-now"]')) {
      event.preventDefault();
      session.checkedAt = nowTime();
      setToast({ text: "Your drive is up to date" });
      renderLive();
      return true;
    }
    if (t.closest(".rx-drawer-toggle") && session.drawer) {
      event.preventDefault();
      session.drawer.open = !session.drawer.open;
      renderLive();
      return true;
    }
    if (t.closest('.rx-drawer [aria-label="Clear upload list"]')) {
      event.preventDefault();
      session.drawer = null;
      renderLive();
      return true;
    }
    if (t.closest(".rx-toasts .toast-close")) {
      event.preventDefault();
      setToast(null);
      renderLive();
      return true;
    }
    const toastBtn = t.closest(".rx-toasts .toast-btn");
    if (toastBtn) {
      event.preventDefault();
      const label = toastBtn.textContent.trim();
      if (label === "Undo" && session.toast?.undo) {
        const undo = session.toast.undo;
        setToast(null);
        undo();
        renderLive();
      } else if (label === "Details") {
        setToast(null);
        session.view = "activity";
        clearSelection();
        renderLive();
      } else {
        setToast(null);
        renderLive();
      }
      return true;
    }
    if (t.closest(".nav-toggle")) {
      event.preventDefault();
      session.navOpen = !session.navOpen;
      session.menu = null;
      renderLive();
      return true;
    }
    if (t.closest(".nav-backdrop") || t.closest('.rx-nav-head [aria-label="Close navigation"]')) {
      event.preventDefault();
      session.navOpen = false;
      renderLive({ focus: ".nav-toggle" });
      return true;
    }
    const menuItem = t.closest('.rx-menu button[role="menuitem"]');
    if (menuItem) {
      event.preventDefault();
      const holder = menuItem.closest("[data-file-id], [data-folder-path]");
      const kind = holder?.dataset.folderPath !== undefined ? "folder" : (session.view === "trash" ? "trash" : "file");
      handleLiveRowCommand(menuItem.textContent.trim(), { kind, fileId: holder?.dataset.fileId, folderPath: holder?.dataset.folderPath });
      return true;
    }
    const moreBtn = t.closest(".rx-anchor > .rx-more");
    if (moreBtn) {
      event.preventDefault();
      const holder = moreBtn.closest("[data-file-id], [data-folder-path]");
      if (holder) {
        const kind = holder.dataset.folderPath !== undefined ? "folder" : (session.view === "trash" ? "trash" : "file");
        const id = kind === "folder" ? holder.dataset.folderPath : holder.dataset.fileId;
        const closing = Boolean(session.menu && session.menu.kind === kind && session.menu.id === id);
        session.menu = closing ? null : { kind, id };
        renderLive({ focus: closing ? rowMenuButton({ kind, id }) : FIRST_ROW_MENU_ITEM });
        return true;
      }
    }
    if (session.menu && !t.closest(".rx-menu")) {
      event.preventDefault();
      session.menu = null;
      renderLive();
      return true;
    }
    const rowIconBtn = t.closest(".rx-row-icons .rx-tip");
    if (rowIconBtn) {
      event.preventDefault();
      const holder = rowIconBtn.closest("[data-file-id], [data-folder-path]");
      const kind = holder?.dataset.folderPath !== undefined ? "folder" : (session.view === "trash" ? "trash" : "file");
      handleLiveRowCommand(rowIconBtn.getAttribute("aria-label") || "", { kind, fileId: holder?.dataset.fileId, folderPath: holder?.dataset.folderPath });
      return true;
    }
    const selectableHolder = t.closest(".rx-files tr[data-file-id], .rx-files .tile[data-file-id]");
    const inExcludedAction = Boolean(t.closest(SELECTION_ACTION_EXCLUDE));
    const checkInput = t.closest('.rx-check input[type="checkbox"]') || t.closest("label.rx-check")?.querySelector('input[type="checkbox"]');
    if (selectableHolder && !inExcludedAction && (event.shiftKey || event.ctrlKey || event.metaKey || checkInput?.dataset.action === "toggle-sel" || checkInput)) {
      event.preventDefault();
      event.stopPropagation();
      applyFileSelection(selectableHolder, event);
      return true;
    }
    if (checkInput) {
      event.preventDefault();
      if (checkInput.dataset.action === "failures-only") {
        session.failuresOnly = !session.failuresOnly;
        renderLive();
        return true;
      }
      if (checkInput.dataset.action === "smart-search") {
        session.smartSearch = !session.smartSearch;
        renderLive();
        return true;
      }
      if (checkInput.dataset.selectAll === "1") {
        const files = visibleFilesForSession();
        const allSelected = files.length > 0 && files.every((f) => session.selected.has(f.id));
        session.lastToggled = null;
        if (allSelected) clearSelection();
        else {
          for (const f of files) session.selected.add(f.id);
          session.selectionAnchorId = null;
          session.selectionAnchorIdx = -1;
        }
        session.menu = null;
        renderLive();
        return true;
      }
    }
    if (t.closest("label.rx-check")) return true;
    const selbarBtn = t.closest(".rx-selbar button");
    if (selbarBtn) {
      event.preventDefault();
      const label = selbarBtn.getAttribute("aria-label") || "";
      const ids = [...session.selected];
      if (label === "Clear selection") { clearSelection(); renderLive(); }
      else if (label === "Move to…") openLiveModal({ type: "move", kind: "file", ids });
      else if (label === "Add tag") openLiveModal({ type: "add-tag", ids });
      else if (label === "Move to trash") trashFiles(ids);
      else if (label === "Restore") restoreFiles(ids);
      else if (label === "Delete forever") openLiveModal({ type: "delete", ids });
      return true;
    }
    if (t.closest(".rx-upload")) {
      event.preventDefault();
      triggerSimulatedUpload();
      return true;
    }
    if (t.closest('button[aria-label="New folder"]')) {
      event.preventDefault();
      openLiveModal({ type: "new-folder" });
      return true;
    }
    const layoutBtn = t.closest(".layout-toggle button");
    if (layoutBtn) {
      event.preventDefault();
      session.layout = layoutBtn.getAttribute("aria-label") === "Grid view" ? "grid" : "list";
      session.menu = null;
      renderLive();
      return true;
    }
    const previewBtn = t.closest(".fname-btn, .tile-media");
    if (previewBtn) {
      event.preventDefault();
      const holder = previewBtn.closest("[data-file-id]");
      if (holder) openLiveModal({ type: "preview", id: holder.dataset.fileId });
      return true;
    }
    const folderEl = t.closest("[data-folder-path]");
    if (folderEl && (folderEl.matches(".folder-open, .tree-label, .crumb, .crumb-menu [role=\"menuitem\"], .link.in-text") || t.closest(".folder-open, .tree-label, .crumb"))) {
      event.preventDefault();
      openFolder(folderEl.dataset.folderPath);
      return true;
    }
    const navBtn = t.closest(".sidebar .nav-item");
    if (navBtn) {
      event.preventDefault();
      const go = navBtn.dataset.go;
      session.navOpen = false;
      session.menu = null;
      session.typeFilter = new Set();
      session.typeMenuOpen = false;
      clearSelection();
      session.searchQuery = "";
      session.searchOpen = false;
      if (go === "c-list") { session.view = "drive"; session.folder = ""; }
      else if (go === "c-tags") session.view = "tags";
      else if (go === "c-trash") session.view = "trash";
      else if (go === "c-activity") session.view = "activity";
      else if (go === "c-settings") session.view = "settings";
      renderLive();
      return true;
    }
    const target = t.closest("[data-go]");
    if (target) {
      event.preventDefault();
      const go = target.dataset.go;
      if (go === "c-add-funds") { openLiveModal({ type: "add-funds" }); return true; }
      clearToastTimer();
      session.active = false;
      navigate(go);
      return true;
    }
    return true;
  }

  root.addEventListener("click", (event) => {
    if (behave("click", event)) return;
    if (handlePlacesClick(event)) return;
    if (handleLiveClick(event)) return;
    const treeCaret = event.target.closest(".tree-caret[aria-controls]");
    if (treeCaret) {
      event.preventDefault();
      const group = document.getElementById(treeCaret.getAttribute("aria-controls"));
      const expanded = treeCaret.getAttribute("aria-expanded") === "true";
      treeCaret.setAttribute("aria-expanded", String(!expanded));
      treeCaret.setAttribute("aria-label", treeCaret.getAttribute("aria-label").replace(/^\S+/, expanded ? "Expand" : "Collapse"));
      treeCaret.querySelector(".tree-chevron")?.classList.toggle("open", !expanded);
      if (group) group.hidden = expanded;
      return;
    }
    const sortBtn = event.target.closest("th .rx-sort[data-sort]");
    if (sortBtn) {
      event.preventDefault();
      sortTable(sortBtn);
      return;
    }
    if (!event.target.closest(".rx-select-wrap")) closeSelects();
    if (!event.target.closest(".rx-type-wrap")) closeTypeMenus();
    if (event.target.closest(".rx-ask-close, .rx-ask-scrim")) {
      event.preventDefault();
      closeAsk();
      return;
    }
    if (event.target.closest(".rx-ask")) {
      event.preventDefault();
      if (ASK_STATES.has(current)) closeAsk();
      else navigate("c-ask");
      return;
    }
    const selectClose = event.target.closest(".rx-select-backdrop");
    if (selectClose) {
      event.preventDefault();
      const wrap = selectClose.closest(".rx-select-wrap");
      const btn = wrap?.querySelector(".rx-select");
      closeSelects();
      btn?.focus();
      return;
    }
    const selectBtn = event.target.closest(".rx-select");
    if (selectBtn) {
      event.preventDefault();
      const wrap = selectBtn.closest(".rx-select-wrap");
      const menu = wrap?.querySelector(".rx-select-menu");
      if (menu) {
        const open = menu.hidden;
        setSelectOpen(wrap, open);
        if (open) {
          const selected = menu.querySelector('button[role="option"][aria-selected="true"]') || menu.querySelector('button[role="option"]');
          selected?.focus({ preventScroll: true });
        }
      }
      return;
    }
    const selectOpt = event.target.closest('.rx-select-menu button[role="option"]');
    if (selectOpt) {
      event.preventDefault();
      chooseSelectOption(selectOpt.closest(".rx-select-wrap"), selectOpt);
      return;
    }
    const typeClose = event.target.closest('.rx-type-backdrop, [data-action="close-type-menu"]');
    if (typeClose) {
      event.preventDefault();
      const btn = typeClose.closest(".rx-type-wrap")?.querySelector(".rx-type-trigger");
      closeTypeMenus();
      btn?.focus();
      return;
    }
    const typeClear = event.target.closest('[data-action="clear-type-filter"]');
    if (typeClear) {
      event.preventDefault();
      const wrap = typeClear.closest(".rx-type-wrap");
      const allBtn = wrap?.querySelector('.rx-type-menu button[data-type-value="all"]');
      if (allBtn) chooseTypeOption(wrap, allBtn);
      return;
    }
    const typeTrigger = event.target.closest(".rx-type-trigger");
    if (typeTrigger) {
      event.preventDefault();
      const wrap = typeTrigger.closest(".rx-type-wrap");
      const menu = wrap?.querySelector(".rx-type-menu");
      if (menu) {
        const open = menu.hidden;
        setTypeMenuOpen(wrap, open);
        if (open) (menu.querySelector('button[role="option"][aria-selected="true"]') || menu.querySelector('button[role="option"]'))?.focus({ preventScroll: true });
      }
      return;
    }
    const typeOpt = event.target.closest('.rx-type-menu button[role="option"]');
    if (typeOpt) {
      event.preventDefault();
      chooseTypeOption(typeOpt.closest(".rx-type-wrap"), typeOpt);
      return;
    }
    const openMenu = !root.querySelector(".spec-page") && root.querySelector(".rx-menu");
    if (openMenu && !event.target.closest(".rx-menu")) {
      event.preventDefault();
      closeMenu();
      return;
    }
    if (event.target.closest(".nav-backdrop")) {
      event.preventDefault();
      closeDrawer();
      return;
    }
    if (event.target.classList.contains("modal-backdrop")) {
      event.preventDefault();
      closeModal();
      return;
    }
    if (event.target.closest(".theme-switch, .wallet-menu-theme")) {
      applyTheme(W.dark() ? "light" : "dark");
      return;
    }
    const segBtn = event.target.closest('.rx-seg button[role="radio"]');
    if (segBtn) {
      if (segBtn.closest("#appearance")) {
        applyTheme(segBtn.textContent.trim().toLowerCase() === "light" ? "light" : "dark");
        return;
      }
      const group = segBtn.closest(".rx-seg");
      for (const option of group.querySelectorAll('button[role="radio"]')) {
        const selected = option === segBtn;
        option.setAttribute("aria-checked", String(selected));
        option.tabIndex = selected ? 0 : -1;
      }
      return;
    }
    const tagOpt = event.target.closest(".rx-tag-opt");
    if (tagOpt && tagState) {
      event.preventDefault();
      activateTagOption(Number(tagOpt.dataset.i));
      return;
    }
    if (event.target.closest(".rx-tag-dialog .modal-actions .btn:not(.primary)[data-go]")) {
      event.preventDefault();
      closeModal();
      return;
    }
    const toastClose = event.target.closest(".rx-toasts:not(.rx-toasts-static) .toast-close");
    if (toastClose && !root.querySelector(".spec-page")) {
      event.preventDefault();
      const dismissTarget = current === "c-copied" || current === "c-copied-wallet" ? "c-settings" : current === "c-share-copied" ? "c-first-list" : current?.startsWith("c-busy-bottom") ? "c-selection" : "c-list";
      navigate(dismissTarget);
      return;
    }
    const toastBtn = event.target.closest(".rx-toasts:not(.rx-toasts-static) .toast-btn");
    if (toastBtn && !toastBtn.dataset.go && !root.querySelector(".spec-page")) {
      event.preventDefault();
      const label = toastBtn.textContent.trim();
      if (label === "Undo") navigate(current?.startsWith("c-busy-bottom") ? "c-selection" : "c-list");
      else if (label === "Try again") navigate("c-download");
      else if (label === "Details") navigate("c-activity");
      return;
    }
    const cancelUpload = event.target.closest(".rx-drawer-cancel[data-go]");
    if (cancelUpload) {
      event.preventDefault();
      const at = [...root.querySelectorAll(".rx-drawer-row")].indexOf(cancelUpload.closest(".rx-drawer-row"));
      navigate(cancelUpload.dataset.go);
      focusAfterCancel(at);
      return;
    }
    const target = event.target.closest("[data-go]");
    if (!target) return;
    event.preventDefault();
    navigate(target.dataset.goPhone && widthOf(current) <= PHONE_WIDTH ? target.dataset.goPhone : target.dataset.go);
  });
  document.addEventListener("click", (event) => {
    if (event.composedPath().includes(root)) return;
    W.closeMenuButtons();
    closeSelects();
    closeTypeMenus();
    if (liveActive() && session.menu) {
      session.menu = null;
      renderLive();
      return;
    }
    if (!root.querySelector(".spec-page") && root.querySelector(".rx-menu")) closeMenu();
  });
  document.addEventListener("input", (event) => {
    if (behave("input", event)) return;
    if (event.target.id === "rx-tag-q" && tagState) {
      tagState.query = event.target.value;
      const model = W.rx.tagModel(tagState);
      if (!model.low) tagState.active = -1;
      else {
        const exactIdx = model.opts.findIndex((o) => !o.create && o.name.toLowerCase() === model.low);
        tagState.active = exactIdx >= 0 ? exactIdx : 0;
      }
      renderTagPicker();
      return;
    }
    if (liveActive()) {
      if (event.target.id === "new-folder-name") {
        validateNewFolder(event.target);
        return;
      }
      if (event.target.id === "rename-name" || event.target.id === "rename-folder-name") {
        validateRename(event.target);
        return;
      }
      if (event.target.id === "pw-new" || event.target.id === "pw-again") {
        const p1 = root.querySelector("#pw-new")?.value || "";
        const p2 = root.querySelector("#pw-again")?.value || "";
        const btn = root.querySelector('[data-live-form="password"] button[type="submit"]');
        const err = root.querySelector('[data-live-form="password"] .rx-error');
        const problem = p2 && p1 !== p2 ? "Passwords do not match." : p1 && p1.length < 12 ? "Use at least 12 characters." : "";
        if (err) err.innerHTML = problem ? `<p class="error-text" role="alert">${W.icon("alert")}${problem}</p>` : "";
        if (btn) btn.disabled = p1.length < 12 || p1 !== p2;
        return;
      }
      if (event.target.matches(".rx .header .searchbox input")) {
        const pos = event.target.selectionStart;
        session.searchQuery = event.target.value;
        session.menu = null;
        clearSelection();
        const prevView = session.view;
        if (session.searchQuery.trim()) session.view = "search";
        else if (session.view === "search") session.view = "drive";
        if (session.view !== prevView) {
          session.typeFilter = new Set();
          session.typeMenuOpen = false;
        }
        renderLive({
          focus: () => {
            const inp = root.querySelector(".rx .header .searchbox input");
            if (inp) {
              inp.focus({ preventScroll: true });
              if (pos !== null) inp.setSelectionRange(pos, pos);
            }
          },
        });
        return;
      }
    }
    const creates = event.target.dataset?.creates;
    if (!creates) return;
    const scope = event.target.closest("[data-name-scope]");
    const create = scope.querySelector("[data-create]");
    event.target.removeAttribute("aria-invalid");
    event.target.removeAttribute("aria-describedby");
    scope.querySelector(".rx-error").replaceChildren();
    create.disabled = event.target.value.trim() === "";
    create.dataset.go = creates;
  });
  document.addEventListener("keydown", (event) => {
    if (behave("keydown", event)) return;
    const activeEl = document.activeElement;
    const typeWrap = activeEl?.closest?.(".rx-type-wrap") || root.querySelector('.rx-type-wrap:has(.rx-type-menu:not([hidden]))');
    if (typeWrap && root.contains(typeWrap)) {
      const btn = typeWrap.querySelector(".rx-type-trigger");
      const menu = typeWrap.querySelector(".rx-type-menu");
      const opts = [...typeWrap.querySelectorAll('.rx-type-menu button[role="option"]')];
      const isOpen = Boolean(menu && !menu.hidden);
      if (event.key === "Escape" && isOpen) {
        event.preventDefault();
        closeTypeMenus();
        btn?.focus();
        return;
      }
      if (event.key === "Tab" && isOpen) {
        if (window.innerWidth <= 760) {
          const footBtns = [...menu.querySelectorAll(".rx-type-foot button")];
          const items = [...opts, ...footBtns].filter((el) => el.getClientRects().length);
          if (items.length) {
            const idx = items.indexOf(activeEl);
            event.preventDefault();
            const next = idx === -1 ? (event.shiftKey ? items.length - 1 : 0) : (idx + (event.shiftKey ? -1 : 1) + items.length) % items.length;
            items[next]?.focus();
            return;
          }
        }
        closeTypeMenus();
      } else if (isOpen && (event.key === "ArrowDown" || event.key === "ArrowUp" || event.key === "Home" || event.key === "End")) {
        event.preventDefault();
        const idx = opts.indexOf(activeEl);
        const next = event.key === "Home" ? 0
          : event.key === "End" ? opts.length - 1
          : event.key === "ArrowDown" ? Math.min(opts.length - 1, idx < 0 ? 0 : idx + 1)
          : Math.max(0, idx < 0 ? opts.length - 1 : idx - 1);
        opts[next]?.focus();
        return;
      } else if (!isOpen && activeEl === btn && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
        event.preventDefault();
        setTypeMenuOpen(typeWrap, true);
        const selected = menu?.querySelector('button[role="option"][aria-selected="true"]') || opts[0];
        selected?.focus({ preventScroll: true });
        return;
      } else if (isOpen && (event.key === "Enter" || event.key === " ") && activeEl.matches('button[role="option"]')) {
        event.preventDefault();
        chooseTypeOption(typeWrap, activeEl);
        return;
      } else if (isOpen && event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey && !(event.key === " " && !selectTyped)) {
        event.preventDefault();
        const now = Date.now();
        if (selectTypedWrap !== typeWrap || now - selectTypedAt > 600) selectTyped = "";
        selectTypedWrap = typeWrap;
        selectTypedAt = now;
        selectTyped += event.key.toLowerCase();
        const textOf = (opt) => (opt.querySelector(".rx-select-opt")?.textContent || opt.textContent).trim().toLowerCase();
        const hit = opts.find((opt) => textOf(opt).startsWith(selectTyped)) || (selectTyped.length > 1 ? opts.find((opt) => textOf(opt).startsWith(event.key.toLowerCase())) : null);
        if (hit) {
          if (selectTyped.length > 1 && !textOf(hit).startsWith(selectTyped)) selectTyped = event.key.toLowerCase();
          hit.focus();
        }
        return;
      }
    }
    const selectWrap = activeEl?.closest?.(".rx-select-wrap");
    if (selectWrap && root.contains(selectWrap)) {
      const btn = selectWrap.querySelector(".rx-select");
      const menu = selectWrap.querySelector(".rx-select-menu");
      const opts = [...selectWrap.querySelectorAll('.rx-select-menu button[role="option"]')];
      const isOpen = Boolean(menu && !menu.hidden);
      if (event.key === "Escape" && isOpen) {
        event.preventDefault();
        closeSelects();
        btn?.focus();
        return;
      }
      if (event.key === "Tab" && isOpen) {
        closeSelects();
      } else if (isOpen && (event.key === "ArrowDown" || event.key === "ArrowUp" || event.key === "Home" || event.key === "End")) {
        event.preventDefault();
        const idx = opts.indexOf(activeEl);
        const next = event.key === "Home" ? 0
          : event.key === "End" ? opts.length - 1
          : event.key === "ArrowDown" ? Math.min(opts.length - 1, idx < 0 ? 0 : idx + 1)
          : Math.max(0, idx < 0 ? opts.length - 1 : idx - 1);
        opts[next]?.focus();
        return;
      } else if (!isOpen && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
        event.preventDefault();
        setSelectOpen(selectWrap, true);
        const selected = menu?.querySelector('button[role="option"][aria-selected="true"]') || opts[0];
        selected?.focus({ preventScroll: true });
        return;
      } else if (isOpen && (event.key === "Enter" || event.key === " ") && activeEl.matches('button[role="option"]')) {
        event.preventDefault();
        chooseSelectOption(selectWrap, activeEl);
        return;
      } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey && !(event.key === " " && !selectTyped)) {
        event.preventDefault();
        const now = Date.now();
        if (selectTypedWrap !== selectWrap || now - selectTypedAt > 600) selectTyped = "";
        selectTypedWrap = selectWrap;
        selectTypedAt = now;
        selectTyped += event.key.toLowerCase();
        const textOf = (opt) => (opt.querySelector(".rx-select-opt")?.textContent || opt.textContent).trim().toLowerCase();
        const hit = opts.find((opt) => textOf(opt).startsWith(selectTyped)) || (selectTyped.length > 1 ? opts.find((opt) => textOf(opt).startsWith(event.key.toLowerCase())) : null);
        if (hit) {
          if (selectTyped.length > 1 && !textOf(hit).startsWith(selectTyped)) selectTyped = event.key.toLowerCase();
          chooseSelectOption(selectWrap, hit, { close: false, refocus: false });
          if (isOpen) hit.focus();
        }
        return;
      }
    }
    if (W.focus.trap(root, event)) return;
    if (event.key === "Escape") {
      const openType = root.querySelector('.rx-type-trigger[aria-expanded="true"]');
      if (openType) {
        event.preventDefault();
        closeTypeMenus();
        openType.focus();
        return;
      }
      const openSelect = root.querySelector('.rx-select[aria-expanded="true"]');
      if (openSelect) {
        event.preventDefault();
        closeSelects();
        openSelect.focus();
        return;
      }
      if (liveActive()) {
        if (session.modal) {
          event.preventDefault();
          closeLiveModal();
          return;
        }
        if (session.menu) {
          event.preventDefault();
          closeLiveMenu();
          return;
        }
        if (session.navOpen) {
          event.preventDefault();
          session.navOpen = false;
          renderLive({ focus: ".nav-toggle" });
          return;
        }
        if (session.ask.open) {
          event.preventDefault();
          if (session.ask.mode === "source") {
            session.ask.mode = "chat";
            renderLive();
          } else {
            session.ask.open = false;
            renderLive({ focus: ASK_OPENER });
          }
          return;
        }
        return;
      }
      if (current === "c-ask-source") {
        event.preventDefault();
        navigate("c-ask");
        return;
      }
      if (ASK_STATES.has(current)) {
        event.preventDefault();
        closeAsk();
        return;
      }
    }
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing && event.target.matches(".rx-ask-field textarea")) {
      event.preventDefault();
      if (liveActive()) {
        submitAskQuestion(event.target.value || "How does 0G Drive protect my files?");
        return;
      }
      const form = event.target.closest(".rx-ask-composer");
      if (form?.dataset.askSubmit) navigate(form.dataset.askSubmit);
      return;
    }
    if (event.target.id === "rx-tag-q" && tagState) {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        const count = tagState.opts.length;
        if (count) {
          const step = event.key === "ArrowDown" ? 1 : -1;
          tagState.active = tagState.active < 0 ? (step > 0 ? 0 : count - 1) : (tagState.active + step + count) % count;
          renderTagPicker();
        }
        return;
      }
      if (event.key === "Enter" && !event.isComposing) {
        event.preventDefault();
        if (tagState.active >= 0) activateTagOption(tagState.active);
        else if (tagState.query.trim()) createTagFromQuery();
        return;
      }
    }
    if (event.key === "Enter" && event.target.dataset?.creates) {
      event.preventDefault();
      const create = event.target.closest("[data-name-scope]").querySelector("[data-create]");
      if (!create.disabled) navigate(create.dataset.go);
      return;
    }
    if (event.key === "Escape" && !root.querySelector(".spec-page") && root.querySelector(".rx-menu")) {
      event.preventDefault();
      closeMenu({ refocus: true });
      return;
    }
    if (event.key === "Escape" && root.querySelector(".sidebar.open")) {
      event.preventDefault();
      closeDrawer();
      return;
    }
    if (event.key === "Escape" && closeModal()) {
      event.preventDefault();
      return;
    }
    if (event.key === "Enter" && event.target.matches(".rx .header .searchbox input")) {
      event.preventDefault();
      if (liveActive()) {
        session.searchQuery = event.target.value;
        const nextView = session.searchQuery.trim() ? "search" : "drive";
        if (session.view !== nextView) {
          clearSelection();
          session.typeFilter = new Set();
          session.typeMenuOpen = false;
        }
        session.view = nextView;
        renderLive({ focus: ".rx .header .searchbox input" });
        return;
      }
      const q = event.target.value.trim().toLowerCase();
      navigate(q === "invoice" ? "c-search-empty" : current?.includes("grid") ? "c-search-grid" : "c-search");
    }
  });
  root.addEventListener("submit", (event) => {
    event.preventDefault();
    if (liveActive()) {
      const kind = event.target.dataset?.liveForm;
      if (kind === "new-folder") { submitNewFolder(); return; }
      if (kind === "rename-file" || kind === "rename-folder") { submitRename(); return; }
      if (kind === "add-funds") {
        const val = Number.parseFloat(root.querySelector("#funds-amount")?.value || "0");
        if (val > 0) {
          session.balance += val;
          addActivity("check", `Added <b>$${val.toFixed(2)}</b> to your 0G Storage account.`);
          session.modal = null;
          setToast({ text: `Added $${val.toFixed(2)} to your account` });
          renderLive();
        }
        return;
      }
      if (kind === "password") {
        const p1 = root.querySelector("#pw-new")?.value || "";
        const p2 = root.querySelector("#pw-again")?.value || "";
        if (p1.length >= 12 && p1 === p2) {
          session.hasPassword = true;
          session.modal = null;
          setToast({ text: "Recovery password saved" });
          renderLive();
        }
        return;
      }
      if (event.target.matches(".rx-ask-composer")) {
        submitAskQuestion(event.target.querySelector("textarea")?.value || "How does 0G Drive protect my files?");
        return;
      }
      if (event.target.matches(".rx-ask-key-row")) {
        session.ask.hasKey = true;
        session.ask.mode = "empty";
        session.ask.turns = [];
        renderLive();
        return;
      }
    }
    const submitBtn = event.target.querySelector('button[type="submit"]:not(:disabled)[data-go]');
    if (submitBtn) navigate(submitBtn.dataset.go);
  });

  const STATUS_ICONS =
    '<svg width="17" height="11" viewBox="0 0 17 11" fill="currentColor" aria-hidden="true"><rect x="0" y="7" width="3" height="4" rx="1"/><rect x="4.5" y="5" width="3" height="6" rx="1"/><rect x="9" y="2.5" width="3" height="8.5" rx="1"/><rect x="13.5" y="0" width="3" height="11" rx="1"/></svg>' +
    '<svg width="15" height="11" viewBox="0 0 15 11" fill="currentColor" aria-hidden="true"><path d="M7.5 11 0 3.4C2 1.3 4.6 0 7.5 0S13 1.3 15 3.4L7.5 11z"/></svg>' +
    '<svg width="25" height="12" viewBox="0 0 25 12" aria-hidden="true"><rect x="0.5" y="0.5" width="21" height="11" rx="3" fill="none" stroke="currentColor" opacity=".5"/><rect x="2" y="2" width="15" height="8" rx="1.8" fill="currentColor"/><path d="M23 4v4a2.2 2.2 0 0 0 0-4z" fill="currentColor" opacity=".5"/></svg>';
  const DEVICE_SIZE = { phone: [406, 860], tablet: [844, 1204] };
  const LIST_HINT = "Open My drive and click through: every view, menu and dialog works.";

  function reviewShell() {
    const params = new URLSearchParams(location.search);
    const rxStates = new Set(window.RxCatalog.flatMap((row) => row.screens.map(([name]) => name)));
    const rawState = params.get("state") && W.screens[params.get("state")] ? params.get("state") : "c-start";
    const isReimagined = (name) => rxStates.has(name);
    let currentLook = W.look === "upstream" ? "upstream" : "reimagined";
    const inferViewport = (name) => {
      const w = widthOf(name);
      if (w <= PHONE_WIDTH || name.endsWith("-phone")) return "phone";
      if (w === 800) return "tablet";
      return "desktop";
    };
    let explicitViewport = ["desktop", "tablet", "phone"].includes(params.get("viewport"));
    let viewport = explicitViewport ? params.get("viewport") : inferViewport(rawState);
    let state = placements.get(rawState)?.variantOf || rawState;
    if (currentLook === "reimagined" && !isReimagined(state)) state = "c-start";
    if (currentLook === "upstream" && isReimagined(state)) state = "start";
    let theme = html.dataset.theme === "light" ? "light" : "dark";
    let currentIcon = params.get("icon") === "zero-gravity" ? "zero-gravity" : "into-the-cloud";
    const layoutValues = Object.fromEntries(Object.entries(window.WebLayouts).map(([key, { values, fallback }]) => [key, values.includes(params.get(key)) ? params.get(key) : fallback]));
    const setLayouts = (query) => {
      for (const [key, value] of Object.entries(layoutValues)) if (value !== window.WebLayouts[key].fallback) query.set(key, value);
    };
    const onPhone = window.matchMedia("(max-width: 760px)").matches;
    if (onPhone) {
      viewport = "desktop";
      explicitViewport = false;
    }

    const stage = document.createElement("div");
    stage.className = "review-stage";
    const frame = document.createElement("iframe");
    frame.className = "review-app";
    frame.title = "Web client";
    const device = document.createElement("div");
    device.className = "review-device";
    const viewportBox = document.createElement("div");
    viewportBox.className = "review-viewport";
    const statusbar = document.createElement("div");
    statusbar.className = "review-statusbar";
    statusbar.innerHTML = `<span>9:41</span><div class="review-island"></div><div class="review-sysicons">${STATUS_ICONS}</div>`;
    const gesturebar = document.createElement("div");
    gesturebar.className = "review-gesturebar";
    viewportBox.append(statusbar, gesturebar);
    device.append(viewportBox);

    const syncUrl = () => {
      const next = new URLSearchParams();
      next.set("look", currentLook === "upstream" ? "upstream" : "0g-ai");
      next.set("theme", theme);
      if (currentLook === "reimagined") next.set("icon", currentIcon);
      if (currentLook === "reimagined") setLayouts(next);
      if (explicitViewport || viewport !== "desktop") next.set("viewport", viewport);
      next.set("state", state);
      history.replaceState(null, "", `?${next.toString()}`);
    };
    const frameSource = () => {
      const inner = new URLSearchParams();
      inner.set("look", currentLook === "upstream" ? "upstream" : "0g-ai");
      inner.set("theme", theme);
      inner.set("tint", "hint");
      if (currentLook === "reimagined") inner.set("icon", currentIcon);
      if (currentLook === "reimagined") setLayouts(inner);
      if (viewport === "phone" || viewport === "tablet") inner.set("framed", "1");
      inner.set("state", state);
      return `${location.pathname}?capture&shell&${inner.toString()}`;
    };
    const fitDevice = () => {
      const dims = DEVICE_SIZE[viewport];
      if (!dims) {
        device.style.transform = "";
        return;
      }
      const stagePad = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--stage-pad")) || 24;
      const availW = Math.max(200, stage.clientWidth - stagePad * 2);
      const availH = Math.max(200, stage.clientHeight - stagePad * 2);
      const scale = Math.min(1, availW / dims[0], availH / dims[1]);
      device.style.transform = `translate(-50%, -50%) scale(${scale})`;
    };
    const syncFrameViewport = () => {
      const framed = viewport === "phone" || viewport === "tablet";
      if (frame.contentWindow) frame.contentWindow.postMessage({ source: "0gdrive-web-review-viewport", framed }, "*");
    };
    const applyViewport = () => {
      const framed = viewport === "phone" || viewport === "tablet";
      stage.classList.toggle("is-framed", framed);
      if (framed) {
        device.className = `review-device ${viewport}`;
        if (frame.parentElement !== viewportBox) viewportBox.insertBefore(frame, gesturebar);
        if (device.parentElement !== stage) stage.append(device);
      } else {
        if (device.parentElement === stage) device.remove();
        if (frame.parentElement !== stage) stage.append(frame);
      }
      for (const element of controls.querySelectorAll(".review-viewport-switch button")) element.classList.toggle("on", element.dataset.viewport === viewport);
      fitDevice();
      syncFrameViewport();
    };
    const button = (label, on, action, attrs = {}) => {
      const element = document.createElement("button");
      element.type = "button";
      element.textContent = label;
      element.classList.toggle("on", on);
      for (const [k, v] of Object.entries(attrs)) element.dataset[k] = v;
      element.addEventListener("click", action);
      return element;
    };
    const group = (title, className, buttons) => {
      const heading = document.createElement("h2");
      heading.textContent = title;
      const box = document.createElement("div");
      box.className = className;
      box.append(...buttons);
      return [heading, box];
    };

    const panel = document.createElement("aside");
    panel.className = "review-panel";
    panel.id = "review-panel";
    panel.setAttribute("aria-label", "Screens");
    const navToggle = document.createElement("button");
    navToggle.type = "button";
    navToggle.className = "review-nav-toggle";
    navToggle.setAttribute("aria-label", "Screens");
    navToggle.setAttribute("aria-controls", panel.id);
    navToggle.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';
    const setNavOpen = (open) => {
      html.classList.toggle("review-nav-open", open);
      navToggle.setAttribute("aria-expanded", String(open));
    };
    setNavOpen(false);
    navToggle.addEventListener("click", () => setNavOpen(!html.classList.contains("review-nav-open")));
    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || !html.classList.contains("review-nav-open")) return;
      setNavOpen(false);
      navToggle.focus();
    });
    const controls = document.createElement("div");
    controls.className = "review-controls";
    const screenList = document.createElement("div");
    screenList.className = "review-list";

    const mark = () => {
      const active = listedEntryOf(state);
      for (const element of screenList.querySelectorAll("button")) element.classList.toggle("on", element.dataset.state === active);
      syncUrl();
    };
    const choose = (next) => {
      state = next;
      if (onPhone) setNavOpen(false);
      if (!onPhone && widthOf(next) <= PHONE_WIDTH && viewport !== "phone") {
        viewport = "phone";
        applyViewport();
      }
      frame.src = frameSource();
      mark();
    };
    const renderScreenList = () => {
      const savedScroll = screenList.scrollTop;
      const catalog = currentLook === "reimagined" ? window.RxCatalog : window.WebCatalog;
      const nodes = [];
      if (currentLook === "reimagined") {
        const hint = document.createElement("p");
        hint.className = "review-hint";
        hint.textContent = LIST_HINT;
        nodes.push(hint);
      }
      for (const row of catalog) {
        const listed = row.screens.filter(([value]) => isListed(value));
        if (!listed.length) continue;
        nodes.push(...group(row.name, "review-states", listed.map(([value, title]) => button(title, false, () => choose(value), { state: value }))));
      }
      screenList.replaceChildren(...nodes);
      screenList.scrollTop = savedScroll;
      mark();
    };

    const iconGroup = document.createElement("div");
    iconGroup.className = "review-icon-group";
    iconGroup.append(...group("Start screen upload icon", "review-switch review-icon-switch", [["into-the-cloud", "Into the cloud"], ["zero-gravity", "Zero gravity"]].map(([id, label]) => button(label, id === currentIcon, () => {
      currentIcon = id;
      for (const element of iconGroup.querySelectorAll("button")) element.classList.toggle("on", element.dataset.icon === currentIcon);
      frame.src = frameSource();
      syncUrl();
    }, { icon: id }))));

    const switchLook = (id) => {
      if (id === currentLook) return;
      currentLook = id;
      if (id === "reimagined" && !isReimagined(state)) state = "c-start";
      if (id === "upstream" && isReimagined(state)) state = "start";
      for (const element of controls.querySelectorAll(".review-look-switch button")) element.classList.toggle("on", element.dataset.look === currentLook);
      iconGroup.classList.toggle("is-hidden", currentLook !== "reimagined");
      renderScreenList();
      frame.src = frameSource();
    };
    const switchViewport = (id) => {
      explicitViewport = true;
      viewport = id;
      applyViewport();
      syncUrl();
    };
    const syncThemeShell = (id) => {
      theme = id === "light" ? "light" : "dark";
      html.dataset.theme = theme;
      html.style.colorScheme = theme;
      for (const element of controls.querySelectorAll(".review-theme-switch button")) element.classList.toggle("on", element.dataset.theme === theme);
      syncUrl();
    };
    const switchTheme = (id) => {
      syncThemeShell(id);
      if (currentLook !== "upstream" && frame.contentWindow && frame.contentDocument?.querySelector("#root > *")) {
        frame.contentWindow.postMessage({ source: "0gdrive-web-review-theme", theme }, "*");
      } else {
        frame.src = frameSource();
      }
    };

    controls.append(
      ...group("Look", "review-switch review-look-switch", [["reimagined", "0G Drive refresh"], ["upstream", "Original"]].map(([id, label]) => button(label, id === currentLook, () => switchLook(id), { look: id }))),
      ...(onPhone ? [] : group("Viewport", "review-switch review-viewport-switch", [["desktop", "Desktop"], ["tablet", "Tablet"], ["phone", "Phone"]].map(([id, label]) => button(label, id === viewport, () => switchViewport(id), { viewport: id })))),
      ...group("Theme", "review-switch review-theme-switch", [["dark", "Dark"], ["light", "Light"]].map(([id, label]) => button(label, id === theme, () => switchTheme(id), { theme: id }))),
      iconGroup,
    );
    iconGroup.classList.toggle("is-hidden", currentLook !== "reimagined");
    panel.append(controls, screenList);

    window.addEventListener("message", (event) => {
      if (event.source === frame.contentWindow && event.data?.source === "0gdrive-web-review") {
        if (event.data.state !== undefined) {
          state = event.data.state;
          mark();
        }
        if (event.data.theme === "dark" || event.data.theme === "light") syncThemeShell(event.data.theme);
        viewportBox.classList.toggle("is-standalone", Boolean(event.data.standalone));
      }
    });
    frame.addEventListener("load", syncFrameViewport);
    window.addEventListener("resize", fitDevice);
    root.remove();
    document.body.append(panel, stage, navToggle);
    html.classList.add("review");
    html.style.colorScheme = theme;
    renderScreenList();
    applyViewport();
    frame.src = frameSource();
  }

  const missing = entries.filter(([state]) => !W.screens[state]).map(([state]) => state);
  if (missing.length) console.error(`web-frame.js: the catalog names screens that are not defined: ${missing.join(", ")}`);

  if (!capture) {
    reviewShell();
    return;
  }
  if (inShell) {
    html.classList.toggle("is-device-frame", W.query.get("framed") === "1");
    window.addEventListener("message", (event) => {
      if (event.data?.source === "0gdrive-web-review-viewport") html.classList.toggle("is-device-frame", Boolean(event.data.framed));
      if (event.data?.source === "0gdrive-web-review-theme") {
        const nextTheme = event.data.theme === "light" ? "light" : "dark";
        if (html.dataset.theme === nextTheme) return;
        const scrollY = window.scrollY;
        html.dataset.theme = nextTheme;
        html.style.colorScheme = nextTheme;
        if (liveActive()) renderLive();
        else if (current) show(current, currentArgs);
        window.scrollTo(0, scrollY);
      }
    });
  }
  const first = W.query.get("state");
  const initialState = first && W.screens[first] ? first : "start";
  if (liveEnabled && LIVE_ENTRY_STATES.has(initialState)) {
    seedSessionFor(initialState);
    renderLive({ initial: true });
  } else {
    show(initialState);
  }
  document.fonts.ready.then(() => report(first ?? undefined));
})();
