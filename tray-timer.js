(function () {
  const W = window.Web;
  const CLOSE_AFTER_MS = 4000;

  W.TrayTimer = class {
    constructor(onExpire) {
      this.onExpire = onExpire;
      this.holds = new Set();
      this.armed = false;
      this.timer = null;
    }

    get running() {
      return this.timer !== null;
    }

    arm(armed) {
      this.armed = armed;
      this.restart();
    }

    hold(reason, on) {
      if (this.holds.has(reason) === on) return;
      if (on) this.holds.add(reason);
      else this.holds.delete(reason);
      this.restart();
    }

    restart() {
      clearTimeout(this.timer);
      this.timer = null;
      if (!this.armed || this.holds.size) return;
      this.timer = setTimeout(() => {
        this.timer = null;
        this.onExpire();
      }, CLOSE_AFTER_MS);
    }
  };
})();
