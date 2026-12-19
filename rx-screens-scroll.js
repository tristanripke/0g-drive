(function () {
  const W = window.Web;
  const RX = W.rx;

  const ROWS = [
    ["board-minutes-december.pdf", "pdf", "1.8 MB"], ["harbour-panorama.jpg", "image", "6.2 MB"], ["supplier-contract-2027.docx", "doc", "212.4 KB"],
    ["cashflow-forecast.xlsx", "sheet", "148.0 KB"], ["product-roadmap.pptx", "slides", "9.6 MB"], ["meeting-notes-12-14.md", "text", "6.1 KB"],
    ["design-assets.zip", "archive", "86.3 MB"], ["podcast-episode-12.mp3", "audio", "41.7 MB"], ["invoice-2026-118.pdf", "pdf", "96.2 KB"],
    ["pier-at-night.jpg", "image", "4.4 MB"], ["employment-agreement.docx", "doc", "174.9 KB"], ["expenses-november.xlsx", "sheet", "72.5 KB"],
    ["quarterly-review.pptx", "slides", "14.1 MB"], ["reading-list.md", "text", "2.3 KB"], ["photos-backup-2025.zip", "archive", "512.0 MB"],
    ["voice-memo-kitchen.mp3", "audio", "3.9 MB"], ["insurance-policy.pdf", "pdf", "2.7 MB"], ["lighthouse-sunrise.jpg", "image", "3.8 MB"],
    ["cover-letter.docx", "doc", "38.6 KB"], ["household-budget.xlsx", "sheet", "54.0 KB"], ["workshop-slides.pptx", "slides", "7.3 MB"],
    ["packing-list.md", "text", "1.4 KB"], ["thesis-sources.zip", "archive", "23.8 MB"], ["interview-recording.mp3", "audio", "18.2 MB"],
    ["passport-scan.pdf", "pdf", "1.1 MB"], ["old-town-rooftops.jpg", "image", "5.1 MB"], ["rental-application.docx", "doc", "61.7 KB"],
    ["mileage-log.xlsx", "sheet", "33.9 KB"], ["onboarding-deck.pptx", "slides", "11.4 MB"], ["ideas.md", "text", "8.8 KB"],
    ["website-export.zip", "archive", "64.0 MB"], ["lecture-07.mp3", "audio", "52.6 MB"], ["warranty-dishwasher.pdf", "pdf", "640.3 KB"],
    ["garden-in-may.jpg", "image", "4.0 MB"], ["meeting-agenda.docx", "doc", "22.1 KB"], ["savings-plan.xlsx", "sheet", "41.2 KB"],
    ["conference-talk.pptx", "slides", "18.9 MB"], ["changelog.md", "text", "12.6 KB"], ["mail-archive-2024.zip", "archive", "201.5 MB"],
    ["birdsong-morning.mp3", "audio", "6.4 MB"], ["vaccination-record.pdf", "pdf", "420.0 KB"], ["market-day.jpg", "image", "3.3 MB"],
    ["reference-letter.docx", "doc", "29.8 KB"], ["utility-readings.xlsx", "sheet", "18.4 KB"], ["recipe-notes.md", "text", "3.7 KB"],
  ];
  const TIMES = ["9:41:12 AM", "4:12:30 PM", "11:05:47 AM", "6:20:14 PM", "8:02:41 AM"];
  const dateOf = (index) => `12/${14 - Math.floor(index / 4)}/2026, ${TIMES[index % TIMES.length]}`;
  const FILES = ROWS.map(([name, family, size], index) => ({
    id: `l${index + 1}`, name, family, size, date: dateOf(index), root: `0x${(0x3a17c0 + index * 4099).toString(16)}…${(0x9e04b1 - index * 3301).toString(16)}`,
    ...(family === "image" ? { picture: index % 2 ? "harbour" : "dusk" } : {}),
  }));
  const FOLDERS = [
    ["Contracts", "2 files", "12/14/2026, 9:41:12 AM"],
    ["Invoices 2026", "18 files", "12/13/2026, 4:12:30 PM"],
    ["Photos", "1 folder · 14 files", "12/13/2026, 6:18:04 PM"],
    ["Projects", "3 folders · 9 files", "12/12/2026, 11:05:47 AM"],
    ["Recipes", "11 files", "12/11/2026, 6:20:14 PM"],
    ["Taxes 2026", "6 files", "12/10/2026, 2:05:33 PM"],
  ];
  const TREE = [
    "Archive 2021", "Archive 2022", "Archive 2023", "Bank statements", "Bills", "Car", "Contracts", "Design assets", "Family", "Garden",
    "Health", "Holidays", "House", "Insurance", "Invoices 2026", "Letters", "Manuals", "Music", "Notes", "Photos", "Projects", "Receipts",
    "Recipes", "School", "Scans", "Taxes 2025", "Taxes 2026", "Travel", "Videos", "Work",
  ].map((name, index) => [name, `${(index * 7) % 23 + 2} files`, dateOf(index)]);

  const cite = RX.askCite;
  const TURNS = [
    {
      question: "What is the difference between a recovery password and a key file?",
      steps: ["Read docs/user-guide.md (lines 101 to 109)"],
      answer: `<p>All three keep you in your drive when something is lost. ${cite("User guide, lines 101 to 109")}</p><table><thead><tr><th scope="col">Item</th><th scope="col">What it is</th><th scope="col">Action</th></tr></thead><tbody><tr><td><strong>Recovery</strong></td><td>Your drive key, locked to your wallet recovery signature.</td><td>On from setup</td></tr><tr><td><strong>Password</strong></td><td>A second lock on the drive key if you lose your wallet.</td><td>Set, Change</td></tr><tr><td><strong>Key file</strong></td><td>A copy of your drive key to store offline.</td><td>Export</td></tr></tbody></table>`,
      meta: "1 step · 5,902 tokens · about 0.068 0G",
    },
    {
      question: "Which one should I set up first?",
      answer: "<p>Set the recovery password first. With it, your email and your wallet address, you can open your drive read-only from any browser.</p><p>Export a key file afterwards and keep it offline, for example on a USB stick in a drawer.</p>",
      meta: "4,410 tokens · about 0.051 0G",
    },
    {
      question: "How do I share a file with someone who has no wallet?",
      steps: ["Searched the user guide for “share link”", "Read docs/user-guide.md (lines 142 to 158)"],
      answer: `<ol><li>Choose <strong>Share</strong> in the row of the file.</li><li>Choose how long the link works: 1, 3 or 7 days.</li><li>Copy the link and send it. It opens in any browser, with no wallet.</li></ol><p>Downloads through the link are paid from your 0G Storage account. ${cite("User guide, lines 142 to 158")}</p>`,
      meta: "2 steps · 6,377 tokens · about 0.074 0G",
    },
    {
      question: "Can I upload a whole folder from my computer?",
      answer: "<p>Yes. Drag the folder onto the list of files, or choose <strong>Upload</strong> and select the folder. The folders inside it are kept.</p><ul><li>Each file is encrypted in your browser before it leaves your device.</li><li>The upload drawer at the bottom right shows each file and its state.</li><li>A file that fails stays in the drawer with the reason.</li></ul>",
      meta: "3,958 tokens · about 0.046 0G",
    },
    {
      question: "What does it cost to store a file?",
      steps: ["Searched the 0G Storage docs for “storage fee”", "Read docs/storage-fees.md (lines 12 to 40)", "Read the balance of your 0G Storage account"],
      answer: `<p>You pay once, when the file is uploaded. The fee follows the size of the file after encryption. ${cite("Storage fees, lines 12 to 40")}</p><table><thead><tr><th scope="col">Size</th><th scope="col">Fee on Galileo Testnet</th></tr></thead><tbody><tr><td>10 MB</td><td>about 0.002 0G</td></tr><tr><td>1 GB</td><td>about 0.2 0G</td></tr><tr><td>10 GB</td><td>about 2 0G</td></tr></tbody></table><p>The upload drawer shows the exact fee before you confirm.</p>`,
      meta: "3 steps · 8,615 tokens · about 0.099 0G",
    },
    {
      question: "How can I check that a file is really stored?",
      steps: ["Read docs/user-guide.md (lines 61 to 74)"],
      answer: `<p>Each file has a root hash. The storage nodes prove that they hold the data behind it. ${cite("User guide, lines 61 to 74")}</p><ol><li>Open the preview of the file.</li><li>Copy the root hash from the line under the name.</li><li>Paste it into the search of the 0G Storage explorer.</li></ol>`,
      meta: "1 step · 5,240 tokens · about 0.060 0G",
    },
    {
      question: "Can I download a file from a script?",
      steps: ["Read docs/developer.md (lines 40 to 62)"],
      answer: `<p>Yes, with the 0G Storage client and the root hash of the file. ${cite("Developer guide, lines 40 to 62")}</p><pre><code>0g-storage-client download --root 0x9c41e2…a7b310 --file report.enc</code></pre><p>The file stays encrypted. Open it in 0G Drive, or decrypt it with your key file.</p>`,
      meta: "1 step · 6,902 tokens · about 0.080 0G",
    },
    {
      question: "Summarise what I should do this week to keep my drive safe.",
      steps: ["Read the settings of your drive", "Read docs/user-guide.md (lines 101 to 109)"],
      answer: `<ol><li><strong>Set a recovery password</strong> in Settings under Security. Your drive has none yet.</li><li><strong>Export a key file</strong> and store it offline, away from your computer.</li><li><strong>Add funds</strong> before your balance runs low, so uploads do not stop.</li><li><strong>Check your shared links</strong>. Two links end in 3 days.</li></ol><p>None of these steps moves or changes your files. ${cite("User guide, lines 101 to 109")}</p>`,
      meta: "2 steps · 9,116 tokens · about 0.105 0G",
    },
  ];
  const START_AT = 4;

  const bar = (view, list, grid) => ({ crumbs: [["My drive"]], actions: RX.driveActions(), view, listGo: list, gridGo: grid });
  const listPage = (ask, { list = "c-list-long", grid = "c-grid-long", sidebar = {}, latest = "" } = {}) => RX.page({
    sidebar,
    bar: bar("list", list, grid),
    body: RX.list({ files: FILES, folders: FOLDERS }),
    assist: ask ? RX.assist({ turns: latest ? TURNS.map((turn, index) => ({ ...turn, start: index === START_AT })) : TURNS, latest }) : "",
  });
  const gridPage = (ask) => RX.page({
    bar: bar("grid", "c-list-long", "c-grid-long"),
    body: RX.grid({ files: FILES, folders: FOLDERS }),
    assist: ask ? RX.assist({ turns: TURNS }) : "",
  });

  W.define("c-list-long", () => listPage(false));
  W.define("c-list-long-ask", () => listPage(true));
  W.define("c-ask-latest", () => listPage(true, { latest: "c-list-long-ask" }));
  W.define("c-grid-long", () => gridPage(false));
  W.define("c-grid-long-ask", () => gridPage(true));
  W.define("c-tree-long", () => listPage(false, { sidebar: { folders: TREE } }));
  W.define("c-list-long-1920", () => listPage(false, { list: "c-list-long-1920" }));
  W.define("c-list-long-ask-1920", () => listPage(true, { list: "c-list-long-1920" }));
})();
