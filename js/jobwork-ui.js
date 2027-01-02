/* EmbOS — Jobwork section (owner, 19 Dec 2026): Sheet · Dashboard (the Year page, renamed 25 Dec 2026).
   Its own section on the rail (ledger green). Owner, 25 Dec 2026: Jobwork shows only sale and purchase, like the
   books. Margin, the sale split rule, "Workers to pay" and paid ticks were removed; the Month sheet page became Year.
   Owner, 26 Dec 2026: the Bills page was removed. A bill line still opens from the Dashboard ledger, and
   "New bill line" stays; old #jobs/bills links open the Sheet.
   Logic, checks and the Excel import are in jobwork.js; this file only draws the pages and handles clicks and keys. */
(function () {
  "use strict";
  const J = window.Jobwork;
  if (!J) return;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const num = (n) => Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });
  const rs = (n) => (n < 0 ? "−₹" : "₹") + num(Math.abs(n));
  const plural = (n, w, many) => `${num(n)} ${n === 1 ? w : many || w + "s"}`;
  const ICON = {
    plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/><path d="M12 5v14"/></svg>',
    x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>',
    up: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12"/><path d="m17 8-5-5-5 5"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/></svg>',
    left: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>',
    right: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>',
  };

  let data = J.load();
  const store = () => { if (!J.save(data)) toast("Could not save in this browser. Changes will be lost on reload.", true); };
  const B = () => window.LotBill; // js/lotbill.js: lines made by deliveries of Lot update
  const persist = () => { store(); if (B() && window.LotsUI && data.lines.some((l) => l.dels)) window.LotsUI.billsBack(data); };
  const TABS = { year: "Dashboard", sheet: "Sheet" }; // "year" = the Dashboard page (hash #jobs/year)
  const TAB_KEYS = ["year", "sheet"]; // Dashboard first (owner, 26 Dec 2026)
  const ui = {
    tab: "year",
    sCo: "", sMonth: "", cur: { r: 0, c: 0 },               // sheet (owner, 22 Dec 2026: like the Jobwork books)
    yCo: "", yFy: 0, yMonth: "", yAll: false,                // dashboard (yMonth "" = whole year; yAll = every party)
    yParty: "", yKind: "", yWorker: "",                      // dashboard filters (owner, 25 Dec 2026); Jobworkers list removed 26 Dec 2026
    yBack: null,                                             // where Back in the party ledger returns to: { y, sel }
    edit: null,                                              // id of the line in the dialog ("" = new)
  };

  let toastTimer;
  function toast(msg, isError) {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.toggle("error", !!isError);
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (t.hidden = true), 4600);
  }
  const options = (list, sel, first) => (first !== undefined ? `<option value="">${esc(first)}</option>` : "") + list.map(([v, t]) => `<option value="${esc(v)}"${v === sel ? " selected" : ""}>${esc(t)}</option>`).join("");
  const coSeg = (name, sel, all = true, label = "Company") => `<div class="seg jb-coseg" role="radiogroup" aria-label="${label}">${(all ? [["", "All"]] : []).concat(J.COS.map((c) => [c, c])).map(([v, t]) => `<button type="button" role="radio" data-${name}="${v}" aria-checked="${v === sel}" title="${esc(v ? J.CO_NAME[v] : "All companies")}">${t}</button>`).join("")}</div>`;
  const coTag = (co) => `<abbr class="jb-co" title="${esc(J.CO_NAME[co])}">${co}</abbr>`;
  const fyName = (fy) => `${fy}–${String(fy + 1).slice(2)}`; // 2026 → "2026–27" (Apr 2026 – Mar 2027)

  // ---------------------------------------------------------------------------
  // Page frame
  // ---------------------------------------------------------------------------
  function counts() {
    $("#jbCount").textContent = data.lines.length ? num(data.lines.length) : "";
  }
  function render() {
    data = J.load();
    counts();
    $("#page-jobs").classList.toggle("jb-compact", ui.tab === "sheet"); // the sheet gets the room, like Machine sheets
    $("#jbTitle").textContent = TABS[ui.tab];
    $("#jbHeadActions").innerHTML = `<button type="button" class="btn" data-jb-import>${ICON.up}Import Jobwork books</button><button type="button" class="btn btn-primary" data-jb-new>${ICON.plus}New bill line</button>`;
    $$(".nav-jobs [data-jtab]").forEach((a) => { const on = a.dataset.jtab === ui.tab; a.classList.toggle("active", on); if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
    $("#jbSheet").hidden = ui.tab !== "sheet"; $("#jbYear").hidden = ui.tab !== "year";
    $("#jbParties").innerHTML = J.names(data, "party").map((v) => `<option value="${esc(v)}">`).join("");
    $("#jbProducts").innerHTML = J.names(data, "product").map((v) => `<option value="${esc(v)}">`).join("");
    $("#jbKeys").innerHTML = data.lines.length ? KEY_HINT[ui.tab] : "";
    if (ui.tab === "sheet") { renderSheet(); return; } // the sheet works from an empty book too (Add row)
    if (!data.lines.length) { renderEmpty(); return; }
    renderYear();
  }
  function renderEmpty() {
    const box = $("#jbYear");
    box.innerHTML = `<div class="jb-empty">
      <h2>No bill lines yet</h2>
      <p>Bring in the Jobwork books of ST, SI, SA, MC and VF. Every month sheet comes in, and the money is worked out again from work × rate. Or type the first bill line by hand.</p>
      <div class="jb-empty-acts"><button type="button" class="btn btn-primary" data-jb-import>${ICON.up}Import Jobwork books</button><button type="button" class="btn" data-jb-new>${ICON.plus}New bill line</button></div></div>`;
  }

  // ---------------------------------------------------------------------------
  // Sheet (owner, 22 Dec 2026): one company and month, laid out like the Jobwork Excel books. Row 1 = block
  // titles (PARTY SELLER NOV-26 …), row 2 = the book's column names, one row per bill line, a totals row.
  // Grey cells are the Excel copy formulas (design, party, date … copied from another block): change them where
  // they are typed. Typing works like Machine sheets: a cell cursor, type or Enter to edit, Enter saves and goes
  // down, Tab saves and goes right, Esc cancels, arrows move, Delete clears.
  // ---------------------------------------------------------------------------
  const XLMON = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
  const xlMonth = (ym) => { const [y, m] = ym.split("-").map(Number); return `${XLMON[m - 1]}-${String(y).slice(2)}`; };
  const xlDate = J.dmy;
  const shiftMonth = (ym, n) => { const [y, m] = ym.split("-").map(Number); const t = new Date(Date.UTC(y, m - 1 + n, 1)); return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, "0")}`; };
  const costOf = (l, k) => l.costs.find((c) => c.kind === k);
  const nz = (n) => (n ? num(n) : "");
  /** One column: label, value getter, the field it edits (null = copy), kind of cell, summed in the totals row. */
  const col = (label, get, edit, cls, sum) => ({ label, get, edit: edit || null, cls: cls || "", sum: !!sum });
  /** The blocks of a company's sheet, with the same column names as its Excel book. */
  function sheetBlocks(co, kinds) {
    const own = J.OWN.includes(co);
    const pcsCol = (k, label) => col(label, (l) => nz(l[k]), k, "num", true);
    const party = (l) => l.party + (l.from ? ` (${l.from})` : "");
    const sale = [
      col("Party Name", party, "party", "txt"),
      col(own ? "D.NO" : "Design No", (l) => l.dno, "dno"),
      col("Product Name", (l) => l.product, "product", "txt"),
    ];
    if (co === "ST" || co === "SI") sale.push(col("SAROSKI", (l) => (costOf(l, "saroski") || {}).worker || "", null, "txt"), col("S.C.NO", (l) => (costOf(l, "saroski") || {}).challan || ""));
    if (!own) sale.push(col("Jobwork", (l) => (costOf(l, "job") || {}).worker || "", null, "txt"), col("JOB C.NO", (l) => (costOf(l, "job") || {}).challan || ""));
    sale.push(col("D. Date", (l) => xlDate(l.date), "date", "date"));
    if (co === "MC") sale.push(col("E.B.No", (l) => l.eb, "eb"), col("Bill No.", (l) => l.bill, "bill"));
    else if (co === "VF") sale.push(col("Bill No.", (l) => l.bill, "bill"), col("Excel B.No", (l) => l.eb, "eb"));
    else sale.push(col("Bill No.", (l) => l.bill, "bill"), col("E.B.No", (l) => l.eb, "eb"));
    sale.push(pcsCol("plain", "Plain"), pcsCol("short", "Short"), pcsCol("work", "Work"),
      col("Rate", (l) => nz(l.rate), "rate", "num"),
      col("Amount", (l) => nz(J.saleAmt(l)), null, "num amt", true));
    const blocks = [{ kind: "sale", title: "PARTY SELLER", cols: sale }];
    for (const k of kinds) {
      const c = (l) => costOf(l, k);
      const cv = (f) => (l) => { const x = c(l); return x ? x[f] : l[f]; }; // no cost typed yet: the copy still shows the sale pieces
      const cp = (f, label) => col(label, (l) => nz(cv(f)(l)), k + "." + f, "num", true);
      const who = (label) => col(label, (l) => (c(l) || {}).worker || "", k + ".worker", "txt");
      const chal = (label) => col(label, (l) => (c(l) || {}).challan || "", k + ".challan");
      const rate = col("Rate", (l) => nz((c(l) || {}).rate), k + ".rate", "num");
      const amt = col("Amount", (l) => { const x = c(l); return x ? nz(J.costAmt(x)) : ""; }, null, "num amt", true);
      const dno = col(own ? "D.NO" : "Design No", (l) => l.dno), pn = col("Party Name", party, null, "txt"), dt = col("D. Date", (l) => xlDate(l.date), null, "date");
      let cols;
      if (k === "saroski") cols = [dno, pn, dt, col("P-B.NO", (l) => l.bill)].concat(co === "ST" ? [col("Party XL B.no", (l) => l.eb)] : [])
        .concat([cp("plain", "Plain"), cp("short", "Short"), cp("work", "Work"), who(co === "ST" ? "Diamond" : "DAIMOND"), chal("BILL NO"), rate, amt]);
      else if (k === "fitting") cols = [dno, pn, dt, cp("plain", "Plain"), cp("short", "SHORT"), cp("work", "WORK"), col("P-B.NO", (l) => l.bill), who("CUTWORK/STEACHING"), rate, amt];
      else if (k === "job") cols = [who("Jobwork"), dno, pn, dt, chal("C. No"), cp("plain", "Plain"), cp("short", "Short"), cp("work", "Work"), rate, amt];
      else if (k === "cutwork") cols = [who("Cutwork Name"), col("Jobwork", (l) => (costOf(l, "job") || {}).worker || "", null, "txt"), dno, pn, dt, cp("plain", "Plain"), cp("short", co === "VF" ? "Dmg" : "Short"), cp("work", "Work"), rate, amt];
      else cols = [who("SAROSKI"), dno, pn, dt, chal("C. No"), cp("plain", "Plain"), cp("short", "Short"), cp("work", "Work"), rate, amt];
      blocks.push({ kind: k, title: { saroski: "SAROSKI", fitting: "FITTING", job: "JOB WORK", cutwork: "STICHING / CUT WORK", stone: "STONE" }[k], cols });
    }
    return blocks;
  }
  // Paid / Pending beside a bill number (owner, 29 Dec 2026): read from Outstanding every time, never typed or saved here.
  const PAY = { paid: ["Paid", "Paid: see Outstanding"], part: ["Part paid", "A part of this bill is paid: see Outstanding"], pending: ["Pending", "Not paid yet: see Outstanding"] };
  function payMarks(co) { // co = only this company (the Sheet), so typing in it stays quick
    const S = window.Statement; // loads after this file
    if (!S) return () => "";
    const st = S.load(), mine = (x) => !co || x.co === co;
    const of = S.billStatus({ ...st, rows: st.rows.filter(mine) }, J, data.lines.filter(mine));
    return (l) => { const p = PAY[of(l)]; return p ? ` <i class="jb-pay ${of(l)}" title="${p[1]}">${p[0]}</i>` : ""; };
  }
  /** What a line from Lot update still needs, beside the cell (owner, 2 Jan 2027). */
  const NEED = { bill: "Bill no. missing", rate: "Rate missing" };
  const needOf = (l) => (B() ? B().needs(J, l) : "");
  const needMark = (l, field) => { const k = field === noField(l) ? "bill" : field; return NEED[k] && needOf(l).includes(k) ? `<i class="jb-need">${NEED[k]}</i>` : ""; };
  /** Every such line, oldest first, for the line above the sheet. */
  const needing = () => (B() ? data.lines.filter((l) => l.made && needOf(l)).sort((a, b) => (a.date || "").localeCompare(b.date || "")) : []);
  function showNeed() {
    const list = needing(); if (!list.length) return;
    const here = sheetRows[ui.cur.r], at = here ? list.findIndex((l) => l.id === here.id) : -1, l = list[(at + 1) % list.length];
    ui.sCo = l.co; ui.sMonth = l.month; renderSheet();
    const r = sheetRows.findIndex((x) => x.id === l.id), f = needOf(l).includes("bill") ? noField(l) : "rate";
    setCur(Math.max(0, r), Math.max(0, sheetCols.findIndex((c) => c.block === "sale" && c.edit === f))); focusSheet();
  }
  /** The bill column that holds the line's number: Bill No., else E.B.No. */
  const noField = (l) => (l.bill || !l.eb ? "bill" : "eb");
  let sheetCols = [], sheetRows = [];
  function sheetCos() { return J.COS; }
  function sheetMonths(co) { return [...new Set(data.lines.filter((l) => l.co === co).map((l) => l.month).filter(Boolean))].sort().reverse(); }
  function renderSheet() {
    const box = $("#jbSheet");
    if (!ui.sCo) ui.sCo = (data.lines.length ? data.lines.slice().sort((a, b) => (b.month || "").localeCompare(a.month || ""))[0].co : "ST");
    const ms = sheetMonths(ui.sCo);
    if (!ui.sMonth) ui.sMonth = ms[0] || todayIso().slice(0, 7);
    const lines = J.sheetLines(data, ui.sCo, ui.sMonth);
    const blocks = sheetBlocks(ui.sCo, J.sheetKinds(data, ui.sCo, ui.sMonth));
    sheetRows = lines;
    sheetCols = [];
    blocks.forEach((b, bi) => { if (bi) sheetCols.push({ gap: true }); b.cols.forEach((c) => sheetCols.push({ ...c, block: b.kind })); });
    const R = Math.max(0, lines.length - 1), C = sheetCols.length - 1;
    ui.cur.r = Math.min(Math.max(0, ui.cur.r), R); ui.cur.c = Math.min(Math.max(0, ui.cur.c), C);
    if (sheetCols[ui.cur.c] && sheetCols[ui.cur.c].gap) ui.cur.c = Math.max(0, ui.cur.c - 1);
    const mon = xlMonth(ui.sMonth);
    const head1 = `<tr><th class="jx-rn" rowspan="2"></th>${blocks.map((b, bi) => `${bi ? '<th class="gap" rowspan="2"></th>' : ""}<th colspan="${b.cols.length}" class="jx-bt jx-${b.kind}">${esc(b.title)} ${mon}</th>`).join("")}</tr>`;
    const head2 = `<tr>${sheetCols.map((c) => (c.gap ? "" : `<th class="${c.edit ? "" : "cp"}">${esc(c.label)}</th>`)).join("")}</tr>`;
    const pay = payMarks(ui.sCo);
    const body = lines.map((l, r) => `<tr data-id="${esc(l.id)}"><th class="jx-rn${l.dels ? " is-lot" : ""}"${l.dels ? ' title="From a delivery in Lot update"' : ""}>${r + 1}</th>${sheetCols.map((c, ci) => c.gap ? '<td class="gap"></td>'
      : `<td data-r="${r}" data-c="${ci}" class="${[c.cls, c.edit ? "ed" : "cp", r === ui.cur.r && ci === ui.cur.c ? "cur" : "", typeof (c.block === "sale" ? l.amt : (costOf(l, c.block) || {}).amt) === "number" && c.cls.includes("amt") ? "typed" : ""].filter(Boolean).join(" ")}"${c.cls.includes("amt") && typeof (c.block === "sale" ? l.amt : (costOf(l, c.block) || {}).amt) === "number" ? ' title="Amount typed in the Excel (not Work × Rate)"' : ""}>${esc(c.get(l))}${c.block === "sale" && c.edit === noField(l) ? pay(l) : ""}${c.block === "sale" ? needMark(l, c.edit) : ""}</td>`).join("")}</tr>`).join("");
    const sums = sheetCols.map((c) => (c.gap ? '<td class="gap"></td>' : c.sum ? `<td class="num">${num(lines.reduce((n, l) => n + (Number(String(c.get(l)).replace(/,/g, "")) || 0), 0))}</td>` : "<td></td>")).join("");
    const t = J.totals(lines);
    const need = needing();
    box.innerHTML = `
      ${need.length ? `<div class="jb-needbar"><span><b>${plural(need.length, "line")}</b> from Lot update ${need.length === 1 ? "needs" : "need"} a bill number or a rate.</span><button type="button" class="btn btn-sm" id="jxNeed">Show ${need.length === 1 ? "it" : "next"}</button></div>` : ""}
      <div class="jb-bar jx-bar">
        ${coSeg("sco", ui.sCo, false)}
        <div class="jb-step" role="group" aria-label="Month">
          <button type="button" class="icon-btn" data-sstep="-1" aria-label="Month before">${ICON.left}</button>
          <input class="input" type="month" id="jbSMonth" value="${esc(ui.sMonth)}" aria-label="Month">
          <button type="button" class="icon-btn" data-sstep="1" aria-label="Month after">${ICON.right}</button>
        </div>
        ${ms.length ? `<label class="jb-sel jx-ms"><span class="sr-only">Months with rows</span><select class="input" id="jbSMonths" title="Months that have rows">${options(ms.map((m) => [m, J.fmtMonth(m)]), ms.includes(ui.sMonth) ? ui.sMonth : "", ms.includes(ui.sMonth) ? undefined : "Choose")}</select></label>` : ""}
        <span class="jb-bar-note jx-note"><b>${esc(J.CO_NAME[ui.sCo])}</b> · ${plural(lines.length, "row")} · sale ${rs(t.sale)} · purchase ${rs(t.cost)}</span>
        <span class="jx-acts">
          <button type="button" class="btn" id="jxAdd">${ICON.plus}Add row</button>
          <button type="button" class="btn" id="jxOpen"${lines.length ? "" : " disabled"}>Open row</button>
          <button type="button" class="btn jx-del" id="jxDel"${lines.length ? "" : " disabled"}>${ICON.x}Delete row</button>
        </span>
      </div>
      <div class="jx-wrap" id="jxWrap" tabindex="0" aria-label="Jobwork sheet"><table class="xl jx" id="jxTable">
        <thead>${head1}${head2}</thead>
        <tbody>${body || `<tr><td class="jx-none" colspan="${sheetCols.length + 1}">No rows in ${esc(J.CO_NAME[ui.sCo])} ${esc(J.fmtMonth(ui.sMonth))}. Press <b>Add row</b> to type the first bill line.</td></tr>`}</tbody>
        ${lines.length ? `<tfoot><tr><th class="jx-rn">Total</th>${sums}</tr></tfoot>` : ""}
      </table></div>`;
    fitSheetBox();
  }
  function fitSheetBox() {
    const w = $("#jxWrap"); if (!w) return;
    const top = w.getBoundingClientRect().top;
    w.style.maxHeight = Math.max(260, window.innerHeight - top - 46) + "px";
  }
  window.addEventListener("resize", () => { if (!$("#page-jobs").hidden && ui.tab === "sheet") fitSheetBox(); });
  const curTd = () => $(`#jxTable td[data-r="${ui.cur.r}"][data-c="${ui.cur.c}"]`);
  function moveCur(dr, dc) {
    if (!sheetRows.length) return;
    let r = Math.min(sheetRows.length - 1, Math.max(0, ui.cur.r + dr)), c = ui.cur.c + dc;
    while (sheetCols[c] && sheetCols[c].gap) c += dc || 1;
    c = Math.min(sheetCols.length - 1, Math.max(0, c));
    if (sheetCols[c].gap) c = ui.cur.c;
    setCur(r, c);
  }
  function setCur(r, c, scroll = true) {
    const old = curTd(); if (old) old.classList.remove("cur");
    ui.cur = { r, c };
    const td = curTd();
    if (td) { td.classList.add("cur"); if (scroll) td.scrollIntoView({ block: "nearest", inline: "nearest" }); }
  }
  let editing = null;
  function startEdit(first) {
    const col = sheetCols[ui.cur.c], l = sheetRows[ui.cur.r], td = curTd();
    if (!col || col.gap || !l || !td) return;
    if (!col.edit) {
      const where = col.block === "sale" ? "the cost block where it is typed" : "the PARTY SELLER block";
      toast(`"${col.label}" is copied (like the Excel formula). Change it in ${where}.`);
      return;
    }
    const list = col.edit === "party" ? "jbParties" : col.edit === "product" ? "jbProducts" : /\.worker$/.test(col.edit) ? "jxWorkers" : "";
    if (list === "jxWorkers") $("#jxWorkers").innerHTML = J.names(data, "worker", col.edit.split(".")[0]).map((v) => `<option value="${esc(v)}">`).join("");
    const val = first != null ? first : J.cellText(l, col.edit);
    td.classList.add("editing");
    td.innerHTML = `<input class="jx-in" value="${esc(val)}" aria-label="${esc(col.label)}"${list ? ` list="${list}"` : ""} autocomplete="off" spellcheck="false">`;
    const inp = td.firstElementChild;
    editing = { id: l.id, field: col.edit, inp, done: false };
    inp.focus();
    if (first != null) inp.setSelectionRange(inp.value.length, inp.value.length); else inp.select();
    inp.addEventListener("blur", () => { if (editing && editing.inp === inp && !editing.done) commit(0, 0); });
  }
  function commit(dr, dc) {
    if (!editing) return;
    const e = editing;
    e.done = true;
    const res = J.setCell(data, e.id, e.field, e.inp.value);
    editing = null;
    if (!res.ok) { toast(res.error, true); renderSheet(); startEdit(e.inp.value); return; }
    persist(); counts();
    renderSheet();
    if (dr || dc) moveCur(dr, dc);
    focusSheet();
  }
  function cancelEdit() { if (!editing) return; editing.done = true; editing = null; renderSheet(); focusSheet(); }
  const focusSheet = () => { const w = $("#jxWrap"); if (w) w.focus({ preventScroll: true }); };
  function addSheetRow() {
    const l = J.addRow(data, ui.sCo, ui.sMonth);
    if (!l) return;
    persist(); counts();
    renderSheet();
    const c = sheetCols.findIndex((x) => x.edit === "party");
    setCur(sheetRows.length - 1, c < 0 ? 0 : c);
    startEdit();
  }
  function deleteSheetRow() {
    const l = sheetRows[ui.cur.r];
    if (!l) return;
    const what = [l.party, l.dno && "D.No " + l.dno, l.bill && "bill " + l.bill].filter(Boolean).join(", ") || "this empty row";
    if (!confirm(`Delete row ${ui.cur.r + 1} (${what})? Its cost blocks go too.${l.dels ? "\n\nIt came from a delivery in Lot update. The delivery stays there." : ""}`)) return;
    J.removeLine(data, l.id); persist(); counts();
    renderSheet(); focusSheet();
    toast("Row deleted.");
  }
  function bindSheet() {
    const box = $("#jbSheet");
    box.addEventListener("click", (e) => {
      const t = e.target;
      const b = t.closest("[data-sco]"); if (b) { ui.sCo = b.dataset.sco; ui.sMonth = sheetMonths(ui.sCo)[0] || ui.sMonth; ui.cur = { r: 0, c: 0 }; renderSheet(); return; }
      const st = t.closest("[data-sstep]"); if (st) { ui.sMonth = shiftMonth(ui.sMonth, Number(st.dataset.sstep)); ui.cur = { r: 0, c: 0 }; renderSheet(); return; }
      if (t.closest("#jxAdd")) { addSheetRow(); return; }
      if (t.closest("#jxDel")) { deleteSheetRow(); return; }
      if (t.closest("#jxNeed")) { showNeed(); return; }
      if (t.closest("#jxOpen")) { const l = sheetRows[ui.cur.r]; if (l) openLine(l.id); return; }
      const td = t.closest("#jxTable td[data-r]");
      if (td && !td.classList.contains("editing")) { setCur(Number(td.dataset.r), Number(td.dataset.c), false); focusSheet(); }
    });
    // Paste into the cell under the cursor (first line, first column of what was copied), like Excel
    box.addEventListener("paste", (e) => {
      if (editing || !e.target.closest || !e.target.closest("#jxWrap")) return;
      const col = sheetCols[ui.cur.c], l = sheetRows[ui.cur.r];
      if (!col || !l) return;
      e.preventDefault();
      if (!col.edit) { toast(`"${col.label}" is copied (like the Excel formula); paste where it is typed.`); return; }
      const text = String((e.clipboardData && e.clipboardData.getData("text")) || "").split(/\r?\n/)[0].split("\t")[0];
      const res = J.setCell(data, l.id, col.edit, text);
      if (!res.ok) { toast(res.error, true); return; }
      persist(); counts(); renderSheet(); focusSheet();
    });
    box.addEventListener("dblclick", (e) => { const td = e.target.closest("#jxTable td[data-r]"); if (td && !td.classList.contains("editing")) { setCur(Number(td.dataset.r), Number(td.dataset.c), false); startEdit(); } });
    box.addEventListener("change", (e) => {
      if (e.target.id === "jbSMonth" && /^\d{4}-\d{2}$/.test(e.target.value)) { ui.sMonth = e.target.value; ui.cur = { r: 0, c: 0 }; renderSheet(); }
      if (e.target.id === "jbSMonths" && e.target.value) { ui.sMonth = e.target.value; ui.cur = { r: 0, c: 0 }; renderSheet(); }
    });
    box.addEventListener("keydown", (e) => {
      if (editing && e.target === editing.inp) {
        if (e.key === "Enter") { e.preventDefault(); commit(e.shiftKey ? -1 : 1, 0); }
        else if (e.key === "Tab") { e.preventDefault(); commit(0, e.shiftKey ? -1 : 1); }
        else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); cancelEdit(); }
        return;
      }
      if (!e.target.closest || !e.target.closest("#jxWrap")) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key;
      const mv = { ArrowDown: [1, 0], ArrowUp: [-1, 0], ArrowRight: [0, 1], ArrowLeft: [0, -1] }[k];
      if (mv) { e.preventDefault(); moveCur(mv[0], mv[1]); return; }
      if (k === "Tab") { e.preventDefault(); moveCur(0, e.shiftKey ? -1 : 1); return; }
      if (k === "Home") { e.preventDefault(); setCur(ui.cur.r, 0); return; }
      if (k === "End") { e.preventDefault(); setCur(ui.cur.r, sheetCols.length - 1); return; }
      if (k === "PageDown" || k === "PageUp") { e.preventDefault(); moveCur(k === "PageDown" ? 15 : -15, 0); return; }
      if (k === "Enter" || k === "F2") { e.preventDefault(); startEdit(); return; }
      if (k === "Delete" || k === "Backspace") {
        const col = sheetCols[ui.cur.c], l = sheetRows[ui.cur.r];
        if (!col || !col.edit || !l) return;
        e.preventDefault();
        const res = J.setCell(data, l.id, col.edit, "");
        if (!res.ok) { toast(res.error, true); return; }
        persist(); counts(); renderSheet(); focusSheet(); return;
      }
      if (k === "Insert") { e.preventDefault(); addSheetRow(); return; }
      if (k.length === 1 && sheetRows.length) { e.preventDefault(); startEdit(k); }
    });
  }

  // ---------------------------------------------------------------------------
  // Year dashboard (owner, 25 Dec 2026: "year wise, filter month wise"; then "make it dashboard like, Linear
  // insights, matching the theme"). One financial year (Apr–Mar): a ruled figure strip, the 12 months as one
  // sale / purchase chart (click a month to filter, click again for the whole year), purchase by kind
  // and parties (click to filter), each list with bars drawn to exact share. Ruled panels, no shadows.
  // ---------------------------------------------------------------------------
  /** ₹ in lakh / crore for chart axes and captions: 2,70,46,192 → "₹2.70 Cr", 64,36,285 → "₹64.4 L". */
  const shortRs = (n) => { const a = Math.abs(n), sg = n < 0 ? "−" : ""; return a >= 1e7 ? `${sg}₹${(a / 1e7).toFixed(2)} Cr` : a >= 1e5 ? `${sg}₹${(a / 1e5).toFixed(1)} L` : a >= 1e3 ? `${sg}₹${(a / 1e3).toFixed(1)} K` : `${sg}₹${num(Math.round(a))}`; };
  const share = (part, whole) => (whole > 0 ? `${Math.round((part / whole) * 100)}%` : "–");
  function renderYear() {
    const box = $("#jbYear");
    const fys = J.years(data);
    if (!fys.includes(ui.yFy)) ui.yFy = fys[0];
    const yms = Array.from({ length: 12 }, (_, k) => shiftMonth(`${ui.yFy}-04`, k));
    if (ui.yMonth && !yms.includes(ui.yMonth)) ui.yMonth = "";
    // Party, kind and jobworker filters (owner, 25 Dec 2026): a choice no longer in this year / company is dropped
    const ch = J.yearChoices(data, ui.yCo, ui.yFy);
    if (ui.yParty && !ch.parties.includes(ui.yParty)) ui.yParty = "";
    if (ui.yWorker && !ch.workers.includes(ui.yWorker)) ui.yWorker = "";
    if (ui.yKind && !ch.kinds.includes(ui.yKind)) ui.yKind = "";
    const f = { party: ui.yParty, kind: ui.yKind, worker: ui.yWorker };
    const s = J.yearSheet(data, ui.yCo, ui.yFy, ui.yMonth, f), t = s.total;
    const fi = fys.indexOf(ui.yFy);
    const workOnly = !!(ui.yKind || ui.yWorker); // purchase = only that work; sale = the bills that had it
    const who = ui.yCo ? J.CO_NAME[ui.yCo] : "All companies";
    const when = ui.yMonth ? J.fmtMonth(ui.yMonth) : `FY ${fyName(ui.yFy)}`;
    const tags = [ui.yParty, ui.yKind ? J.KIND_NAME[ui.yKind] : "", ui.yWorker].filter(Boolean);
    const anyF = ui.yMonth || ui.yCo || tags.length;

    // No charts or bars on the Dashboard (owner, 25 Dec 2026: "no visualization"): figures and tables only.

    // Party ledger (owner, 25 Dec 2026: "select a party → what each of the 5 firms sold, with design number and all
    // columns, like a ledger"). One block per firm that billed the party, oldest bill first, firm total, grand total.
    const ledger = ui.yParty ? (() => {
      const pay = payMarks();
      const blocks = J.COS.map((co) => ({ co, ls: s.lines.filter((l) => l.co === co) })).filter((b) => b.ls.length);
      const sum = (ls) => ls.reduce((a, l) => ({ work: a.work + l.work, plain: a.plain + l.plain, short: a.short + l.short, sale: a.sale + J.saleAmt(l) }), { work: 0, plain: 0, short: 0, sale: 0 });
      const zero = (n) => (n ? num(n) : '<span class="faint">–</span>');
      const row = (l) => `<tr class="jb-row" data-id="${esc(l.id)}" tabindex="0" title="Open this bill line">
          <td class="jb-date">${esc(J.dmy(l.date)) || esc(J.fmtMonth(l.month))}</td><td>${esc(l.bill) || '<span class="faint">–</span>'}${noField(l) === "bill" ? pay(l) : ""}</td><td>${esc(l.eb) || '<span class="faint">–</span>'}${noField(l) === "eb" ? pay(l) : ""}</td>
          <td><b>${esc(l.dno)}</b></td><td class="jb-dim">${esc(l.product)}</td>
          <td class="n">${num(l.work)}</td><td class="n">${zero(l.plain)}</td><td class="n">${zero(l.short)}</td>
          <td class="n">${l.rateText ? esc(l.rateText) : num(l.rate)}</td><td class="n"><b>${rs(J.saleAmt(l))}</b>${typeof l.amt === "number" ? "<small>typed</small>" : ""}</td></tr>`;
      const foot = (label, x, cls) => `<tr class="${cls}"><td colspan="5">${label}</td><td class="n">${num(x.work)}</td><td class="n">${num(x.plain)}</td><td class="n">${num(x.short)}</td><td></td><td class="n">${rs(x.sale)}</td></tr>`;
      const all = sum(s.lines);
      return `<section class="jy-panel jy-ledger" aria-label="Party ledger">
          <header class="jy-ph"><button type="button" class="quick-btn jy-back" id="jyBack" title="Back to all parties (Esc)">${ICON.left}Back</button><h3>Ledger · ${esc(ui.yParty)}</h3><span class="jy-hn">${plural(blocks.length, "firm")} · ${plural(s.lines.length, "bill line")} · click a line to open it</span></header>
          <div class="jy-tw jy-lw"><table class="jb-table jy-ltable">
            <thead><tr><th>Date</th><th>Bill No.</th><th>E.B.No</th><th>D. No.</th><th>Product</th><th class="n">Work</th><th class="n">Plain</th><th class="n">Short</th><th class="n">Rate</th><th class="n">Amount</th></tr></thead>
            ${blocks.map((b) => `<tbody class="jy-firm"><tr class="jy-fh"><th colspan="10">${coTag(b.co)} ${esc(J.CO_NAME[b.co])} <span>${plural(b.ls.length, "line")}</span></th></tr>
              ${b.ls.map(row).join("")}${foot(`Total ${esc(J.CO_NAME[b.co])}`, sum(b.ls), "jy-ft")}</tbody>`).join("")}
            <tfoot>${foot(blocks.length > 1 ? `All ${blocks.length} firms` : "Total", all, "jy-gt")}</tfoot>
          </table></div>
        </section>`;
    })() : "";

    // Parties, biggest sale first
    const LIMIT = 12;
    const shown = ui.yAll ? s.parties : s.parties.slice(0, LIMIT);
    const partyRows = shown.map((p, n) => `<tr class="jy-prow${p.party === ui.yParty ? " on" : ""}" data-pick-party="${esc(p.party)}" tabindex="0" aria-pressed="${p.party === ui.yParty}" title="${p.party === ui.yParty ? "Click again for all parties" : "Show only this party"}">
        <td class="jy-rank">${n + 1}</td>
        <td class="jy-party"><b>${esc(p.party)}</b></td>
        <td class="n">${num(p.lines)}</td><td class="n">${num(p.work)}</td>
        <td class="n"><b>${rs(p.sale)}</b></td></tr>`).join("");

    box.innerHTML = `
      <div class="jb-bar jy-bar">
        ${coSeg("yco", ui.yCo)}
        <div class="jb-step" role="group" aria-label="Financial year">
          <button type="button" class="icon-btn" data-ystep="-1" aria-label="Year before"${fys[fi + 1] ? "" : " disabled"}>${ICON.left}</button>
          <select class="input" id="jbYSel" aria-label="Financial year">${options(fys.map((y) => [String(y), `FY ${fyName(y)}`]), String(ui.yFy))}</select>
          <button type="button" class="icon-btn" data-ystep="1" aria-label="Year after"${fys[fi - 1] ? "" : " disabled"}>${ICON.right}</button>
        </div>
        <label class="jb-sel"><span>Month</span><select class="input" id="jbYMonth">${options(yms.map((m) => [m, J.fmtMonth(m)]), ui.yMonth, "Whole year")}</select></label>
        <label class="jb-sel jy-fsel"><span>Party</span><select class="input" id="jbYParty">${options(ch.parties.map((v) => [v, v]), ui.yParty, "All parties")}</select></label>
        <label class="jb-sel jy-fsel"><span>Jobworker</span><select class="input" id="jbYWorker">${options(ch.workers.map((v) => [v, v]), ui.yWorker, "All jobworkers")}</select></label>
        <label class="jb-sel"><span>Work</span><select class="input" id="jbYKind">${options(ch.kinds.map((k) => [k, J.KIND_NAME[k]]), ui.yKind, "All work")}</select></label>
        ${anyF ? `<button type="button" class="quick-btn" id="jyClear">Clear filters</button>` : ""}
      </div>
      <h2 class="jy-title">${esc(who)}${tags.map((x) => ` <b class="jy-tag">${esc(x)}</b>`).join("")} <span>${esc(when)}</span></h2>
      ${!t.lines ? `<div class="jb-empty small"><h2>No bill lines</h2><p>Nothing matches in ${esc(when)}. Choose another year or month, or press Clear filters.</p></div>` : `
      <section class="jb-ledger jy-kpis" aria-label="Totals"><div class="jb-figs" style="--n:3">
        <div class="jb-fig lead"><span>Sale</span><b>${rs(t.sale)}</b><small>${workOnly ? "of the bills with this work" : shortRs(t.sale)}</small></div>
        <div class="jb-fig"><span>Purchase${workOnly ? ` <em class="jy-of">${esc(tags.slice(ui.yParty ? 1 : 0).join(" · "))}</em>` : ""}</span><b>${rs(t.cost)}</b><small>${shortRs(t.cost)} · ${share(t.cost, t.sale)} of sale</small></div>
        <div class="jb-fig"><span>Pieces billed</span><b>${num(t.work)}</b><small>${num(t.plain)} plain · ${num(t.short)} short</small></div>
      </div></section>
      ${ledger}
      <div class="jy-grid one">
        <section class="jy-panel" aria-label="Parties">
          <header class="jy-ph"><h3>Parties</h3><span class="jy-hn">${plural(s.parties.length, "party", "parties")}, biggest sale first · click to filter</span></header>
          <div class="jy-tw"><table class="jb-table jy-table">
            <thead><tr><th class="jy-rank">#</th><th>Party</th><th class="n">Lines</th><th class="n">Pieces</th><th class="n">Sale</th></tr></thead>
            <tbody>${partyRows}</tbody>
            <tfoot><tr><td></td><td>${s.parties.length > LIMIT ? `<button type="button" class="quick-btn" id="jyAll">${ui.yAll ? `Show top ${LIMIT}` : `Show all ${num(s.parties.length)} parties`}</button>` : "Total"}</td><td class="n">${num(t.lines)}</td><td class="n">${num(t.work)}</td><td class="n">${rs(t.sale)}</td></tr></tfoot>
          </table></div>
        </section>
      </div>`}`;
  }

  // ---------------------------------------------------------------------------
  // Bill line dialog (new / change)
  // ---------------------------------------------------------------------------
  function costRow(c, i, work) {
    return `<tr data-ci="${i}" data-paid="${c.paid ? 1 : 0}">
      <td><select class="input" data-c="kind" aria-label="Cost ${i + 1}: what for">${options(J.KINDS.map((k) => [k, J.KIND_NAME[k]]), c.kind)}</select></td>
      <td><input class="input up" data-c="worker" list="jbWorkerList" value="${esc(c.worker)}" placeholder="Who did it" aria-label="Cost ${i + 1}: who did it" autocomplete="off"></td>
      <td><input class="input up" data-c="challan" value="${esc(c.challan)}" placeholder="–" aria-label="Cost ${i + 1}: challan or bill no"></td>
      <td><input class="input n" data-c="work" inputmode="numeric" value="${esc(c.work ?? "")}" placeholder="${esc(work || "")}" aria-label="Cost ${i + 1}: work pieces (empty = billed pieces)"></td>
      <td><input class="input n" data-c="rate" inputmode="decimal" value="${esc(c.rate ?? "")}" placeholder="0" aria-label="Cost ${i + 1}: rate"></td>
      <td><input class="input n" data-c="amount" inputmode="decimal" value="${esc(c.amount ?? "")}" placeholder="auto" aria-label="Cost ${i + 1}: amount (empty = work × rate)"></td>
      <td><button type="button" class="icon-btn" data-cdel="${i}" aria-label="Remove cost ${i + 1}">${ICON.x}</button></td></tr>`;
  }
  function openLine(id, preset) {
    const l = id ? data.lines.find((x) => x.id === id) : null;
    if (id && !l) return toast("That bill line is no longer in the list.", true);
    ui.edit = l ? l.id : "";
    const co = l ? l.co : (preset && preset.co) || (ui.tab === "sheet" && ui.sCo) || "MC";
    const v = l ? { ...l, rate: l.rateText ? l.rateText.replace(/ /g, "") : l.rate, amount: typeof l.amt === "number" ? l.amt : "",
      costs: l.costs.map((c) => ({ ...c, rate: c.rateText ? c.rateText.replace(/ /g, "") : c.rate, amount: typeof c.amt === "number" ? c.amt : "" })) }
      : { co, date: todayIso(), party: "", from: "", dno: "", product: "SAREE (JOB)", bill: "", eb: "", plain: "", short: "", work: "", rate: "", amount: "", note: "",
        costs: J.DEFAULT_KINDS[co].map((k) => ({ kind: k, worker: "", challan: "", work: "", rate: "", amount: "", paid: false })), ...(preset || {}) };
    $("#jbDlgForm").innerHTML = `
      <div class="jb-dlg-head"><h2 id="jbDlgTitle">${l ? `${esc(l.party)} <span>D. No. ${esc(l.dno)}</span>` : "New bill line"}</h2>
        ${l && l.src === "xl" ? `<span class="jb-src">From the ${esc(l.co)} Excel book · ${esc(J.fmtMonth(l.month))}</span>` : ""}
        <button type="button" class="icon-btn" data-jdlg-close aria-label="Close">${ICON.x}</button></div>
      <div class="jb-dlg-body">
        <fieldset class="jb-fs"><legend>Bill</legend>
          <div class="jb-row4">
            <div class="field jb-span2"><span class="field-label" id="jbCoLbl">Company that bills</span>${coSeg("eco", v.co, false, "Company that bills")}</div>
            <label class="field"><span class="field-label">Delivery date</span><input class="input" id="jeDate" value="${esc(J.dmy(v.date))}" placeholder="DDMMYY" inputmode="numeric" maxlength="10" autocomplete="off"></label>
            <label class="field"><span class="field-label">Bill No.</span><input class="input up" id="jeBill" value="${esc(v.bill)}" placeholder="${l ? "–" : esc(J.nextBill(data, v.co, v.date))}"></label>
          </div>
          <div class="jb-row4">
            <label class="field jb-span2"><span class="field-label">Party</span><input class="input up" id="jeParty" list="jbParties" value="${esc(v.party)}" autocomplete="off"></label>
            <label class="field"><span class="field-label">D. No.</span><input class="input up" id="jeDno" value="${esc(v.dno)}"></label>
            <label class="field"><span class="field-label">E.B.No <span class="opt">"-A" bill</span></span><input class="input up" id="jeEb" value="${esc(v.eb)}" placeholder="e.g. 10-A"></label>
          </div>
          <div class="jb-row4">
            <label class="field jb-span2"><span class="field-label">Product</span><input class="input up" id="jeProduct" list="jbProducts" value="${esc(v.product)}"></label>
            <label class="field jb-span2"><span class="field-label">Lot came in under</span><select class="input" id="jeFrom">${options(J.COS.map((c) => [c, `${c} · ${J.CO_NAME[c]}`]), v.from, "The same company")}</select></label>
          </div>
        </fieldset>
        <fieldset class="jb-fs"><legend>Pieces and rate</legend>
          <div class="jb-pcs">
            <label class="field"><span class="field-label">Work <span class="opt">billed</span></span><input class="input n big" id="jeWork" inputmode="numeric" value="${esc(v.work)}"></label>
            <label class="field"><span class="field-label">Plain</span><input class="input n" id="jePlain" inputmode="numeric" value="${esc(v.plain || "")}" placeholder="0"></label>
            <label class="field"><span class="field-label">Short</span><input class="input n" id="jeShort" inputmode="numeric" value="${esc(v.short || "")}" placeholder="0"></label>
            <label class="field"><span class="field-label">Rate <span class="opt">a piece</span></span><input class="input n big" id="jeRate" inputmode="decimal" value="${esc(v.rate || "")}" placeholder="1880 or 350+1530"></label>
            <label class="field"><span class="field-label">Amount <span class="opt">empty = work × rate</span></span><input class="input n" id="jeAmount" inputmode="decimal" value="${esc(v.amount)}" placeholder="auto"></label>
          </div>
        </fieldset>
        <fieldset class="jb-fs"><legend>Purchase for these pieces</legend>
          <table class="jb-ctable"><thead><tr><th>For</th><th>Who</th><th>Challan</th><th class="n">Work</th><th class="n">Rate</th><th class="n">Amount</th><th><span class="sr-only">Remove</span></th></tr></thead>
            <tbody id="jeCosts">${v.costs.map((c, i) => costRow(c, i, v.work)).join("")}</tbody></table>
          <button type="button" class="btn jb-add" id="jeAddCost">${ICON.plus}Add purchase</button>
        </fieldset>
        <label class="field"><span class="field-label">Note <span class="opt">optional</span></span><input class="input" id="jeNote" value="${esc(v.note)}" maxlength="300"></label>
        <p class="lt-err" id="jeErr" role="alert" hidden></p>
      </div>
      <div class="jb-receipt" id="jeLive" aria-live="polite"></div>
      <div class="jb-dlg-foot">
        ${l ? `<button type="button" class="btn btn-danger" id="jeDelete">Delete</button>` : ""}
        <span class="lt-dlg-gap"></span>
        <button type="button" class="btn" data-jdlg-close>Cancel</button>
        <button type="submit" class="btn btn-primary">${l ? "Save changes" : "Add bill line"}</button>
      </div>`;
    fillWorkers();
    live();
    const dlg = $("#jbDlg");
    if (!dlg.open) dlg.showModal();
    setTimeout(() => (l ? $("#jeWork") : $("#jeParty")).focus(), 30);
  }
  const formCo = () => { const b = $('#jbDlgForm [data-eco][aria-checked="true"]'); return b ? b.dataset.eco : ""; };
  function readCosts() {
    return $$("#jeCosts tr").map((tr) => {
      const g = (k) => $(`[data-c="${k}"]`, tr);
      return { kind: g("kind").value, worker: g("worker").value, challan: g("challan").value, work: g("work").value, rate: g("rate").value, amount: g("amount").value, paid: tr.dataset.paid === "1" };
    });
  }
  /** The delivery date typed in the form (DDMMYY) as a stored date; "" when it is empty or not a date. */
  const formDate = () => J.parseDay($("#jeDate").value, todayIso().slice(0, 7)) || "";
  function readForm() {
    return { id: ui.edit || undefined, co: formCo(), date: formDate(), bill: $("#jeBill").value, eb: $("#jeEb").value, party: $("#jeParty").value, from: $("#jeFrom").value,
      dno: $("#jeDno").value, product: $("#jeProduct").value, work: $("#jeWork").value, plain: $("#jePlain").value, short: $("#jeShort").value,
      rate: $("#jeRate").value, amount: $("#jeAmount").value, note: $("#jeNote").value, costs: readCosts() };
  }
  function fillWorkers() { $("#jbWorkerList").innerHTML = J.names(data, "worker").map((v) => `<option value="${esc(v)}">`).join(""); }
  /** The receipt under the form: sale and purchase (what Save will store). */
  function live() {
    const f = readForm();
    const r = J.checkLine({ ...f, co: f.co || "ST", date: f.date || todayIso(), party: f.party || "X", dno: f.dno || "X" });
    const el = $("#jeLive");
    $$("#jeCosts tr").forEach((tr) => { $('[data-c="work"]', tr).placeholder = f.work || ""; });
    if (!r.ok) { el.innerHTML = `<span class="jb-r-wait">Type the pieces and the rate: sale and purchase show here.</span>`; return; }
    const s = J.saleAmt(r.line), c = J.costsAmt(r.line);
    el.innerHTML = `<span class="jb-r lead"><small>Sale</small><b>${rs(s)}</b></span>
      <span class="jb-r"><small>Purchase</small><b>${rs(c)}</b></span>`;
  }
  function saveForm() {
    const f = readForm();
    if (!f.bill && !ui.edit) f.bill = $("#jeBill").placeholder || "";
    const res = J.saveLine(data, f);
    const err = $("#jeErr");
    if (!res.ok) {
      err.hidden = false; err.textContent = res.error;
      const map = { co: "#jbDlgForm [data-eco]", date: "#jeDate", party: "#jeParty", dno: "#jeDno", work: "#jeWork", plain: "#jePlain", short: "#jeShort", rate: "#jeRate", amount: "#jeAmount" };
      const m = /^cost(\d+)$/.exec(res.field || "");
      const el = m ? $(`#jeCosts tr:nth-child(${Number(m[1]) + 1}) [data-c="worker"]`) : $(map[res.field] || "#jeParty");
      if (el) el.focus();
      return;
    }
    persist();
    $("#jbDlg").close();
    toast(`${ui.edit ? "Saved" : "Added"}: ${res.line.party} · ${res.line.dno} · sale ${rs(J.saleAmt(res.line))}, purchase ${rs(J.costsAmt(res.line))}.`);
    render();
  }

  // ---------------------------------------------------------------------------
  // Import the Excel books (one or all five at once)
  // ---------------------------------------------------------------------------
  async function readFiles(files) {
    if (!window.XLSX) return toast("The Excel library did not load. Check the internet connection and reload the page.", true);
    const got = [];
    for (const f of files) {
      const co = J.coFromFile(f.name);
      try {
        const wb = window.XLSX.read(await f.arrayBuffer(), { type: "array", cellFormula: true });
        got.push({ file: f.name, ...J.parseBook(wb, window.XLSX, co) });
      } catch (e) { got.push({ file: f.name, ok: false, error: "This file could not be opened. Choose a Jobwork Excel book (.xlsx)." }); }
    }
    showImport(got);
  }
  function showImport(got) {
    const ok = got.filter((g) => g.ok);
    const have = (g) => data.lines.filter((l) => l.src === "xl" && l.co === g.co && g.info.months.includes(l.month)).length;
    const n = ok.reduce((s, g) => s + g.lines.length, 0);
    $("#jbImpBody").innerHTML = `
      <div class="jb-dlg-head"><h2 id="jbImpTitle">${ok.length ? `${plural(n, "bill line")} read` : "Nothing to import"}</h2>
        <button type="button" class="icon-btn" data-jimp-close aria-label="Close">${ICON.x}</button></div>
      <div class="jb-dlg-body">
        <table class="jb-table"><thead><tr><th>Book</th><th class="n">Lines</th><th>Months</th><th class="n">Sale</th><th class="n">Purchase</th></tr></thead>
        <tbody>${got.map((g) => g.ok ? `<tr><td>${coTag(g.co)} <b>${esc(g.file)}</b>${have(g) ? `<small>Replaces ${plural(have(g), "line")} read before</small>` : ""}</td><td class="n">${num(g.lines.length)}</td><td class="jb-dim">${esc(g.info.months.length > 2 ? `${J.fmtMonth(g.info.months[0])} – ${J.fmtMonth(g.info.months[g.info.months.length - 1])}` : g.info.months.map(J.fmtMonth).join(", "))}</td><td class="n">${rs(g.info.sale)}</td><td class="n">${rs(g.info.cost)}</td></tr>`
          : `<tr class="bad"><td colspan="5"><b>${esc(g.file)}</b><small>${esc(g.error)}</small></td></tr>`).join("")}</tbody></table>
        ${ok.some((g) => g.info.typed.length) ? `<details class="jb-typed"><summary>${plural(ok.reduce((s, g) => s + g.info.typed.length, 0), "amount")} typed by hand in the Excel, kept as typed</summary><ul>${ok.flatMap((g) => g.info.typed.map((t) => `<li>${g.co} ${esc(t)}</li>`)).join("")}</ul></details>` : ""}
        <p class="jb-foot">Lines typed in the app stay. A book read again replaces its own lines, so nothing is counted twice.</p>
      </div>
      <div class="jb-dlg-foot"><span class="lt-dlg-gap"></span><button type="button" class="btn" data-jimp-close>Cancel</button>${ok.length ? `<button type="button" class="btn btn-primary" id="jbImpGo">Import ${plural(ok.length, "book")}</button>` : ""}</div>`;
    const dlg = $("#jbImpDlg");
    if (!dlg.open) dlg.showModal();
    const go = $("#jbImpGo");
    if (go) go.addEventListener("click", () => {
      let added = 0, replaced = 0, joined = 0;
      const lots = B() && window.Lots ? window.Lots.load().lots : []; // their deliveries are not billed twice
      for (const g of ok) { const r = lots.length ? B().applyBook(J, data, lots, g, g.file) : J.applyBook(data, g, g.file); added += r.added; replaced += r.replaced; joined += r.joined || 0; }
      persist();
      dlg.close();
      toast(`Imported ${plural(added, "bill line")}${replaced ? ` (${num(replaced)} read before were replaced)` : ""}.${joined ? ` ${plural(joined, "delivery", "deliveries")} of Lot update joined to their bills, not added twice.` : ""}`);
      ui.sCo = ok.length ? ok[0].co : ui.sCo; ui.sMonth = ""; ui.cur = { r: 0, c: 0 };
      if (location.hash !== "#jobs/sheet") location.hash = "#jobs/sheet"; else { ui.tab = "sheet"; render(); }
    });
  }

  // ---------------------------------------------------------------------------
  // Clicks and keys
  // ---------------------------------------------------------------------------
  const KEY_HINT = {
    sheet: "Type or <kbd>Enter</kbd> edits a cell · <kbd>Enter</kbd> saves and goes down · <kbd>Tab</kbd> right · <kbd>Esc</kbd> cancels · <kbd>Delete</kbd> clears · <kbd>Insert</kbd> new row · grey cells are copied",
    year: "<kbd>←</kbd><kbd>→</kbd> year · click a party to filter · a party shows its ledger, <kbd>Esc</kbd> back · <kbd>Enter</kbd> opens a ledger line · <kbd>N</kbd> new bill line · <kbd>1</kbd>–<kbd>2</kbd> pages",
  };
  function bind() {
    const page = $("#page-jobs");
    document.addEventListener("click", (e) => {
      if (e.target.closest("[data-jb-import]")) { $("#jbFile").value = ""; $("#jbFile").click(); return; }
      if (e.target.closest("[data-jb-new]")) { openLine("", ui.tab === "year" && ui.yCo ? { co: ui.yCo } : null); return; }
    });
    $("#jbFile").addEventListener("change", (e) => { const fs = [...(e.target.files || [])]; if (fs.length) readFiles(fs); });
    const refocus = (sel) => { const n = $("#jbYear " + sel); if (n) n.focus({ preventScroll: true }); };
    /** Back from a party's ledger (owner, 26 Dec 2026): all parties again, at the place the party was picked. */
    const ledgerBack = () => {
      const b = ui.yBack; ui.yBack = null; ui.yParty = ""; ui.yAll = false; renderYear();
      window.scrollTo(0, b ? b.y : 0);
      const n = b && $("#jbYear " + b.sel); if (n) n.focus({ preventScroll: true });
    };
    const stepYear = (d) => { const ys = J.years(data), i = ys.indexOf(ui.yFy) - d; if (ys[i]) { ui.yFy = ys[i]; ui.yMonth = ""; renderYear(); } };
    page.addEventListener("click", (e) => {
      const t = e.target;
      const m = t.closest("[data-yco]"); if (m) { ui.yCo = m.dataset.yco; ui.yAll = false; renderYear(); return; }
      const pm = t.closest("[data-pick-month]"); if (pm) { ui.yMonth = ui.yMonth === pm.dataset.pickMonth ? "" : pm.dataset.pickMonth; ui.yAll = false; renderYear(); refocus(`[data-pick-month="${pm.dataset.pickMonth}"]`); return; }
      const pk = t.closest("[data-pick-kind]"); if (pk) { ui.yKind = ui.yKind === pk.dataset.pickKind ? "" : pk.dataset.pickKind; ui.yAll = false; renderYear(); refocus(`[data-pick-kind="${pk.dataset.pickKind}"]`); return; }
      const pp = t.closest("[data-pick-party]"); if (pp) { const v = pp.dataset.pickParty; if (ui.yParty !== v) ui.yBack = { y: window.scrollY, sel: `[data-pick-party="${CSS.escape(v)}"]` }; ui.yParty = ui.yParty === v ? "" : v; ui.yAll = false; renderYear(); refocus(`[data-pick-party="${CSS.escape(v)}"]`); const lg = $("#jbYear .jy-ledger"); if (lg) lg.scrollIntoView({ block: "start" }); return; } // jump up to the ledger; Back returns here
      if (t.closest("#jyClear")) { ui.yMonth = ""; ui.yCo = ""; ui.yParty = ""; ui.yKind = ""; ui.yWorker = ""; ui.yAll = false; renderYear(); return; }
      if (t.closest("#jyBack")) { ledgerBack(); return; }
      if (t.closest("#jyAll")) { ui.yAll = !ui.yAll; renderYear(); refocus("#jyAll"); return; }
      const st = t.closest("[data-ystep]"); if (st) { stepYear(Number(st.dataset.ystep)); return; }
      const row = t.closest("tr.jb-row[data-id]"); if (row) openLine(row.dataset.id);
    });
    page.addEventListener("change", (e) => {
      const t = e.target;
      if (t.id === "jbYSel") { ui.yFy = Number(t.value); ui.yMonth = ""; ui.yAll = false; renderYear(); }
      if (t.id === "jbYMonth") { ui.yMonth = t.value; ui.yAll = false; renderYear(); }
      if (t.id === "jbYParty") { if (t.value && !ui.yParty) ui.yBack = { y: window.scrollY, sel: "#jbYParty" }; ui.yParty = t.value; ui.yAll = false; renderYear(); refocus("#jbYParty"); }
      if (t.id === "jbYWorker") { ui.yWorker = t.value; ui.yAll = false; renderYear(); refocus("#jbYWorker"); }
      if (t.id === "jbYKind") { ui.yKind = t.value; ui.yAll = false; renderYear(); refocus("#jbYKind"); }
    });
    page.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      const row = e.target.closest && e.target.closest("tr.jb-row[data-id], tr[data-pick-party]");
      if (!row || e.key === " ") return;
      e.preventDefault();
      if (row.dataset.id) openLine(row.dataset.id); else row.click(); // a party row filters like a click
    });
    // Page keys (nothing typed, no box open): 1–2 pages, N new line, ← → year, ↑ ↓ rows
    document.addEventListener("keydown", (e) => {
      if ($("#page-jobs").hidden || e.ctrlKey || e.metaKey || e.altKey || e.repeat || document.documentElement.classList.contains("picking")) return;
      const tg = e.target;
      if (document.querySelector("dialog[open]") || (tg && tg.closest && tg.closest("input, textarea, select, [contenteditable='true']"))) return;
      if (tg && tg.closest && tg.closest("#jxWrap")) return; // the sheet takes its own keys (typing edits a cell)
      const d = /^[1-2]$/.test(e.key) ? Number(e.key) : /^(Digit|Numpad)[1-2]$/.test(e.code || "") ? Number(e.code.slice(-1)) : 0;
      if (d) { e.preventDefault(); location.hash = "#jobs/" + TAB_KEYS[d - 1]; return; }
      if (e.key === "n" || e.key === "N") { e.preventDefault(); openLine("", ui.tab === "year" && ui.yCo ? { co: ui.yCo } : null); return; }
      if (ui.tab === "year" && e.key === "Escape" && ui.yParty) { e.preventDefault(); ledgerBack(); return; }
      if (ui.tab === "year" && (e.key === "ArrowLeft" || e.key === "ArrowRight")) { e.preventDefault(); stepYear(e.key === "ArrowLeft" ? -1 : 1); return; }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        const rows = $$(`#page-jobs .lt-panel:not([hidden]) tr.jb-row, #page-jobs .lt-panel:not([hidden]) tr[data-pick-month]`);
        if (!rows.length) return;
        e.preventDefault();
        const i = rows.indexOf(tg && tg.closest ? tg.closest("tr") : null);
        const n = rows[i < 0 ? 0 : Math.max(0, Math.min(rows.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)))];
        n.focus();
      }
    });

    // Bill line dialog
    const dlg = $("#jbDlg");
    dlg.addEventListener("click", (e) => {
      const t = e.target;
      if (t === dlg || t.closest("[data-jdlg-close]")) { dlg.close(); return; }
      const co = t.closest("[data-eco]");
      if (co) {
        $$("#jbDlgForm [data-eco]").forEach((b) => b.setAttribute("aria-checked", String(b === co)));
        if (!ui.edit) {
          $("#jeBill").placeholder = J.nextBill(data, co.dataset.eco, formDate());
          const cs = readCosts();
          if (!cs.some((c) => c.worker || c.rate)) $("#jeCosts").innerHTML = J.DEFAULT_KINDS[co.dataset.eco].map((k, i) => costRow({ kind: k }, i, $("#jeWork").value)).join("");
        }
        live(); return;
      }
      if (t.closest("#jeAddCost")) {
        const cs = readCosts();
        if (cs.length >= J.MAX_COSTS) return toast(`${J.MAX_COSTS} cost lines at most.`, true);
        cs.push({ kind: "job" });
        $("#jeCosts").innerHTML = cs.map((c, i) => costRow(c, i, $("#jeWork").value)).join("");
        $(`#jeCosts tr:last-child [data-c="kind"]`).focus(); live(); return;
      }
      const cd = t.closest("[data-cdel]");
      if (cd) { const cs = readCosts(); cs.splice(Number(cd.dataset.cdel), 1); $("#jeCosts").innerHTML = cs.map((c, i) => costRow(c, i, $("#jeWork").value)).join(""); live(); return; }
      if (t.closest("#jeDelete")) {
        const l = data.lines.find((x) => x.id === ui.edit);
        if (!l || !confirm(`Delete this bill line?\n\n${l.co} · ${l.party} · D.No ${l.dno} · ${J.dmy(l.date)} · sale ${rs(J.saleAmt(l))}${l.dels ? "\n\nIt came from a delivery in Lot update. The delivery stays there." : ""}\n\nThis cannot be undone.`)) return;
        J.removeLine(data, ui.edit); persist(); dlg.close(); toast("Bill line deleted."); render();
      }
    });
    $("#jbDlgForm").addEventListener("input", live);
    $("#jbDlgForm").addEventListener("change", (e) => { if (e.target.id === "jeDate") {
        const iso = formDate();
        if (iso) e.target.value = J.dmy(iso); // 281226 becomes 28-12-26, so it can be checked
        if (!ui.edit) $("#jeBill").placeholder = J.nextBill(data, formCo(), iso || todayIso());
      }
      live(); });
    $("#jbDlgForm").addEventListener("submit", (e) => { e.preventDefault(); saveForm(); });
    $("#jbImpDlg").addEventListener("click", (e) => { if (e.target === e.currentTarget || e.target.closest("[data-jimp-close]")) $("#jbImpDlg").close(); });
    dlg.addEventListener("close", () => { const id = ui.edit; ui.edit = null; if (id) { const tr = $(`#page-jobs tr[data-id="${id}"]`); if (tr) tr.focus({ preventScroll: true }); } });
    window.addEventListener("storage", (e) => { if (e.key === J.KEY && !$("#page-jobs").hidden && !dlg.open) render(); });
  }

  /** For Download backup / Restore backup. */
  function backupData() { return J.load(); }
  function restoreData(d) { data = J.ensureShape(JSON.parse(JSON.stringify(d))); persist(); }

  bind();
  bindSheet();
  counts();
  window.JobsUI = {
    tab: () => ui.tab,
    show(t) {
      if (t === "month") t = "year"; // old #jobs/month links open the Year page; #jobs/workers was removed (owner, 25 Dec 2026)
      if (t === "bills") { t = "sheet"; if (location.hash === "#jobs/bills") history.replaceState(null, "", "#jobs/sheet"); } // Bills page removed (owner, 26 Dec 2026)
      ui.tab = TABS[t] ? t : ui.tab; render();
      setTimeout(() => { if (document.querySelector("dialog[open]")) return; if (ui.tab === "sheet") { focusSheet(); return; } const r = $("#page-jobs .lt-panel:not([hidden]) tr.jb-row"); if (r) r.focus({ preventScroll: true }); }, 0);
    },
    render, backupData, restoreData,
    /** Lot update changes the bill lines of its deliveries here (js/lots-ui.js): fn(J, data), then saved and drawn. */
    edit(fn) { data = J.load(); const r = fn(J, data); store(); counts(); if (!$("#page-jobs").hidden) render(); return r; },
    /** Open one bill line, or one party's ledger on the Dashboard (from Find, js/search-ui.js). */
    openLine(id) { data = J.load(); openLine(id); },
    party(name) {
      data = J.load();
      const last = data.lines.filter((l) => l.party === name).map((l) => J.fyOf(l.month)).sort((a, b) => b - a)[0];
      ui.tab = "year"; ui.yFy = last || ui.yFy; ui.yCo = ""; ui.yMonth = ""; ui.yKind = ""; ui.yWorker = ""; ui.yAll = false; ui.yBack = null; ui.yParty = name;
      render(); window.scrollTo(0, 0);
    },
  };
})();
