(function () {
  const W = window.Web;
  const LENGTH = 6;
  const INPUT = ".code-input";

  const digitsOf = (text) => text.replace(/\D/g, "");
  const codeOf = (text) => digitsOf(text.match(/(?<!\d)\d{3}[\s-]?\d{3}(?!\d)/)?.[0] ?? text).slice(0, LENGTH);
  const stateOf = (value, start, end) =>
    Array.from({ length: LENGTH }, (_, index) => ({
      digit: value[index] ?? "",
      selected: index >= start && index < end,
      active: start === end && index === Math.min(start, LENGTH - 1) ? (start === LENGTH ? "after" : "before") : null,
    }));

  W.ui.codeEntry = ({ id, value = "", label = "", errorId = "", compact = false, disabled = false, focused = false, selection = [value.length, value.length] }) => {
    const cells = stateOf(value, ...selection).map(({ digit, selected, active }) => `<span class="code-cell"${active ? ` data-active="${active}"` : ""}${selected ? " data-selected" : ""}>${digit}</span>`).join("");
    const classes = ["code-entry", compact && "compact", focused && "force-focus"].filter(Boolean).join(" ");
    return `<div class="${classes}" dir="ltr"><input class="code-input" id="${id}" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="${LENGTH}" spellcheck="false" value="${value}"${label ? ` aria-label="${label}"` : ""}${errorId ? ` aria-invalid="true" aria-describedby="${errorId}"` : ""}${disabled ? " disabled" : ""}><span class="code-cells" aria-hidden="true">${cells}</span></div>`;
  };

  if (typeof document.addEventListener !== "function") return;

  const cellsOf = (input) => [...input.nextElementSibling.children];

  function paint(input) {
    const states = stateOf(input.value, input.selectionStart, input.selectionEnd);
    cellsOf(input).forEach((cell, index) => {
      const { digit, selected, active } = states[index];
      if (cell.textContent !== digit) cell.textContent = digit;
      cell.toggleAttribute("data-selected", selected);
      if (active) cell.dataset.active = active;
      else delete cell.dataset.active;
    });
  }

  function sync(input) {
    paint(input);
    const submit = input.form?.querySelector('[type="submit"]');
    if (submit) submit.disabled = input.value.length < LENGTH;
  }

  function insert(input, digits, start, end) {
    input.setRangeText(digits, start, end, "end");
    if (input.value.length > LENGTH) {
      const caret = Math.min(input.selectionStart, LENGTH);
      input.value = input.value.slice(0, LENGTH);
      input.setSelectionRange(caret, caret);
    }
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }

  const onCodeInput = (type, handle) => document.addEventListener(type, (event) => { if (event.target.matches?.(INPUT)) handle(event, event.target); });

  onCodeInput("beforeinput", (event, input) => {
    if (!event.data) return;
    if (!digitsOf(event.data)) return event.preventDefault();
    const { value, selectionStart: start, selectionEnd: end } = input;
    if (event.data.length > 1 || value.length < LENGTH || start !== end || start === LENGTH) return;
    event.preventDefault();
    insert(input, event.data, start, start + 1);
  });

  onCodeInput("paste", (event, input) => {
    event.preventDefault();
    if (input.readOnly) return;
    const digits = codeOf(event.clipboardData.getData("text"));
    if (!digits) return;
    const whole = digits.length === LENGTH;
    insert(input, digits, whole ? 0 : input.selectionStart, whole ? input.value.length : input.selectionEnd);
  });

  onCodeInput("input", (event, input) => {
    const clean = codeOf(input.value);
    if (clean !== input.value) {
      const caret = digitsOf(input.value.slice(0, input.selectionStart)).length;
      input.value = clean;
      input.setSelectionRange(caret, caret);
    }
    sync(input);
  });

  onCodeInput("click", (event, input) => {
    if (event.detail > 1 || input.selectionStart !== input.selectionEnd) return;
    const index = cellsOf(input).findIndex((cell) => event.clientX <= cell.getBoundingClientRect().right);
    const start = index < 0 ? input.value.length : Math.min(index, input.value.length);
    input.setSelectionRange(start, Math.min(start + 1, input.value.length));
    paint(input);
  });

  onCodeInput("focusin", (event, input) => paint(input));

  document.addEventListener("selectionchange", () => {
    if (document.activeElement?.matches(INPUT)) paint(document.activeElement);
  });
})();
