/* EmbOS — Lot update pages (owner, 13 Dec 2026): Lot register · New lot · Waiting · Month sheet.
   Logic and checks are in lots.js; this file only draws the pages and handles clicks and keys. */
(function () {
  "use strict";
  const Lots = window.Lots;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const num = (n) => Number(n || 0).toLocaleString("en-IN");
  const plural = (n, w, many) => `${num(n)} ${n === 1 ? w : many || w + "s"}`;
  const ICON = {
    plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/><path d="M12 5v14"/></svg>',
    x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>',
    send: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>',
    search: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m21 21-4.34-4.34"/><circle cx="11" cy="11" r="8"/></svg>',
    left: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>',
    right: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>',
    up: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12"/><path d="m17 8-5-5-5 5"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/></svg>',
    down: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/></svg>',
    check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>',
    edit: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
    note: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.4 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7.4"/><path d="M2 6h4"/><path d="M2 10h4"/><path d="M2 14h4"/><path d="M2 18h4"/><path d="M21.378 5.626a1 1 0 1 0-3.004-3.004l-5.01 5.012a2 2 0 0 0-.506.854l-.837 2.87a.5.5 0 0 0 .62.62l2.87-.837a2 2 0 0 0 .854-.506z"/></svg>',
  };

  let data = Lots.load();
  const persist = () => { if (!Lots.save(data)) toast("Could not save in this browser. Changes will be lost on reload.", true); };
  const TABS = {
    list: ["Lot register", "Every lot that came in, the khata it goes to and the day it goes to the machine."],
    new: ["New lot", "Type the party and party challan number once, then one line for each design in the lot."],
    wait: ["Waiting", "Lots that have not gone to the machine yet. Oldest first, so nothing is forgotten."],
    del: ["Delivery", "Lots on program to send back to the party, and lots already delivered."],
    sum: ["Month sheet", "Every lot of the month, the same columns as the Excel sheet. A lot shows in the month it went to the machine."],
  };
  const blankLine = () => ({ dno: "", pcs: "", rate: "", typed: false, khata: "", prog: "", note: "" });
  const ui = {
    tab: "list",
    q: "", status: "all", month: "", khata: "", company: "", limit: 300,   // register filters
    head: { date: todayIso(), party: "", po: "", lotIn: "", company: "" }, companyTouched: false,
    lines: [blankLine(), blankLine(), blankLine(), blankLine()],          // New lot draft
    pick: new Set(), bulkKhata: "", bulkDate: todayIso(),                 // Waiting page
    sumFy: "", sumMonth: null,                                             // Month sheet (sumMonth "" = whole year)
    edit: null, imp: null,
    delView: "todo", delQ: "", deliver: null,                              // Delivery page
    tc: null,                                                              // thread card part of the Program box
  };

  let toastTimer;
  function toast(msg, isError) {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.toggle("error", !!isError);
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (t.hidden = true), 4200);
  }

  // ---------------------------------------------------------------------------
  // Shared bits
  // ---------------------------------------------------------------------------
  // Thread cards (owner, 13 Dec 2026): a lot's D. No. is the design number of its thread card.
  const Cards = window.Cards;
  const cardsData = () => (Cards ? Cards.load() : null);
  /** "No thread card" next to a D. No. that is not in Thread cards yet (cd = Cards.load(), once per table). */
  const tcBadge = (l, cd) => (cd && l.dno && !Cards.get(cd, l.dno) ? `<span class="lt-notc" title="Design ${esc(l.dno)} is not in Thread cards yet. Add it from Program."><svg class="ph" viewBox="0 0 256 256" aria-hidden="true"><use href="#ph-yarn"/></svg><span class="sr-only">No thread card</span></span>` : "");
  const statusChip = (l) => {
    const st = Lots.status(l);
    if (st === "closed") return `<span class="lt-chip lt-closed">${esc(Lots.DONE[l.done])}</span>`;
    if (st === "delivered") return `<span class="lt-chip lt-delivered">${ICON.check}Delivered</span>`;
    if (st === "program") {
      const sent = Lots.deliveredPcs(l);
      return sent ? `<span class="lt-chip lt-part">Part delivered · ${num(sent)}${typeof l.pcs === "number" ? "/" + num(l.pcs) : ""}</span>` : `<span class="lt-chip lt-prog">${ICON.check}On program</span>`;
    }
    const d = Lots.daysWaited(l, todayIso());
    return `<span class="lt-chip lt-wait ${ageClass(d)}">Waiting · ${d === 0 ? "today" : plural(d, "day")}</span>`;
  };
  const ageClass = (d) => (d >= 7 ? "age-old" : d >= 3 ? "age-mid" : "age-new");
  const coLine = (l) => (l.lotIn && l.lotIn !== l.company ? `${esc(l.lotIn)} <span aria-label="worked by">›</span> ${esc(l.company)}` : esc(l.company));
  const pcsText = (l) => (typeof l.pcs === "number" ? num(l.pcs) : `<span class="lt-pcs-text" title="Not added to the piece totals">${esc(l.pcs)}</span>`);
  // Rate and amount from the Jobwork books (owner, 25 Dec 2026): the party's last bill of this design. Read only:
  // change a rate in Jobwork (Sheet), not here. "—" = never billed, or the party name is not clear.
  // A design never billed takes the rate typed in Lot update for the same party and design (owner, 29 Dec 2026).
  function jobRates(without) { // without = a lot whose own rate does not count
    const J = window.Jobwork; // read here: jobwork.js loads after this file
    const job = J ? J.rateIndex(J.load()) : () => null, typed = Lots.lotRates(without ? { lots: data.lots.filter((l) => l.id !== without) } : data, J ? J.partyKey : (v) => String(v).trim().toUpperCase());
    const rf = (p, d, c) => { const r = rf.job(p, d, c); return r || (typed(p, d, c) ? { ...typed(p, d, c), lot: true } : null); };
    rf.job = (p, d, c) => { const r = job(p, d, c); return r && { ...r, company: J.CO_NAME[r.co] || r.co }; };
    /** The rate a new lot starts with: the newest of Jobwork and Lot update. */
    rf.start = (p, d, c) => { const l = typed(p, d, c); return Lots.newerRate(rf.job(p, d, c), l && { ...l, lot: true }, c); };
    return rf;
  }
  const rsL = (n) => "₹" + Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });
  // typed at delivery, else typed for the lot, else Jobwork, else another lot of the same party and design
  const rateOf = (rf, l) => { const t = Lots.typedRate(l); return t ? { ...t, typed: true } : l.rate > 0 ? { rate: l.rate, rates: [l.rate], own: true } : rf(l.party, l.dno, l.company); };
  const amtOf = (l, r) => (r ? Lots.amount(l, r.rate) : 0);
  function rateCell(r) {
    if (!r) return '<span class="faint" title="No rate of this party and design yet. Type it in the lot.">—</span>';
    const more = r.rates.length > 1;
    const tip = r.own ? "Typed for this lot" : r.lot ? `From this party's lot of ${Lots.fmtShort(r.date)}${r.po ? `, challan ${r.po}` : ""}` : r.typed
      ? `Typed at delivery${r.bill ? ` · bill ${r.bill}` : ""} · ${Lots.fmtShort(r.date)}${more ? ` · rates used: ${r.rates.map(num).join(", ")}` : ""}`
      : `Last Jobwork bill: ${r.party} · ${r.co}${r.bill ? ` · bill ${r.bill}` : ""}${r.date ? ` · ${Lots.fmtShort(r.date)}` : ""}${more ? ` · rates used: ${r.rates.map(num).join(", ")}` : ""}`;
    return `<span title="${esc(tip)}">${rsL(r.rate)}</span>${more ? `<small title="${esc(tip)}">${r.rates.length} rates</small>` : ""}`;
  }
  const rateIndexHit = (l) => jobRates().job(l.party, l.dno, l.company); // the Jobwork bill, whatever was typed
  const amtCell = (l, r) => { const a = amtOf(l, r); return a ? rsL(a) : '<span class="faint">—</span>'; };
  const options = (list, sel, first) => (first ? `<option value="">${esc(first)}</option>` : "") + list.map((v) => `<option value="${esc(v)}"${v === sel ? " selected" : ""}>${esc(v)}</option>`).join("");

  function fillLists() {
    $("#ltParties").innerHTML = Lots.names(data, "party").map((v) => `<option value="${esc(v)}">`).join("");
    $("#ltKhatas").innerHTML = Lots.names(data, "khata").map((v) => `<option value="${esc(v)}">`).join("");
  }
  function navCounts() {
    const all = data.lots.length, wait = data.lots.filter((l) => Lots.status(l) === "waiting").length;
    $("#ltCountAll").textContent = all ? num(all) : "";
    $("#ltCountWait").textContent = wait ? num(wait) : "";
    const toDel = data.lots.filter((l) => Lots.status(l) === "program").length;
    $("#ltCountDel").textContent = toDel ? num(toDel) : "";
  }

  // ---------------------------------------------------------------------------
  // Page frame
  // ---------------------------------------------------------------------------
  function render() {
    data = Lots.load();
    fillLists(); navCounts();
    const [title, lede] = TABS[ui.tab];
    $("#ltTitle").textContent = title;
    $("#ltLede").textContent = lede;
    $("#ltHeadActions").innerHTML = ui.tab === "new"
      ? `<a class="btn" href="#lots/list">Back to register</a>`
      : (ui.tab === "sum" ? `<button type="button" class="btn" id="msDownload">${ICON.down}Download this sheet</button>` : "")
        + (ui.tab === "list" ? `<button type="button" class="btn" data-lt-import>${ICON.up}Import lot Excel</button><button type="button" class="btn" data-lt-export>${ICON.down}Download lot Excel</button>` : "")
        + `<a class="btn btn-primary" href="#lots/new">${ICON.plus}New lot</a>`;
    $$(".nav-lots [data-ltab]").forEach((a) => a.classList.toggle("active", a.dataset.ltab === ui.tab));
    $("#ltKeys").innerHTML = KEY_HINT[ui.tab] || "";
    $("#page-lots").classList.toggle("fill", ui.tab !== "new"); // table pages fill the window, one scroll bar (owner, 27 Dec 2026)
    $("#ltList").hidden = ui.tab !== "list"; $("#ltNew").hidden = ui.tab !== "new"; $("#ltWait").hidden = ui.tab !== "wait"; $("#ltDel").hidden = ui.tab !== "del"; $("#ltSum").hidden = ui.tab !== "sum";
    if (ui.tab === "list") renderList();
    if (ui.tab === "new") renderNew();
    if (ui.tab === "wait") renderWait();
    if (ui.tab === "del") renderDel();
    if (ui.tab === "sum") renderSum();
  }

  // ---------------------------------------------------------------------------
  // Lot register
  // ---------------------------------------------------------------------------
  function listFilter(extra) { return { q: ui.q, status: ui.status, month: ui.month, khata: ui.khata, company: ui.company, ...extra }; }

  function renderList() {
    const box = $("#ltList");
    if (!data.lots.length) {
      box.innerHTML = `<div class="card lt-empty">
        <h2>No lots yet</h2>
        <p>Bring in your LOT UPDATE Excel (pick the months you want), or type the first lot by hand.</p>
        <div class="lt-empty-acts"><button type="button" class="btn btn-primary" data-lt-import>Import lot Excel</button><a class="btn" href="#lots/new">${ICON.plus}New lot</a></div></div>`;
      return;
    }
    // Build the frame once so the search box keeps focus while typing; redraw only the parts.
    if (!$("#ltTable", box)) {
      box.innerHTML = `
        <div class="lt-topbar">
          <div class="lt-kpis" id="ltKpis" role="group" aria-label="Show lots by status"></div>
          <label class="lt-search">${ICON.search}<span class="sr-only">Search</span>
            <input class="input" id="ltQ" type="search" placeholder="Search party, challan, design, khata or note" autocomplete="off"></label>
          <select class="input lt-pick" id="ltMonth" aria-label="Month"></select>
          <select class="input lt-pick" id="ltKhata" aria-label="Khata"></select>
          <select class="input lt-pick" id="ltCompany" aria-label="Company"></select>
          <button type="button" class="quick-btn" id="ltClear" hidden>Clear</button>
        </div>
        <div class="lt-table-wrap card"><table class="lt-table" id="ltTable"></table></div>`;
    }
    $("#ltQ").value = ui.q;
    $("#ltMonth").innerHTML = `<option value="">All months</option>` + Lots.months(data).map((m) => `<option value="${m}"${m === ui.month ? " selected" : ""}>${Lots.fmtMonth(m)}</option>`).join("");
    $("#ltKhata").innerHTML = options(Lots.names(data, "khata"), ui.khata, "All khatas");
    $("#ltCompany").innerHTML = options(Lots.names(data, "company"), ui.company, "All companies");
    $("#ltClear").hidden = !(ui.q || ui.month || ui.khata || ui.company || ui.status !== "all");
    drawList();
  }

  function drawList() {
    const base = Lots.filter(data, listFilter({ status: "all" }));
    const s = Lots.summary(base);
    const tile = (key, label, x, sub) => `<button type="button" class="lt-kpi lt-k-${key}" data-status="${key}" aria-pressed="${ui.status === key}" title="${esc(sub)}">
      <span class="lt-k-label">${label}</span><span class="lt-k-value">${num(x.lots)}</span><span class="sr-only">${sub}</span></button>`;
    const oldest = base.filter((l) => Lots.status(l) === "waiting").reduce((m, l) => Math.max(m, Lots.daysWaited(l, todayIso())), 0);
    $("#ltKpis").innerHTML = tile("all", "All", s, `${num(s.pcs)} pcs`)
      + tile("waiting", "Waiting", s.waiting, s.waiting.lots ? `${num(s.waiting.pcs)} pcs · oldest ${plural(oldest, "day")}` : "nothing waiting")
      + tile("program", "On program", s.program, `${num(s.program.pcs)} pcs`)
      + tile("delivered", "Delivered", s.delivered, `${num(s.delivered.pcs)} pcs`)
      + tile("closed", "Closed", s.closed, "lot return · all clear");

    const list = Lots.filter(data, listFilter());
    const shown = list.slice(0, ui.limit);
    const t = $("#ltTable");
    if (!list.length) {
      t.innerHTML = `<tbody><tr><td class="lt-none">No lot matches. <button type="button" class="quick-btn" data-lt-clear>Clear filters</button></td></tr></tbody>`;
      return;
    }
    let prev = null;
    const cd = cardsData(), rf = jobRates();
    const rows = shown.map((l) => {
      const cont = prev && prev.date === l.date && prev.party === l.party && prev.po === l.po;
      prev = l;
      const st = Lots.status(l);
      return `<tr class="lt-row st-${st}${cont ? " cont" : ""}" data-id="${l.id}" tabindex="-1">
        <td class="c-date">${cont ? "" : `<b>${esc(Lots.fmtShort(l.date))}</b><small>${esc(l.date.slice(0, 4))}</small>`}</td>
        <td class="c-party">${cont ? "" : `<b>${esc(l.party)}</b><small>${coLine(l)}</small>`}</td>
        <td class="c-po">${cont ? "" : esc(l.po) || "—"}</td>
        <td class="c-dno">${esc(l.dno) || '<span class="faint">—</span>'}${tcBadge(l, cd)}</td>
        <td class="c-pcs">${pcsText(l)}</td>
        ${(() => { const r = rateOf(rf, l); return `<td class="c-rate">${rateCell(r)}</td><td class="c-amt">${amtCell(l, r)}</td>`; })()}
        <td class="c-khata">${esc(l.khata) || '<span class="faint">—</span>'}</td>
        <td class="c-prog">${l.prog ? esc(Lots.fmtShort(l.prog)) : st === "waiting" ? `<button type="button" class="lt-mini" data-prog="${l.id}">${ICON.send}Program</button>` : '<span class="faint">—</span>'}</td>
        <td class="c-status">${statusChip(l)}</td>
        <td class="c-note">${l.note ? `<span title="${esc(l.note)}">${esc(l.note)}</span>` : ""}</td>
      </tr>`;
    }).join("");
    const pcs = list.reduce((n, l) => n + (Lots.status(l) === "closed" ? 0 : Lots.pcsNum(l)), 0);
    const amt = list.reduce((n, l) => n + (Lots.status(l) === "closed" ? 0 : amtOf(l, rateOf(rf, l))), 0);
    t.innerHTML = `<thead><tr><th class="c-date">Date</th><th class="c-party">Party · company</th><th class="c-po">Party challan number</th><th class="c-dno">D. No.</th><th class="c-pcs">PCS</th><th class="c-rate" title="The rate typed for the lot or at delivery, else the party's last Jobwork bill of this design">Rate</th><th class="c-amt">Amount</th><th class="c-khata">Khata</th><th class="c-prog">Program date</th><th class="c-status">Status</th><th class="c-note">Note</th></tr></thead>
      <tbody>${rows}</tbody>
      <tfoot><tr><td colspan="4">${plural(list.length, "lot")}${list.length > shown.length ? ` · showing the newest ${num(shown.length)} <button type="button" class="quick-btn" data-lt-more>Show all</button>` : ""}</td><td class="c-pcs">${num(pcs)}</td><td class="c-rate"></td><td class="c-amt">${amt ? rsL(amt) : ""}</td><td colspan="4" class="faint">pieces and amount, closed lots left out</td></tr></tfoot>`;
  }

  // ---------------------------------------------------------------------------
  // New lot
  // ---------------------------------------------------------------------------
  function renderNew() {
    const box = $("#ltNew");
    const cos = Lots.names(data, "company");
    const h = ui.head;
    box.innerHTML = `<form class="lt-new card" id="ltNewForm" autocomplete="off" novalidate>
      <div class="lt-step">
        <span class="lt-num" aria-hidden="true">1</span>
        <div class="lt-step-body">
          <h2 class="lt-step-title">Lot details</h2>
          <div class="lt-head-grid">
            <label class="field"><span class="field-label">Date the lot came in</span><input class="input" type="date" id="nwDate" value="${esc(h.date)}"></label>
            <label class="field lt-f-party"><span class="field-label">Party</span><input class="input lt-big" id="nwParty" list="ltParties" value="${esc(h.party)}" placeholder="e.g. LACCHU"></label>
            <label class="field"><span class="field-label">Party challan number</span><input class="input" id="nwPo" value="${esc(h.po)}" placeholder="e.g. 488"></label>
            <label class="field"><span class="field-label">Lot in company</span><select class="input" id="nwLotIn">${options(cos, h.lotIn, "Choose…")}</select></label>
            <label class="field"><span class="field-label">Company doing the work</span><select class="input" id="nwCompany">${options(cos, h.company, "Choose…")}</select></label>
          </div>
        </div>
      </div>
      <div class="lt-step">
        <span class="lt-num" aria-hidden="true">2</span>
        <div class="lt-step-body">
          <div class="lt-step-row"><h2 class="lt-step-title">Designs in this lot</h2><button type="button" class="quick-btn" id="nwCopyPcs">Same pieces on every line</button></div>
          <div class="lt-lines-wrap"><table class="lt-lines" id="nwLines"></table></div>
          <button type="button" class="btn btn-sm" id="nwAdd">${ICON.plus}Add design line</button>
          <p class="hint">Leave <b>Khata</b> and <b>Program date</b> empty while the lot waits. Fill them later from <a href="#lots/wait">Waiting</a>. <b>Rate</b> fills by itself when this party had the design before; type it for a new design. Enter: D. No. → PCS → next line (stops at Rate when it is new).</p>
        </div>
      </div>
      <div class="lt-step lt-step-last">
        <span class="lt-num" aria-hidden="true">3</span>
        <div class="lt-step-body">
          <p class="lt-total" id="nwTotal" aria-live="polite"></p>
          <p class="lt-err" id="nwErr" role="alert" hidden></p>
          <div class="lt-acts"><button type="submit" class="btn btn-primary btn-lg" id="nwSave">Save lot</button><button type="button" class="btn" id="nwReset">Clear form</button></div>
        </div>
      </div>
    </form>`;
    ui.rates = jobRates();
    drawLines();
  }

  /** The known rate of a New lot line: a rate typed on a line above for the same design, else Jobwork / earlier lots. */
  function lineRate(i) {
    const x = ui.lines[i], dno = String(x.dno).trim().toUpperCase();
    if (!dno || !ui.head.party.trim()) return null;
    const above = ui.lines.slice(0, i).reverse().find((y) => y.typed && String(y.dno).trim().toUpperCase() === dno && Lots.parseLotRate(y.rate));
    return above ? { rate: Lots.parseLotRate(above.rate), rates: [], lot: true, here: true } : ui.rates.start(ui.head.party, dno, ui.head.company || ui.head.lotIn);
  }
  /** The small line under a Rate box: where the rate comes from, or that the design is new for this party. */
  function rateHint(x, r) {
    if (!String(x.dno).trim()) return ["", ""];
    if (!ui.head.party.trim()) return ["", "Type the party first"];
    const from = r && (r.here ? "Same as above" : r.lot ? `Lot of ${Lots.fmtShort(r.date)}` : `Jobwork${r.bill ? ` bill ${r.bill}` : ""}`);
    if (!x.typed || !String(x.rate).trim()) return r ? ["known", from] : ["new", "New: type the rate"];
    const v = Lots.parseLotRate(x.rate);
    if (v === null) return ["bad", "Type a number like 850"];
    return r ? (r.rate === v ? ["known", from] : ["changed", `Was ${rsL(r.rate)}`]) : ["known", "New rate"];
  }
  /** Fill the Rate boxes. A rate typed by hand is never written over. */
  function fillRates() {
    ui.lines.forEach((x, i) => {
      const tr = $(`#nwLines tr[data-i="${i}"]`), r = lineRate(i);
      if (!tr) return;
      const box = $('[data-k="rate"]', tr);
      if (x.typed && !String(x.rate).trim() && box !== document.activeElement) x.typed = false; // emptied: back to the known rate
      if (!x.typed) x.rate = r ? String(r.rate) : "";
      x.known = r;
      const tip = $(".ln-hint", tr), [cls, text] = rateHint(x, r);
      if (box !== document.activeElement && box.value !== x.rate) box.value = x.rate;
      box.classList.toggle("auto", !x.typed && !!r);
      tip.className = "ln-hint " + cls; tip.textContent = text;
    });
  }

  function drawLines(focus) {
    const t = $("#nwLines");
    t.innerHTML = `<thead><tr><th class="ln-n">#</th><th>D. No.</th><th class="ln-pcs">PCS</th><th class="ln-rate">Rate</th><th>Khata</th><th class="ln-date">Program date</th><th>Note</th><th class="ln-x"><span class="sr-only">Remove</span></th></tr></thead>
      <tbody>${ui.lines.map((x, i) => `<tr data-i="${i}">
        <th class="ln-n">${i + 1}</th>
        <td><input class="input" data-k="dno" value="${esc(x.dno)}" aria-label="Line ${i + 1} design number"></td>
        <td class="ln-pcs"><input class="input" data-k="pcs" inputmode="numeric" value="${esc(x.pcs)}" aria-label="Line ${i + 1} pieces"></td>
        <td class="ln-rate"><input class="input" data-k="rate" inputmode="decimal" value="${esc(x.rate)}" placeholder="Rate" aria-label="Line ${i + 1} rate" aria-describedby="nwRt${i}"><small class="ln-hint" id="nwRt${i}"></small></td>
        <td><input class="input" data-k="khata" list="ltKhatas" value="${esc(x.khata)}" aria-label="Line ${i + 1} khata" placeholder="later"></td>
        <td class="ln-date"><input class="input" type="date" data-k="prog" value="${esc(x.prog)}" aria-label="Line ${i + 1} program date"></td>
        <td><input class="input" data-k="note" value="${esc(x.note)}" aria-label="Line ${i + 1} note"></td>
        <td class="ln-x"><button type="button" class="icon-btn" data-rm="${i}" aria-label="Remove line ${i + 1}"${ui.lines.length === 1 ? " disabled" : ""}>${ICON.x}</button></td>
      </tr>`).join("")}</tbody>`;
    fillRates(); newTotal();
    if (focus) { const el = $(`#nwLines tr[data-i="${focus[0]}"] [data-k="${focus[1]}"]`); if (el) el.focus(); }
  }
  function readNew() {
    if (!$("#ltNewForm")) return;
    ui.head = { date: $("#nwDate").value, party: $("#nwParty").value, po: $("#nwPo").value, lotIn: $("#nwLotIn").value, company: $("#nwCompany").value };
    $$("#nwLines tbody tr").forEach((tr) => { const i = Number(tr.dataset.i); $$("[data-k]", tr).forEach((inp) => (ui.lines[i][inp.dataset.k] = inp.value)); });
  }
  function newTotal() {
    const used = ui.lines.filter((x) => [x.dno, x.pcs, x.rate, x.khata, x.prog, x.note].some((v) => String(v).trim()));
    const worth = used.reduce((n, x) => n + (/^\d+$/.test(String(x.pcs).trim()) ? Number(x.pcs) * (Lots.parseLotRate(x.rate) || 0) : 0), 0);
    const pcs = used.reduce((n, x) => n + (/^\d+$/.test(String(x.pcs).trim()) ? Number(x.pcs) : 0), 0);
    const now = used.filter((x) => x.prog).length;
    $("#nwTotal").innerHTML = used.length
      ? `<b>${plural(used.length, "design")}</b> · <b>${num(pcs)} pcs</b>${worth ? ` · <b>${rsL(worth)}</b>` : ""}${now ? ` · ${num(now)} to program now, ${num(used.length - now)} waiting` : " · all waiting for program"}`
      : "Type at least one design line.";
    $("#nwSave").textContent = used.length > 1 ? `Save ${used.length} lots` : "Save lot";
  }
  function saveNew() {
    readNew();
    const err = $("#nwErr");
    $$("#ltNewForm .invalid").forEach((x) => x.classList.remove("invalid"));
    fillRates();
    // A rate that came from Jobwork is not copied into the lot: it keeps following the Jobwork books, as in the register.
    const res = Lots.addLots(data, ui.head, ui.lines.map((x) => ({ ...x, rate: x.typed || (x.known && x.known.lot) ? x.rate : "" })));
    if (!res.ok) {
      err.hidden = false;
      const lineNo = res.line >= 0 ? res.line : -1;
      err.textContent = lineNo >= 0 && !["date", "party", "company", "lotIn", "po"].includes(res.field) ? `Line ${lineNo + 1}: ${res.error}` : res.error;
      const headId = { date: "#nwDate", party: "#nwParty", company: "#nwCompany", lotIn: "#nwLotIn", po: "#nwPo" }[res.field];
      const el = headId ? $(headId) : $(`#nwLines tr[data-i="${Math.max(0, lineNo)}"] [data-k="${res.field}"]`);
      if (el) { el.classList.add("invalid"); el.focus(); }
      return;
    }
    err.hidden = true;
    persist();
    const h = ui.head;
    toast(`${plural(res.ids.length, "lot")} saved for ${h.party.trim().toUpperCase()}${h.po.trim() ? ` (party challan ${h.po.trim().toUpperCase()})` : ""}.`);
    ui.head = { date: h.date, party: "", po: "", lotIn: h.lotIn, company: h.company };
    ui.lines = [blankLine(), blankLine(), blankLine(), blankLine()];
    fillLists(); navCounts(); renderNew();
    $("#nwParty").focus();
  }

  // ---------------------------------------------------------------------------
  // Waiting
  // ---------------------------------------------------------------------------
  function renderWait() {
    const box = $("#ltWait");
    const list = Lots.filter(data, { status: "waiting", oldestFirst: true });
    for (const id of [...ui.pick]) if (!list.some((l) => l.id === id)) ui.pick.delete(id);
    if (!list.length) {
      box.innerHTML = `<div class="card lt-empty lt-done"><span class="lt-done-mark">${ICON.check}</span><h2>Nothing is waiting</h2><p>Every lot has gone to the machine or is closed.</p><a class="btn" href="#lots/new">${ICON.plus}New lot</a></div>`;
      return;
    }
    const pcs = list.reduce((n, l) => n + Lots.pcsNum(l), 0);
    const old = list.filter((l) => Lots.daysWaited(l, todayIso()) >= 7).length;
    const cd = cardsData(), rf = jobRates();
    const worth = list.reduce((n, l) => n + amtOf(l, rateOf(rf, l)), 0);
    box.innerHTML = `
      <p class="lt-wait-sum"><b>${plural(list.length, "lot")}</b> · <b>${num(pcs)} pcs</b> waiting${worth ? ` · worth about <b>${rsL(worth)}</b>` : ""}${old ? ` · <span class="lt-old-txt">${plural(old, "lot")} waiting a week or more</span>` : ""}</p>
      <div class="lt-bulk card" id="ltBulk">
        <label class="check lt-all"><input type="checkbox" id="wtAll"> <span>Pick all</span></label>
        <span class="lt-bulk-n" id="wtN"></span>
        <label class="lt-sel"><span>Khata <i class="opt">empty = keep each lot's</i></span><input class="input" id="wtKhata" list="ltKhatas" value="${esc(ui.bulkKhata)}" placeholder="e.g. ST"></label>
        <label class="lt-sel"><span>Program date</span><input class="input" type="date" id="wtDate" value="${esc(ui.bulkDate)}"></label>
        <button type="button" class="btn btn-primary" id="wtSend">${ICON.send}Send to program</button>
      </div>
      <div class="lt-table-wrap card"><table class="lt-table lt-wait-table"><thead><tr><th class="c-pick"><span class="sr-only">Pick</span></th><th class="c-age">Waiting</th><th class="c-date">Lot date</th><th class="c-party">Party · company</th><th class="c-po">Party challan number</th><th class="c-dno">D. No.</th><th class="c-pcs">PCS</th><th class="c-rate" title="The rate typed at delivery, else the party's last Jobwork bill of this design">Rate</th><th class="c-amt">Amount</th><th class="c-khata">Khata</th><th class="c-note">Note</th><th class="c-act"><span class="sr-only">Change</span></th></tr></thead>
      <tbody>${list.map((l) => { const d = Lots.daysWaited(l, todayIso()); return `<tr class="lt-row" data-id="${l.id}" tabindex="-1">
        <td class="c-pick"><input type="checkbox" data-pick="${l.id}" aria-label="Pick ${esc(l.party)} ${esc(l.dno)}"${ui.pick.has(l.id) ? " checked" : ""}></td>
        <td class="c-age"><span class="lt-age ${ageClass(d)}">${d === 0 ? "Today" : plural(d, "day")}</span></td>
        <td class="c-date">${esc(Lots.fmtShort(l.date))}</td>
        <td class="c-party"><b>${esc(l.party)}</b><small>${coLine(l)}</small></td>
        <td class="c-po">${esc(l.po) || "—"}</td>
        <td class="c-dno">${esc(l.dno) || '<span class="faint">—</span>'}${tcBadge(l, cd)}</td>
        <td class="c-pcs">${pcsText(l)}</td>
        ${(() => { const r = rateOf(rf, l); return `<td class="c-rate">${rateCell(r)}</td><td class="c-amt">${amtCell(l, r)}</td>`; })()}
        <td class="c-khata">${esc(l.khata) || '<span class="faint">not set</span>'}</td>
        <td class="c-note">${l.note ? `<span title="${esc(l.note)}">${esc(l.note)}</span>` : ""}</td>
        <td class="c-act"><button type="button" class="lt-mini" data-prog="${l.id}">${ICON.send}Program</button></td></tr>`; }).join("")}</tbody></table></div>`;
    pickInfo();
  }
  function pickInfo() {
    const list = data.lots.filter((l) => ui.pick.has(l.id));
    const pcs = list.reduce((n, l) => n + Lots.pcsNum(l), 0);
    $("#wtN").textContent = list.length ? `${plural(list.length, "lot")} picked · ${num(pcs)} pcs` : "Pick the lots that go to the machine";
    $("#wtSend").disabled = !list.length;
    $("#wtSend").innerHTML = `${ICON.send}${list.length > 1 ? `Send ${list.length} lots to program` : "Send to program"}`;
    const boxes = $$("[data-pick]");
    $("#wtAll").checked = boxes.length > 0 && boxes.every((b) => b.checked);
    $("#wtAll").indeterminate = list.length > 0 && !$("#wtAll").checked;
    $$("#ltWait tr[data-id]").forEach((tr) => tr.classList.toggle("picked", ui.pick.has(tr.dataset.id)));
  }
  function sendPicked() {
    ui.bulkKhata = $("#wtKhata").value; ui.bulkDate = $("#wtDate").value;
    const res = Lots.setProgram(data, [...ui.pick], ui.bulkKhata, ui.bulkDate);
    if (!res.ok) { toast(res.error, true); const el = res.field === "khata" ? $("#wtKhata") : res.field === "prog" ? $("#wtDate") : null; if (el) el.focus(); return; }
    persist();
    toast(`${plural(res.count, "lot")} sent to program${ui.bulkKhata.trim() ? ` with ${ui.bulkKhata.trim().toUpperCase()}` : ""} on ${Lots.fmtShort(ui.bulkDate)}.`);
    ui.pick.clear();
    navCounts(); renderWait();
  }

  // ---------------------------------------------------------------------------
  // Delivery (owner, 17 Dec 2026): lots on program go back to the party, often in parts. Each delivery = date,
  // bill no., worked / plain / short pieces. When the pieces add up to the lot (or the last delivery is ticked),
  // the lot moves to Delivered. Kept simple; a delivery line is the same thing as a Jobwork bill line, so rates and
  // costs can be added to it later without a second entry.
  // ---------------------------------------------------------------------------
  const sentBar = (l) => {
    const sent = Lots.deliveredPcs(l), tot = typeof l.pcs === "number" ? l.pcs : 0;
    const pct = tot ? Math.min(100, Math.round(sent / tot * 100)) : sent ? 100 : 0;
    return `<span class="lt-sent"><span><b>${num(sent)}</b>${tot ? ` / ${num(tot)}` : ""}</span><i style="--w:${pct}%"></i></span>`;
  };
  function renderDel() {
    const box = $("#ltDel");
    const { toDo, done, lastDate } = Lots.deliveryLists(data);
    const q = ui.delQ.trim().toUpperCase();
    const match = (l) => !q || [l.party, l.po, l.dno, l.khata, l.company].some((v) => String(v || "").toUpperCase().includes(q));
    const list = (ui.delView === "done" ? done : toDo).filter(match);
    const seg = `<div class="lt-del-bar">
        <div class="seg lt-del-seg" role="group" aria-label="Show">
          <button type="button" data-del-view="todo" aria-pressed="${ui.delView === "todo"}">To deliver <b>${num(toDo.length)}</b></button>
          <button type="button" data-del-view="done" aria-pressed="${ui.delView === "done"}">Delivered <b>${num(done.length)}</b></button>
        </div>
        <label class="lt-del-q"><span class="sr-only">Search</span>${ICON.search}<input class="input" id="delQ" value="${esc(ui.delQ)}" placeholder="Party, party challan number, D. No., khata"></label>
      </div>`;
    if (!list.length) {
      box.innerHTML = seg + (ui.delView === "todo"
        ? `<div class="card lt-empty lt-done"><span class="lt-done-mark">${ICON.check}</span><h2>${q ? "No lot matches" : "Nothing to deliver"}</h2><p>${q ? "Try another word." : "Lots show here once they go to program."}</p></div>`
        : `<div class="card lt-empty"><h2>${q ? "No lot matches" : "No lot delivered yet"}</h2><p>${q ? "Try another word." : "Press Deliver on a lot in To deliver."}</p></div>`);
      return;
    }
    const todo = ui.delView === "todo", rf = jobRates();
    box.innerHTML = seg + `<div class="lt-table-wrap card"><table class="lt-table lt-del-table">
      <thead><tr><th class="c-date">${todo ? "Program date" : "Delivered on"}</th><th class="c-party">Party · company</th><th class="c-po">Party challan number</th><th class="c-dno">D. No.</th><th class="c-pcs">PCS</th><th class="c-rate" title="The rate typed at delivery, else the party's last Jobwork bill of this design">Rate</th><th class="c-amt">Amount</th><th class="c-sent">Delivered</th><th class="c-khata">Khata</th><th class="c-act"><span class="sr-only">Action</span></th></tr></thead>
      <tbody>${list.map((l) => `<tr class="lt-row" data-id="${l.id}" tabindex="-1">
        <td class="c-date">${esc(Lots.fmtShort(todo ? l.prog : lastDate(l)))}</td>
        <td class="c-party"><b>${esc(l.party)}</b><small>${coLine(l)}</small></td>
        <td class="c-po">${esc(l.po) || "—"}</td>
        <td class="c-dno">${esc(l.dno) || '<span class="faint">—</span>'}</td>
        <td class="c-pcs">${pcsText(l)}</td>
        ${(() => { const r = rateOf(rf, l); return `<td class="c-rate">${rateCell(r)}</td><td class="c-amt">${amtCell(l, r)}</td>`; })()}
        <td class="c-sent">${sentBar(l)}<small>${plural((l.deliveries || []).length, "delivery", "deliveries")}</small></td>
        <td class="c-khata">${esc(l.khata)}</td>
        <td class="c-act"><button type="button" class="btn btn-sm${todo ? " btn-primary" : ""}" data-deliver="${l.id}">${todo ? ICON.send + "Deliver" : "Open"}</button></td>
      </tr>`).join("")}</tbody></table></div>`;
  }
  function openDeliver(id, editId, lotEdit) {
    const l = Lots.get(data, id);
    if (!l) return;
    ui.deliver = id;
    const ed = (l.deliveries || []).find((x) => x.id === editId) || null; // the saved delivery being changed
    ui.delEdit = ed ? ed.id : "";
    const full = Lots.isDelivered(l), left = Lots.leftPcs(l);
    const showForm = !!ed || !full, v = ed || { date: todayIso(), bill: "", work: left ?? "", plain: 0, short: 0, note: "" };
    const rt = rateOf(jobRates(), l), rtCo = rt && !rt.typed && window.Jobwork.CO_NAME[rt.co]; // whose Jobwork bill filled the Rate box
    // Product (owner, 26 Dec 2026): as the Jobwork books name it; pick one or type a new one
    const tidy = (p) => String(p || "").replace(/\s*\(/g, " (").trim();
    const jw = window.Jobwork ? window.Jobwork.load() : { lines: [] };
    const prods = [...new Set(["SAREE (JOB)", "DUPATTA", "DUPATTA (EXTRA)", ...(window.Jobwork ? window.Jobwork.names(jw, "product") : []), ...data.lots.flatMap((x) => (x.deliveries || []).map((y) => y.product))].map(tidy).filter(Boolean))].sort();
    const prod = tidy(ed ? ed.product : [...(l.deliveries || [])].reverse().find((x) => x.product)?.product || rateIndexHit(l)?.product);
    const other = rtCo && rtCo.toUpperCase() !== l.company ? rtCo : "";
    const rows = (l.deliveries || []).map((x) => `<tr>
        <td>${esc(Lots.fmtShort(x.date))}</td><td>${esc(x.bill) || "—"}${!x.jw || !window.LotBill ? "" : window.LotBill.linesOf(jw, x.jw).length ? '<small class="lt-injob">In Jobwork</small>' : `<button type="button" class="quick-btn" data-del-bill="${x.id}">Add to Jobwork</button>`}</td><td>${esc(x.product) || "—"}</td><td class="num">${num(x.work)}</td><td class="num">${num(x.plain)}</td><td class="num">${num(x.short)}</td>
        <td class="num">${x.rate ? rsL(x.rate) : "—"}</td>
        <td>${x.last ? '<span class="lt-chip lt-delivered">Last</span>' : ""}${esc(x.note)}</td>
        <td class="lt-del-acts">${l.done ? "" : `<button type="button" class="icon-btn" data-del-edit="${x.id}" aria-label="Change delivery of ${esc(Lots.fmtShort(x.date))}" title="Change">${ICON.edit}</button>`}<button type="button" class="icon-btn" data-del-rm="${x.id}" aria-label="Delete delivery of ${esc(Lots.fmtShort(x.date))}">${ICON.x}</button></td></tr>`).join("");
    $("#ltDelForm").innerHTML = `
      <div class="lt-dlg-head"><div><span class="lt-dlg-kicker">Delivery${l.company ? ` · ${coLine(l)}` : ""} · khata ${esc(l.khata)} · program ${esc(Lots.fmtShort(l.prog))}</span>
        <h2 id="ltDelTitle">${esc(l.party)}${l.dno ? ` · ${esc(l.dno)}` : ""}${l.po ? ` · party challan ${esc(l.po)}` : ""}</h2></div>
        <button type="button" class="icon-btn" data-del-close aria-label="Close">${ICON.x}</button></div>
      <div class="lt-dlg-body">
        <p class="lt-del-sum">${typeof l.pcs === "number" ? `<b>${num(Lots.deliveredPcs(l))}</b> of <b>${num(l.pcs)}</b> pcs delivered${left ? ` · <b>${num(left)}</b> left` : ""}` : `Lot pieces: <b>${esc(l.pcs)}</b> · ${num(Lots.deliveredPcs(l))} pcs delivered`}${full ? ' · <span class="lt-chip lt-delivered">' + ICON.check + "Fully delivered</span>" : ""}</p>
        ${lotEdit ? `<div class="lt-del-lot">
          <label class="field"><span class="field-label">Party challan number</span><input class="input" id="dlPo" value="${esc(l.po)}"></label>
          <label class="field"><span class="field-label">D. No.</span><input class="input" id="dlDno" value="${esc(l.dno)}"></label>
          <label class="field"><span class="field-label">PCS</span><input class="input" id="dlPcs" value="${esc(l.pcs)}"></label>
          <button type="button" class="btn btn-primary" data-lot-save>Save lot</button>
          <button type="button" class="btn" data-lot-cancel>Cancel</button>
        </div>` : `<div><button type="button" class="quick-btn" data-lot-edit>${ICON.edit}Change party challan, D. No. or PCS</button></div>`}
        ${rows ? `<table class="lt-del-hist"><thead><tr><th>Date</th><th>Bill no.</th><th>Product</th><th class="num">Work</th><th class="num">Plain</th><th class="num">Short</th><th class="num">Rate</th><th>Note</th><th><span class="sr-only">Delete</span></th></tr></thead><tbody>${rows}</tbody></table>` : ""}
        ${!showForm ? "" : `<div class="lt-del-new">
          <span class="field-label">${ed ? `Change delivery of ${esc(Lots.fmtShort(ed.date))}` : "New delivery"}</span>
          <div class="lt-del-grid">
            <label class="field"><span class="field-label">Date</span><input class="input" type="date" id="dvDate" value="${esc(v.date)}"></label>
            <label class="field"><span class="field-label">Bill no.</span><input class="input" id="dvBill" value="${esc(v.bill)}" placeholder="e.g. 45 or 10-A"></label>
            <label class="field"><span class="field-label">Work pcs</span><input class="input" inputmode="numeric" id="dvWork" value="${v.work}"></label>
            <label class="field"><span class="field-label">Plain pcs</span><input class="input" inputmode="numeric" id="dvPlain" value="${v.plain}"></label>
            <label class="field"><span class="field-label">Short pcs</span><input class="input" inputmode="numeric" id="dvShort" value="${v.short}"></label>
            <label class="field"><span class="field-label">Rate <span class="opt">optional</span></span><input class="input" inputmode="decimal" id="dvRate" value="${ed ? ed.rate ?? "" : rt?.rate ?? ""}" placeholder="–"></label>
          </div>
          ${other && !ed ? `<p class="hint warn" id="dvRateFrom">Rate ${rsL(rt.rate)} is from ${esc(other)}'s bill, not this lot's company.</p>` : ""}
          <div class="lt-del-two">
            <label class="field"><span class="field-label">Product</span><input class="input" id="dvProduct" list="dvProducts" value="${esc(prod)}" placeholder="e.g. SAREE (JOB)" autocomplete="off"></label>
            <label class="field"><span class="field-label">Note <span class="opt">optional</span></span><input class="input" id="dvNote" value="${esc(v.note)}"></label>
            <datalist id="dvProducts">${prods.map((v) => `<option value="${esc(v)}">`).join("")}</datalist>
          </div>
          <label class="check lt-del-last"><input type="checkbox" id="dvLast"${(ed ? ed.last : left !== null) ? " checked" : ""}> <span>Last delivery: the lot is complete</span></label>
          <p class="hint" id="dvLeft"></p>
          ${ed ? "" : '<p class="hint">Save also adds the bill line in Jobwork. No bill number yet? Leave it empty and type it later, here or in Jobwork.</p>'}
        </div>`}
        <p class="lt-err" id="dvErr" role="alert" hidden></p>
      </div>
      <div class="lt-dlg-foot"><span class="lt-dlg-gap"></span><button type="button" class="btn" data-del-close>Close</button>${ed ? `<button type="button" class="btn" data-del-cancel>Cancel change</button>` : ""}${showForm ? `<button type="submit" class="btn btn-primary">${ICON.send}${ed ? "Save change" : "Save delivery"}</button>` : ""}</div>`;
    dvLeftInfo();
    const dlg = $("#ltDelDlg");
    if (!dlg.open) dlg.showModal();
    const w = $("#dvWork"); if (w) { w.focus(); w.select(); }
  }
  /** Live line under the form: pieces left after this delivery; ticks "last" when it completes the lot. */
  function dvLeftInfo() {
    const l = Lots.get(data, ui.deliver), info = $("#dvLeft");
    if (!l || !info) return;
    const n = (id) => Number(($(id) || {}).value || 0) || 0;
    const total = n("#dvWork") + n("#dvPlain") + n("#dvShort");
    const ed = (l.deliveries || []).find((x) => x.id === ui.delEdit);
    const left = ed && typeof l.pcs === "number" ? Math.max(0, l.pcs - Lots.deliveredPcs(l) + ed.work + ed.plain + ed.short) : Lots.leftPcs(l);
    if (left === null) { info.textContent = `${num(total)} pcs in this delivery.`; return; }
    const after = left - total;
    info.textContent = after > 0 ? `${num(total)} pcs now · ${num(after)} pcs will be left.` : after === 0 ? `${num(total)} pcs now · the lot is complete.` : `Only ${num(left)} pcs are left to deliver.`;
    info.classList.toggle("warn", after < 0);
    $("#dvLast").checked = after === 0;
  }
  // ---------------------------------------------------------------------------
  // A new delivery makes its bill line in Jobwork (owner, 2 Jan 2027). The rules are in lotbill.js; Jobwork's own
  // data is changed through JobsUI.edit. Deliveries saved before this have no key (jw) and are left alone.
  // ---------------------------------------------------------------------------
  const copy = (x) => JSON.parse(JSON.stringify(x));
  const jobs = (fn) => (window.LotBill && window.JobsUI ? window.JobsUI.edit((J, jd) => fn(window.LotBill, J, jd)) : null);
  /** Put a delivery in Jobwork; the words for the message. */
  function billIt(lot, del) {
    const r = jobs((B, J, jd) => B.put(J, jd, data.lots, lot, del));
    if (!r) return "";
    if (r.how === "made") return ` Bill line added in Jobwork ${r.line.co}.`;
    if (r.how === "linked") return ` Bill ${window.Jobwork.billText(r.line)} is already in Jobwork, so it is not added again.${r.differs ? " It has fewer pieces there: please check." : ""}`;
    return " Not in Jobwork yet: choose the company of the lot first.";
  }
  /** A lot was changed: its bill lines follow (party, design, company). was = the lot before. */
  function billsFollow(was, lot) {
    if ((lot.deliveries || []).some((d) => d.jw)) jobs((B, J, jd) => { for (const d of lot.deliveries) if (d.jw) B.change(J, jd, data.lots, lot, d, { lot: was, del: d }); });
  }
  /** Before deliveries are deleted: how many Jobwork lines go with them, and whether any holds more than the sale. */
  function billsOf(dels) {
    const B = window.LotBill, J = window.Jobwork; if (!B || !J) return { lines: [], full: 0 };
    const jd = J.load(), lines = dels.map((d) => d.jw && B.madeLine(jd, d.jw)).filter(Boolean), S = window.Statement;
    const paid = S && lines.length ? S.billStatus(S.load(), J, jd.lines) : () => "";
    return { lines, full: lines.filter((l) => l.costs.length || ["paid", "part"].includes(paid(l))).length };
  }
  /** Ask about lines with purchase details or a paid bill; then take the deliveries out of Jobwork. */
  function unbill(dels, b) {
    if (!dels.some((d) => d.jw)) return;
    const keep = b.full > 0 && !confirm(`${b.full === 1 ? "The Jobwork line of this delivery has" : `${b.full} Jobwork lines have`} purchase details or a paid bill.\n\nOK = delete ${b.full === 1 ? "it" : "them"} too.\nCancel = keep ${b.full === 1 ? "it" : "them"} in Jobwork.`);
    jobs((B, J, jd) => { for (const d of dels) if (d.jw) B.remove(J, jd, d.jw, keep); });
  }

  /** Party challan, D. No. and PCS changed from the delivery window (owner, 26 Dec 2026). */
  function saveDelLot() {
    const was = copy(Lots.get(data, ui.deliver));
    const r = Lots.updateLot(data, ui.deliver, { po: $("#dlPo").value, dno: $("#dlDno").value, pcs: $("#dlPcs").value });
    if (!r.ok) {
      const err = $("#dvErr"); err.hidden = false; err.textContent = r.error;
      const el = $({ po: "#dlPo", dno: "#dlDno", pcs: "#dlPcs" }[r.field] || "#dlPo"); if (el) el.focus();
      return;
    }
    billsFollow(was, r.lot);
    persist(); afterChange(); toast(`Lot saved: ${r.lot.party} ${r.lot.dno}.`); openDeliver(ui.deliver);
  }
  function saveDelivery() {
    const x = { date: $("#dvDate").value, bill: $("#dvBill").value, work: $("#dvWork").value, plain: $("#dvPlain").value, short: $("#dvShort").value, note: $("#dvNote").value, rate: $("#dvRate").value, product: $("#dvProduct").value, last: $("#dvLast").checked };
    const before = Lots.get(data, ui.deliver), was = ui.delEdit && before ? copy({ lot: before, del: before.deliveries.find((y) => y.id === ui.delEdit) }) : null;
    const r = ui.delEdit ? Lots.updateDelivery(data, ui.deliver, ui.delEdit, x) : Lots.addDelivery(data, ui.deliver, x);
    const err = $("#dvErr");
    if (!r.ok) {
      err.hidden = false; err.textContent = r.error;
      const el = $({ date: "#dvDate", bill: "#dvBill", work: "#dvWork", plain: "#dvPlain", short: "#dvShort", note: "#dvNote", rate: "#dvRate", product: "#dvProduct" }[r.field] || "#dvWork");
      if (el) el.focus();
      return;
    }
    const l = r.lot, d = r.delivery;
    let bill = "";
    if (!was) bill = billIt(l, d);
    else if (d.jw) {
      const c = jobs((B, J, jd) => B.change(J, jd, data.lots, l, d, was));
      if (c && c.twin) bill = ` Bill ${window.Jobwork.billText(c.line)} was already in Jobwork: joined to it.`;
      else if (c && c.how === "changed") bill = " Jobwork changed too.";
    }
    persist();
    $("#ltDelDlg").close();
    toast(Lots.isDelivered(l) ? `${l.party} ${l.dno}: fully delivered (${num(Lots.deliveredPcs(l))} pcs). Moved to Delivered.${bill}` : `${l.party} ${l.dno}: ${num(d.work + d.plain + d.short)} pcs delivered, ${num(Lots.leftPcs(l))} left.${bill}`);
    afterChange();
  }

  // ---------------------------------------------------------------------------
  // Month sheet (owner, 13 Dec 2026: "same like the Excel view, a little more beautiful, easy to understand,
  // with a month and financial year filter; no charts"). Same 10 columns as the owner's sheet, oldest lot first.
  // ---------------------------------------------------------------------------
  const MON_FULL = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const shiftMonth = (ym, n) => { const [y, m] = ym.split("-").map(Number); const t = y * 12 + (m - 1) + n; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`; };
  /** Pick a sensible financial year and month the first time (the newest month that has lots). */
  function sumPeriod() {
    const fys = Lots.fyList(data), ms = Lots.months(data);
    if (!fys.includes(ui.sumFy)) { ui.sumFy = Lots.fyOf(ms[0]); ui.sumMonth = ms[0]; }
    if (ui.sumMonth === null || (ui.sumMonth && Lots.fyOf(ui.sumMonth) !== ui.sumFy)) ui.sumMonth = ms.find((m) => Lots.fyOf(m) === ui.sumFy) || "";
    return { fys, ms };
  }
  function renderSum() {
    const box = $("#ltSum");
    if (!data.lots.length) { box.innerHTML = `<div class="card lt-empty"><h2>No lots yet</h2><p>The month sheet fills in once lots are saved or the lot Excel is imported.</p></div>`; return; }
    const { fys, ms } = sumPeriod();
    const fy = ui.sumFy, ym = ui.sumMonth;
    const sh = Lots.monthSheet(data, fy, ym);
    const counts = new Map(Lots.fyMonths(fy).map((m) => [m, Lots.monthSheet(data, fy, m).count]));
    const oldest = ms[ms.length - 1], newest = ms[0];
    const whole = !ym;
    const title = whole ? `Financial year ${fy}` : Lots.fmtMonth(ym);

    const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const wd = (iso) => WD[new Date(iso + "T00:00:00Z").getUTCDay()];
    const OWN_KH = ["ST", "SA"]; // own machines (Shiv Trend, Shiv Arts)
    let grp = 0;
    // One row per lot. The date shows once per day, the party once per party + challan; each party + challan
    // group gets its own soft band so a lot of 6 designs reads as one block (owner, 13 Dec 2026: "not robotic").
    const row = (l, prev) => {
      const st = Lots.status(l);
      const sameDay = prev && prev.date === l.date;
      const cont = sameDay && prev.party === l.party && prev.po === l.po;
      if (!cont) grp++;
      const wait = st === "waiting" ? Lots.daysWaited(l, todayIso()) : 0;
      const tag = l.done === "return" ? `<span class="ms-tag ms-ret">Lot return</span>` : l.done === "clear" ? `<span class="ms-tag ms-clr">${ICON.check}All clear</span>` : "";
      const kh = l.khata ? `<span class="ms-kh${OWN_KH.includes(l.khata) ? " own" : ""}">${esc(l.khata)}</span>` : "";
      const sameCo = l.lotIn === l.company;
      return `<tr class="lt-row ms-row st-${st}${l.done ? " done-" + l.done : ""}${cont ? " cont" : " first"}${sameDay ? "" : " day"} g${grp % 2}" data-id="${l.id}" tabindex="-1">
        <td class="c-d">${sameDay ? "" : `<b>${esc(Lots.fmtShort(l.date))}</b><small>${wd(l.date)} · ${esc(l.date.slice(2, 4))}</small>`}</td>
        <td class="c-p">${cont ? "" : esc(l.party)}</td>
        <td class="c-co">${cont ? "" : esc(l.lotIn)}</td>
        <td class="c-co${sameCo ? " same" : ""}">${cont ? "" : esc(l.company)}</td>
        <td class="c-po">${cont ? "" : esc(l.po)}</td>
        <td class="c-dn">${esc(l.dno) || '<span class="faint">—</span>'}</td>
        <td class="num c-pc">${typeof l.pcs === "number" ? num(l.pcs) : esc(l.pcs)}</td>
        <td class="c-kh">${kh}</td>
        <td class="c-pg">${l.prog ? `<b>${esc(Lots.fmtShort(l.prog))}</b> <small>${wd(l.prog)}</small>` : st === "waiting" ? `<span class="ms-wait" title="Not gone to the machine yet">Waiting · ${wait === 0 ? "today" : plural(wait, "day")}</span>` : ""}</td>
        <td class="c-nt">${tag}${l.note ? `<span class="ms-note">${esc(l.note)}</span>` : ""}</td>
      </tr>`;
    };
    const facts = (t) => `${plural(t.count, "lot")} · <b>${num(t.pcs)}</b> pcs${t.waiting ? ` · ${num(t.waiting)} waiting` : ""}${t.returns ? ` · ${plural(t.returns, "return")}` : ""}`;
    const body = sh.blocks.map((bk) => {
      let prev = null;
      const rows = bk.lots.map((l) => { const h = row(l, prev); prev = l; return h; }).join("");
      return `<tbody class="ms-block">
        ${whole ? `<tr class="ms-band"><th colspan="10"><span class="ms-band-m">${esc(Lots.fmtMonth(bk.ym))}</span><span class="ms-band-f">${facts(bk)}</span></th></tr>` : ""}
        ${rows}
        ${whole ? `<tr class="ms-sub"><td colspan="6">${esc(MON_FULL[Number(bk.ym.slice(5)) - 1])} total · ${plural(bk.count, "lot")}</td><td class="num">${num(bk.pcs)}</td><td colspan="3"></td></tr>` : ""}
      </tbody>`;
    }).join("");

    box.innerHTML = `
      <div class="ms-bar">
        <label class="ms-pick"><span>Financial year</span>
          <select class="input" id="msFy">${fys.map((f) => `<option value="${f}"${f === fy ? " selected" : ""}>${f}</option>`).join("")}</select></label>
        <div class="ms-pick"><span id="msMonthLbl">Month</span>
          <div class="sm-month" role="group" aria-labelledby="msMonthLbl">
            <button type="button" class="sm-step" id="smPrev" aria-label="Month before"${whole || ym <= oldest ? " disabled" : ""}>${ICON.left}</button>
            <select class="input" id="smMonth" aria-label="Month">
              <option value=""${whole ? " selected" : ""}>Whole year</option>
              ${Lots.fyMonths(fy).map((m) => `<option value="${m}"${m === ym ? " selected" : ""}>${Lots.fmtMonth(m)}${counts.get(m) ? "" : " · no lots"}</option>`).join("")}
            </select>
            <button type="button" class="sm-step" id="smNext" aria-label="Month after"${whole || ym >= newest ? " disabled" : ""}>${ICON.right}</button>
          </div></div>
        <dl class="ms-facts" aria-label="${esc(title)}">
          <div class="ms-fact ms-fact-t"><dt>Showing</dt><dd>${esc(title)}</dd></div>
          <div class="ms-fact"><dt>Lots</dt><dd>${num(sh.count)}</dd></div>
          <div class="ms-fact ms-fact-pcs"><dt>Pieces</dt><dd>${num(sh.pcs)}</dd></div>
          <div class="ms-fact${sh.waiting ? " warn" : " zero"}"><dt>Waiting</dt><dd>${num(sh.waiting)}</dd></div>
          <div class="ms-fact${sh.returns ? "" : " zero"}"><dt>Returns</dt><dd>${num(sh.returns)}</dd></div>
        </dl>
      </div>
      ${sh.count ? `<div class="ms-wrap" tabindex="0" aria-label="${esc(title)} lots">
        <table class="ms-sheet">
          <colgroup><col class="w-d"><col class="w-p"><col class="w-co"><col class="w-co"><col class="w-po"><col class="w-dn"><col class="w-pc"><col class="w-kh"><col class="w-pg"><col class="w-nt"></colgroup>
          <thead><tr><th class="c-d">Date</th><th class="c-p">Party name</th><th>Lot in company</th><th>Company</th><th>Party challan number</th><th>Design number</th><th class="num">Pcs</th><th>Khata</th><th>Program date</th><th>Note</th></tr></thead>
          ${body}
          <tfoot><tr><td colspan="6">${whole ? `Year ${esc(fy)} total` : "Total"} · ${plural(sh.count, "lot")}</td><td class="num">${num(sh.pcs)}</td><td colspan="3"></td></tr></tfoot>
        </table></div>
        <p class="ms-key"><span class="k-wait">Waiting</span> not gone to the machine yet · <span class="k-ret">Grey, struck out</span> lot return · Click a row to change it</p>`
      : `<div class="card lt-empty"><h2>No lots in ${esc(title)}</h2><p>Pick another month or financial year.</p></div>`}`;
    // whole year: month bands stick right under the column header, whatever its height
    const head = $(".ms-sheet thead tr", box);
    if (head) $(".ms-sheet", box).style.setProperty("--msh", head.offsetHeight + "px");
  }
  /** Download the sheet on screen: one Excel sheet per month, named like the owner's (OCT-26). */
  function downloadSheet() {
    if (!window.XLSX) return toast("The Excel writer did not load. Reload the page and try again.", true);
    sumPeriod();
    const sh = Lots.monthSheet(data, ui.sumFy, ui.sumMonth);
    if (!sh.count) return toast("No lots in this month to download.", true);
    const X = window.XLSX, wb = X.utils.book_new();
    const MON = ["JAN", "FEB", "MAR", "APR", "MAY", "JUNE", "JULY", "AUG", "SEP", "OCT", "NOV", "DEC"];
    const name = (m) => `${MON[Number(m.slice(5)) - 1]}-${m.slice(2, 4)}`;
    for (const bk of sh.blocks) {
      const rows = Lots.exportRows(bk.lots);
      rows[0] = rows[0].map((h) => ({ "PO.NO": "PARTY CHALLAN NUMBER", "D.NO": "DESIGN NUMBER" }[h] || h));
      rows.push(["TOTAL", `${bk.count} lots`, "", "", "", "", bk.pcs, "", "", "", ""]);
      const ws = X.utils.aoa_to_sheet(rows);
      ws["!cols"] = [10, 22, 16, 16, 22, 16, 8, 12, 13, 40, 11].map((w) => ({ wch: w }));
      X.utils.book_append_sheet(wb, ws, name(bk.ym));
    }
    X.writeFile(wb, `LOT UPDATE ${ui.sumMonth ? name(ui.sumMonth) : ui.sumFy}.xlsx`);
    toast(`Downloaded ${plural(sh.count, "lot")}${sh.blocks.length > 1 ? ` in ${plural(sh.blocks.length, "month sheet")}` : ""}.`);
  }

  // ---------------------------------------------------------------------------
  // Change one lot (dialog)
  // ---------------------------------------------------------------------------
  function openEdit(id, focusProgram) {
    const l = Lots.get(data, id);
    if (!l) return;
    ui.edit = id;
    const cos = Lots.names(data, "company");
    const doneSeg = [["", "Open"], ["return", "Lot return"], ["clear", "All clear"]];
    $("#ltDlgForm").innerHTML = `
      <div class="lt-dlg-head"><div><span class="lt-dlg-kicker">Lot ${esc(l.po ? "· Party challan " + l.po : "")}</span><h2 id="ltDlgTitle">${esc(l.party)}${l.dno ? ` · ${esc(l.dno)}` : ""}</h2></div>
        <button type="button" class="icon-btn" data-dlg-close aria-label="Close">${ICON.x}</button></div>
      <div class="lt-dlg-body">
        <div class="lt-prog-box">
          <span class="field-label">Program <span class="opt">the day it goes to the machine</span></span>
          <div class="lt-prog-row">
            <label class="field"><span class="sr-only">Khata</span><input class="input" id="edKhata" list="ltKhatas" value="${esc(l.khata)}" placeholder="Khata"></label>
            <label class="field"><span class="sr-only">Program date</span><input class="input" type="date" id="edProg" value="${esc(l.prog)}"></label>
            <button type="button" class="quick-btn" id="edToday">Today</button>
            <button type="button" class="quick-btn" id="edNoProg">Still waiting</button>
          </div>
        </div>
        <section class="lt-tc" id="edTc" aria-label="Thread card"></section>
        <div class="lt-dlg-grid">
          <label class="field"><span class="field-label">Lot date</span><input class="input" type="date" id="edDate" value="${esc(l.date)}"></label>
          <label class="field"><span class="field-label">Party</span><input class="input" id="edParty" list="ltParties" value="${esc(l.party)}"></label>
          <label class="field"><span class="field-label">Party challan number</span><input class="input" id="edPo" value="${esc(l.po)}"></label>
          <label class="field"><span class="field-label">D. No.</span><input class="input" id="edDno" value="${esc(l.dno)}"></label>
          <label class="field"><span class="field-label">PCS</span><input class="input" id="edPcs" value="${esc(l.pcs)}"></label>
          <label class="field"><span class="field-label">Rate</span><input class="input" id="edRate" inputmode="decimal" value="${l.rate || ""}" placeholder="–"></label>
          <label class="field"><span class="field-label">Lot in company</span><select class="input" id="edLotIn">${options(cos, l.lotIn, "Choose…")}</select></label>
          <label class="field"><span class="field-label">Company doing the work</span><select class="input" id="edCompany">${options(cos, l.company, "Choose…")}</select></label>
          <label class="field lt-f-wide"><span class="field-label">Note</span><textarea class="input" id="edNote" rows="2">${esc(l.note)}</textarea></label>
        </div>
        <div class="field"><span class="field-label" id="edDoneLbl">Lot</span>
          <div class="seg" role="radiogroup" aria-labelledby="edDoneLbl">${doneSeg.map(([v, t]) => `<button type="button" role="radio" data-done="${v}" aria-checked="${l.done === v}">${t}</button>`).join("")}</div></div>
        <p class="lt-err" id="edErr" role="alert" hidden></p>
      </div>
      <div class="lt-dlg-foot">
        <button type="button" class="btn btn-danger" id="edDelete">Delete</button>
        <span class="lt-dlg-gap"></span>
        <button type="button" class="btn" data-dlg-close>Cancel</button>
        <button type="submit" class="btn btn-primary" id="edSave">Save</button>
      </div>`;
    ui.tc = { open: false, draft: blankDraft(), party: null, note: null };
    edRateHint();
    drawTc();
    const dlg = $("#ltDlg");
    if (!dlg.open) dlg.showModal();
    (focusProgram ? (l.khata ? $("#edProg") : $("#edKhata")) : $("#edKhata")).focus();
    if (focusProgram && !l.prog) $("#edProg").value = todayIso();
  }
  // ---------------------------------------------------------------------------
  // Thread card inside the Program box (owner, 13 Dec 2026). The lot's D. No. is the thread card's design number:
  // a design already in Thread cards shows its card (preview, print); a new one can be typed here and is saved into
  // the same design list as Thread cards → Design dashboard (same checks as New design there). Optional.
  // ---------------------------------------------------------------------------
  const TC_ROWS = 12;
  const BLOUSE_TXT = { Patta: "Patta Blouse", Back: "Back Blouse", Allover: "Allover", AlloverBlouse: "Allover Blouse" };
  const blankDraft = () => ({ bobbin: "", blouse: "", qty: Cards ? { ...Cards.DEFAULT_QTY } : {}, rows: Array.from({ length: TC_ROWS }, () => ({ p: "", c: "", pa: "", b: "", fb: "", s1: "", s2: "", ao: "" })) });
  /** The lot as typed in the dialog right now (for the card's PARTY, Piece, Date, NOTE). */
  /** Empty Rate box in the lot window: shows the rate used instead (Jobwork, else another lot). */
  function edRateHint() {
    const box = $("#edRate"); if (!box) return;
    const r = jobRates(ui.edit)($("#edParty").value, $("#edDno").value, $("#edCompany").value);
    box.placeholder = r ? `${num(r.rate)} (${r.lot ? "earlier lot" : "Jobwork"})` : "–";
  }
  const lotFromForm = () => ({ party: $("#edParty").value.trim().toUpperCase(), po: $("#edPo").value.trim(), khata: $("#edKhata").value.trim().toUpperCase(), pcs: $("#edPcs").value.trim(), prog: $("#edProg").value, note: $("#edNote").value.trim(), dno: $("#edDno").value.trim() });
  const tcLanes = (blouse) => blouse === "Allover" ? [["p", "Pallu / SKT"]]
    : blouse === "AlloverBlouse" ? [["p", "Pallu / SKT"], ["c", "C Pallu"]].concat(Cards.AB_COLS) // owner, 19 Dec 2026
    : [["p", "Pallu / SKT"], ["c", "C Pallu"]].concat(blouse ? [[blouse === "Back" ? "b" : "pa", BLOUSE_TXT[blouse]]] : []);
  const draftUsed = (dr) => !!(dr.bobbin.trim() || dr.blouse || dr.rows.some((r) => Cards.COLS.some((k) => String(r[k] || "").trim())));
  /** Read the typed thread card boxes into ui.tc.draft. */
  function readTc() {
    if (!ui.tc || !ui.tc.open) return;
    const dr = ui.tc.draft;
    const bob = $("#tcBobbin"); if (bob) dr.bobbin = bob.value;
    $$("#edTc [data-tq]").forEach((i) => (dr.qty[i.dataset.tq] = i.value));
    $$("#edTc [data-tk]").forEach((i) => (dr.rows[Number(i.dataset.ti)][i.dataset.tk] = i.value));
  }
  function drawTc() {
    const box = $("#edTc");
    if (!box || !ui.tc) return;
    const no = $("#edDno") ? $("#edDno").value.trim() : "";
    if (!Cards || !no) { box.hidden = true; box.innerHTML = ""; return; }
    box.hidden = false;
    const cd = Cards.load();
    const d = Cards.get(cd, no);
    const head = (sub) => `<div class="lt-tc-head"><span class="field-label">Thread card</span><span class="lt-tc-sub">${sub}</span></div>`;
    if (d) {
      const n = Cards.card(d, d.blouse).count;
      box.innerHTML = `${head(`Design <b>${esc(d.no)}</b> is in Thread cards`)}
        <div class="lt-tc-found">
          <p><b>${esc(BLOUSE_TXT[d.blouse] || "No blouse chosen")}</b> · ${plural(n, "needle")}${d.bobbin ? ` · bobbin <b>${esc(d.bobbin)}</b>` : ""}</p>
          <div class="lt-tc-acts"><button type="button" class="btn" data-tc-preview>Preview card</button><button type="button" class="btn" data-tc-print>Print card</button></div>
        </div>
        ${partyRow()}
        ${noteRow(cd, d)}
        <p class="hint">Pieces and program date come from this lot. Change the threads in Thread cards → Design dashboard.</p>`;
      return;
    }
    if (!ui.tc.open) {
      box.innerHTML = `${head(`Design <b>${esc(no.toUpperCase())}</b> is not in Thread cards yet`)}
        <div class="lt-tc-found"><p>Add its threads now, or later in Thread cards. You can program the lot without it.</p>
          <div class="lt-tc-acts"><button type="button" class="btn btn-primary" data-tc-open>${ICON.plus}Add thread card</button></div></div>`;
      return;
    }
    const dr = ui.tc.draft;
    const lanes = tcLanes(dr.blouse);
    const threads = Cards.threads(cd);
    box.innerHTML = `${head(`New design <b>${esc(no.toUpperCase())}</b> · saved into Thread cards with this lot`)}
      <div class="lt-tc-form">
        <div class="lt-tc-top">
          <div class="field"><label class="field-label" for="tcBobbin">Bobbin colour</label>${window.CardsUI.bobField("tcBobbin", dr.bobbin, Cards.bobbinChoices(cd))}</div>
          <div class="field"><span class="field-label" id="tcBlLbl">Blouse</span>
            <div class="seg" role="radiogroup" aria-labelledby="tcBlLbl">${Cards.BLOUSES.map((b) => `<button type="button" role="radio" data-tc-blouse="${b}" aria-checked="${dr.blouse === b}">${BLOUSE_TXT[b]}</button>`).join("")}</div></div>
        </div>
        ${dr.blouse === "Allover" ? `<p class="hint">Allover prints only Pallu / SKT: no C Pallu, no blouse column and no counts.</p>` : `<div class="lt-tc-qty">
          <span class="field-label">Card counts <span class="opt">printed at the top of the card</span></span>
          <div class="lt-tc-qrow">${Cards.QTY.map(([k, label]) => `<label class="field"><span class="field-label">${label}</span><input class="input" inputmode="text" maxlength="${k === "b" ? 12 : 6}" style="text-transform:uppercase" data-tq="${k}" value="${esc(dr.qty[k])}"></label>`).join("")}</div></div>`}
        <div class="lt-tc-needles">
          <span class="field-label">Threads, one line per needle${dr.blouse ? "" : ` <span class="opt">choose the blouse to get its column</span>`}</span>
          <table class="lt-tc-table"><thead><tr><th>Needle</th>${lanes.map(([, l]) => `<th>${esc(l)}</th>`).join("")}</tr></thead>
          <tbody>${dr.rows.map((r, i) => `<tr><th>${i + 1}</th>${lanes.map(([k, l]) => `<td><input class="input" list="tcThreads" data-tk="${k}" data-ti="${i}" value="${esc(r[k])}" aria-label="Needle ${i + 1} ${esc(l)}"></td>`).join("")}</tr>`).join("")}</tbody></table>
          <datalist id="tcThreads">${threads.map((t) => `<option value="${esc(t)}">`).join("")}</datalist>
          <button type="button" class="btn btn-sm" data-tc-add${dr.rows.length >= Cards.MAX_NEEDLES ? " disabled" : ""}>${ICON.plus}Add needle</button>
        </div>
        ${partyRow()}
        ${noteRow(cd, d)}
        <div class="lt-tc-acts"><button type="button" class="btn" data-tc-preview>Preview card</button><button type="button" class="btn" data-tc-cancel>Don't add thread card</button></div>
      </div>`;
  }
  /** Party name printed on the card instead of the real one (owner, 19 Dec 2026): print only, never saved.
   *  ui.tc.party: null = card shows the lot's party; a string = the name typed for this print. */
  function partyRow() {
    const real = $("#edParty") ? $("#edParty").value.trim().toUpperCase() : "";
    if (ui.tc.party == null) return `<div class="lt-tc-party"><button type="button" class="quick-btn" data-tc-party>Change party name</button></div>`;
    return `<div class="lt-tc-party is-on">
        <label class="field"><span class="field-label">Party name on the card <span class="opt">print only · lot keeps ${esc(real || "its party")}</span></span>
          <input class="input" id="tcParty" value="${esc(ui.tc.party)}" maxlength="60" autocomplete="off" placeholder="Name to print"></label>
        <button type="button" class="quick-btn" data-tc-party-off>Use real name</button></div>`;
  }
  /** Note for the card's NOTE box (owner, 2 Jan 2027): print only, never saved, and not the lot's own note.
   *  ui.tc.note: null = the design's note from Thread cards; a string = typed for this print ("" prints an empty box). */
  function noteRow(cd, d) {
    if (!Cards.noteField(cd.layout)) return "";
    return `<label class="field lt-tc-note"><span class="field-label">Note on the card <span class="opt">this print only · empty = write by hand</span></span>
          <input class="input" id="tcNote" value="${esc(ui.tc.note ?? (d && d.remark) ?? "")}" maxlength="${Cards.MAX_REMARK}" autocomplete="off"></label>`;
  }
  /** The design typed in the dialog, in the saved shape (for the preview, before it is saved). */
  function draftDesign(no) {
    const dr = ui.tc.draft;
    const qty = {};
    for (const [k] of Cards.QTY) { const v = Cards.qtyVal(k, dr.qty[k]); qty[k] = v === null ? Cards.DEFAULT_QTY[k] : v; } // 1.5 or a BLOUSE word allowed (owner, 19 Dec 2026)
    return { no: Cards.normNo(no), bobbin: dr.bobbin.trim().toUpperCase(), blouse: dr.blouse, qty,
      rows: dr.rows.map((r) => { const o = {}; for (const k of Cards.COLS) { const v = String(r[k] || "").trim(); if (v || ["p", "c", "pa", "b"].includes(k)) o[k] = v; } return o; })
        .filter((r) => Cards.COLS.some((k) => r[k])) };
  }
  /** Card model for Thread cards' preview / print: this lot's party, pieces, date, note + the design. */
  function cardModel() {
    const lot = lotFromForm();
    const shown = ui.tc && ui.tc.party != null ? ui.tc.party.trim().toUpperCase() : "";
    if (shown) lot.party = shown; // print-only party name; the lot is not changed
    const cd = Cards.load();
    const saved = Cards.get(cd, lot.dno);
    let design = saved;
    if (!saved) {
      readTc();
      if (!ui.tc.draft.blouse) return { error: "Choose the blouse first (Patta, Back, Allover or Allover Blouse)." };
      design = draftDesign(lot.dno);
      if (!design.rows.length) return { error: "Type at least one thread first." };
    }
    const vals = Lots.cardVals(lot, cd.layout, todayIso()), nf = Cards.noteField(cd.layout);
    if (nf && ui.tc && ui.tc.note != null) vals[nf.id] = ui.tc.note;
    return { m: { no: design.no, blouse: design.blouse || "Patta", vals, side: {}, design } };
  }
  function previewCard() {
    if (!window.CardsUI || !window.CardsUI.cardHTML) return toast("Thread cards did not load. Reload the page.", true);
    const r = cardModel();
    if (r.error) return toast(r.error, true);
    const dlg = $("#ltCardDlg");
    $("#ltCardBody").innerHTML = `
      <div class="lt-dlg-head"><div><span class="lt-dlg-kicker">Card preview · as it prints</span><h2 id="ltCardTitle">Design ${esc(r.m.no)}</h2></div>
        <button type="button" class="icon-btn" data-card-close aria-label="Close">${ICON.x}</button></div>
      <div class="lt-dlg-body"><div class="mk-preview lt-card-prev">${window.CardsUI.cardHTML(r.m)}</div>
        ${Cards.get(Cards.load(), r.m.no) ? "" : `<p class="hint">Not saved yet: the design is saved into Thread cards when you press Save on the lot.</p>`}</div>
      <div class="lt-dlg-foot"><span class="lt-dlg-gap"></span><button type="button" class="btn" data-card-close>Close</button><button type="button" class="btn btn-primary" data-tc-print>Print card</button></div>`;
    if (!dlg.open) dlg.showModal();
  }
  function printLotCard() {
    if (!window.CardsUI || !window.CardsUI.printCard) return toast("Thread cards did not load. Reload the page.", true);
    const r = cardModel();
    if (r.error) return toast(r.error, true);
    window.CardsUI.printCard(r.m);
  }
  function saveEdit() {
    const done = ($("#ltDlgForm [data-done][aria-checked='true']") || {}).dataset?.done || "";
    const patch = { date: $("#edDate").value, party: $("#edParty").value, po: $("#edPo").value, dno: $("#edDno").value, pcs: $("#edPcs").value, rate: $("#edRate").value,
      lotIn: $("#edLotIn").value, company: $("#edCompany").value, khata: $("#edKhata").value, prog: $("#edProg").value, note: $("#edNote").value, done };
    // No khata typed: the program date is cleared and the lot stays waiting, so the other changes still save
    // (owner, 26 Dec 2026: the Program button fills today's date, and Save used to stop on the empty khata).
    const dropProg = !patch.khata.trim() && !!patch.prog;
    if (dropProg) patch.prog = "";
    const err = $("#edErr");
    // New thread card typed in the Program box: check it before anything is saved (owner, 13 Dec 2026)
    let newCard = null;
    if (Cards && ui.tc && ui.tc.open) {
      readTc();
      const cd = Cards.load();
      const no = patch.dno.trim();
      if (no && !Cards.get(cd, no) && draftUsed(ui.tc.draft)) {
        const dr = ui.tc.draft;
        const r = Cards.saveDesign(cd, null, { no, bobbin: dr.bobbin, blouse: dr.blouse, qty: dr.qty, rows: dr.rows });
        if (!r.ok) { err.hidden = false; err.textContent = `Thread card: ${r.error}`; const f = $("#edTc input, #edTc button"); if (f) f.focus(); return; }
        newCard = { cd, no: r.design.no };
      }
    }
    const was = copy(Lots.get(data, ui.edit) || {});
    const res = Lots.updateLot(data, ui.edit, patch);
    if (!res.ok) {
      err.hidden = false; err.textContent = res.error;
      const el = $({ date: "#edDate", party: "#edParty", po: "#edPo", dno: "#edDno", pcs: "#edPcs", rate: "#edRate", lotIn: "#edLotIn", company: "#edCompany", khata: "#edKhata", prog: "#edProg", note: "#edNote" }[res.field] || "#edParty");
      if (el) el.focus();
      return;
    }
    billsFollow(was, res.lot);
    persist();
    let cardMsg = "";
    if (newCard) {
      if (Cards.save(newCard.cd)) { cardMsg = ` Design ${newCard.no} added to Thread cards.`; const c = $("#ctDesigns"); if (c) c.textContent = Object.keys(newCard.cd.designs).length || ""; }
      else cardMsg = " The thread card could not be saved in this browser.";
    }
    $("#ltDlg").close();
    const st = Lots.status(res.lot);
    toast((st === "program" ? `Saved: ${res.lot.party} ${res.lot.dno} goes to the machine on ${Lots.fmtShort(res.lot.prog)} (${res.lot.khata}).` : `Saved: ${res.lot.party} ${res.lot.dno}.${dropProg ? " No khata, so it is still waiting." : ""}`) + cardMsg, !!newCard && !cardMsg.startsWith(" Design"));
    afterChange(res.lot.id);
  }
  function afterChange(focusId) {
    fillLists(); navCounts();
    if (ui.tab === "list") renderList();
    if (ui.tab === "wait") renderWait();
    if (ui.tab === "del") renderDel();
    if (ui.tab === "sum") renderSum();
    if (focusId) { const tr = $(`#page-lots tr[data-id="${focusId}"]`); if (tr) tr.focus({ preventScroll: false }); }
  }

  // ---------------------------------------------------------------------------
  // Excel in and out
  // ---------------------------------------------------------------------------
  async function readFile(file) {
    if (!window.XLSX) return toast("The Excel reader did not load. Reload the page and try again.", true);
    try {
      const wb = window.XLSX.read(await file.arrayBuffer(), { type: "array" });
      const sheets = Lots.sheetList(wb, window.XLSX);
      if (!sheets.length) return toast("No lot sheet found. The sheet needs the columns PARTY NAME and PCS in row 1.", true);
      ui.imp = { wb, sheets, file: file.name, pick: new Set(), step: "pick" };
      drawImport();
      $("#ltImpDlg").showModal();
    } catch (e) { toast("Could not read this file. Is it an Excel file (.xlsx)?", true); }
  }
  function drawImport() {
    const imp = ui.imp, box = $("#ltImpBody");
    if (imp.step === "pick") {
      box.innerHTML = `<div class="lt-dlg-head"><div><span class="lt-dlg-kicker">Import lot Excel</span><h2 id="ltImpTitle">${esc(imp.file)}</h2></div><button type="button" class="icon-btn" data-imp-close aria-label="Close">${ICON.x}</button></div>
        <div class="lt-dlg-body"><p class="field-label">Pick the months to bring in</p>
          <div class="lt-imp-list">${imp.sheets.map((s) => `<label class="lt-imp-sheet${imp.pick.has(s.name) ? " on" : ""}"><input type="checkbox" data-sheet="${esc(s.name)}"${imp.pick.has(s.name) ? " checked" : ""}><b>${esc(s.name)}</b><small>${plural(s.rows, "row")}</small></label>`).join("")}</div>
          <p class="hint">GIVEN DATE in the Excel becomes <b>Program date</b>. Lots already in the app are not added twice.</p></div>
        <div class="lt-dlg-foot"><span class="lt-dlg-gap"></span><button type="button" class="btn" data-imp-close>Cancel</button><button type="button" class="btn btn-primary" id="impRead"${imp.pick.size ? "" : " disabled"}>Check ${imp.pick.size ? plural(imp.pick.size, "month") : "months"}</button></div>`;
      return;
    }
    const p = imp.parsed, info = p.info;
    const trial = Lots.ensureShape(JSON.parse(JSON.stringify(data)));
    const dry = Lots.importLots(trial, p.lots, imp.file);
    imp.dry = dry;
    box.innerHTML = `<div class="lt-dlg-head"><div><span class="lt-dlg-kicker">Import lot Excel · ${esc(info.sheets.join(", "))}</span><h2 id="ltImpTitle">Ready to add ${plural(dry.added, "lot")}</h2></div><button type="button" class="icon-btn" data-imp-close aria-label="Close">${ICON.x}</button></div>
      <div class="lt-dlg-body">
        <dl class="lt-imp-facts">
          <div><dt>Lots read</dt><dd>${num(info.rows)}</dd></div>
          <div><dt>Pieces</dt><dd>${num(info.pcs)}</dd></div>
          <div><dt>Still waiting</dt><dd>${num(info.waiting)}</dd></div>
          <div><dt>Lot return · all clear</dt><dd>${num(info.returns)} · ${num(info.clear)}</dd></div>
          <div><dt>Already in the app</dt><dd>${num(dry.skipped)}</dd></div>
        </dl>
        ${info.fixed ? `<p class="hint">${plural(info.fixed, "row")} had a date typed as text. The app read it and kept the original in the note.</p>` : ""}
        ${info.skipped.length ? `<div class="lt-imp-skip"><b>${plural(info.skipped.length, "row")} could not be read and will be left out:</b><ul>${info.skipped.slice(0, 12).map((x) => `<li>${esc(x.sheet)} row ${x.row}: ${esc(x.why)}</li>`).join("")}</ul></div>` : ""}
      </div>
      <div class="lt-dlg-foot"><button type="button" class="btn" id="impBack">Back</button><span class="lt-dlg-gap"></span><button type="button" class="btn" data-imp-close>Cancel</button>
        <button type="button" class="btn btn-primary" id="impGo"${dry.added ? "" : " disabled"}>${dry.added ? `Add ${plural(dry.added, "lot")}` : "Nothing new to add"}</button></div>`;
  }
  function doImport() {
    const imp = ui.imp;
    const r = Lots.importLots(data, imp.parsed.lots, imp.file);
    persist();
    $("#ltImpDlg").close();
    ui.imp = null;
    toast(`${plural(r.added, "lot")} added from the Excel${r.skipped ? `, ${num(r.skipped)} were already in the app` : ""}.`);
    ui.tab = "list"; ui.status = "all"; ui.month = ""; ui.q = ""; ui.khata = ""; ui.company = "";
    if (location.hash !== "#lots/list") location.hash = "#lots/list"; else render();
  }
  function exportExcel() {
    if (!window.XLSX) return toast("The Excel writer did not load. Reload the page and try again.", true);
    const list = ui.tab === "wait" ? Lots.filter(data, { status: "waiting", oldestFirst: true }) : Lots.filter(data, listFilter({ strictMonth: true }));
    if (!list.length) return toast("No lots to download for this view.", true);
    const X = window.XLSX, wb = X.utils.book_new();
    const MON = ["JAN", "FEB", "MAR", "APR", "MAY", "JUNE", "JULY", "AUG", "SEP", "OCT", "NOV", "DEC"];
    const byMonth = new Map();
    for (const l of list) { const m = Lots.monthOf(l); if (!byMonth.has(m)) byMonth.set(m, []); byMonth.get(m).push(l); }
    for (const m of [...byMonth.keys()].sort()) {
      const rows = Lots.exportRows(Lots.sortLots(byMonth.get(m), true));
      const ws = X.utils.aoa_to_sheet(rows);
      ws["!cols"] = [10, 22, 16, 16, 12, 14, 8, 12, 13, 40, 11].map((w) => ({ wch: w }));
      X.utils.book_append_sheet(wb, ws, m ? `${MON[Number(m.slice(5)) - 1]}-${m.slice(2, 4)}` : "NO DATE");
    }
    X.writeFile(wb, `LOT UPDATE ${todayIso()}.xlsx`);
    toast(`Downloaded ${plural(list.length, "lot")} in ${plural(byMonth.size, "month sheet")}.`);
  }

  // ---------------------------------------------------------------------------
  // Events (bound once)
  // ---------------------------------------------------------------------------
  // ---------------------------------------------------------------------------
  // Keyboard and mouse (owner, 17 Dec 2026: "less mouse"). On every list: ↑ ↓ move, Home / End, Page Up / Down,
  // Enter or double click opens, a single click only selects. Waiting: Space picks, P programs. Month sheet: ← →
  // change the month. Anywhere on the Lot update pages: 1–7 open the tabs, / goes to the search box, N = new lot.
  // ---------------------------------------------------------------------------
  const isTouch = (e) => e.pointerType === "touch" || (window.matchMedia && matchMedia("(hover: none)").matches);
  /** Open a row: Delivery → the Deliver box; every other list → the lot box. */
  function openRow(id) { if (ui.tab === "del") openDeliver(id); else openEdit(id); }
  const searchBox = () => (ui.tab === "list" ? $("#ltQ") : ui.tab === "del" ? $("#delQ") : null);
  function focusFirstRow() {
    const r = $(`#page-lots .lt-panel:not([hidden]) tr.lt-row[data-id]`);
    if (r) r.focus({ preventScroll: false });
  }
  const KEY_TABS = ["list", "new", "wait", "del", "sum"];
  const KEY_HINT = {
    list: "<kbd>↑</kbd><kbd>↓</kbd> move · <kbd>Enter</kbd> or double click opens · <kbd>P</kbd> program · <kbd>/</kbd> search · <kbd>1</kbd>–<kbd>7</kbd> tabs · <kbd>N</kbd> new lot",
    wait: "<kbd>↑</kbd><kbd>↓</kbd> move · <kbd>Space</kbd> pick · <kbd>P</kbd> or <kbd>Enter</kbd> program · <kbd>1</kbd>–<kbd>7</kbd> tabs · <kbd>N</kbd> new lot",
    del: "<kbd>↑</kbd><kbd>↓</kbd> move · <kbd>Enter</kbd> or double click delivers · <kbd>/</kbd> search · <kbd>1</kbd>–<kbd>7</kbd> tabs",
    sum: "<kbd>↑</kbd><kbd>↓</kbd> move · <kbd>←</kbd><kbd>→</kbd> month · <kbd>Enter</kbd> or double click opens · <kbd>1</kbd>–<kbd>7</kbd> tabs",
    new: "<kbd>Enter</kbd> next box · <kbd>↑</kbd><kbd>↓</kbd> line above / below",
  };
  /** Page keys when nothing is being typed and no box is open. */
  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || document.documentElement.classList.contains("picking")) return;
    const lots = $("#page-lots"), cardsPage = $("#page-cards");
    const onLots = lots && !lots.hidden, onCards = cardsPage && !cardsPage.hidden;
    if (!onLots && !onCards) return;
    const tg = e.target;
    if (tg && (tg.closest("input, textarea, select, [contenteditable='true']") || tg.closest("dialog"))) return;
    if (document.querySelector("dialog[open]")) return;
    const digit = /^[1-7]$/.test(e.key) ? Number(e.key) : /^(Digit|Numpad)[1-7]$/.test(e.code || "") && !e.shiftKey ? Number(e.code.slice(-1)) : 0;
    if (digit) {
      e.preventDefault();
      const n = digit;
      location.hash = n <= 5 ? "#lots/" + KEY_TABS[n - 1] : n === 6 ? "#cards/make" : "#cards/dash";
      return;
    }
    if (!onLots) return;
    if (e.key === "/" || (e.code === "Slash" && !e.shiftKey) || e.code === "NumpadDivide") { const q = searchBox(); if (q) { e.preventDefault(); q.focus(); q.select(); } return; }
    if (e.key === "n" || e.key === "N" || e.code === "KeyN") { e.preventDefault(); location.hash = "#lots/new"; }
  });

  function bind() {
    const page = $("#page-lots");
    let qTimer;
    page.addEventListener("input", (e) => {
      if (e.target.id === "ltQ") { clearTimeout(qTimer); qTimer = setTimeout(() => { ui.q = e.target.value; ui.limit = 300; $("#ltClear").hidden = !(ui.q || ui.month || ui.khata || ui.company || ui.status !== "all"); drawList(); }, 120); }
      if (e.target.closest("#ltNewForm")) {
        const inp = e.target;
        if (inp.dataset.k === "rate") ui.lines[Number(inp.closest("tr").dataset.i)].typed = true;
        readNew();
        if (inp.id === "nwLotIn" && !ui.companyTouched) { $("#nwCompany").value = inp.value; ui.head.company = inp.value; }
        fillRates(); newTotal();
      }
    });
    page.addEventListener("change", (e) => {
      const id = e.target.id;
      if (id === "ltMonth" || id === "ltKhata" || id === "ltCompany") { ui[{ ltMonth: "month", ltKhata: "khata", ltCompany: "company" }[id]] = e.target.value; ui.limit = 300; renderList(); }
      if (id === "nwCompany") ui.companyTouched = !!e.target.value;
      if (id === "nwLotIn" && !ui.companyTouched) { $("#nwCompany").value = e.target.value; ui.head.company = e.target.value; }
      if (e.target.closest("#ltNewForm")) {
        readNew();
        setTimeout(() => { if ($("#ltNewForm")) { fillRates(); newTotal(); } }, 0); // after the focus has moved: an emptied Rate box gets the known rate back
      }
      if (e.target.dataset.pick) { e.target.checked ? ui.pick.add(e.target.dataset.pick) : ui.pick.delete(e.target.dataset.pick); pickInfo(); }
      if (id === "wtAll") { $$("[data-pick]").forEach((b) => { b.checked = e.target.checked; e.target.checked ? ui.pick.add(b.dataset.pick) : ui.pick.delete(b.dataset.pick); }); pickInfo(); }
      if (id === "wtKhata") ui.bulkKhata = e.target.value;
      if (id === "wtDate") ui.bulkDate = e.target.value;
      if (id === "smMonth") { ui.sumMonth = e.target.value; renderSum(); }
      if (id === "msFy") { ui.sumFy = e.target.value; ui.sumMonth = null; renderSum(); }
    });
    page.addEventListener("input", (e) => { if (e.target.id === "delQ") { ui.delQ = e.target.value; clearTimeout(qTimer); qTimer = setTimeout(() => { renderDel(); const q = $("#delQ"); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } }, 150); } });
    page.addEventListener("click", (e) => {
      const dv = e.target.closest("[data-del-view]");
      if (dv) { ui.delView = dv.dataset.delView; renderDel(); return; }
      const db = e.target.closest("[data-deliver]");
      if (db) { openDeliver(db.dataset.deliver); return; }
      const t = e.target;
      if (t.closest("[data-lt-import]")) { $("#ltFile").value = ""; $("#ltFile").click(); return; }
      if (t.closest("[data-lt-export]")) { exportExcel(); return; }
      const st = t.closest("[data-status]");
      if (st) { ui.status = st.dataset.status; ui.limit = 300; renderList(); return; }
      if (t.closest("#ltClear, [data-lt-clear]")) { ui.q = ""; ui.month = ""; ui.khata = ""; ui.company = ""; ui.status = "all"; renderList(); $("#ltQ").focus(); return; }
      if (t.closest("[data-lt-more]")) { ui.limit = Infinity; drawList(); return; }
      const pg = t.closest("[data-prog]");
      if (pg) { openEdit(pg.dataset.prog, true); return; }
      if (t.closest("#nwAdd")) { readNew(); ui.lines.push(blankLine()); drawLines([ui.lines.length - 1, "dno"]); return; }
      const rm = t.closest("[data-rm]");
      if (rm) { readNew(); ui.lines.splice(Number(rm.dataset.rm), 1); if (!ui.lines.length) ui.lines.push(blankLine()); drawLines(); return; }
      if (t.closest("#nwCopyPcs")) {
        readNew();
        const first = ui.lines.find((x) => String(x.pcs).trim());
        if (!first) { toast("Type the pieces on the first line, then press this.", true); $('#nwLines [data-k="pcs"]').focus(); return; }
        // Fill the empty pieces on lines that have a design number (or on every line when none has one yet).
        const anyDno = ui.lines.some((x) => String(x.dno).trim());
        ui.lines.forEach((x) => { if (!String(x.pcs).trim() && (!anyDno || String(x.dno).trim())) x.pcs = first.pcs; });
        drawLines(); return;
      }
      if (t.closest("#nwReset")) { if (!confirm("Clear the whole form?")) return; ui.head = { date: todayIso(), party: "", po: "", lotIn: "", company: "" }; ui.companyTouched = false; ui.lines = [blankLine(), blankLine(), blankLine(), blankLine()]; renderNew(); $("#nwParty").focus(); return; }
      if (t.closest("#wtSend")) return sendPicked();
      if (t.closest("#msDownload")) { downloadSheet(); return; }
      if (t.closest("#smPrev, #smNext")) { if (!ui.sumMonth) return; ui.sumMonth = shiftMonth(ui.sumMonth, t.closest("#smPrev") ? -1 : 1); ui.sumFy = Lots.fyOf(ui.sumMonth); renderSum(); return; }
      // A click selects the row (keys carry on from it); a double click or Enter opens it. On a touch screen one tap opens.
      const row = t.closest("tr.lt-row[data-id]");
      if (row && !t.closest("input, button, a, label")) { if (isTouch(e)) openRow(row.dataset.id); else row.focus({ preventScroll: true }); }
    });
    page.addEventListener("dblclick", (e) => {
      const row = e.target.closest("tr.lt-row[data-id]");
      if (row && !e.target.closest("input, button, a, label")) { e.preventDefault(); openRow(row.dataset.id); }
    });
    page.addEventListener("submit", (e) => { if (e.target.id === "ltNewForm") { e.preventDefault(); saveNew(); } });

    // Keys: register / waiting rows (↑ ↓ Enter P), new-lot lines (Enter / ↑ ↓ move by line)
    page.addEventListener("keydown", (e) => {
      const inp = e.target.closest("#nwLines [data-k]");
      if (inp) {
        const tr = inp.closest("tr"), i = Number(tr.dataset.i), k = inp.dataset.k;
        const go = (j, col = k) => { readNew(); if (j >= ui.lines.length) { ui.lines.push(blankLine()); drawLines([j, col]); } else if (j >= 0) { const el = $(`#nwLines tr[data-i="${j}"] [data-k="${col}"]`); if (el) el.focus(); } };
        // Enter: D.No → PCS on the same line; from PCS (or any later box) to the next line's D.No.
        if (e.key === "Enter") { e.preventDefault(); 
          if (k === "dno") { const p = $('[data-k="pcs"]', tr); if (p) p.focus(); }
          else if (k === "pcs" && ui.lines[i].dno.trim() && !String(ui.lines[i].rate).trim()) $('[data-k="rate"]', tr).focus(); // new design: ask its rate
          else go(i + 1, "dno");
          return; }
        if (e.key === "ArrowDown" && inp.type !== "date") { e.preventDefault(); go(i + 1); return; }
        if (e.key === "ArrowUp" && inp.type !== "date") { e.preventDefault(); go(i - 1); return; }
        return;
      }
      if (e.target.closest("#ltNewForm") && e.key === "Enter" && e.target.tagName === "INPUT") { e.preventDefault(); const f = $('#nwLines [data-k="dno"]'); if (f) f.focus(); return; }
      if ((e.target.id === "ltQ" || e.target.id === "delQ") && e.key === "ArrowDown") { e.preventDefault(); focusFirstRow(); return; }
      if ((e.target.id === "ltQ" || e.target.id === "delQ") && e.key === "Escape" && e.target.value) { e.preventDefault(); e.target.value = ""; e.target.dispatchEvent(new Event("input", { bubbles: true })); return; }
      if (e.target.id === "wtKhata" && e.key === "Enter") { e.preventDefault(); sendPicked(); return; }
      const row = e.target.closest && e.target.closest("tr.lt-row[data-id]");
      if (!row || e.target !== row) return;
      const rows = $$("tr.lt-row[data-id]", row.closest("table"));
      const i = rows.indexOf(row);
      const jump = (j) => { const n = rows[Math.max(0, Math.min(rows.length - 1, j))]; if (n) n.focus(); };
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const n = rows[i + (e.key === "ArrowDown" ? 1 : -1)];
        if (n) n.focus();
        else if (e.key === "ArrowUp") { const q = searchBox(); if (q) q.focus(); }
      }
      else if (e.key === "Home") { e.preventDefault(); jump(0); }
      else if (e.key === "End") { e.preventDefault(); jump(rows.length - 1); }
      else if (e.key === "PageDown") { e.preventDefault(); jump(i + 10); }
      else if (e.key === "PageUp") { e.preventDefault(); jump(i - 10); }
      else if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && ui.tab === "sum" && ui.sumMonth) {
        // Month sheet: ← → step a month
        e.preventDefault(); ui.sumMonth = shiftMonth(ui.sumMonth, e.key === "ArrowLeft" ? -1 : 1); ui.sumFy = Lots.fyOf(ui.sumMonth); renderSum(); focusFirstRow();
      }
      else if (e.key === "Enter") { e.preventDefault(); openRow(row.dataset.id); }
      else if ((e.key === "p" || e.key === "P") && !e.ctrlKey && !e.metaKey) { const l = Lots.get(data, row.dataset.id); if (l && Lots.status(l) === "waiting") { e.preventDefault(); openEdit(l.id, true); } }
      else if (e.key === " " && ui.tab === "wait") { e.preventDefault(); const b = $("[data-pick]", row); if (b) { b.checked = !b.checked; b.dispatchEvent(new Event("change", { bubbles: true })); } }
    });
    // Mouse users get the row focus too, so the keys carry on from there.
    page.addEventListener("mousedown", (e) => { const row = e.target.closest("tr.lt-row[data-id]"); if (row && !e.target.closest("input, button, a, label")) setTimeout(() => row.focus({ preventScroll: true }), 0); });

    // Edit dialog
    const dlg = $("#ltDlg");
    dlg.addEventListener("click", (e) => {
      if (e.target === dlg || e.target.closest("[data-dlg-close]")) { dlg.close(); return; }
      if (e.target.closest("#edToday")) { $("#edProg").value = todayIso(); if (!$("#edKhata").value) $("#edKhata").focus(); return; }
      if (e.target.closest("#edNoProg")) { $("#edProg").value = ""; return; }
      // thread card part
      if (e.target.closest("[data-tc-open]")) { ui.tc.open = true; drawTc(); const b = $("#tcBobbin"); if (b) b.focus(); return; }
      if (e.target.closest("[data-tc-cancel]")) { ui.tc = { open: false, draft: blankDraft(), party: ui.tc.party, note: ui.tc.note }; drawTc(); return; }
      if (e.target.closest("[data-tc-party]")) { readTc(); ui.tc.party = ""; drawTc(); const p = $("#tcParty"); if (p) p.focus(); return; }
      if (e.target.closest("[data-tc-party-off]")) { readTc(); ui.tc.party = null; drawTc(); const b = $("#edTc [data-tc-party]"); if (b) b.focus(); return; }
      const tb = e.target.closest("[data-tc-blouse]");
      if (tb) { readTc(); ui.tc.draft.blouse = tb.dataset.tcBlouse; drawTc(); const f = $('#edTc [data-tk="p"]'); if (f) f.focus(); return; }
      if (e.target.closest("[data-tc-add]")) { readTc(); if (ui.tc.draft.rows.length < Cards.MAX_NEEDLES) ui.tc.draft.rows.push({ p: "", c: "", pa: "", b: "" }); drawTc(); const ins = $$('#edTc [data-tk="p"]'); if (ins.length) ins[ins.length - 1].focus(); return; }
      if (e.target.closest("[data-tc-preview]")) { previewCard(); return; }
      if (e.target.closest("[data-tc-print]")) { printLotCard(); return; }
      const d = e.target.closest("[data-done]");
      if (d) { $$("#ltDlgForm [data-done]").forEach((b) => b.setAttribute("aria-checked", String(b === d))); return; }
      if (e.target.closest("#edDelete")) {
        const l = Lots.get(data, ui.edit);
        const gone = (l && l.deliveries) || [], b = billsOf(gone);
        if (!l || !confirm(`Delete this lot?\n\n${l.party} · Party challan ${l.po || "—"} · D.No ${l.dno || "—"} · ${l.pcs} pcs${b.lines.length ? `\n\nIts ${b.lines.length === 1 ? "bill line" : `${b.lines.length} bill lines`} in Jobwork ${b.lines.length === 1 ? "is" : "are"} deleted too.` : ""}\n\nThis cannot be undone.`)) return;
        unbill(gone, b);
        Lots.removeLot(data, ui.edit); persist(); dlg.close(); toast("Lot deleted."); afterChange();
      }
    });
    $("#ltDlgForm").addEventListener("submit", (e) => { e.preventDefault(); saveEdit(); });
    // D. No. changed in the dialog: look the design up again (keeps what was typed for a new one)
    let dnoTimer;
    $("#ltDlgForm").addEventListener("input", (e) => { if (e.target.id === "tcParty" && ui.tc) ui.tc.party = e.target.value; if (e.target.id === "tcNote" && ui.tc) ui.tc.note = e.target.value; if (["edDno", "edParty", "edCompany"].includes(e.target.id)) edRateHint(); if (e.target.id === "edDno") { clearTimeout(dnoTimer); dnoTimer = setTimeout(() => { if (!ui.tc) return; readTc(); if (Cards && Cards.get(Cards.load(), e.target.value)) ui.tc.note = null; drawTc(); }, 250); } });
    // Enter in a thread box moves down the column instead of saving the lot
    $("#ltDlgForm").addEventListener("keydown", (e) => {
      if (e.key === "Enter" && ["tcParty", "tcNote"].includes(e.target.id)) { e.preventDefault(); return; }
      const i = e.target.closest && e.target.closest("#edTc [data-tk]");
      if (!i || e.key !== "Enter") return;
      e.preventDefault();
      const n = $(`#edTc [data-tk="${i.dataset.tk}"][data-ti="${Number(i.dataset.ti) + 1}"]`);
      if (n) n.focus();
    });
    // Card preview dialog (over the Program box)
    const cdlg = $("#ltCardDlg");
    cdlg.addEventListener("click", (e) => {
      if (e.target === cdlg || e.target.closest("[data-card-close]")) { cdlg.close(); return; }
      if (e.target.closest("[data-tc-print]")) printLotCard();
    });
    dlg.addEventListener("close", () => { const id = ui.edit; ui.edit = null; ui.tc = null; if (id) { const tr = $(`#page-lots tr[data-id="${id}"]`); if (tr) tr.focus({ preventScroll: true }); } });

    // Import dialog
    // Delivery dialog
    const ddlg = $("#ltDelDlg");
    ddlg.addEventListener("click", (e) => {
      if (e.target === ddlg || e.target.closest("[data-del-close]")) { ddlg.close(); return; }
      const de = e.target.closest("[data-del-edit]");
      if (de) { openDeliver(ui.deliver, de.dataset.delEdit); return; }
      if (e.target.closest("[data-del-cancel]")) { openDeliver(ui.deliver); return; }
      if (e.target.closest("[data-lot-edit]")) { openDeliver(ui.deliver, ui.delEdit, true); $("#dlPo").focus(); return; }
      if (e.target.closest("[data-lot-cancel]")) { openDeliver(ui.deliver, ui.delEdit); return; }
      if (e.target.closest("[data-lot-save]")) { saveDelLot(); return; }
      const ab = e.target.closest("[data-del-bill]");
      if (ab) { const l = Lots.get(data, ui.deliver), d = l && l.deliveries.find((x) => x.id === ab.dataset.delBill); if (d) { toast(billIt(l, d).trim()); persist(); openDeliver(ui.deliver); } return; }
      const rm = e.target.closest("[data-del-rm]");
      if (rm) {
        const gone = (Lots.get(data, ui.deliver)?.deliveries || []).filter((x) => x.id === rm.dataset.delRm), b = billsOf(gone);
        if (!confirm(`Delete this delivery?\n\nThe pieces go back to 'to deliver'.${b.lines.length && !b.full ? " Its bill line in Jobwork is deleted too." : ""}`)) return;
        unbill(gone, b);
        Lots.removeDelivery(data, ui.deliver, rm.dataset.delRm); persist(); afterChange(); openDeliver(ui.deliver);
      }
    });
    $("#ltDelForm").addEventListener("input", (e) => { if (e.target.id === "dvRate") $("#dvRateFrom")?.remove(); // typed over: the line no longer applies
      if (["dvWork", "dvPlain", "dvShort"].includes(e.target.id)) dvLeftInfo(); });
    // Enter in the lot boxes saves the lot, not the delivery
    $("#ltDelForm").addEventListener("keydown", (e) => { if (e.key === "Enter" && ["dlPo", "dlDno", "dlPcs"].includes(e.target.id)) { e.preventDefault(); saveDelLot(); } });
    $("#ltDelForm").addEventListener("submit", (e) => { e.preventDefault(); saveDelivery(); });
    ddlg.addEventListener("close", () => { const id = ui.deliver; ui.deliver = null; setTimeout(() => { const tr = (id && $(`#page-lots .lt-panel:not([hidden]) tr[data-id="${id}"]`)) || null; if (tr) tr.focus(); else focusFirstRow(); }, 0); });

    const imp = $("#ltImpDlg");
    imp.addEventListener("click", (e) => {
      if (e.target === imp || e.target.closest("[data-imp-close]")) { imp.close(); ui.imp = null; return; }
      if (e.target.closest("#impRead")) {
        const p = Lots.parseWorkbook(ui.imp.wb, window.XLSX, ui.imp.sheets.map((s) => s.name).filter((n) => ui.imp.pick.has(n)));
        if (!p.ok) return toast(p.error, true);
        ui.imp.parsed = p; ui.imp.step = "check"; drawImport(); return;
      }
      if (e.target.closest("#impBack")) { ui.imp.step = "pick"; drawImport(); return; }
      if (e.target.closest("#impGo")) doImport();
    });
    imp.addEventListener("change", (e) => {
      const s = e.target.dataset.sheet;
      if (!s) return;
      e.target.checked ? ui.imp.pick.add(s) : ui.imp.pick.delete(s);
      e.target.closest("label").classList.toggle("on", e.target.checked);
      const b = $("#impRead"); b.disabled = !ui.imp.pick.size; b.textContent = `Check ${ui.imp.pick.size ? plural(ui.imp.pick.size, "month") : "months"}`;
    });

    $("#ltFile").addEventListener("change", (e) => { const f = e.target.files && e.target.files[0]; if (f) readFile(f); });

    // Another browser tab changed the lots
    window.addEventListener("storage", (e) => { if (e.key === Lots.KEY && !$("#page-lots").hidden && !$("#ltDlg").open && ui.tab !== "new") render(); });
  }

  /** For Download backup / Restore backup. */
  function backupData() { return Lots.load(); }
  function restoreData(d) { data = Lots.ensureShape(JSON.parse(JSON.stringify(d))); persist(); }

  bind();
  navCounts();
  window.LotsUI = {
    tab: () => ui.tab,
    show(t) {
      ui.tab = TABS[t] ? t : ui.tab; render();
      setTimeout(() => {
        if (document.querySelector("dialog[open]")) return;
        if (ui.tab === "new") { const f = $("#nwParty"); if (f && !f.value) f.focus(); else { const d = $('#nwLines [data-k="dno"]'); if (d) d.focus(); } }
        else focusFirstRow();
      }, 0);
    },
    render, backupData, restoreData,
    /** Jobwork was saved: bill numbers typed there come back to their deliveries (js/lotbill.js). */
    billsBack(jd) { data = Lots.load(); if (window.LotBill.billsBack(window.Jobwork, jd, data.lots)) persist(); },
    /** Open one lot's window (from Find, js/search-ui.js). */
    open(id) { data = Lots.load(); openEdit(id); },
    /** Lot register filtered to one design, party, challan or khata (from Search). */
    find(q) { data = Lots.load(); ui.tab = "list"; ui.status = "all"; ui.month = ""; ui.khata = ""; ui.company = ""; ui.q = q; ui.limit = 300; render(); },
  };
})();
