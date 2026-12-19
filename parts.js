(function () {
  const W = (window.Web = { screens: {}, query: new URLSearchParams(location.search), look: window.WebLook });
  W.define = (name, render) => { W.screens[name] = render; };
  W.esc = (text) => String(text).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
  W.go = (screen) => (screen ? ` data-go="${screen}"` : "");
  W.dark = () => document.documentElement.dataset.theme !== "light";

  const PATHS = {
    download: "M12 4v11M7 10l5 5 5-5M5 20h14",
    share: "M15 5l5 5-5 5M20 10H10a6 6 0 00-6 6v3",
    trash: "M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13",
    restore: "M4 12a8 8 0 108-8 8 8 0 00-6 2.7M4 4v4h4",
    close: "M6 6l12 12M18 6L6 18",
    rename: "M4 20h4L19 9l-4-4L4 16zM13 7l4 4",
    move: "M3 6h6l2 2h10v11H3zM10 14h7M14 11l3 3-3 3",
    folderPlus: "M3 6h6l2 2h10v11H3zM12 11v5M9.5 13.5h5",
    sync: "M20 11a8 8 0 00-14.3-4.9L4 8M4 4v4h4M4 13a8 8 0 0014.3 4.9L20 16M20 20v-4h-4",
    alert: "M12 3.5l9 16H3zM12 10v4M12 17h.01",
    file: "M14 3H6v18h12V7zM14 3v4h4",
    chevron: "M9 6l6 6-6 6",
    clock: "M12 3a9 9 0 110 18 9 9 0 010-18zM12 7v5l3 2",
    check: "M5 12.5l4.5 4.5L19 7.5",
    play: "M8 5.5v13l10.5-6.5z",
    sun: "M12 8a4 4 0 110 8 4 4 0 010-8zM12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4",
    moon: "M20 14.5A8 8 0 019.5 4 8 8 0 1020 14.5z",
    tag: "M3.5 12.5V4h8.5l8.5 8.5-8 8zM8 8.5h.01",
  };
  W.icon = (name, className = "ico") =>
    `<svg class="${className}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${PATHS[name]}"/></svg>`;
  W.folderGlyph = (open) =>
    `<svg class="tree-folder-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${open ? "M3 7V5h6l2 2h10v3" : "M3 7V5h6l2 2h9a1 1 0 011 1v1"}"/><path d="${open ? "M3 10h18l-2 10H5z" : "M3 7l2 12h14l2-10H3z"}"/></svg>`;
  W.logo = () =>
    `<svg class="logo-mark" viewBox="0 9 160 78" fill="currentColor" role="img" aria-label="0G"><path d="M12.7564 76.599C27.9701 90.3547 51.4889 89.9098 66.166 75.2651C81.302 60.1612 81.302 35.6736 66.166 20.5697C51.0293 5.4662 26.4887 5.4662 11.3523 20.5697C-2.85916 34.7506 -3.72755 57.2033 8.747 72.3955L21.1931 59.9763C15.4656 51.6888 16.2964 40.2495 23.6854 32.8765C32.0103 24.5694 45.5079 24.5694 53.8332 32.8765C62.1575 41.1836 62.1575 54.6519 53.8332 62.9589C47.4416 69.3364 38.0017 70.8179 30.1942 67.4029L51.0922 46.5499L46.9813 42.4482L12.7564 76.599Z"/><path d="M160 49.967C158.99 70.4282 142.045 86.7085 121.288 86.7085C99.8824 86.7085 82.5293 69.3927 82.5293 48.0328C82.5293 26.6729 99.8824 9.35762 121.288 9.35762C141.386 9.35762 157.912 24.6218 159.857 44.1657H142.255C140.432 34.2641 131.738 26.7618 121.289 26.7618C109.515 26.7618 99.9709 36.2851 99.9709 48.0328C99.9709 59.7812 109.515 69.3046 121.289 69.3046C130.327 69.3046 138.052 63.6914 141.153 55.7684H111.598V49.967H160Z"/></svg>`;
  W.heroIcon = () => `<svg class="hero-icon" viewBox="0 0 48 48" fill="none" aria-hidden="true"><defs><linearGradient id="og-grad" x1="0" y1="0" x2="48" y2="48"><stop offset="0" stop-color="#b75fff"/><stop offset="1" stop-color="#4932c4"/></linearGradient></defs><path d="M14 16a9 9 0 0 1 17.6-2.6A7.5 7.5 0 0 1 38 20.5c0 4.1-3.4 7.5-7.5 7.5H16a6.5 6.5 0 0 1-2-12.7z" fill="url(#og-grad)" opacity="0.16"/><path d="M14 16a9 9 0 0 1 17.6-2.6A7.5 7.5 0 0 1 38 20.5c0 4.1-3.4 7.5-7.5 7.5H16a6.5 6.5 0 0 1-2-12.7z" stroke="url(#og-grad)" stroke-width="1.8"/><path d="M18 24h12v9a3 3 0 0 1-3 3h-6a3 3 0 0 1-3-3z" fill="url(#og-grad)" opacity="0.9"/><path d="M21 28h6M21 31h6" stroke="#0a0a0c" stroke-width="1.2" stroke-linecap="round"/></svg>`;

  const FAMILIES = {
    pdf: ["#ef4444", "#ffffff", "M7 8h10M7 12h10M7 16h6"],
    doc: ["#3b82f6", "#ffffff", "M6 7h12M6 11h12M6 15h12M6 19h7"],
    sheet: ["#22c55e", "#ffffff", "M5 5h14v14H5zM5 10h14M5 14.5h14M10 5v14"],
    slides: ["#f97316", "#ffffff", "M4 5h16v10H4zM12 15v4M8 19h8M8 12l3-3 2 2 3-3"],
    text: ["#94a3b8", "#ffffff", "M6 7h12M6 11h12M6 15h9"],
    archive: ["#f59e0b", "#1f1300", "M12 3v2M12 7v2M12 11v2M10 15h4v4h-4z"],
    image: ["#14b8a6", "#ffffff", "M4 18l5-6 4 4 3-3 4 5M15.5 7.5a1.5 1.5 0 1 0 .01 0"],
    audio: ["#ec4899", "#ffffff", "M9 18V6l10-2v12M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM19 16a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z"],
  };
  const softSquare = (paint, glyph, className, attrs = "") =>
    `<svg class="${className}" viewBox="0 0 24 24" aria-hidden="true"${attrs}><rect x="1.5" y="1.5" width="21" height="21" rx="5" fill="${paint}" fill-opacity="0.18"/><g transform="translate(4.8 4.8) scale(0.6)"><path d="${glyph}" fill="none" stroke="${paint}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></g></svg>`;
  W.iconBadge = (name, className = "ficon") => softSquare("currentColor", PATHS[name], className);
  W.fileIcon = (file, large) => {
    const [color, ink, glyph] = FAMILIES[file.family];
    if (!large) return softSquare(color, glyph, "ficon", ` data-family="${file.family}"`);
    const label = (file.name.split(".").pop() || "file").slice(0, 4).toUpperCase();
    return `<svg class="ficon" viewBox="0 0 40 48" aria-hidden="true" data-family="${file.family}" data-label="${label}"><path d="M7 2h19l10 10v32a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z" fill="${color}" fill-opacity="0.12" stroke="${color}" stroke-width="1.6" stroke-linejoin="round"/><path d="M26 2v8a2 2 0 0 0 2 2h8" fill="none" stroke="${color}" stroke-width="1.6" stroke-linejoin="round"/><g transform="translate(12.5 11) scale(0.625)"><path d="${glyph}" fill="none" stroke="${color}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></g><rect x="5" y="32" width="31" height="11" rx="2" fill="${color}"/><text x="20.5" y="40.3" text-anchor="middle" font-size="${label.length > 3 ? 6.6 : 8.4}" font-weight="700" font-family="system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif" letter-spacing="${label.length > 3 ? 0 : 0.3}" fill="${ink}">${label}</text></svg>`;
  };
  const picture = (top, horizon, ground) =>
    "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 120"><defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="0.55" stop-color="${horizon}"/><stop offset="0.56" stop-color="${ground}"/><stop offset="1" stop-color="#081037"/></linearGradient></defs><rect width="160" height="120" fill="url(#s)"/><ellipse cx="112" cy="66" rx="40" ry="6" fill="#fbd9da" opacity="0.7"/><path d="M0 70 Q40 60 70 74 T160 68 V120 H0z" fill="#232c74" opacity="0.8"/></svg>`);
  W.pictures = {
    dusk: picture("#8784c4", "#e2b3d2", "#5a4aa0"),
    harbour: picture("#5d7fb8", "#f3c9a8", "#2b4c7e"),
  };
  W.thumb = (file, className = "fthumb") =>
    file.picture ? `<img class="${className}" src="${W.pictures[file.picture]}" alt="">` : className === "tile-thumb" ? `<span class="tile-icon">${W.fileIcon(file, true)}</span>` : W.fileIcon(file);

  W.header = ({ wallet = true, menu = false, readOnly = false, connect, drive = false, navOpen = false } = {}) => {
    const dark = W.dark();
    const switchButton = `<button class="btn small ghost icon-only theme-switch${wallet && !readOnly ? " in-menu-on-phones" : ""}" aria-label="${dark ? "Switch to light theme" : "Switch to dark theme"}" title="${dark ? "Light theme" : "Dark theme"}">${W.icon(dark ? "sun" : "moon")}</button>`;
    const navToggle = drive ? `<button class="nav-toggle" aria-label="Folders and settings" aria-expanded="${navOpen}"${W.go(navOpen ? "phone-list" : "phone-menu")}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button>` : "";
    const walletMenu = menu
      ? `<div class="wallet-menu" role="menu"><div class="wallet-menu-balance">Wallet balance: 0.2500 0G</div><button role="menuitem" class="wallet-menu-theme">${W.icon(dark ? "sun" : "moon")}${dark ? "Light theme" : "Dark theme"}</button><button role="menuitem">Switch wallet or account</button><button role="menuitem" class="danger"${W.go("start")}>Disconnect</button></div>`
      : "";
    const right = readOnly
      ? `<span class="network-badge ro-badge" title="Opened with the recovery password — no wallet connected">read-only</span><button class="btn small" title="Close this drive (its key is not kept on this device)"${W.go("start")}>Exit</button>`
      : wallet
        ? `<span class="balance" title="0.25 0G"><span class="balance-label">Balance: </span>0.2500 0G</span><span class="address-wrap"><span class="address" title="0x5b2e8c4f07a1d93e6b20c7f1a84d5e3b9041d9a0">0x5b2e8c…41d9a0<button class="copy-btn" title="Copy address" aria-label="Copy wallet address"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg></button><button class="copy-btn wallet-menu-btn" title="Switch wallet or disconnect" aria-label="Wallet menu" aria-haspopup="menu" aria-expanded="${menu}"${W.go(menu ? "list" : "wallet-menu")}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button></span>${walletMenu}</span>`
        : `<button class="btn primary" data-guide="connect"${W.go(connect)}>Connect wallet</button>`;
    return `<header class="header"><div class="brand">${navToggle}${W.logo()}<span class="brand-name">Drive</span><span class="network-badge">0G Galileo Testnet · Storage V2</span></div><div class="header-right">${right}${switchButton}</div></header>`;
  };

  W.footer = () => `<footer class="footer">0GDrive · 0G Galileo Testnet (16602) · <a href="#" target="_blank" rel="noreferrer">Get testnet 0G</a></footer>`;
  W.fab = () => `<button class="assist-fab" aria-label="Ask the assistant" title="Ask about 0GDrive"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-6l-4 3.5V17H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z"/><path d="M9.5 9.2a2.5 2.5 0 1 1 3.3 2.4c-.5.2-.8.6-.8 1.1v.3M12 15.2v.1"/></svg><span>Ask</span></button>`;

  W.toast = ({ text, action, error }) =>
    `<div class="toast-slot" role="status" aria-live="polite"><div class="toast${error ? " error" : ""}">${error ? '<svg class="toast-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5v.01"/></svg>' : ""}<span class="toast-text">${W.esc(text)}</span>${action ? `<button class="toast-btn">${action}</button>` : ""}${error ? '<button class="toast-btn">Details</button>' : ""}<button class="toast-close" aria-label="Dismiss"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div></div>`;

  W.modal = (inner, className = "modal", label) =>
    `<div class="modal-backdrop"><div class="${className}" role="dialog"${label ? ` aria-label="${label}"` : ""}>${inner}</div></div>`;

  const WALLET_ICON_FILES = {
    MetaMask: "wallet-icons/metamask.svg",
    Rabby: "wallet-icons/rabby.svg",
    WalletConnect: "wallet-icons/walletconnect.svg",
  };
  W.walletIcon = (name) => WALLET_ICON_FILES[name] || "";

  W.app = ({ header, banners = "", sidebar = "", content = "", overlay = "", toast = "", progress = false }) =>
    `<div class="app" data-surface><div class="progress-line${progress ? " on" : ""}" role="progressbar" aria-hidden="${!progress}"></div>${toast}${header}${banners}<main class="main"><div class="layout">${sidebar}<div class="content">${content}</div></div></main>${overlay}${W.fab()}${W.footer()}</div>`;
})();
