/* EmbOS — UI */
(function () {
  "use strict";
  const { Engine, Store, Exporter } = window;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const WEEK = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  const inr = (n) => Number(n).toLocaleString("en-IN");
  const rupee = (n) => "₹" + inr(n);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const dShort = (iso) => { const [, m, d] = iso.split("-").map(Number); return `${String(d).padStart(2, "0")} ${SHORT[m - 1]}`; };
  const weekday = (iso) => WEEK[new Date(iso + "T00:00:00").getDay()];
  const parseNum = (s) => {
    const t = String(s ?? "").replace(/[,\s₹]/g, "");
    if (t === "") return null;
    return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : NaN;
  };

  // ---------- State ----------
  let state = Store.load();
  const firstRun = !state;
  // The June sample is loaded on a first run only when the app is not connected to the online database
  // (see the boot code at the end). Online, the data comes from the server.
  if (!state) state = Store.emptyState();
  Store.ensureShape(state); // older saved data gets the staff lists, rate history and attendance
  const SORT_DOWN = '<svg class="sort-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14"/><path d="m19 12-7 7-7-7"/></svg>';
  const SORT_UP = '<svg class="sort-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 7-7 7 7"/><path d="M12 19V5"/></svg>';
  const ui = { page: "dashboard", entryOpen: false, inline: null, machine: 1, flashSlot: null, liveSlot: null, filters: {}, sort: { key: "name", dir: 1 } }; // dashboard starts A to Z by name (owner, 30 Nov 2026)
  const SA = Engine.IS_SA;
  const FIRM = (window.EMBOS_FIRMS || {})[Engine.FIRM] || { name: "Shiv Trend", short: "ST" };
  // Added machines (owner, 2 Jan 2027): the machines of the month on screen, and the words for them in the texts.
  const LAST_M = Engine.BASE_MACHINES[Engine.BASE_MACHINES.length - 1];
  const machinesNow = () => Store.machinesIn(state, Y(), M());
  const addedNow = (test) => machinesNow().filter((k) => !Engine.BASE_MACHINES.includes(k) && (!test || test(k))).map((k) => `, M-${k}`).join("");
  const dayRateMachines = () => `M-1 to M-9${addedNow(Engine.paysDayRate)}`, bonusMachines = () => `M-10 to M-14${addedNow((k) => !Engine.paysDayRate(k))}`;
  // Firm 2 (SA) is kept in this browser only for now: the online database (Cloudflare) holds Firm 1 data.
  const Sync = SA ? null : window.Sync || null;
  const cloud = () => !!Sync && Sync.mode === "cloud";
  const persist = () => {
    const savedHere = Store.save(state);
    if (cloud()) Sync.push();
    else if (!savedHere) toast("Could not save in this browser. Changes will be lost on reload.", true);
  };
  const Y = () => state.year, M = () => state.month;

  // ---------- Toast ----------
  let toastTimer;
  function toast(msg, isError) {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.toggle("error", !!isError);
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (t.hidden = true), 3600);
  }

  // ---------- Machine lists ----------
  /** Every list of machines on the pages: new entry, move, Dashboard filter. Filled again when the month or the machines change. */
  let listsFor = "";
  function fillMachineLists() {
    const list = machinesNow(), key = list.join();
    if (key === listsFor) return;
    listsFor = key;
    list.forEach((k) => { if (k > 14) document.documentElement.style.setProperty(`--m${k}`, `var(--m${((k - 1) % 14) + 1})`); }); // M-15 on: the 14 colours again
    const pick = $("#machinePick"), on = pick.querySelector('[aria-checked="true"]'), chosen = on && on.dataset.value;
    pick.innerHTML = list.map((k) => `<button type="button" role="radio" data-value="${k}" aria-checked="${String(k) === chosen}" style="--route:var(--m${k})">M-${k}</button>`).join("");
    const mv = $("#mvMachine"), was = mv.value;
    mv.innerHTML = list.map((k) => `<option value="${k}">M-${k}</option>`).join("");
    if (list.includes(Number(was))) mv.value = was;
    const fl = $("#flMachine"), f = fl.value, all = fl.options[0].outerHTML;
    fl.innerHTML = all + list.map((k) => `<option value="${k}">M-${k}</option>`).join("");
    fl.value = list.includes(Number(f)) ? f : "";
    if (!fl.value && ui.filters) delete ui.filters.machine;
    $("#flMachinePick").innerHTML = `<button type="button" role="radio" data-value="" aria-checked="${!fl.value}" style="--route:var(--ink)">All</button>` +
      list.map((k) => `<button type="button" role="radio" data-value="${k}" aria-checked="${String(k) === fl.value}" style="--route:var(--m${k})">M-${k}</button>`).join("");
  }

  // ---------- Routing ----------
  // Page header meta line as ticket chips (owner, 13 Dec 2026): "June 2026 · Shiv Trend · …" — the first part
  // (the month) is the filled ticket, the rest are outlined. Plain text stays for screen readers.
  function setMeta(el, text) {
    if (!el) return;
    el.classList.add("meta");
    el.setAttribute("aria-label", text);
    el.innerHTML = String(text).split(" · ").map((p, i) => `<span class="meta-chip${i === 0 ? " lead" : ""}" aria-hidden="true">${esc(p)}</span>`).join("");
  }
  // Top bar breadcrumb (owner, 13 Dec 2026): "Production / Dashboard" — the open tab's name, after the page has drawn
  function updateCrumb() {
    const a = $$(".side-tabs .nav-link.active").find((x) => x.offsetParent);
    const t = a ? (a.querySelector(".nav-text") || a).textContent.trim() : "";
    $("#brandPage").textContent = t;
    $(".brand").classList.toggle("no-page", !t);
  }
  function go(page) {
    requestAnimationFrame(updateCrumb);
    // New entry now lives on the Machine sheets page (owner, 28 Nov 2026); old #entry links open the form there.
    const wantForm = page === "entry";
    if (wantForm) { page = "sheets"; history.replaceState(null, "", location.pathname + location.search + "#sheets"); }
    // Thread cards views: #cards/make, #cards/dash (owner, 5 Dec 2026; needle view removed 6 Dec 2026)
    const [base, sub] = String(page || "").split("/");
    page = base;
    ui.page = ["sheets", "dashboard", "salary", "cards", "holidays", "rates", "advances", "lots", "jobs", "bank"].includes(page) ? page : "dashboard";
    if (ui.page !== "cards" && ui.page !== "lots" && ui.page !== "jobs" && ui.page !== "bank") ui.lastProd = ui.page;
    // Thread cards live inside Lot update, below Month summary (owner, 13 Dec 2026): only the active page link is lit
    setSection(ui.page === "bank" ? "bank" : ui.page === "jobs" ? "jobs" : ui.page === "cards" || ui.page === "lots" ? "lots" : "prod");
    // Jobwork: its own section (owner, 19 Dec 2026) with three pages, in js/jobwork-ui.js
    if (ui.page === "jobs" && window.JobsUI) {
      $("#drawer").hidden = true; $$(".page").forEach((p) => (p.hidden = p.id !== "page-jobs")); window.JobsUI.show(sub || window.JobsUI.tab()); window.scrollTo(0, 0); return;
    }
    if (ui.page === "bank" && window.BankUI) {
      $("#drawer").hidden = true; $$(".page").forEach((p) => (p.hidden = p.id !== "page-bank")); window.BankUI.show(sub || window.BankUI.tab()); window.scrollTo(0, 0); return;
    }
    if (ui.page === "lots") $$(".nav-thread [data-ctab]").forEach((a) => { a.classList.remove("active"); a.removeAttribute("aria-current"); });
    if (ui.page === "cards") $$(".nav-lots [data-ltab]").forEach((a) => a.classList.remove("active"));
    if (ui.page === "cards" && sub && window.CardsUI && window.CardsUI.show) { $("#drawer").hidden = true; $$(".page").forEach((p) => (p.hidden = p.id !== "page-cards")); window.CardsUI.show(sub); $$(".nav-lots [data-ltab]").forEach((a) => a.classList.remove("active")); window.scrollTo(0, 0); return; }
    // Lot update (owner, 13 Dec 2026): #lots/list, #lots/new, #lots/wait, #lots/sum, in js/lots-ui.js
    if (ui.page === "lots" && window.LotsUI) { $("#drawer").hidden = true; $$(".page").forEach((p) => (p.hidden = p.id !== "page-lots")); window.LotsUI.show(sub || window.LotsUI.tab()); window.scrollTo(0, 0); return; }
    if (wantForm) openEntryPanel();
    $("#drawer").hidden = true;
    $$(".page").forEach((p) => (p.hidden = p.id !== "page-" + ui.page));
    const navPage = ui.page === "holidays" ? "rates" : ui.page; // Holidays opens from Staff & Rates (owner, 30 Nov 2026)
    $$(".nav-link").forEach((a) => a.classList.toggle("active", a.dataset.page === navPage));
    const strip = $(".side-tabs"), on = $(".nav-prod .nav-link.active"); // phone: the tabs scroll sideways, so bring the open one into view
    if (strip && on && strip.scrollWidth > strip.clientWidth) strip.scrollLeft += on.getBoundingClientRect().left - strip.getBoundingClientRect().left - (strip.clientWidth - on.offsetWidth) / 2;
    renderPage();
    window.scrollTo(0, 0);
  }
  // ---------- Sections (owner, 5 Dec 2026): Production (firm ST / SA) and Thread cards are separate ----------
  function setSection(sect) {
    const app = $(".app");
    if (app.dataset.sect === sect) return;
    const first = !app.dataset.sect;
    app.dataset.sect = sect;
    const tiles = $$("#sectSwitch [data-sect]");
    tiles.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.sect === sect)));
    $("#sectSwitch").style.setProperty("--i", Math.max(0, tiles.findIndex((b) => b.dataset.sect === sect))); // the lit block slides to the tile
    $("#brandSub").textContent = sect === "bank" ? "Statements" : sect === "jobs" ? "Jobwork" : sect === "lots" ? "Lot update" : "Production";
    document.title = sect === "bank" ? "EmbOS · Statements" : sect === "jobs" ? "EmbOS · Jobwork" : sect === "lots" ? "EmbOS · Lot update" : SA ? "EmbOS · Shiv Arts" : "EmbOS";
    if (first) return;
    const main = $(".main");
    main.classList.remove("sect-enter"); void main.offsetWidth; main.classList.add("sect-enter");
  }
  $("#sectSwitch").addEventListener("click", (e) => {
    const b = e.target.closest("[data-sect]");
    if (!b || (b.getAttribute("aria-pressed") === "true" && location.hash !== "#bank/due")) return; // Outstanding runs inside Statements: its button must still open Statements
    location.hash = b.dataset.sect === "lots" ? "#lots/" + ((window.LotsUI && window.LotsUI.tab()) || "list")
      : b.dataset.sect === "bank" ? "#bank/" + ((window.BankUI && window.BankUI.tab()) || "dash")
      : b.dataset.sect === "jobs" ? "#jobs/" + ((window.JobsUI && window.JobsUI.tab()) || "year") : "#" + (ui.lastProd || "dashboard");
  });
  // Section rail (owner, 13 Dec 2026): Alt+1, Alt+2 … open the sections in rail order
  document.addEventListener("keydown", (e) => {
    if (!e.altKey || e.ctrlKey || e.metaKey || !/^Digit[1-9]$/.test(e.code)) return;
    const b = $$("#sectSwitch [data-sect]")[Number(e.code.slice(5)) - 1];
    if (b) { e.preventDefault(); b.click(); b.focus(); }
  });
  // Backup menu at the bottom of the rail
  (function backupMenu() {
    const btn = $("#railBackup"), pop = $("#backupPop");
    const set = (open) => { pop.hidden = !open; btn.setAttribute("aria-expanded", String(open)); if (open) { const f = pop.querySelector("button"); if (f) f.focus(); } };
    btn.addEventListener("click", () => set(pop.hidden));
    document.addEventListener("click", (e) => { if (!pop.hidden && !e.target.closest("#backupPop, #railBackup")) set(false); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !pop.hidden) { set(false); btn.focus(); } });
    pop.addEventListener("click", (e) => { if (e.target.closest("button")) setTimeout(() => set(false), 0); });
  })();
  function renderPage() {
    fillMachineLists();
    for (const el of $$("[data-mach-warn]")) { // shifts on a machine that is not on the list are never left out silently
      const un = Store.unknownMachines(state, Y(), M());
      el.hidden = !un.length;
      el.innerHTML = un.length ? `<b>Pay is missing.</b> ${un.map((x) => `M-${x.machine} has ${x.shifts} shift${x.shifts === 1 ? "" : "s"}`).join(", ")} in ${MONTHS[M() - 1]} ${Y()}, but the machine is not added. <button type="button" class="btn btn-sm" data-warn-add="${un[0].machine}">Add M-${un[0].machine}</button>` : "";
    }
    if (ui.page === "sheets") { renderSheets(); if (ui.entryOpen) { renderRecent(); form.preview(); } }
    if (ui.page === "dashboard") renderDashboard();
    if (ui.page === "salary") renderSalary();
    if (ui.page === "rates") renderRates();
    if (ui.page === "holidays") renderHolidays();
    if (ui.page === "advances") renderAdvances();
    if (ui.page === "cards" && window.CardsUI) window.CardsUI.render(); // Thread cards (MAIN.xlsx), js/cards-ui.js
    if (ui.page === "lots" && window.LotsUI) window.LotsUI.render(); // Lot update, js/lots-ui.js
    if (ui.page === "jobs" && window.JobsUI) window.JobsUI.render(); // Jobwork bills, js/jobwork-ui.js
    if (ui.page === "bank" && window.BankUI) window.BankUI.render(); // Bank statements, js/statement-ui.js
  }
  // Data changed on another device: redraw the current page in place (no scroll jump). While someone is
  // typing in a box, wait until they leave it, so their typing is not lost.
  let refreshPending = false;
  function refreshView() {
    if (!$("#picker").hidden) pickFigures();
    const a = document.activeElement;
    if (a && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName) && a.closest(".main, .drawer")) { refreshPending = true; return; }
    refreshPending = false;
    setPeriodInput();
    fillOperatorLists();
    renderPage();
  }
  document.addEventListener("focusout", () => setTimeout(() => { if (refreshPending) refreshView(); }, 0));
  window.addEventListener("hashchange", () => { if (!$("#picker").hidden && !pick.busy) closePicker(); go(location.hash.slice(1)); });

  // ---------- Period ----------
  function setPeriodInput() {
    $("#period").value = `${Y()}-${String(M()).padStart(2, "0")}`;
  }
  $("#period").addEventListener("change", (e) => {
    const [y, m] = e.target.value.split("-").map(Number);
    if (!y || !m) return;
    state.year = y; state.month = m; persist();
    form.resetAll(true);
    refreshAll();
  });

  // "Load June 2026 sample" and "Clear this month" buttons removed (owner, 8 Dec 2026).

  function refreshAll() {
    setPeriodInput();
    fillOperatorLists();
    go(ui.page);
  }

  const NEW_OP = "__new__";
  function fillOperatorLists() {
    const names = state.operators.slice().sort((a, b) => a.localeCompare(b));
    $$(".input-op").forEach((sel, i) => {
      const cur = sel.value;
      sel.innerHTML = `<option value="">${i === 0 ? "Select operator" : "None"}</option>` +
        names.map((o) => `<option value="${esc(o)}">${esc(o)}</option>`).join("") +
        `<option value="${NEW_OP}">+ Add new operator…</option>`;
      sel.value = names.includes(cur) ? cur : "";
    });
    syncOperatorChoices();
    fillFilterOperators();
    $("#opNames").innerHTML = names.map((o) => `<option value="${esc(o)}"></option>`).join("");
  }
  // A name picked in one operator box is greyed out in the other boxes.
  function syncOperatorChoices() {
    const sels = $$(".input-op");
    const picked = sels.map((s) => s.value);
    sels.forEach((s, i) => {
      [...s.options].forEach((o) => {
        o.disabled = !!o.value && o.value !== NEW_OP && picked.some((p, j) => j !== i && p === o.value);
      });
    });
  }
  /** Make sure a dropdown can show a name (e.g. an old entry with a name not on the list). */
  function ensureOperatorOption(name) {
    if (!name || state.operators.includes(name)) return;
    state.operators.push(name);
    persist();
    fillOperatorLists();
  }
  /** Dashboard operator filter: the chosen name lives in #flOp; #flOpText is the type-to-search box. */
  function fillFilterOperators() {
    const val = $("#flOp"), cur = val.value;
    if (cur && !state.operators.includes(cur)) { val.value = ""; $("#flOpText").value = ""; $("#flOpClear").hidden = true; }
  }
  (() => {
    const box = $("#flOpText"), val = $("#flOp"), list = $("#flOpList"), clear = $("#flOpClear");
    let shown = [], active = -1;
    /** Names to show for the typed text: names starting with it first, then names containing it, each A to Z. */
    function matches(text) {
      const q = text.trim().toUpperCase();
      const names = state.operators.filter((o) => o !== "BANDH").slice().sort((a, b) => a.localeCompare(b));
      if (!q) return names;
      return [...names.filter((n) => n.startsWith(q)), ...names.filter((n) => !n.startsWith(q) && n.includes(q))];
    }
    function show() {
      shown = matches(box.value);
      active = shown.length && box.value.trim() ? 0 : -1;
      draw();
    }
    function draw() {
      const q = box.value.trim().toUpperCase();
      const mark = (n) => { const i = q ? n.indexOf(q) : -1; return i < 0 ? esc(n) : `${esc(n.slice(0, i))}<b>${esc(n.slice(i, i + q.length))}</b>${esc(n.slice(i + q.length))}`; };
      list.innerHTML = (q ? "" : `<li role="option" class="all" data-name="" id="flOpo-all"${active === -1 ? ' aria-selected="true"' : ""}>All operators</li>`) +
        (shown.length ? shown.map((n, i) => `<li role="option" id="flOpo-${i}" data-name="${esc(n)}"${i === active ? ' aria-selected="true"' : ""}>${mark(n)}</li>`).join("")
          : `<li class="none">No operator matches “${esc(box.value.trim())}”</li>`);
      list.hidden = false; box.setAttribute("aria-expanded", "true");
      box.setAttribute("aria-activedescendant", active >= 0 ? `flOpo-${active}` : "");
      const a = list.querySelector('[aria-selected="true"]'); if (a) a.scrollIntoView({ block: "nearest" });
    }
    function close() { list.hidden = true; box.setAttribute("aria-expanded", "false"); active = -1; }
    function choose(name) {
      val.value = name; box.value = name; clear.hidden = !name; close();
      val.dispatchEvent(new Event("change", { bubbles: true })); // the dashboard re-reads its filters
    }
    box.addEventListener("focus", () => { box.select(); show(); });
    box.addEventListener("input", (e) => { e.stopPropagation(); clear.hidden = !box.value; show(); });
    box.addEventListener("change", (e) => e.stopPropagation()); // only a picked name changes the filter
    box.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault(); if (list.hidden) return show();
        if (shown.length) { active = e.key === "ArrowDown" ? Math.min(shown.length - 1, active + 1) : Math.max(box.value.trim() ? 0 : -1, active - 1); draw(); }
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (!box.value.trim()) choose("");
        else if (active >= 0 && shown[active]) choose(shown[active]);
      } else if (e.key === "Escape") { box.value = val.value; clear.hidden = !val.value; close(); }
    });
    // leaving the box: an exact name is chosen, an empty box means all operators, anything else goes back
    box.addEventListener("blur", () => setTimeout(() => {
      if (document.activeElement === box) return;
      const t = box.value.trim().toUpperCase();
      if (!t) { if (val.value) choose(""); else close(); }
      else if (state.operators.includes(t) && t !== val.value) choose(t);
      else { box.value = val.value; clear.hidden = !val.value; close(); }
    }, 150));
    list.addEventListener("mousedown", (e) => e.preventDefault()); // keep focus in the box while clicking a name
    list.addEventListener("click", (e) => { const li = e.target.closest("[data-name]"); if (li) choose(li.dataset.name); });
    clear.addEventListener("click", () => { choose(""); box.focus(); });
    $("#filters").addEventListener("reset", () => { box.value = ""; clear.hidden = true; close(); });
  })();

  // =====================================================================
  // SAVING A SHIFT — shared by the entry form and the machine sheet (owner, 28 Nov 2026)
  // =====================================================================
  const HIGH_STITCH = 1500000;
  /**
   * Save one checked shift: very high stitch → ask; names not on the operator list → ask and add; save; note any
   * operator also on another machine that shift. Returns { saved } or { cancel: "stitch" | "ops" }.
   */
  function commitEntry(d) {
    // Catch typing slips such as an extra digit (June's highest shift was 6,32,105).
    if (typeof d.stitch === "number" && d.stitch > HIGH_STITCH &&
      !confirm(`${inr(d.stitch)} stitches is very high for one shift. Check for an extra digit. Save anyway?`)) return { cancel: "stitch" };
    const unknown = d.ops.filter((o) => !state.operators.includes(o));
    if (unknown.length) {
      if (!confirm(`${unknown.join(", ")} ${unknown.length > 1 ? "are" : "is"} not in the operator list. Add and save?`)) return { cancel: "ops" };
      state.operators.push(...unknown);
      fillOperatorLists();
    }
    const clashes = Store.operatorClashes(state, d);
    const saved = Store.upsert(state, { ...d, savedAt: Date.now() });
    persist();
    ui.flashSlot = `${saved.machine}|${saved.date}|${saved.shift}`;
    ui.liveSlot = ui.flashSlot;
    ui.machine = saved.machine;
    const calc = Store.bonus(state, saved);
    const msg = `Saved M-${saved.machine}, ${dShort(saved.date)}, ${saved.shift}` + (calc.bonus != null ? ` — ${rupee(calc.bonus)} per operator.` : ".");
    toast(clashes.length ? `${msg} Note: ${clashes.map((c) => `${c.op} is also on M-${c.machine}`).join(", ")} this shift.` : msg);
    return { saved };
  }
  /** The sheet shows a machine the entry form is working on. */
  function showSheetMachine(k) {
    if (!k || ui.page !== "sheets" || ui.machine === k) return;
    ui.machine = k;
    renderSheets();
  }

  // =====================================================================
  // ENTRY FORM
  // =====================================================================
  const form = (() => {
    const f = {
      machine: null, shift: null, mode: null, fall: "pf", editingId: null,
      modeByUser: false, // true once Fixed / Stitch is clicked: that choice is kept when the date or shift changes
      pallu: null, seq: null, palluByUser: false, seqByUser: false, // Firm 2 (SA) only: Pallu / C Pallu, Multi / Sequence
    };
    const el = {
      form: $("#entryForm"), date: $("#fDate"), stitch: $("#fStitch"), off: $("#fOff"),
      ops: [$("#fOp1"), $("#fOp2"), $("#fOp3"), $("#fOp4")], dno: $("#fDno"), fallQty: $("#fFallQty"),
      run: $("#fRun"), ps: $("#fPs"), notes: $("#fNotes"), banner: $("#slotBanner"),
      errors: $("#formErrors"), del: $("#deleteBtn"), save: $("#saveBtn"),
      move: $("#moveBtn"), movePanel: $("#movePanel"), mvDate: $("#mvDate"), mvMachine: $("#mvMachine"), mvShift: $("#mvShift"), moveNote: $("#moveNote"),
    };
    fillMachineLists(); // machine buttons and the Move list

    function setSeg(groupSel, value) {
      $$(groupSel + " button").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.value === String(value))));
    }
    function bindSeg(groupSel, onPick) {
      $(groupSel).addEventListener("click", (e) => {
        const b = e.target.closest("button"); if (!b) return;
        onPick(b.dataset.value);
      });
      $(groupSel).addEventListener("keydown", (e) => {
        if (!["ArrowLeft", "ArrowRight"].includes(e.key)) return;
        const btns = $$(groupSel + " button");
        const i = btns.indexOf(document.activeElement); if (i < 0) return;
        const n = btns[(i + (e.key === "ArrowRight" ? 1 : btns.length - 1)) % btns.length];
        n.focus(); onPick(n.dataset.value); e.preventDefault();
      });
    }
    bindSeg("#machinePick", (v) => { f.machine = Number(v); setSeg("#machinePick", v); clearInvalid("#machinePick"); slotChanged(); showSheetMachine(f.machine); });
    bindSeg("#shiftPick", (v) => { f.shift = v; setSeg("#shiftPick", v); clearInvalid("#shiftPick"); slotChanged(); });
    bindSeg("#modePick", (v) => { f.mode = v; f.modeByUser = true; setSeg("#modePick", v); clearInvalid("#modePick"); preview(); });
    bindSeg("#fallPick", (v) => { f.fall = v; setSeg("#fallPick", v); });
    bindSeg("#palluPick", (v) => { f.pallu = v; f.palluByUser = true; setSeg("#palluPick", v); clearInvalid("#palluPick"); preview(); });
    bindSeg("#seqPick", (v) => { f.seq = v; f.seqByUser = true; setSeg("#seqPick", v); clearInvalid("#seqPick"); preview(); });

    el.date.addEventListener("change", () => { el.date.classList.remove("invalid"); followDateMonth(); slotChanged(); });
    $$(".quick-btn").forEach((b) => b.addEventListener("click", () => {
      const d = new Date(); d.setDate(d.getDate() - Number(b.dataset.daysAgo));
      el.date.value = Store.isoDate(d.getFullYear(), d.getMonth() + 1, d.getDate());
      el.date.classList.remove("invalid"); followDateMonth(); slotChanged();
    }));

    /** The month and year come from the date: picking a date in another month switches the app to that month. */
    function followDateMonth() {
      const v = el.date.value; if (!v) return;
      const [y, m] = v.split("-").map(Number);
      if (y === Y() && m === M()) return;
      state.year = y; state.month = m; persist();
      setPeriodInput(); renderRecent();
      if (ui.page === "sheets") renderSheets();
      toast(`Switched to ${MONTHS[m - 1]} ${y}.`);
    }
    /** Today if it falls in the selected month, otherwise the 1st of that month. */
    function defaultDate() {
      const t = new Date();
      if (t.getFullYear() === Y() && t.getMonth() + 1 === M()) return Store.isoDate(Y(), M(), t.getDate());
      return Store.isoDate(Y(), M(), 1);
    }
    el.stitch.addEventListener("input", () => { el.stitch.classList.remove("invalid"); preview(); });
    el.ps.addEventListener("input", () => { if (Engine.IS_SA) preview(); }); // SA: low P/S Stitch → basic salary
    el.stitch.addEventListener("blur", () => { const n = parseNum(el.stitch.value); if (Number.isFinite(n)) el.stitch.value = inr(n); });
    el.off.addEventListener("change", () => { el.stitch.disabled = el.off.checked; if (el.off.checked) el.stitch.value = ""; preview(); });
    el.ops.forEach((sel) => {
      sel.addEventListener("focus", () => (sel.dataset.prev = sel.value));
      sel.addEventListener("change", () => {
        sel.classList.remove("invalid");
        if (sel.value === NEW_OP) {
          const typed = (prompt("New operator name:") || "").trim().toUpperCase().replace(/\s+/g, " ");
          if (typed) {
            ensureOperatorOption(typed);
            sel.value = typed;
            toast(`${typed} added to the operator list.`);
          } else {
            sel.value = sel.dataset.prev || "";
          }
        }
        sel.dataset.prev = sel.value;
        syncOperatorChoices();
        preview();
      });
    });

    function setDateBounds() { /* any date allowed: the month follows the date */ }

    function readDraft() {
      const raw = parseNum(el.stitch.value);
      const stitch = el.off.checked ? "x" : raw;
      const ops = el.ops.map((i) => i.value).filter((v) => v && v !== NEW_OP);
      const qty = parseNum(el.fallQty.value);
      const num = (inp) => { const v = parseNum(inp.value); return Number.isFinite(v) ? v : (inp.value.trim() || null); };
      return {
        machine: f.machine, date: el.date.value, shift: f.shift,
        stitch, mode: stitch === "x" || (f.machine && !Engine.hasMode(f.machine)) ? "" : (f.mode || ""), ops,
        pf: f.fall === "pf" && Number.isFinite(qty) ? qty : null,
        sf: f.fall === "sf" && Number.isFinite(qty) ? qty : null,
        ps: num(el.ps), // P/S Stitch: optional; SA pays at least the basic salary below 40,000 (Staff & Rates)
        run: num(el.run), dno: num(el.dno),
        notes: el.notes.value.trim() || null,
        ...(Engine.IS_SA ? { pallu: stitch === "x" ? "" : f.pallu || "", seq: stitch === "x" ? "" : f.seq || "" } : {}),
      };
    }

    function fillFrom(e) {
      f.editingId = e.id;
      const off = typeof e.stitch === "string" && e.stitch !== "";
      el.off.checked = off; el.stitch.disabled = off;
      el.stitch.value = typeof e.stitch === "number" ? inr(e.stitch) : "";
      // Fixed / Stitch: a choice the user clicked before picking this date or shift is kept (it used to be
      // replaced by the saved entry's mode, so Fixed "jumped back" to Stitch). Otherwise load the saved mode.
      const savedMode = Engine.normMode(e.mode) || null;
      const keepMode = f.modeByUser && f.mode && !off;
      if (!keepMode) f.mode = savedMode;
      setSeg("#modePick", f.mode);
      const changed = keepMode && savedMode !== f.mode ? [`${savedMode || "no Fixed / Stitch"} → ${f.mode}`] : [];
      if (Engine.IS_SA) {
        const savedP = Engine.normPallu(e.pallu) || null, savedQ = Engine.normSeq(e.seq) || null;
        const keepP = f.palluByUser && f.pallu && !off, keepQ = f.seqByUser && f.seq && !off;
        if (!keepP) f.pallu = savedP;
        if (!keepQ) f.seq = savedQ;
        setSeg("#palluPick", f.pallu); setSeg("#seqPick", f.seq);
        if (keepP && savedP !== f.pallu) changed.push(`${savedP === "C" ? "C Pallu" : savedP || "no Pallu"} → ${f.pallu === "C" ? "C Pallu" : f.pallu}`);
        if (keepQ && savedQ !== f.seq) changed.push(`${savedQ || "no Multi / Sequence"} → ${f.seq}`);
      }
      e.ops.forEach(ensureOperatorOption);
      el.ops.forEach((i, k) => (i.value = e.ops[k] || ""));
      syncOperatorChoices();
      f.fall = e.sf != null && e.pf == null ? "sf" : "pf"; setSeg("#fallPick", f.fall);
      el.fallQty.value = e.pf ?? e.sf ?? "";
      el.ps.value = e.ps ?? "";
      el.run.value = e.run ?? ""; el.dno.value = e.dno ?? ""; el.notes.value = e.notes ?? "";
      if (e.pf != null || e.sf != null || e.ps != null || e.run != null || e.dno != null || e.notes) $("#moreBlock").open = true;
      return { savedMode, changedMode: changed.length > 0, changed };
    }

    function clearProduction(keepOps) {
      f.editingId = null;
      el.stitch.value = ""; el.off.checked = false; el.stitch.disabled = false;
      if (!keepOps) el.ops.forEach((i) => (i.value = ""));
      syncOperatorChoices();
      el.fallQty.value = ""; el.ps.value = ""; el.run.value = ""; el.dno.value = ""; el.notes.value = "";
    }

    // When machine/date/shift point to an existing row, load it for editing.
    function slotChanged() {
      hideErrors();
      const d = readDraft();
      if (d.machine && d.date && d.shift) {
        const existing = Store.findSlot(state, d.machine, d.date, d.shift);
        if (existing) {
          const fill = fillFrom(existing);
          el.banner.hidden = false;
          el.banner.textContent = `M-${d.machine}, ${dShort(d.date)}, ${d.shift} shift already has an entry. You are editing it.` +
            (fill.changedMode ? ` You changed what was saved (${fill.changed.join(", ")}) — press Save changes to keep it.` : "");
          el.del.hidden = false; el.move.hidden = false; el.save.textContent = "Save changes";
          closeMove();
        } else {
          if (f.editingId) {
            clearProduction(true);
            // the mode came from the entry just left, not from the user: don't carry it to an empty shift
            if (!f.modeByUser) { f.mode = null; setSeg("#modePick", null); }
            if (!f.palluByUser) { f.pallu = null; setSeg("#palluPick", null); }
            if (!f.seqByUser) { f.seq = null; setSeg("#seqPick", null); }
          }
          f.editingId = null;
          el.banner.hidden = true; el.del.hidden = true; el.move.hidden = true; el.save.textContent = "Save entry";
          closeMove();
        }
      }
      preview();
    }

    // ---------- Live bonus preview ----------
    function draftRates(d) {
      const [y, m] = String(d.date || "").split("-").map(Number);
      return y && m ? Store.ratesFor(state, y, m, d.machine) : Store.ratesFor(state, Y(), M(), d.machine);
    }
    function preview() {
      const d = readDraft();
      const kind = Engine.kindOf(d.machine);
      $("#modeField").hidden = kind === "flat"; // M-11 … M-13 have no Fixed / Stitch (M-14 has, owner 5 Dec 2026)
      if (Engine.IS_SA) return previewSA(d);
      if (kind !== "std") return previewSpecial(d, kind);
      const rates = draftRates(d), w = inr(rates.fixWage), first = inr(rates.ranges[1] ? rates.ranges[1].from : 0), per = Engine.perText(rates), top = Engine.fixTopText(rates);
      const card = $("#bonusCard"), amt = $("#bonusAmount"), mode = $("#bonusMode");
      card.classList.toggle("is-fixed", d.mode === "Fixed");
      card.classList.toggle("is-stitch", d.mode === "Stitch");
      $("#modeHint").textContent = d.mode === "Fixed"
        ? `Fixed: 1 operator gets ₹${w} day wage + range bonus${top !== "no top-up" ? " + top-up of " + top : ""}, instead of that day's base pay. 2 or more operators share the fixed amount${top !== "no top-up" ? " plus the top-up" : ""}.`
        : d.mode === "Stitch" ? `Stitch: range extra (from ${first}) + ${per}. 2 or more operators share it (divided, rounded).`
        : `Fixed: 1 operator gets ₹${w} + range bonus; 2 or more share the fixed amount. Stitch: range extra + ${per}, shared by 2 or more.`;

      let res;
      if (Number.isNaN(d.stitch)) res = { bonus: null, explain: "Stitch must be a number, for example 520432." };
      else if (d.stitch === null) res = { bonus: null, explain: "Enter stitches and choose Fixed or Stitch." };
      else res = Engine.calcBonus(d, rates);

      const prev = amt.textContent;
      amt.textContent = res.bonus == null ? "—" : rupee(res.bonus);
      amt.classList.toggle("empty", res.bonus == null);
      if (prev !== amt.textContent && res.bonus != null) { amt.classList.remove("bump"); void amt.offsetWidth; amt.classList.add("bump"); }
      $("#bonusExplain").textContent = res.explain;

      mode.className = "pill " + (d.stitch === "x" ? "pill-off" : d.mode === "Fixed" ? "pill-fixed" : d.mode === "Stitch" ? "pill-stitch" : "");
      mode.textContent = d.stitch === "x" ? "Machine off" : d.mode || "";

      $("#bonusOps").innerHTML = res.bonus == null ? "" :
        (d.ops.length ? d.ops : ["Operator 1"]).map((o) => `<li><span>${esc(o)}</span><b>${Engine.realOps([o]).length ? rupee(res.bonus) : "not paid"}</b></li>`).join("");
      renderLadder(typeof d.stitch === "number" ? d.stitch : null, d.mode, d.ops.length, rates);
    }

    /** Bonus card for M-10 … M-14 (bonus only, Excel rules; owner 28 Nov 2026). */
    function previewSpecial(d, kind) {
      const rates = draftRates(d), sp = rates.special, L = Engine.ladderRates(sp, d.machine); // M-14 own rates
      const card = $("#bonusCard"), amt = $("#bonusAmount"), mode = $("#bonusMode");
      card.classList.toggle("is-fixed", kind === "ladder" && d.mode === "Fixed");
      card.classList.toggle("is-stitch", kind === "ladder" && d.mode === "Stitch");
      const o14 = sp.flat.machines[14], like = Engine.likeOf(d.machine);
      if (kind === "ladder") $("#modeHint").textContent = like === 14
        ? `M-${d.machine} Fixed: ₹${inr(o14.base)} + ₹${inr(sp.flat.rupees)} per ${inr(sp.flat.per)} stitches above ${inr(o14.threshold)}, shared by the operators, rounded. Stitch: ₹${inr(L.stitchMinimum)} up to ${inr(L.stitchAbove)}; above it ₹${inr(L.stitchRupees)} per ${inr(L.stitchPer)} stitches + ₹${inr(L.stitchAboveRupees)} per ${inr(L.stitchPer)} above ${inr(L.stitchAbove)}, shared by the operators, rounded. Bonus only, no day rate.`
        : `M-${d.machine} Fixed: ₹${inr(L.minimum)} minimum, steps from ${inr(L.steps[0].from)} (see below), shared by the operators, rounded. Stitch: ₹${inr(L.stitchRupees)} per ${inr(L.stitchPer)} stitches, rounded — 1 operator only. Bonus only, no day rate.`;
      let res;
      if (Number.isNaN(d.stitch)) res = { bonus: null, explain: "Stitch must be a number, for example 520432." };
      else if (d.stitch === null) res = { bonus: null, explain: kind === "flat" ? `Enter stitches. M-${d.machine} pays bonus only (no day rate).` : `Enter stitches and choose Fixed or Stitch. M-${d.machine} pays bonus only (no day rate).` };
      else res = Engine.calcBonus(d, rates);
      const prev = amt.textContent;
      amt.textContent = res.bonus == null ? "—" : rupee(res.bonus);
      amt.classList.toggle("empty", res.bonus == null);
      if (prev !== amt.textContent && res.bonus != null) { amt.classList.remove("bump"); void amt.offsetWidth; amt.classList.add("bump"); }
      $("#bonusExplain").textContent = res.explain;
      mode.className = "pill " + (d.stitch === "x" ? "pill-off" : kind === "flat" ? "" : d.mode === "Fixed" ? "pill-fixed" : d.mode === "Stitch" ? "pill-stitch" : "");
      mode.textContent = d.stitch === "x" ? "Machine off" : kind === "flat" ? "Bonus only" : d.mode || "";
      $("#bonusOps").innerHTML = res.bonus == null ? "" :
        (d.ops.length ? d.ops : ["Operator 1"]).map((o) => `<li><span>${esc(o)}</span><b>${Engine.realOps([o]).length ? rupee(res.bonus) : "not paid"}</b></li>`).join("");
      const st = typeof d.stitch === "number" ? d.stitch : null;
      if (kind === "ladder" && d.mode === "Stitch") {
        $("#ladder").innerHTML = like === 14
          ? `<p class="ladder-cap">M-${d.machine} Stitch: up to ${inr(L.stitchAbove)} stitches ₹${inr(L.stitchMinimum)}; above it ₹${inr(L.stitchRupees)} per full ${inr(L.stitchPer)} stitches + ₹${inr(L.stitchAboveRupees)} per full ${inr(L.stitchPer)} above ${inr(L.stitchAbove)} (3,25,346 → 325 + 25 = 350). 2+ operators share it, rounded.</p>`
          : `<p class="ladder-cap">M-${d.machine} Stitch: ₹${inr(L.stitchRupees)} per ${inr(L.stitchPer)} stitches, rounded. 1 operator only — choose Fixed for 2 or more.</p>`;
        return;
      }
      const cap = kind === "flat" || like === 14
        ? `M-${d.machine}${kind === "flat" ? "" : " Fixed"}: ₹${inr(sp.flat.machines[like].base)} + ₹${inr(sp.flat.rupees)} per ${inr(sp.flat.per)} stitches above ${inr(sp.flat.machines[like].threshold)} · 2+ operators share it, rounded`
        : `M-${d.machine} Fixed: amount at the step + ₹${inr(L.topRupees)} per ${inr(L.topPer)} above the step start · 2+ operators share it, rounded`;
      $("#ladder").innerHTML = `<p class="ladder-cap">${cap}</p><div class="ladder-row ladder-head"><span>Stitches</span><span class="pick">Amount for the shift</span></div>` +
        Engine.specialLadder(d.machine, rates, st).map((r) => `<div class="ladder-row${r.on ? " on" : ""}"><span>${r.label}</span><span class="pick">${r.amount}</span></div>`).join("");
    }

    /** Bonus card for Firm 2 (SA): C Pallu, Pallu + Stitch, Pallu + Fixed (Multi / Sequence); always shared, rounded. */
    function previewSA(d) {
      const rates = draftRates(d), sa = rates.sa;
      const card = $("#bonusCard"), amt = $("#bonusAmount"), mode = $("#bonusMode");
      const isC = d.pallu === "C";
      card.classList.toggle("is-fixed", d.mode === "Fixed");
      card.classList.toggle("is-stitch", d.mode === "Stitch");
      $("#modeHint").textContent = isC ? `C Pallu (owner, 8 Dec 2026): Stitch = ₹${inr(sa.cRupees)} per ${inr(sa.cPer)} stitches (bonus). Fixed = salary ₹${inr(sa.cFixed)} for the shift (Multi and Sequence the same), shared by the operators. No bonus.` : `Basic salary: 1 operator Multi ₹${inr(sa.soloMulti)} / Sequence ₹${inr(sa.soloSequence)}; 2 or more operators Multi ₹${inr(sa.multi)} / Sequence ₹${inr(sa.sequence)}, shared. Pallu + Stitch: no basic; range bonus (step extra) + Multi ₹${inr(sa.stitchMultiRupees)} / Sequence ₹${inr(sa.stitchRupees)} per ${inr(sa.stitchPer)} stitches. Pallu + Fixed: basic + step extra. Rounded.`;
      $("#seqField").classList.toggle("muted-field", isC); // C Pallu does not use Multi / Sequence (one Fixed salary, owner 9 Dec 2026)
      let res;
      if (Number.isNaN(d.stitch)) res = { bonus: null, explain: "Stitch must be a number, for example 520432." };
      else if (d.stitch === null) res = { bonus: null, explain: "Enter stitches and choose Pallu or C Pallu." };
      else res = Engine.calcBonus(d, rates);
      const prev = amt.textContent;
      amt.textContent = res.bonus == null ? "—" : rupee(res.bonus);
      amt.classList.toggle("empty", res.bonus == null);
      if (prev !== amt.textContent && res.bonus != null) { amt.classList.remove("bump"); void amt.offsetWidth; amt.classList.add("bump"); }
      $("#bonusExplain").textContent = res.explain;
      const tag = d.stitch === "x" ? "Machine off" : isC ? `C Pallu${d.mode ? " · " + d.mode : ""}` : d.pallu === "Pallu" ? (d.mode === "Fixed" ? `Fixed${d.seq ? " · " + d.seq : ""}` : d.mode || "Pallu") : "";
      mode.className = "pill " + (d.stitch === "x" ? "pill-off" : d.mode === "Fixed" ? "pill-fixed" : tag ? "pill-stitch" : "");
      mode.textContent = tag;
      $("#bonusOps").innerHTML = res.bonus == null ? "" :
        (d.ops.length ? d.ops : ["Operator 1"]).map((o) => { const sp = payParts(res); return `<li><span>${esc(o)}</span><b>${Engine.realOps([o]).length ? `${rupee(res.bonus)}<small class="pay-split"> = basic ${rupee(sp.basic)} + bonus ${rupee(sp.bonus)}</small>` : "not paid"}</b></li>`; }).join("");
      const st = typeof d.stitch === "number" ? d.stitch : null;
      const nOps = Engine.shareCount(d.ops), opsTxt = nOps === 1 ? "1 operator" : `${nOps} operators`;
      if (isC && d.mode === "Fixed") {
        const sq = d.seq === "Sequence" ? "Sequence" : "Multi";
        $("#ladder").innerHTML = `<p class="ladder-cap">C Pallu + Fixed: salary ₹${inr(sa.cFixed)} for the shift${nOps > 1 ? `, shared by ${opsTxt}` : ""} · Multi and Sequence the same · no bonus</p>`;
        return;
      }
      if (isC || (d.pallu === "Pallu" && d.mode === "Stitch")) {
        const r = isC ? `₹${inr(sa.cRupees)} per ${inr(sa.cPer)}` : `${d.seq === "Sequence" ? "Sequence" : "Multi"} (no basic) range bonus + ₹${inr(d.seq === "Sequence" ? sa.stitchRupees : sa.stitchMultiRupees)} per ${inr(sa.stitchPer)}`;
        $("#ladder").innerHTML = `<p class="ladder-cap">${isC ? "C Pallu" : "Pallu + Stitch"}: ${r} stitches · 2+ operators share it, rounded</p>`;
        return;
      }
      const seq = d.seq === "Sequence" ? "Sequence" : "Multi";
      $("#ladder").innerHTML = `<p class="ladder-cap">Pallu + Fixed + ${seq}, basic for ${opsTxt}: amount at the step + ₹${inr(sa.topRupees)} per ${inr(sa.topPer)} above the step start · 2+ operators share it, rounded${d.seq ? "" : " (choose Multi or Sequence)"}</p><div class="ladder-row ladder-head"><span>Stitches</span><span class="pick">Amount for the shift</span></div>` +
        Engine.saLadder(rates, st, seq, nOps).map((r) => `<div class="ladder-row${r.on && d.seq ? " on" : ""}"><span>${r.label}</span><span class="pick">${r.amount}</span></div>`).join("");
    }

    function renderLadder(stitch, mode, nOps, rates) {
      const tiers = Engine.tiersOf(rates), perS = Engine.perText(rates, true);
      const below = `Below ${inr(tiers[1] ? tiers[1].from : 0)}`;
      let cur = null;
      if (stitch != null) for (const t of tiers) if (stitch >= t.from) cur = t;
      const label = (t, i) => {
        const next = tiers[i + 1];
        return next ? `${inr(t.from)} – ${inr(next.from - 1)}` : `${inr(t.from)} and above`;
      };
      if (mode === "Stitch") {
        // Stitch has one range from 6,50,000 up (the 7,00,000 step is for Fix only).
        const st = tiers.filter((t, i) => i === 0 || t.stitchExtra !== tiers[i - 1].stitchExtra);
        $("#ladder").innerHTML = `<p class="ladder-cap">Stitch mode: range extra + ${Engine.perText(rates)} (2+ operators share it, rounded)</p>` +
          st.map((t, i) => {
            const next = st[i + 1];
            const lbl = i === 0 ? below : next ? `${inr(t.from)} – ${inr(next.from - 1)}` : `${inr(t.from)} and above`;
            return `<div class="ladder-row${cur && cur.stitchExtra === t.stitchExtra ? " on" : ""}"><span>${lbl}</span><span>${t.stitchExtra ? "₹" + inr(t.stitchExtra) + " + " + perS : perS}</span></div>`;
          }).join("");
        return;
      }
      const solo = (nOps || 1) <= 1;
      const topS = Engine.fixTopText(rates, true);
      $("#ladder").innerHTML = `<p class="ladder-cap">Fixed: 1 operator = ₹${inr(rates.fixWage)} day wage + range bonus · 2+ operators = amount shared, rounded${topS ? ` · both + top-up ${topS} above the range start` : ""}</p>
        <div class="ladder-row ladder-head"><span>Stitches</span><span class="${solo ? "pick" : ""}">1 operator</span><span class="${solo ? "" : "pick"}">2+ (shared)</span></div>` +
        tiers.map((t, i) => `<div class="ladder-row${cur === t ? " on" : ""}"><span>${i === 0 ? below : label(t, i)}</span><span class="${solo ? "pick" : ""}">₹${inr(t.soloAmount)}</span><span class="${solo ? "" : "pick"}">${t.fixedAmount ? "₹" + inr(t.fixedAmount) : "No bonus"}</span></div>`).join("");
    }

    // ---------- Validation & save ----------
    function markInvalid(sel) { const n = $(sel); n.classList.add("invalid"); }
    function clearInvalid(sel) { $(sel).classList.remove("invalid"); }
    function hideErrors() { el.errors.hidden = true; }

    const FIELD_SEL = { machine: "#machinePick", date: "#fDate", shift: "#shiftPick", stitch: "#fStitch", mode: "#modePick", pallu: "#palluPick", seq: "#seqPick", op1: "#fOp1", op2: "#fOp2", op3: "#fOp3", op4: "#fOp4" };
    function validate(d) {
      const found = Store.validateEntry(d); // same rules as typing in the machine sheet
      const errs = found.map((x) => (x.field === "stitch" && d.stitch === null ? "Enter the stitch count, or tick Machine off." : x.msg));
      found.forEach((x) => { if (x.name) el.ops.forEach((i) => { if (i.value === x.name) i.classList.add("invalid"); }); else if (FIELD_SEL[x.field]) markInvalid(FIELD_SEL[x.field]); });
      const fq = el.fallQty.value.trim();
      if (fq && !Number.isFinite(parseNum(fq))) errs.push("Frames must be a number.");
      return errs;
    }

    el.form.addEventListener("submit", (ev) => {
      ev.preventDefault();
      const d = readDraft();
      const errs = validate(d);
      if (errs.length) {
        el.errors.innerHTML = `<ul>${errs.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`;
        el.errors.hidden = false;
        return;
      }
      hideErrors();

      const res = commitEntry(d);
      if (!res.saved) { if (res.cancel === "stitch") { markInvalid("#fStitch"); el.stitch.focus(); } return; }
      dropInlineFor(res.saved);
      nextDay();
      renderRecent();
      if (ui.page === "sheets") renderSheets();
    });

    // After saving, move to the next day on the same machine & shift, keeping the operators.
    function nextDay() {
      const cur = el.date.value;
      const [y, m, dd] = cur.split("-").map(Number);
      const nd = new Date(y, m - 1, dd + 1);
      clearProduction(true);
      // keep Fixed / Stitch for an empty next day, but a next day already saved shows its own mode
      f.modeByUser = false; f.palluByUser = false; f.seqByUser = false;
      el.date.value = Store.isoDate(nd.getFullYear(), nd.getMonth() + 1, nd.getDate());
      followDateMonth();
      slotChanged();
      el.stitch.focus();
    }

    el.del.addEventListener("click", () => {
      if (!f.editingId) return;
      const e = state.entries.find((x) => x.id === f.editingId);
      if (!e || !confirm(`Delete the entry for M-${e.machine}, ${dShort(e.date)}, ${e.shift}?`)) return;
      Store.remove(state, e.id); persist();
      toast(`Deleted M-${e.machine}, ${dShort(e.date)}, ${e.shift}.`);
      dropInlineFor(e);
      clearProduction(false); slotChanged(); renderRecent();
      if (ui.page === "sheets") renderSheets();
    });

    // ---------- Move an entry to another date / machine / shift (owner, 26 Nov 2026) ----------
    const slotName = (mm, d, s) => `M-${mm}, ${dShort(d)} ${d.slice(0, 4)}, ${s}`;
    function closeMove() {
      el.movePanel.hidden = true;
      el.move.setAttribute("aria-expanded", "false");
    }
    /** True when the form shows changes that are not saved yet. */
    function formDirty(e) {
      const d = readDraft();
      // Numbers are compared as numbers ("1,234" = 1234); any text in Stitch means "machine off" like the form shows it.
      const v = (x) => { const p = parseNum(String(x ?? "")); return Number.isFinite(p) ? p : String(x ?? "").trim(); };
      const norm = (x) => {
        const off = typeof x.stitch === "string" && x.stitch !== "";
        return JSON.stringify({
          stitch: off ? "x" : v(x.stitch), mode: off ? "" : Engine.normMode(x.mode) || "", ops: (x.ops || []).filter(Boolean),
          qty: v(x.pf ?? x.sf), ps: v(x.ps), run: v(x.run), dno: v(x.dno), notes: String(x.notes || "").trim(),
        });
      };
      return norm(d) !== norm(e);
    }
    function moveTarget() { return { machine: Number(el.mvMachine.value), date: el.mvDate.value, shift: el.mvShift.value }; }
    function moveCheck() {
      const e = state.entries.find((x) => x.id === f.editingId);
      const t = moveTarget();
      el.moveNote.className = "move-note";
      if (!e) { el.moveNote.textContent = ""; return; }
      if (!t.date) { el.moveNote.textContent = "Choose the correct date."; return; }
      if (e.machine === t.machine && e.date === t.date && e.shift === t.shift) {
        el.moveNote.textContent = "This is where the entry is now. Change the date, machine or shift.";
        return;
      }
      const other = Store.findSlot(state, t.machine, t.date, t.shift);
      if (other && other.id !== e.id) {
        el.moveNote.classList.add("warn");
        const what = typeof other.stitch === "number" ? `${inr(other.stitch)} stitches` : other.stitch === "x" ? "machine off" : "no stitches";
        el.moveNote.textContent = `${slotName(t.machine, t.date, t.shift)} already has an entry (${what}${other.ops.length ? `, ${other.ops.join(", ")}` : ""}). Moving will replace it.`;
      } else {
        el.moveNote.textContent = `It will be moved to ${slotName(t.machine, t.date, t.shift)}. The bonus is worked out again with the rates for that date.`;
      }
    }
    el.move.addEventListener("click", () => {
      const e = state.entries.find((x) => x.id === f.editingId); if (!e) return;
      if (!el.movePanel.hidden) return closeMove();
      el.mvDate.value = e.date; el.mvMachine.value = String(e.machine); el.mvShift.value = e.shift;
      $("#moveFrom").textContent = `Now: ${slotName(e.machine, e.date, e.shift)}`;
      el.movePanel.hidden = false;
      el.move.setAttribute("aria-expanded", "true");
      moveCheck();
      el.mvDate.focus();
    });
    for (const n of [el.mvDate, el.mvMachine, el.mvShift]) n.addEventListener("change", moveCheck);
    el.mvDate.addEventListener("input", moveCheck);
    $("#moveCancel").addEventListener("click", () => { closeMove(); el.move.focus(); });
    $("#moveGo").addEventListener("click", () => {
      const e = state.entries.find((x) => x.id === f.editingId);
      if (!e) { closeMove(); return toast("That entry no longer exists.", true); }
      if (formDirty(e)) return toast("This entry has changes that are not saved. Click Save changes first (or Clear form), then move it.", true);
      const from = slotName(e.machine, e.date, e.shift);
      const t = moveTarget();
      let res = Store.moveEntry(state, e.id, t);
      if (res.taken) {
        if (!confirm(`${slotName(t.machine, t.date, t.shift)} already has an entry.\n\nMove ${from} there and DELETE the entry that is there now? This cannot be undone.`)) return;
        res = Store.moveEntry(state, e.id, t, true);
      }
      if (!res.ok) return toast(res.error, true);
      persist();
      const clashes = Store.operatorClashes(state, res.entry);
      ui.flashSlot = `${res.entry.machine}|${res.entry.date}|${res.entry.shift}`;
      ui.liveSlot = ui.flashSlot;
      ui.machine = res.entry.machine;
      openSlot(res.entry.machine, res.entry.date, res.entry.shift);
      followDateMonth();
      renderRecent();
      if (ui.page === "sheets") renderSheets();
      const msg = `Moved ${from} → ${slotName(res.entry.machine, res.entry.date, res.entry.shift)}.${res.replaced ? " The entry that was there was deleted." : ""}`;
      toast(clashes.length ? `${msg} Note: ${clashes.map((c) => `${c.op} is also on M-${c.machine}`).join(", ")} that shift.` : msg);
    });

    $("#resetBtn").addEventListener("click", () => resetAll(false));

    function resetAll(full) {
      setDateBounds();
      clearProduction(false);
      f.mode = null; f.modeByUser = false; setSeg("#modePick", null);
      f.pallu = null; f.seq = null; f.palluByUser = false; f.seqByUser = false; setSeg("#palluPick", null); setSeg("#seqPick", null);
      f.fall = "pf"; setSeg("#fallPick", "pf");
      if (full) { f.machine = null; f.shift = null; setSeg("#machinePick", null); setSeg("#shiftPick", null); el.date.value = defaultDate(); }
      $$(".invalid", el.form).forEach((n) => n.classList.remove("invalid"));
      el.banner.hidden = true; el.del.hidden = true; el.move.hidden = true; el.save.textContent = "Save entry";
      closeMove();
      hideErrors(); preview();
    }

    /** Open a specific slot (used by the machine sheet). */
    function openSlot(machine, date, shift) {
      resetAll(true);
      f.machine = machine; setSeg("#machinePick", machine);
      f.shift = shift; setSeg("#shiftPick", shift);
      el.date.value = date;
      slotChanged();
      showSheetMachine(machine);
    }
    /** A fresh form for a new shift on this machine (New entry button). */
    function openNew(machine) {
      resetAll(true);
      if (machine) { f.machine = machine; setSeg("#machinePick", machine); }
      slotChanged();
    }
    /** "machine|date|shift" the form is on, or "" when it is not on a complete slot. */
    function slotNow() { const d = readDraft(); return d.machine && d.date && d.shift ? `${d.machine}|${d.date}|${d.shift}` : ""; }
    /** Reload the form's slot from the data (after the same shift was saved or deleted in the sheet). */
    function reloadSlot() { slotChanged(); }
    function isBlank() { const d = readDraft(); return !f.editingId && d.stitch === null && !d.ops.length; }

    setSeg("#fallPick", "pf");
    return { resetAll, openSlot, openNew, slotNow, reloadSlot, isBlank, preview, setDateBounds };
  })();

  function renderRecent() {
    const list = state.entries.filter((e) => e.savedAt && Store.inMonth(e, Y(), M())).sort((a, b) => b.savedAt - a.savedAt).slice(0, 6);
    $("#recentList").innerHTML = list.length
      ? list.map((e) => {
          const b = Store.bonus(state, e).bonus;
          const live = ui.liveSlot === `${e.machine}|${e.date}|${e.shift}`;
          return `<li${live ? ' class="live"' : ""}><button type="button" data-open="${e.machine}|${e.date}|${e.shift}">
            <span class="m-tag" style="--route:var(--m${e.machine})">M-${e.machine}</span>
            <span class="r-main">${dShort(e.date)} · ${e.shift} · ${esc(e.ops.join(", "))}</span>
            <span class="r-amt">${b == null ? "—" : rupee(b)}</span></button></li>`;
        }).join("")
      : `<p class="recent-empty">Entries you save will appear here.</p>`;
  }
  $("#recentList").addEventListener("click", (e) => {
    const b = e.target.closest("[data-open]"); if (!b) return;
    const [m, d, s] = b.dataset.open.split("|");
    form.openSlot(Number(m), d, s);
    $("#entryForm").scrollIntoView({ block: "start", behavior: "smooth" });
  });

  // =====================================================================
  // MACHINE SHEETS — new entries and edits happen right in the sheet (owner, 28 Nov 2026)
  // =====================================================================
  // Firm 2 (SA) sheets also have Pallu / C Pallu and Multi / Sequence, in the same places as its Excel.
  // SA: one Bonus column = the whole shift pay (owner, 6 Dec 2026: no Basic / Bonus split on the machine sheet).
  const cols = Engine.IS_SA
    ? ["date", "pf", "sf", "ps", "run", "dno", "stitch", "pallu", "mode", "seq", "op1", "op2", "op3", "op4", "bonus", "notes"]
    : ["date", "pf", "sf", "ps", "run", "dno", "stitch", "mode", "op1", "op2", "op3", "op4", "bonus", "notes"];
  const colHead = Engine.IS_SA
    ? ["Date", "P/F", "S/F", "P/S Stitch", "Running Stitch", "D.No", "Stitch", "Pallu / C", "Fixed/Stitch", "Multi / Seq", "Operator 1", "Operator 2", "Operator 3", "Operator 4", "Bonus", "Notes"]
    : ["Date", "P/F", "S/F", "P/S Stitch", "Running Stitch", "D.No", "Stitch", "Fixed/Stitch", "Operator 1", "Operator 2", "Operator 3", "Operator 4", "Bonus", "Notes"];
  const EDIT_FIELDS = cols.filter((c) => c !== "date" && c !== "bonus");
  /**
   * One shift's pay per operator as { basic, bonus }. SA (owner, 5 Dec 2026): basic = the day wage inside the
   * shift pay (calc.salaryPart), bonus = the rest. ST keeps one Bonus figure (basic 0). Nothing is paid twice:
   * basic + bonus = the shift pay.
   */
  function payParts(calc) {
    const all = calc && calc.bonus != null ? calc.bonus : 0;
    const basic = Engine.IS_SA ? Math.min(all, (calc && calc.salaryPart) || 0) : 0;
    return { basic, bonus: all - basic };
  }
  const slotKey = (m, d, s) => `${m}|${d}|${s}`;
  const slotLabel = (m, d, s) => `M-${m}, ${dShort(d)}, ${s}`;

  // ---------- Panel with the full entry form ----------
  function openEntryPanel() {
    ui.entryOpen = true;
    $("#entryPanel").hidden = false;
    $("#newEntryBtn").setAttribute("aria-expanded", "true");
    if (ui.page === "sheets" && form.isBlank()) form.openNew(ui.machine);
    renderRecent(); form.preview();
  }
  function closeEntryPanel() {
    ui.entryOpen = false;
    $("#entryPanel").hidden = true;
    $("#newEntryBtn").setAttribute("aria-expanded", "false");
  }
  $("#newEntryBtn").addEventListener("click", () => {
    const wasOpen = ui.entryOpen;
    openEntryPanel();
    if (!wasOpen) form.openNew(ui.machine);
    $("#entryPanel").scrollIntoView({ block: "start", behavior: "smooth" });
  });
  $("#entryClose").addEventListener("click", () => { closeEntryPanel(); $("#newEntryBtn").focus(); });

  // ---------- Typing in the sheet ----------
  //   ui.inline = { machine, date, shift, initial: {field: text}, values: {field: text} | null, bad: [fields], errors: [msg], focus }
  /** Text shown in each box for an entry (an empty slot gives blanks). */
  function inlineText(e) {
    const t = (v) => (v == null ? "" : String(v));
    const out = {
      pf: t(e && e.pf), sf: t(e && e.sf), ps: t(e && e.ps), run: t(e && e.run), dno: t(e && e.dno),
      stitch: e ? (typeof e.stitch === "number" ? inr(e.stitch) : t(e.stitch)) : "",
      mode: e && !(typeof e.stitch === "string" && e.stitch) && Engine.hasMode(e.machine) ? Engine.normMode(e.mode) || "" : "",
      notes: t(e && e.notes),
    };
    if (Engine.IS_SA) { out.pallu = e ? Engine.normPallu(e.pallu) : ""; out.seq = e ? Engine.normSeq(e.seq) : ""; }
    for (let i = 0; i < 4; i++) out["op" + (i + 1)] = e ? e.ops[i] || "" : "";
    return out;
  }
  /** Values in the boxes on screen for the slot being edited (null if its boxes are not on screen). */
  function readInlineDom() {
    const bar = $("#sheetWrap [data-inline-key]");
    if (!bar || !ui.inline || bar.dataset.inlineKey !== slotKey(ui.inline.machine, ui.inline.date, ui.inline.shift)) return null;
    const out = {};
    $$("#sheetWrap [data-f]").forEach((n) => (out[n.dataset.f] = n.value));
    return out;
  }
  const inlineValues = () => readInlineDom() || (ui.inline && (ui.inline.values || ui.inline.initial));
  function inlineDirty() {
    if (!ui.inline) return false;
    const v = inlineValues();
    return EDIT_FIELDS.some((f) => String(v[f] ?? "").trim() !== String(ui.inline.initial[f] ?? "").trim());
  }
  /** The boxes' text as a shift, in the same shape the entry form saves. */
  function inlineDraft(raw) {
    const s = String(raw.stitch || "").trim();
    const stitch = s === "" ? null : /^x$/i.test(s) ? "x" : parseNum(s);
    const num = (v) => { const x = String(v || "").trim(); if (!x) return null; const p = parseNum(x); return Number.isFinite(p) ? p : x; };
    const ops = ["op1", "op2", "op3", "op4"].map((k) => Store.cleanName(raw[k])).filter(Boolean);
    return {
      machine: ui.inline.machine, date: ui.inline.date, shift: ui.inline.shift,
      stitch, mode: stitch === "x" || !Engine.hasMode(ui.inline.machine) ? "" : raw.mode || "", ops,
      pf: num(raw.pf), sf: num(raw.sf), ps: num(raw.ps), run: num(raw.run), dno: num(raw.dno),
      notes: String(raw.notes || "").trim() || null,
      ...(Engine.IS_SA ? { pallu: stitch === "x" ? "" : raw.pallu || "", seq: stitch === "x" ? "" : raw.seq || "" } : {}),
    };
  }
  function inlineBonusText(d) {
    if (d.stitch === null || Number.isNaN(d.stitch)) return "—";
    if (d.stitch === "x") return "";
    const calc = Store.bonus(state, d);
    return calc.bonus == null ? "—" : inr(calc.bonus); // whole shift pay (owner, 6 Dec 2026)
  }
  /** Leave the slot being typed in; asks first if something was typed. Returns false to stay. */
  function leaveInline(why) {
    if (!ui.inline) return true;
    if (inlineDirty() && !confirm(`${slotLabel(ui.inline.machine, ui.inline.date, ui.inline.shift)} has changes that are not saved. ${why || "Discard them?"}`)) return false;
    ui.inline = null;
    return true;
  }
  /** Forget the typing for a slot that was just saved or deleted from the form. */
  function dropInlineFor(e) {
    if (ui.inline && e && ui.inline.machine === e.machine && ui.inline.date === e.date && ui.inline.shift === e.shift) ui.inline = null;
  }
  function openInline(machine, date, shift, focus) {
    if (ui.inline && ui.inline.machine === machine && ui.inline.date === date && ui.inline.shift === shift) return;
    if (!leaveInline()) return;
    const e = Store.findSlot(state, machine, date, shift);
    ui.inline = { machine, date, shift, initial: inlineText(e), values: null, bad: [], errors: [], focus: focus || "stitch" };
    ui.liveSlot = slotKey(machine, date, shift);
    renderSheets();
  }
  function inlineSave() {
    const raw = inlineValues();
    const d = inlineDraft(raw);
    const found = Store.validateEntry(d);
    const bad = new Set();
    found.forEach((x) => {
      if (x.name) ["op1", "op2", "op3", "op4"].forEach((k) => { if (Store.cleanName(raw[k]) === x.name) bad.add(k); });
      else bad.add(x.field);
    });
    const errs = found.map((x) => x.msg);
    for (const [k, label] of [["pf", "P/F"], ["sf", "S/F"]]) if (typeof d[k] === "string") { errs.push(`${label} must be a number.`); bad.add(k); }
    if (errs.length) { Object.assign(ui.inline, { values: raw, errors: errs, bad: [...bad], focus: [...bad][0] || "stitch" }); renderSheets(); return; }
    const res = commitEntry(d);
    if (!res.saved) { Object.assign(ui.inline, { values: raw, errors: [], bad: res.cancel === "stitch" ? ["stitch"] : ["op1"], focus: res.cancel === "stitch" ? "stitch" : "op1" }); renderSheets(); return; }
    ui.inline = null;
    afterSheetChange(res.saved);
  }
  function inlineDelete() {
    const e = Store.findSlot(state, ui.inline.machine, ui.inline.date, ui.inline.shift);
    if (!e || !confirm(`Delete the entry for M-${e.machine}, ${dShort(e.date)}, ${e.shift}?`)) return;
    Store.remove(state, e.id); persist();
    toast(`Deleted M-${e.machine}, ${dShort(e.date)}, ${e.shift}.`);
    ui.inline = null; ui.liveSlot = null;
    afterSheetChange(e);
  }
  /** After a save or delete in the sheet: redraw, and refresh the form if it shows the same shift. */
  function afterSheetChange(e) {
    renderSheets();
    if (ui.entryOpen) { if (form.slotNow() === slotKey(e.machine, e.date, e.shift)) form.reloadSlot(); renderRecent(); }
    if (e.machine !== ui.machine) return;
    if (!ui.cur || ui.cur.date !== e.date || ui.cur.shift !== e.shift) ui.cur = { date: e.date, shift: e.shift, c: (ui.cur && ui.cur.c) || "stitch" };
    paintCur(true);
    if (ui.curMove) { const d = ui.curMove; ui.curMove = 0; moveCur(0, d); }
  }
  function inlineAction(act) {
    if (!ui.inline) return;
    if (act === "save") return inlineSave();
    if (act === "delete") return inlineDelete();
    if (act === "cancel") {
      const k = ui.inline;
      if (!ui.cur || ui.cur.date !== k.date || ui.cur.shift !== k.shift) ui.cur = { date: k.date, shift: k.shift, c: "stitch" };
      ui.inline = null; ui.liveSlot = null; renderSheets();
      paintCur(true);
      return;
    }
    if (act === "form") {
      const { machine, date, shift } = ui.inline;
      if (!leaveInline("Open the form anyway and discard them?")) return;
      openEntryPanel();
      form.openSlot(machine, date, shift);
      renderSheets();
      $("#entryPanel").scrollIntoView({ block: "start", behavior: "smooth" });
    }
  }

  /**
   * The sheet table. withEditor = false gives the plain sheet (used for the PDF).
   * opt = { y, m, label, plain }: another month (the previous-month preview); plain = no live / just-saved marks.
   */
  function sheetTableHtml(withEditor = true, opt = {}) {
    const y = opt.y || Y(), m = opt.m || M(), label = opt.label || "", plain = !!opt.plain;
    const { rows, totals } = Store.machineSheet(state, ui.machine, y, m);
    // Day + Night side by side (as the Excel), or one shift across the full width (owner, 5 Dec 2026).
    // The PDF and the previous-month preview always show both. A shift being typed is never hidden.
    let view = withEditor ? ui.sheetView : "both";
    if (withEditor && ui.inline && ui.inline.machine === ui.machine && view !== "both" && ui.inline.shift !== view) view = "both";
    const showD = view !== "Night", showN = view !== "Day", both = showD && showN;
    const cell = (half, c, row) => {
      const e = half ? half.entry : null;
      switch (c) {
        case "date": { const h = (state.holidays || {})[row.date]; return `<td class="date half">${dShort(row.date)}${h ? `<span class="hol-tag" title="Paid holiday: ${esc(h.name || "Holiday")}">${esc(h.name || "Holiday")}</span>` : ""}</td>`; }
        case "stitch": {
          if (!e) return `<td class="num half"></td>`;
          return typeof e.stitch === "number" ? `<td class="num half">${inr(e.stitch)}</td>` : `<td class="num half"><span class="x-mark">${esc(e.stitch ?? "")}</span></td>`;
        }
        case "mode": { const md = e ? Engine.normMode(e.mode) : ""; return `<td class="half">${md ? `<span class="mode-tag mode-${md}">${md}</span>` : ""}</td>`; }
        case "pallu": { const pv = e ? Engine.normPallu(e.pallu) : ""; return `<td class="half">${pv ? `<span class="pallu-tag pallu-${pv}">${pv === "C" ? "C" : "Pallu"}</span>` : ""}</td>`; }
        case "seq": { const sv = e ? Engine.normSeq(e.seq) : ""; return `<td class="half">${sv ? esc(sv) : ""}</td>`; }
        case "op1": case "op2": case "op3": case "op4": return `<td class="op half">${e ? esc(e.ops[Number(c[2]) - 1] || "") : ""}</td>`;
        case "bonus": return `<td class="bonus half">${half && half.calc.bonus != null ? inr(half.calc.bonus) : ""}</td>`;
        case "notes": return `<td class="notes half" title="${e ? esc(e.notes || "") : ""}">${e ? esc(e.notes || "") : ""}</td>`;
        default: {
          const v = e ? e[c] : null;
          return `<td class="${typeof v === "number" ? "num " : ""}half">${v == null ? "" : typeof v === "number" ? (c === "dno" ? v : inr(v)) : esc(v)}</td>`;
        }
      }
    };

    const ed = withEditor && ui.inline && ui.inline.machine === ui.machine ? ui.inline : null;
    const edValues = ed ? (ed.values || ed.initial) : null;
    const edCell = (c, row, shift) => {
      const v = edValues, bad = new Set(ed.bad);
      const lab = esc(`${colHead[cols.indexOf(c)]}, ${slotLabel(ed.machine, row.date, shift)}`);
      const td = (inner, cls = "") => `<td class="half editing ${cls}" data-shift="${shift}">${inner}</td>`;
      const box = (f, cls, extra = "") => td(`<input class="cell-in ${cls}${bad.has(f) ? " invalid" : ""}" data-f="${f}" value="${esc(v[f])}" aria-label="${lab}"${bad.has(f) ? ' aria-invalid="true"' : ""} ${extra}>`, cls.includes("num") ? "num" : "");
      switch (c) {
        case "date": { const h = (state.holidays || {})[row.date]; return td(`${dShort(row.date)}${h ? `<span class="hol-tag">${esc(h.name || "Holiday")}</span>` : ""}`, "date"); }
        case "stitch": return box("stitch", "w-stitch num", 'inputmode="numeric" placeholder="x = off"');
        case "mode": if (!Engine.hasMode(ed.machine)) return td(`<span class="no-mode" title="M-${ed.machine} has no Fixed / Stitch">—</span>`);
          return td(`<select class="cell-in w-mode${bad.has("mode") ? " invalid" : ""}" data-f="mode" aria-label="${lab}">${["", "Fixed", "Stitch"].map((o) => `<option value="${o}"${v.mode === o ? " selected" : ""}>${o || "—"}</option>`).join("")}</select>`);
        case "pallu": return td(`<select class="cell-in w-mode${bad.has("pallu") ? " invalid" : ""}" data-f="pallu" aria-label="${lab}">${[["", "—"], ["Pallu", "Pallu"], ["C", "C Pallu"]].map(([o, t]) => `<option value="${o}"${v.pallu === o ? " selected" : ""}>${t}</option>`).join("")}</select>`);
        case "seq": return td(`<select class="cell-in w-mode${bad.has("seq") ? " invalid" : ""}" data-f="seq" aria-label="${lab}">${["", "Multi", "Sequence"].map((o) => `<option value="${o}"${v.seq === o ? " selected" : ""}>${o || "—"}</option>`).join("")}</select>`);
        case "op1": case "op2": case "op3": case "op4": return box(c, "w-op", 'list="opNames" autocomplete="off" spellcheck="false"');
        case "bonus": return td(esc(inlineBonusText(inlineDraft(v))), `bonus" data-live-bonus="bonus`);
        case "notes": return box("notes", "w-notes", 'autocomplete="off"');
        default: return box(c, "w-num num", 'inputmode="numeric" autocomplete="off"');
      }
    };
    const head1 = `<tr style="--route:var(--m${ui.machine})">${showD ? `<th colspan="${cols.length}" class="band-day">DAY M-${ui.machine}${label}</th>` : ""}${both ? `<th class="gap"></th>` : ""}${showN ? `<th colspan="${cols.length}" class="band-night">NIGHT M-${ui.machine}${label}</th>` : ""}</tr>`;
    const heads = colHead.map((h) => (h === "Fixed/Stitch" && !Engine.hasMode(ui.machine) ? `<th title="M-${ui.machine} has no Fixed / Stitch: one rule for every shift">—</th>` : `<th>${h}</th>`)).join("");
    const head2 = `<tr>${showD ? heads : ""}${both ? `<th class="gap"></th>` : ""}${showN ? heads : ""}</tr>`;
    const body = rows.map((row) => {
      const sunday = weekday(row.date) === "Sun";
      const flashD = !plain && ui.flashSlot === `${ui.machine}|${row.date}|Day`;
      const flashN = !plain && ui.flashSlot === `${ui.machine}|${row.date}|Night`;
      const liveD = !plain && ui.liveSlot === `${ui.machine}|${row.date}|Day`;
      const liveN = !plain && ui.liveSlot === `${ui.machine}|${row.date}|Night`;
      const edD = ed && ed.date === row.date && ed.shift === "Day";
      const edN = ed && ed.date === row.date && ed.shift === "Night";
      const half = (h, live, editing, shift) => editing
        ? cols.map((c) => edCell(c, row, shift)).join("")
        : cols.map((c) => cell(h, c, row).replace(/^<td /, `<td data-c="${c}" `)).join("").replace(/class="/g, `data-shift="${shift}" class="${live ? "live " : ""}`);
      const day = half(row.Day, liveD, edD, "Day");
      const night = half(row.Night, liveN, edN, "Night");
      const hol = (state.holidays || {})[row.date];
      let html = `<tr data-date="${row.date}" class="${sunday ? "sunday" : ""}${hol ? " holiday" : ""}${flashD || flashN ? " flash" : ""}${edD || edN ? " editing-row" : ""}" title="${weekday(row.date)}${hol ? ` · paid holiday: ${esc(hol.name || "Holiday")}` : ""}">${showD ? day : ""}${both ? `<td class="gap"></td>` : ""}${showN ? night : ""}</tr>`;
      if (edD || edN) {
        const exists = !!Store.findSlot(state, ed.machine, ed.date, ed.shift);
        // The bar sits under the half being edited: Day on the left, Night on the right (owner, 5 Dec 2026).
        const off = `<td colspan="${cols.length}" class="edit-bar-off"></td>`;
        html += `<tr class="edit-bar edit-bar-${ed.shift === "Night" ? "night" : "day"}">${both && ed.shift === "Night" ? `${off}<td class="gap"></td>` : ""}<td colspan="${cols.length}" class="edit-bar-cell"><div class="edit-bar-in" data-inline-key="${slotKey(ed.machine, ed.date, ed.shift)}">
          <b class="edit-what">${exists ? "Editing" : "New shift"}: ${slotLabel(ed.machine, ed.date, ed.shift)}</b>
          <span class="edit-hint">Enter saves and goes down · ← → next box · Esc cancels · x in Stitch = machine off</span>
          <span class="edit-actions">
            <button type="button" class="btn btn-primary btn-sm" data-inline="save"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>${exists ? "Save changes" : "Save entry"}</button>
            <button type="button" class="btn btn-sm" data-inline="cancel">Cancel</button>
            <button type="button" class="btn btn-sm" data-inline="form">Open in form${exists ? " (move, delete…)" : ""}</button>
            ${exists ? `<button type="button" class="btn btn-danger btn-sm" data-inline="delete"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 11v6"/><path d="M14 11v6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>Delete</button>` : ""}
          </span>
          ${ed.errors.length ? `<ul class="edit-errors" role="alert">${ed.errors.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
        </div></td>${both && ed.shift !== "Night" ? `<td class="gap"></td>${off}` : ""}</tr>`;
      }
      return html;
    }).join("");
    const firstPay = cols.indexOf("bonus");
    const preS = cols.indexOf("stitch") - 1, midS = firstPay - cols.indexOf("stitch") - 1;
    const footHalf = (t) => `<td>Total</td><td colspan="${preS}"></td><td class="num">${inr(t.stitch)}</td><td colspan="${midS}"></td><td class="num">${inr(t.bonus)}</td><td></td>`;
    const foot = `<tr>${showD ? footHalf(totals.Day) : ""}${both ? `<td class="gap"></td>` : ""}${showN ? footHalf(totals.Night) : ""}</tr>`;
    return `<table class="xl${both ? "" : " xl-one"}"><thead>${head1}${head2}</thead><tbody>${body}</tbody><tfoot>${foot}</tfoot></table>`;
  }

  function renderSheets() {
    // Keep what is being typed in the sheet when it is drawn again (save elsewhere, sync, tab change).
    if (ui.inline) { const cur = readInlineDom(); if (cur) ui.inline.values = cur; }
    const y = Y(), m = M();
    const list = machinesNow();
    if (!list.includes(ui.machine)) ui.machine = list[0]; // stopped, or not started in this month
    const counts = list.map((k) => state.entries.filter((e) => e.machine === k && Store.inMonth(e, y, m)).length);
    $("#machineTabs").innerHTML = list.map((k, i) =>
      `<button type="button" class="tab" role="tab" aria-selected="${k === ui.machine}" data-m="${k}" style="--route:var(--m${k})">M-${k}<span class="tab-count">${counts[i]}</span>${ui.inline && ui.inline.machine === k && k !== ui.machine ? '<span class="tab-dot" title="Shift being typed on this machine"></span>' : ""}</button>`).join("") + `<button type="button" class="tab tab-add" data-add-machine title="Add a new machine">+ Add machine</button>`;

    const { rows, totals } = Store.machineSheet(state, ui.machine, y, m);
    const allStitch = totals.Day.stitch + totals.Night.stitch;
    const allBonus = totals.Day.bonus + totals.Night.bonus;
    // One slim line instead of four big boxes (owner, 5 Dec 2026: more room for the sheet).
    $("#sheetStats").innerHTML = `
      <span class="sst"><b>${totals.Day.shifts + totals.Night.shifts}</b> of ${rows.length * 2} shifts filled</span>
      <span class="sst"><b>${inr(allStitch)}</b> stitches</span>
      <span class="sst"><b>${rupee(allBonus)}</b> bonus</span>
      <span class="sst">Day <b>${rupee(totals.Day.bonus)}</b> · Night <b>${rupee(totals.Night.bonus)}</b></span>`;
    $$("#sheetView [data-view]").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.view === ui.sheetView)));

    const wrap = $("#sheetWrap");
    const keepTop = wrap.scrollTop, keepLeft = wrap.scrollLeft;
    wrap.innerHTML = sheetTableHtml(true);
    wrap.scrollTop = keepTop; wrap.scrollLeft = keepLeft;
    wrap.style.setProperty("--wrap-w", `${wrap.clientWidth}px`); // the edit bar stays inside the visible part of the sheet

    // Scroll only inside the sheet (not the whole page) to a row that was just saved.
    const flashed = $("#sheetWrap tr.flash");
    if (flashed) {
      wrap.scrollTop += flashed.getBoundingClientRect().top - wrap.getBoundingClientRect().top - wrap.clientHeight / 2;
      ui.flashSlot = null;
    }
    const ed = ui.inline && ui.inline.machine === ui.machine ? ui.inline : null;
    if (ed && ed.focus) {
      const n = $(`#sheetWrap [data-f="${ed.focus}"]`);
      if (n) {
        const r = n.getBoundingClientRect(), w = wrap.getBoundingClientRect();
        if (r.top < w.top + 60 || r.bottom > w.bottom - 60) wrap.scrollTop += r.top - w.top - wrap.clientHeight / 3;
        n.focus({ preventScroll: true });
        if (n.select) n.select();
      }
      ed.focus = null;
    }
    renderPrev();
    fitSheet();
    paintCur(false);
  }

  // ---------- The sheet fills the screen below the bar (owner, 5 Dec 2026: less scrolling) ----------
  // Desktop: the sheet box ends at the bottom of the window; the page itself does not scroll, only the sheet
  // (its headings and totals stay in view). Phones keep the normal page scroll.
  function fitSheet() {
    const w = $("#sheetWrap"), page = $("#page-sheets");
    if (!w || page.hidden) return;
    if (window.innerWidth <= 820) { w.style.maxHeight = ""; return; }
    const top = w.getBoundingClientRect().top + window.scrollY;
    const tip = $(".sheet-tip");
    const below = (tip ? tip.offsetHeight + 6 : 0) + 14;
    w.style.maxHeight = `${Math.max(320, Math.floor(window.innerHeight - top - below))}px`;
  }
  window.addEventListener("resize", () => { if (!$("#page-sheets").hidden) fitSheet(); });

  // Day + Night / Day / Night (owner, 5 Dec 2026), remembered in this browser.
  const VIEW_KEY = "embos.sheetView";
  ui.sheetView = (() => { try { const v = localStorage.getItem(VIEW_KEY); return v === "Day" || v === "Night" ? v : "both"; } catch (e) { return "both"; } })();
  $("#sheetView").addEventListener("click", (e) => {
    const b = e.target.closest("[data-view]");
    if (!b || b.dataset.view === ui.sheetView) return;
    ui.sheetView = b.dataset.view;
    try { localStorage.setItem(VIEW_KEY, ui.sheetView); } catch (err) { /* this browser keeps no preference */ }
    $("#sheetWrap").scrollLeft = 0;
    renderSheets();
  });

  // ---------- Previous month, read only (owner, 28 Nov 2026: look at last month's sheet while typing) ----------
  const PREV_KEY = "stitchsync.prevOpen";
  const eyeIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/></svg>';
  const eyeOffIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.8 10.8 0 0 1-1.444 2.49"/><path d="M14.084 14.158a3 3 0 0 1-4.242-4.242"/><path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143"/><path d="m2 2 20 20"/></svg>';
  const lockIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>';
  ui.prevOpen = (() => { try { return localStorage.getItem(PREV_KEY) === "1"; } catch (e) { return false; } })();
  function prevMonth() { return M() === 1 ? { y: Y() - 1, m: 12 } : { y: Y(), m: M() - 1 }; }
  // The month shown: the previous month by default, or any month picked in the panel (owner, 28 Nov 2026).
  ui.refMonth = null; // "YYYY-MM" picked, or null = always the month before the one being entered
  function refMonth() {
    if (ui.refMonth) { const [y, m] = ui.refMonth.split("-").map(Number); if (y && m >= 1 && m <= 12) return { y, m }; }
    return prevMonth();
  }
  function renderPrev() {
    const { y, m } = refMonth(), name = `${MONTHS[m - 1]} ${y}`;
    const isPrev = (() => { const p = prevMonth(); return p.y === y && p.m === m; })(), isCurrent = y === Y() && m === M();
    const btn = $("#prevToggle"), panel = $("#prevPanel");
    btn.setAttribute("aria-expanded", String(ui.prevOpen));
    btn.innerHTML = `${ui.prevOpen ? eyeOffIcon : eyeIcon}<span>${ui.prevOpen ? "Hide" : "Show"} ${name}</span>`;
    $("#prevNote").textContent = `M-${ui.machine} · read only, for reference${ui.prevOpen ? " · choose any month in the panel" : ""}`;
    panel.hidden = !ui.prevOpen;
    if (!ui.prevOpen) { $("#prevWrap").innerHTML = ""; return; }
    const count = state.entries.filter((e) => e.machine === ui.machine && Store.inMonth(e, y, m)).length;
    const picker = $("#refMonth");
    if (!picker || document.activeElement !== picker) {
      $("#prevHead").innerHTML = `${lockIcon}<b>M-${ui.machine}</b>
        <label class="ref-pick"><span class="sr-only">Month to show</span><input type="month" id="refMonth" class="input" value="${Store.ym(y, m)}" aria-label="Month to show"></label>
        ${isPrev ? "" : `<button type="button" class="btn-text" data-ref-reset>Back to previous month</button>`}
        <span id="refCount"></span>`;
    }
    $("#refCount").textContent = `${count ? `${count} shift${count === 1 ? "" : "s"} · read only` : "read only"}${isCurrent ? " · this is the month you are entering" : ""}`;
    const wrap = $("#prevWrap");
    if (!count) { wrap.innerHTML = `<div class="empty-state"><b>No shifts on M-${ui.machine} in ${name}</b>Pick another month above, or another machine tab.</div>`; wrap.dataset.key = ""; return; }
    const keepTop = wrap.scrollTop, keepLeft = wrap.scrollLeft, same = wrap.dataset.key === `${ui.machine}|${y}-${m}`;
    wrap.innerHTML = sheetTableHtml(false, { y, m, label: ` · ${name}`, plain: true });
    wrap.dataset.key = `${ui.machine}|${y}-${m}`;
    if (same) { wrap.scrollTop = keepTop; wrap.scrollLeft = keepLeft; }
  }
  $("#prevHead").addEventListener("change", (e) => {
    if (e.target.id !== "refMonth") return;
    const v = e.target.value;
    ui.refMonth = /^\d{4}-\d{2}$/.test(v) ? v : null;
    const p = prevMonth();
    if (ui.refMonth === Store.ym(p.y, p.m)) ui.refMonth = null; // the default again: keeps following the month being entered
    e.target.blur();
    renderPrev();
  });
  $("#prevHead").addEventListener("click", (e) => {
    if (!e.target.closest("[data-ref-reset]")) return;
    ui.refMonth = null;
    renderPrev();
  });
  $("#prevToggle").addEventListener("click", () => {
    ui.prevOpen = !ui.prevOpen;
    try { localStorage.setItem(PREV_KEY, ui.prevOpen ? "1" : "0"); } catch (e) { /* this browser keeps no preference */ }
    renderPrev();
    if (ui.prevOpen) $("#prevPanel").scrollIntoView({ block: "nearest", behavior: "smooth" });
  });

  /** Which box to start in when a cell is clicked. */
  function fieldOfCell(td) {
    const i = [...td.parentElement.children].indexOf(td);
    const c = cols[i < cols.length ? i : i - cols.length - 1];
    return EDIT_FIELDS.includes(c) ? c : "stitch";
  }
  $("#machineTabs").addEventListener("click", (e) => {
    const t = e.target.closest("[data-m]"); if (!t) return;
    ui.machine = Number(t.dataset.m); renderSheets();
  });
  // ---------- Excel-style keyboard (owner, 9 Dec 2026) ----------
  //   A cell cursor (ui.cur) moves with the arrow keys. Click = select the cell, double-click / Enter / F2 = type
  //   in it, or just start typing (the first key goes into the box). While typing: Enter or Up / Down saves and
  //   moves to the next row, Left / Right at the edge of a box moves to the next box, Esc cancels.
  //   Phones and tablets (touch) keep one tap = open, as before.
  const touchOnly = () => window.matchMedia && window.matchMedia("(hover: none) and (pointer: coarse)").matches;
  ui.cur = null; // { date, shift, c }
  const curCell = () => ui.cur && $(`#sheetWrap tr[data-date="${ui.cur.date}"] td[data-shift="${ui.cur.shift}"][data-c="${ui.cur.c}"]`);
  function paintCur(focus) {
    $$("#sheetWrap td.cur").forEach((n) => { n.classList.remove("cur"); n.removeAttribute("tabindex"); });
    if (ui.inline && ui.inline.machine === ui.machine) return;
    let td = curCell();
    if (!td) {
      // first visit / cell gone (other view): first row of the shift shown, Stitch column
      td = $(`#sheetWrap tr[data-date] td[data-c="stitch"]`);
      if (!td) return;
      ui.cur = { date: td.parentElement.dataset.date, shift: td.dataset.shift, c: "stitch" };
    }
    td.classList.add("cur");
    td.tabIndex = 0;
    if (focus) {
      td.focus({ preventScroll: true });
      const w = $("#sheetWrap"), r = td.getBoundingClientRect(), b = w.getBoundingClientRect();
      const headH = ($("#sheetWrap thead") || { offsetHeight: 0 }).offsetHeight, footH = ($("#sheetWrap tfoot") || { offsetHeight: 0 }).offsetHeight;
      if (r.top < b.top + headH) w.scrollTop -= b.top + headH - r.top + 4;
      else if (r.bottom > b.bottom - footH) w.scrollTop += r.bottom - (b.bottom - footH) + 4;
      if (r.left < b.left + 110) w.scrollLeft -= b.left + 110 - r.left;
      else if (r.right > b.right) w.scrollLeft += r.right - b.right + 4;
    }
  }
  function setCur(td, focus = true) {
    if (!td || !td.dataset.c) return;
    ui.cur = { date: td.parentElement.dataset.date, shift: td.dataset.shift, c: td.dataset.c };
    paintCur(focus);
  }
  /** Move the cursor: dx = across columns (Day then Night), dy = rows. */
  function moveCur(dx, dy) {
    const td = curCell(); if (!td) return paintCur(true);
    if (dx) {
      const list = $$("td[data-c]", td.parentElement), i = list.indexOf(td), n = list[i + dx];
      if (n) setCur(n);
      return;
    }
    const rows = $$("#sheetWrap tbody tr[data-date]"), r = rows.indexOf(td.parentElement);
    for (let k = r + dy; k >= 0 && k < rows.length; k += dy) {
      const n = $(`td[data-shift="${ui.cur.shift}"][data-c="${ui.cur.c}"]`, rows[k]);
      if (n) return setCur(n);
    }
  }
  const editField = (c) => (EDIT_FIELDS.includes(c) ? c : "stitch");
  /** Open the cursor's shift for typing; key = the first character typed (replaces the box). */
  function editCur(key) {
    const td = curCell(); if (!td) return;
    const f = editField(ui.cur.c);
    openInline(ui.machine, ui.cur.date, ui.cur.shift, f);
    if (key == null) return;
    const el = $(`#sheetWrap [data-f="${f}"]`); if (!el) return;
    if (el.tagName === "SELECT") {
      const o = [...el.options].find((x) => x.value && x.text.toLowerCase().startsWith(key.toLowerCase()));
      if (o) { el.value = o.value; el.dispatchEvent(new Event("change", { bubbles: true })); }
    } else {
      el.value = key;
      el.setSelectionRange(key.length, key.length);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    }
  }
  $("#sheetWrap").addEventListener("click", (e) => {
    const act = e.target.closest("[data-inline]");
    if (act) return inlineAction(act.dataset.inline);
    const td = e.target.closest("td[data-shift]");
    if (!td || td.classList.contains("editing")) return;
    const date = td.parentElement.dataset.date;
    if (!date) return;
    if (touchOnly()) return openInline(ui.machine, date, td.dataset.shift, fieldOfCell(td));
    setCur(td);
  });
  $("#sheetWrap").addEventListener("dblclick", (e) => {
    const td = e.target.closest("td[data-shift]");
    if (!td || td.classList.contains("editing") || !td.parentElement.dataset.date) return;
    setCur(td, false);
    openInline(ui.machine, td.parentElement.dataset.date, td.dataset.shift, fieldOfCell(td));
  });
  /** Is the caret at the start / end of a box (or is all its text selected)? */
  function atEdge(el, end) {
    if (el.tagName === "SELECT") return true;
    const len = el.value.length;
    if (el.selectionStart === 0 && el.selectionEnd === len) return true;
    return end ? el.selectionStart === len && el.selectionEnd === len : el.selectionStart === 0 && el.selectionEnd === 0;
  }
  $("#sheetWrap").addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const editingHere = ui.inline && ui.inline.machine === ui.machine;
    if (!editingHere) {
      const td = e.target.closest && e.target.closest("td[data-c]");
      if (!td) return;
      const mv = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (mv) { e.preventDefault(); return moveCur(mv[0], mv[1]); }
      if (e.key === "Enter" || e.key === "F2") { e.preventDefault(); return editCur(null); }
      if (e.key.length === 1 && e.key !== " ") { e.preventDefault(); return editCur(e.key); }
      if (e.key === " ") { e.preventDefault(); return editCur(null); }
      return;
    }
    if (!e.target.closest(".editing, .edit-bar")) return;
    const el = e.target;
    if (e.key === "Escape") { e.preventDefault(); return inlineAction("cancel"); }
    if (!el.matches("[data-f]")) return;
    if (e.key === "Enter" || ((e.key === "ArrowDown" || e.key === "ArrowUp") && el.tagName !== "SELECT" && !(el.list && el.value.trim()))) {
      e.preventDefault();
      // save, then the cursor goes one row down (Enter / Down) or up (Up), same column, like Excel
      const f = el.dataset.f, k = ui.inline;
      ui.cur = { date: k.date, shift: k.shift, c: f };
      ui.curMove = e.key === "ArrowUp" ? -1 : 1;
      inlineAction("save");
      if (ui.inline) ui.curMove = 0; // not saved (error shown): stay
      return;
    }
    if ((e.key === "ArrowRight" || e.key === "ArrowLeft") && atEdge(el, e.key === "ArrowRight")) {
      const boxes = $$("#sheetWrap .editing [data-f]"), i = boxes.indexOf(el), n = boxes[i + (e.key === "ArrowRight" ? 1 : -1)];
      if (n) { e.preventDefault(); n.focus(); if (n.select) n.select(); }
    }
  });
  const liveBonus = () => {
    const v = readInlineDom();
    if (v) $$("#sheetWrap [data-live-bonus]").forEach((out) => (out.textContent = inlineBonusText(inlineDraft(v))));
  };
  $("#sheetWrap").addEventListener("input", (e) => { if (e.target.matches("[data-f]")) { e.target.classList.remove("invalid"); liveBonus(); } });
  $("#sheetWrap").addEventListener("change", (e) => { if (e.target.matches("[data-f]")) liveBonus(); });
  $("#sheetWrap").addEventListener("focusout", (e) => {
    if (e.target.matches('[data-f="stitch"]')) { const n = parseNum(e.target.value); if (Number.isFinite(n)) e.target.value = inr(n); }
    if (e.target.matches('[data-f^="op"]')) e.target.value = Store.cleanName(e.target.value);
  });
  // hover one half (Day or Night) of a row
  $("#sheetWrap").addEventListener("mouseover", (e) => {
    $$("#sheetWrap td.hover").forEach((n) => n.classList.remove("hover"));
    const td = e.target.closest("td[data-shift]");
    if (!td || td.classList.contains("editing")) return;
    $$(`td[data-shift="${td.dataset.shift}"]`, td.parentElement).forEach((n) => n.classList.add("hover"));
  });
  $("#sheetWrap").addEventListener("mouseleave", () => $$("#sheetWrap td.hover").forEach((n) => n.classList.remove("hover")));

  // =====================================================================
  // DASHBOARD
  // =====================================================================
  const filterEls = { operator: "#flOp", machine: "#flMachine", shift: "#flShift", mode: "#flMode", from: "#flFrom", to: "#flTo" };
  $("#filters").addEventListener("input", readFilters);
  $("#filters").addEventListener("change", readFilters);
  $("#filters").addEventListener("reset", () => setTimeout(readFilters, 0));
  function readFilters() {
    ui.filters = {};
    for (const [k, s] of Object.entries(filterEls)) { const v = $(s).value; if (v) ui.filters[k] = v; }
    renderDashboard();
  }
  // Filter bar (owner, 3 Dec 2026: bigger, one tap): Machine, Shift and Fixed/Stitch are button rows that set the
  // hidden selects; dates have quick buttons; a summary line names what is on, each with an × to remove it.
  const setField = (id, v) => { const el = $("#" + id); if (el.value === v) return; el.value = v; el.dispatchEvent(new Event("change", { bubbles: true })); };
  $$("#filters .fl-seg").forEach((g) => g.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-value]");
    if (b) setField(g.dataset.for, b.dataset.value);
  }));
  // Arrow keys move along a button row, like a radio group.
  $$("#filters .fl-seg").forEach((g) => g.addEventListener("keydown", (e) => {
    if (!["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp"].includes(e.key)) return;
    const bs = $$("button", g), i = bs.indexOf(document.activeElement);
    if (i < 0) return;
    e.preventDefault();
    const j = (i + (e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : bs.length - 1)) % bs.length;
    bs[j].focus(); bs[j].click();
  }));
  $("#filters .date-quick").addEventListener("click", (e) => {
    const b = e.target.closest("[data-days]");
    if (!b) return;
    const y = Y(), m = M(), last = Store.daysInMonth(y, m);
    const [from, to] = b.dataset.days === "first" ? [1, 15] : b.dataset.days === "second" ? [16, last] : [0, 0];
    $("#flFrom").value = from ? Store.isoDate(y, m, from) : "";
    $("#flTo").value = to ? Store.isoDate(y, m, to) : "";
    readFilters();
  });
  $("#flSummary").addEventListener("click", (e) => {
    const x = e.target.closest("[data-drop]");
    if (!x) return;
    const k = x.dataset.drop;
    if (k === "operator") { $("#flOp").value = ""; $("#flOpText").value = ""; $("#flOpClear").hidden = true; }
    if (k === "dates") { $("#flFrom").value = ""; $("#flTo").value = ""; }
    if (filterEls[k] && k !== "operator") $(filterEls[k]).value = "";
    readFilters();
  });
  // Phone: filters fold away so the operator table is the first thing seen (owner, 3 Dec 2026).
  $("#flToggle").addEventListener("click", () => {
    const open = !$("#filters").classList.contains("open");
    $("#filters").classList.toggle("open", open);
    $("#flToggle").setAttribute("aria-expanded", String(open));
    $("#flToggle .fl-t").textContent = open ? "Hide filters" : "Show filters";
  });
  function syncFilterBar() {
    $$("#filters .fl-seg").forEach((g) => {
      const v = $("#" + g.dataset.for).value;
      $$("button", g).forEach((b) => { const on = b.dataset.value === v; b.setAttribute("aria-checked", String(on)); b.tabIndex = on ? 0 : -1; });
    });
    const f = ui.filters, parts = [];
    const chip = (key, text) => `<span class="fl-chip">${esc(text)}<button type="button" data-drop="${key}" aria-label="Remove ${esc(text)}">&times;</button></span>`;
    if (f.operator) parts.push(chip("operator", f.operator));
    if (f.machine) parts.push(chip("machine", `M-${f.machine}`));
    if (f.shift) parts.push(chip("shift", `${f.shift} shift`));
    if (f.mode) parts.push(chip("mode", f.mode));
    if (f.from || f.to) parts.push(chip("dates", f.from && f.to ? `${dShort(f.from)} – ${dShort(f.to)}` : f.from ? `From ${dShort(f.from)}` : `Up to ${dShort(f.to)}`));
    $("#flSummary").innerHTML = parts.length ? `<span class="fl-on">Showing only:</span> ${parts.join("")}` : `Showing everything for ${MONTHS[M() - 1]} ${Y()}`;
    $("#flReset").disabled = !parts.length;
    $("#filters").classList.toggle("is-on", parts.length > 0);
    const y = Y(), m = M(), last = Store.daysInMonth(y, m);
    const q = (from, to) => ($("#flFrom").value === from && $("#flTo").value === to);
    $$("#filters [data-days]").forEach((b) => b.setAttribute("aria-pressed", String(
      b.dataset.days === "all" ? q("", "") : b.dataset.days === "first" ? q(Store.isoDate(y, m, 1), Store.isoDate(y, m, 15)) : q(Store.isoDate(y, m, 16), Store.isoDate(y, m, last)))));
  }

  function renderDashboard() {
    const y = Y(), m = M();
    setMeta($("#dashPeriod"), `${MONTHS[m - 1]} ${y} · ${FIRM.name} · Machines M-1 to M-${LAST_M}${addedNow()}`);
    $("#flFrom").min = $("#flTo").min = Store.isoDate(y, m, 1);
    $("#flFrom").max = $("#flTo").max = Store.isoDate(y, m, Store.daysInMonth(y, m));

    syncFilterBar();
    if (SA) {
      $("#dashOpsTitle").textContent = "Operator salary + bonus by machine";
      $("#dashOpsHint").textContent = "Darker box = more salary + bonus on that machine. Click a name to see every shift.";
      $("#dashBarsTitle").textContent = "Salary + bonus by machine";
      $("#dashBarsHint").textContent = "Longest bar = machine that paid the most";
    }
    const { rows, kpi, byMachine } = Store.dashboard(state, y, m, ui.filters);
    const machines = ui.filters.machine ? [Number(ui.filters.machine)] : machinesNow();

    // Total salary (owner, 8 Dec 2026): the month salary from the Salary page, for the operators shown. Salary is worked out
    // for the whole month, so date / machine / shift / mode filters do not split it (the card says so).
    const sal = Store.salary(state, y, m);
    const salRows = ui.filters.operator ? sal.rows.filter((r) => r.operator === ui.filters.operator) : sal.rows;
    const salTotal = salRows.reduce((a, r) => a + (r.salaryPay || 0), 0);
    const f = ui.filters, first = Store.isoDate(y, m, 1), last = Store.isoDate(y, m, Store.daysInMonth(y, m));
    const partial = !!(f.machine || f.shift || f.mode || (f.from && f.from !== first) || (f.to && f.to !== last));
    // One card (owner, 9 Dec 2026): Salary + Bonus total, with the bonus total and salary total at the bottom.
    // Bonus = bonus only (ST without the ₹650 Fix wage, SA without the basic), for the filters shown;
    // Salary = month salary from the Salary page (includes that Fix wage / basic), so the two add up to the payable.
    const bonusTotal = kpi.bonus - kpi.basic, both = salTotal + bonusTotal;
    $("#kpis").innerHTML = `
      <div class="card kpi k-main k-pay"><div class="k-label">Salary + Bonus</div><div class="k-value">${rupee(both)}</div>
        <div class="k-split"><span><small>Bonus</small><b class="k-b">${rupee(bonusTotal)}</b></span><i aria-hidden="true">+</i><span><small>Salary</small><b class="k-s">${rupee(salTotal)}</b></span></div>
        ${partial ? `<div class="k-sub">Salary is for the whole month; filters change only the bonus</div>` : ""}</div>
      <div class="card kpi"><div class="k-label">Stitches</div><div class="k-value">${inr(kpi.stitch)}</div><div class="k-sub">${kpi.shifts} shifts entered</div></div>
      <div class="card kpi"><div class="k-label">Fixed / Stitch shifts</div><div class="k-value">${kpi.fixed} / ${kpi.stitchMode}</div><div class="k-sub">${kpi.off} with machine off or no stitches</div></div>
      <div class="card kpi"><div class="k-label">Operators working</div><div class="k-value">${kpi.operators}</div><div class="k-sub">of ${state.operators.length} on the list</div></div>`;

    // sort
    const { key, dir } = ui.sort;
    // Only people who worked in the period (owner, 3 Dec 2026): no 0-day rows, no BANDH (machine closed, not a person).
    const shown = rows.filter((r) => !Store.isMarker(r.operator) && machines.some((k) => r.per[k].days));
    const sorted = shown.sort((a, b) => key === "name" ? a.operator.localeCompare(b.operator) * dir : ((a[key] - b[key]) * dir || a.operator.localeCompare(b.operator)));

    if (!kpi.shifts) {
      $("#dashTable").innerHTML = `<div class="empty-state"><b>No entries match</b>Add entries for ${MONTHS[m - 1]} ${y} or change the filters.</div>`;
    } else {
      const arrow = (k) => (ui.sort.key === k ? (ui.sort.dir < 0 ? SORT_DOWN : SORT_UP) : "");
      const dayWord = (n) => `${n} day${n === 1 ? "" : "s"}`;
      // One box per machine: bonus large, days under it; blank when the operator did not work there.
      // The box colour deepens with the bonus earned there, so each person's main machine stands out.
      // SA (owner, 30 Dec 2026): a machine box = salary + bonus, the whole shift pay earned there. The columns at the
      // right split it: Basic (the salary inside the shift pay), Total bonus (bonus only) and Total (both).
      // Paid holidays and paid leave belong to no machine: they are on the Salary page only.
      const SA = Engine.IS_SA;
      const opPay = (r) => machines.reduce((s, k) => s + r.per[k].bonus, 0); // SA: salary + bonus. ST: the bonus, as always
      const opBasic = (r) => machines.reduce((s, k) => s + r.per[k].basic, 0);
      const topCell = Math.max(1, ...shown.flatMap((r) => machines.map((k) => r.per[k].bonus)));
      const topOp = Math.max(1, ...shown.map(opPay));
      const split = (pay, basic) => (SA ? ` title="Salary ${rupee(basic)} + Bonus ${rupee(pay - basic)}"` : "");
      const heat = (b) => Math.round(7 + 30 * Math.sqrt(Math.max(0, b) / topCell));
      const cell = ({ days, bonus, basic }, k) => days
        ? `<td class="mc on"${split(bonus, basic)} style="--route:var(--m${k});--heat:${heat(bonus)}%"><b>${rupee(bonus)}</b><small>${dayWord(days)}</small></td>`
        : `<td class="mc" aria-label="Did not work on M-${k}"></td>`;
      // Order (owner, 3 Dec 2026): name left, machines, then Total bonus and Days last on the right.
      // Main machine column removed (owner, 5 Dec 2026, both firms).
      const head = `<tr><th class="name sortable" data-sort="name">Operator${arrow("name")}</th>
        ${machines.map((k) => `<th class="mcol route" style="--route:var(--m${k})">M-${k}</th>`).join("")}
        ${SA ? `<th class="tot part sortable" data-sort="shiftSalary" title="Basic salary inside the shift pay">Basic${arrow("shiftSalary")}</th>
        <th class="tot part sortable" data-sort="bonusOnly" title="Bonus only, on the machines shown">Total bonus${arrow("bonusOnly")}</th>` : ""}
        <th class="tot sortable" data-sort="bonus" title="${SA ? "Basic + bonus on the machines shown. Paid holidays and paid leave are on the Salary page." : "Bonus on the machines shown"}">${SA ? "Total" : "Total bonus"}${arrow("bonus")}</th>
        <th class="tot td-days sortable" data-sort="presentDays" title="Different dates worked: a date on two machines, or Day and Night, counts once">Days${arrow("presentDays")}</th></tr>`;
      const body = sorted.map((r) => {
        const pay = opPay(r), basic = opBasic(r);
        return `<tr><td class="name"><button type="button" data-op="${esc(r.operator)}">${esc(r.operator)}</button></td>
          ${machines.map((k) => cell(r.per[k], k)).join("")}
          ${SA ? `<td class="tot part tot-basic">${rupee(basic)}</td><td class="tot part tot-basic">${rupee(pay - basic)}</td>` : ""}<td class="tot"><span class="tot-amt">${rupee(pay)}</span><span class="tot-bar" aria-hidden="true"><i style="width:${Math.round((pay / topOp) * 100)}%"></i></span></td><td class="tot td-days">${r.presentDays}</td></tr>`;
      }).join("");
      const sum = (fn) => shown.reduce((s, r) => s + fn(r), 0);
      const foot = `<tr><td class="name">All ${shown.length} operators</td>
        ${machines.map((k) => { const d = sum((r) => r.per[k].days), pay = sum((r) => r.per[k].bonus); return `<td class="mc"${split(pay, sum((r) => r.per[k].basic))}><b>${rupee(pay)}</b><small>${dayWord(d)}</small></td>`; }).join("")}
        ${SA ? `<td class="tot part">${rupee(sum(opBasic))}</td><td class="tot part">${rupee(sum(opPay) - sum(opBasic))}</td>` : ""}<td class="tot">${rupee(sum(opPay))}</td><td class="tot td-days">${sum((r) => r.presentDays)}</td></tr>`;
      $("#dashTable").innerHTML = `<table class="dash"><thead>${head}</thead><tbody>${body}</tbody><tfoot>${foot}</tfoot></table>`;
    }

    const max = Math.max(1, ...machinesNow().map((k) => byMachine[k].bonus)); // SA: salary + bonus, like the boxes (owner, 30 Dec 2026)
    $("#machineBars").innerHTML = machinesNow().map((k, i) => {
      const v = byMachine[k].bonus, pct = (v / max) * 100, sh = byMachine[k].shifts;
      return `<div class="bar-row" style="--route:var(--m${k})"><span class="bl">M-${k}</span>
        <div class="bar-track" title="${sh} shifts · ${inr(byMachine[k].stitch)} stitches"><div class="bar-fill" style="width:${pct}%;--i:${i}"></div></div>
        <span class="bar-val">${rupee(v)}<small>${sh} shift${sh === 1 ? "" : "s"}${Engine.IS_SA ? `<br>Salary ${rupee(byMachine[k].basic)}<br>Bonus ${rupee(v - byMachine[k].basic)}` : ""}</small></span></div>`;
    }).join("");
  }

  $("#dashTable").addEventListener("click", (e) => {
    const s = e.target.closest("[data-sort]");
    if (s) {
      const k = s.dataset.sort;
      ui.sort = { key: k, dir: ui.sort.key === k ? -ui.sort.dir : k === "name" ? 1 : -1 };
      return renderDashboard();
    }
    const b = e.target.closest("[data-op]");
    if (b) openOperator(b.dataset.op);
  });

  // ---------- Operator drawer ----------
  function openOperator(op) {
    const y = Y(), m = M();
    const list = state.entries
      .filter((e) => Store.inMonth(e, y, m) && e.ops.includes(op) && Engine.MACHINES.includes(e.machine) && Store.matchesFilters(e, { ...(ui.page === "salary" ? {} : ui.filters), operator: op }))
      .sort((a, b) => a.date.localeCompare(b.date) || (a.shift === "Day" ? -1 : 1) || a.machine - b.machine);
    let bonus = 0, basic = 0;
    const SA = Engine.IS_SA;
    const dates = new Set();
    const rowsHtml = list.map((e) => {
      const c = Store.bonus(state, e);
      const sp = payParts(c);
      bonus += sp.bonus; basic += sp.basic; dates.add(e.date);
      const md = Engine.normMode(e.mode);
      return `<tr><td>${dShort(e.date)}</td><td>${e.shift}</td><td>M-${e.machine}</td>
        <td class="r">${typeof e.stitch === "number" ? inr(e.stitch) : esc(e.stitch ?? "—")}</td>
        <td>${md ? `<span class="mode-tag mode-${md}">${md}</span>` : ""}</td>
        <td class="r">${e.ops.length}</td>${SA ? `<td class="r">${c.bonus == null ? "—" : inr(sp.basic)}</td>` : ""}<td class="r"><b>${c.bonus == null ? "—" : inr(sp.bonus)}</b></td></tr>`;
    }).join("");
    $("#drawerTitle").textContent = op;
    $("#drawerBody").innerHTML = `
      <div class="drawer-sum">
        ${SA ? `<div><b>${rupee(basic)}</b><span>Basic</span></div>` : ""}
        <div><b>${rupee(bonus)}</b><span>Bonus</span></div>
        <div><b>${list.length}</b><span>Shifts</span></div>
        <div><b>${dates.size}</b><span>Present days</span></div>
      </div>
      ${(() => { const r = Store.salary(state, y, m).rows.find((x) => x.operator === op); return r && r.extraFull ? `<p class="drawer-extra"><b>+ ${rupee(r.extra)} extra pay</b> for ${MONTHS[m - 1]} ${y}${r.extra !== r.extraFull ? ` (${rupee(r.extraFull)} a month × ${r.extraDays}/${r.daysInMonth} days present)` : ""}${r.extraNote ? ` · ${esc(r.extraNote)}` : ""}. Not part of the bonus; added on the Salary page.</p>` : ""; })()}
      ${list.length ? `<table class="mini"><thead><tr><th>Date</th><th>Shift</th><th>Machine</th><th class="r">Stitch</th><th>Mode</th><th class="r">Ops</th>${SA ? `<th class="r">Basic</th>` : ""}<th class="r">Bonus</th></tr></thead><tbody>${rowsHtml}</tbody></table>`
        : `<div class="empty-state"><b>No shifts</b>${esc(op)} has no entries for this period and filter.</div>`}`;
    $("#drawer").hidden = false;
    $("#drawer .icon-btn").focus();
  }
  $("#drawer").addEventListener("click", (e) => { if (e.target.closest("[data-close]")) $("#drawer").hidden = true; });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") $("#drawer").hidden = true; });

  // =====================================================================
  // SALARY (operators, supervisors, designers)
  // =====================================================================
  ui.salSort = { key: "total", dir: -1 };
  ui.salGroup = "operators";
  const GROUP_LABEL = { operators: "Operators", supervisors: "Supervisors", designers: "Designers" };
  const GROUP_ONE = { operators: "Operator", supervisors: "Supervisor", designers: "Designer" };
  function salaryState() {
    if (!state.salary) state.salary = { ...Store.DEFAULT_SALARY, perOp: {} };
    if (!state.salary.perOp) state.salary.perOp = {};
    return state.salary;
  }
  const BASIS_HINT = {
    full: "Full month: day rate × (days in the month − 1-operator Fix days), plus bonus, for every operator who worked at least 1 day.",
    perDay: "By days present: day rate × (days present − 1-operator Fix days + paid holidays + paid leave), plus bonus. A 1-operator Fix day pays the Fix day wage + range bonus instead of that day's rate.",
  };
  const xIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';

  function renderOpSettings() {
    const settings = Store.salarySettings(state);
    if (document.activeElement !== $("#salBase")) $("#salBase").value = inr(settings.base);
    $$("#basisPick button").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.value === settings.basis)));
    $("#basisHint").textContent = BASIS_HINT[settings.basis];
    if (document.activeElement !== $("#salLeave")) $("#salLeave").value = String(settings.paidLeave);
    $("#leaveHint").textContent = settings.basis === "full" && !SA
      ? `Paid leave: with "Full month" every day is paid already, so leave adds nothing.`
      : settings.paidLeave
        ? `Paid leave${SA ? " (paid at the 1-operator Multi or Sequence basic a day)" : ""}: ${settings.paidLeave} day${settings.paidLeave === 1 ? "" : "s"} paid when an operator is absent ${settings.paidLeave} day${settings.paidLeave === 1 ? "" : "s"} or less (no absence = ${settings.paidLeave} extra day${settings.paidLeave === 1 ? "" : "s"} paid). Absent more: no leave pay (only if they worked at least 1 day that month; unused leave is not carried over). 0 = no paid leave.`
        : "Paid leave is off (0). Absent days are not paid.";
  }

  function renderSalary() {
    const y = Y(), m = M();
    const pay = Store.payroll(state, y, m);
    const { rows, totals, settings, daysInMonth } = pay.operators;
    setMeta($("#salPeriod"), `${MONTHS[m - 1]} ${y} · ${daysInMonth} days · Operators, supervisors, designers`);
    renderOpSettings();

    const missing = pay.supervisors.totals.missing + pay.designers.totals.missing;
    $("#salKpis").innerHTML = `
      <div class="card kpi k-main"><div class="k-label">Total salary payable</div><div class="k-value">${rupee(pay.total)}</div><div class="k-sub">everyone, ${MONTHS[m - 1]} ${y}${pay.extra ? ` · includes ${rupee(pay.extra)} extra pay for ${pay.extraCount} ${pay.extraCount === 1 ? "person" : "people"}` : ""}${totals.advance || totals.carry ? `<br>after upaad ${rupee(pay.total - totals.total + totals.net)}` : ""}</div></div>
      <div class="card kpi"><div class="k-label">Operators</div><div class="k-value">${rupee(totals.total)}</div><div class="k-sub">${totals.paid} paid<br>Salary ${rupee(totals.salaryPay)} + Bonus ${rupee(totals.bonusOnly)}${totals.extra ? ` + Extra ${rupee(totals.extra)}` : ""}${totals.advance || totals.carry ? `<br>Upaad ${rupee(totals.advance)}${totals.carry ? ` + ${rupee(totals.carry)} from ${monthBefore(y, m)}` : ""}, <b>net ${rupee(totals.net)}</b>${totals.next ? `<br>${rupee(totals.next)} goes to ${monthAfter(y, m)}` : ""}` : ""}</div></div>
      <div class="card kpi"><div class="k-label">Supervisors</div><div class="k-value">${rupee(pay.supervisors.totals.total)}</div><div class="k-sub">${staffSub(pay.supervisors.totals)}</div></div>
      <div class="card kpi"><div class="k-label">Designers</div><div class="k-value">${rupee(pay.designers.totals.total)}</div><div class="k-sub">${staffSub(pay.designers.totals)}</div></div>`;

    $$("#salTabs .tab").forEach((t) => t.setAttribute("aria-selected", String(t.dataset.group === ui.salGroup)));
    $("#salOpsPanel").hidden = ui.salGroup !== "operators";
    $("#salStaffPanel").hidden = ui.salGroup === "operators";
    if (ui.salGroup !== "operators") return renderStaffSalary(ui.salGroup, pay[ui.salGroup], missing);

    $("#salOpsFoot").textContent = (SA
      ? `Shiv Arts: Days present = dates worked on any machine (Day and Night on the same date count as 1 day). Bonus comes from the Dashboard. The day rate is the Excel "Additional Salary" ÷ 30 (₹0 = bonus only, as in the November Excel). Day rate:`
      : `Days present = dates worked on ${dayRateMachines()} (Day and Night on the same date count as 1 day). ${bonusMachines()} pay bonus only: days there earn no day rate, and operators who worked only there get no paid holidays or paid leave. Bonus comes from the Dashboard and includes the Fix day wage for 1-operator Fix shifts. Day rate:`) + `  ${rupee(settings.base)} per day (${settings.basis === "full" ? "full month" : "by days present"}); change it on the Staff & Rates page or for one operator in the table. Paid holidays: ${pay.operators.holidays ? `${pay.operators.holidays} this month, paid at the ${SA ? "holiday / leave rate (1-operator Multi or Sequence basic)" : "day rate"} to operators who worked at least 1 day and did not work that date` : "none this month"} (set them in Staff & Rates → Holidays). Paid leave: ${settings.basis === "full" ? "not needed with Full month" : settings.paidLeave ? `${settings.paidLeave} day${settings.paidLeave === 1 ? "" : "s"} paid at the ${SA ? "holiday / leave rate" : "day rate"} when absent ${settings.paidLeave} day${settings.paidLeave === 1 ? "" : "s"} or less (no absence = extra pay), absent more = none` : "off"} (change it on the Staff & Rates page). Extra pay: type a full-month amount for anyone who did good work; absent days are cut (amount ÷ days in month × days present, paid holidays count as present), e.g. ₹2,000 with 26 of 30 days present pays ₹1,733. It is added to their total for this month only. Salary = ${SA ? "the Multi / Sequence basic salary inside each shift's pay (÷ operators) + paid holidays and paid leave" : "day rate × days + paid holidays + paid leave + the ₹650 day wage of 1-operator Fix shifts"}; Bonus = shift pay above that. Salary + Bonus = the same total as before.`;
    const find = $("#salFind").value.trim().toUpperCase();
    const showIdle = $("#salShowIdle").checked;
    const { key, dir } = ui.salSort;
    const list = rows
      .filter((r) => (showIdle || r.daysAll || r.extraFull || r.extraNote || r.advance || r.carry) && (!find || r.operator.toUpperCase().includes(find)))
      .sort((a, b) => key === "name" ? a.operator.localeCompare(b.operator) * dir : ((a[key] - b[key]) * dir || a.operator.localeCompare(b.operator)));

    if (!list.length) {
      $("#salTable").innerHTML = rows.some((r) => r.daysAll)
        ? `<div class="empty-state"><b>No operator matches</b>Clear the search or tick "Show operators with no shifts".</div>`
        : `<div class="empty-state"><b>No shifts in ${MONTHS[m - 1]} ${y}</b>Add entries on the Machine sheets page and salaries appear here.</div>`;
      return;
    }
    const arrow = (k) => (ui.salSort.key === k ? (ui.salSort.dir < 0 ? SORT_DOWN : SORT_UP) : "");
    const th = (k, label, cls = "") => `<th class="sortable ${cls}" data-sort="${k}">${label}${arrow(k)}</th>`;
    const nil = `<span class="zero">–</span>`;
    const n0 = (v, f = (x) => x) => (v ? f(v) : nil);
    // Order (owner, 3 Dec 2026): name, then what is paid (Total = Salary + Bonus + Extra), then the day counts behind it.
    const head = `<tr><th class="sr">Sr.</th>${th("name", "Employee name", "name l")}${th("total", "Total payable", "tot")}${th("advance", `<span title="Upaad (advance) given this month, cut from pay. Give it on the Upaad page.">Upaad</span>`, "money")}${th("net", `<span title="Total payable − upaad − extra upaad from last month. Never below 0: the rest goes to next month.">Net pay</span>`, "net-col")}${th("salaryPay", `<span title="${SA ? "Basic salary inside each shift's pay (Multi / Sequence ÷ operators) + paid holidays and paid leave." : "Day rate × days + paid holidays + paid leave + ₹650 day wage of 1-operator Fix shifts."}">Salary</span>`, "money")}${th("bonusOnly", `<span title="Shift pay above the basic salary">Bonus</span>`, "money")}${th("extra", "Extra pay")}<th class="l">Reason</th>${th("daysPresent", `<span title="${SA ? "Dates worked on any machine." : "Dates on M-1 to M-9. Days only on M-10 to M-14 are bonus only."}">Days present</span>`, "grp")}${SA ? th("dayRate", `<span title="Basic salary a day (1-operator basic): Multi or Sequence, whichever the operator worked more shifts on this month (tie = Multi). Paid holidays and paid leave are paid at this rate.">Salary / day</span>`) : th("base", `<span title="Day rate: salary for each day present">Salary / day</span>`)}${th("fixDays", "1-op Fix days")}${th("paidHolidays", "Paid holidays")}${th("paidLeave", "Paid leave")}</tr>`;
    const body = list.map((r, i) => `<tr class="${r.daysAll ? "" : "idle"}">
        <td class="sr">${i + 1}</td>
        <td class="name l"><button type="button" data-op="${esc(r.operator)}">${esc(r.operator)}</button></td>
        <td class="tot pay">${rupee(r.total)}</td>
        <td class="money adv-cell">${r.advance ? `<a href="#advances" class="adv-link" title="See upaad">− ${rupee(r.advance)}</a>` : r.carry ? "" : nil}${r.carry ? `<a href="#advances" class="adv-link adv-carry" title="Extra upaad from ${monthBefore(y, m)}, cut from this pay">− ${rupee(r.carry)} <small>from ${monthBefore(y, m)}</small></a>` : ""}</td>
        <td class="net-col">${rupee(r.net)}${r.next ? `<small class="adv-next" title="Upaad is more than the pay. The rest is cut from ${monthAfter(y, m)} pay.">${rupee(r.next)} goes to ${monthAfter(y, m)}</small>` : ""}</td>
        <td class="money" title="${r.shiftSalary ? `Base pay ₹${inr(r.basePay)} + salary inside shift pay ₹${inr(r.shiftSalary)}` : ""}">${n0(r.salaryPay, rupee)}</td>
        <td class="money" title="${r.bonus ? `Total shift pay ₹${inr(r.bonus)} − salary part ₹${inr(r.shiftSalary)}` : ""}">${n0(r.bonusOnly, rupee)}</td>
        ${extraCells("operators", r.operator, r)}
        <td class="grp num">${r.daysPresent}${r.bonusOnlyDays ? `<span class="bonus-only" title="${r.bonusOnlyDays} more date${r.bonusOnlyDays === 1 ? "" : "s"} only on ${bonusMachines()}: bonus only, no day rate">+${r.bonusOnlyDays}</span>` : ""}</td>
        ${SA ? `<td>${r.daysPresent ? `${inr(r.leaveRate)} <span class="muted small">${r.leaveKind}</span>` : nil}</td>` : `<td class="base">${baseInput(r.operator, r.base, r.custom)}</td>`}
        <td class="num">${n0(r.fixDays)}</td>
        <td class="num">${r.paidHolidays ? `<span class="hol-count">${r.paidHolidays}</span>` : nil}</td>
        <td class="num" title="${r.daysPresent ? `Absent ${r.absent} day${r.absent === 1 ? "" : "s"}` : ""}">${r.paidLeave ? `<span class="hol-count leave">${r.paidLeave}</span>` : nil}</td></tr>`).join("");
    const sum = (k) => list.reduce((s, r) => s + r[k], 0);
    const foot = `<tr><td></td><td class="name l">All ${list.length} operators</td><td class="tot">${rupee(sum("total"))}</td><td class="money">${sum("advance") + sum("carry") ? "− " + rupee(sum("advance") + sum("carry")) : nil}</td><td class="net-col">${rupee(sum("net"))}</td><td class="money">${rupee(sum("salaryPay"))}</td><td class="money">${rupee(sum("bonusOnly"))}</td><td>${rupee(sum("extra"))}</td><td></td><td class="grp num">${sum("daysPresent")}</td><td></td><td class="num">${sum("fixDays")}</td><td class="num">${sum("paidHolidays")}</td><td class="num">${sum("paidLeave")}</td></tr>`;
    $("#salTable").innerHTML = `<table class="dash sal"><thead>${head}</thead><tbody>${body}</tbody><tfoot>${foot}</tfoot></table>`;
  }

  function baseInput(name, base, custom) {
    return `<input class="base-input${custom ? " custom" : ""}" data-base="${esc(name)}" value="${inr(base)}" inputmode="decimal" aria-label="Day rate for ${esc(name)}" title="${custom ? "Own day rate for this operator (₹ per day)" : "Uses the common day rate (₹ per day)"}">${custom ? `<button type="button" class="base-reset" data-reset="${esc(name)}" title="Use the common day rate" aria-label="Reset ${esc(name)} to the common day rate">${xIcon}</button>` : ""}`;
  }

  /**
   * Extra pay amount + reason cells (owner, 26 Nov 2026): added to this month's total only.
   * The typed amount is for a full month; absent days are cut (owner, 4 Dec 2026), so the paid amount shows below.
   */
  function extraCells(group, name, r) {
    const who = esc(name), amount = r.extraFull, note = r.extraNote, dim = r.daysInMonth;
    const cut = amount && r.extra !== amount;
    const paid = !amount ? "" : `<span class="extra-paid${cut ? " cut" : ""}" title="${inr(amount)} ÷ ${dim} days × ${r.extraDays} day${r.extraDays === 1 ? "" : "s"} present">${cut ? `pays ${rupee(r.extra)} · ${r.extraDays}/${dim} days` : `full ${dim}/${dim} days`}</span>`;
    return `<td class="base extra-cell"><input class="base-input extra-input${amount ? " has" : ""}" data-extra="${who}" data-group="${group}" value="${amount ? inr(amount) : ""}" inputmode="numeric" placeholder="—" aria-label="Extra pay for ${who} (full month)" title="Extra money for good work, for a full month. Absent days are cut: amount ÷ days in month × days present.">${paid}</td>
        <td class="l note-cell"><input class="note-input" data-extra-note="${who}" data-group="${group}" value="${esc(note)}" maxlength="120" placeholder="${amount ? "Why? (optional)" : ""}" aria-label="Reason for ${who}'s extra pay"></td>`;
  }
  const staffSub = (t) => `${t.missing ? `${t.missing} without days worked` : `${t.paid} paid`}${t.extra ? ` · + ${rupee(t.extra)} extra` : ""}`;

  function renderStaffSalary(group, data) {
    const y = Y(), m = M();
    $("#salStaffTitle").textContent = group === "supervisors" ? "Salary - Supervisor" : "Salary - Designer";
    $("#salStaffNote").textContent = data.totals.missing ? `${data.totals.missing} of ${data.rows.length} still need days worked for ${MONTHS[m - 1]}` : `Days worked entered for everyone`;
    if (!data.rows.length) {
      $("#salStaffTable").innerHTML = `<div class="empty-state"><b>No ${GROUP_LABEL[group].toLowerCase()} yet</b>Add them on the Staff &amp; Rates page.</div>`;
      return;
    }
    const nil = `<span class="zero">–</span>`;
    const body = data.rows.map((r, i) => `<tr class="${r.daysWorked === null ? "idle" : ""}">
        <td class="sr">${i + 1}</td>
        <td class="name l">${esc(r.name)}</td>
        <td class="tot pay">${r.daysWorked === null && !r.extra ? nil : rupee(r.total)}</td>
        <td class="base days-cell"><input class="base-input days-input" data-days="${esc(r.name)}" data-group="${group}" value="${r.daysWorked ?? ""}" inputmode="decimal" placeholder="type" aria-label="Days worked by ${esc(r.name)}"></td>
        <td class="money">${r.daysWorked === null ? nil : rupee(r.pay)}</td>
        ${extraCells(group, r.name, r)}
        <td class="grp">${rupee(r.salary)}</td>
        <td class="num">${r.paidHolidays ? `<span class="hol-count">${r.paidHolidays}</span>` : nil}</td></tr>`).join("");
    const foot = `<tr><td></td><td class="name l">All ${data.rows.length}</td><td class="tot">${rupee(data.totals.total)}</td><td class="num">${data.rows.reduce((s, r) => s + (r.daysWorked || 0), 0)}</td><td class="money">${rupee(data.totals.pay)}</td><td>${rupee(data.totals.extra)}</td><td></td><td class="grp">${rupee(data.totals.salary)}</td><td class="num">${data.rows.reduce((s, r) => s + r.paidHolidays, 0)}</td></tr>`;
    $("#salStaffTable").innerHTML = `<table class="dash sal"><thead><tr><th class="sr">Sr.</th><th class="name l">${GROUP_ONE[group]} name</th><th class="tot">Total payable</th><th title="Type the days this person came to work">Days worked</th><th class="money">Salary for days</th><th>Extra pay</th><th class="l">Reason</th><th class="grp">Monthly salary</th><th>Paid holidays</th></tr></thead><tbody>${body}</tbody><tfoot>${foot}</tfoot></table>`;
  }

  $("#salTabs").addEventListener("click", (e) => {
    const t = e.target.closest("[data-group]"); if (!t) return;
    ui.salGroup = t.dataset.group; renderSalary();
  });
  $("#salStaffTable").addEventListener("change", (e) => {
    const inp = e.target.closest("[data-days]"); if (!inp) return;
    const raw = inp.value.trim(), dim = Store.daysInMonth(Y(), M());
    const v = raw === "" ? null : Number(raw.replace(/,/g, ""));
    if (v !== null && (!Number.isFinite(v) || v < 0 || v > dim || Math.round(v * 2) !== v * 2)) {
      toast(`Days worked must be a number from 0 to ${dim} (half days like 12.5 are fine).`, true);
      return renderSalary();
    }
    Store.setDaysWorked(state, inp.dataset.group, inp.dataset.days, Y(), M(), v);
    persist(); renderSalary();
    const again = $(`#salStaffTable [data-days="${CSS.escape(inp.dataset.days)}"]`);
    const rows = $$("#salStaffTable [data-days]"); const i = rows.indexOf(again);
    if (rows[i + 1]) rows[i + 1].focus();
  });
  $("#salStaffTable").addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.matches("[data-days]")) e.target.blur(); });

  // Extra pay (operators, supervisors and designers share these handlers)
  const EXTRA_FIELDS = "[data-extra], [data-extra-note]";
  function onExtraChange(e) {
    const inp = e.target.closest(EXTRA_FIELDS); if (!inp) return;
    e.stopPropagation();
    const table = e.currentTarget, group = inp.dataset.group;
    const name = inp.dataset.extra ?? inp.dataset.extraNote;
    const row = inp.closest("tr");
    const amtEl = row.querySelector("[data-extra]"), noteEl = row.querySelector("[data-extra-note]");
    const raw = amtEl.value.trim();
    const amount = raw === "" ? 0 : parseNum(raw);
    const fields = $$(EXTRA_FIELDS, table), at = fields.indexOf(inp);
    const before = Store.extraFor(state, group, name, Y(), M());
    const res = Store.setExtraPay(state, group, name, Y(), M(), amount, noteEl.value);
    if (!res.ok) { toast(res.error, true); renderSalary(); return; }
    const after = Store.extraFor(state, group, name, Y(), M());
    if (after.amount === before.amount && after.note === before.note) return; // nothing really changed
    persist(); renderSalary();
    if (inp.dataset.extra !== undefined && after.amount !== before.amount) {
      toast(after.amount ? `${name}: extra pay ${rupee(after.amount)} a month set for ${MONTHS[M() - 1]} ${Y()}. Absent days are cut.` : `${name}: extra pay removed for ${MONTHS[M() - 1]} ${Y()}.`);
    }
    // keep typing flowing: amount → its reason, reason → next person's amount
    const next = $$(EXTRA_FIELDS, $("#" + table.id))[at + 1];
    if (next && document.activeElement === document.body) next.focus();
  }
  for (const id of ["#salTable", "#salStaffTable"]) {
    $(id).addEventListener("change", onExtraChange, true);
    $(id).addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.matches(EXTRA_FIELDS)) e.target.blur(); });
  }

  function setCommonBase(v) {
    if (!dayRateOk(v)) { toast("Enter the day rate in rupees per day, for example 650 (paise like 633.33 are fine).", true); renderOpSettings(); return; }
    salaryState().base = r2(v); persist(); refreshPage();
    toast(`Day rate set to ${rupee(r2(v))} per day for every operator.`);
  }
  $("#salBase").addEventListener("change", () => setCommonBase(parseNum($("#salBase").value)));
  $("#salLeave").addEventListener("change", () => {
    const v = parseNum($("#salLeave").value);
    if (!Number.isInteger(v) || v < 0 || v > Store.MAX_LEAVE) { toast(`Paid leave must be a whole number of days from 0 to ${Store.MAX_LEAVE}, for example 1.`, true); return renderOpSettings(); }
    salaryState().paidLeave = v; persist(); refreshPage();
    toast(v ? `Paid leave set to ${v} day${v === 1 ? "" : "s"} a month for every operator.` : "Paid leave switched off (0 days).");
  });
  $("#salLeave").addEventListener("keydown", (e) => { if (e.key === "Enter") e.target.blur(); });
  $("#basisPick").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    salaryState().basis = b.dataset.value; persist(); refreshPage();
  });
  $("#salFind").addEventListener("input", renderSalary);
  $("#salShowIdle").addEventListener("change", renderSalary);

  const r2 = (x) => Math.round(x * 100) / 100;
  const dayRateOk = (v) => Number.isFinite(v) && v >= 0 && v <= 100000 && Math.abs(v * 100 - Math.round(v * 100)) < 1e-6;
  // Day rate inputs (Salary table and Staff & Rates operator list share these handlers)
  function onBaseClick(e) {
    const s = e.target.closest("[data-sort]");
    if (s && e.currentTarget.id === "salTable") { const k = s.dataset.sort; ui.salSort = { key: k, dir: ui.salSort.key === k ? -ui.salSort.dir : k === "name" ? 1 : -1 }; return renderSalary(); }
    const r = e.target.closest("[data-reset]");
    if (r) { delete salaryState().perOp[r.dataset.reset]; persist(); refreshPage(); return toast(`${r.dataset.reset} uses the common day rate again.`); }
    const b = e.target.closest("[data-op]");
    if (b) openOperator(b.dataset.op);
  }
  function onBaseChange(e) {
    const inp = e.target.closest("[data-base]"); if (!inp) return;
    const name = inp.dataset.base, v = parseNum(inp.value), set = salaryState();
    if (!dayRateOk(v)) { toast("Enter the day rate in rupees per day, for example 650.", true); return refreshPage(); }
    if (r2(v) === Store.salarySettings(state).base) delete set.perOp[name];
    else set.perOp[name] = r2(v);
    persist(); refreshPage();
    toast(`${name}: day rate ${rupee(r2(v))} per day.`);
  }
  for (const id of ["#salTable", "#opsTable"]) {
    $(id).addEventListener("click", onBaseClick);
    $(id).addEventListener("change", onBaseChange);
    $(id).addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.matches("[data-base]")) e.target.blur(); });
  }
  function refreshPage() { if (ui.page === "rates") renderRates(); else renderSalary(); }

  // =====================================================================
  // HOLIDAYS (owner, 26 Nov 2026): paid festival days
  // =====================================================================
  ui.holSel = null; // ISO date picked in the calendar
  const LONG_WEEK = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const dLong = (iso) => { const [yy, mm, dd] = iso.split("-").map(Number); return `${LONG_WEEK[new Date(iso + "T00:00:00").getDay()]}, ${dd} ${SHORT[mm - 1]} ${yy}`; };
  const todayIso = () => { const d = new Date(); return Store.isoDate(d.getFullYear(), d.getMonth() + 1, d.getDate()); };

  /** Operators on any machine on a date (they are paid normally that day, not as a holiday). */
  function workersOn(iso) {
    const set = new Set();
    for (const e of state.entries) if (e.date === iso && Engine.MACHINES.includes(e.machine)) for (const o of e.ops || []) if (o && !Store.isMarker(o)) set.add(o);
    return [...set];
  }

  function setPeriod(y, m) {
    state.year = y; state.month = m; persist();
    form.resetAll(true);
    setPeriodInput();
  }

  function renderHolidays() {
    const y = Y(), m = M();
    const dim = Store.daysInMonth(y, m);
    const list = Store.holidaysIn(state, y, m);
    const byDate = Object.fromEntries(list.map((h) => [h.date, h.name]));
    if (ui.holSel && !Store.inMonth({ date: ui.holSel }, y, m)) ui.holSel = null;
    $("#holMonth").textContent = `${MONTHS[m - 1]} ${y}`;

    // Calendar: weeks start on Monday
    const first = (new Date(y, m - 1, 1).getDay() + 6) % 7;
    const today = todayIso();
    let cells = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => `<div class="hol-wd${d === "Sun" ? " sun" : ""}" role="columnheader">${d}</div>`).join("");
    for (let i = 0; i < first; i++) cells += `<div class="hol-day blank" aria-hidden="true"></div>`;
    for (let d = 1; d <= dim; d++) {
      const iso = Store.isoDate(y, m, d);
      const name = byDate[iso];
      const sun = new Date(iso + "T00:00:00").getDay() === 0;
      const cls = ["hol-day", name ? "on" : "", sun ? "sun" : "", iso === ui.holSel ? "sel" : "", iso === today ? "today" : ""].filter(Boolean).join(" ");
      cells += `<button type="button" class="${cls}" data-hol="${iso}" role="gridcell" aria-pressed="${name ? "true" : "false"}" aria-label="${dLong(iso)}${name ? `, paid holiday: ${esc(name)}` : ""}"><span class="hol-num">${d}</span>${name ? `<span class="hol-name">${esc(name)}</span>` : ""}</button>`;
    }
    $("#holCal").innerHTML = cells;

    // Editor for the picked date
    const ed = $("#holEditor");
    if (!ui.holSel) {
      ed.innerHTML = `<div class="hol-ed-empty"><b>Pick a date</b>Click a day in the calendar to mark it as a paid holiday.</div>`;
    } else {
      const iso = ui.holSel, name = byDate[iso], workers = workersOn(iso);
      ed.innerHTML = `
        <div class="card-head"><h2>${dLong(iso)}</h2>${name ? `<span class="hol-badge">Paid holiday</span>` : ""}</div>
        <form class="hol-form" id="holForm" autocomplete="off">
          <label class="field-label" for="holName">Festival name</label>
          <input type="text" class="input" id="holName" maxlength="40" placeholder="For example Diwali" value="${esc(name || "")}">
          <div class="hol-actions">
            <button type="submit" class="btn btn-primary">${name ? "Save name" : "Mark as paid holiday"}</button>
            ${name ? `<button type="button" class="btn btn-danger" id="holRemove"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 11v6"/><path d="M14 11v6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>Remove holiday</button>` : ""}
          </div>
          ${workers.length ? `<p class="hint">${workers.length} operator${workers.length === 1 ? "" : "s"} worked on this date (${esc(workers.slice(0, 6).join(", "))}${workers.length > 6 ? "…" : ""}). They are paid for it as a normal working day, not twice.</p>` : ""}
        </form>`;
    }

    // This month
    $("#holCount").textContent = list.length ? `${list.length} paid holiday${list.length === 1 ? "" : "s"}` : "";
    $("#holList").innerHTML = list.length
      ? `<ul class="hol-list">${list.map((h) => `<li><button type="button" class="hol-pick" data-hol="${h.date}"><b>${dShort(h.date)}</b><span class="muted">${weekday(h.date)}</span><span class="hol-li-name">${esc(h.name)}</span></button><button type="button" class="base-reset" data-hol-remove="${h.date}" aria-label="Remove ${esc(h.name)} on ${dShort(h.date)}" title="Remove">${xIcon}</button></li>`).join("")}</ul>`
      : `<div class="empty-state"><b>No paid holidays in ${MONTHS[m - 1]}</b>Click a date in the calendar to add one.</div>`;
    if (list.length) {
      const sal = Store.salary(state, y, m);
      const days = sal.totals.paidHolidays, ops = sal.rows.filter((r) => r.paidHolidays).length;
      const amount = sal.rows.reduce((s, r) => s + r.paidHolidays * r.base, 0);
      $("#holEffect").textContent = sal.settings.basis === "full"
        ? `Base pay is set to "Full month", which already pays every day of the month, holidays included.`
        : ops ? `${MONTHS[m - 1]}: ${ops} operator${ops === 1 ? "" : "s"} paid for ${days} holiday day${days === 1 ? "" : "s"} in total, about ${rupee(Math.round(amount))} at their day rates. Only operators who worked at least 1 day this month get holiday pay.`
          : `No operator has shifts in ${MONTHS[m - 1]} yet. Holiday pay is added once an operator has worked at least 1 day this month.`;
    } else $("#holEffect").textContent = "";

    // This year
    $("#holYearTitle").textContent = `All of ${y}`;
    const year = Object.keys(state.holidays || {}).filter((d) => d.startsWith(y + "-")).sort();
    $("#holYear").innerHTML = year.length
      ? `<ul class="hol-list hol-year">${year.map((d) => `<li><button type="button" class="hol-pick" data-hol-goto="${d}"><b>${dShort(d)}</b><span class="muted">${weekday(d)}</span><span class="hol-li-name">${esc((state.holidays[d] || {}).name || "Holiday")}</span></button></li>`).join("")}</ul>`
      : `<div class="empty-state"><b>None yet</b>Holidays you mark appear here for the whole year.</div>`;
  }

  $("#holPrev").addEventListener("click", () => { const y = Y(), m = M(); setPeriod(m === 1 ? y - 1 : y, m === 1 ? 12 : m - 1); ui.holSel = null; renderHolidays(); });
  $("#holNext").addEventListener("click", () => { const y = Y(), m = M(); setPeriod(m === 12 ? y + 1 : y, m === 12 ? 1 : m + 1); ui.holSel = null; renderHolidays(); });
  $("#page-holidays").addEventListener("click", (e) => {
    const rm = e.target.closest("[data-hol-remove]");
    if (rm) {
      const iso = rm.dataset.holRemove, name = (state.holidays[iso] || {}).name || "Holiday";
      Store.removeHoliday(state, iso); persist(); renderHolidays();
      return toast(`${name} (${dShort(iso)}) removed. ${dShort(iso)} is a normal day again.`);
    }
    const go2 = e.target.closest("[data-hol-goto]");
    if (go2) {
      const [yy, mm] = go2.dataset.holGoto.split("-").map(Number);
      if (yy !== Y() || mm !== M()) setPeriod(yy, mm);
      ui.holSel = go2.dataset.holGoto; renderHolidays();
      return $("#holName") && $("#holName").focus();
    }
    const day = e.target.closest("[data-hol]");
    if (day) { ui.holSel = day.dataset.hol; renderHolidays(); if ($("#holName")) $("#holName").focus(); return; }
    if (e.target.closest("#holRemove")) {
      const iso = ui.holSel, name = (state.holidays[iso] || {}).name || "Holiday";
      Store.removeHoliday(state, iso); persist(); renderHolidays();
      toast(`${name} (${dShort(iso)}) removed. ${dShort(iso)} is a normal day again.`);
    }
  });
  $("#page-holidays").addEventListener("submit", (e) => {
    if (e.target.id !== "holForm") return;
    e.preventDefault();
    const iso = ui.holSel, was = !!state.holidays[iso];
    const res = Store.setHoliday(state, iso, $("#holName").value);
    if (!res.ok) return toast(res.error, true);
    persist(); renderHolidays();
    toast(was ? `${dShort(iso)} renamed to ${res.name}.` : `${dShort(iso)} is now a paid holiday (${res.name}).`);
  });
  // Arrow keys move around the calendar
  $("#holCal").addEventListener("keydown", (e) => {
    const b = e.target.closest("[data-hol]"); if (!b) return;
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key]; if (!step) return;
    e.preventDefault();
    const days = $$("#holCal [data-hol]"), i = days.indexOf(b), n = days[i + step];
    if (n) n.focus();
  });

  // =====================================================================
  // UPAAD / ADVANCES (owner, 9 Dec 2026): cash taken during the month, cut from that month's pay.
  // More than earned can be given after a question; the extra is cut from the next month (owner, 27 Dec 2026). 60% or more of the earned pay taken = red warning for the owner.
  // Simple flow (owner, 9 Dec 2026): tap an operator card → type amount → Give. Date defaults to today.
  // =====================================================================
  ui.adv = { range: "month", find: "", only60: false, op: "" };
  const monthBefore = (y, m) => MONTHS[m === 1 ? 11 : m - 2], monthAfter = (y, m) => MONTHS[m === 12 ? 0 : m];
  const pctTxt = (p) => `${Math.round(p * 100)}%`;
  const dFull = (iso) => { const [yy, mm, dd] = iso.split("-").map(Number); return `${String(dd).padStart(2, "0")} ${SHORT[mm - 1]} ${yy}`; };
  const opsSorted = () => state.operators.filter((o) => !Store.isMarker(o)).slice().sort((a, b) => a.localeCompare(b));
  const trashIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>';
  function meter(pct, extra = 0) {
    const w = Math.min(100, pct * 100), x = Math.max(0, Math.min(100 - w, extra * 100));
    const cls = pct + extra >= Store.ADVANCE_WARN ? " warn" : "";
    return `<span class="adv-meter${cls}" aria-hidden="true"><span class="adv-fill" style="width:${w}%"></span>${x ? `<span class="adv-ghost" style="left:${w}%;width:${x}%"></span>` : ""}<span class="adv-line"></span></span>`;
  }
  function advDefaultDate() {
    const t = todayIso(), y = Y(), m = M();
    return t.slice(0, 7) === Store.ym(y, m) ? t : Store.isoDate(y, m, Store.daysInMonth(y, m));
  }


  function renderAdvances() {
    const y = Y(), m = M(), A = ui.adv;
    const sum = Store.advanceSummary(state, y, m), t = sum.totals;
    $("#advMonth").textContent = `${MONTHS[m - 1]} ${y}`;
    // One plain summary line
    const moved = (t.carry ? `<div class="adv-sum-fig owe"><b>${rupee(t.carry)}</b><span>extra from ${monthBefore(y, m)}, cut now</span></div>` : "")
      + (t.next ? `<div class="adv-sum-fig owe"><b>${rupee(t.next)}</b><span>extra goes to ${monthAfter(y, m)} (${t.over} operator${t.over === 1 ? "" : "s"})</span></div>` : "");
    $("#advSum").innerHTML = (t.count
      ? `<div class="adv-sum-fig"><b>${rupee(t.advance)}</b><span>upaad given in ${MONTHS[m - 1]}</span></div>
         <div class="adv-sum-fig"><b>${t.people}</b><span>operator${t.people === 1 ? "" : "s"} took upaad</span></div>
         ${t.warn ? `<button type="button" class="adv-sum-fig bad" id="advSum60" title="Show only operators who crossed 60%"><b>${t.warn}</b><span>crossed 60%</span></button>` : `<div class="adv-sum-fig"><b>0</b><span>crossed 60%</span></div>`}`
      : `<div class="adv-sum-empty">No upaad given in ${MONTHS[m - 1]} ${y} yet.</div>`) + moved;

    // Operator cards: A to Z, operators with no pay yet at the end
    const byOp = new Map(sum.rows.map((r) => [r.op, r]));
    const find = A.find.trim().toUpperCase();
    $("#advOnly60").checked = A.only60;
    const cards = opsSorted().concat(sum.rows.filter((r) => (r.advance || r.carry) && !state.operators.includes(r.op)).map((r) => r.op))
      .map((op) => byOp.get(op) || { op, earned: 0, advance: 0, carry: 0, next: 0, left: 0, pct: 0, warn: false, count: 0 })
      .filter((r) => (!find || r.op.includes(find)) && (!A.only60 || r.warn))
      .sort((a, b) => (b.next > 0) - (a.next > 0) || b.warn - a.warn || (b.earned > 0) - (a.earned > 0) || a.op.localeCompare(b.op)); // more than pay first, then 60% crossed, then A to Z
    $("#advGrid").innerHTML = cards.length ? cards.map((r) => {
      const none = r.earned <= 0, took = r.advance + r.carry;
      const from = r.carry ? `<span class="adv-c-from">${rupee(r.carry)} extra from ${monthBefore(y, m)}</span>` : "";
      return `<button type="button" class="adv-card${r.warn ? " bad" : ""}${none && !took ? " none" : ""}${took ? " took" : ""}" data-adv-open="${esc(r.op)}">
        <span class="adv-c-top"><b class="adv-c-name">${esc(r.op)}</b>${r.next ? `<span class="adv-flag">More than pay</span>` : r.warn ? `<span class="adv-flag">60% crossed</span>` : took ? `<span class="adv-c-pct">${pctTxt(r.pct)}</span>` : ""}</span>
        ${none ? `<span class="adv-c-line">No pay earned yet${r.advance ? ` · took ${rupee(r.advance)}` : ""}</span>`
          : `<span class="adv-c-line">${r.advance ? `Took <b>${rupee(r.advance)}</b> of ${rupee(r.earned)}` : `Earned ${rupee(r.earned)} · no upaad`}</span>
             ${took ? meter(r.pct) : ""}`}
        ${from}
        ${none && !took ? "" : `<span class="adv-c-foot">${r.next ? `<span class="adv-c-next"><b>${rupee(r.next)}</b> goes to ${monthAfter(y, m)}</span>` : `<span>Can give <b>${rupee(r.left)}</b></span>`}<span class="adv-c-go">Give<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/><path d="M12 5v14"/></svg></span></span>`}
      </button>`;
    }).join("") : `<div class="empty-state"><b>No operator found</b>${A.only60 ? "No one has crossed 60% this month." : "Check the spelling or clear the search."}</div>`;

    $$("#advRange button").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.value === A.range)));
    renderAdvHistory();
    if ($("#advDlg").open) advDialog();
  }

  /** Upaad list: newest first, grouped by month, each with a delete button. */
  function advListHtml(list, showName) {
    const groups = new Map();
    for (const a of list) { const k = a.date.slice(0, 7); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(a); }
    return [...groups.entries()].map(([k, arr]) => {
      const [gy, gm] = k.split("-").map(Number), sub = arr.reduce((s, a) => s + a.amount, 0);
      return `<div class="adv-group"><div class="adv-group-head"><span>${MONTHS[gm - 1]} ${gy}</span><b>${rupee(sub)}</b></div><ul class="adv-list">${arr.map((a) => `
        <li><span class="adv-l-date"><b>${dShort(a.date)}</b><small>${weekday(a.date)}</small></span>
          ${showName ? `<button type="button" class="adv-l-name" data-adv-open="${esc(a.op)}">${esc(a.op)}</button>` : ""}
          <span class="adv-l-note">${a.note ? esc(a.note) : ""}</span>
          <b class="adv-l-amt">${rupee(a.amount)}</b>
          <button type="button" class="icon-btn adv-del" data-adv-del="${a.id}" aria-label="Delete upaad ${rupee(a.amount)} of ${esc(a.op)} on ${dFull(a.date)}" title="Delete">${trashIcon}</button></li>`).join("")}</ul></div>`;
    }).join("");
  }

  function renderAdvHistory() {
    const y = Y(), m = M(), A = ui.adv, key = Store.ym(y, m);
    const find = A.find.trim().toUpperCase();
    const list = (state.advances || [])
      .filter((a) => (A.range === "all" || a.date.slice(0, 7) === key) && (!find || a.op.includes(find) || String(a.note || "").toUpperCase().includes(find)))
      .sort((a, b) => b.date.localeCompare(a.date) || a.op.localeCompare(b.op));
    $("#advHist").innerHTML = list.length ? advListHtml(list, true)
      : `<div class="empty-state"><b>${find ? "Nothing matches the search" : A.range === "month" ? `No upaad in ${MONTHS[m - 1]} ${y}` : "No upaad yet"}</b>${find ? "Clear the name box above." : "Tap an operator above to give upaad."}</div>`;
  }

  // ---------- Give dialog ----------
  /** Pay, upaad and extra from last month of one operator. */
  function advFacts(op, y, m) {
    const earned = Store.earnedFor(state, op, y, m), taken = Store.advanceTotal(state, op, y, m), carry = Store.carryInto(state, y, m).get(op) || 0;
    return { earned, taken, carry, left: Store.settle(earned, taken, carry).net };
  }
  let advNow = null; // the figures of the open window, so typing an amount does not work them out again
  function advDialog() {
    const op = ui.adv.op, date = $("#advDate").value || advDefaultDate();
    const [y, m] = date.split("-").map(Number);
    const { earned, taken, carry, left } = advNow = advFacts(op, y, m);
    $("#advDlgName").innerHTML = `Upaad for <b>${esc(op)}</b>`;
    $("#advFigs").innerHTML = `
      <div><span>Earned in ${SHORT[m - 1]}</span><b>${rupee(earned)}</b></div>
      ${carry ? `<div class="adv-owe"><span>Extra from ${monthBefore(y, m)}</span><b>${rupee(carry)}</b></div>` : ""}
      <div><span>Already took</span><b>${rupee(taken)}</b></div>
      <div class="adv-can${left ? "" : " zero"}"><span>Pay left</span><b>${rupee(left)}</b></div>`;
    $("#advFigs").style.gridTemplateColumns = `repeat(${carry ? 4 : 3}, minmax(0, 1fr))`;
    const all = (state.advances || []).filter((a) => a.op === op).sort((a, b) => b.date.localeCompare(a.date));
    $("#advMine").innerHTML = all.length ? `<h3>${esc(op)}'s upaad · ${rupee(all.reduce((s, a) => s + a.amount, 0))} in all</h3>${advListHtml(all, false)}` : "";
    advLive();
  }
  function advLive() {
    const op = ui.adv.op, date = $("#advDate").value, amt = parseNum($("#advAmt").value);
    if (!op || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
    const [y, m] = date.split("-").map(Number);
    const { earned, taken, carry, left } = advNow, a = Number.isFinite(amt) && amt > 0 ? amt : 0;
    const base = earned > 0 ? (taken + carry) / earned : 0, add = earned > 0 ? a / earned : 0, after = base + add;
    const over = a > left, next = Store.settle(earned, taken + a, carry).next; // extra after this upaad
    $("#advQuick").innerHTML = left ? [500, 1000, 2000, 5000].filter((v) => v < left).map((v) => `<button type="button" class="quick-chip${a === v ? " on" : ""}" data-adv-amt="${v}">${rupee(v)}</button>`).join("") + `<button type="button" class="quick-chip max${a === left ? " on" : ""}" data-adv-amt="${left}">All ${rupee(left)}</button>` : "";
    $("#advAfter").innerHTML = earned > 0 ? `${meter(base, add)}<span class="adv-after-txt">${a ? `After this <b>${pctTxt(after)}</b> taken` : `<b>${pctTxt(base)}</b> taken`}</span>` : "";
    const msg = $("#advMsg");
    msg.className = "adv-msg" + (over ? " bad" : a && after >= Store.ADVANCE_WARN ? " warn" : a ? " ok" : "");
    msg.textContent = over ? `${rupee(next)} more than ${MONTHS[m - 1]} pay so far. What ${MONTHS[m - 1]} pay does not cover is cut from ${monthAfter(y, m)} pay.`
      : a ? `${op} will get ${rupee(left - a)} at salary time${after >= Store.ADVANCE_WARN ? ". This crosses 60%." : "."}`
      : !left ? `No pay left in ${MONTHS[m - 1]}. Upaad given now is cut from ${monthAfter(y, m)} pay.`
      : `Type the amount or tap a button.`;
    const save = $("#advSave");
    save.disabled = !a;
    save.textContent = a ? `Give ${rupee(a)}` : "Give upaad";
    $("#advDate").title = y !== Y() || m !== M() ? `Cut from ${MONTHS[m - 1]} ${y} pay` : "";
  }
  function openAdv(op) {
    ui.adv.op = op;
    $("#advAmt").value = ""; $("#advNote").value = ""; $("#advDate").value = advDefaultDate();
    advDialog();
    const dlg = $("#advDlg");
    if (!dlg.open) dlg.showModal();
    setTimeout(() => $("#advAmt").focus(), 30);
  }
  function closeAdv() { const d = $("#advDlg"); if (d.open) d.close(); }

  // ---------- Upaad slip PDF (owner, 19 Dec 2026) ----------
  // One A4 page for one operator and one month, to send to the operator: every upaad (date, day, note, amount),
  // the total, pay earned so far and pay left. Browser print → "Save as PDF", like the machine sheet PDF.
  function advSlipHtml(op, y, m) {
    const list = Store.advancesIn(state, y, m, op);
    const total = list.reduce((s, a) => s + a.amount, 0);
    const earned = Store.earnedFor(state, op, y, m);
    const carry = Store.carryInto(state, y, m).get(op) || 0, { net: left, next } = Store.settle(earned, total, carry);
    const rows = list.map((a, i) => `<tr><td class="n">${i + 1}</td><td>${dFull(a.date)}</td><td>${weekday(a.date)}</td><td class="note">${a.note ? esc(a.note) : ""}</td><td class="amt">${rupee(a.amount)}</td></tr>`).join("");
    return `<article class="p-doc p-upaad">
      <header class="pu-head">
        <div><div class="pu-firm">${esc(FIRM.name)}</div><h1>Upaad slip</h1></div>
        <div class="pu-meta"><b>${MONTHS[m - 1]} ${y}</b><span>Printed ${today()}</span></div>
      </header>
      <div class="pu-name"><span>Operator</span><b>${esc(op)}</b></div>
      ${slipWorkHtml(op, y, m)}
      <div class="pu-figs"${carry ? ' style="grid-template-columns: repeat(4, 1fr)"' : ""}>
        <div><span>Pay earned so far</span><b>${rupee(earned)}</b></div>
        ${carry ? `<div><span>Extra from ${monthBefore(y, m)}</span><b>${rupee(carry)}</b></div>` : ""}
        <div class="pu-took"><span>Upaad taken${list.length ? ` (${list.length} time${list.length === 1 ? "" : "s"})` : ""}</span><b>${rupee(total)}</b></div>
        ${next ? `<div class="pu-left"><span>Goes to ${monthAfter(y, m)}</span><b>${rupee(next)}</b></div>` : `<div class="pu-left"><span>Pay left</span><b>${rupee(left)}</b></div>`}
      </div>
      <table class="pu-table">
        <thead><tr><th class="n">No.</th><th>Date</th><th>Day</th><th>Note</th><th class="amt">Amount</th></tr></thead>
        <tbody>${rows || `<tr><td colspan="5" class="pu-none">No upaad taken in ${MONTHS[m - 1]} ${y}.</td></tr>`}</tbody>
        <tfoot><tr><td colspan="4">Total upaad</td><td class="amt">${rupee(total)}</td></tr></tfoot>
      </table>
      <p class="pu-rule">Upaad is cut from ${MONTHS[m - 1]} ${y} pay. Pay earned counts the shifts entered till the print date.${next ? ` Upaad is ${rupee(next)} more than the pay so far. What the pay does not cover is cut from ${monthAfter(y, m)} pay.` : ""}</p>
    </article>`;
  }
  /** Upaad slip (owner, 20 Dec 2026): which machines the operator worked this month, and the pay those days made. */
  function slipWorkHtml(op, y, m) {
    const d = Store.dashboard(state, y, m, {}).rows.find((r) => r.operator === op);
    const sal = Store.salary(state, y, m).rows.find((r) => r.operator === op);
    const used = d ? Engine.MACHINES.filter((k) => d.per[k] && d.per[k].days > 0) : [];
    const shifts = used.reduce((s, k) => s + d.per[k].days, 0), bonus = used.reduce((s, k) => s + d.per[k].bonus, 0);
    const work = used.length
      ? `<table class="pu-table pu-work"><thead><tr><th>Machine</th><th class="n2">Shifts</th><th class="amt">Earned</th></tr></thead>
          <tbody>${used.map((k) => `<tr><td><span class="pu-m" style="--route:var(--m${k})">M-${k}</span></td><td class="n2">${d.per[k].days}</td><td class="amt">${rupee(d.per[k].bonus)}</td></tr>`).join("")}</tbody>
          <tfoot><tr><td>${used.length} machine${used.length === 1 ? "" : "s"}</td><td class="n2">${shifts}</td><td class="amt">${rupee(bonus)}</td></tr></tfoot></table>`
      : `<p class="pu-none-box">No shifts entered for ${esc(op)} in ${MONTHS[m - 1]} ${y}.</p>`;
    const line = (label, v, cls = "") => `<tr${cls ? ` class="${cls}"` : ""}><td>${label}</td><td class="amt">${v}</td></tr>`;
    const pay = sal
      ? `<table class="pu-table pu-pay"><tbody>
          ${line(`Days worked`, `${sal.daysAll} of ${sal.daysInMonth}`)}
          ${line(`Salary${sal.paidHolidays || sal.paidLeave ? ` <small>(with ${[sal.paidHolidays ? `${sal.paidHolidays} holiday${sal.paidHolidays === 1 ? "" : "s"}` : "", sal.paidLeave ? `${sal.paidLeave} leave` : ""].filter(Boolean).join(", ")})</small>` : ""}`, rupee(sal.salaryPay))}
          ${line("Bonus", rupee(sal.bonusOnly))}
          ${sal.extra ? line(`Extra pay${sal.extraNote ? ` <small>(${esc(sal.extraNote)})</small>` : ""}`, rupee(sal.extra)) : ""}
          ${line("Pay earned", rupee(sal.total), "pu-sum")}
        </tbody></table>`
      : "";
    return `<div class="pu-cols"><section><h2>Work in ${MONTHS[m - 1]}</h2>${work}</section><section><h2>Pay this month</h2>${pay || '<p class="pu-none-box">No pay yet this month.</p>'}</section></div>`;
  }
  const slipFile = (op, y, m) => `Upaad_${SA ? "SA_" : ""}${String(op).replace(/[^A-Za-z0-9]+/g, "-")}_${SHORT[m - 1]}-${y}`;
  $("#advPdf").addEventListener("click", () => {
    const op = ui.adv.op, d = $("#advDate").value || advDefaultDate();
    const [y, m] = /^\d{4}-\d{2}-\d{2}$/.test(d) ? d.split("-").map(Number) : [Y(), M()];
    if (!op) return;
    closeAdv();
    printDoc("print-upaad", advSlipHtml(op, y, m), slipFile(op, y, m));
  });

  $("#advAmt").addEventListener("input", advLive);
  $("#advAmt").addEventListener("blur", () => { const v = parseNum($("#advAmt").value); if (Number.isFinite(v) && v > 0) $("#advAmt").value = inr(v); });
  $("#advDate").addEventListener("change", advDialog);
  $("#advClose").addEventListener("click", closeAdv);
  $("#advDlg").addEventListener("click", (e) => { if (e.target === e.currentTarget) closeAdv(); }); // tap outside closes
  $("#advForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const amt = parseNum($("#advAmt").value), op = ui.adv.op, d = $("#advDate").value;
    const rec = { op, date: d, amount: amt === null || Number.isNaN(amt) ? "" : amt, note: $("#advNote").value };
    let res = Store.saveAdvance(state, rec);
    if (!res.ok && res.over) { // more than the pay: ask once, then the extra goes to the next month
      const [oy, om] = d.split("-").map(Number), next = Store.settle(res.earned, res.taken + amt, res.carry).next;
      if (!confirm(`Give ${op} ${rupee(amt)}?\n\n${MONTHS[om - 1]} pay left: ${rupee(res.left)}\nExtra: ${rupee(next)}. It will be cut from ${monthAfter(oy, om)} pay.`)) return;
      res = Store.saveAdvance(state, { ...rec, over: true });
    }
    if (!res.ok) { const msg = $("#advMsg"); msg.className = "adv-msg bad"; msg.textContent = res.error; return; }
    persist();
    const [yy, mm] = d.split("-").map(Number);
    const r = Store.advanceSummary(state, yy, mm).rows.find((x) => x.op === op);
    closeAdv();
    renderAdvances();
    toast(`Upaad given: ${op} ${rupee(Math.round(amt))} on ${dFull(d)}.${r && r.next ? ` ${rupee(r.next)} goes to ${monthAfter(yy, mm)}.` : r && r.warn ? ` ${op} has now taken ${pctTxt(r.pct)} (60% crossed).` : ""}${yy !== Y() || mm !== M() ? ` Cut from ${MONTHS[mm - 1]} ${yy} pay.` : ""}`);
  });
  $("#advFind").addEventListener("input", (e) => { ui.adv.find = e.target.value; renderAdvances(); });
  $("#advFind").addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    const first = $("#advGrid [data-adv-open]"); if (first) { e.preventDefault(); openAdv(first.dataset.advOpen); }
  });
  $("#advOnly60").addEventListener("change", (e) => { ui.adv.only60 = e.target.checked; renderAdvances(); });
  $("#advPrev").addEventListener("click", () => { const y = Y(), m = M(); setPeriod(m === 1 ? y - 1 : y, m === 1 ? 12 : m - 1); renderAdvances(); });
  $("#advNext").addEventListener("click", () => { const y = Y(), m = M(); setPeriod(m === 12 ? y + 1 : y, m === 12 ? 1 : m + 1); renderAdvances(); });
  function advClick(e) {
    if (e.target.closest("#advSum60")) { ui.adv.only60 = !ui.adv.only60; return renderAdvances(); }
    const seg = e.target.closest("#advRange [data-value]");
    if (seg) { ui.adv.range = seg.dataset.value; return renderAdvHistory(); }
    const q = e.target.closest("[data-adv-amt]");
    if (q) { $("#advAmt").value = inr(Number(q.dataset.advAmt)); advLive(); return $("#advSave").focus(); }
    const open = e.target.closest("[data-adv-open]");
    if (open) return openAdv(open.dataset.advOpen);
    const del = e.target.closest("[data-adv-del]");
    if (del) {
      const a = state.advances.find((x) => x.id === del.dataset.advDel); if (!a) return;
      if (!confirm(`Delete upaad of ${rupee(a.amount)} given to ${a.op} on ${dFull(a.date)}?\n\nIt will no longer be cut from pay.`)) return;
      Store.removeAdvance(state, a.id); persist();
      renderAdvances();
      toast(`Upaad deleted: ${a.op} ${rupee(a.amount)} on ${dFull(a.date)}.`);
    }
  }
  $("#page-advances").addEventListener("click", advClick);
  $("#advDlg").addEventListener("click", (e) => { if (e.target !== e.currentTarget) advClick(e); });

  // =====================================================================
  // EXCEL-STYLE KEYS IN TABLES AND LISTS (owner, 9 Dec 2026)
  //   Boxes in a table (Salary, Staff & Rates): Enter / Down = save and go to the box below, Up = box above,
  //   Left / Right at the edge of the text = box beside. Upaad operator cards: arrows move, Enter opens.
  // =====================================================================
  /** The nearest element in a direction ("up" | "down" | "left" | "right"), by position on screen. */
  function geoNext(list, from, dir) {
    const a = from.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
    let best = null, bestD = Infinity;
    for (const n of list) {
      if (n === from) continue;
      const b = n.getBoundingClientRect(); if (!b.width && !b.height) continue;
      const bx = b.left + b.width / 2, by = b.top + b.height / 2, dx = bx - ax, dy = by - ay;
      const sameRow = Math.abs(dy) < Math.max(a.height, b.height) / 2, sameCol = Math.abs(dx) < Math.max(a.width, b.width) / 2;
      let d = Infinity;
      if (dir === "down" && dy > 1) d = dy * 1000 + Math.abs(dx);
      else if (dir === "up" && dy < -1) d = -dy * 1000 + Math.abs(dx);
      else if (dir === "right" && sameRow && dx > 0) d = dx;
      else if (dir === "left" && sameRow && dx < 0) d = -dx;
      if ((dir === "down" || dir === "up") && !sameCol) d += 1e7; // prefer the same column
      if (d < bestD) { bestD = d; best = n; }
    }
    return bestD < 1e7 || (dir === "left" || dir === "right") ? best : null;
  }
  const GRID_SKIP = "#sheetWrap, #page-cards, #page-lots, .lt-dlg, .adv-dlg, .drawer, #filters";
  const gridBoxes = (root) => $$('input:not([type="checkbox"]):not([type="radio"]):not([type="hidden"]):not([type="file"]), select', root).filter((n) => !n.disabled && n.offsetParent);
  /** A selector that finds the same box again after the table is drawn again (by its data-… attribute). */
  function boxKey(n) {
    const at = [...n.attributes].find((x) => x.name.startsWith("data-") && x.value);
    return at ? `[${at.name}="${CSS.escape(at.value)}"]` : (n.id ? "#" + CSS.escape(n.id) : null);
  }
  document.addEventListener("keydown", (e) => {
    const el = e.target;
    if (e.defaultPrevented && e.key !== "Enter") return;
    if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || !el || !el.matches || !el.matches("input, select")) return;
    if (el.closest(GRID_SKIP)) return;
    const table = el.closest(".main table"); if (!table) return;
    const k = e.key;
    let dir = null;
    if (k === "ArrowDown" || k === "ArrowUp") { if (el.tagName === "SELECT" || (el.list && el.value.trim())) return; dir = k === "ArrowDown" ? "down" : "up"; }
    else if (k === "Enter") dir = "down";
    else if ((k === "ArrowRight" || k === "ArrowLeft") && atEdge(el, k === "ArrowRight")) dir = k === "ArrowRight" ? "right" : "left";
    if (!dir) return;
    const host = table.closest("[id]");
    const target = geoNext(gridBoxes(table), el, dir);
    e.preventDefault();
    const key = target && boxKey(target), idx = target ? gridBoxes(table).indexOf(target) : -1;
    if (document.activeElement === el) el.blur(); // saves the box (its change handler runs)
    if (!target) return;
    setTimeout(() => {
      // the table may have been drawn again: find the same box by its key, else by its place
      let n = key && host ? $(key, host) : null;
      if (!n || !n.isConnected) { const t = host && $("table", host.matches("table") ? host.parentElement : host); n = t ? gridBoxes(t)[idx] : null; }
      if (!n && target.isConnected) n = target;
      if (n) { n.focus(); if (n.select) n.select(); }
    }, 0);
  });
  // Upaad cards: arrows move between operators, Enter opens the card
  $("#advGrid").addEventListener("keydown", (e) => {
    const dir = { ArrowDown: "down", ArrowUp: "up", ArrowLeft: "left", ArrowRight: "right" }[e.key];
    const card = e.target.closest(".adv-card"); if (!dir || !card) return;
    e.preventDefault();
    const n = geoNext($$("#advGrid .adv-card"), card, dir);
    if (n) { n.focus(); n.scrollIntoView({ block: "nearest" }); }
  });
  $("#advFind").addEventListener("keydown", (e) => {
    if (e.key !== "ArrowDown") return;
    const first = $("#advGrid .adv-card"); if (first) { e.preventDefault(); first.focus(); }
  });

  // =====================================================================
  // STAFF & RATES
  // =====================================================================
  ui.ratesFrom = null; // "YYYY-MM" being edited; defaults to the selected month
  const RATE_COLS = [
    { k: "stitchExtra", label: "Stitch mode extra", hint: "added to the ₹ per stitches" },
    { k: "fixBonus", label: "Fix, 1 operator: bonus", hint: "added to the day wage" },
    { k: "shared", label: "Fix, 2+ operators: amount", hint: "shared, rounded" },
  ];

  function renderRates() {
    const from = ui.ratesFrom || Store.ym(Y(), M());
    ui.ratesFrom = from;
    const [fy, fm] = from.split("-").map(Number);
    const rates = Store.ratesFor(state, fy, fm);
    $("#ratesFrom").value = from;
    if (document.activeElement !== $("#rateWage")) $("#rateWage").value = inr(rates.fixWage);
    $("#rateRupees").value = inr(rates.stitchRupees); $("#ratePer").value = inr(rates.stitchPer);
    $("#fixTopRupees").value = inr(rates.fixTopRupees); $("#fixTopPer").value = inr(rates.fixTopPer);
    ["#rateRupees", "#ratePer", "#fixTopRupees", "#fixTopPer"].forEach((id) => $(id).classList.remove("invalid"));
    const hist = state.rateHistory || [];
    const inForce = hist.filter((h) => h.from <= from).pop();
    $("#ratesInForce").textContent = inForce ? `${MONTHS[fm - 1]} ${fy} uses the rates saved from ${monthName(inForce.from)}` : `${MONTHS[fm - 1]} ${fy} uses the default rates`;
    fillRatesTable(rates);
    fillSpecial(rates.special);
    fillSA(rates.sa);
    $("#ratesErrors").hidden = true;
    $("#ratesHistory").innerHTML = `<h3>Saved rate changes</h3>` + (hist.length
      ? `<ul>${hist.map((h) => `<li><span><b>From ${monthName(h.from)}</b> · ${SA ? saSummary(h.rates) : `day wage ₹${inr(h.rates.fixWage)} · Stitch ${Engine.perText(h.rates)} · Fix top-up ${Engine.fixTopText(h.rates, true) || "off"} · Fix 2+ up to ₹${inr(Math.max(...h.rates.ranges.map((x) => x.shared)))}${specialSummary(h.rates)}`}</span><button type="button" class="btn-text" data-rates-edit="${h.from}">Edit</button><button type="button" class="btn-text danger" data-rates-remove="${h.from}">Remove</button></li>`).join("")}</ul>`
      : `<p class="hint">None yet. Every month uses the default rates (${SA ? "the Shiv Arts (SA PRODUCTION) Excel rules of November 2026" : "the owner's rules of 22 Nov 2026"}).</p>`);
    machinesUI.render();
    renderHolidayLink();
    renderOpSettings();
    renderOpsList();
    renderStaffList("supervisors", "#supTable", "#supCount");
    renderStaffList("designers", "#desTable", "#desCount");
  }

  /** " · M-10 ₹400… · M-11 ₹400 > 2,00,000 …" when a saved set differs from the Excel defaults. */
  function specialSummary(r) {
    const sp = Engine.normalizeRates(r).special;
    if (JSON.stringify(sp) === JSON.stringify(Engine.normalizeSpecial(Engine.DEFAULT_SPECIAL))) return " · M-10 to M-14 Excel rules";
    return ` · M-10 min ₹${inr(sp.m10.minimum)}, steps ${sp.m10.steps.map((x) => "₹" + inr(x.amount)).join("/")} · M-14 Stitch ₹${inr(sp.m14.stitchMinimum)} up to ${inr(sp.m14.stitchAbove)}, ₹${inr(sp.m14.stitchRupees)}/${inr(sp.m14.stitchPer)} + ₹${inr(sp.m14.stitchAboveRupees)} above · ` +
      Engine.FLAT_RULE_MACHINES.map((k) => `M-${k} ₹${inr(sp.flat.machines[k].base)} > ${inr(sp.flat.machines[k].threshold)}`).join(", ");
  }
  /** The "Paid holidays" card on Staff & Rates: this month's holidays and a button to the Holidays page. */
  function renderHolidayLink() {
    const y = Y(), m = M(), list = Store.holidaysIn(state, y, m);
    $("#holLinkInfo").textContent = list.length
      ? `${MONTHS[m - 1]} ${y}: ${list.length} paid holiday${list.length === 1 ? "" : "s"} — ${list.map((h) => `${Number(h.date.slice(8))} ${SHORT[m - 1]} ${h.name}`).join(", ")}.`
      : `${MONTHS[m - 1]} ${y}: no paid holidays marked. Mark festival days when the factory is closed but the day is paid.`;
  }
  /** "C ₹2/1,000 · Pallu Stitch ₹1.5/1,000 · Multi ₹600 · Sequence ₹733" for a saved Firm 2 rate set. */
  function saSummary(r) {
    const a = Engine.normalizeRates(r).sa;
    return `C Pallu ₹${inr(a.cRupees)}/${inr(a.cPer)} · Pallu Stitch Multi ₹${inr(a.stitchMultiRupees)} / Sequence ₹${inr(a.stitchRupees)} per ${inr(a.stitchPer)} · basic 1 operator Multi ₹${inr(a.soloMulti)} / Sequence ₹${inr(a.soloSequence)} · 2+ operators Multi ₹${inr(a.multi)} / Sequence ₹${inr(a.sequence)} · C Pallu Fixed salary ₹${inr(a.cFixed)} · steps ${a.steps.map((x) => `${inr(x.from)}: +${inr(x.multi)}/+${inr(x.sequence)}`).join(", ")}`;
  }
  function monthName(key) { const [y, m] = key.split("-").map(Number); return `${MONTHS[m - 1]} ${y}`; }

  function fillRatesTable(rates) {
    const head = `<tr><th class="l">Stitches from</th>${RATE_COLS.map((c) => `<th>${c.label}<span class="th-hint">${c.hint}</span></th>`).join("")}<th>Fix, 1 operator: total</th></tr>`;
    const body = rates.ranges.map((r, i) => `<tr data-range="${i}">
      <td class="l">${i === 0 ? `<span class="rate-fixed">0</span>` : `<input class="base-input rate-input" data-k="from" value="${inr(r.from)}" inputmode="numeric" aria-label="Range ${i + 1} starts at">`}</td>
      ${RATE_COLS.map((c) => `<td><input class="base-input rate-input" data-k="${c.k}" value="${inr(r[c.k])}" inputmode="numeric" aria-label="${c.label}, range ${i + 1}"></td>`).join("")}
      <td class="tot" data-solo>${rupee(rates.fixWage + r.fixBonus)}</td></tr>`).join("");
    $("#ratesTable").innerHTML = `<thead>${head}</thead><tbody>${body}</tbody>`;
  }

  /** M-10 … M-14 rate boxes (owner, 28 Nov 2026: editable by month like M-1 … M-9). */
  function fillSpecial(sp) {
    ui.m14Keep = sp.m14; // M-14 Fixed is the flat row now (owner, 6 Dec 2026): its unused ladder numbers are kept on save
    $("#m14StR").value = inr(sp.m14.stitchRupees); $("#m14StP").value = inr(sp.m14.stitchPer);
    $("#m14SMin").value = inr(sp.m14.stitchMinimum); $("#m14SAbove").value = inr(sp.m14.stitchAbove); $("#m14SX").value = inr(sp.m14.stitchAboveRupees);
    for (const k of [10]) {
      const L = sp["m" + k];
      $(`#m${k}StR`).value = inr(L.stitchRupees); $(`#m${k}StP`).value = inr(L.stitchPer);
      $(`#m${k}Min`).value = inr(L.minimum);
      $(`#m${k}TopR`).value = inr(L.topRupees); $(`#m${k}TopP`).value = inr(L.topPer);
      $(`#m${k}Table`).innerHTML = `<thead><tr><th class="l">M-${k} Fixed step from<span class="th-hint">stitches</span></th><th>Amount at the step start<span class="th-hint">₹, before sharing</span></th></tr></thead><tbody>` +
        L.steps.map((st, i) => `<tr data-step="${i}"><td class="l"><input class="base-input rate-input" data-k="from" value="${inr(st.from)}" inputmode="numeric" aria-label="M-${k} step ${i + 1} starts at"></td><td><input class="base-input rate-input" data-k="amount" value="${inr(st.amount)}" inputmode="numeric" aria-label="M-${k} step ${i + 1} amount"></td></tr>`).join("") + "</tbody>";
    }
    $("#flatR").value = inr(sp.flat.rupees); $("#flatP").value = inr(sp.flat.per);
    $$(".sp-in").forEach((n) => n.classList.remove("invalid"));
    $("#flatTable").innerHTML = `<thead><tr><th class="l">Machine</th><th>Base amount<span class="th-hint">₹ a shift, before sharing</span></th><th>Extra above<span class="th-hint">stitches</span></th></tr></thead><tbody>` +
      Engine.FLAT_RULE_MACHINES.map((k) => `<tr data-flat="${k}"><td class="l"><b>M-${k}</b>${k === 14 ? " Fixed" : ""}</td><td><input class="base-input rate-input" data-k="base" value="${inr(sp.flat.machines[k].base)}" inputmode="numeric" aria-label="M-${k} base amount"></td><td><input class="base-input rate-input" data-k="threshold" value="${inr(sp.flat.machines[k].threshold)}" inputmode="numeric" aria-label="M-${k} extra above"></td></tr>`).join("") + "</tbody>";
  }
  /** Firm 2 (SA) rate boxes and step table. */
  function fillSA(a) {
    $("#saCR").value = inr(a.cRupees); $("#saCP").value = inr(a.cPer);
    $("#saCF").value = inr(a.cFixed);
    $("#saSR").value = inr(a.stitchRupees); $("#saSP").value = inr(a.stitchPer);
    $("#saSMR").value = inr(a.stitchMultiRupees); $("#saSMPer").textContent = inr(a.stitchPer);
    $("#saTopR").value = inr(a.topRupees); $("#saTopP").value = inr(a.topPer);
    $("#saMulti").value = inr(a.multi); $("#saSeq").value = inr(a.sequence);
    $("#saSoloMulti").value = inr(a.soloMulti); $("#saSoloSeq").value = inr(a.soloSequence);

    saMonthHints();
    $$(".sa-in").forEach((n) => n.classList.remove("invalid"));
    $("#saTable").innerHTML = `<thead><tr><th class="l">Fixed mode step from<span class="th-hint">stitches</span></th><th>Multi bonus<span class="th-hint">₹ added to the Multi basic</span></th><th>Sequence bonus<span class="th-hint">₹ added to the Sequence basic</span></th><th>Multi pays<span class="th-hint">2+ operators basic + bonus, shared</span></th><th>Sequence pays<span class="th-hint">2+ operators basic + bonus, shared</span></th></tr></thead><tbody>` +
      a.steps.map((st, i) => `<tr data-sa-step="${i}"><td class="l"><input class="base-input rate-input" data-k="from" value="${inr(st.from)}" inputmode="numeric" aria-label="Step ${i + 1} starts at"></td><td><input class="base-input rate-input" data-k="multi" value="${inr(st.multi)}" inputmode="numeric" aria-label="Step ${i + 1} Multi extra"></td><td><input class="base-input rate-input" data-k="sequence" value="${inr(st.sequence)}" inputmode="numeric" aria-label="Step ${i + 1} Sequence extra"></td><td class="tot" data-sa-tot="multi">${rupee(a.multi + st.multi)}</td><td class="tot" data-sa-tot="sequence">${rupee(a.sequence + st.sequence)}</td></tr>`).join("") + "</tbody>";
  }
  /** "= ₹18,000 a month (× 30 days)" under the Multi / Sequence basic salary boxes (the Excel's ₹733 = ₹22,000 ÷ 30). */
  function saMonthHints() {
    for (const [inp, out] of [["#saMulti", "#saMultiMonth"], ["#saSeq", "#saSeqMonth"], ["#saSoloMulti", "#saSoloMultiMonth"], ["#saSoloSeq", "#saSoloSeqMonth"]]) {
      const v = parseNum($(inp).value);
      $(out).textContent = Number.isFinite(v) && v >= 0 ? `≈ ${rupee(Math.round(v * 30))} a month (× 30 days)` : "";
    }
  }
  function readSA(errs) {
    const bad = (n, msg) => { n.classList.add("invalid"); errs.push(msg); };
    const money = (id, what) => { const n = $(id), v = parseNum(n.value); if (!Number.isFinite(v) || v < 0 || Math.abs(v * 100 - Math.round(v * 100)) > 1e-6) bad(n, `${what}: enter rupees, for example 1.5 (up to 2 decimals).`); return v; };
    const count = (id, what) => { const n = $(id), v = parseNum(n.value); if (!Number.isFinite(v) || v < 1 || !Number.isInteger(v)) bad(n, `${what}: the stitch count must be a whole number of 1 or more, for example 1000.`); return v; };
    const whole = (n, msg, min = 0) => { const v = parseNum(n.value); if (!Number.isFinite(v) || v < min || !Number.isInteger(v)) bad(n, msg); return v; };
    const a = {
      cRupees: money("#saCR", "C Pallu"), cPer: count("#saCP", "C Pallu"),
      cFixed: whole($("#saCF"), "C Pallu + Fixed salary: enter whole rupees."),
      stitchRupees: money("#saSR", "Pallu + Stitch + Sequence"), stitchPer: count("#saSP", "Pallu + Stitch"),
      stitchMultiRupees: money("#saSMR", "Pallu + Stitch + Multi"),
      topRupees: money("#saTopR", "Pallu + Fixed above the step"), topPer: count("#saTopP", "Pallu + Fixed above the step"),
      multi: whole($("#saMulti"), "Multi basic (2 or more operators): enter whole rupees."), sequence: whole($("#saSeq"), "Sequence basic (2 or more operators): enter whole rupees."),
      soloMulti: whole($("#saSoloMulti"), "Multi basic (1 operator): enter whole rupees."), soloSequence: whole($("#saSoloSeq"), "Sequence basic (1 operator): enter whole rupees."),
      steps: $$("#saTable tbody tr").map((tr, i) => ({
        from: whole(tr.querySelector('[data-k="from"]'), `Step ${i + 1}: the stitch count must be a whole number.`, 1),
        multi: whole(tr.querySelector('[data-k="multi"]'), `Step ${i + 1}: Multi extra must be whole rupees.`),
        sequence: whole(tr.querySelector('[data-k="sequence"]'), `Step ${i + 1}: Sequence extra must be whole rupees.`),
      })),
    };
    for (let i = 1; i < a.steps.length; i++) if (!(a.steps[i].from > a.steps[i - 1].from)) { errs.push(`Step ${i + 1} must start above step ${i}.`); break; }
    return a;
  }
  function readSpecial(errs) {
    const bad = (n, msg) => { n.classList.add("invalid"); errs.push(msg); };
    const money = (id, what) => { const n = $(id), v = parseNum(n.value); if (!Number.isFinite(v) || v < 0 || Math.abs(v * 100 - Math.round(v * 100)) > 1e-6) bad(n, `${what}: enter rupees, for example 1 (up to 2 decimals).`); return v; };
    const count = (id, what) => { const n = $(id), v = parseNum(n.value); if (!Number.isFinite(v) || v < 1 || !Number.isInteger(v)) bad(n, `${what}: the stitch count must be a whole number of 1 or more, for example 1000.`); return v; };
    const whole = (n, msg, min = 0) => { const v = parseNum(n.value); if (!Number.isFinite(v) || v < min || !Number.isInteger(v)) bad(n, msg); return v; };
    const ladder = (k) => {
      const M = `M-${k}`;
      const L = {
        stitchRupees: money(`#m${k}StR`, `${M} Stitch`), stitchPer: count(`#m${k}StP`, `${M} Stitch`),
        minimum: whole($(`#m${k}Min`), `${M} Fixed below the first step: enter whole rupees.`),
        topRupees: money(`#m${k}TopR`, `${M} Fixed above the step`), topPer: count(`#m${k}TopP`, `${M} Fixed above the step`),
        steps: $$(`#m${k}Table tbody tr`).map((tr, i) => ({
          from: whole(tr.querySelector('[data-k="from"]'), `${M} step ${i + 1}: the stitch count must be a whole number.`, 1),
          amount: whole(tr.querySelector('[data-k="amount"]'), `${M} step ${i + 1}: enter whole rupees.`),
        })),
      };
      for (let i = 1; i < L.steps.length; i++) if (!(L.steps[i].from > L.steps[i - 1].from)) { errs.push(`${M} step ${i + 1} must start above step ${i}.`); break; }
      return L;
    };
    const m10 = ladder(10);
    const m14 = { ...(ui.m14Keep || Engine.DEFAULT_SPECIAL.m14), stitchRupees: money("#m14StR", "M-14 Stitch"), stitchPer: count("#m14StP", "M-14 Stitch"),
      stitchMinimum: whole($("#m14SMin"), "M-14 Stitch up to the limit: enter whole rupees."),
      stitchAbove: whole($("#m14SAbove"), "M-14 Stitch limit: enter a whole number of stitches.", 1),
      stitchAboveRupees: money("#m14SX", "M-14 Stitch extra above the limit") };
    const machines = {};
    $$("#flatTable tbody tr").forEach((tr) => {
      const k = Number(tr.dataset.flat);
      machines[k] = {
        base: whole(tr.querySelector('[data-k="base"]'), `M-${k}: enter the base amount in whole rupees.`),
        threshold: whole(tr.querySelector('[data-k="threshold"]'), `M-${k}: "extra above" must be a whole number of stitches.`),
      };
    });
    return { m10, m14, flat: { rupees: money("#flatR", "M-11 to M-14"), per: count("#flatP", "M-11 to M-14"), machines } };
  }

  function readRatesForm() {
    const errs = [];
    const wage = parseNum($("#rateWage").value);
    if (!Number.isFinite(wage) || wage < 0) errs.push("Fix day wage must be a number.");
    const rupees = parseNum($("#rateRupees").value), per = parseNum($("#ratePer").value);
    if (!Number.isFinite(rupees) || rupees < 0 || Math.abs(rupees * 100 - Math.round(rupees * 100)) > 1e-6) { errs.push("Stitch mode rupees must be a number, for example 1 or 1.5 (up to 2 decimals)."); $("#rateRupees").classList.add("invalid"); }
    if (!Number.isFinite(per) || per < 1 || !Number.isInteger(per)) { errs.push("Stitch count must be a whole number of 1 or more, for example 1000."); $("#ratePer").classList.add("invalid"); }
    const topR = parseNum($("#fixTopRupees").value), topP = parseNum($("#fixTopPer").value);
    if (!Number.isFinite(topR) || topR < 0 || Math.abs(topR * 100 - Math.round(topR * 100)) > 1e-6) { errs.push("Fix top-up rupees must be a number, for example 1 or 0 to turn it off (up to 2 decimals)."); $("#fixTopRupees").classList.add("invalid"); }
    if (!Number.isFinite(topP) || topP < 1 || !Number.isInteger(topP)) { errs.push("Fix top-up stitch count must be a whole number of 1 or more, for example 1000."); $("#fixTopPer").classList.add("invalid"); }
    const ranges = $$("#ratesTable tbody tr").map((tr, i) => {
      const val = (k) => { const inp = tr.querySelector(`[data-k="${k}"]`); if (!inp) return 0; const v = parseNum(inp.value); if (!Number.isFinite(v) || v < 0) { errs.push(`Range ${i + 1}: enter whole numbers only.`); inp.classList.add("invalid"); } return v; };
      return { from: i === 0 ? 0 : val("from"), stitchExtra: val("stitchExtra"), fixBonus: val("fixBonus"), shared: val("shared") };
    });
    for (let i = 1; i < ranges.length; i++) if (!(ranges[i].from > ranges[i - 1].from)) { errs.push(`Range ${i + 1} must start above range ${i}.`); break; }
    const special = readSpecial(errs);
    const sa = readSA(errs);
    return { errs: [...new Set(errs)], rates: { fixWage: wage, stitchRupees: rupees, stitchPer: per, fixTopRupees: topR, fixTopPer: topP, ranges, special, sa } };
  }

  $("#ratesTable").addEventListener("input", (e) => {
    e.target.classList.remove("invalid");
    const { rates } = readRatesForm();
    $$("#ratesTable [data-solo]").forEach((td, i) => { const b = rates.ranges[i].fixBonus; td.textContent = Number.isFinite(rates.fixWage) && Number.isFinite(b) ? rupee(rates.fixWage + b) : "—"; });
  });
  $("#rateWage").addEventListener("input", () => $("#ratesTable").dispatchEvent(new Event("input")));
  ["#rateRupees", "#ratePer", "#fixTopRupees", "#fixTopPer"].forEach((id) => $(id).addEventListener("input", () => $(id).classList.remove("invalid")));
  $(".rates-special").addEventListener("input", (e) => e.target.classList.remove("invalid"));
  $(".rates-sa").addEventListener("input", (e) => {
    e.target.classList.remove("invalid");
    saMonthHints();
    if (e.target.id === "saSP") { const v = parseNum(e.target.value); $("#saSMPer").textContent = Number.isFinite(v) ? inr(v) : "—"; }
    const mb = parseNum($("#saMulti").value), sb = parseNum($("#saSeq").value);
    $$("#saTable tbody tr").forEach((tr) => {
      const mx = parseNum(tr.querySelector('[data-k="multi"]').value), sx = parseNum(tr.querySelector('[data-k="sequence"]').value);
      tr.querySelector('[data-sa-tot="multi"]').textContent = Number.isFinite(mb) && Number.isFinite(mx) ? rupee(mb + mx) : "—";
      tr.querySelector('[data-sa-tot="sequence"]').textContent = Number.isFinite(sb) && Number.isFinite(sx) ? rupee(sb + sx) : "—";
    });
  });
  $("#ratesFrom").addEventListener("change", () => { if ($("#ratesFrom").value) { ui.ratesFrom = $("#ratesFrom").value; renderRates(); } });
  $("#ratesDefault").addEventListener("click", () => {
    $("#rateWage").value = inr(Engine.DEFAULT_RATES.fixWage);
    $("#rateRupees").value = inr(Engine.DEFAULT_RATES.stitchRupees); $("#ratePer").value = inr(Engine.DEFAULT_RATES.stitchPer);
    $("#fixTopRupees").value = inr(Engine.DEFAULT_RATES.fixTopRupees); $("#fixTopPer").value = inr(Engine.DEFAULT_RATES.fixTopPer);
    fillRatesTable(Engine.normalizeRates(Engine.DEFAULT_RATES));
    fillSpecial(Engine.normalizeSpecial(Engine.DEFAULT_SPECIAL));
    fillSA(Engine.normalizeSA(Engine.DEFAULT_SA));
    toast("Default amounts filled in. Press Save rates to use them.");
  });
  $("#ratesSave").addEventListener("click", () => {
    const { errs, rates } = readRatesForm();
    if (errs.length) { $("#ratesErrors").innerHTML = `<ul>${errs.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`; $("#ratesErrors").hidden = false; return; }
    const from = ui.ratesFrom;
    Store.setRates(state, from, rates);
    persist(); renderRates(); form.preview();
    toast(`Rates saved. Bonuses from ${monthName(from)} onward are recalculated.`);
  });
  $("#ratesHistory").addEventListener("click", (e) => {
    const ed = e.target.closest("[data-rates-edit]");
    if (ed) { ui.ratesFrom = ed.dataset.ratesEdit; return renderRates(); }
    const rm = e.target.closest("[data-rates-remove]");
    if (rm && confirm(`Remove the rates saved from ${monthName(rm.dataset.ratesRemove)}? Those months go back to the rates before them.`)) {
      Store.removeRates(state, rm.dataset.ratesRemove); persist(); renderRates(); form.preview();
      toast("Rate change removed. Bonuses recalculated.");
    }
  });

  function renderOpsList() {
    const set = Store.salarySettings(state);
    const names = state.operators.filter((o) => !Store.isMarker(o)).slice().sort((a, b) => a.localeCompare(b));
    // SA: no day rate column (basic salary is paid per shift through Multi / Sequence).
    $("#opsTable").innerHTML = names.length ? `<table class="dash sal staff-list"><thead><tr><th class="sr">Sr.</th><th class="name l">Operator</th>${SA ? "" : "<th>Day rate (₹ per day)</th>"}<th></th></tr></thead><tbody>${names.map((n, i) => {
      const custom = Number.isFinite(set.perOp[n]);
      return `<tr><td class="sr">${i + 1}</td><td class="name l">${esc(n)}</td>${SA ? "" : `<td class="base">${baseInput(n, custom ? set.perOp[n] : set.base, custom)}</td>`}<td class="act"><button type="button" class="btn-text danger" data-remove-op="${esc(n)}">Remove</button></td></tr>`;
    }).join("")}</tbody></table>` : `<div class="empty-state"><b>No operators yet</b>Add the first one below.</div>`;
  }
  $("#opsTable").addEventListener("click", (e) => {
    const b = e.target.closest("[data-remove-op]"); if (!b) return;
    const n = b.dataset.removeOp;
    if (!confirm(`Remove ${n} from the operator list? Shifts already entered for ${n} stay on the sheets.`)) return;
    state.operators = state.operators.filter((o) => o !== n);
    delete salaryState().perOp[n];
    persist(); fillOperatorLists(); renderRates(); toast(`${n} removed from the list.`);
  });
  $("#opAdd").addEventListener("submit", (e) => {
    e.preventDefault();
    const n = Store.cleanName($("#opAddName").value);
    if (!n) return toast("Enter the operator's name.", true);
    if (state.operators.includes(n)) return toast(`${n} is already on the list.`, true);
    state.operators.push(n); persist(); fillOperatorLists(); $("#opAddName").value = ""; renderRates();
    toast(`${n} added. Day rate ${rupee(Store.salarySettings(state).base)} per day.`);
  });

  function renderStaffList(group, tableSel, countSel) {
    const list = state.staff[group];
    $(countSel).textContent = `${list.length} on the list · paid by days worked`;
    $(tableSel).innerHTML = list.length ? `<table class="dash sal staff-list"><thead><tr><th class="sr">Sr.</th><th class="name l">Name</th><th>Monthly salary</th><th></th></tr></thead><tbody>${list.map((p, i) =>
      `<tr><td class="sr">${i + 1}</td><td class="name l">${esc(p.name)}</td><td class="base"><input class="base-input" data-staff-salary="${esc(p.name)}" data-group="${group}" value="${inr(p.salary)}" inputmode="numeric" aria-label="Monthly salary for ${esc(p.name)}"></td><td class="act"><button type="button" class="btn-text danger" data-remove-staff="${esc(p.name)}" data-group="${group}">Remove</button></td></tr>`).join("")}</tbody></table>`
      : `<div class="empty-state"><b>No ${GROUP_LABEL[group].toLowerCase()} yet</b>Add the first one below.</div>`;
  }
  for (const sel of ["#supTable", "#desTable"]) {
    $(sel).addEventListener("change", (e) => {
      const inp = e.target.closest("[data-staff-salary]"); if (!inp) return;
      const v = parseNum(inp.value);
      if (!Store.updateStaff(state, inp.dataset.group, inp.dataset.staffSalary, v)) { toast("Enter the monthly salary as a number.", true); return renderRates(); }
      persist(); renderRates(); toast(`${inp.dataset.staffSalary}: monthly salary ${rupee(Math.round(v))}.`);
    });
    $(sel).addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.matches("[data-staff-salary]")) e.target.blur(); });
    $(sel).addEventListener("click", (e) => {
      const b = e.target.closest("[data-remove-staff]"); if (!b) return;
      if (!confirm(`Remove ${b.dataset.removeStaff}? Their days worked are kept in case you add them back.`)) return;
      Store.removeStaff(state, b.dataset.group, b.dataset.removeStaff); persist(); renderRates();
      toast(`${b.dataset.removeStaff} removed.`);
    });
  }
  $$("[data-add]").forEach((f) => f.addEventListener("submit", (e) => {
    e.preventDefault();
    const res = Store.addStaff(state, f.dataset.add, f.elements.name.value, parseNum(f.elements.salary.value));
    if (!res.ok) return toast(res.error, true);
    persist(); f.reset(); renderRates(); toast(`${res.name} added to ${GROUP_LABEL[f.dataset.add].toLowerCase()}.`);
  }));

  // =====================================================================
  // PDF of the selected machine sheet (browser print → "Save as PDF")
  // =====================================================================
  const PRINT_WIDTH = 1030; // A4 landscape minus 8 mm margins is about 1,060 CSS px; keep a little spare
  function printDoc(cls, html, fileName) {
    const area = $("#printArea");
    area.innerHTML = html;
    // Fit the sheet to the page width: measure it off-screen with the print styles, then zoom.
    area.classList.add("measuring", cls);
    const table = area.querySelector("table");
    const w = table ? table.scrollWidth : 0;
    area.classList.remove("measuring");
    if (table) table.style.zoom = w > PRINT_WIDTH ? String(Math.floor((PRINT_WIDTH / w) * 1000) / 1000) : "1";
    const title = document.title;
    if (fileName) document.title = fileName;
    document.body.classList.add("printing", cls);
    const done = () => {
      document.body.classList.remove("printing", cls);
      area.classList.remove(cls);
      area.innerHTML = "";
      document.title = title;
      window.removeEventListener("afterprint", done);
    };
    window.addEventListener("afterprint", done);
    setTimeout(() => window.print(), 50);
  }
  const today = () => { const d = new Date(); return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`; };

  function sheetPdfHtml() {
    const y = Y(), m = M(), k = ui.machine;
    const wrap = document.createElement("div");
    wrap.innerHTML = sheetTableHtml(false); // the sheet as shown, without any boxes being edited
    wrap.querySelectorAll(".live, .flash, .hover").forEach((n) => n.classList.remove("live", "flash", "hover"));
    wrap.querySelectorAll("[title]").forEach((n) => n.removeAttribute("title"));
    return `<article class="p-doc p-sheet" style="--route:var(--m${k})">
      <header class="p-head"><div><div class="p-brand">EmbOS · ${esc(FIRM.name)}</div><h1><span class="p-route">M-${k}</span> Machine sheet</h1><p>${MONTHS[m - 1]} ${y} · printed ${today()}</p></div></header>
      ${wrap.innerHTML}
    </article>`;
  }

  $("#sheetPdf").addEventListener("click", () => {
    printDoc("print-sheet", sheetPdfHtml(), `EmbOS_${SA ? "SA_" : ""}M-${ui.machine}_${MONTHS[M() - 1]}-${Y()}`);
  });

  // ---------- Export ----------
  $$("[data-export]").forEach((b) => b.addEventListener("click", () => {
    try {
      const name = Exporter.exportWorkbook(state, Y(), M());
      toast(`Exported ${name}`);
    } catch (err) {
      toast(err.message, true);
    }
  }));

  // ---------- Machines (owner, 2 Jan 2027): add, change, stop; js/machines-ui.js ----------
  const machinesUI = window.createMachinesUI({ state, toast, Y, M, changed: () => { persist(); fillMachineLists(); renderPage(); } });
  document.addEventListener("click", (e) => { const b = e.target.closest("[data-warn-add]"); if (b) machinesUI.openAdd({ no: Number(b.dataset.warnAdd) }); });

  // ---------- Excel import (owner, 29 Nov 2026) ----------
  //   Read a monthly ST PRODUCTION workbook, show what is in it and what was fixed, then add its shifts.
  //   Bonus and salary are worked out again by the app; the Bonus column of the file is not used.
  const imp = { name: "", wb: null, parsed: null, mode: "add", done: null, busy: false };
  const impShort = (y, m) => `${MONTHS[m - 1]} ${y}`;
  function openImport() {
    if (!window.Importer || !window.XLSX) return toast("The Excel library did not load. Check the internet connection and reload the page.", true);
    $("#importFile").value = "";
    $("#importFile").click();
  }
  $$("[data-import]").forEach((b) => b.addEventListener("click", openImport));
  function closeImport() { if (imp.busy) return; $("#importDrawer").hidden = true; imp.wb = null; imp.parsed = null; imp.done = null; }
  $("#importDrawer").addEventListener("click", (e) => { if (e.target.closest("[data-import-close]")) closeImport(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#importDrawer").hidden) closeImport(); });

  $("#importFile").addEventListener("change", async (ev) => {
    const file = ev.target.files && ev.target.files[0];
    if (!file) return;
    imp.name = file.name; imp.done = null; imp.mode = "add";
    $("#importBody").innerHTML = `<p class="imp-wait">Reading ${esc(file.name)}…</p>`;
    $("#importDrawer").hidden = false;
    try {
      const buf = await file.arrayBuffer();
      await new Promise((r) => setTimeout(r, 30)); // let the panel appear first
      imp.wb = XLSX.read(new Uint8Array(buf), { type: "array", cellDates: true });
      imp.parsed = Importer.parseWorkbook(imp.wb);
    } catch (err) {
      imp.wb = null;
      imp.parsed = { ok: false, error: `This file could not be read as Excel. Choose the .xlsx file (${SA ? "SA" : "ST"} PRODUCTION) and try again.` };
    }
    renderImport();
  });

  function renderImport() {
    const p = imp.parsed, body = $("#importBody");
    $("#importTitle").textContent = "Import Excel";
    if (imp.done) return renderImportDone();
    const fileLine = `<p class="imp-file"><b>${esc(imp.name)}</b></p>`;
    const monthBox = (val, note) => `<div class="imp-month"><label class="field-label" for="impMonth">Month of this file</label><input type="month" id="impMonth" class="input" value="${val || ""}"><span class="hint">${note}</span></div>`;
    if (!p || !p.ok) {
      body.innerHTML = fileLine + `<div class="imp-error" role="alert">${esc(p ? p.error : "Nothing read.")}</div>` +
        (p && p.needMonth ? monthBox("", "Choose the month, the file is read again.") : "") +
        `<div class="form-actions"><button type="button" class="btn" data-import>Choose another file</button><button type="button" class="btn" data-import-close>Close</button></div>`;
      body.querySelectorAll("[data-import]").forEach((b) => b.addEventListener("click", openImport));
      return;
    }
    const c = Importer.previewCounts(state, p);
    const mName = impShort(p.year, p.month);
    $("#importTitle").textContent = `Import Excel — ${mName}`;
    if (!c.inApp) imp.mode = "add";
    const n = imp.mode === "replace" ? p.shifts.length : c.wouldAdd;
    const checks = p.problems.filter((x) => x.level === "check"), fixed = p.problems.filter((x) => x.level === "fixed");
    const count = (l) => l.reduce((s, x) => s + x.items.length, 0);
    const probList = (list) => list.map((x) => `<details class="imp-prob"><summary><span>${esc(x.title)}</span><b>${x.items.length}</b></summary><ul>${x.items.slice(0, 80).map((i) => `<li>${esc(i)}</li>`).join("")}${x.items.length > 80 ? `<li>… and ${x.items.length - 80} more</li>` : ""}</ul></details>`).join("");
    const hol = Importer.holidayNotes(p), holDays = [...new Set(hol.flatMap((h) => h.list))].sort((a, b) => a - b);
    const staffDays = c.staffKnown.supervisors + c.staffKnown.designers;
    body.innerHTML = fileLine + monthBox(Store.ym(p.year, p.month), `Found in ${esc(p.monthFrom)}. Change it only if this is wrong.`) +
      `<div class="imp-stats">
        <div><b>${p.shifts.length}</b><span>shifts in the file</span></div>
        <div><b>${esc(p.days || "—")}</b><span>days with shifts</span></div>
        <div><b>${p.machines.length}</b><span>machine sheets</span></div>
      </div>
      ${p.unknown.length ? `<div class="imp-error" role="alert">${p.unknown.map((x) => `<p><b>M-${x.no} ${x.known ? `does not run in ${mName}` : "is not in the app"}.</b> Its ${x.shifts} shift${x.shifts === 1 ? "" : "s"} will not come in.${x.known ? " Change its months in Staff &amp; Rates, Machines." : ` <button type="button" class="btn btn-sm" data-imp-add="${x.no}">Add M-${x.no}</button>`}</p>`).join("")}</div>` : ""}
      <div class="imp-machines">${Engine.MACHINES.filter((k) => Engine.runsIn(k, Store.ym(p.year, p.month))).map((k) => `<span style="--route:var(--m${k})"><i>M-${k}</i>${p.perMachine[k] ?? "—"}</span>`).join("")}</div>
      ${c.inApp ? `<fieldset class="imp-choice"><legend>${mName} already has ${c.inApp} shift${c.inApp === 1 ? "" : "s"} in the app</legend>
        <label><input type="radio" name="impMode" value="add"${imp.mode === "add" ? " checked" : ""}> <span><b>Add only new shifts</b> — keep everything already in the app. ${c.wouldAdd} new, ${c.existing} already there (left as they are).</span></label>
        <label><input type="radio" name="impMode" value="replace"${imp.mode === "replace" ? " checked" : ""}> <span><b>Replace the whole month with this file</b> — the ${c.inApp} shift${c.inApp === 1 ? "" : "s"} of ${mName} in the app ${cloud() ? "(for everyone) " : ""}are deleted first, then all ${p.shifts.length} from the file are added.</span></label>
      </fieldset>` : ""}
      <ul class="imp-notes">
        ${c.newNames.length ? `<li><b>New workers</b> added to the operator list at the common day rate: ${c.newNames.map(esc).join(", ")}.</li>` : ""}
        ${holDays.length ? `<li class="warn"><b>Notes say holiday</b> on ${esc(Importer.dayRanges(holDays))} ${MONTHS[p.month - 1].slice(0, 3)} (${hol.map((h) => `“${esc(h.text)}”`).join(", ")}). These days are not marked as paid holidays. To pay them, mark them in Staff &amp; Rates → <a href="#holidays" data-import-close>Holidays</a>.</li>` : ""}
        ${p.noteDays.filter((x) => !hol.includes(x)).map((x) => `<li>Only a note on ${esc(x.days)}: “${esc(x.text)}” (not a shift).</li>`).join("")}
        <li>${staffDays ? `<b>Days worked</b> found for ${c.staffKnown.supervisors} supervisor${c.staffKnown.supervisors === 1 ? "" : "s"} and ${c.staffKnown.designers} designer${c.staffKnown.designers === 1 ? "" : "s"}.` : `No days worked for supervisors or designers in this file — type them on the Salary page.`}${c.staffUnknown.length ? ` Not on the staff list (not imported): ${c.staffUnknown.map(esc).join(", ")}.` : ""}</li>
        ${c.salaryDiff.map((d) => `<li class="warn">${esc(d.name)}: monthly salary ${rupee(d.excel)} in the Excel, ${rupee(d.app)} in the app. Change it on <a href="#rates" data-import-close>Staff &amp; Rates</a> if it changed.</li>`).join("")}
        <li>Bonus and salary are worked out again by the app with the current rules. The Bonus column of the Excel is not used.</li>
      </ul>
      ${checks.length ? `<h3 class="imp-h warn">Please check (${count(checks)})</h3><p class="hint">These shifts are imported, but something in the Excel looks wrong. Fix them in the sheet after importing, or in the Excel and import again.</p>${probList(checks)}` : `<p class="imp-ok">Nothing to check.</p>`}
      ${fixed.length ? `<h3 class="imp-h">Fixed automatically (${count(fixed)})</h3>${probList(fixed)}` : ""}
      <div class="form-actions imp-actions">
        <button type="button" class="btn btn-primary" id="impGo"${n ? "" : " disabled"}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12"/><path d="m17 8-5-5-5 5"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/></svg>${n ? `Import ${n} shift${n === 1 ? "" : "s"}` : "Nothing new to import"}</button>
        <button type="button" class="btn" data-import-close>Cancel</button>
      </div>`;
    body.querySelectorAll('input[name="impMode"]').forEach((r) => r.addEventListener("change", () => { imp.mode = r.value; renderImport(); }));
    $("#impGo").addEventListener("click", doImport);
    body.querySelectorAll("[data-imp-add]").forEach((b) => b.addEventListener("click", () => machinesUI.openAdd({ no: Number(b.dataset.impAdd), from: Store.ym(p.year, p.month),
      done: () => { imp.parsed = Importer.parseWorkbook(imp.wb, { year: p.year, month: p.month }); renderImport(); } }))); // added: read the file again with it
    $("#impMonth").addEventListener("change", reparseMonth);
  }
  function reparseMonth() {
    const v = $("#impMonth").value; if (!v || !imp.wb) return;
    const [y, m] = v.split("-").map(Number);
    imp.parsed = Importer.parseWorkbook(imp.wb, { year: y, month: m });
    renderImport();
  }
  $("#importBody").addEventListener("change", (e) => { if (e.target.id === "impMonth" && imp.parsed && !imp.parsed.ok) reparseMonth(); });

  function doImport() {
    const p = imp.parsed; if (!p || !p.ok || imp.busy) return;
    const c = Importer.previewCounts(state, p), mName = impShort(p.year, p.month);
    if (imp.mode === "replace" && c.inApp &&
      !confirm(`Delete the ${c.inApp} shifts of ${mName} that are in the app${cloud() ? " (for everyone, online)" : ""} and put the ${p.shifts.length} shifts of this file instead?\n\nYou can undo it right after importing.`)) return;
    imp.busy = true;
    const res = Importer.applyImport(state, p, imp.mode);
    state.year = p.year; state.month = p.month;
    persist();
    form.resetAll(true);
    imp.busy = false;
    imp.done = { ...res, month: mName, mode: imp.mode };
    refreshAll();
    renderImport();
  }
  function renderImportDone() {
    const d = imp.done;
    $("#importTitle").textContent = `Imported — ${d.month}`;
    $("#importBody").innerHTML = `<div class="imp-done" role="status">
        <p><b>${d.added} shift${d.added === 1 ? "" : "s"} added</b> to ${d.month}.${d.removed ? ` ${d.removed} shift${d.removed === 1 ? "" : "s"} that were in the app were replaced.` : ""}${d.skipped ? ` ${d.skipped} were already in the app and left as they are.` : ""}</p>
        ${d.newNames.length ? `<p>New workers added: ${d.newNames.map(esc).join(", ")}.</p>` : ""}
        ${d.staffSet ? `<p>Days worked filled in for ${d.staffSet} supervisor${d.staffSet === 1 ? "" : "s"}/designer${d.staffSet === 1 ? "" : "s"}.</p>` : ""}
        <p>The machine sheets, Dashboard and Salary now show ${d.month}.</p>
      </div>
      <div class="form-actions imp-actions">
        <a class="btn btn-primary" href="#sheets" data-import-close>Open machine sheets</a>
        <a class="btn" href="#salary" data-import-close>Open salary</a>
        ${d.undo ? `<button type="button" class="btn btn-danger" id="impUndo"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5 5.5 5.5 0 0 1-5.5 5.5H11"/></svg>Undo this import</button>` : ""}
      </div>`;
    const u = $("#impUndo");
    if (u) u.addEventListener("click", () => {
      if (!confirm(`Undo the import of ${d.month}? Everything goes back to how it was before.`)) return;
      Importer.undoImport(state, d.undo);
      persist(); refreshAll();
      imp.done = null;
      $("#importBody").innerHTML = `<div class="imp-done"><p><b>Import undone.</b> ${esc(d.month)} is back to how it was.</p></div><div class="form-actions"><button type="button" class="btn" data-import-close>Close</button></div>`;
      toast("Import undone.");
    });
  }

  // ---------- Backup / restore ----------
  const BACKUP_KEY = "stitchsync.lastBackup";
  const isoToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  function backupInfo() {
    let last = null;
    try { last = localStorage.getItem(BACKUP_KEY); } catch (e) { /* ignore */ }
    const el = $("#backupInfo");
    if (!last) { el.textContent = "No backup downloaded yet"; el.classList.add("warn"); return; }
    const days = Math.floor((Date.now() - Number(last)) / 86400000);
    el.textContent = days <= 0 ? "Backup downloaded today" : `Last backup ${days} day${days === 1 ? "" : "s"} ago`;
    el.classList.toggle("warn", days >= 7);
  }
  // One file holds both firms (owner, 29 Dec 2026). The firm that is not open is read from this browser (SA is always kept here, ST has a copy here).
  const OTHER = Backup.FIRMS.find((f) => f !== Engine.FIRM);
  function otherFirm() {
    try { return JSON.parse(localStorage.getItem(Backup.KEYS[OTHER]) || "null"); } catch (e) { return null; }
  }
  const shiftsIn = (firms) => Backup.FIRMS.filter((f) => firms[f]).map((f) => `${window.EMBOS_FIRMS[f].short} ${inr(firms[f].entries.length)} shift${firms[f].entries.length === 1 ? "" : "s"}`).join(", ");
  $("#excelBackup").lastChild.textContent = `Excel backup of ${FIRM.short} (all months)`; // Production of the open firm only
  $("#backupDownload").addEventListener("click", () => {
    const other = otherFirm();
    const data = Backup.make(Engine.FIRM, state, other, {
      cards: window.CardsUI ? window.CardsUI.backupData() : undefined, // thread cards: one list for both firms
      lots: window.LotsUI ? window.LotsUI.backupData() : undefined, // lot update: one list for all 5 companies
      jobwork: window.JobsUI ? window.JobsUI.backupData() : undefined, // jobwork bills: one list for all 5 companies
      statement: window.BankUI ? window.BankUI.backupData() : undefined }); // bank statements, with what is marked paid in Outstanding
    const blob = new Blob([JSON.stringify(data, null, 1)], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `EmbOS_backup_${isoToday()}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(link.href), 4000);
    try { localStorage.setItem(BACKUP_KEY, String(Date.now())); } catch (e) { /* ignore */ }
    backupInfo();
    const missing = Backup.FIRMS.filter((f) => !data.firms[f]).map((f) => window.EMBOS_FIRMS[f].short);
    toast(`Backup downloaded: ${shiftsIn(data.firms)}, lots, jobwork, statements and thread cards.${missing.length ? ` ${missing[0]} has no Production data in this browser.` : ""} Keep the file somewhere safe.`);
  });
  // Excel backup (owner, 28 Nov 2026): every month's Excel report in one .zip, a folder per year.
  $("#excelBackup").addEventListener("click", async () => {
    const btn = $("#excelBackup");
    if (btn.disabled) return;
    btn.disabled = true;
    const label = btn.textContent;
    try {
      const res = await Exporter.buildExcelBackup(state, (done, total, name) => {
        btn.textContent = `Making Excel backup… ${done} of ${total}`;
        if (done === 1 || done === total || done % 3 === 0) toast(`Excel backup: ${name} done (${done} of ${total}).`);
      });
      const blob = new Blob([res.bytes], { type: "application/zip" });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = `EmbOS Excel backup ${isoToday()}.zip`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(link.href), 10000);
      const years = [...new Set(res.months.map((k) => k.slice(0, 4)))];
      toast(`Excel backup downloaded: ${res.months.length} month${res.months.length === 1 ? "" : "s"} in ${years.length} year folder${years.length === 1 ? "" : "s"} (${years.join(", ")}). Unzip it to see them.`);
    } catch (err) {
      toast(err.message || "The Excel backup could not be made.", true);
    } finally {
      btn.disabled = false;
      btn.textContent = label;
    }
  });
  $("#backupRestore").addEventListener("click", () => { $("#backupFile").value = ""; $("#backupFile").click(); });
  $("#backupFile").addEventListener("change", async (ev) => {
    const file = ev.target.files && ev.target.files[0];
    if (!file) return;
    let b;
    try { b = JSON.parse(await file.text()); } catch (e) { return toast("That file is not an EmbOS backup.", true); }
    const file2 = Backup.read(b);
    if (!file2.ok) return toast(file2.error, true);
    const mine = file2.firms[Engine.FIRM], theirs = file2.firms[OTHER], name = (f) => window.EMBOS_FIRMS[f].name;
    const when = file2.exportedAt ? new Date(file2.exportedAt).toLocaleString("en-IN") : "an unknown date";
    const firms = file2.firms;
    const stays = Backup.FIRMS.filter((f) => !firms[f]).map(name);
    const also = [["lots", "lots"], ["jobwork", "jobwork"], ["statement", "statements"], ["cards", "thread cards"]].filter(([k]) => b[k]).map((x) => x[1]);
    if (!confirm(`Replace the data${cloud() ? " for everyone (online database)" : " in this browser"} with the backup from ${when}?\n\nProduction: ${shiftsIn(firms)}.${also.length ? `\nAlso: ${also.join(", ")}.` : ""}${stays.length ? `\n\nProduction of ${stays.join(" and ")} is not in this file and stays as it is.` : ""}\n\nEverything entered after that backup will be removed.`)) return;
    // The firm that is not open first: if this browser has no room for it, nothing has been changed yet.
    if (theirs) {
      try { localStorage.setItem(Backup.KEYS[OTHER], JSON.stringify(Backup.fill(otherFirm() || { month: M(), year: Y() }, theirs, Store.uid))); }
      catch (e) { return toast("This browser has no room for the backup. Nothing was changed.", true); }
    }
    if (mine) Backup.fill(state, mine, Store.uid);
    if (b.cards && b.cards.designs && window.CardsUI) window.CardsUI.restoreData(b.cards); // older backups have no thread cards: keep the current ones
    if (b.lots && Array.isArray(b.lots.lots) && window.LotsUI) window.LotsUI.restoreData(b.lots); // older backups have no lots: keep the current ones
    if (b.jobwork && Array.isArray(b.jobwork.lines) && window.JobsUI) window.JobsUI.restoreData(b.jobwork); // older backups have no jobwork: keep the current ones
    if (b.statement && Array.isArray(b.statement.rows) && window.BankUI) window.BankUI.restoreData(b.statement); // older backups have no statements
    Store.ensureShape(state);
    persist();
    form.resetAll(true);
    refreshAll();
    toast(`Backup restored: ${shiftsIn(firms)}${also.length ? `, ${also.join(", ")}` : ""}.${cloud() ? " Saving online…" : ""}`);
  });

  // ---------- Online status ----------
  function showStatus(st) {
    const el = $("#syncStatus");
    el.dataset.kind = st.kind;
    $("#syncText").textContent = st.text;
    el.title = cloud() && Sync.user ? `Signed in as ${Sync.user}` : st.kind === "local" ? "This browser keeps its own copy of the data. Open the online address to share it with other devices." : "";
  }

  // ---------- Firm switch (owner, 30 Nov 2026) ----------
  // A card in the sidebar shows the firm in use; it opens a short list of firms (click, or keyboard: arrows, Enter, Esc).
  const firmBtn = $("#firmBtn"), firmList = $("#firmList"), firmOpts = $$("#firmList [data-firm]");
  $("#firmBadge").textContent = FIRM.short;
  $("#firmName").textContent = FIRM.name;
  $("#firmMenu").dataset.firm = Engine.FIRM;
  firmOpts.forEach((o) => o.setAttribute("aria-selected", String(o.dataset.firm === Engine.FIRM)));
  let firmActive = 0;
  const markFirm = (i) => {
    firmActive = (i + firmOpts.length) % firmOpts.length;
    firmOpts.forEach((o, k) => o.classList.toggle("active", k === firmActive));
    firmList.setAttribute("aria-activedescendant", firmOpts[firmActive].id);
  };
  function openFirm() {
    firmList.hidden = false; firmBtn.setAttribute("aria-expanded", "true");
    markFirm(firmOpts.findIndex((o) => o.dataset.firm === Engine.FIRM));
    firmList.focus();
  }
  function closeFirm(back) { firmList.hidden = true; firmBtn.setAttribute("aria-expanded", "false"); if (back) firmBtn.focus(); }
  function chooseFirm(id) {
    if (id === Engine.FIRM) return closeFirm(true);
    const to = (window.EMBOS_FIRMS || {})[id];
    if ((ui.inline && inlineDirty()) || (ui.entryOpen && !form.isBlank())) {
      if (!confirm(`Switch to ${to ? to.name : "the other firm"}? What you typed and did not save will be lost.`)) return;
    }
    $("#firmMenu").classList.add("switching");
    window.switchFirm(id);
  }
  firmBtn.addEventListener("click", () => (firmList.hidden ? openFirm() : closeFirm(true)));
  firmBtn.addEventListener("keydown", (e) => { if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); openFirm(); } });
  firmList.addEventListener("click", (e) => { const o = e.target.closest("[data-firm]"); if (o) chooseFirm(o.dataset.firm); });
  firmList.addEventListener("mousemove", (e) => { const o = e.target.closest("[data-firm]"); if (o) markFirm(firmOpts.indexOf(o)); });
  firmList.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); markFirm(firmActive + (e.key === "ArrowDown" ? 1 : -1)); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); chooseFirm(firmOpts[firmActive].dataset.firm); }
    else if (e.key === "Escape" || e.key === "Tab") { if (e.key === "Escape") e.preventDefault(); closeFirm(e.key === "Escape"); }
  });
  document.addEventListener("click", (e) => { if (!firmList.hidden && !e.target.closest("#firmMenu")) closeFirm(false); });
  if (SA && ui.page !== "cards") document.title = "EmbOS · Shiv Arts";


  // ---------- Start page (owner, 20 Dec 2026): pick Production, Lot update or Jobwork before the app opens ----------
  // Shown when the app starts (not after a firm switch, which reloads straight into Production) and from the rail
  // logo. Live figures on each section; 1 / 2 / 3, arrows and Enter work. The entrance and the colour flood play only
  // at app start; opened again from the rail it appears and leaves at once.
  const PICK_HASH = { prod: "#dashboard", lots: "#lots/list", jobs: "#jobs/year", bank: "#bank/dash" };
  const pick = { again: false, busy: false };
  function pickFigures() { /* the start page shows each section's pages as a route, no figures (owner, 20 Dec 2026) */ }
  function openPicker(again) {
    const p = $("#picker");
    pick.again = !!again; pick.busy = false;
    const h = new Date().getHours();
    $("#pickTitle").textContent = h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
    $("#pickDate").textContent = `${new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}`;
    if (window.Find) window.Find.startExamples(); // the words under the search box
    pickFigures();
    p.classList.toggle("again", pick.again);
    p.classList.remove("leaving", "gone");
    $("#pickClose").hidden = !pick.again;
    p.hidden = false;
    document.documentElement.classList.add("picking");
    // Ready to type (owner, 27 Dec 2026). On a phone the box is not focused, so the keyboard stays down.
    const first = matchMedia("(hover: hover)").matches ? $("#pickQ") : $("#pickTitle");
    $("#pickQ").value = "";
    setTimeout(() => { if (!document.querySelector("dialog[open]")) first.focus({ preventScroll: true }); }, pick.again ? 0 : 60);
  }
  function closePicker() {
    const p = $("#picker");
    p.hidden = true; p.classList.remove("leaving", "gone");
    document.documentElement.classList.remove("picking");
  }
  window.closeStartPage = () => { if (!$("#picker").hidden) closePicker(); }; // Search opened something, js/search-ui.js
  function choosePick(key, x, y, page) {
    if (pick.busy || !PICK_HASH[key]) return;
    pick.busy = true;
    try { localStorage.setItem("embos.lastSect", key); } catch (e) { /* not kept */ }
    const p = $("#picker"), card = $(`#picker [data-pick="${key}"]`), hash = page || PICK_HASH[key];
    const still = pick.again || (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
    const open = () => { if (location.hash !== hash) location.hash = hash; else go(hash.slice(1)); };
    if (still) { open(); closePicker(); return; }
    const r = card.getBoundingClientRect();
    p.style.setProperty("--fx", `${Math.round(x ?? r.left + r.width / 2)}px`);
    p.style.setProperty("--fy", `${Math.round(y ?? r.top + r.height / 2)}px`);
    p.style.setProperty("--fc", getComputedStyle(card).getPropertyValue("--c"));
    p.classList.add("leaving");
    setTimeout(() => { open(); p.classList.add("gone"); }, 520);
    setTimeout(closePicker, 900);
  }
  $("#picker").addEventListener("click", (e) => {
    const a = e.target.closest("[data-pick-page]");
    if (a) { e.preventDefault(); choosePick(a.dataset.pickPage, e.clientX || undefined, e.clientY || undefined, a.getAttribute("href")); return; }
    const c = e.target.closest("[data-pick]");
    if (c) { choosePick(c.dataset.pick, e.clientX || undefined, e.clientY || undefined); return; }
    if (e.target.closest("#pickClose")) closePicker();
  });
  $("#picker").addEventListener("keydown", (e) => {
    const cards = $$("#picker [data-pick]"), i = cards.indexOf(document.activeElement), typing = e.target.id === "pickQ";
    if (e.ctrlKey || e.metaKey) return; // Ctrl+K opens Search
    e.stopPropagation(); // the page under it must not act on these keys
    if (e.altKey && /^Digit[1-4]$/.test(e.code)) { e.preventDefault(); choosePick(cards[Number(e.code.slice(5)) - 1].dataset.pick); return; }
    if (e.key === "Escape") { e.preventDefault(); if (pick.again) closePicker(); return; }
    if (typing ? e.key === "ArrowDown" : i >= 0 && ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp"].includes(e.key)) {
      e.preventDefault();
      if (!typing && e.key === "ArrowUp") { $("#pickQ").focus(); return; }
      cards[typing ? 0 : (i + (e.key === "ArrowLeft" ? -1 : 1) + cards.length) % cards.length].focus();
      return;
    }
    if (e.key === "Tab") { // keep focus inside the start page
      const f = $$("#picker input, #picker button:not([hidden]), #picker a"), at = f.indexOf(document.activeElement);
      e.preventDefault(); f[(at + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
    }
  });
  $(".rail-logo").addEventListener("click", (e) => { e.preventDefault(); openPicker(true); });

  // ---------- Boot ----------
  setPeriodInput();
  fillOperatorLists();
  form.resetAll(true);
  // Opening the website always starts on the Dashboard (owner, 26 Nov 2026).
  if (location.hash !== "#dashboard") history.replaceState(null, "", location.pathname + location.search + "#dashboard");
  go("dashboard");
  if (document.documentElement.getAttribute("data-splash") !== "skipped") openPicker(false); // a firm switch goes straight to Production
  backupInfo();
  function loadSampleFirstRun() {
    // Demo / offline use: start with the June 2026 sample, as before.
    Object.assign(state, Store.fromSeed(window.SEED_JUNE_2026));
    Store.ensureShape(state);
    Store.save(state);
    form.resetAll(true);
    refreshAll();
  }
  if (Sync) {
    Sync.init(state, {
      onChange: () => refreshView(),
      onStatus: showStatus,
      toast,
      confirm: (m) => window.confirm(m),
    }).then((mode) => {
      if (mode === "local" && firstRun) loadSampleFirstRun();
      if (!$("#picker").hidden) pickFigures(); // the start page shows the loaded month
    });
  } else if (firstRun && !SA) loadSampleFirstRun();
  else if (SA) showStatus({ kind: "local", text: "SA: saved in this browser only" });
  if (window.hideSplash) window.hideSplash();
})();
