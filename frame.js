(function () {
  const framed = window.parent !== window;
  function post(message) {
    if (framed) window.parent.postMessage({ source: "0gdrive-mockup", ...message }, "*");
  }
  function typesText(target) {
    return target instanceof Element && target.closest("input, textarea, select, [contenteditable]") !== null;
  }
  function reportPanKey(down) {
    return (event) => {
      if (event.code !== "Space" || typesText(event.target)) return;
      event.preventDefault();
      if (!event.repeat) post({ type: "pan-key", down });
    };
  }
  if (framed) {
    window.addEventListener("keydown", reportPanKey(true));
    window.addEventListener("keyup", reportPanKey(false));
    window.addEventListener("blur", () => post({ type: "pan-key", down: false }));
  }

  window.MockupFrame = {
    framed,
    ready(details) { post({ type: "ready", page: location.pathname.split("/").pop(), ...details }); },
    stateChanged(state) { post({ type: "state", state }); },
  };
})();
