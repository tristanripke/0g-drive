(function () {
  const W = window.Web;
  const STATUS_TEXT = "Opening your drive…";
  const STAGES = [["quiet", 0], ["status", 350], ["stalled", 7000]];
  const stageAt = (elapsed) => STAGES.filter(([, at]) => elapsed >= at).at(-1)[0];
  let origin = null;
  let unmount = null;

  W.ui.bootSplash = ({ stage = "quiet", clock = false, specimen = false } = {}) => {
    const tag = specimen ? "section" : "main";
    const frame = specimen ? ` class="boot-splash spec-static" aria-label="Boot splash, ${stage}"` : ` class="boot-splash" data-surface aria-labelledby="boot-splash-title"`;
    const heading = specimen ? "" : '<h1 class="sr-only" id="boot-splash-title">0G Drive</h1>';
    return `<${tag}${frame} data-boot-stage="${stage}"${clock ? " data-boot-clock" : ""}>${heading}<div class="boot-splash-logo" aria-hidden="true">${W.logo()}<span class="boot-splash-name">Drive</span></div><div class="boot-splash-foot"><p class="boot-splash-status" role="status" aria-live="polite">${stage === "quiet" ? "" : STATUS_TEXT}</p><button type="button" class="link boot-splash-escape"${specimen ? "" : W.go("start")}>Start over</button></div></${tag}>`;
  };

  const setStage = (splash, stage) => {
    splash.dataset.bootStage = stage;
    const status = splash.querySelector(".boot-splash-status");
    const text = stage === "quiet" ? "" : STATUS_TEXT;
    if (status.textContent !== text) status.textContent = text;
  };

  W.bootSplash = {
    STAGES,
    stageAt,
    mount(splash) {
      unmount?.();
      origin ??= performance.now();
      const elapsed = performance.now() - origin;
      splash.style.setProperty("--boot-elapsed", `${Math.round(elapsed)}ms`);
      setStage(splash, stageAt(elapsed));
      const timers = STAGES.filter(([, at]) => at > elapsed).map(([stage, at]) => setTimeout(() => setStage(splash, stage), at - elapsed));
      unmount = () => {
        timers.forEach(clearTimeout);
        unmount = null;
      };
    },
    sync(root, { fresh }) {
      const splash = root.querySelector(".boot-splash[data-boot-clock]");
      if (fresh || !splash) {
        unmount?.();
        origin = null;
      }
      if (splash) this.mount(splash);
    },
  };
})();
