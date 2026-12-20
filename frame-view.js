(function () {
  const W = window.Web;

  const twins = (root, tag, key) => [...root.querySelectorAll(tag)].filter((twin) => W.focus.keyOf(twin) === key);
  const sticks = (element) => {
    for (let node = element; node && node !== document.body; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.position === "sticky") return true;
      if (/auto|scroll/.test(style.overflowY) && node.scrollHeight > node.clientHeight) return false;
    }
    return false;
  };
  const scrolled = (root) => [...root.querySelectorAll("*")].filter((element) => element.scrollTop || element.scrollLeft);

  W.view = {
    keep(root) {
      const page = { x: window.scrollX, y: window.scrollY };
      const areas = scrolled(root).map((element) => {
        const key = W.focus.keyOf(element);
        return { key, tag: element.tagName, ordinal: twins(root, element.tagName, key).indexOf(element), top: element.scrollTop, left: element.scrollLeft };
      });
      return () => {
        W.floatRoom.measure();
        W.floatRoom.reach(document.scrollingElement, page.y);
        window.scrollTo(page.x, page.y);
        for (const area of areas) {
          const element = twins(root, area.tag, area.key)[area.ordinal];
          if (!element) continue;
          W.floatRoom.reach(element, area.top);
          element.scrollTop = area.top;
          element.scrollLeft = area.left;
        }
      };
    },
    reveal(element) {
      if (!element || element === document.body || sticks(element)) return;
      W.floatRoom.measure();
      element.scrollIntoView({ block: "nearest", inline: "nearest" });
    },
  };
})();
