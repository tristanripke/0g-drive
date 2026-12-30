(function () {
  const W = window.Web;
  const O = window.WebOriginal;

  const welcome = () =>
    `<section class="hero welcome" aria-labelledby="welcome-title">${O.heroIcon()}<h1 id="welcome-title">Your files, for your eyes only.</h1><p class="welcome-sub">Encrypted on your device before upload. Only you, and the people you share with, can open them. Not 0G, not the storage nodes.</p><button class="btn primary welcome-cta"${W.go("wallet-picker")}>Get started</button><p class="hero-hint">Connect to open your drive, or create one in a click.</p></section>`;
  const emailForm = (next) =>
    `<div class="storage-signin"><form class="banner-actions"><input class="key-input" type="email" inputmode="email" autocomplete="email" placeholder="you@example.com" aria-label="Email address" value="${next ? "ana@example.com" : ""}"><button class="btn primary" type="submit"${next ? "" : " disabled"}${W.go(next)}>Email me a code</button></form></div>`;
  const lostWallet = (open) =>
    `<div class="banner key lost-wallet">${open
      ? `<div><strong>Open a drive with its recovery password.</strong> Read-only: browse, preview and download your files, and delete them to stop paying for them. No wallet needed, nothing sent on-chain.<p class="muted">First sign in to 0G Storage with the email your drive was set up with.</p>${emailForm()}<div class="banner-actions"><button class="btn" type="button"${W.go("start")}>Cancel</button></div></div>`
      : `<div>Lost access to your wallet? <button class="link"${W.go("lost-wallet")}>Open your drive with its recovery password</button></div>`}</div>`;
  const signedOut = (overlay = "", lostOpen = false) =>
    O.app({
      header: O.header({ wallet: false, connect: "wallet-picker" }),
      banners: lostWallet(lostOpen),
      sidebar: O.sidebar({ empty: "Connect your wallet to begin." }),
      content: `${welcome()}${O.activity([])}`,
      overlay,
    });

  const codeForm = ({ code = "", error, label = "Continue", next } = {}) =>
    `<div class="storage-signin"><form class="banner-actions"><input class="key-input" inputmode="numeric" autocomplete="one-time-code" placeholder="code from the email" aria-label="Code from the email" value="${code}"><button class="btn primary" type="submit"${code ? "" : " disabled"}${W.go(next)}>${label}</button><button class="btn" type="button"${W.go("sign-in")}>Use another email</button></form>${error ? `<p class="error-text">${W.icon("alert")}${error}</p>` : '<p class="muted">We sent a code to ana@example.com.</p>'}</div>`;
  const keyImport = () =>
    `<details><summary class="muted">advanced: import a key file</summary><div class="banner-actions"><input class="key-input" placeholder="paste 0x… backup key"><button class="btn">Import</button></div></details>`;
  const signInBanner = (form) =>
    `<div class="banner key"><div><strong>Sign in to 0G Storage.</strong> Your drive’s files are kept by your account at 0G, which pays for the space they take. Enter your email: we’ll find your drive, or set up a new one.${form}${keyImport()}</div></div>`;

  const createIntro = `<strong>Create your drive.</strong> A key is generated in this browser. Files are encrypted with it before ever leaving your device. Setup asks your wallet for 3 signatures (recovery and sharing, then linking your wallet to your drive). Your files are kept by your 0G Storage account (ana@example.com), which pays for the space they take.`;
  const fundsBlock = (waiting) =>
    `<div class="setup-funds"><p><strong>Your 0G Storage account has no funds yet.</strong> Add funds, then create your drive.</p>${O.accountFunds({ waiting })}</div>`;
  const createBanner = ({ funds, waiting, busy } = {}) =>
    `<div class="banner key"><div>${createIntro}${funds ? fundsBlock(waiting) : ""}<div class="banner-actions"><button class="btn primary"${funds || busy ? " disabled" : ""}${W.go(funds || busy ? null : "creating")}>${busy || "Create my drive"}</button><input class="key-input" placeholder="or import an existing 0x… key"><button class="btn">Import</button></div></div></div>`;

  O.accountFunds = ({ waiting = false, amount = "10" } = {}) =>
    `<div class="account-funds"><div class="funds-id"><span class="muted">Account id</span><code title="acct_01JF8M2Q7R5V9X3K">acct_01JF8M2Q7R5V9X3K</code><button class="btn" type="button" aria-label="Copy your 0G Storage account id">Copy</button></div>${waiting
      ? `<div class="funds-wait" role="status"><strong>Waiting for your payment.</strong> Pay on Stripe’s page in the new tab. When you’re done there, come back here: the drive sees the payment by itself.<div class="banner-actions"><a class="btn" href="#" target="_blank" rel="noopener noreferrer">Open the payment page</a><button class="btn" type="button"${W.go("no-funds")}>Cancel</button></div></div>`
      : `<form class="banner-actions funds-form"><label class="funds-amount"><span>$</span><input class="key-input" inputmode="decimal" aria-label="Amount in US dollars" value="${amount}" autocomplete="off"></label><button class="btn primary" type="submit"${W.go("funds-waiting")}>Add funds by card</button></form>`}<p class="muted small-print">Paid through 0G Pay by Stripe. The funds pay for your files’ space. On the testnet, 0G can also fund your account: send them its id.</p></div>`;

  const connected = (banners, { sidebar = "Setting up your drive…", content } = {}) =>
    O.app({
      header: O.header(),
      banners,
      sidebar: O.sidebar({ empty: sidebar }),
      content: content ?? `<section class="dropzone disabled"><label class="upload-label"><input type="file" multiple disabled><div class="dropzone-inner"><div class="dropzone-title"><span class="dz-pointer">Drop files here or click to upload</span><span class="dz-touch">Tap to upload files</span></div><div class="dropzone-sub">Per-file encryption · stored on 0G Storage</div></div></label></section><section class="files"><div class="files-head"><h2>My drive <span class="count">0</span></h2></div><p class="empty"></p></section>${O.activity([])}`,
    });

  O.define("start", () => signedOut());
  O.define("start-phone", () => signedOut());
  O.define("lost-wallet", () => signedOut("", true));
  O.define("wallet-picker-first", () => O.screens["wallet-picker"]().replace(/<span class="wallet-last">[^<]*<\/span>/, ""));
  O.define("wallet-picker", () =>
    signedOut(O.modal(`<h2>Choose a wallet</h2><ul class="wallet-list">${[["MetaMask", "", true], ["Rabby"], ["WalletConnect", "Scan with your phone’s wallet"]].map(([name, hint, last]) => `<li><button class="wallet-option"${W.go("sign-in")}><img src="${W.walletIcon(name)}" alt=""><span class="wallet-name">${name}${hint ? `<span class="wallet-hint">${hint}</span>` : ""}</span>${last ? '<span class="wallet-last">Last used</span>' : ""}</button></li>`).join("")}</ul><p class="muted small-print">Your drive belongs to your account, not to the wallet app: the same account opens it in any of these.</p><div class="modal-actions"><button class="btn"${W.go("start")}>Cancel</button></div>`, "modal wallet-picker", "Choose a wallet")));

  O.define("sign-in", () => connected(signInBanner(emailForm("sign-in-code"))));
  O.define("sign-in-code", () => connected(signInBanner(codeForm({ code: "482913", next: "no-funds" }))));
  O.define("sign-in-error", () => connected(signInBanner(codeForm({ code: "482931", error: "That code is wrong or has expired. Check it, or send a new one.", next: "sign-in-code" }))));
  O.define("no-funds", () => connected(createBanner({ funds: true })));
  O.define("funds-waiting", () => connected(createBanner({ funds: true, waiting: true })));
  O.define("create", () => connected(createBanner()));
  O.define("creating", () => O.app({
    header: O.header(),
    banners: createBanner({ busy: "Preparing…" }).replace('<div class="banner key">', '<div class="banner key" data-go="drive-ready">'),
    sidebar: O.sidebar({ empty: "Setting up your drive…" }),
    content: O.activity([]),
    progress: true,
  }));
  O.define("drive-ready", () => O.drivePage({
    banners: `<div class="banner key"><strong>Your drive is ready.</strong> It opens on another device only with its recovery password or its key file: export the key file and keep it somewhere safe.<div class="banner-actions"><button class="btn primary"${W.go("empty")}>Export key file</button><button class="btn"${W.go("empty")}>Later</button></div></div>`,
    files: { empty: true },
    activity: [["10:02:40 AM", "Drive created: recovery and share key (3 signatures)."]],
  }));
  O.define("check-failed", () => connected(`<div class="banner key"><div><strong>Couldn't check for an existing drive.</strong> 0G Storage didn’t answer (the request timed out). Retry before creating a new drive: a new drive would not open an existing one.<div class="banner-actions"><button class="btn primary"${W.go("create")}>Retry</button></div></div></div>`));
})();
