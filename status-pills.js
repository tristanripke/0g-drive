(function () {
  const W = window.Web;
  const UI = W.ui;

  UI.pill = (pill, interactive = true) => {
    const inner = `${pill.icon ? UI.icon(pill.icon) : ""}<span class="status-pill-text">${pill.text}</span>`;
    if (!interactive) return `<span class="network-pill">${pill.text}</span>`;
    const cls = ["status-pill", pill.kind ? `${pill.kind}-pill` : "", pill.tone || "", pill.tip ? "tooltip-trigger tip-below" : ""].filter(Boolean).join(" ");
    const named = pill.label ? ` aria-label="${W.esc(pill.label)}"` : "";
    const tip = pill.tip ? ` data-tip="${W.esc(pill.tip)}"` : ` title="${pill.text}"`;
    const popup = pill.popup ? ` aria-haspopup="${pill.popup}"` : "";
    return pill.go ? `<button type="button" class="${cls}"${named}${tip}${popup}${W.go(pill.go)}>${inner}</button>` : `<span class="${cls}">${inner}</span>`;
  };
  UI.account = {
    healthy: { amount: "$4.80", detail: "about 4 months left at current usage" },
    low: { amount: "$0.18", detail: "about 2 days left at current usage", tone: "warn" },
    stopped: { amount: "$0.00", detail: "owes $0.12", tone: "danger" },
    budget: { amount: "$4.80", detail: "spending limit reached", tone: "danger", fundable: false },
  };
  UI.runway = (balance) => {
    const months = balance / 1.2;
    return months >= 2 ? `about ${Math.round(months)} months` : `about ${Math.max(1, Math.round(months * 4.3))} weeks`;
  };
  UI.balancePill = ({ amount, detail, tone = "", fundable = true }) => {
    const paused = tone === "danger";
    return {
      kind: "balance",
      text: amount,
      tone,
      icon: tone === "warn" ? "alert" : paused ? "paused" : "",
      tip: paused ? `Uploads paused · ${detail}` : `Storage balance · ${detail}`,
      label: paused ? `Uploads paused. Storage balance ${amount}, ${detail}` : `Storage balance ${amount}, ${detail}`,
      popup: fundable ? "dialog" : "",
      go: fundable ? "add-funds" : "stopped-budget",
    };
  };
  UI.testnetPill = { kind: "testnet", text: "Testnet" };
  UI.readOnlyPill = { kind: "readonly", text: "Read-only", icon: "wallet", tone: "warn", go: "read-only" };
  UI.accountPills = (account = UI.account.healthy) => [UI.balancePill(account), UI.testnetPill];
})();
