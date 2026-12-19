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
  document.getElementById("look").href = `styles/style-${look}.css`;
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
  window.WebLayouts = LAYOUTS;
  window.WebTint = query.get("tint") in TINTS ? query.get("tint") : "hint";
})();
