(function () {
  const W = window.Web;
  const UI = (W.ui = {});
  const svg = (body, className = "ico", width = "1.5") => `<svg class="${className}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  const more = '<svg class="ico" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>';
  const kebab = '<svg class="ico" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="12" cy="19" r="1.8"/></svg>';
  const upload = svg('<path d="M12 20V9M7 14l5-5 5 5M5 4h14"/>');
  const gear = svg('<path d="M12 9a3 3 0 110 6 3 3 0 010-6z"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-2.9 1.2V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-2.9-1.2l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00-1.2-2.9H3a2 2 0 110-4h.1a1.7 1.7 0 001.2-2.9l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/>', "tree-folder-ico", "1.5");
  const clockPath = '<path d="M12 3a9 9 0 110 18 9 9 0 010-18zM12 7v5l3 2"/>';
  const trashPath = '<path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13M10 11v6M14 11v6"/>';
  const askPath = '<path d="M4 5h16v11H9l-5 4z"/>';
  const copy = svg('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>');
  const caretUp = svg('<path d="M6 15l6-6 6 6"/>');
  const search = svg('<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>');
  const ICONS = {
    deleteForever: '<path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13M10 11l4 5M14 11l-4 5"/>',
    share: '<path d="M10 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM3.5 20a6.5 6.5 0 0113 0M19 8v6M16 11h6"/>',
    alert: '<path d="M12 3.5l9 16H3zM12 10v4M12 17h.01"/>',
    paused: '<circle cx="12" cy="12" r="9"/><path d="M10 9v6M14 9v6"/>',
    wallet: '<path d="M4 7h14a2 2 0 012 2v8a2 2 0 01-2 2H4zM4 7V6a2 2 0 012-2h10M16 13h.01"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
    lock: '<path d="M7 11V8a5 5 0 0 1 10 0v3M5 11h14v9H5z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    external: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    key: '<path d="M14.5 9.5a4 4 0 1 1-1.2-2.8L21 14v3h-3v-2h-2v-2h-2"/>',
    send: '<path d="M12 19V5M6 11l6-6 6 6"/>',
    down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
    back: '<path d="M15 6l-6 6 6 6"/>',
    sparkles: '<path d="M11 3l1.8 4.6L17.4 9.4l-4.6 1.8L11 15.8l-1.8-4.6L4.6 9.4l4.6-1.8zM18.5 14.5l.8 2 2 .7-2 .8-.8 2-.7-2-2-.8 2-.7z"/>',
    folderPlus: '<path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z"/><path d="M12 11v5M9.5 13.5h5"/>',
    move: '<path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z"/><path d="M9.5 13.5h5M12.5 11l2.5 2.5-2.5 2.5"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    minus: '<path d="M5 12h14"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
    upload: '<path d="M12 20V9M7 14l5-5 5 5M5 4h14"/>',
    filter: '<path d="M4 6h16M7 12h10M10 18h4"/>',
    chevronDown: '<path d="M6 9l6 6 6-6"/>',
  };
  UI.icon = (name, className = "ico", width = "1.5") => (ICONS[name] ? svg(ICONS[name], className, width) : W.icon(name, className));
  UI.folderGlyph = (open = false) =>
    svg(open ? '<path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v1H3z"/><path d="M3 10h18l-1.5 7.5a2 2 0 01-2 1.5h-11a2 2 0 01-2-1.5z"/>' : '<path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z"/>', "tree-folder-ico", "1.5");
  UI.icons = { more, upload, copy, search };
  UI.sheetGrab = '<div class="sheet-grab" aria-hidden="true"></div>';

  const HERO_CLOUD = "M14 34A7 7 0 0 1 13.4 20.03 11 11 0 0 1 34.6 17.2 8.5 8.5 0 0 1 34 34Z";
  const HERO_DOC = "M18 10h9.5l6.5 6.5V36a2 2 0 0 1-2 2H18a2 2 0 0 1-2-2V12a2 2 0 0 1 2-2Z";
  const heroStar = (x, y, r) => {
    const k = r * 0.22;
    return `M${x} ${y - r}C${x + k} ${y - k} ${x + k} ${y - k} ${x + r} ${y}C${x + k} ${y + k} ${x + k} ${y + k} ${x} ${y + r}C${x - k} ${y + k} ${x - k} ${y + k} ${x - r} ${y}C${x - k} ${y - k} ${x - k} ${y - k} ${x} ${y - r}Z`;
  };
  const HERO_ICONS = {
    "into-the-cloud": (g, S, F, soft, K) =>
      `<defs><linearGradient id="${g}-tail" gradientUnits="userSpaceOnUse" x1="0" y1="31" x2="0" y2="45"><stop offset="0" style="stop-color:var(--hero-g2)"/><stop offset="1" style="stop-color:var(--hero-g2);stop-opacity:0"/></linearGradient></defs><path d="${HERO_CLOUD}" ${soft}/><path d="${HERO_CLOUD}" ${S}/><path d="M24 32.7V35.3" ${K("stroke")} stroke-width="6.5" stroke-linecap="butt" fill="none"/><g class="motion-rise"><path d="M24 32.5V45" stroke="url(#${g}-tail)" stroke-width="2.4" stroke-linecap="round" fill="none"/><path d="M24 33V18.5M18.6 23.9 24 18.5l5.4 5.4" ${S} stroke-width="2.4"/></g>`,
    "zero-gravity": (g, S, F, soft, K) =>
      `<g class="motion-sway"><g transform="rotate(-14 24.5 29)"><path d="M4 29A20.5 5.6 0 0 1 45 29" ${S} stroke-width="1.6" stroke-opacity="0.5"/></g></g><g class="motion-float"><path d="${HERO_DOC}" ${K("fill")}/><path d="${HERO_DOC}" ${soft}/><path d="${HERO_DOC}" ${S}/><path d="M27.5 10v4.5a2 2 0 0 0 2 2H34" ${S}/><path d="M22.3 23.4v-2a2.7 2.7 0 0 1 5.4 0v2" ${S} stroke-width="1.8"/><rect x="20.2" y="23.4" width="9.6" height="7.6" rx="1.9" ${F}/></g><g class="motion-sway"><g transform="rotate(-14 24.5 29)"><path d="M45 29A20.5 5.6 0 0 1 4 29" ${K("stroke")} stroke-width="5" fill="none"/><path d="M45 29A20.5 5.6 0 0 1 4 29" ${S} stroke-width="1.6"/><circle cx="40.2" cy="32.6" r="2" ${F}/></g></g><path class="motion-twinkle" d="${heroStar(9.5, 10, 3)}" ${F}/><path class="motion-twinkle-alt" d="${heroStar(40.5, 8.5, 2.2)}" ${F} fill-opacity="0.7"/>`,
  };
  let heroSerial = 0;
  UI.heroIconName = () => {
    const chosen = W.query.get("icon");
    return HERO_ICONS[chosen] ? chosen : "into-the-cloud";
  };
  UI.heroIcon = (name = UI.heroIconName()) => {
    const key = HERO_ICONS[name] ? name : "into-the-cloud";
    const id = `start-hero-${heroSerial++}`;
    const S = `stroke="url(#${id})" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"`;
    const F = `fill="url(#${id})"`;
    const soft = `fill="url(#${id})" fill-opacity="0.16"`;
    const K = (what) => `style="${what}:var(--hero-knock)"`;
    return `<svg class="hero-icon start-icon" data-hero-icon="${key}" viewBox="0 0 48 48" fill="none" aria-hidden="true" focusable="false"><defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="8" y1="5" x2="40" y2="43"><stop offset="0" style="stop-color:var(--hero-g1)"/><stop offset="1" style="stop-color:var(--hero-g2)"/></linearGradient></defs>${HERO_ICONS[key](id, S, F, soft, K)}</svg>`;
  };

  const glyphs = {
    upload: '<path d="M12 20V9M7 14l5-5 5 5M5 4h14"/>',
    folder: '<path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z"/>',
    trash: trashPath,
    activity: clockPath,
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
    filter: '<path d="M4 6h16M7 12h10M10 18h4"/>',
    blocked: '<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/>',
  };
  UI.empty = ({ glyph, text, action = "", live = false }) =>
    `<div class="empty-state"${live ? ' role="status"' : ""}>${svg(glyphs[glyph], "empty-glyph", "1.5")}${text ? `<p>${text}</p>` : ""}${action}</div>`;
  UI.emptyDrive = () => UI.empty({ glyph: "folder", text: '<span class="pointer-only">Drop files anywhere to upload.</span><span class="touch-only">Tap Upload to add files.</span><span class="touch-wide-only">Tap New, then Upload files, to add files.</span>' });

  const ACTIVITY_KINDS = { check: "added", restore: "added", folderPlus: "added", share: "shared" };
  const clockOf = (time) => {
    const [, hours, minutes, half] = time.match(/(\d+):(\d+) (AM|PM)/);
    return `${String((Number(hours) % 12) + (half === "PM" ? 12 : 0)).padStart(2, "0")}:${minutes}`;
  };
  const shareBadge = (className) => `<svg class="${className}" viewBox="0 0 24 24" aria-hidden="true"><rect x="1.5" y="1.5" width="21" height="21" rx="5" fill="currentColor" fill-opacity="0.18"/><g transform="translate(4.8 4.8) scale(0.6)"><path d="M10 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM3.5 20a6.5 6.5 0 0113 0M19 8v6M16 11h6" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></g></svg>`;
  const activityEntry = (entry) => `<li class="activity-entry ${entry.failed ? "failed" : ACTIVITY_KINDS[entry.icon] || "changed"}">${entry.icon === "share" ? shareBadge("ficon activity-badge") : W.iconBadge(entry.icon, "ficon activity-badge")}<div class="activity-text"><p>${entry.text}</p>${entry.more ? `<p class="activity-more">${entry.more}</p>` : ""}</div><time datetime="${entry.date}T${clockOf(entry.time)}">${entry.time}</time></li>`;
  UI.activity = (entries) => {
    const days = [];
    for (const entry of entries) {
      if (days.at(-1)?.title !== entry.day) days.push({ title: entry.day, entries: [] });
      days.at(-1).entries.push(entry);
    }
    return `<div class="activity-view">${days.map((day, index) => `<section class="activity-day" aria-labelledby="activity-day-${index}"><h2 class="activity-head" id="activity-day-${index}">${day.title}</h2><ul class="activity-list">${day.entries.map(activityEntry).join("")}</ul></section>`).join("")}</div>`;
  };

  UI.select = ({ label, value, options, id = `ui-select-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}` }) =>
    `<div class="ui-select-wrap"><button type="button" class="ui-select" id="${id}" aria-label="${label}" aria-labelledby="${id} ${id}-value" aria-haspopup="listbox" aria-expanded="false" aria-controls="${id}-list"><span class="ui-select-value" id="${id}-value">${value}</span><svg class="ico ui-select-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button><div class="ui-select-backdrop" hidden></div><div class="ui-select-menu" hidden>${UI.sheetGrab}<div class="ui-select-head"><span class="ui-select-title">${label}</span><button type="button" class="btn small ghost icon-only tray-close" data-action="close-select" aria-label="Close ${label}" title="Close ${label}">${W.icon("close")}</button></div><div class="ui-select-opts" id="${id}-list" role="listbox" aria-label="${label}" tabindex="-1">${options.map((option) => `<button type="button" role="option" aria-selected="${option === value}"${option === value ? ' class="selected"' : ""}>${W.icon("check")}<span class="ui-select-opt">${option}</span></button>`).join("")}</div></div></div>`;

  UI.TYPE_FILTERS = [
    { id: "all", label: "All types", emptyNoun: "files" },
    { id: "documents", label: "Documents", emptyNoun: "documents", exts: ["pdf", "doc", "docx", "txt", "md", "xls", "xlsx", "ppt", "pptx", "csv", "rtf", "odt", "ods", "odp"] },
    { id: "images", label: "Images", emptyNoun: "images", exts: ["jpg", "jpeg", "png", "gif", "webp", "svg", "avif", "bmp", "ico", "heic"] },
    { id: "videos", label: "Videos", emptyNoun: "videos", exts: ["mp4", "mov", "webm", "mkv", "avi", "m4v"] },
    { id: "audio", label: "Audio", emptyNoun: "audio files", exts: ["mp3", "wav", "flac", "m4a", "ogg", "aac", "opus"] },
    { id: "archives", label: "Archives", emptyNoun: "archives", exts: ["zip", "tar", "gz", "tgz", "7z", "rar", "bz2", "xz"] },
    { id: "other", label: "Other", emptyNoun: "other files" },
  ];
  const EXT_TO_TYPE = new Map();
  for (const cat of UI.TYPE_FILTERS) {
    if (cat.exts) for (const ext of cat.exts) EXT_TO_TYPE.set(ext, cat.id);
  }
  UI.fileCategory = (file) => {
    const name = String(file?.name || "");
    const dot = name.lastIndexOf(".");
    const ext = dot > 0 && dot < name.length - 1 ? name.slice(dot + 1).toLowerCase() : "";
    return EXT_TO_TYPE.get(ext) || "other";
  };
  const TYPE_CATEGORY_IDS = new Set(["documents", "images", "videos", "audio", "archives", "other"]);
  const normalizeTypeSet = (value) => {
    const out = new Set();
    if (!value) return out;
    if (typeof value === "string") {
      if (TYPE_CATEGORY_IDS.has(value)) out.add(value);
      return out;
    }
    for (const id of value) {
      if (TYPE_CATEGORY_IDS.has(id)) out.add(id);
    }
    return out;
  };
  const selectedCategories = (typeFilter) => {
    const active = normalizeTypeSet(typeFilter);
    return UI.TYPE_FILTERS.filter((c) => c.id !== "all" && active.has(c.id));
  };
  UI.typeCounts = (files = []) => {
    const counts = { all: files.length, documents: 0, images: 0, videos: 0, audio: 0, archives: 0, other: 0 };
    for (const file of files) counts[UI.fileCategory(file)]++;
    return counts;
  };
  UI.filterByType = (files = [], typeFilter = null) => {
    const active = normalizeTypeSet(typeFilter);
    return active.size ? files.filter((file) => active.has(UI.fileCategory(file))) : files;
  };
  UI.typeLabel = (typeFilter = null) => {
    const chosen = selectedCategories(typeFilter);
    if (!chosen.length) return "All types";
    if (chosen.length === 1) return chosen[0].label;
    return `${chosen.length} types`;
  };
  UI.typeEmptyNoun = (typeFilter = null) => {
    const chosen = selectedCategories(typeFilter);
    if (chosen.length === 1) return chosen[0].emptyNoun;
    if (chosen.length >= 2) return "matching files";
    return "files";
  };

  let typeFilterSerial = 0;
  UI.typeFilter = ({ value = null, files = W.files, counts = null } = {}) => {
    const selectedSet = normalizeTypeSet(value);
    const activeCats = selectedCategories(selectedSet);
    const active = activeCats.length > 0;
    const resolved = counts || UI.typeCounts(files || []);
    const activeLabel = UI.typeLabel(selectedSet);
    const listId = `type-filter-list-${typeFilterSerial++}`;
    const allRow = `<button type="button" role="option" data-type-value="all" aria-selected="${!active}" class="type-filter-all${!active ? " selected" : ""}">${W.icon("check")}<span class="ui-select-opt">All types</span><span class="type-filter-count">${resolved.all ?? 0}</span></button>`;
    const sep = '<hr class="type-filter-sep" role="separator">';
    const catRows = UI.TYPE_FILTERS.slice(1).map((cat) => {
      const selected = selectedSet.has(cat.id);
      const count = resolved[cat.id] ?? 0;
      const cls = [selected ? "selected" : "", !selected && count === 0 ? "is-zero" : ""].filter(Boolean).join(" ");
      const box = `<span class="tag-box type-filter-box" data-state="${selected ? "all" : "none"}" aria-hidden="true">${selected ? UI.icon("check", "ico", "3") : ""}</span>`;
      return `<button type="button" role="option" data-type-value="${cat.id}" aria-selected="${selected}"${cls ? ` class="${cls}"` : ""}>${box}<span class="ui-select-opt">${cat.label}</span><span class="type-filter-count">${count}</span></button>`;
    }).join("");
    const triggerLabel = active ? `Filter by type: ${activeLabel}` : "Filter by type";
    const chevron = active ? "" : UI.icon("chevronDown", "ico type-filter-chevron");
    const trigger = `<button type="button" class="type-filter-trigger" aria-label="${W.esc(triggerLabel)}" title="${W.esc(triggerLabel)}" aria-haspopup="listbox" aria-expanded="false" aria-controls="${listId}">${UI.icon("filter")}<span class="type-filter-label">${W.esc(active ? activeLabel : "Type")}</span>${chevron}</button>`;
    const control = active
      ? `<div class="type-filter-pill">${trigger}<button type="button" class="type-filter-clear" data-action="clear-type-filter" aria-label="Clear type filter" title="Clear type filter">${W.icon("close")}</button></div>`
      : trigger;
    const dataVal = active ? activeCats.map((c) => c.id).join(",") : "all";
    const foot = `<div class="type-filter-foot">${active ? '<button type="button" class="btn small" data-action="clear-type-filter">Clear</button>' : ""}<button type="button" class="btn primary small type-filter-done" data-action="close-type-menu">Done</button></div>`;
    return `<div class="type-filter-wrap${active ? " is-active" : ""}" data-type-filter="${W.esc(dataVal)}">${control}<div class="type-filter-backdrop" hidden></div><div class="type-filter-menu" hidden>${UI.sheetGrab}<div class="type-filter-head"><span class="type-filter-title">Filter by type</span></div><div class="type-filter-opts" id="${listId}" role="listbox" aria-label="Filter by type" aria-multiselectable="true" tabindex="-1">${allRow}${sep}${catRows}</div>${foot}</div></div>`;
  };

  let menuSerial = 0;
  UI.menu = (items, name = "", id = "") =>
    `<div class="action-menu"${id ? ` id="${id}"` : ""} role="menu"${name ? ` aria-label="Actions for ${name}"` : ""}>${UI.sheetGrab}${name ? `<p class="action-menu-title" aria-hidden="true" title="${name}">${name}</p>` : ""}${items.map((item) => (item === "-" ? '<hr role="separator">' : `<button type="button" role="menuitem" class="${[item.danger ? "danger" : "", item.disabled ? "is-disabled" : ""].filter(Boolean).join(" ")}"${item.disabled ? ' aria-disabled="true" tabindex="-1"' : ""}${item.disabled ? "" : W.go(item.go)}>${UI.icon(item.icon)}${item.label}</button>`)).join("")}</div>`;
  UI.moreButton = (name, screen = "menu", menu = null) => {
    const menuId = menu ? `action-menu-${menuSerial++}` : "";
    return `<span class="menu-anchor"><button type="button" class="more-btn" aria-label="More actions for ${name}" aria-haspopup="menu" aria-expanded="${menu ? "true" : "false"}"${menuId ? ` aria-controls="${menuId}"` : ""}${W.go(screen)}>${kebab}</button>${menu ? `<button type="button" class="action-menu-backdrop" tabindex="-1" aria-label="Close menu"></button>${UI.menu(menu, name, menuId)}` : ""}</span>`;
  };
  UI.tipButton = ({ icon, label, danger = false, wide = false, go, tip = false, name = "" }) =>
    `<button class="more-btn tooltip-trigger${danger ? " danger" : ""}${wide ? " wide-only" : ""}${tip ? " show-tip" : ""}" aria-label="${name ? `${label} ${name}` : label}" data-tip="${label}"${W.go(go)}>${UI.icon(icon)}</button>`;
  UI.check = (label, { checked = false, indeterminate = false, go, tile = false, text = "", attrs = "" } = {}) =>
    `<label class="item-check${tile ? " tile-check-target" : ""}${text ? " with-text" : ""}"><input type="checkbox"${tile ? ' class="tile-check"' : ""}${text ? "" : ` aria-label="${label}"`}${checked ? " checked" : ""}${indeterminate ? " data-indeterminate" : ""}${W.go(go)}${attrs ? ` ${attrs}` : ""}>${text}</label>`;

  UI.commands = {
    file: [
      { icon: "download", label: "Download", go: "download", atRest: true },
      { icon: "share", label: "Share", go: "share" },
      { icon: "move", label: "Move to…", go: "move", write: true, wide: true },
      { icon: "rename", label: "Rename", go: "rename-ok", write: true, wide: true },
      { icon: "trash", label: "Move to trash", danger: true, inline: false, go: "toast" },
    ],
    trash: [{ icon: "restore", label: "Restore", go: "restored" }, { icon: "deleteForever", label: "Delete forever", danger: true, go: "delete" }],
    folder: [
      { icon: "move", label: "Move to…", go: "move", write: true },
      { icon: "rename", label: "Rename", go: "rename-folder", write: true },
      { icon: "trash", label: "Move to trash", danger: true, inline: false, go: "folder-trash" },
    ],
  };
  const allowed = (kind, readOnly) => UI.commands[kind].filter((command) => !(readOnly && command.write));
  const inlineAllowed = (kind, readOnly) => allowed(kind, readOnly).filter((command) => command.inline !== false && !command.atRest);
  const atRestAllowed = (kind, readOnly) => allowed(kind, readOnly).filter((command) => command.atRest);
  UI.commandMenu = (kind, readOnly = false) => {
    const list = allowed(kind, readOnly);
    const safe = list.filter((command) => !command.danger);
    const danger = list.filter((command) => command.danger);
    return [...safe, ...(danger.length && safe.length ? ["-"] : []), ...danger];
  };
  UI.rowCommands = (name, kind, { readOnly = false, tip, menu = "menu-narrow", open = false, menuItems = null } = {}) =>
    `<div class="row-act-bar"><div class="row-act-icons" role="group" aria-label="Quick actions for ${name}">${inlineAllowed(kind, readOnly).map((command) => UI.tipButton({ ...command, tip: tip === command.label })).join("")}</div>${atRestAllowed(kind, readOnly).map((command) => `<span class="row-download">${UI.tipButton({ ...command, name, tip: tip === command.label })}</span>`).join("")}<span class="row-more-btn">${UI.moreButton(name, menu, open ? (menuItems || UI.commandMenu(kind, readOnly)) : null)}</span></div>`;

  UI.header = ({ pills = null, search: hasSearch = true, drive = true, ask: hasAsk = true, askOpen = false, theme: hasTheme = true, extra = "", navOpen = false, query = "", searchOpen = Boolean(query) } = {}) => {
    const dark = W.dark();
    const navToggle = drive ? `<button class="nav-toggle" aria-label="Navigation" aria-expanded="${navOpen}" aria-controls="places"${W.go(navOpen ? "phone-list" : "phone-menu")}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button>` : "";
    const box = hasSearch ? `<div class="searchbox"><svg class="searchbox-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M11 4a7 7 0 105.2 11.7L20 19.5M16.2 15.7A7 7 0 0011 4"/></svg><input type="search" placeholder="Search your drive" aria-label="Search your drive" value="${query}"></div>` : "";
    const searchOpener = hasSearch ? `<button class="btn small ghost icon-only search-open-btn" aria-label="Search your drive" title="Search your drive"${W.go("search-phone")}>${search}</button>` : "";
    const ask = hasAsk ? `<button class="btn small ghost ask-btn" aria-label="Ask the assistant" title="Ask about 0G Drive" aria-expanded="${askOpen}"${askOpen ? ' aria-controls="ask-panel"' : ""}>${svg(askPath)}<span class="label">Ask</span></button>` : "";
    const themeToggle = hasTheme ? `<button class="btn small ghost icon-only theme-switch" aria-label="${dark ? "Switch to light theme" : "Switch to dark theme"}" title="${dark ? "Light theme" : "Dark theme"}">${W.icon(dark ? "sun" : "moon")}</button>` : "";
    const close = hasSearch ? `<button class="btn small ghost icon-only search-close-btn" aria-label="Close search" title="Close search"${W.go("phone-list")}>${W.icon("close")}</button>` : "";
    const shownPills = pills ?? (drive ? UI.accountPills() : [UI.testnetPill]);
    const right = `<div class="status-pills">${shownPills.map((pill) => UI.pill(pill, drive)).join("")}${extra}${themeToggle}${ask}</div>${searchOpener}${searchOpen ? close : ""}`;
    return `<header class="header${searchOpen ? " is-searching" : ""}"><div class="brand">${navToggle}${W.logo()}<span class="brand-name">Drive</span></div>${box}${right}</header>`;
  };

  const FOLDER_SCREENS = { Contracts: "folder-contracts", Photos: "folder-photos", "Photos/2026": "folder-photos-2026", "Photos/2026/Trips": "folder-trips", "Photos/2026/Trips/Coast": "folder-deep", "Taxes 2026": "folder-taxes" };
  const PHONE_FOLDER_SCREENS = { Photos: "phone-folder", "Photos/2026/Trips/Coast": "folder-deep-phone" };
  UI.folderScreen = (path) => FOLDER_SCREENS[path] ?? null;
  UI.phoneFolderScreen = (path) => PHONE_FOLDER_SCREENS[path] ?? null;
  UI.folderGo = (path) => `${W.go(UI.folderScreen(path))}${PHONE_FOLDER_SCREENS[path] ? ` data-go-phone="${PHONE_FOLDER_SCREENS[path]}"` : ""}`;
  UI.parentOf = (path) => (path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "");
  UI.nameOf = (path) => (path.includes("/") ? path.slice(path.lastIndexOf("/") + 1) : path);
  UI.ancestorsOf = (path) => path.split("/").slice(0, -1).map((_, index, parts) => parts.slice(0, index + 1).join("/"));
  UI.folderPaths = (folders = W.folders) => {
    const tops = folders.map(([name]) => name);
    const nested = Object.keys(UI.seedFolders || {}).filter((path) => path.includes("/") && tops.includes(path.split("/")[0]));
    return [...tops, ...nested];
  };

  UI.driveTreeLabel = (open) => (open ? "Collapse My drive folders" : "Expand My drive folders");
  UI.newMenu = ({ uploadOff = "", id = "new-menu" } = {}) => {
    const uploadItem = uploadOff
      ? `<button type="button" role="menuitem" tabindex="-1" class="is-disabled" data-new="upload" aria-disabled="true" aria-describedby="${uploadOff}">${upload}<span>Upload files</span></button>`
      : `<button type="button" role="menuitem" tabindex="-1" data-new="upload"${W.go("uploading")}>${upload}<span>Upload files</span></button>`;
    const folder = `<button type="button" role="menuitem" tabindex="-1" data-new="folder"${W.go("new-folder")}>${UI.icon("folderPlus")}<span>New folder</span></button>`;
    return `<div class="new-menu-block"><div class="new-menu-wrap"><button type="button" class="btn primary new-btn" aria-haspopup="menu" aria-expanded="false" aria-controls="${id}">${UI.icon("plus")}<span>New</span></button><div class="new-menu" id="${id}" role="menu" aria-label="New" hidden>${folder}${uploadItem}</div></div><div class="nav-rule" aria-hidden="true"></div></div>`;
  };

  UI.sidebar = ({ view = "drive", folder = null, trash = 3, attention = 0, open = false, folders = W.folders, back = "phone-list", tree: liveTree = null, expanded = null, create = true, uploadOff = "", treeOpen = true, settings = "settings" } = {}) => {
    const place = folder ? null : view;
    const item = (id, label, icon, go, end = "", extra = "") => `<button class="nav-item${place === id ? " active" : ""}${extra}"${place === id ? ' aria-current="page"' : ""}${W.go(go)}>${icon}<span>${label}</span>${end}</button>`;
    const spacer = '<span class="tree-caret spacer" aria-hidden="true"></span>';
    const paths = liveTree || UI.folderPaths(folders);
    const unfolded = expanded || new Set(folder ? UI.ancestorsOf(folder) : []);
    const slugOf = (p) => p.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "folder";
    const renderBranch = (parent, depth) => {
      const kids = paths.filter((p) => UI.parentOf(p) === parent).sort((a, b) => UI.nameOf(a).localeCompare(UI.nameOf(b)));
      return kids.map((path) => {
        const name = UI.nameOf(path);
        const hasKids = paths.some((p) => UI.parentOf(p) === path);
        const isExp = unfolded.has(path);
        const childId = `tree-children-${slugOf(path)}`;
        const caretHtml = hasKids
          ? `<button type="button" class="tree-caret" data-tree-toggle="${W.esc(path)}" aria-label="${isExp ? "Collapse" : "Expand"} ${W.esc(name)}" aria-expanded="${isExp}" aria-controls="${childId}">${W.icon("chevron", `ico tree-chevron${isExp ? " open" : ""}`)}</button>`
          : spacer;
        const labelHtml = `<button class="tree-label" title="${W.esc(name)}" data-folder-path="${W.esc(path)}"${folder === path ? ' aria-current="page"' : ""}${UI.folderGo(path)}>${UI.folderGlyph(false)}<span class="tree-name">${W.esc(name)}</span></button>`;
        const rowHtml = `<div class="tree-row${depth > 0 ? " folder-tree-child" : ""}${folder === path ? " selected" : ""}" data-drop-folder="${W.esc(path)}">${caretHtml}${labelHtml}</div>`;
        const subHtml = hasKids ? `<div class="folder-tree-children" id="${childId}"${isExp ? "" : " hidden"}>${renderBranch(path, depth + 1)}</div>` : "";
        return `${rowHtml}${subHtml}`;
      }).join("");
    };
    const tree = renderBranch("", 0);
    const driveCaret = tree ? `<button type="button" class="drive-caret" aria-label="${UI.driveTreeLabel(treeOpen)}" aria-expanded="${treeOpen}" aria-controls="drive-tree">${W.icon("chevron", "ico drive-chevron")}</button>` : "";
    const driveRow = `<div class="nav-row${place === "drive" ? " active" : ""}" data-drop-folder="">${item("drive", "My drive", UI.folderGlyph(false), "list")}${driveCaret}</div>`;
    const treeHtml = tree ? `<div class="folder-tree${treeOpen ? "" : " is-folded"}" id="drive-tree">${tree}</div>` : "";
    const mark = attention && view !== "activity" ? `<span class="item-mark">${W.icon("alert")}${attention} failed</span>` : "";
    const head = `<div class="nav-head"><button class="btn small ghost icon-only" aria-label="Close navigation"${W.go(back)}>${W.icon("close")}</button></div>`;
    return `${open ? '<div class="nav-backdrop"></div>' : ""}<nav class="sidebar${open ? " open" : ""}" id="places" aria-label="Places">${head}${create ? UI.newMenu({ uploadOff }) : ""}<div class="nav"><div class="nav-scroll">${driveRow}${treeHtml}${item("tags", "Tags", W.icon("tag", "tree-folder-ico"), "tags")}${item("trash", "Trash", svg(trashPath, "tree-folder-ico", "1.5"), "trash", trash ? `<span class="nav-count" aria-label="${trash} items">${trash}</span>` : "")}${item("activity", "Activity", svg(clockPath, "tree-folder-ico", "1.5"), "activity", mark)}</div><div class="nav-end">${item("settings", "Settings", gear, settings)}${item("ask", "Ask the assistant", svg(askPath, "tree-folder-ico", "1.5"), "ask", "", " narrow-only")}</div></div></nav>`;
  };

  UI.bar = ({ crumbs = [["My drive", "list"]], crumbMenu = false, menuId = "crumb-menu", place = "", placeId = "", actions = "", view, listGo = "list", gridGo = "grid", typeFilter, suggest = null } = {}) => {
    const sep = '<span class="crumb-sep" aria-hidden="true">/</span>';
    const last = crumbs.length - 1;
    const folds = crumbs.length >= 3;
    const deep = crumbs.length >= 4;
    const folderAttr = (folderPath) => (folderPath !== undefined ? ` data-folder-path="${W.esc(folderPath)}"` : "");
    const dropAttr = (folderPath) => (folderPath !== undefined ? ` data-drop-folder="${W.esc(folderPath)}"` : "");
    const label = (text) => `<span class="crumb-text">${W.esc(text)}</span>`;
    const crumb = ([text, go, folderPath], index) => (index === last
      ? `<span class="crumb" aria-current="page" tabindex="-1" title="${W.esc(text)}">${label(text)}</span>`
      : `<button class="crumb" title="${W.esc(text)}"${folderAttr(folderPath)}${dropAttr(folderPath)}${W.go(go)}>${label(text)}</button>${sep}`);
    const menuItem = ([text, go, folderPath], near) => `<button type="button" role="menuitem" tabindex="-1"${near ? ' class="crumb-near-item"' : ""}${folderAttr(folderPath)}${W.go(go)}>${UI.folderGlyph(false)}<span>${W.esc(text)}</span></button>`;
    const moreCrumb = folds ? `<span class="crumb-more"><button type="button" class="crumb crumb-more-btn" aria-label="Show the whole path" aria-haspopup="menu" aria-expanded="${crumbMenu}" aria-controls="${menuId}">${more}</button>${sep}</span>` : "";
    const moreMenu = folds ? `<div class="crumb-menu" id="${menuId}" role="menu" aria-label="Show the whole path"${crumbMenu ? "" : " hidden"}>${crumbs.slice(0, -2).map((item) => menuItem(item, false)).join("")}${menuItem(crumbs[last - 1], true)}</div>` : "";
    const crumbClass = (index) => (index < last - 1 ? "crumb-far" : folds && index === last - 1 ? "crumb-near" : "");
    const trail = moreCrumb + crumbs.map((item, index) => (crumbClass(index) ? `<span class="${crumbClass(index)}">${crumb(item, index)}</span>` : crumb(item, index))).join("");
    const filter = typeFilter === false ? "" : typeFilter && typeof typeFilter === "object" ? UI.typeFilter(typeFilter) : view ? UI.typeFilter() : "";
    const toggle = view ? `<div class="layout-toggle" role="group" aria-label="Layout"><button class="${view === "list" ? "active" : ""}" title="List view" aria-label="List view" aria-pressed="${view === "list"}"${W.go(listGo)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg></button><button class="${view === "grid" ? "active" : ""}" title="Grid view" aria-label="Grid view" aria-pressed="${view === "grid"}"${W.go(gridGo)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/></svg></button></div>` : "";
    return `<section class="action-bar${deep ? " tree-deep-path" : ""}"><h1 class="sr-only">${W.esc(crumbs[last][0])}</h1><nav class="breadcrumb" aria-label="Breadcrumb">${trail}</nav>${moreMenu}${place ? `<span class="nav-place"${placeId ? ` id="${placeId}"` : ""}>${place}</span>` : ""}<div class="view-actions">${actions}${suggest ? UI.suggestButton(suggest) : ""}${filter}${toggle}</div></section>`;
  };
  UI.uploadButton = (go = "uploading") => `<button class="btn primary small upload-target" aria-label="Upload"${W.go(go)}>${upload}<span class="label">Upload</span></button>`;
  UI.folderButton = () => `<button class="btn small" aria-label="New folder" title="New folder"${W.go("new-folder")}>${UI.icon("folderPlus")}<span class="label">New folder</span></button>`;
  UI.driveActions = (uploadButton = UI.uploadButton("uploading")) =>
    `<div class="drive-fab drive-fab-narrow" role="group" aria-label="Upload and new folder">${UI.folderButton()}${uploadButton}</div>`;

  const day = (date) => date.split(",")[0];
  const when = (date) => `<span class="item-day">${day(date)}</span><span class="item-time">,${date.split(",")[1]}</span>`;
  const sortDown = svg('<path d="M12 5v14M7 14l5 5 5-5"/>', "ico sort-ico");
  const sortUp = svg('<path d="M12 19V5M7 10l5-5 5 5"/>', "ico sort-ico");
  const sortHead = (key, label, colClass, activeKey, activeDir) => {
    const dir = activeKey === key ? activeDir : "none";
    const arrow = dir === "ascending" ? sortUp : sortDown;
    return `<th class="${colClass}" aria-sort="${dir}"><button type="button" class="sort-btn" data-sort="${key}"><span>${label}</span>${arrow}</button></th>`;
  };
  const fileRow = (file, { selected, trash, readOnly, touch, selecting, tip, where, menu, menuItems }) => {
    const place = where && typeof where === "object" ? where : where ? { folder: where } : null;
    const sub = trash ? `${file.size} · ${file.left}` : place?.excerpt ? `${file.size} · ${day(file.date)} · ${place.excerpt}` : `${file.size} · ${day(file.date)}`;
    const placePath = place ? (place.path !== undefined ? place.path : place.folder === "My drive" ? "" : place.folder) : "";
    const from = trash && file.from ? file.from : place ? `<span class="muted fname-from" title="in ${W.esc(place.folder)}">in <button class="link in-text" data-folder-path="${W.esc(placePath)}"${W.go("phone-folder")}>${W.esc(place.folder)}</button></span>` : "";
    const fromHtml = trash && file.from ? `<span class="muted fname-from" title="${W.esc(file.from)}">${W.esc(file.from)}</span>` : from;
    const rowCls = [selected ? "row-selected" : "", menu ? "menu-open" : "", tip ? "force-hover" : ""].filter(Boolean).join(" ");
    const previewAttr = trash ? "" : W.go("preview");
    const dragAttr = !trash && !readOnly && !touch ? ' draggable="true"' : "";
    return `<tr class="${rowCls}" data-file-id="${W.esc(file.id)}"${dragAttr}><td class="td-check">${UI.check(`Select ${W.esc(file.name)}`, { checked: selected, go: selected ? (trash ? "trash" : "list") : (trash ? "trash-selected" : "selection"), attrs: 'data-action="toggle-sel"' })}</td><td class="fname"><div class="item-name">${W.thumb(file)}<span class="fname-text"><span class="item-name-line"><button class="fname-btn" title="${W.esc(file.name)}"${previewAttr}>${W.esc(file.name)}</button>${fromHtml}</span><span class="fname-sub muted">${sub}</span></span></div></td><td class="col-wide col-size">${file.size}</td><td class="col-wide col-date">${trash ? file.goes : when(file.date)}</td><td class="row-actions${selecting ? " is-selecting" : ""}">${UI.rowCommands(W.esc(file.name), trash ? "trash" : "file", { readOnly, tip, menu: trash ? "trash-menu" : "menu-narrow", open: menu, menuItems })}</td></tr>`;
  };
  const folderRow = ([name, meta, modified], { readOnly, touch, trash, selecting, menu, parent }) => {
    const fullPath = parent ? `${parent}/${name}` : name;
    const rowCls = ["folder-row", menu ? "menu-open" : ""].filter(Boolean).join(" ");
    const dragAttr = !trash && !readOnly && !touch ? ' draggable="true"' : "";
    const dropAttr = !trash && !readOnly ? ` data-drop-folder="${W.esc(fullPath)}"` : "";
    return `<tr class="${rowCls}" data-folder-path="${W.esc(fullPath)}"${dropAttr}${dragAttr}><td class="td-check"></td><td class="fname"><button class="folder-open" title="${W.esc(name)}" data-folder-path="${W.esc(fullPath)}"${UI.folderGo(fullPath)}>${UI.folderGlyph(false)}<span class="folder-text"><span class="folder-name">${W.esc(name)}</span><span class="folder-meta muted">${W.esc(meta)}${modified ? `<span class="folder-sub-date"> · ${day(modified)}</span>` : ""}</span></span></button></td><td class="col-wide col-size"></td><td class="col-wide col-date">${modified ? when(modified) : ""}</td><td class="folder-acts row-actions${selecting ? " is-selecting" : ""}">${UI.rowCommands(W.esc(name), "folder", { readOnly, menu: "folder-menu", open: menu })}</td></tr>`;
  };
  UI.list = ({ files = W.files, folders = W.folders, selected = [], trash = false, readOnly = false, tip = null, where = null, menuFor = null, touch = false, sortBy = trash || where ? "none" : "date", sortDir = "descending", folderSortBy = "name", folderSortDir = "ascending", parent = "", selectAllState = "none", fileMenuItems = null, emptyFiles = "" } = {}) =>
    `<section class="files files-pane${trash ? " trash-view" : ""}${readOnly ? " is-read-only" : ""}${touch ? " is-touch" : ""}">${folders.length ? `<div class="folders-head"><h2>Folders</h2></div><table class="folder-list" aria-label="Folders"><thead><tr><th class="th-check"></th>${sortHead("name", "Name", "col-name", folderSortBy, folderSortDir)}<th class="col-wide col-size"></th>${sortHead("date", "Modified", "col-wide col-date", folderSortBy, folderSortDir)}<th class="col-acts"><span class="sr-only">Actions</span></th></tr></thead><tbody>${folders.map((folder) => folderRow(folder, { readOnly, touch, trash, selecting: selected.length > 0, menu: menuFor === folder[0] || menuFor === (parent ? `${parent}/${folder[0]}` : folder[0]), parent })).join("")}</tbody></table><div class="file-list-head"><h2>Files</h2></div>` : ""}${files.length || (!folders.length && !emptyFiles) ? `<table><thead><tr><th class="th-check">${UI.check("Select all", { checked: selectAllState === "all", indeterminate: selectAllState === "some", go: trash ? "trash-selected" : "selection", attrs: 'data-select-all="1"' })}</th>${sortHead("name", "Name", "col-name", sortBy, sortDir)}${sortHead("size", "Size", "col-wide col-size", sortBy, sortDir)}${sortHead("date", trash ? "Auto-deletes" : "Uploaded", "col-wide col-date", sortBy, sortDir)}<th class="col-acts"><span class="sr-only">Actions</span></th></tr></thead><tbody>${files.map((file) => fileRow(file, { selected: selected.includes(file.id), trash, readOnly, touch, selecting: selected.length > 0, tip: tip && tip.file === file.id ? tip.label : undefined, where: where && where[file.id], menu: menuFor === file.id, menuItems: fileMenuItems })).join("")}</tbody></table>` : emptyFiles}</section>`;

  UI.tile = (file, { selected = false, variant = "v1", show = false, trash = false, readOnly = false, touch = false, where = "", menu = false, menuItems = null } = {}) => {
    const place = where && typeof where === "object" ? where : where ? { folder: where } : null;
    const media = `<button class="tile-media" title="${!trash && file.picture ? `Preview ${W.esc(file.name)}` : W.esc(file.name)}"${trash ? "" : W.go("preview")}>${W.thumb(file, "tile-thumb")}</button>`;
    const check = UI.check(`Select ${W.esc(file.name)}`, { checked: selected, go: selected ? (trash ? "trash" : "grid") : (trash ? "trash-selected" : "grid-selected"), tile: true, attrs: 'data-action="toggle-sel"' }).replace('class="tile-check"', `class="tile-check${variant === "v1" ? "" : " quiet"}"`);
    const fact = trash ? `${file.size} · ${file.left}` : place ? `${file.size} · in ${W.esc(place.folder)}` : `${file.size} · ${day(file.date)}`;
    const meta = `<span class="tile-meta muted">${fact}</span>`;
    const titleText = (trash ? [file.name, fact, ...(file.from ? [file.from] : [])] : [file.name, fact]).join("&#10;");
    const info = `<div class="tile-info" title="${titleText}"><span class="tile-name" title="${titleText}">${W.esc(file.name)}</span>${meta.replace('class="tile-meta muted"', `class="tile-meta muted" title="${titleText}"`)}</div>`;
    const items = menuItems || UI.commandMenu(trash ? "trash" : "file");
    const extra = variant === "v1" ? "" : variant === "v2" ? `<div class="app-overlay"><button class="more-btn" aria-label="Download ${W.esc(file.name)}">${W.icon("download")}</button><button class="more-btn" aria-label="Share ${W.esc(file.name)}">${UI.icon("share")}</button>${UI.moreButton(W.esc(file.name), "grid-menu", menu ? items : null)}</div>` : `<div class="corner-slot">${UI.moreButton(W.esc(file.name), "grid-menu", menu ? items : null)}</div>`;
    const dragAttr = !trash && !readOnly && !touch ? ' draggable="true"' : "";
    return `<div class="tile${selected ? " tile-selected" : ""}${show ? " show" : ""} ${variant}" data-file-id="${W.esc(file.id)}"${dragAttr}>${check}${media}${extra}<div class="tile-row">${info}${variant === "v1" ? UI.moreButton(W.esc(file.name), trash ? "trash-grid-menu" : "grid-menu", menu ? items : null) : ""}</div></div>`;
  };
  UI.folderTile = ([name, meta], variant = "v1", menu = false, parent = "", { readOnly = false, touch = false, trash = false } = {}) => {
    const fullPath = parent ? `${parent}/${name}` : name;
    const dragAttr = !trash && !readOnly && !touch ? ' draggable="true"' : "";
    const dropAttr = !trash && !readOnly ? ` data-drop-folder="${W.esc(fullPath)}"` : "";
    return `<div class="folder-tile ${variant}" data-folder-path="${W.esc(fullPath)}"${dropAttr}${dragAttr}><div class="tile-row"><button class="folder-open" title="${W.esc(name)}" data-folder-path="${W.esc(fullPath)}"${UI.folderGo(fullPath)}>${UI.folderGlyph(false)}<span class="folder-text"><span class="folder-name">${W.esc(name)}</span><span class="folder-meta muted">${W.esc(meta)}</span></span></button>${variant === "v1" ? UI.moreButton(W.esc(name), "grid-folder-menu", menu ? UI.commandMenu("folder", readOnly) : null) : ""}</div></div>`;
  };
  UI.grid = ({ files = W.files, folders = W.folders, selected = [], variant = "v1", show, trash = false, readOnly = false, touch = false, where = null, menuFor = null, parent = "", selectAllState = "none", fileMenuItems = null, emptyFiles = "" } = {}) =>
    `<section class="files files-pane${trash ? " trash-view" : ""}${readOnly ? " is-read-only" : ""}${touch ? " is-touch" : ""}">${folders.length ? `<div class="folders-head"><h2>Folders</h2></div><div class="folder-grid" aria-label="Folders">${folders.map((folder) => UI.folderTile(folder, variant, menuFor === folder[0] || menuFor === (parent ? `${parent}/${folder[0]}` : folder[0]), parent, { readOnly, touch, trash })).join("")}</div>` : ""}${files.length || (!folders.length && !emptyFiles) ? `<div class="file-grid-head">${folders.length ? "<h2>Files</h2>" : ""}${UI.check("Select all", { checked: selectAllState === "all", indeterminate: selectAllState === "some", text: "Select all", go: trash ? "trash-selected" : "grid-selected", attrs: 'data-select-all="1"' })}</div><div class="grid">${files.map((file) => UI.tile(file, { selected: selected.includes(file.id), variant, show: show === file.id, trash, readOnly, touch, where: where && where[file.id], menu: menuFor === file.id, menuItems: fileMenuItems })).join("")}</div>` : emptyFiles ? `${folders.length ? '<div class="file-grid-head"><h2>Files</h2></div>' : ""}${emptyFiles}` : ""}</section>`;

  UI.dragBadge = ({ label, kind = "file", staticPreview = false } = {}) => {
    const icon = kind === "folder" ? UI.folderGlyph(false) : W.icon("file");
    return `<div class="drag-badge${staticPreview ? " spec-static" : ""}"${staticPreview ? "" : ' aria-hidden="true"'}>${icon}<span class="drag-badge-label" title="${W.esc(label)}">${W.esc(label)}</span></div>`;
  };

  UI.selbar = ({ count, trash = false } = {}) =>
    `<div class="selection-bar" role="region" aria-label="Selection"><span class="sel-count" aria-live="polite">${count}<span class="sel-word"> selected</span></span>${trash
      ? `<button class="btn small tooltip-trigger" aria-label="Restore" data-tip="Restore"${W.go("restored")}>${W.icon("restore")}<span class="label">Restore</span></button><button class="btn small danger keep-label tooltip-trigger" aria-label="Delete forever" data-tip="Delete forever"${W.go("delete")}>${UI.icon("deleteForever")}<span class="label">Delete forever</span></button>`
      : `<button class="btn small tooltip-trigger" aria-label="Move to…" data-tip="Move to…"${W.go("move")}>${W.icon("move")}<span class="label">Move to…</span></button><button class="btn small tooltip-trigger" aria-label="Add tag" data-tip="Add tag"${W.go("add-tag")}>${W.icon("tag")}<span class="label">Add tag</span></button><button class="btn small danger tooltip-trigger" aria-label="Move to trash" data-tip="Move to trash"${W.go("toast")}>${W.icon("trash")}<span class="label">Move to trash</span></button>`}<button class="btn small ghost icon-only" aria-label="Clear selection" title="Clear selection"${W.go(trash ? "trash" : "list")}>${W.icon("close")}</button></div>`;

  const TAG_SEED = [
    { id: "own:clients", name: "Clients", kind: "own", state: "all", n: 2, total: 2 },
    { id: "own:harbour", name: "Harbour project", kind: "own", state: "some", n: 1, total: 2 },
    { id: "own:home", name: "Home", kind: "own", state: "none", n: 0, total: 2 },
  ];
  const TAG_TOPICS = [
    ["finance", "Finance"],
    ["work", "Work"],
    ["legal", "Contracts & legal"],
  ].map(([key, name]) => ({ id: `topic:${key}`, name, kind: "topic", state: "none", n: 0, total: 2 }));

  UI.tagPickerData = () => ({
    own: TAG_SEED.map((tag) => ({ ...tag })),
    topics: TAG_TOPICS.map((tag) => ({ ...tag })),
  });
  UI.tagModel = ({ own = TAG_SEED, topics = TAG_TOPICS, created = [], query = "" } = {}) => {
    const trimmed = query.trim();
    const low = trimmed.toLowerCase();
    const match = (tag) => !low || tag.name.toLowerCase().includes(low);
    const all = [...own, ...created, ...topics];
    const exact = Boolean(low && all.some((tag) => tag.name.toLowerCase() === low));
    const groups = [
      ["own", "Your tags", [...own, ...created].filter(match)],
      ["topic", "Auto tags", topics.filter(match)],
    ].filter(([, , list]) => list.length);
    const opts = [];
    for (const [, , list] of groups) for (const tag of list) opts.push(tag);
    if (low && !exact) opts.push({ create: true, name: trimmed });
    return { opts, groups, exact, low, query: trimmed };
  };
  UI.tagListHtml = ({ model = UI.tagModel(), staged = new Map(), active = -1 } = {}) => {
    const optHtml = (option, index) => {
      const id = `tag-opt-${index}`;
      const activeCls = index === active ? " active" : "";
      if (option.create) {
        return `<li class="tag-item" role="presentation"><div class="tag-opt tag-create${activeCls}" role="option" id="${id}" aria-selected="false" data-i="${index}">${UI.icon("plus")}<span class="tag-name">${W.esc(`Create tag “${option.name}”`)}</span></div></li>`;
      }
      const state = staged.has(option.id) ? staged.get(option.id) : option.state;
      const glyph = state === "all" ? UI.icon("check", "ico", "3") : state === "some" ? UI.icon("minus", "ico", "3") : "";
      const box = `<span class="tag-box" data-state="${state}" aria-hidden="true">${glyph}</span>`;
      const kindIcon = option.kind === "own" ? UI.icon("tag") : "";
      const meta = state === "some" ? `<span class="tag-meta">On ${option.n} of ${option.total}</span>` : "";
      return `<li class="tag-item" role="presentation"><div class="tag-opt${activeCls}" role="option" id="${id}" aria-selected="${state === "all"}"${state === "some" ? ' data-state="mixed" aria-description="Partially applied"' : ""} data-i="${index}" data-id="${W.esc(option.id)}">${box}${kindIcon}<span class="tag-name" title="${W.esc(option.name)}">${W.esc(option.name)}</span>${meta}</div></li>`;
    };
    let index = 0;
    const parts = model.groups.map(([kind, label, list]) => {
      const items = list.map(() => optHtml(model.opts[index], index++)).join("");
      return `<div class="tag-group" role="group" aria-labelledby="tag-group-${kind}"><div class="tag-head" id="tag-group-${kind}" role="presentation">${label}</div><ul class="tag-items" role="presentation">${items}</ul></div>`;
    });
    if (model.opts[index]?.create) parts.push(`<ul class="tag-items" role="presentation">${optHtml(model.opts[index], index)}</ul>`);
    return parts.join("") || '<p class="tag-empty">No tags match.</p>';
  };

  let drawerSerial = 0;
  const RUNNING = new Set(["uploading", "queued"]);
  const FINISHED = new Set(["done", "error", "cancelled"]);
  const END_MARKS = {
    done: { glyph: () => UI.icon("check"), text: "Uploaded" },
    cancelled: { glyph: () => svg(glyphs.blocked), text: "Canceled" },
  };
  const queueState = (row) => (row.state === "error" ? `${W.icon("alert")}Failed` : row.state === "uploading" ? (row.label || `${row.percent}%`) : (row.label || "Queued"));
  const plural = (count, one, other) => (count === 1 ? one : other).replace("{count}", String(count));
  const cancelButton = (row) => (RUNNING.has(row.state) && !row.saving ? `<button type="button" class="more-btn upload-drawer-cancel" aria-label="Cancel upload of ${W.esc(row.name)}" title="Cancel upload"${W.go(row.cancelGo)}>${W.icon("close")}</button>` : "");
  const cancelAllButton = (go) => `<button type="button" class="btn small ghost upload-drawer-cancel-all"${W.go(go)}>Cancel all</button>`;
  UI.uploadState = (rows) => {
    const count = (state) => rows.filter((row) => row.state === state).length;
    const [done, failed, canceled] = ["done", "error", "cancelled"].map(count);
    const total = rows.length;
    const finished = total > 0 && rows.every((row) => FINISHED.has(row.state));
    const succeeded = finished && done === total;
    const announcement = !finished ? plural(total, "Uploading {count} file.", "Uploading {count} files.")
      : succeeded ? plural(total, "{count} file uploaded.", "{count} files uploaded.")
      : `${done} of ${total} uploaded, ${failed ? `${failed} failed` : `${canceled} canceled`}.`;
    return { finished, succeeded, announcement };
  };
  UI.cancelUploadsDialog = ({ rows, back }) => {
    const running = rows.filter((row) => RUNNING.has(row.state) && !row.saving).length;
    const kept = rows.filter((row) => row.state === "done").length;
    const body = kept ? `<p class="ask-message" id="cancel-uploads-text">${plural(kept, "{count} finished upload will stay in your drive.", "{count} finished uploads will stay in your drive.")}</p>` : "";
    return `<div class="modal-backdrop"><div class="modal ask-modal" role="alertdialog" aria-modal="true" aria-labelledby="cancel-uploads-title"${kept ? ' aria-describedby="cancel-uploads-text"' : ""}>${UI.sheetGrab}<h2 id="cancel-uploads-title">${plural(running, "Cancel {count} upload?", "Cancel {count} uploads?")}</h2>${body}<div class="modal-actions"><button class="btn" type="button"${W.go(back)}>Keep uploading</button><button class="btn danger-solid" type="button"${W.go("upload-cancelled-all")}>Cancel uploads</button></div></div></div>`;
  };
  const drawerRow = (row) => {
    const mark = END_MARKS[row.state];
    const state = mark ? "" : `<span class="q-state s-${row.state}">${queueState(row)}</span>`;
    const end = mark ? `<span class="upload-drawer-end s-${row.state}" role="img" aria-label="${mark.text}">${mark.glyph()}</span>` : cancelButton(row);
    const progress = row.state === "uploading" ? `<span class="upload-progress" aria-hidden="true"><i style="width: ${row.percent}%"></i></span>` : "";
    const error = row.error ? `<p class="error-text">${W.icon("alert")}${row.error}</p>` : "";
    return `<div class="upload-drawer-row"><span class="q-name" title="${row.name}">${row.name}</span>${state}${end}${progress}${error}</div>`;
  };
  UI.drawer = ({ head, percent, rows = [], open = true, toggle = "uploading", clearGo = "list", cancelAll = open ? "upload-cancel-confirm" : "upload-cancel-confirm-closed" }) => {
    const listId = `upload-list-${drawerSerial++}`;
    const running = rows.some((row) => RUNNING.has(row.state));
    const { finished } = UI.uploadState(rows);
    const list = rows.length ? `<div class="upload-drawer-body" id="${listId}"><div class="upload-drawer-rows">${rows.map(drawerRow).join("")}</div></div>` : "";
    const stop = running ? cancelAllButton(cancelAll) : "";
    const expand = rows.length ? `<button class="btn small ghost icon-only upload-drawer-toggle" aria-label="Upload list" title="${open ? "Hide uploads" : "Show uploads"}" aria-expanded="${open}" aria-controls="${listId}"${W.go(toggle)}>${caretUp}</button>` : "";
    const clear = finished ? `<button class="btn small ghost icon-only upload-drawer-clear" aria-label="Clear upload list" title="Clear list"${W.go(clearGo)}>${W.icon("close")}</button>` : "";
    const bar = percent !== undefined ? `<span class="upload-progress" aria-hidden="true"><i style="width: ${percent}%"></i></span>` : "";
    const headLine = `<div class="upload-drawer-head"><div class="upload-drawer-state"><span>${head}</span>${bar}</div>${stop}${expand}${clear}</div>`;
    return `<section class="upload-drawer${open ? " open" : ""}" aria-label="Uploads">${list}${headLine}</section>`;
  };

  UI.dock = (parts) => `<div class="bottom-dock"><div class="dock-parts">${parts}</div></div>`;

  UI.toasts = (list) => `<div class="toast-stack">${list.map(({ text, action, error, progress }) => `<div class="toast${error ? " error" : ""}" role="${error ? "alert" : "status"}" aria-live="${error ? "assertive" : "polite"}">${error ? '<svg class="toast-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5v.01"/></svg>' : ""}<span class="toast-text">${W.esc(text)}${progress !== undefined ? `<span class="upload-progress" aria-hidden="true"><i style="width: ${progress}%"></i></span>` : ""}</span><span class="toast-acts">${action ? `<button class="toast-btn">${action}</button>` : ""}<button class="toast-close" aria-label="Dismiss"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></span></div>`).join("")}</div>`;

  UI.fileMenu = UI.commandMenu("file");
  UI.folderMenu = UI.commandMenu("folder");

  UI.sampleDrive = () =>
    `<div class="sample-drive" inert aria-hidden="true"><div class="layout">${UI.sidebar({ view: "drive", trash: 3, folders: W.folders })}<div class="content">${UI.bar({ crumbs: [["My drive"]], actions: UI.driveActions(), view: "list" })}${UI.list()}</div></div></div><div class="sample-drive-veil" aria-hidden="true"></div>`;

  const ASK_SUGGESTIONS = [
    "How do I recover my drive if I lose my wallet?",
    "Is my drive backed up?",
    "How do I add funds to my 0G Storage account?",
    "How does 0G Storage verify my files are stored?",
  ];
  const ASK_SOURCE = {
    path: "docs/user-guide.md",
    from: 104,
    to: 114,
    start: 102,
    lines: [
      "The standing and your wallet's balance are read again every 30 seconds while the page is open. **Settings** also holds **Appearance** (**Theme**: **Dark** or **Light**, and **Language**) and **Network** (**0G Galileo Testnet (16602) · Storage V2** and **Get testnet 0G**).",
      "",
      "## Security: recovery, password, key file",
      "",
      "The **Security and recovery** section in **Settings** shows:",
      "",
      "| Row | Meaning | Action |",
      "|---|---|---|",
      "| **Recovery** | Your drive key, locked to your wallet's recovery signature and kept with your drive on 0G Storage. On a new device: connect wallet → sign in by email → **Open my drive** → sign once. **Password only** for a drive set up with a recovery password instead. | None (on from setup) |",
      "| **Password** | A second lock on the drive key, for when you lose the wallet: opens this drive with read and delete access after signing in with your email. | **Set** / **Change** (no wallet prompt) |",
      "| **Key file** | A copy of your drive key to keep offline. | **Export** |",
      "",
      "The locked copies of your drive key live in your drive's **card**: a small public record at the start of your drive's root file, with your wallet address, your drive's storage key, your wallet's linking signature and your share key. It is readable by any key of your 0G Storage account, so a new device signed in to it can find and unlock your drive. Without your wallet signature, the password, or the key file, it is only encrypted bytes.",
      "",
      "### Recovery password",
    ],
  };
  const askCite = (label, sourceId = "") => `<button type="button" class="ask-cite"${sourceId ? ` data-source-id="${W.esc(sourceId)}"` : ""}${W.go("ask-source")}>${W.icon("file")}<span>${W.esc(label)}</span></button>`;
  UI.askCite = askCite;
  const askSteps = (steps) => (steps.length ? `<details class="ask-steps-log"><summary>${W.icon("chevron")}<span>${steps.length} ${steps.length === 1 ? "step" : "steps"}</span></summary><ul>${steps.map((step) => `<li>${W.icon("check")}<span>${step}</span></li>`).join("")}</ul></details>` : "");
  UI.askTurn = ({ question, steps = [], answer, meta = "", start = false }) =>
    `<article class="ask-turn"${start ? " data-start" : ""}><div class="ask-q"><span class="sr-only">You</span><p>${question}</p></div><div class="ask-a-wrap"><span class="sr-only">Assistant</span>${askSteps(steps)}<div class="ask-a">${answer}</div>${meta ? `<p class="ask-meta">${meta}</p>` : ""}</div></article>`;
  const ASK_TURN = {
    question: "How do I recover my drive if I lose my wallet?",
    steps: ["Searched the user guide for “lost wallet recovery password”", "Read docs/user-guide.md (lines 104 to 114)", "Highlighted Security and recovery in your drive"],
    answer: `<p>Set a <strong>recovery password</strong> in <strong>Settings</strong> under Security and recovery while you still have your wallet. ${askCite("User guide, lines 104 to 114")}</p><ol><li>Choose <strong>Lost access to your wallet?</strong> on the start screen.</li><li>Sign in with your email, wallet address, and recovery password to open with read and delete access.</li></ol>`,
    meta: "7,184 tokens · about 0.083 0G",
  };
  UI.ASK_TURN = ASK_TURN;
  UI.ASK_SOURCE = ASK_SOURCE;
  UI.ASK_SUGGESTIONS = ASK_SUGGESTIONS;
  const askLatest = (go) => (go ? `<button type="button" class="ask-latest" aria-label="Latest answer"${W.go(go)}>${UI.icon("down")}<span>Latest</span></button>` : "");
  const askComposer = (submitTo = "ask", latest = "") =>
    `<form class="ask-composer" data-ask-submit="${submitTo}">${askLatest(latest)}<div class="ask-field"><textarea rows="1" placeholder="Ask about 0G Drive or 0G" aria-label="Question"></textarea><button type="submit" class="ask-send" aria-label="Send question"${W.go(submitTo)}>${UI.icon("send")}</button></div></form><p class="ask-foot">Answers may be wrong, so check the sources. Never paste keys or passwords here.</p>`;
  UI.assist = ({ mode = "chat", turns = [ASK_TURN], latest = "", source = ASK_SOURCE, modal = false } = {}) => {
    const hasKey = mode !== "setup";
    const hasTurns = mode === "chat" || mode === "source";
    const newBtn = hasTurns ? `<button type="button" class="btn ghost small ask-new" aria-label="New chat" title="New chat"${W.go("ask-empty")}>${UI.icon("plus")}<span class="ask-new-lbl">New chat</span></button>` : "";
    const menu = hasKey
      ? `<div class="ask-menu-wrap"><button type="button" class="ask-icon ask-more-btn" aria-label="Assistant menu" aria-haspopup="menu" aria-expanded="false" aria-controls="ask-menu">${more}</button><div class="ask-menu" id="ask-menu" role="menu" aria-label="Assistant menu" hidden><a href="#" role="menuitem" class="ask-menu-item">${UI.icon("key")}<span>Balance and usage</span>${UI.icon("external", "ico ask-ext")}</a><button type="button" role="menuitem" class="ask-menu-item danger"${W.go("ask-setup")}>${W.icon("trash")}<span>Remove API key</span></button></div></div>`
      : "";
    const setupBody = `<div class="ask-setup"><h3>Connect your 0G API key</h3><p>This assistant answers from the 0G Drive guide, 0G docs, and source code. It runs in a secure enclave on 0G Private Computer and typically costs 0.05 to 0.25 0G per question.</p><ol class="ask-steps"><li><div class="ask-step-body"><a class="btn" href="#">${UI.icon("external")}<span>Create key at pc.0g.ai</span></a><p class="ask-help">Sign in, deposit 0G, and go to Dashboard &gt; API Keys &gt; Create. Use a separate key with a small balance because keys have no spending limit.</p></div></li><li><div class="ask-step-body"><form class="ask-key-row"><label class="sr-only" for="ask-api-key">0G Private Computer API key</label><input class="key-input ask-key-input" id="ask-api-key" type="password" placeholder="sk-…" autocomplete="off" spellcheck="false"><button type="submit" class="btn primary small"${W.go("ask-empty")}>Save key</button></form></div></li></ol><p class="ask-privacy">${UI.icon("lock")}<span>Your API key stays isolated from the drive page and is sent only to router-api.0g.ai. The assistant cannot see your files, drive keys, or wallet address.</span></p></div>`;
    const emptyBody = `<div class="ask-chat"><div class="ask-log"><div class="ask-empty"><div class="ask-sugs">${ASK_SUGGESTIONS.map((text) => `<button type="button" class="ask-sug"${W.go("ask")}>${UI.icon("sparkles")}<span>${text}</span></button>`).join("")}</div></div></div>${askComposer("ask")}</div>`;
    const chatBody = `<div class="ask-chat"${mode === "source" ? " hidden" : ""}><div class="ask-log"><div class="ask-thread">${turns.map(UI.askTurn).join("")}</div></div>${askComposer("ask", latest)}</div>`;
    const viewer = mode === "source"
      ? `<div class="ask-viewer" role="dialog" aria-labelledby="vw-path"><div class="ask-vw-head"><button type="button" class="ask-icon" aria-label="Back to answer"${W.go("ask")}>${UI.icon("back")}</button><div class="ask-vw-title"><b id="vw-path" title="${W.esc(source.path)}">${W.esc(source.path)}</b><span>Lines ${source.from} to ${source.to}</span></div><a class="btn ghost small ask-orig" href="#" aria-label="Open original" title="Open original">${UI.icon("external")}<span class="ask-orig-lbl">Open original</span></a></div><div class="ask-vw-body" tabindex="0" aria-label="Source text">${source.lines.map((line, index) => { const n = source.start + index; return `<div class="ask-vline${n >= source.from && n <= source.to ? " hit" : ""}"><span class="ask-vn">${n}</span><span class="ask-vl">${W.esc(line) || " "}</span></div>`; }).join("")}</div></div>`
      : "";
    const content = mode === "setup" ? setupBody : mode === "empty" ? emptyBody : chatBody;
    return `<div class="ask-scrim" aria-hidden="true"></div><section class="assistant-panel" id="ask-panel" role="${modal ? "dialog" : "region"}"${modal ? ' aria-modal="true"' : ""} aria-labelledby="${mode === "source" ? "vw-path" : "ask-title"}">${UI.sheetGrab}<header class="ask-top"${mode === "source" ? " hidden" : ""}><div class="ask-head"><h2 class="ask-title" id="ask-title" tabindex="-1">Assistant</h2><span class="ask-badge" title="Runs GLM-5.3 in a secure enclave on 0G Private Computer.">${UI.icon("lock")}GLM-5.3 · private</span></div><span class="ask-sp"></span>${newBtn}${menu}<button type="button" class="ask-icon ask-close-btn tray-close" aria-label="Close assistant">${W.icon("close")}</button></header>${content}${viewer}</section>`;
  };

  UI.dialog = (inner, label, className = "modal") => `<div class="modal-backdrop"><div class="${className}" role="dialog" aria-modal="true" aria-label="${label}">${/\bpreview-modal\b/.test(className) ? "" : UI.sheetGrab}${inner}</div></div>`;

  UI.shareCreate = ({ ends, choice, labelId = "expires-label" }) =>
    `<div class="banner warn">${W.icon("alert")}<span>Anyone with this link can download the file.</span></div><p class="small-print share-promise">The key is part of the link itself and never reaches a server.</p><div class="field-row"><span class="field-label sr-only" id="${labelId}">Expires</span>${choice(labelId)}<small>Expires on ${ends}. This cannot be changed after the link is created.</small></div><p class="small-print">Your account pays for downloads made through this link.</p>`;
  UI.page = ({ header = {}, notice = "", sidebar = {}, bar = {}, body = "", assist = "", overlay = "", suggest = "", bottom = "", classes = "", announce = "" } = {}) => {
    const withAsk = Boolean(assist);
    const cls = ["workspace-panes", classes, withAsk ? "has-assistant" : "", suggest ? "has-suggestions" : ""].filter(Boolean).join(" ");
    return `<div class="app ${cls}" data-surface>${UI.header({ ...header, askOpen: withAsk })}${notice}<div class="main"><div class="layout">${UI.sidebar(sidebar)}<main class="content">${UI.bar(bar)}<div class="workspace-pane">${body}${announce ? `<span hidden data-announce="${W.esc(announce)}"></span>` : ""}</div></main>${assist}${suggest}</div></div>${bottom ? UI.dock(bottom) : ""}${overlay}</div>`;
  };
})();
