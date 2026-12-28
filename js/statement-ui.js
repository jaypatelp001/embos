/*
 * EmbOS · Statements page (owner, 26 Dec 2026). Two pages: Dashboard (#bank/dash, key 1) and Sheet (#bank/sheet, key 2).
 * Outstanding (#bank/due) is its own button in the top bar and only on the phone a tab here (owner, 27 Dec 2026: bills of Jobwork that are not paid yet),
 * the Sheet laid out like the Excel: Deposit on the left, Withdraw on the right. Data and balances are in statement.js.
 */
(function () {
  if (typeof document === "undefined" || !window.Statement) return;
  const S = window.Statement;
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const rs = (n) => (n < 0 ? "−" : "") + "₹" + Math.abs(Number(n || 0)).toLocaleString("en-IN", { maximumFractionDigits: 2 });
  const num = (n) => Number(n || 0).toLocaleString("en-IN");
  const plural = (n, one, many) => `${num(n)} ${n === 1 ? one : many || one + "s"}`;
  const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const shift = (ym, k) => { const d = new Date(Number(ym.slice(0, 4)), Number(ym.slice(5)) - 1 + k, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
  const fyName = (fy) => `${fy}–${String(fy + 1).slice(2)}`;
  const svg = (p) => `<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
  const ICON = {
    plus: svg('<path d="M5 12h14"/><path d="M12 5v14"/>'), up: svg('<path d="M12 3v12"/><path d="m7 8 5-5 5 5"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>'),
    left: svg('<path d="m15 18-6-6 6-6"/>'), right: svg('<path d="m9 18 6-6-6-6"/>'), x: svg('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>'),
  };
  const TABS = { dash: "Dashboard", sheet: "Sheet", due: "Outstanding" };
  let data = S.load();
  const ui = { tab: "dash", co: "", month: "", dco: "", fy: 0, edit: "", side: "dep", imp: null, due: { open: "", all: false, old: "" } };
  let toastTimer;
  function toast(msg, isError) {
    const t = $("#toast");
    t.textContent = msg; t.classList.toggle("error", !!isError); t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.hidden = true), 4600);
  }
  const persist = () => { if (!S.save(data)) toast("Could not save in this browser. Changes will be lost on reload.", true); };
  const seg = (name, sel, all) => `<div class="seg jb-coseg" role="radiogroup" aria-label="Company">${(all ? [["", "All"]] : []).concat(S.COS.map((c) => [c, c])).map(([v, t]) => `<button type="button" role="radio" data-${name}="${v}" aria-checked="${v === sel}" aria-pressed="${v === sel}" title="${esc(S.CO_NAME[v] || "All companies")}">${t}</button>`).join("")}</div>`;

  // Password screen (owner, 26 Dec 2026). A screen lock only: it keeps a passer-by out, it does not encrypt the data.
  const LOCK = 4143364494;
  const hash = (t) => [..."embos.statement:" + t].reduce((a, c) => Math.imul(a ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
  let unlocked = false; // asked again after leaving the section or reloading
  function renderLock() {
    $("#stTitle").textContent = "Statements";
    $("#stCount").textContent = ""; $("#stHeadActions").innerHTML = ""; $("#stKeys").innerHTML = ""; $("#stSheet").innerHTML = ""; $("#stDue").innerHTML = "";
    $("#stSheet").hidden = true; $("#stDue").hidden = true; $("#stDash").hidden = false;
    // Lock screen (owner, 27 Dec 2026): four boxes over one real password input, and a number pad for mouse and touch.
    const back = svg('<path d="M21 5H9l-7 7 7 7h12z"/><path d="m16 9-6 6"/><path d="m10 9 6 6"/>');
    const key = (k, text, label) => `<button type="button" class="lk-key${text === undefined ? "" : " alt"}" data-pin="${k}"${label ? ` aria-label="${label}"` : ""}>${text === undefined ? k : text}</button>`;
    $("#stDash").innerHTML = `<form class="st-lock" id="stLock" autocomplete="off" novalidate>
        <span class="lk-ico">${svg('<rect x="4" y="10.5" width="16" height="10.5" rx="2.5"/><path d="M7.5 10.5V7.5a4.5 4.5 0 0 1 9 0v3"/><path d="M12 14.5v2.5"/>')}</span>
        <h2>Statements are locked</h2>
        <p id="stPinHint">Enter the ${PIN} digit password</p>
        <label class="lk-boxes"><span class="sr-only">Password</span><input type="password" id="stPin" inputmode="numeric" maxlength="${PIN}" autocomplete="off" aria-describedby="stPinHint">${"<i></i>".repeat(PIN)}</label>
        <p class="lk-err" id="stPinErr" role="alert"></p>
        <div class="lk-pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((k) => key(k)).join("")}${key("clear", "Clear")}${key(0)}${key("del", back, "Delete last digit")}</div>
      </form>`;
    pinDots();
    setTimeout(pinFocus, 0);
  }
  const PIN = 4; // digits in the password
  /** With a mouse the input is ready for typing; on a phone it is not focused, so the pad shows and not the keyboard. */
  function pinFocus() { const i = $("#stPin"); if (i && matchMedia("(hover: hover)").matches && !document.documentElement.classList.contains("picking")) i.focus(); }
  function pinDots() { const v = $("#stPin").value.length; $$("#stLock .lk-boxes i").forEach((d, i) => { d.className = i < v ? "on" : i === v ? "at" : ""; }); }
  /** The password is checked by itself when the last digit is in. */
  function pinTry() {
    pinDots();
    if ($("#stPin").value) $("#stPinErr").textContent = "";
    if ($("#stPin").value.length < PIN) return;
    if (hash($("#stPin").value) === LOCK) { unlocked = true; render(); return; }
    const f = $("#stLock"); $("#stPin").value = ""; pinDots();
    $("#stPinErr").textContent = "Wrong password. Try again.";
    f.classList.remove("no"); void f.offsetWidth; f.classList.add("no"); // plays the shake again
  }

  /** The company and month the Sheet opens on: the newest month that has lines. */
  function pickSheet() {
    if (!ui.co) ui.co = data.rows.length ? data.rows.slice().sort((a, b) => b.month.localeCompare(a.month))[0].co : "SA";
    if (!ui.month) { const m = S.months(data, ui.co); ui.month = m[m.length - 1] || todayIso().slice(0, 7); }
  }

  function render() {
    data = S.load();
    if (!unlocked && ui.tab !== "due") return renderLock(); // Outstanding opens without the password (owner, 28 Dec 2026)
    $("#stCount").textContent = unlocked && data.rows.length ? num(data.rows.length) : "";
    $("#stTitle").textContent = TABS[ui.tab];
    const ys = S.years(data);
    if (!ys.includes(ui.fy)) ui.fy = ys[0];
    const yearPick = ui.tab === "dash" && ys.length ? `<label class="bk-year"><span class="sr-only">Year</span><select class="input" id="stFy">${ys.map((v) => `<option value="${v}"${v === ui.fy ? " selected" : ""}>FY ${fyName(v)}</option>`).join("")}</select></label>` : "";
    $("#stHeadActions").innerHTML = ui.tab === "due" ? `<button type="button" class="btn" data-od-old="">${ICON.plus}Add old bill</button>`
      : `${yearPick}<button type="button" class="btn" data-st-import>${ICON.up}Import statement</button><button type="button" class="btn btn-primary" data-st-new="dep">${ICON.plus}New entry</button>`;
    $$(".nav-bank [data-stab]").forEach((a) => { const on = a.dataset.stab === ui.tab; a.classList.toggle("active", on); if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
    $("#stSheet").hidden = ui.tab !== "sheet"; $("#stDash").hidden = ui.tab !== "dash"; $("#stDue").hidden = ui.tab !== "due";
    $("#stParties").innerHTML = !unlocked ? "" : [...new Set(data.rows.map((x) => x.party).filter(Boolean))].sort().map((v) => `<option value="${esc(v)}">`).join("");
    $("#stKeys").innerHTML = ui.tab === "sheet" ? "<kbd>←</kbd><kbd>→</kbd> month · <kbd>N</kbd> new entry · click a line or <kbd>Enter</kbd> to change it · <kbd>1</kbd>–<kbd>2</kbd> pages" : ui.tab === "due" ? "" : "<kbd>N</kbd> new entry · <kbd>1</kbd>–<kbd>2</kbd> pages";
    if ($("#stLock")) $("#stDash").innerHTML = ""; // the lock screen hides the page head while it is there
    if (ui.tab === "sheet") renderSheet(); else if (ui.tab === "due") renderDue(); else renderDash();
  }

  function sideTable(s, side) {
    const dep = side === "dep", list = dep ? s.dep : s.wd;
    const rows = list.map((x) => `<tr class="jb-row" data-id="${x.id}" tabindex="0" title="Change this line">
        <td class="n"><b>${rs(x.amount)}</b></td><td class="st-party">${esc(x.party) || '<span class="faint">—</span>'}${x.note ? `<small>${esc(x.note)}</small>` : ""}</td>
        <td>${esc(x.bill)}</td><td>${esc(x.cno)}</td>${dep ? `<td>${esc(x.bank)}</td>` : ""}<td class="jb-date">${esc(S.fmtDate(x.date))}</td></tr>`).join("");
    const opening = dep ? `<tr class="st-open"><td class="n"><b>${rs(s.opening)}</b></td><td colspan="5">Opening balance${s.first ? ` <button type="button" class="quick-btn" data-st-opening>Change</button>` : " (last month's balance)"}</td></tr>` : "";
    return `<section class="jy-panel st-side ${dep ? "in" : "out"}" aria-label="${dep ? "Deposit" : "Withdraw"}">
        <header class="jy-ph"><h3>${dep ? "Deposit" : "Withdraw"}</h3><button type="button" class="quick-btn" data-st-new="${side}">${ICON.plus}Add ${dep ? "deposit" : "withdraw"}</button></header>
        <div class="jy-tw"><table class="jb-table st-table">
          <thead><tr><th class="n">Amount</th><th>Particular</th><th>Bill No.</th><th>C.No</th>${dep ? "<th>Bank</th>" : ""}<th>Date</th></tr></thead>
          <tbody>${opening}${rows || (dep ? "" : `<tr><td colspan="5" class="faint">Nothing withdrawn this month.</td></tr>`)}</tbody>
          <tfoot><tr><td class="n"><b>${rs(dep ? s.opening + s.in : s.out)}</b></td><td colspan="${dep ? 5 : 4}">${dep ? "Opening + " : ""}${plural(list.length, "line")}</td></tr></tfoot>
        </table></div>
      </section>`;
  }
  function renderSheet() {
    pickSheet();
    const s = S.monthSheet(data, ui.co, ui.month), ms = S.months(data, ui.co);
    $("#stSheet").innerHTML = `
      <div class="jb-bar">
        ${seg("stco", ui.co, false)}
        <div class="jb-step" role="group" aria-label="Month">
          <button type="button" class="icon-btn" data-ststep="-1" aria-label="Month before">${ICON.left}</button>
          <input class="input" type="month" id="stMonth" value="${esc(ui.month)}" aria-label="Month">
          <button type="button" class="icon-btn" data-ststep="1" aria-label="Month after">${ICON.right}</button>
        </div>
        ${ms.length ? `<label class="jb-sel"><span class="sr-only">Months with lines</span><select class="input" id="stMonths">${ms.slice().reverse().map((m) => `<option value="${m}"${m === ui.month ? " selected" : ""}>${esc(S.fmtMonth(m))}</option>`).join("")}</select></label>` : ""}
        <span class="jb-bar-note"><b>${esc(S.CO_NAME[ui.co])}</b></span>
      </div>
      ${s.book !== null ? `<p class="st-warn" role="status">The Excel opens ${esc(S.fmtMonth(ui.month))} with ${rs(s.book)}, but the month before closes at ${rs(s.opening)}. A line may be missing.</p>` : ""}
      <div class="st-sides">${sideTable(s, "dep")}${sideTable(s, "wd")}</div>
      <div class="st-bal"><span>Opening <b>${rs(s.opening)}</b></span><span>+ Deposit <b>${rs(s.in)}</b></span><span>− Withdraw <b>${rs(s.out)}</b></span><span class="st-now">Balance <b>${rs(s.closing)}</b></span></div>`;
  }

  function renderDash() {
    const box = $("#stDash");
    if (!data.rows.length && !Object.keys(data.openings).length) {
      box.innerHTML = `<div class="jb-empty"><h2>No statement yet</h2><p>Import a company's statement Excel (saved without its password), or type the first entry.</p><p><button type="button" class="btn btn-primary" data-st-import>${ICON.up}Import statement</button></p></div>`;
      return;
    }
    const ys = S.years(data), y = S.year(data, ui.dco, ui.fy), all = S.year(data, "", ui.fy);
    const now = ui.fy === ys[0]; // the newest year shows today's balance, an older one its closing balance
    const tile = (co, name, bal) => `<button type="button" role="radio" class="bk-co${bal === null ? " none" : ""}" data-stdco="${co}" aria-checked="${co === ui.dco}"><span>${esc(name)}</span><b>${bal === null ? "No statement" : rs(bal)}</b></button>`;
    // Opening + Deposit − Withdraw = Balance, read from left to right like the bank book.
    const fig = (cls, sign, label, v, small) => `<div class="bk-fig ${cls}">${sign ? `<i aria-hidden="true">${sign}</i>` : ""}<span>${label}</span><b>${rs(v)}</b><small>${small}</small></div>`;
    const who = ui.dco ? esc(S.CO_NAME[ui.dco]) : "All companies";
    const blank = (v) => (v ? rs(v) : '<span class="faint">—</span>');
    const live = y.cos.filter((c) => c.months.length);
    const cosTable = !ui.dco && live.length > 1 ? `<section class="bk-panel" aria-label="Companies"><header class="bk-ph"><h3>Companies</h3></header><div class="bk-tw"><table class="bk-table">
          <thead><tr><th>Company</th><th class="n">Deposit</th><th class="n">Withdraw</th><th class="n">Balance now</th></tr></thead>
          <tbody>${live.map((c) => `<tr class="jb-row" data-st-co="${c.co}" tabindex="0" title="Open the Sheet"><th scope="row">${esc(S.CO_NAME[c.co])}</th><td class="n in">${blank(c.in)}</td><td class="n out">${blank(c.out)}</td><td class="n bal">${rs(c.balance)}</td></tr>`).join("")}</tbody></table></div></section>` : "";
    const last = y.months.length - 1;
    const monthTable = `<section class="bk-panel" aria-label="Month by month"><header class="bk-ph"><h3>Month by month</h3><span>Click a month to open its sheet</span></header><div class="bk-tw"><table class="bk-table bk-months">
          <thead><tr><th>Month</th><th class="n">Opening</th><th class="n">+ Deposit</th><th class="n">− Withdraw</th><th class="n">= Balance</th></tr></thead>
          <tbody>${y.months.map((m, k) => `<tr class="jb-row${now && k === last ? " now" : ""}" data-st-month="${m.month}" tabindex="0"><th scope="row">${esc(S.fmtMonth(m.month))}</th><td class="n" data-l="Opening">${rs(m.opening)}</td><td class="n in" data-l="Deposit">${blank(m.in)}</td><td class="n out" data-l="Withdraw">${blank(m.out)}</td><td class="n bal" data-l="Balance">${rs(m.closing)}</td></tr>`).join("")}</tbody></table></div></section>`;
    const SHOW = 10;
    const parties = (cls, label, list, total) => `<section class="bk-panel ${cls}" aria-label="${label}"><header class="bk-ph"><h3>${label}</h3><b>${rs(total)}</b></header>
        ${list.length ? `<ol class="bk-list">${list.slice(0, SHOW).map((p) => `<li><span>${esc(p.party)}${p.lines > 1 ? ` <small>${num(p.lines)} times</small>` : ""}</span><b>${rs(p.amount)}</b></li>`).join("")}${list.length > SHOW ? `<li class="more"><span>${plural(list.length - SHOW, "more name")}</span><b>${rs(list.slice(SHOW).reduce((n, p) => n + p.amount, 0))}</b></li>` : ""}</ol>` : '<p class="bk-none">Nothing this year.</p>'}</section>`;
    box.innerHTML = `
      <div class="bk-cos" role="radiogroup" aria-label="Company">${tile("", "All companies", all.balance)}${all.cos.map((c) => tile(c.co, S.CO_NAME[c.co], c.balance)).join("")}</div>
      ${y.months.length ? `<section class="bk-sum" aria-label="${who}, FY ${fyName(ui.fy)}">
        ${fig("", "", "Opening", y.opening, `start of FY ${fyName(ui.fy)}`)}
        ${fig("in", "+", "Deposit", y.in, "money that came in")}
        ${fig("out", "−", "Withdraw", y.out, "money that went out")}
        ${fig("bal", "=", now ? "Balance now" : "Balance at year end", y.closing, who)}
      </section>
      ${cosTable}${monthTable}
      <div class="bk-two">${parties("in", "Money from", y.from, y.in)}${parties("out", "Money to", y.to, y.out)}</div>`
      : `<div class="jb-empty"><h2>No statement for ${who}</h2><p>Nothing is saved for FY ${fyName(ui.fy)}. Import its Excel, or type the first entry.</p></div>`}`;
  }

  // ---------------------------------------------------------------------------
  // Outstanding (owner, 27 Dec 2026): bills of Jobwork less the deposits ticked for them. Rules are in statement.js.
  // ---------------------------------------------------------------------------
  const J = window.Jobwork;
  const jobLines = () => (J ? J.load().lines : []);
  const billNo = (b) => (b.no ? `Bill ${esc(b.no)}` : `No number, ${esc(S.fmtMonth(b.month))}`);
  const total = (list, k) => list.reduce((n, x) => n + x[k], 0);

  /** One list (owner, 27 Dec 2026: "make it simple"): a party, its bills, and one button to mark a bill paid. */
  function renderDue() {
    const box = $("#stDue"), U = ui.due, lines = jobLines();
    if (S.matchExact(data, J, lines)) persist(); // deposits whose party, bill number and amount agree
    const all = S.outstanding(data, J, lines);
    if (!all.bills.length) {
      box.innerHTML = '<div class="jb-empty"><h2>No bills yet</h2><p>Bills come from Jobwork. Add them there first.</p></div>';
      return;
    }
    const tile = (co, name, list) => { const v = total(list, "due"); return `<button type="button" role="radio" class="bk-co${v ? "" : " none"}" data-stdco="${co}" aria-checked="${co === ui.dco}"><span>${esc(name)}</span><b>${v ? rs(v) : list.length ? "All paid" : "No bills"}</b></button>`; };
    const groups = new Map();
    for (const b of all.bills) {
      if (ui.dco && b.co !== ui.dco) continue;
      const g = groups.get(b.pk) || { pk: b.pk, party: b.party, bills: [] };
      g.bills.push(b); groups.set(b.pk, g);
    }
    const list = [...groups.values()].sort((a, b) => total(b.bills, "due") - total(a.bills, "due") || a.party.localeCompare(b.party));
    const row = new Map(data.rows.map((x) => [x.id, x]));
    const paidOn = (b) => { const f = b.from[b.from.length - 1], x = f && row.get(f.id); return x && x.date ? ` ${esc(S.fmtDate(x.date))}` : ""; };
    const billRow = (b) => `<tr class="${b.due > 0 ? "" : "paid"}"><th scope="row">${billNo(b)}${ui.dco ? "" : `<small>${esc(S.CO_NAME[b.co])}</small>`}</th><td>${esc(S.fmtDate(b.date))}</td>
        <td class="n">${rs(b.due > 0 ? b.due : b.amount)}${b.due > 0 && b.due < b.amount ? `<small>of ${rs(b.amount)}</small>` : ""}</td>
        <td class="od-act">${b.old && b.due > 0 ? `<button type="button" class="btn btn-sm" data-od-old="${b.old}">Change</button>` : ""}${b.due > 0 ? `<button type="button" class="btn btn-sm" data-od-pay="${esc(b.key)}">Mark paid</button>` : `<span class="od-tick">Paid${paidOn(b)}</span><button type="button" class="quick-btn" data-od-undo="${esc(b.key)}">Undo</button>`}</td></tr>`;
    const party = (g) => {
      const due = total(g.bills, "due"), open = g.bills.filter((b) => b.due > 0), paid = g.bills.filter((b) => !(b.due > 0)).reverse(), on = U.open === g.pk;
      // (only after the password: a bank amount) money in the statement that names bills still open here: helps to know which ones to mark
      const came = on && unlocked ? all.deps.filter((x) => x.pk === g.pk && !x.skip && x.free > 0 && x.suggest.length && (!ui.dco || x.row.co === ui.dco)) : [];
      const few = U.all ? paid : paid.slice(0, 5);
      // the unpaid bill numbers are on the line itself (owner, 28 Dec 2026), so nothing must be opened to read them
      const NOS = 10, nos = open.slice(0, NOS).map((b) => esc(b.no || "no number")).join(", ") + (open.length > NOS ? ` and ${num(open.length - NOS)} more` : "");
      return `<li class="od-party${on ? " open" : ""}"><button type="button" class="od-head" data-od-open="${esc(g.pk)}" aria-expanded="${on}">${ICON.right}<b>${esc(g.party)}</b><span>${open.length ? `${num(open.length)} of ${plural(g.bills.length, "bill")} not paid<small>Bill no. ${nos}</small>` : plural(g.bills.length, "bill")}</span><strong class="${due ? "" : "ok"}">${due ? rs(due) : "All paid"}</strong></button>
        ${on ? `<div class="od-in">${came.map((x) => `<p class="od-came"><b>${rs(x.free)}</b> came on ${esc(S.fmtDate(x.row.date) || S.fmtMonth(x.row.month))} for bill ${esc(x.row.bill)}</p>`).join("")}
          <table class="bk-table od-bills"><thead class="sr-only"><tr><th>Bill No.</th><th>Date</th><th>Amount</th><th>Paid</th></tr></thead><tbody>${open.map(billRow).join("")}${few.map(billRow).join("")}</tbody></table>
          ${paid.length > 5 ? `<button type="button" class="quick-btn od-all" data-od-all>${U.all ? "Show fewer paid bills" : `Show all ${num(paid.length)} paid bills`}</button>` : ""}</div>` : ""}</li>`;
    };
    box.innerHTML = `
      <div class="bk-cos" role="radiogroup" aria-label="Company">${tile("", "All companies", all.bills)}${S.COS.map((c) => tile(c, S.CO_NAME[c], all.bills.filter((b) => b.co === c))).join("")}</div>
      ${list.length ? `<section class="bk-panel" aria-label="Money still to come"><header class="bk-ph"><h3>Money still to come</h3><b>${rs(list.reduce((n, g) => n + total(g.bills, "due"), 0))}</b></header><ul class="od-list">${list.map(party).join("")}</ul></section>` : `<div class="jb-empty"><h2>No bills for ${esc(S.CO_NAME[ui.dco])}</h2></div>`}`;
  }
  function drawOld(id) {
    const x = data.old.find((y) => y.id === id) || { co: ui.dco || "SA", party: "", bill: "", date: "", amount: "" };
    ui.due.old = id;
    const names = [...new Set(S.bills(data, J, jobLines()).map((b) => b.party))].sort();
    $("#stDueForm").innerHTML = `
      <div class="lt-dlg-head"><div><h2 id="stDueTitle">${id ? "Change old bill" : "Add old bill"}</h2><p class="od-sub">For a bill that is not in Jobwork, like one from last year.</p></div><button type="button" class="icon-btn" data-od-close aria-label="Close">${ICON.x}</button></div>
      <div class="lt-dlg-body"><div class="st-form">
          <label class="field st-wide"><span class="field-label">Company</span><select class="input" id="odCo">${S.COS.map((c) => `<option value="${c}"${c === x.co ? " selected" : ""}>${esc(S.CO_NAME[c])}</option>`).join("")}</select></label>
          <div class="st-wide">${field("Party", "odName", x.party, ' list="odNames"')}<datalist id="odNames">${names.map((n) => `<option value="${esc(n)}">`).join("")}</datalist></div>
          ${field("Bill No.", "odBill", x.bill)}${field("Bill date", "odDate", x.date, ' type="date"')}
          <div class="st-wide">${field("Amount still to come", "odAmount", x.amount, ' inputmode="decimal"')}</div>
        </div><p class="lt-err" id="odErr" role="alert" hidden></p></div>
      <div class="lt-dlg-foot">${id ? `<button type="button" class="btn btn-danger" data-od-delete>Delete</button>` : ""}<span class="lt-dlg-gap"></span><button type="button" class="btn" data-od-close>Cancel</button><button type="submit" class="btn btn-primary">Save</button></div>`;
    $("#stDueDlg").showModal(); $("#odName").focus();
  }
  function dueClick(e) {
    const hit = (q) => e.target.closest(q), U = ui.due;
    let n;
    if ((n = hit("[data-od-old]"))) drawOld(n.dataset.odOld);
    else if ((n = hit("[data-od-open]"))) { const k = n.dataset.odOpen; U.open = U.open === k ? "" : k; U.all = false; render(); $$("[data-od-open]").find((x) => x.dataset.odOpen === k).focus(); }
    else if (hit("[data-od-all]")) { U.all = !U.all; render(); }
    else if ((n = hit("[data-od-pay]"))) { S.setHand(data, J, jobLines(), n.dataset.odPay, true); persist(); render(); }
    else if ((n = hit("[data-od-undo]"))) { S.unpay(data, n.dataset.odUndo); persist(); render(); }
  }
  $("#page-bank").addEventListener("click", dueClick);
  const dueDlg = $("#stDueDlg");
  dueDlg.addEventListener("click", (e) => {
    if (e.target.closest("[data-od-close]")) return dueDlg.close();
    if (e.target.closest("[data-od-delete]") && confirm("Delete this old bill?\n\nIt cannot be undone.")) { S.removeOld(data, ui.due.old); persist(); dueDlg.close(); render(); }
  });
  $("#stDueForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const r = S.saveOld(data, J, jobLines(), { co: $("#odCo").value, party: $("#odName").value, bill: $("#odBill").value, date: $("#odDate").value, amount: $("#odAmount").value }, ui.due.old);
    if (!r.ok) { const err = $("#odErr"); err.hidden = false; err.textContent = r.error; $({ co: "#odCo", party: "#odName", bill: "#odBill", date: "#odDate", amount: "#odAmount" }[r.field]).focus(); return; }
    persist(); dueDlg.close(); render(); toast(`Saved: bill ${r.bill.bill}, ${rs(r.bill.amount)}.`);
  });

  // ---------------------------------------------------------------------------
  // New / change one line, and the opening balance
  // ---------------------------------------------------------------------------
  const field = (label, id, value, extra = "") => `<label class="field"><span class="field-label">${label}</span><input class="input" id="${id}" value="${esc(value)}" autocomplete="off"${extra}></label>`;
  function openRow(id, side) {
    const x = id ? data.rows.find((r) => r.id === id) : null;
    if (id && !x) return toast("That line is no longer in the list.", true);
    pickSheet();
    ui.edit = x ? x.id : ""; ui.side = x ? x.side : side || "dep";
    const today = todayIso();
    const v = x || { co: ui.co, amount: "", party: "", bill: "", cno: "", bank: "", date: today.startsWith(ui.month) ? today : ui.month + "-01", note: "" };
    drawRow(v);
    const dlg = $("#stDlg");
    if (!dlg.open) dlg.showModal();
    $("#seAmount").focus();
  }
  function drawRow(v) {
    const dep = ui.side === "dep";
    $("#stDlgForm").innerHTML = `
      <div class="lt-dlg-head"><h2 id="stDlgTitle">${ui.edit ? "Change entry" : "New entry"}</h2><button type="button" class="icon-btn" data-st-close aria-label="Close">${ICON.x}</button></div>
      <div class="lt-dlg-body">
        <div class="st-form-top">
          <div class="seg" role="group" aria-label="Side"><button type="button" data-se-side="dep" aria-pressed="${dep}">Deposit</button><button type="button" data-se-side="wd" aria-pressed="${!dep}">Withdraw</button></div>
          <label class="field"><span class="field-label">Company</span><select class="input" id="seCo">${S.COS.map((c) => `<option value="${c}"${c === v.co ? " selected" : ""}>${esc(S.CO_NAME[c])}</option>`).join("")}</select></label>
        </div>
        <div class="st-form">
          ${field("Amount", "seAmount", v.amount, ' inputmode="decimal"')}
          ${field("Date", "seDate", v.date, ' type="date"')}
          <div class="st-wide">${field("Particular", "seParty", v.party, ' list="stParties"')}</div>
          ${field("Bill No.", "seBill", v.bill)}
          ${field("C.No", "seCno", v.cno, ' placeholder="Cheque no. or NEFT"')}
          ${dep ? field("Bank", "seBank", v.bank, ' placeholder="e.g. HDFC"') : ""}
          <div class="st-wide">${field("Note", "seNote", v.note)}</div>
        </div>
        <p class="lt-err" id="seErr" role="alert" hidden></p>
      </div>
      <div class="lt-dlg-foot">${ui.edit ? `<button type="button" class="btn btn-danger" data-se-delete>Delete</button>` : ""}<span class="lt-dlg-gap"></span>
        <button type="button" class="btn" data-st-close>Cancel</button>${ui.edit ? "" : `<button type="button" class="btn" data-se-next>Save and add next</button>`}<button type="submit" class="btn btn-primary">Save</button></div>`;
  }
  const readRow = () => ({ co: $("#seCo").value, side: ui.side, amount: $("#seAmount").value, date: $("#seDate").value, party: $("#seParty").value, bill: $("#seBill").value,
    cno: $("#seCno").value, bank: ($("#seBank") || {}).value || "", note: $("#seNote").value });
  function saveRow(next) {
    const v = readRow(), r = S.saveRow(data, v, ui.edit);
    if (!r.ok) {
      const err = $("#seErr"); err.hidden = false; err.textContent = r.error;
      const el = $({ amount: "#seAmount", date: "#seDate", party: "#seParty", bill: "#seBill", cno: "#seCno", bank: "#seBank", note: "#seNote" }[r.field] || "#seAmount");
      if (el) el.focus();
      return;
    }
    persist();
    ui.co = r.row.co; ui.month = r.row.month;
    toast(`Saved: ${rs(r.row.amount)} ${r.row.party}, ${S.fmtDate(r.row.date)}.${r.unticked ? " Check its bills in Outstanding." : ""}`);
    if (next) { render(); openRow("", r.row.side); $("#seDate").value = r.row.date; return; }
    $("#stDlg").close(); render();
  }
  function openOpening() {
    pickSheet();
    const s = S.monthSheet(data, ui.co, ui.month);
    ui.edit = "@opening";
    $("#stDlgForm").innerHTML = `
      <div class="lt-dlg-head"><h2 id="stDlgTitle">Opening balance · ${esc(S.CO_NAME[ui.co])} · ${esc(S.fmtMonth(ui.month))}</h2><button type="button" class="icon-btn" data-st-close aria-label="Close">${ICON.x}</button></div>
      <div class="lt-dlg-body">${field("Opening balance", "seOpening", s.opening, ' inputmode="decimal"')}<p class="lt-err" id="seErr" role="alert" hidden></p></div>
      <div class="lt-dlg-foot"><span class="lt-dlg-gap"></span><button type="button" class="btn" data-st-close>Cancel</button><button type="submit" class="btn btn-primary">Save</button></div>`;
    $("#stDlg").showModal(); $("#seOpening").select();
  }
  function saveOpening() {
    const r = S.setOpening(data, ui.co, ui.month, $("#seOpening").value);
    if (!r.ok) { const err = $("#seErr"); err.hidden = false; err.textContent = r.error; return; }
    persist(); $("#stDlg").close(); render();
  }

  // ---------------------------------------------------------------------------
  // Import
  // ---------------------------------------------------------------------------
  function importFile(file) {
    const reader = new FileReader();
    reader.onload = () => {
      let p;
      try { p = S.parseBook(XLSX.read(new Uint8Array(reader.result), { type: "array", cellFormula: true }), XLSX, file.name); }
      catch (e) { p = { ok: false, error: /password/i.test(e.message) ? "This file has a password. In Excel, save a copy without it, then import the copy." : "This file could not be read." }; }
      ui.imp = p.ok ? { p, file: file.name, co: p.co } : null;
      drawImport(p);
      const dlg = $("#stImpDlg"); if (!dlg.open) dlg.showModal();
    };
    reader.readAsArrayBuffer(file);
  }
  function drawImport(p) {
    const close = `<button type="button" class="icon-btn" data-imp-close aria-label="Close">${ICON.x}</button>`;
    if (!p.ok) { $("#stImpBody").innerHTML = `<div class="lt-dlg-head"><h2 id="stImpTitle">Import statement</h2>${close}</div><div class="lt-dlg-body"><p class="lt-err" role="alert">${esc(p.error)}</p></div><div class="lt-dlg-foot"><span class="lt-dlg-gap"></span><button type="button" class="btn" data-imp-close>Close</button></div>`; return; }
    const co = ui.imp.co, twice = co ? S.doubles(data, p, co) : 0;
    const dep = p.rows.filter((x) => x.side === "dep").length;
    $("#stImpBody").innerHTML = `
      <div class="lt-dlg-head"><h2 id="stImpTitle">Import statement</h2>${close}</div>
      <div class="lt-dlg-body">
        <label class="field"><span class="field-label">Company</span><select class="input" id="stImpCo"><option value="">Choose…</option>${S.COS.map((c) => `<option value="${c}"${c === co ? " selected" : ""}>${esc(S.CO_NAME[c])}</option>`).join("")}</select></label>
        <p><b>${esc(ui.imp.file)}</b><br>${p.months.map(S.fmtMonth).map(esc).join(", ")} · ${plural(dep, "deposit")} · ${plural(p.rows.length - dep, "withdraw line")}</p>
        ${p.skipped ? `<p class="st-warn">${plural(p.skipped, "line")} with a name but no amount left out.</p>` : ""}
        ${twice ? `<p class="st-warn">${plural(twice, "line")} you typed here ${twice === 1 ? "looks" : "look"} the same as a line in this file, and will be counted twice. Delete the typed one after import.</p>` : ""}
        <p class="hint">These months are replaced by the file. Lines you typed here stay.</p>
      </div>
      <div class="lt-dlg-foot"><span class="lt-dlg-gap"></span><button type="button" class="btn" data-imp-close>Cancel</button><button type="button" class="btn btn-primary" data-imp-go${co ? "" : " disabled"}>Import</button></div>`;
  }
  function doImport() {
    const { p, co, file } = ui.imp;
    const r = S.applyBook(data, p, co, file);
    persist();
    ui.co = co; ui.month = p.months.slice().sort().pop(); ui.fy = S.fyOf(ui.month);
    $("#stImpDlg").close(); ui.imp = null;
    toast(`${S.CO_NAME[co]}: ${plural(r.added, "line")} imported.${r.unticked ? ` ${plural(r.unticked, "matched deposit")} ${r.unticked === 1 ? "is" : "are"} not in this file: check Outstanding.` : ""}`);
    if (location.hash !== "#bank/sheet") location.hash = "#bank/sheet"; else { ui.tab = "sheet"; render(); }
  }

  // ---------------------------------------------------------------------------
  // Events
  // ---------------------------------------------------------------------------
  const goSheet = () => { if (location.hash !== "#bank/sheet") location.hash = "#bank/sheet"; else { ui.tab = "sheet"; render(); } };
  const onPage = () => !$("#page-bank").hidden;
  $("#page-bank").addEventListener("click", (e) => {
    const t = e.target, hit = (s) => t.closest(s);
    let n;
    if (hit("[data-st-import]")) { $("#stFile").value = ""; $("#stFile").click(); return; }
    if ((n = hit("[data-st-new]"))) return openRow("", n.dataset.stNew);
    if (hit("[data-st-opening]")) return openOpening();
    if ((n = hit("[data-stco]"))) { ui.co = n.dataset.stco; ui.month = ""; return render(); }
    if ((n = hit("[data-stdco]"))) { ui.dco = n.dataset.stdco; return render(); }
    if ((n = hit("[data-ststep]"))) { ui.month = shift(ui.month, Number(n.dataset.ststep)); return render(); }
    if ((n = hit("[data-st-co]"))) { ui.co = n.dataset.stCo; ui.month = ""; return goSheet(); }
    if ((n = hit("[data-st-month]"))) { ui.co = ui.dco || S.COS.find((c) => S.months(data, c).includes(n.dataset.stMonth)); ui.month = n.dataset.stMonth; return goSheet(); }
    if ((n = hit("tr.jb-row[data-id]"))) openRow(n.dataset.id);
  });
  $("#page-bank").addEventListener("change", (e) => {
    if ((e.target.id === "stMonth" || e.target.id === "stMonths") && e.target.value) { ui.month = e.target.value; render(); }
    if (e.target.id === "stFy") { ui.fy = Number(e.target.value); render(); }
  });
  $("#page-bank").addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.matches("tr.jb-row")) { e.preventDefault(); e.target.click(); } });
  $("#stFile").addEventListener("change", (e) => { if (e.target.files[0]) importFile(e.target.files[0]); });
  const dlg = $("#stDlg");
  dlg.addEventListener("click", (e) => {
    const t = e.target;
    if (t.closest("[data-st-close]")) return dlg.close();
    const s = t.closest("[data-se-side]");
    if (s && s.dataset.seSide !== ui.side) { const v = readRow(); ui.side = s.dataset.seSide; drawRow(v); $(`[data-se-side="${ui.side}"]`).focus(); return; }
    if (t.closest("[data-se-next]")) return saveRow(true);
    if (t.closest("[data-se-delete]")) {
      if (!confirm("Delete this line?\n\nIt cannot be undone.")) return;
      S.removeRow(data, ui.edit); persist(); dlg.close(); render();
    }
  });
  $("#stDlgForm").addEventListener("submit", (e) => { e.preventDefault(); if (ui.edit === "@opening") saveOpening(); else saveRow(false); });
  const imp = $("#stImpDlg");
  imp.addEventListener("click", (e) => { if (e.target.closest("[data-imp-close]")) imp.close(); else if (e.target.closest("[data-imp-go]")) doImport(); });
  imp.addEventListener("change", (e) => { if (e.target.id === "stImpCo") { ui.imp.co = e.target.value; drawImport(ui.imp.p); } });
  document.addEventListener("keydown", (e) => {
    if (!onPage() || !unlocked || e.ctrlKey || e.metaKey || e.altKey || document.querySelector("dialog[open]") || document.documentElement.classList.contains("picking")) return;
    if (e.target.closest("input, select, textarea")) return;
    if (ui.tab !== "due" && ["1", "2"].includes(e.key)) { e.preventDefault(); location.hash = "#bank/" + ["dash", "sheet"][e.key - 1]; }
    else if (ui.tab !== "due" && (e.key === "n" || e.key === "N")) { e.preventDefault(); openRow("", "dep"); }
    else if (ui.tab === "sheet" && (e.key === "ArrowLeft" || e.key === "ArrowRight")) { e.preventDefault(); ui.month = shift(ui.month, e.key === "ArrowLeft" ? -1 : 1); render(); }
  });

  $("#page-bank").addEventListener("submit", (e) => {
    if (e.target.id !== "stLock") return;
    e.preventDefault();
    if ($("#stPin").value.length < PIN) $("#stPinErr").textContent = `Enter all ${PIN} digits.`; else pinTry();
  });
  $("#page-bank").addEventListener("input", (e) => { if (e.target.id === "stPin") { e.target.value = e.target.value.replace(/\D/g, ""); pinTry(); } });
  $("#page-bank").addEventListener("click", (e) => {
    const k = e.target.closest("[data-pin]"), i = $("#stPin");
    if (!k || !i) return;
    const v = k.dataset.pin;
    i.value = v === "clear" ? "" : v === "del" ? i.value.slice(0, -1) : (i.value + v).slice(0, PIN);
    pinTry(); if (!unlocked) pinFocus();
  });
  window.addEventListener("hashchange", () => {
    if (location.hash.startsWith("#bank") || !unlocked) return;
    unlocked = false; ui.imp = null;
    if (dlg.open) dlg.close(); if (imp.open) imp.close(); if (dueDlg.open) dueDlg.close();
    $("#stDueForm").innerHTML = ""; $("#stDue").innerHTML = ""; $("#stDash").innerHTML = ""; $("#stSheet").innerHTML = ""; $("#stParties").innerHTML = ""; // nothing stays on the hidden page
  });
  // Outstanding in the top bar is lit while its page is open
  const lightDue = () => { const a = $("#topDue"); if (location.hash === "#bank/due") a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); };
  window.addEventListener("hashchange", lightDue); lightDue();
  window.BankUI = {
    tab: () => (ui.tab === "due" ? "dash" : ui.tab), // the Statements button opens a page of Statements, never Outstanding
    unlocked: () => unlocked,
    show: (t) => { ui.tab = TABS[t] ? t : ui.tab; render(); },
    /** Open a line from Find: its company and month on the Sheet, then the line. */
    open: (id) => { if (!unlocked) return; data = S.load(); const x = data.rows.find((r) => r.id === id); if (!x) return; ui.co = x.co; ui.month = x.month; ui.tab = "sheet"; render(); openRow(id); },
    render,
    backupData: () => S.load(),
    restoreData: (d) => { data = S.ensureShape(JSON.parse(JSON.stringify(d))); persist(); },
  };
})();
