(function () {
  const W = window.Web;
  const UI = W.ui;
  const back = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>';

  const page = (main, overlay = "") => `<div class="app standalone-view has-preview" data-surface>${UI.header({ search: false, drive: false })}<div class="sample-drive-shell">${UI.sampleDrive()}${main}</div>${overlay}</div>`;

  const welcome = () =>
    `<main class="main start-stage"><section class="hero welcome start-card" aria-labelledby="welcome-title">${UI.heroIcon()}<h1 id="welcome-title">Your files, for your eyes only</h1><p class="welcome-sub">Encrypted on this device before upload. Only you and people with a share link can read them. Neither 0G nor its storage nodes can.</p><button class="btn primary welcome-cta"${W.go("wallet-picker")}>Get started</button><p class="card-foot"><button class="link"${W.go("lost")}>Lost access to your wallet?</button></p></section></main>`;
  const start = () => page(welcome());
  for (const name of ["start", "start-phone", "start-landscape"]) W.define(name, start);

  const bootClock = !W.query.has("capture") || W.query.has("shell");
  W.define("boot-splash", () => UI.bootSplash({ clock: bootClock }));
  W.define("boot-splash-status", () => UI.bootSplash({ stage: "status" }));
  for (const name of ["boot-splash-stalled", "boot-splash-stalled-phone"]) W.define(name, () => UI.bootSplash({ stage: "stalled" }));

  const field = ({ id, name, type = "text", placeholder = "", value = "", mode, error, prefix, visible = false, mono = false }) =>
    `<div class="form-field"><label class="${visible ? "form-field-label" : "sr-only"}" for="${id}">${name}</label>${prefix ? `<div class="funds-amount"><span aria-hidden="true">${prefix}</span>` : ""}<input class="key-input item-text${mono ? " mono" : ""}" id="${id}" type="${type}"${mode ? ` inputmode="${mode}"` : ""} placeholder="${placeholder}" value="${value}"${error ? ` aria-invalid="true" aria-describedby="${id}-error"` : ""}>${prefix ? "</div>" : ""}</div>`;
  const step = ({ title, reason, status = "", input = "", error, errorFor, main, foot = "", backTo, go, overlay = "", cardClass = "" }) => {
    const head = `<h1 id="step-title">${title}</h1>${reason ? `<p class="field-reason">${reason}</p>` : ""}${status}`;
    const action = `<div class="app-main">${main}</div>`;
    const form = `<form><div class="form-field-row">${input}</div><div class="inline-error" aria-live="polite">${error ? `<p class="error-text" id="${errorFor}-error" role="alert">${W.icon("alert")}${error}</p>` : ""}</div>${action}</form>`;
    const body = `${head}${input ? form : action}${foot ? `<p class="card-foot">${foot}</p>` : ""}`;
    const goBack = backTo ? `<p class="step-back"><button class="link"${W.go(backTo)}>${back}Back</button></p>` : "";
    return page(`<main class="main start-stage steps"><section class="step-card${cardClass ? ` ${cardClass}` : ""}" aria-labelledby="step-title"${go ? W.go(go) : ""}>${goBack}<div class="step-body">${body}</div></section></main>`, overlay);
  };

  const WALLETS = [["MetaMask"], ["Rabby"], ["Phantom"], ["WalletConnect", "Scan with a phone wallet"]];
  W.define("wallet-picker", () => step({
    backTo: "start",
    cardClass: "wallet-picker",
    title: "Choose a wallet",
    main: `<ul class="wallet-list">${WALLETS.map(([name, hint, last]) => `<li><button type="button" class="wallet-option"${W.go("sign-in")}><img class="wallet-field-icon" src="${W.walletIcon(name)}" alt="" width="32" height="32"><span class="wallet-name">${name}${hint ? `<span class="wallet-hint">${hint}</span>` : ""}</span>${last ? '<span class="wallet-last">Last used</span>' : ""}</button></li>`).join("")}</ul><p class="muted small-print">Any of these apps can open your drive using the same wallet address.</p>`,
  }));

  const signIn = () => step({ backTo: "start", title: "Sign in to 0G Storage", reason: "Your 0G Storage account stores your files and covers storage costs.", input: field({ id: "email", name: "Email address", type: "email", placeholder: "you@example.com", value: "ana@example.com" }), main: `<button class="btn primary" type="submit"${W.go("sign-in-code")}>Send code</button>` });
  for (const name of ["sign-in", "sign-in-phone", "sign-in-landscape"]) W.define(name, signIn);
  const code = (error) => () => step({ backTo: "sign-in", title: "Enter the code", reason: "We sent a code to ana@example.com.", input: `<div class="form-field"><label class="sr-only" for="code">Verification code</label>${UI.codeEntry({ id: "code", value: error ? "482931" : "482913", errorId: error ? "code-error" : "" })}</div>`, error: error ? "That code is wrong or has expired. Check it, or send a new code." : "", errorFor: "code", main: `<button class="btn primary" type="submit"${W.go(error ? "sign-in-code" : "funds")}>Continue</button>`, foot: '<button class="link">Send a new code</button>' });
  W.define("sign-in-code", code(false));
  for (const name of ["sign-in-error", "sign-in-error-phone"]) W.define(name, code(true));

  const funds = () => step({ title: "Add funds", reason: "Add funds to your account before creating a drive.", status: `<div class="funds-balance" role="status"><span class="muted">Balance</span><span><strong>$4.80</strong> <span class="muted">· about 4 months left at current usage</span></span></div>`, input: field({ id: "amount", name: "Amount in US dollars", mode: "decimal", placeholder: "10", value: "10", prefix: "$" }), main: `<button class="btn primary" type="submit"${W.go("funds-waiting")}>Pay by card</button>`, foot: `<span><button class="link in-text">Copy Account ID</button> to request testnet funds from 0G.</span><button class="link"${W.go("wallet-picker")}>Switch wallet</button>` });
  for (const name of ["funds", "funds-phone"]) W.define(name, funds);
  W.define("funds-waiting", () => step({ backTo: "funds", title: "Waiting for your payment", reason: "Complete payment in the Stripe tab. This page updates automatically when payment completes.", main: '<a class="btn primary" href="#" target="_blank" rel="noopener noreferrer">Open payment page</a>', go: "create" }));
  W.define("create", () => step({ title: "Create your drive", reason: "Approve 3 signatures in your wallet: two for recovery and one to link your drive.", main: `<button class="btn primary"${W.go("creating")}>Create my drive</button>`, foot: `<button class="link">Import a key file</button><button class="link"${W.go("wallet-picker")}>Switch wallet</button>` }));
  W.define("creating", () => step({ title: "Approve in your wallet", reason: "Approve each of the 3 signature requests in your wallet.", main: '<button class="btn primary" disabled>Preparing…</button>', go: "empty" }));

  W.define("create-password", () => step({ title: "Set up with a recovery password", reason: "Your wallet signs differently each time, so it cannot unlock this drive on other devices. Protect your drive with a recovery password and 1 wallet signature instead. This password cannot be reset.", input: field({ id: "new-password", name: "Recovery password (at least 12 characters)", type: "password", visible: true }) + field({ id: "again", name: "Confirm password", type: "password", visible: true }), main: `<button class="btn primary" type="submit"${W.go("key-file")}>Create my drive</button>`, foot: `<button class="link"${W.go("wallet-picker")}>Switch wallet</button>` }));
  const keyFile = () => step({ title: "Your drive is ready", reason: "To open this drive on another device, you need your recovery password or key file. Anyone with the key file can read all your files, so store it offline.", main: `<button class="btn primary"${W.go("empty")}>Export key file</button>`, foot: `<button class="link"${W.go("empty")}>Later</button>` });
  for (const name of ["key-file", "key-file-phone"]) W.define(name, keyFile);

  W.define("return-looking", () => step({ title: "Looking for your drive", reason: "", main: '<button class="btn primary" disabled>Looking…</button>', foot: `<button class="link"${W.go("wallet-picker")}>Switch wallet</button>`, go: "return" }));
  W.define("return", () => step({ title: "Open your drive", reason: "This wallet already has a drive on 0G. Sign once in your wallet to open it on this device.", main: `<button class="btn primary"${W.go("return-signing")}>Open my drive</button>`, foot: `<button class="link"${W.go("return-password")}>Use password instead</button><button class="link">Import a key file</button><button class="link"${W.go("wallet-picker")}>Switch wallet</button>` }));
  W.define("return-password", () => step({ backTo: "return", title: "Enter your recovery password", reason: "", input: field({ id: "restore-password", name: "Recovery password", type: "password", placeholder: "Recovery password" }), main: `<button class="btn primary" type="submit"${W.go("list")}>Open my drive</button>`, foot: '<button class="link">Import a key file</button>' }));
  W.define("return-other", () => step({ title: "This account belongs to another wallet", reason: "Connect that wallet instead, or sign in with a different email to create a new drive.", input: field({ id: "other-email", name: "Email address", type: "email", placeholder: "you@example.com" }), main: '<button class="btn primary" type="submit" disabled>Send code</button>', foot: `<button class="link"${W.go("wallet-picker")}>Connect the other wallet</button>` }));
  W.define("return-signing", () => step({ title: "Approve in your wallet", reason: "", main: '<button class="btn primary" disabled>Opening…</button>', go: "list" }));
  W.define("check-failed", () => step({ title: "Could not reach 0G Storage", reason: "", main: `<button class="btn primary"${W.go("check-failed")}>Try again</button>`, foot: `<button class="link"${W.go("wallet-picker")}>Switch wallet</button>` }));

  const lost = () => step({ backTo: "start", title: "Open your drive without a wallet", reason: "Your drive opens with read and delete access. You can browse, download, share, and delete files, but not upload or edit them. Sign in with the email used to set up this drive.", input: field({ id: "lost-email", name: "Email address", type: "email", placeholder: "you@example.com" }), main: '<button class="btn primary" type="submit" disabled>Send code</button>' });
  for (const name of ["lost", "lost-phone"]) W.define(name, lost);
  const lostOpen = (overlay = "") => step({ backTo: "lost", title: "Enter your wallet address and recovery password", reason: "", input: field({ id: "lost-address", name: "Wallet address", placeholder: "0x…", visible: true, mono: true }) + field({ id: "lost-password", name: "Recovery password", type: "password", visible: true }), main: `<button class="btn primary" type="submit"${W.go("read-only")}>Open drive</button>`, foot: `No recovery password? Your account keeps paying for storage until you <button class="link in-text"${W.go("lost-delete")}>delete all files in this account</button>.`, overlay });
  W.define("lost-open", () => lostOpen());
  W.define("lost-delete", () => lostOpen(`<div class="modal-backdrop"><form class="modal ask-modal" role="alertdialog" aria-modal="true" aria-labelledby="wipe-title" aria-describedby="wipe-text">${UI.sheetGrab}<h2 id="wipe-title">Delete everything in your account?</h2><p class="ask-message" id="wipe-text">This permanently deletes all 14 files in your 0G Storage account (61.4 MB), including all folders, Trash, and the drive itself. Storage charges will stop. No one, including 0G, can recover them.</p><div class="form-field"><label class="form-field-label" for="wipe">Type DELETE to confirm</label><input class="key-input item-text" id="wipe" placeholder="DELETE"></div><div class="modal-actions"><button class="btn" type="button"${W.go("lost-open")}>Cancel</button><button class="btn danger-solid" type="submit" disabled>Delete everything</button></div></form></div>`));
})();
