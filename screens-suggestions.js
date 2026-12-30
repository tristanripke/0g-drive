(function () {
  const W = window.Web;
  const UI = W.ui;
  const byId = new Map([...W.files, ...Object.values(UI.seedFolders).flatMap((folder) => folder.files)].map((file) => [file.id, file]));
  const filesOf = (ids) => ids.map((id) => byId.get(id));
  const moveTo = (to, ids) => filesOf(ids).map((file) => ({ file, to }));
  const MOVES = [...moveTo("Photos/2026", ["f2", "f6"]), ...moveTo("Contracts", ["f3"]), ...moveTo("Taxes 2026", ["f4"])];
  const LONG_MOVES = [...moveTo("Photos/2026", ["f2", "f6", "p2", "p3", "p4", "p5", "p6", "p7"]), ...moveTo("Contracts", ["f3", "c1", "c2"]), ...moveTo("Taxes 2026", ["f4", "x1", "x2", "x3"])];
  const GROUPS = [
    { key: "g1", name: "Tax filings", files: filesOf(["x1", "x2", "x3", "x5", "x6"]) },
    { key: "g2", name: "Contracts", files: filesOf(["c1", "c2"]) },
    { key: "g3", name: "Travel photos", files: filesOf(["k1", "k2", "k3", "k4"]) },
  ];
  const TAKEN = ["Contracts", "Photos", "Clients", "Harbour project", "Home"];

  UI.suggestSeeds = { moves: MOVES, groups: GROUPS };
  const SAMPLES = {
    "organize-suggestions": () => UI.suggestState.files(MOVES),
    "organize-suggestions-long": () => UI.suggestState.files(LONG_MOVES),
    "organize-suggestions-empty": () => UI.suggestState.files([]),
    "tag-suggestions": () => UI.suggestState.tags(GROUPS, TAKEN),
    "tag-suggestions-taken": () => UI.suggestState.tags(GROUPS.slice(1), TAKEN),
    "tag-suggestions-empty": () => UI.suggestState.tags([], TAKEN),
  };
  UI.suggestSample = (name) => ({ ...SAMPLES[name](), sample: name });

  const pages = {
    files: (suggest) => UI.page({ bar: { crumbs: [["My drive", "list"]], actions: UI.driveActions(), view: "list", suggest: { view: "files", open: true } }, body: UI.list(), suggest }),
    tags: (suggest) => UI.page({ sidebar: { view: "tags" }, bar: UI.tagsBar({ open: true }), body: UI.tagGroups(), suggest }),
  };
  for (const name of Object.keys(SAMPLES)) {
    for (const screen of [name, `${name}-phone`]) W.define(screen, () => {
      const state = UI.suggestSample(name);
      return pages[state.view](UI.suggestPanel(state));
    });
  }
})();
