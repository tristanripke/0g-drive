(function () {
  const query = new URLSearchParams(location.search);
  const look = query.get("look") === "upstream" ? "upstream" : "0g-ai";
  const html = document.documentElement;
  html.dataset.theme = (query.get("theme-lock") ?? query.get("theme")) === "light" ? "light" : "dark";
  html.classList.toggle("window", query.has("window"));
  const LAYOUTS = {
    main: { values: ["card", "open"], fallback: "card" },
    sidebar: { values: ["open", "card"], fallback: "open" },
  };
  for (const [key, { values, fallback }] of Object.entries(LAYOUTS)) {
    const value = query.get(key);
    if (values.includes(value) && value !== fallback) html.dataset[key] = value;
  }
  const LOOK_SHEETS = {
    "0g-ai": [
      "styles/tokens.css",
      "styles/base.css",
      "styles/layout.css",
      "styles/controls.css",
      "styles/views.css",
      "styles/overlays.css",
    ],
    upstream: [
      "original/style-upstream.css",
      "original/original-spec.css",
    ],
  };
  if (look === "upstream") {
    const existing = [...document.querySelectorAll('link[data-look-sheet="0g-ai"]')];
    const anchor = existing[0];
    for (const href of LOOK_SHEETS.upstream) {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.dataset.lookSheet = "upstream";
      link.href = href;
      if (anchor) anchor.before(link);
      else document.head.append(link);
    }
    for (const old of existing) old.remove();
  }
  const TINTS = { none: "0", hint: "", strong: "1" };
  const applyTint = (name) => {
    if (TINTS[name]) html.style.setProperty("--tint", TINTS[name]);
    else html.style.removeProperty("--tint");
  };
  applyTint(query.get("tint") ?? "hint");
  window.addEventListener("message", (event) => {
    if (event.data?.source === "0gdrive-canvas" && event.data.type === "tint") applyTint(event.data.tint);
  });
  window.WebLook = look;
  window.WebLookSheets = LOOK_SHEETS;
  window.WebLayouts = LAYOUTS;
  window.WebTint = query.get("tint") in TINTS ? query.get("tint") : "hint";
})();
