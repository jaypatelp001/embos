/* EmbOS — Thread cards page (Matching card · Design dashboard). Needle stitching view removed (owner, 6 Dec 2026). Logic is in cards.js. */
(function () {
  "use strict";
  const Cards = window.Cards;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
  const BL = { Patta: "Patta Blouse", Back: "Back Blouse", Allover: "Allover", AlloverBlouse: "Allover Blouse" };
  const X_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';

  let data = Cards.load();
  const persist = () => { if (!Cards.save(data)) toast("Could not save in this browser. Changes will be lost on reload.", true); };
  const ui = {
    tab: "make", no: "", blouse: "Patta", bound: false,
    vals: {}, side: {}, fieldsKey: "",           // Matching card: typed values by field id, side table lines
    fed: null,                                   // Card fields editor draft (null = closed)
    sel: null, mode: "view", draft: null,        // Design dashboard: selected design, "view" | "edit" | "new", editor draft
    show: "all",                                 // dashboard filter: all | Patta | Back | check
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
  // The card (same markup for the preview and the printed page, laid out like the Excel)
  // ---------------------------------------------------------------------------
  const layoutNow = () => ui.fed || data.layout;
  /** What a head field prints. */
  function fieldValue(f, m, design) {
    if (f.kind === "dno") return design ? design.no : m.no;
    if (f.kind === "bobbin") return design ? design.bobbin : "";
    if (f.kind === "blank") return "";
    const v = (m.vals || {})[f.id] || "";
    return f.kind === "date" ? Cards.fmtDate(v) : v;
  }

  // Job-ticket card (owner, 13 Dec 2026: design A). Top strip: big design number, the head fields in a grid,
  // the blouse label. Then the four counts in one line. Body: the side table (PCS, COLOUR, TON TO TON) at the
  // LEFT, then the needles; the blouse column shows only the chosen blouse (owner, 13 Dec 2026), one height. Note box at the bottom. Same fields as Card fields, same half A4 page.
  function cardHTML(m) {
    const lay = m.layout || layoutNow();
    const design = m.design || Cards.get(data, m.no); // m.design: a design typed in Lot update, not saved yet (owner, 13 Dec 2026)
    const c = Cards.card(design, m.blouse);
    const rows = c.count ? c.needles : [{ n: 1, p: "", c: "", blouse: "" }];
    const all = !!c.allover; // Allover: NO + Pallu ---- SKT only (owner, 13 Dec 2026)
    const L = design ? Cards.legend(design) : Cards.LEGEND;
    const hf = Cards.headFields(lay);
    const dnoF = hf.find((f) => f.kind === "dno");
    const others = hf.filter((f) => f !== dnoF);
    const cells = others.map((f) => `<div class="tk-f"><span class="tk-l">${esc(f.label)}</span><span class="tk-v">${esc(fieldValue(f, m, design))}</span></div>`);
    // No empty filler box (owner, 13 Dec 2026): 6 grid tracks, 3 boxes a line; a short last line stretches its boxes.
    const per = 3, tail = cells.length % per, lastStart = cells.length - (tail || per);
    const spanOf = (i) => (i >= cells.length - tail && tail ? 6 / tail : 2);
    const placed = cells.map((h, i) => {
      const end = i === cells.length - 1 || (i < cells.length - tail || !tail) && (i % per === per - 1);
      return h.replace('class="tk-f"', `class="tk-f${end ? " end" : ""}${i >= lastStart ? " last" : ""}" style="grid-column:span ${spanOf(i)}"`);
    });
    // Blouse label at top right only when a blouse thread is printed (owner, 25 Dec 2026), in every mode.
    // Allover never has a blouse column, so its label is never shown.
    const filled = (v) => String(v ?? "").trim() !== "";
    const hasBlouse = !all && (c.abCols ? rows.some((r) => (r.ab || []).some(filled)) : rows.some((r) => filled(r.blouse)));
    const head = `<div class="tk-head${hasBlouse ? "" : " nob"}">
      <div class="tk-dno"><span class="tk-l">${esc(dnoF ? dnoF.label : "D. No.")}</span><b>${esc(dnoF ? fieldValue(dnoF, m, design) : m.no) || "&nbsp;"}</b></div>
      <div class="tk-fields">${placed.join("")}</div>
      ${hasBlouse ? `<div class="tk-blouse">${esc(c.blouseLabel)}</div>` : ""}</div>`;
    // Counts are the main thing the karigar reads (owner, 13 Dec 2026): name in a box, number big in black.
    // Allover cards have no counts strip (owner, 13 Dec 2026)
    const counts = all || !L.length ? "" : `<div class="tk-counts">${L.map((x) => { const [k, v] = x.split(" = "); return `<span class="tk-q"><i>${esc(k)}</i><b${/[A-Z]/i.test(v ?? "") ? ' class="w"' : ""}>${esc(v ?? "")}</b></span>`; }).join("")}</div>`;
    // Needle table: NO + one column per thread part. Only parts with at least one thread typed are printed, in
    // every mode (owner, 22 Dec 2026: "only show what is filled"; e.g. Allover Blouse with only Back Blouse +
    // Sleeve 1 typed prints just those). Pallu ---- SKT stays when nothing at all is typed, so the card is never empty.
    // Allover Blouse (owner, 19 Dec 2026): Front Blouse · Back Blouse · Sleeve 1 · Sleeve 2 · Allover after C.
    const parts = c.abCols
      ? [["Pallu ---- SKT", (r) => r.p, 1.6], ["C", (r) => r.c, 1]].concat(c.abCols.map((l, j) => [l, (r) => (r.ab || [])[j], 1]))
      : all ? [["Pallu ---- SKT", (r) => r.p, 1.6]]
      : [["Pallu ---- SKT", (r) => r.p, 1.6], ["C", (r) => r.c, 1], [c.blouseLabel, (r) => r.blouse, 1]];
    let shownCols = parts.filter(([, get]) => rows.some((r) => String(get(r) ?? "").trim() !== ""));
    if (!shownCols.length) shownCols = parts.slice(0, 1);
    const noW = shownCols.length > 3 ? 6 : shownCols.length > 1 ? 8 : 12;
    const wSum = shownCols.reduce((a, [, , w]) => a + w, 0);
    const pct = (w) => Math.floor(((100 - noW) * w / wSum) * 100) / 100;
    const needles = `<table class="tc tk-needles tk-c${shownCols.length}">
      <colgroup><col class="n1" style="width:${noW}%">${shownCols.map(([, , w]) => `<col style="width:${pct(w)}%">`).join("")}</colgroup>
      <thead><tr class="tc-cols"><th>NO</th>${shownCols.map(([l]) => `<th>${esc(l)}</th>`).join("")}</tr></thead>
      <tbody>${rows.map((r) => `<tr class="tc-n"><th>${r.n}</th>${shownCols.map(([, get]) => `<td>${esc(get(r) || "")}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
    const sf = Cards.sideFields(lay);
    const side = sf.length ? `<div class="tk-side" style="--side-cols:${sf.length}"><table class="tc tc-side"><thead><tr>${sf.map((f) => `<th>${esc(f.label)}</th>`).join("")}</tr></thead><tbody>
      ${Array.from({ length: lay.sideRows }, (_, r) => `<tr>${sf.map((f) => `<td>${esc(((m.side || {})[f.id] || [])[r] || "")}</td>`).join("")}</tr>`).join("")}</tbody></table></div>` : "";
    const nf = Cards.noteField(lay);
    const note = nf ? `<div class="tk-note"><span class="tk-l">${esc(nf.label)}</span><span class="tk-nv">${esc(((m.vals || {})[nf.id] ?? (design && design.remark) ?? "").trim())}</span></div>` : ""; // the note typed for this card, else the design's note; empty = written by hand (owner, 28 Dec 2026)
    // Note box sits under the needles (starts at NO); the side table runs down to the card bottom (owner, 13 Dec 2026).
    // Side table runs the full card height on the LEFT; the head (D. No., PARTY …, blouse), counts, needles and
    // note sit to its right (owner, 17 Dec 2026).
    return `<div class="tk${side ? " has-side" : ""}">${side}<div class="tk-right">${head}${counts}<div class="tk-main">${needles}${note}</div></div></div>`;
  }

  // Owner, 5 Dec 2026: the card fills only the TOP HALF of an A4 portrait page (not the whole page).
  // Every card is exactly the same size (owner, 30 Dec 2026): half A4 is 210 × 148.5 mm, with 6 mm free on all four
  // sides, so the card is 198 × 136.5 mm and stops 6 mm above the half line. The same numbers are in styles.css
  // (@page tcard, .pc-sheet, .pc-fill .tk). Rows are never taller than 10 mm (taller rows wrap the big text).
  const CARD_MARGIN_MM = 6, CARD_W_MM = 210 - 2 * CARD_MARGIN_MM, CARD_H_MM = 148.5 - 2 * CARD_MARGIN_MM;
  const PRINT_HEIGHT_MM = CARD_H_MM;
  function printRowHeight(rowsOnCard) { return Math.min(10, Math.floor((PRINT_HEIGHT_MM / rowsOnCard) * 10) / 10); }
  /**
   * Long thread names or a long Party wrap onto 2 lines and make the card taller. Before printing, lay the card out
   * off screen at print size (198 mm wide, print font) and lower the row height until it fits the half page.
   */
  function fitRowHeight(m, rh) {
    const px = 96 / 25.4, probe = document.createElement("div");
    probe.className = "pc-sheet";
    probe.style.cssText = `position:absolute;left:-100000px;top:0;width:${CARD_W_MM}mm;visibility:hidden`;
    probe.innerHTML = cardHTML(m);
    probe.querySelectorAll(".tk").forEach((t) => { t.style.fontSize = "calc(var(--rh) * .48)"; });
    document.body.appendChild(probe);
    let r = rh;
    for (;;) {
      probe.style.setProperty("--rh", r + "mm");
      if (probe.getBoundingClientRect().height <= CARD_H_MM * px || r <= 2) break;
      r = Math.round((r - 0.1) * 10) / 10;
    }
    probe.remove();
    return r;
  }

  function printCard(m) {
    const area = $("#printArea");
    const design = m.design || Cards.get(data, m.no);
    const rh = fitRowHeight(m, printRowHeight(Cards.cardRows(data.layout, Cards.card(design, m.blouse).count)));
    area.innerHTML = `<div class="pc-sheet pc-fill" style="--rh:${rh}mm">${cardHTML(m)}</div>`; // pc-fill: exact half page; short cards grow the NOTE box (owner, 25 Dec 2026)
    const title = document.title;
    const who = firstText(m);
    document.title = `Card ${m.no}${who ? " " + who : ""}`;
    document.body.classList.add("printing", "print-card");
    const done = () => {
      document.body.classList.remove("printing", "print-card");
      area.innerHTML = "";
      document.title = title;
      window.removeEventListener("afterprint", done);
    };
    window.addEventListener("afterprint", done);
    setTimeout(() => { window.print(); setTimeout(done, 400); }, 30);
  }

  // ---------------------------------------------------------------------------
  // Tabs
  // ---------------------------------------------------------------------------
  function render() {
    bind();
    data = Cards.load(); // another tab may have changed it
    $("#ctDesigns").textContent = Object.keys(data.designs).length || "";
    // The two views live in the Thread cards sidebar (owner, 5 Dec 2026); the page title follows the view.
    $$(".nav-thread [data-ctab]").forEach((a) => { const on = a.dataset.ctab === ui.tab; a.classList.toggle("active", on); if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
    const head = TAB_HEAD[ui.tab];
    $("#ctTitle").textContent = head[0]; $("#ctLede").textContent = head[1];
    if (location.hash.startsWith("#cards") && location.hash !== "#cards/" + ui.tab) history.replaceState(null, "", location.pathname + location.search + "#cards/" + ui.tab);
    $("#ctMake").hidden = ui.tab !== "make";
    $("#ctDash").hidden = ui.tab !== "dash";
    $("#page-cards").classList.toggle("fill", ui.tab === "dash"); // the list fills the window (owner, 29 Dec 2026)
    if (ui.tab === "make") renderMake();
    if (ui.tab === "dash") renderDash();
  }
  const TAB_HEAD = {
    make: ["Matching card", "Pick a design, fill in the card and print it on the top half of an A4 page."],
    dash: ["Design dashboard", "Every design from MAIN.xlsx. Search, add and change designs here. One list for both firms."],
  };
  function setTab(t) { ui.tab = t; render(); window.scrollTo(0, 0); }
  function goMake(no) { const d = Cards.get(data, no); ui.tab = "make"; if (d) { chooseMake(d); ui.blouse = d.blouse; $("#mkNo").value = d.no; } render(); window.scrollTo(0, 0); focusFirstField(); }
  function goDash(no, mode) { ui.tab = "dash"; ui.sel = no ? Cards.normNo(no) : null; ui.mode = mode || "view"; ui.draft = null; render(); }

  const emptyDesigns = (where) => `<div class="empty-state"><b>No designs yet</b>Load your MAIN.xlsx once and every design from its Master sheet comes in${where ? `. ${where}` : ""}.<br><br><button type="button" class="btn btn-primary" data-go-import>Load MAIN.xlsx</button></div>`;

  // ---------------------------------------------------------------------------
  // Matching card
  // ---------------------------------------------------------------------------
  const focusFirstField = () => { const i = $("#mkFields input"); if (i) i.focus(); };
  const form = () => ({ no: ui.no, blouse: ui.blouse, vals: ui.vals, side: ui.side });
  /** The first typed head field (usually PARTY), for the toast and the print title. */
  const firstText = (m) => { const f = Cards.headFields(data.layout).find((x) => x.kind === "text" && (m.vals || {})[x.id]); return f ? m.vals[f.id].trim() : ""; };
  const typedFields = (lay) => lay.fields.filter((f) => ["text", "number", "date", "note"].includes(f.kind));

  /** Inputs for the fields the owner set up (Card fields). Built again only when the field list changes. */
  function renderFields(force) {
    const lay = data.layout;
    const key = JSON.stringify(lay);
    if (!force && key === ui.fieldsKey) return;
    ui.fieldsKey = key;
    for (const f of lay.fields) if (f.kind === "date" && !ui.vals[f.id]) ui.vals[f.id] = todayIso();
    const inp = (f) => {
      const v = esc(ui.vals[f.id] || "");
      if (f.kind === "date") return `<input class="input" id="mkF_${f.id}" data-fid="${f.id}" type="date" value="${v}">`;
      if (f.kind === "number") return `<input class="input" id="mkF_${f.id}" data-fid="${f.id}" inputmode="numeric" value="${v}">`;
      return `<input class="input" id="mkF_${f.id}" data-fid="${f.id}" maxlength="${f.kind === "note" ? 160 : 60}" value="${v}">`;
    };
    const tf = typedFields(lay);
    const auto = lay.fields.filter((f) => ["dno", "bobbin", "blank"].includes(f.kind)).map((f) => f.label);
    $("#mkFields").innerHTML = (tf.length ? `<div class="mk-frow">${tf.map((f) => `<div class="field${f.kind === "note" || f.kind === "text" && tf.filter((x) => x.kind !== "note").length % 2 ? " mk-wide" : ""}"><label class="field-label" for="mkF_${f.id}">${esc(f.label)}${f.kind === "note" ? ' <span class="opt">optional, empty prints as a box to fill by hand</span>' : ""}</label>${inp(f)}</div>`).join("")}</div>` : "")
      + `<p class="hint">${auto.length ? `${auto.map(esc).join(", ")}: filled by the app or left empty to write by hand. ` : ""}Change what the card asks for with <b>Change card fields</b>.</p>`;
    const sf = Cards.sideFields(lay);
    for (const f of sf) ui.side[f.id] = Array.from({ length: lay.sideRows }, (_, r) => (ui.side[f.id] || [])[r] || "");
    $("#mkSide").innerHTML = !sf.length ? "" : `
      <details class="mk-sidebox"${sf.some((f) => ui.side[f.id].some(Boolean)) ? " open" : ""}>
        <summary>Side table: ${sf.map((f) => esc(f.label)).join(", ")} <span class="opt">optional, empty lines print as boxes to fill by hand</span></summary>
        <div class="ed-scroll"><table class="mk-sidetable"><thead><tr><th>Line</th>${sf.map((f) => `<th>${esc(f.label)}</th>`).join("")}</tr></thead>
        <tbody>${Array.from({ length: lay.sideRows }, (_, r) => `<tr><th>${r + 1}</th>${sf.map((f) => `<td><input class="input" data-sid="${f.id}" data-r="${r}" value="${esc(ui.side[f.id][r])}" aria-label="${esc(f.label)} line ${r + 1}"></td>`).join("")}</tr>`).join("")}</tbody></table></div>
      </details>`;
  }
  const setSeg = () => $$("#ctMake .seg-btn").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.blouse === ui.blouse)));

  function renderMake() {
    renderFields();
    setSeg();
    const has = Object.keys(data.designs).length > 0;
    $("#mkNo").disabled = !has;
    if (!has) {
      $("#mkFound").innerHTML = `<div class="mk-empty"><b>No designs yet.</b> Load your MAIN.xlsx once and all designs come in. <button type="button" class="btn btn-primary" data-go-import>Load MAIN.xlsx</button></div>`;
      $("#mkWarn").innerHTML = "";
      $("#mkPreview").innerHTML = cardHTML(form());
      $("#mkPrevInfo").textContent = "";
      return;
    }
    renderFound();
    renderPreview();
  }

  function renderFound() {
    const typed = $("#mkNo").value.trim();
    const d = ui.no ? Cards.get(data, ui.no) : null;
    const box = $("#mkFound");
    $("#mkNo").classList.toggle("invalid", !!typed && !d && !Cards.search(data, typed).length);
    if (d) {
      const n = Cards.needleCount(d);
      box.innerHTML = `<div class="mk-ok"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg><span>Design <b>${esc(d.no)}</b> · ${plural(n, "needle")} · ${BL[d.blouse]} · Bobbin <b>${esc(d.bobbin || "not set")}</b></span><button type="button" class="quick-btn" data-edit="${esc(d.no)}">Change design</button></div>`;
    } else if (typed && !Cards.search(data, typed).length) {
      box.innerHTML = `<div class="mk-bad">Design <b>${esc(Cards.normNo(typed))}</b> is not in the list. <button type="button" class="quick-btn" data-add="${esc(typed)}">Add it</button></div>`;
    } else box.innerHTML = "";
    renderWarn();
  }

  function renderWarn() {
    const d = ui.no ? Cards.get(data, ui.no) : null;
    const w = [];
    if (d && ui.blouse === "Back" && !Cards.column(d, "b").length) w.push(`Design ${esc(d.no)} has no <b>Back Blouse</b> threads, so the blouse column will be empty. Choose Patta Blouse, or add the threads in Design dashboard.`);
    if (d && ui.blouse === "Patta" && !Cards.column(d, "pa").length) w.push(`Design ${esc(d.no)} has no <b>Patta Blouse</b> threads, so the blouse column will be empty.`);
    if (d && ui.blouse === "Allover" && !Cards.column(d, "p").length) w.push(`Design ${esc(d.no)} has no <b>Pallu / SKT</b> threads, so the Allover card will be empty.`);
    if (d && !d.bobbin) w.push("No bobbin colour for this design. The BOBIN box will be empty.");
    if (d && d.note) w.push(esc(d.note));
    $("#mkWarn").innerHTML = w.map((x) => `<p>${x}</p>`).join("");
  }

  let lastFill = "";
  /** The Note box follows the design's note until something is typed in it for this card. */
  function syncNote() {
    const f = Cards.noteField(data.layout), i = f && $("#mkF_" + f.id), d = ui.no ? Cards.get(data, ui.no) : null;
    if (i && ui.vals[f.id] === undefined) i.value = (d && d.remark) || "";
  }
  function renderPreview() {
    syncNote();
    const m = form();
    const box = $("#mkPreview");
    box.innerHTML = cardHTML(m);
    const d = ui.no ? Cards.get(data, ui.no) : null;
    // Needles "thread in" one by one only when the design or blouse changes, not on every key in Party.
    const key = d ? `${d.no}|${ui.blouse}` : "";
    if (key && key !== lastFill) {
      $$(".tc-n", box).forEach((tr, i) => tr.style.setProperty("--i", i));
      box.classList.remove("filling"); void box.offsetWidth; box.classList.add("filling");
    }
    lastFill = key;
    const steps = $$("#mkForm .mk-step");
    steps[0].classList.toggle("done", !!d);
    const need = data.layout.fields.filter((f) => f.kind === "text" || f.kind === "number");
    steps[1].classList.toggle("done", !!d && need.every((f) => (m.vals[f.id] || "").trim()));
    $("#mkPrevInfo").textContent = ui.fed ? "Showing your field changes, not saved yet" : d ? `${plural(Math.max(1, Cards.card(d, ui.blouse).count), "needle")} · prints on half an A4 page` : "Pick a design to fill the needles";
  }

  function showMatches() {
    const typed = $("#mkNo").value.trim();
    const list = $("#mkMatches");
    const res = typed ? Cards.search(data, typed, 8) : [];
    const exact = res.length && res[0].no === Cards.normNo(typed);
    if (!res.length || (exact && res.length === 1)) { list.hidden = true; list.innerHTML = ""; return; }
    list.innerHTML = res.map((d, i) => `<li role="option" id="mkOpt${i}" data-pick="${esc(d.no)}" aria-selected="${d.no === ui.no}"><b>${esc(d.no)}</b><span>${plural(Cards.needleCount(d), "needle")}${d.bobbin ? ` · ${esc(d.bobbin)}` : ""}</span></li>`).join("");
    list.hidden = false;
  }

  /** A design was chosen: the blouse switches to the design's own blouse. */
  function chooseMake(d) {
    const was = ui.no;
    ui.no = d ? d.no : "";
    if (d && d.no !== was) { ui.blouse = d.blouse; setSeg(); }
    // a note belongs to one card: another design starts with an empty one
    if (d && ui.noteFor && d.no !== ui.noteFor) { const f = Cards.noteField(data.layout), i = f && $("#mkF_" + f.id); if (f) delete ui.vals[f.id]; if (i) i.value = ""; }
    if (d) ui.noteFor = d.no;
  }

  function pick(no) {
    const d = Cards.get(data, no);
    chooseMake(d);
    if (d) $("#mkNo").value = d.no;
    $("#mkMatches").hidden = true;
    renderFound();
    renderPreview();
  }

  function onNoInput() {
    const typed = $("#mkNo").value.trim();
    const res = typed ? Cards.search(data, typed) : [];
    chooseMake(res.length && res[0].no === Cards.normNo(typed) ? res[0] : null);
    showMatches();
    renderFound();
    renderPreview();
  }

  function clearMake() {
    ui.no = ""; ui.vals = {}; ui.side = {}; ui.noteFor = "";
    $("#mkNo").value = "";
    renderFields(true);
    $("#mkMatches").hidden = true;
    renderMake();
    $("#mkNo").focus();
  }

  function doPrint(m) {
    const d = Cards.get(data, m.no);
    if (!d) {
      toast(m.no ? `Design ${m.no} is not in the list. Add it in Design dashboard first.` : "Type the design number first.", true);
      $("#mkNo").focus();
      return;
    }
    printCard({ ...m, no: d.no });
    const who = firstText(m);
    toast(`Card for design ${d.no}${who ? ` (${who})` : ""} sent to the printer.`);
  }

  // ---------------------------------------------------------------------------
  // Card fields editor: add, rename, delete and move what the matching card asks for and prints
  // ---------------------------------------------------------------------------
  const KIND_OPTS = ["text", "number", "date", "blank", "side", "note"];
  function openFields() {
    ui.fed = JSON.parse(JSON.stringify(data.layout));
    $("#mkForm").hidden = true;
    renderFed();
    renderPreview();
    $("#mkFed").scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
  function closeFields() {
    ui.fed = null;
    $("#mkFed").hidden = true; $("#mkFed").innerHTML = "";
    $("#mkForm").hidden = false;
    renderFields(true);
    renderPreview();
  }
  function readFed() {
    if (!ui.fed) return;
    $$("#feList .fe-row").forEach((li, i) => {
      const f = ui.fed.fields[i];
      f.label = $(".fe-label", li).value;
      const k = $(".fe-kind", li);
      if (k && !k.disabled) f.kind = k.value;
    });
    ui.fed.sideRows = $("#feRows").value;
  }
  const ICON = {
    up: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m18 15-6-6-6 6"/></svg>',
    down: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>',
  };
  function renderFed() {
    const f = ui.fed, box = $("#mkFed");
    const n = f.fields.length;
    const where = (k) => k === "side" ? "Side table" : k === "note" ? "Under the needles" : "Card head";
    box.hidden = false;
    box.innerHTML = `
      <div class="card-head"><h2>Card fields</h2><button type="button" class="icon-btn" data-fe-close aria-label="Close without saving">${X_ICON}</button></div>
      <div class="fe-body">
        <p class="hint">The matching card asks for these fields and prints them in this order. The preview shows your changes as you make them.</p>
        <ol class="fe-list" id="feList">
          ${f.fields.map((x, i) => {
            const fixed = Cards.FIXED.includes(x.kind);
            return `<li class="fe-row${fixed ? " fe-fixed" : ""}">
              <span class="fe-pos" aria-hidden="true">${i + 1}</span>
              <div class="fe-main">
                <input class="input fe-label" value="${esc(x.label)}" maxlength="30" aria-label="Field ${i + 1} name">
                ${fixed ? `<select class="input fe-kind" disabled aria-label="Field ${i + 1} kind"><option>${esc(Cards.KINDS[x.kind])}</option></select>`
                  : `<select class="input fe-kind" aria-label="Field ${i + 1} kind">${KIND_OPTS.map((k) => `<option value="${k}"${x.kind === k ? " selected" : ""}>${esc(Cards.KINDS[k])}</option>`).join("")}</select>`}
                <span class="fe-where">${where(x.kind)}${fixed ? " · always on the card" : ""}</span>
              </div>
              <div class="fe-acts">
                <button type="button" class="icon-btn" data-fe-up="${i}" aria-label="Move ${esc(x.label)} up"${i === 0 ? " disabled" : ""}>${ICON.up}</button>
                <button type="button" class="icon-btn" data-fe-down="${i}" aria-label="Move ${esc(x.label)} down"${i === n - 1 ? " disabled" : ""}>${ICON.down}</button>
                <button type="button" class="icon-btn fe-del" data-fe-del="${i}" aria-label="Delete ${esc(x.label)}"${fixed ? ' disabled title="Always on the card"' : ' title="Delete this field"'}>${X_ICON}</button>
              </div>
            </li>`;
          }).join("")}
        </ol>
        <button type="button" class="btn" id="feAdd"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/><path d="M12 5v14"/></svg>Add field</button>
        <div class="field fe-rows"><label class="field-label" for="feRows">Side table lines</label><input class="input" id="feRows" inputmode="numeric" value="${esc(f.sideRows)}"><span class="hint">The Excel card has 9.</span></div>
        <div class="ed-actions">
          <button type="button" class="btn btn-primary" id="feSave"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7"/><path d="M7 3v4a1 1 0 0 0 1 1h7"/></svg>Save card fields</button>
          <button type="button" class="btn" data-fe-close>Cancel</button>
          <button type="button" class="btn fe-reset" id="feReset">Back to the Excel card</button>
        </div>
      </div>`;
  }
  function saveFed() {
    readFed();
    const res = Cards.checkLayout(ui.fed);
    if (!res.ok) return toast(res.error, true);
    data.layout = res.layout;
    persist();
    toast(`Card fields saved: ${plural(res.layout.fields.length, "field")}. Every card prints this way from now on.`);
    closeFields();
  }


  // ---------------------------------------------------------------------------
  // Design dashboard: every design like the Master sheet, find, view, edit, add
  // ---------------------------------------------------------------------------
  // "To check" leaves out missing blouse threads: a design with only Pallu ---- SKT is allowed (owner, 22 Dec 2026).
  const toCheck = (d) => Cards.checks(d).filter((x) => !/^No (Back|Patta) Blouse threads$/.test(x));

  function dashRows() {
    const q = Cards.normNo($("#ddFind").value);
    const bob = $("#ddBobbin").value;
    return Cards.list(data).filter((d) => (!q || d.no.includes(q))
      && (!bob || d.bobbin === bob)
      && (ui.show === "all" || (ui.show === "check" ? toCheck(d).length : d.blouse === ui.show)));
  }

  function renderDash() {
    const all = Cards.list(data);
    const sum = Cards.summary(data);
    const nCheck = all.filter((d) => toCheck(d).length).length;
    $("#ddShow").innerHTML = [["all", "All", sum.designs], ["Patta", "Patta Blouse", sum.patta], ["Back", "Back Blouse", sum.back], ["Allover", "Allover", sum.allover], ["AlloverBlouse", "Allover Blouse", sum.alloverBlouse], ["check", "To check", nCheck]]
      .map(([k, label, n]) => `<button type="button" role="radio" class="dd-chip${k === "check" ? " dd-chip-check" : ""}" data-show="${k}" aria-checked="${ui.show === k}">${label} <b>${n}</b></button>`).join("");
    const bsel = $("#ddBobbin"), keep = bsel.value;
    bsel.innerHTML = `<option value="">All colours</option>` + Cards.bobbins(data).map((b) => `<option value="${esc(b)}">${esc(b)}</option>`).join("");
    bsel.value = Cards.bobbins(data).includes(keep) ? keep : "";
    // An exact design number opens that design.
    const q = Cards.normNo($("#ddFind").value);
    if (q !== ui.lastQ && q && !isDirty() && Cards.get(data, q)) { ui.sel = q; ui.mode = "edit"; ui.draft = null; }
    ui.lastQ = q;
    renderSheet();
    renderPanel();
  }

  function renderSheet() {
    const all = Cards.list(data);
    const box = $("#ddSheet");
    if (!all.length) { box.innerHTML = emptyDesigns("Then add new designs here"); return; }
    const shown = dashRows();
    if (!shown.length) { box.innerHTML = `<div class="empty-state"><b>No design matches</b>Clear the search or choose All.</div>`; return; }
    // Front Blouse, Sleeve 1, Sleeve 2 columns show only when a shown design is Allover Blouse or has them (owner, 19 Dec 2026)
    // Since 29 Dec 2026 (owner: "looks cluttered, expand") they are columns only when every shown design is Allover
    // Blouse; in a mixed list those few designs write them, with their names, across the two blouse columns.
    const abOnly = shown.every((d) => d.blouse === "AlloverBlouse");
    const AB = [["fb", "Front"], ["b", "Back"], ["s1", "Sleeve 1"], ["s2", "Sleeve 2"], ["ao", "Allover"]];
    const ex = abOnly ? [["fb", "Front Blouse"], ["s1", "Sleeve 1"], ["s2", "Sleeve 2"], ["ao", "Allover"]] : [];
    const blouse = (r, d) => (d.blouse === "AlloverBlouse" && !abOnly
      ? `<td class="ln ln-b dd-parts" colspan="2">${AB.filter(([k]) => r[k]).map(([k, l]) => `<span><small>${l}</small>${esc(r[k])}</span>`).join("")}</td>`
      : (abOnly ? "" : cell(r.pa, "pa", d)) + cell(r.b, "b", d));
    const off = (k, d) => d.blouse === "Allover" ? k !== "p"
      : d.blouse === "AlloverBlouse" ? k === "pa"
      : (k === "pa" && d.blouse === "Back") || (k === "b" && d.blouse === "Patta") || ["fb", "s1", "s2", "ao"].includes(k);
    const cell = (v, k, d) => `<td class="ln ln-${k}${off(k, d) ? " off" : ""}">${v ? esc(v) : ""}</td>`;
    box.innerHTML = `<div class="dd-count">${shown.length === all.length ? `${plural(all.length, "design")}, ${plural(Cards.summary(data).needles, "needle")}` : `${shown.length} of ${all.length} designs`}<span class="hint">Click a design to change it, copy it or make its card.</span></div>
      <div class="dd-scroll"><table class="dd-table">
        <colgroup><col class="dc-n"><col><col>${abOnly ? "" : "<col>"}<col>${ex.map(() => "<col>").join("")}</colgroup>
        <thead><tr><th>Needle</th><th class="ln ln-p">Pallu / SKT</th><th class="ln ln-c">C Pallu</th>${abOnly ? "" : `<th class="ln ln-pa">Patta Blouse</th>`}<th class="ln ln-b">Back Blouse</th>${ex.map(([k, l]) => `<th class="ln ln-${k}">${l}</th>`).join("")}</tr></thead>
        ${shown.map((d) => {
          const ch = toCheck(d);
          const q = d.qty;
          return `<tbody class="dd-block${ui.sel === d.no ? " sel" : ""}" data-open="${esc(d.no)}">
            <tr class="dd-band"><th colspan="${(abOnly ? 4 : 5) + ex.length}"><button type="button" class="dd-band-btn" data-open="${esc(d.no)}" aria-pressed="${ui.sel === d.no}">
              <span class="dd-no">${esc(d.no)}</span>
              <span class="dd-bl dd-bl-${d.blouse}">${BL[d.blouse]}</span>
              <span class="dd-bob">${d.bobbin ? `Bobbin <b>${esc(d.bobbin)}</b>` : '<span class="zero">No bobbin</span>'}</span>
              <span class="dd-q">C-PALLU <b>${q.cp}</b> BLOUSE <b>${esc(q.b)}</b> PALLU <b>${q.pallu}</b> SKT <b>${q.skt}</b></span>
              ${ch.length ? `<span class="ds-flag" title="${esc(ch.join(". "))}">${esc(shortCheck(ch[0]))}${ch.length > 1 ? ` +${ch.length - 1}` : ""}</span>` : ""}
            </button></th></tr>
            ${d.rows.map((r, i) => `<tr><th>${i + 1}</th>${cell(r.p, "p", d)}${cell(r.c, "c", d)}${blouse(r, d)}${ex.map(([k]) => cell(r[k], k, d)).join("")}</tr>`).join("")}
          </tbody>`;
        }).join("")}
      </table></div>`;
  }

  const shortCheck = (c) => /^Typed twice/.test(c) ? "Typed twice" : c.replace(/^No (Patta Blouse|Back Blouse|bobbin colour|threads entered).*/, (m, x) => `No ${x === "Patta Blouse" ? "Patta" : x === "Back Blouse" ? "Back" : x === "bobbin colour" ? "bobbin" : "threads"}`).replace(/^More than.*/, "Too many needles").replace(/^No Allover Blouse threads$/, "No blouse");

  function renderPanel() {
    const p = $("#ddPanel");
    const d = ui.sel ? Cards.get(data, ui.sel) : null;
    if (ui.mode !== "new" && !d) { ui.sel = null; ui.mode = "view"; ui.draft = null; p.hidden = true; p.innerHTML = ""; return; }
    p.hidden = false;
    // Owner, 6 Dec 2026: clicking a design opens it straight in the editor (no separate view + "Edit design" step).
    if (ui.mode === "view") { ui.mode = "edit"; ui.draft = null; }
    editPanel(p, d);
  }

  /** The editor keeps what is typed in ui.draft so switching the blouse never loses text. */
  function startDraft(d) {
    ui.draft = d
      ? { no: d.no, bobbin: d.bobbin, blouse: d.blouse, qty: { ...d.qty }, rows: d.rows.map((r) => ({ ...r })), remark: d.remark || "" }
      : { no: "", bobbin: "", remark: "", blouse: null, qty: { ...Cards.DEFAULT_QTY }, rows: Array.from({ length: 12 }, () => ({ p: "", c: "", pa: "", b: "", fb: "", s1: "", s2: "", ao: "" })) }; // new design opens with 12 needle lines (owner, 13 Dec 2026); empty lines are dropped on save
    ui.draftStart = draftKey(ui.draft);
  }
  /** The editor's values as text, ignoring extra spaces, to compare with how they started. */
  const draftKey = (f) => JSON.stringify({ no: String(f.no || "").trim(), bobbin: String(f.bobbin || "").trim(), remark: String(f.remark || "").trim(), blouse: f.blouse,
    qty: Object.fromEntries(Object.entries(f.qty).map(([k, v]) => [k, String(v ?? "").trim()])),
    rows: f.rows.map((r) => Cards.COLS.map((k) => String(r[k] || "").trim())) });
  /** True only when something in the editor was really changed (owner, 6 Dec 2026: no "leave?" question otherwise). */
  function isDirty() {
    if (ui.mode === "view" || !ui.draft) return false;
    readDraft();
    return draftKey(ui.draft) !== ui.draftStart;
  }
  /** Ask before throwing away changes. Returns false to stay. */
  const okToLeave = () => !isDirty() || confirm("You changed this design but did not save it. Leave without saving?");
  function readDraft() {
    if (!ui.draft || !$("#edNo")) return;
    ui.draft.no = $("#edNo").value;
    ui.draft.bobbin = $("#edBob").value;
    ui.draft.remark = $("#edRemark").value;
    for (const [k] of Cards.QTY) ui.draft.qty[k] = $(`#edQ_${k}`).value;
    $$("#edRows tr").forEach((tr, i) => { $$(".ed-in", tr).forEach((inp) => (ui.draft.rows[i][inp.dataset.k] = inp.value)); });
  }

  function editPanel(p, d) {
    if (!ui.draft) startDraft(ui.mode === "edit" ? d : null);
    ui.threads = Cards.threads(data); sugClose();
    const f = ui.draft, isNew = ui.mode === "new";
    const bk = f.blouse === "Back" ? "b" : "pa";
    // Every mode shows only the columns it prints (owner, 23 Dec 2026): no "(not printed)" or "(other)" columns.
    // Threads typed in other columns stay saved, just hidden; they come back when that mode is chosen again.
    // Allover Blouse (owner, 19 Dec 2026): Front Blouse · Back Blouse · Sleeve 1 · Sleeve 2 · Allover after C Pallu.
    const lanes = !f.blouse ? [["p", "Pallu / SKT"], ["c", "C Pallu"]]
      : f.blouse === "Allover" ? [["p", "Pallu / SKT"]]
      : f.blouse === "AlloverBlouse" ? [["p", "Pallu / SKT"], ["c", "C Pallu"]].concat(Cards.AB_COLS.map(([k, l]) => [k, l]))
      : [["p", "Pallu / SKT"], ["c", "C Pallu"], [bk, BL[f.blouse]]];
    const row = (r, i) => `<tr><th>${i + 1}</th>${lanes.map(([k, l]) => `<td><input class="input ed-in" data-k="${k}" autocomplete="off" aria-autocomplete="list" aria-controls="thSug" aria-expanded="false" value="${esc(r[k])}" aria-label="Needle ${i + 1} ${esc(l)}"></td>`).join("")}<td><button type="button" class="icon-btn" data-delrow="${i}" aria-label="Delete needle ${i + 1}" title="Delete this needle">${X_ICON}</button></td></tr>`;
    p.innerHTML = `
      <div class="dd-ph"><div><span class="nv-label">${isNew ? "Add" : "Edit"}</span><h2>${isNew ? "New design" : `Design ${esc(d.no)}`}</h2></div><button type="button" class="icon-btn" data-close aria-label="Close without saving">${X_ICON}</button></div>
      <div class="dd-pb dd-edit">
        <fieldset class="dd-step"><legend><span>1</span>Design</legend>
          <div class="mk-row">
            <div class="field"><label class="field-label" for="edNo">Design number</label><input class="input" id="edNo" value="${esc(f.no)}" placeholder="e.g. 3116"></div>
            <div class="field"><label class="field-label" for="edBob">Bobbin colour</label>${bobField("edBob", f.bobbin, Cards.bobbinChoices(data))}</div>
          </div>
        </fieldset>
        <fieldset class="dd-step"><legend><span>2</span>Blouse</legend>
          <div class="seg dd-bseg" role="radiogroup" aria-label="Blouse">
            ${Cards.BLOUSES.map((b) => `<button type="button" role="radio" class="seg-btn" data-edblouse="${b}" aria-checked="${f.blouse === b}">${BL[b]}</button>`).join("")}
          </div>
          ${f.blouse ? (f.blouse === "Allover" ? `<p class="hint">Allover: the card prints only <b>Pallu / SKT</b>: no C Pallu, no blouse column and no counts.</p>` : f.blouse === "AlloverBlouse" ? `<p class="hint">Allover Blouse: the card prints <b>Front Blouse, Back Blouse, Sleeve 1, Sleeve 2, Allover</b> after C Pallu.</p>` : "") : `<p class="hint">Choose the blouse this design is made with. Its thread column comes next to C Pallu. Allover prints only Pallu / SKT.</p>`}
        </fieldset>
        <fieldset class="dd-step"${f.blouse === "Allover" ? " hidden" : ""}><legend><span>3</span>Counts on the card</legend>
          <div class="dd-qin">${Cards.QTY.map(([k, label]) => `<div class="field"><label class="field-label" for="edQ_${k}">${label}</label><input class="input" id="edQ_${k}" inputmode="text" maxlength="${k === "b" ? 12 : 6}" style="text-transform:uppercase" value="${esc(f.qty[k])}"></div>`).join("")}</div>
          <p class="hint">Printed at the top of the card. Usually C-PALLU 1, BLOUSE 1, PALLU 8, SKT 12. BLOUSE can also be a word, like ALLOVER. Type <b>X</b> when a part is not worked: it is left off the card.</p>
        </fieldset>
        <fieldset class="dd-step"><legend><span>${f.blouse === "Allover" ? 3 : 4}</span>Threads, one line per needle</legend>
          ${f.blouse ? `<div class="ed-scroll"><table class="ed-table dd-ed${lanes.length > 4 ? " dd-ed-wide" : ""}" style="--lanes:${lanes.length}"><thead><tr><th>Needle</th>${lanes.map(([k, l]) => `<th class="ln ln-${k}">${esc(l)}</th>`).join("")}<th><span class="sr-only">Delete</span></th></tr></thead>
            <tbody id="edRows">${f.rows.map(row).join("")}</tbody></table></div>
            <button type="button" class="btn" id="edAdd"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/><path d="M12 5v14"/></svg>Add needle</button>
            <p class="hint">Top to bottom. Each box: pick a thread used before, or type a new one. Leave a box empty if that part has fewer needles.</p>`
          : `<p class="hint dd-wait">Choose the blouse first.</p>`}
        </fieldset>
        <fieldset class="dd-step"><legend><span>${f.blouse === "Allover" ? 4 : 5}</span>Note</legend>
          <div class="field"><label class="sr-only" for="edRemark">Note</label><input class="input" id="edRemark" maxlength="${Cards.MAX_REMARK}" autocomplete="off" value="${esc(f.remark)}" placeholder="Optional"></div>
          <p class="hint">Printed in the NOTE box of every card of this design. Leave it empty to write by hand.</p>
        </fieldset>
        <div class="ed-actions">
          <button type="button" class="btn btn-primary" id="edSave"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7"/><path d="M7 3v4a1 1 0 0 0 1 1h7"/></svg>${isNew ? "Add design" : "Save changes"}</button>
          <button type="button" class="btn" data-close>${isNew ? "Cancel" : "Close"}</button>
          ${isNew ? "" : `<span class="ed-more">
            <button type="button" class="btn" data-makecard="${esc(d.no)}"><svg viewBox="0 0 24 24" aria-hidden="true"><rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M12 11h4"/><path d="M12 16h4"/><path d="M8 11h.01"/><path d="M8 16h.01"/></svg>Matching card</button>
            <button type="button" class="btn" id="edCopy"><svg viewBox="0 0 24 24" aria-hidden="true"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>Copy as new design</button>
            <button type="button" class="btn btn-danger" id="edDelete"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 11v6"/><path d="M14 11v6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>Delete</button>
          </span>`}
        </div>
      </div>`;
  }

  /**
   * Arrow keys between the boxes of a form, by where the boxes are on screen (owner, 6 Dec 2026):
   * Up / Down = the box above / below (nearest row, then the closest column); Left / Right = the next box in the
   * same row, when the cursor is at the start / end of the text or the whole text is selected. Up / Down are left to a thread list
   * while the typed text is still a part of a thread name (so a suggestion can be picked with the arrows).
   */
  // ---- Thread suggestions under a needle box (owner, 6 Dec 2026: own list, best match first) ----
  const sug = { input: null, items: [], i: -1 };
  /** "48D ROYAL" with the typed text in bold. */
  function sugLabel(t, q) {
    const i = t.toUpperCase().indexOf(q.toUpperCase());
    return i < 0 || !q ? esc(t) : `${esc(t.slice(0, i))}<mark>${esc(t.slice(i, i + q.length))}</mark>${esc(t.slice(i + q.length))}`;
  }
  function sugPaint() {
    $$("#thSug li").forEach((li, k) => li.classList.toggle("active", k === sug.i));
    if (sug.input) { if (sug.i >= 0) sug.input.setAttribute("aria-activedescendant", "thSug" + sug.i); else sug.input.removeAttribute("aria-activedescendant"); }
    const a = $("#thSug li.active"); if (a) a.scrollIntoView({ block: "nearest" });
  }
  function sugOpen(input) {
    const q = input.value.trim();
    const items = q ? Cards.rankThreads(ui.threads || Cards.threads(data), q, 40) : [];
    if (!items.length || (items.length === 1 && items[0].toUpperCase() === q.toUpperCase())) return sugClose();
    sug.input = input; sug.items = items; sug.i = -1;
    const ul = $("#thSug");
    ul.innerHTML = items.map((t, k) => `<li role="option" id="thSug${k}" data-k="${k}">${sugLabel(t, q)}</li>`).join("");
    const r = input.getBoundingClientRect();
    ul.style.left = `${Math.round(r.left)}px`; ul.style.top = `${Math.round(r.bottom + 2)}px`; ul.style.minWidth = `${Math.round(Math.max(r.width, 220))}px`;
    ul.hidden = false; input.setAttribute("aria-expanded", "true");
    sugPaint();
  }
  function sugClose() {
    const ul = $("#thSug"); if (ul) { ul.hidden = true; ul.innerHTML = ""; }
    if (sug.input) { sug.input.setAttribute("aria-expanded", "false"); sug.input.removeAttribute("aria-activedescendant"); }
    sug.input = null; sug.items = []; sug.i = -1;
  }
  function sugPick(k) { const inp = sug.input, t = sug.items[k]; if (!inp || t == null) return; inp.value = t; sugClose(); inp.focus(); inp.setSelectionRange(t.length, t.length); }
  /** Keys while the list is open. Returns true when the key was used by the list. */
  function sugKey(e) {
    const ul = $("#thSug");
    if (!ul || ul.hidden || e.target !== sug.input) return false;
    const n = sug.items.length;
    if (e.key === "ArrowDown") { e.preventDefault(); sug.i = Math.min(n - 1, sug.i + 1); sugPaint(); return true; }
    if (e.key === "ArrowUp") {
      if (sug.i < 0) { sugClose(); return false; } // nothing chosen in the list: move up a box
      e.preventDefault(); sug.i -= 1; sugPaint(); return true;
    }
    if (e.key === "Enter") { e.preventDefault(); if (sug.i >= 0) sugPick(sug.i); else sugClose(); return true; }
    if (e.key === "Tab") { if (sug.i >= 0) { const t = sug.items[sug.i]; sug.input.value = t; } sugClose(); return true; }
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); sugClose(); return true; }
    return false;
  }

  function arrowMove(e, sel) {
    const k = e.key, el = e.target;
    if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(k) || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (!(el instanceof HTMLInputElement) || !el.matches(sel)) return;
    const v = el.value, len = v.length, all = len > 0 && el.selectionStart === 0 && el.selectionEnd === len; // just arrived: whole text selected
    if (k === "ArrowLeft" && !all && !(el.selectionStart === 0 && el.selectionEnd === 0)) return;
    if (k === "ArrowRight" && !all && !(el.selectionStart === len && el.selectionEnd === len)) return;
    if ((k === "ArrowUp" || k === "ArrowDown") && el.list && v.trim()) {
      const t = v.trim().toLowerCase(), opts = [...el.list.options].map((o) => o.value.toLowerCase());
      if (!opts.includes(t) && opts.some((o) => o.includes(t))) return; // the thread list is showing suggestions
    }
    const r0 = el.getBoundingClientRect(), cx = r0.left + r0.width / 2, cy = r0.top + r0.height / 2, half = r0.height / 2;
    let best = null, bd = Infinity;
    for (const x of $$(sel)) {
      if (x === el || x.disabled || !x.offsetParent) continue;
      const r = x.getBoundingClientRect(), dx = r.left + r.width / 2 - cx, dy = r.top + r.height / 2 - cy;
      let d = Infinity;
      if (k === "ArrowDown" && dy > half) d = dy * 1000 + Math.abs(dx);
      else if (k === "ArrowUp" && dy < -half) d = -dy * 1000 + Math.abs(dx);
      else if (k === "ArrowRight" && Math.abs(dy) < half && dx > 0) d = dx;
      else if (k === "ArrowLeft" && Math.abs(dy) < half && dx < 0) d = -dx;
      if (d < bd) { bd = d; best = x; }
    }
    if (!best) return;
    e.preventDefault();
    best.focus();
    best.select();
  }
  function openDesign(no) {
    ui.sel = Cards.normNo(no); ui.mode = "edit"; ui.draft = null;
    renderSheet(); renderPanel();
    if (window.matchMedia("(max-width: 1100px)").matches) $("#ddPanel").scrollIntoView({ behavior: "smooth", block: "start" });
  }
  function openNew(no) {
    ui.mode = "new"; ui.sel = null; startDraft(null);
    if (no) { ui.draft.no = no; ui.draftStart = draftKey(ui.draft); }
    renderSheet(); renderPanel();
    $("#ddPanel").scrollIntoView({ behavior: "smooth", block: "nearest" });
    $(no ? "#edBob" : "#edNo").focus();
  }
  function openEdit() { ui.mode = "edit"; ui.draft = null; renderPanel(); $("#edNo").focus(); }
  const closePanel = () => { ui.sel = null; ui.mode = "view"; ui.draft = null; $("#ddPanel").hidden = true; renderSheet(); };

  function saveEditor() {
    readDraft();
    const f = ui.draft;
    const res = Cards.saveDesign(data, ui.mode === "new" ? null : ui.sel, f);
    if (!res.ok) return toast(res.error, true);
    const from = ui.mode === "edit" && ui.sel !== res.design.no ? ui.sel : null;
    if (from && ui.no === from) ui.no = res.design.no;
    const added = ui.mode === "new";
    persist();
    ui.sel = res.design.no; ui.mode = "edit"; ui.draft = null; // stay on the saved design, ready for the next change
    const q = Cards.normNo($("#ddFind").value);
    if (q && !res.design.no.includes(q)) { $("#ddFind").value = ""; ui.lastQ = ""; } // keep the saved design in sight
    $("#ctDesigns").textContent = Object.keys(data.designs).length;
    renderDash();
    const blk = $(`#ddSheet tbody[data-open="${CSS.escape(res.design.no)}"]`);
    if (blk) blk.scrollIntoView({ block: "nearest" });
    // Owner, 19 Dec 2026: no text left selected (amber) after saving; keep the cursor on Save changes.
    const sel = window.getSelection && window.getSelection(); if (sel) sel.removeAllRanges();
    $$("#ddPanel textarea, #ddPanel input").forEach((x) => { try { x.setSelectionRange(x.value.length, x.value.length); } catch (_) {} });
    const sv = $("#edSave"); if (sv) sv.focus({ preventScroll: true });
    toast(`Design ${res.design.no} ${added ? "added" : "saved"}: ${plural(Cards.needleCount(res.design), "needle")}, ${BL[res.design.blouse]}.`);
  }

  // Import MAIN.xlsx
  async function importFile(file) {
    let wb;
    try { wb = window.XLSX.read(await file.arrayBuffer(), { type: "array" }); }
    catch (e) { return toast("That file could not be opened. Choose the MAIN.xlsx Excel file.", true); }
    const p = Cards.parseMain(wb, window.XLSX);
    if (!p.ok) return toast(p.error, true);
    const have = Object.keys(data.designs).length;
    if (have && !confirm(`Replace the ${have} designs in the app with the ${p.stats.designs} designs in ${file.name}?\n\nDesigns you added or changed in the app will be replaced.`)) return;
    Cards.applyImport(data, p, file.name);
    persist();
    ui.sel = null; ui.mode = "view"; ui.draft = null; ui.tab = "dash";
    const s = p.stats;
    const lines = [
      `<b>${s.designs} designs</b> loaded from ${esc(file.name)} (${s.threadRows} thread lines). Each design got the usual card counts C-PALLU 1, BLOUSE 1, PALLU 8, SKT 12; change them per design.`,
      s.noBack.length ? `${s.noBack.length} designs have no Back Blouse threads, so they are set to Patta Blouse.` : "",
      s.duplicates.length ? s.duplicates.map((x) => `Design ${esc(x.no)} is in the Excel twice (rows ${x.rows.join(" and ")}). Both kept, as the Excel card shows them. Please check it.`).join(" ") : "",
      s.noBobbin.length ? `${s.noBobbin.length} designs have no bobbin colour: ${s.noBobbin.slice(0, 8).map(esc).join(", ")}${s.noBobbin.length > 8 ? "…" : ""}.` : "",
      s.textNos.length ? `Design numbers with letters: ${s.textNos.map(esc).join(", ")}. Type them with the letters.` : "",
      s.spaces ? `${s.spaces} cells had extra spaces. Removed.` : "",
    ].filter(Boolean);
    render();
    const box = $("#dsResult");
    box.innerHTML = `<div class="ds-result-in"><div>${lines.map((l) => `<p>${l}</p>`).join("")}</div><button type="button" class="btn" data-hide-result>OK</button></div>`;
    box.hidden = false;
    toast(`${s.designs} designs loaded.`);
  }

  // ---------------------------------------------------------------------------
  // Events (bound once, on first render)
  // ---------------------------------------------------------------------------
  function bind() {
    if (ui.bound) return;
    ui.bound = true;


    // Matching card
    $("#mkNo").addEventListener("input", onNoInput);
    $("#mkNo").addEventListener("keydown", (e) => {
      const list = $("#mkMatches");
      const opts = $$("li", list);
      if (e.key === "Enter") {
        e.preventDefault();
        const typed = $("#mkNo").value.trim();
        if (!list.hidden && opts.length) {
          const cur = opts.find((o) => o.classList.contains("active")) || opts[0];
          pick(cur.dataset.pick);
        } else if (ui.no) focusFirstField();
        else if (typed) renderFound();
        return;
      }
      if ((e.key === "ArrowDown" || e.key === "ArrowUp") && !list.hidden && opts.length) {
        e.preventDefault();
        const i = opts.findIndex((o) => o.classList.contains("active"));
        const j = e.key === "ArrowDown" ? Math.min(opts.length - 1, i + 1) : Math.max(0, i - 1);
        opts.forEach((o, k) => o.classList.toggle("active", k === j));
        $("#mkNo").setAttribute("aria-activedescendant", opts[j].id);
      }
      if (e.key === "Escape") list.hidden = true;
    });
    $("#mkNo").addEventListener("blur", () => setTimeout(() => ($("#mkMatches").hidden = true), 150));
    $("#mkMatches").addEventListener("mousedown", (e) => { const li = e.target.closest("[data-pick]"); if (li) { e.preventDefault(); pick(li.dataset.pick); } });
    $$("#ctMake .seg-btn").forEach((b) => b.addEventListener("click", () => {
      ui.blouse = b.dataset.blouse; setSeg();
      renderWarn(); renderPreview();
    }));
    $("#mkFields").addEventListener("input", (e) => { const i = e.target.closest("[data-fid]"); if (i) { ui.vals[i.dataset.fid] = i.value; renderPreview(); } });
    $("#mkSide").addEventListener("input", (e) => { const i = e.target.closest("[data-sid]"); if (i) { ui.side[i.dataset.sid][Number(i.dataset.r)] = i.value; renderPreview(); } });
    $("#mkFieldsBtn").addEventListener("click", () => (ui.fed ? closeFields() : openFields()));
    $("#mkFed").addEventListener("input", () => { readFed(); renderPreview(); });
    $("#mkFed").addEventListener("change", (e) => { if (e.target.closest(".fe-kind")) { readFed(); renderFed(); renderPreview(); } });
    $("#mkFed").addEventListener("click", (e) => {
      const btn = (a) => e.target.closest(`[${a}]`);
      if (btn("data-fe-close")) return closeFields();
      const mv = btn("data-fe-up") || btn("data-fe-down");
      if (mv) {
        readFed();
        const i = Number(mv.getAttribute(mv.hasAttribute("data-fe-up") ? "data-fe-up" : "data-fe-down")), j = mv.hasAttribute("data-fe-up") ? i - 1 : i + 1;
        const L = ui.fed.fields; [L[i], L[j]] = [L[j], L[i]];
        renderFed(); renderPreview();
        const again = $(`#feList [${mv.hasAttribute("data-fe-up") ? "data-fe-up" : "data-fe-down"}="${j}"]`);
        if (again && !again.disabled) again.focus();
        return;
      }
      const del = btn("data-fe-del");
      if (del) { readFed(); ui.fed.fields.splice(Number(del.dataset.feDel), 1); renderFed(); return renderPreview(); }
      if (e.target.closest("#feAdd")) {
        readFed();
        ui.fed.fields.push({ id: "", label: "", kind: "text" });
        renderFed(); renderPreview();
        const last = $$("#feList .fe-label").pop(); if (last) last.focus();
        return;
      }
      if (e.target.closest("#feReset")) { ui.fed = Cards.defaultLayout(); renderFed(); return renderPreview(); }
      if (e.target.closest("#feSave")) return saveFed();
    });
    $("#mkForm").addEventListener("submit", (e) => { e.preventDefault(); doPrint(form()); });
    $("#mkClear").addEventListener("click", clearMake);

    // Design dashboard
    $("#ddFind").addEventListener("input", () => { if (!isDirty()) renderDash(); else renderSheet(); });
    $("#ddFind").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); const r = dashRows(); if (r.length && (r[0].no === ui.sel || okToLeave())) openDesign(r[0].no); } });
    $("#ddBobbin").addEventListener("change", renderSheet);
    $("#ddShow").addEventListener("click", (e) => { const c = e.target.closest("[data-show]"); if (c) { ui.show = c.dataset.show; $$("#ddShow [data-show]").forEach((x) => x.setAttribute("aria-checked", String(x === c))); renderSheet(); } });
    $("#dsNew").addEventListener("click", () => { if (okToLeave()) openNew(""); });
    $("#dsImport").addEventListener("click", () => { $("#dsFile").value = ""; $("#dsFile").click(); });
    $("#dsFile").addEventListener("change", (e) => { const f = e.target.files && e.target.files[0]; if (f) importFile(f); });
    $("#ddSheet").addEventListener("click", (e) => {
      if (e.target.closest("[data-go-import]")) return;
      const b = e.target.closest("[data-open]");
      if (!b) return;
      if (b.dataset.open === ui.sel && ui.mode === "edit") return; // already open
      if (!okToLeave()) return;
      openDesign(b.dataset.open);
    });
    // Arrow keys move between the editor boxes like a spreadsheet (owner, 6 Dec 2026).
    $("#ddPanel").addEventListener("keydown", (e) => { if (ui.mode !== "view" && !sugKey(e)) arrowMove(e, "#ddPanel .dd-edit input.input"); });
    // Thread suggestions: open while typing in a needle box; click to pick; close when leaving the box or scrolling the page.
    document.body.insertAdjacentHTML("beforeend", '<ul class="th-sug" id="thSug" role="listbox" aria-label="Threads used before" hidden></ul>');
    $("#ddPanel").addEventListener("input", (e) => { if (e.target.matches(".ed-in")) sugOpen(e.target); });
    $("#ddPanel").addEventListener("focusout", (e) => { if (e.target === sug.input) setTimeout(() => { if (document.activeElement !== sug.input) sugClose(); }, 120); });
    $("#thSug").addEventListener("mousedown", (e) => { const li = e.target.closest("li[data-k]"); e.preventDefault(); if (li) sugPick(Number(li.dataset.k)); });
    window.addEventListener("scroll", (e) => { if (e.target !== $("#thSug") && !$("#thSug").hidden) sugClose(); }, true);
    window.addEventListener("resize", () => sugClose());
    $("#ddPanel").addEventListener("click", (e) => {
      if (e.target.closest("[data-close]")) { if (okToLeave()) closePanel(); return; }
      const eb = e.target.closest("[data-edblouse]");
      if (eb) { readDraft(); ui.draft.blouse = eb.dataset.edblouse; renderPanel(); const first = $("#edRows .ed-in[data-k='p']"); if (first) first.focus(); return; }
      const del = e.target.closest("[data-delrow]");
      if (del) { readDraft(); ui.draft.rows.splice(Number(del.dataset.delrow), 1); if (!ui.draft.rows.length) ui.draft.rows.push({ p: "", c: "", pa: "", b: "" }); return renderPanel(); }
      if (e.target.closest("#edAdd")) {
        readDraft();
        if (ui.draft.rows.length >= Cards.MAX_NEEDLES) return toast(`A card has ${Cards.MAX_NEEDLES} needles at most.`, true);
        ui.draft.rows.push({ p: "", c: "", pa: "", b: "" });
        renderPanel();
        const ins = $$("#edRows tr:last-child .ed-in"); if (ins[0]) ins[0].focus();
        return;
      }
      if (e.target.closest("#edSave")) return saveEditor();
      if (e.target.closest("#edCopy")) {
        if (isDirty()) return toast("Save your changes first, then copy.", true);
        const to = prompt(`Copy design ${ui.sel} as a new design.\n\nNew design number:`);
        if (to === null) return;
        const from = ui.sel;
        const res = Cards.copyDesign(data, from, to);
        if (!res.ok) return toast(res.error, true);
        persist(); ui.sel = res.design.no; ui.mode = "edit"; ui.draft = null; renderDash();
        return toast(`Design ${res.design.no} made from ${from}. Change what is different and save.`);
      }
      if (e.target.closest("#edDelete")) {
        if (!confirm(`Delete design ${ui.sel} and its threads?\n\nThis cannot be undone.`)) return;
        const no = ui.sel;
        Cards.deleteDesign(data, no); persist();
        if (ui.no === no) ui.no = "";
        ui.sel = null; render();
        return toast(`Design ${no} deleted.`);
      }
    });
    $("#dsResult").addEventListener("click", (e) => { if (e.target.closest("[data-hide-result]")) $("#dsResult").hidden = true; });

    // Links shared by the two views
    $("#page-cards").addEventListener("click", (e) => {
      if (e.target.closest("[data-go-import]")) { ui.tab = "dash"; render(); $("#dsFile").value = ""; $("#dsFile").click(); return; }
      const mk = e.target.closest("[data-makecard]");
      if (mk) { if (ui.tab === "dash" && !okToLeave()) return; return goMake(mk.dataset.makecard); }
      const ds = e.target.closest("[data-dash]");
      if (ds) return goDash(ds.dataset.dash);
      const ed = e.target.closest("[data-edit]");
      if (ed) return goDash(ed.dataset.edit, "edit");
      const add = e.target.closest("[data-add]");
      if (add) { ui.tab = "dash"; render(); return openNew(Cards.normNo(add.dataset.add)); }
    });

    // Another browser tab changed the designs
    window.addEventListener("storage", (e) => { if (e.key === Cards.KEY && !$("#page-cards").hidden && !isDirty()) { ui.draft = null; render(); } });
  }

  /** For Download backup / Restore backup. */
  function backupData() { return Cards.load(); }
  function restoreData(d) { data = Cards.ensureShape(JSON.parse(JSON.stringify(d))); persist(); }

  // ---- Bobbin colour drop-down (owner, 19 Dec 2026: a drop-down list, not buttons) ----
  // Opens on click or when the box gets focus; typing filters it; Up / Down + Enter picks; a new colour can still be typed.
  // The list sits inside the box's own wrapper, so it also shows inside the Lot update dialog.
  function bobField(id, value, choices) {
    return `<div class="bob-combo"><input class="input" id="${id}" value="${esc(value || "")}" placeholder="Pick or type" autocomplete="off" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="${id}List">`
      + `<button type="button" class="bob-arrow" tabindex="-1" aria-label="Show bobbin colours"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button>`
      + `<ul class="bob-list" id="${id}List" role="listbox" aria-label="Bobbin colours" hidden data-choices="${esc(JSON.stringify(choices || []))}"></ul></div>`;
  }
  const bob = { input: null, items: [], i: -1 };
  function bobOpen(input, all) {
    const box = input.closest(".bob-combo"), ul = box && box.querySelector(".bob-list");
    if (!ul) return;
    let list = []; try { list = JSON.parse(ul.dataset.choices || "[]"); } catch (e) { list = []; }
    const q = input.value.trim().toUpperCase();
    const items = all || !q || list.includes(q) ? list : list.filter((b) => b.includes(q));
    bob.input = input; bob.items = items; bob.i = items.indexOf(q);
    ul.innerHTML = items.length ? items.map((b, k) => `<li role="option" id="${input.id}Opt${k}" data-k="${k}">${esc(b)}</li>`).join("") : `<li class="bob-none">New colour: it is kept as you typed it</li>`;
    ul.hidden = false; input.setAttribute("aria-expanded", "true");
    bobPaint();
  }
  function bobPaint() {
    if (!bob.input) return;
    const ul = bob.input.closest(".bob-combo").querySelector(".bob-list");
    [...ul.querySelectorAll("li[data-k]")].forEach((li, k) => li.classList.toggle("active", k === bob.i));
    if (bob.i >= 0) bob.input.setAttribute("aria-activedescendant", `${bob.input.id}Opt${bob.i}`); else bob.input.removeAttribute("aria-activedescendant");
    const a = ul.querySelector("li.active"); if (a) a.scrollIntoView({ block: "nearest" });
  }
  function bobClose() {
    if (!bob.input) return;
    const box = bob.input.closest(".bob-combo"), ul = box && box.querySelector(".bob-list");
    if (ul) { ul.hidden = true; ul.innerHTML = ""; }
    bob.input.setAttribute("aria-expanded", "false"); bob.input.removeAttribute("aria-activedescendant");
    bob.input = null; bob.items = []; bob.i = -1;
  }
  function bobPick(k) {
    const inp = bob.input, t = bob.items[k];
    if (!inp || t == null) return;
    inp.value = t; bobClose();
    inp.dispatchEvent(new Event("input", { bubbles: true })); inp.dispatchEvent(new Event("change", { bubbles: true }));
  }
  const isBob = (el) => el instanceof HTMLInputElement && !!el.closest(".bob-combo");
  document.addEventListener("focusin", (e) => { if (isBob(e.target) && bob.input !== e.target) bobOpen(e.target, true); });
  document.addEventListener("focusout", (e) => { if (isBob(e.target)) setTimeout(() => { if (bob.input && document.activeElement !== bob.input) bobClose(); }, 120); });
  document.addEventListener("input", (e) => { if (isBob(e.target) && e.isTrusted) bobOpen(e.target, false); });
  document.addEventListener("mousedown", (e) => {
    const li = e.target.closest(".bob-list li[data-k]");
    if (li) { e.preventDefault(); bobPick(Number(li.dataset.k)); return; }
    if (e.target.closest(".bob-list")) { e.preventDefault(); return; }
    const arrow = e.target.closest(".bob-arrow");
    if (arrow) { e.preventDefault(); const inp = arrow.parentElement.querySelector("input"); if (bob.input === inp) bobClose(); else { inp.focus(); bobOpen(inp, true); } }
  });
  document.addEventListener("click", (e) => { if (isBob(e.target) && !bob.input) bobOpen(e.target, true); });
  // Keys run first (capture), so the arrow keys of the form and Enter / Esc of a dialog do not take them.
  document.addEventListener("keydown", (e) => {
    if (!isBob(e.target)) return;
    const open = bob.input === e.target, n = bob.items.length;
    if (e.key === "ArrowDown") { e.preventDefault(); e.stopPropagation(); if (!open) bobOpen(e.target, true); else if (n) { bob.i = Math.min(n - 1, bob.i + 1); bobPaint(); } return; }
    if (!open) return;
    if (e.key === "ArrowUp") { e.preventDefault(); e.stopPropagation(); if (bob.i <= 0) bobClose(); else { bob.i -= 1; bobPaint(); } return; }
    if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); if (bob.i >= 0) bobPick(bob.i); else bobClose(); return; }
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); bobClose(); return; }
    if (e.key === "Tab") { if (bob.i >= 0 && bob.items[bob.i] !== e.target.value.trim().toUpperCase()) bobPick(bob.i); else bobClose(); }
  }, true);

  window.CardsUI = {
    bobField,
    /** Open one design in the Design dashboard (from Find, js/search-ui.js). */
    openDesign: (no) => { data = Cards.load(); goDash(no, "view"); },
    tab: () => ui.tab,
    /** Open a view from the sidebar link (#cards/make, #cards/dash). Old #cards/needles links open the Matching card. */
    show(t) { ui.tab = TAB_HEAD[t] ? t : t === "needles" ? "make" : ui.tab; render(); }, render, backupData, restoreData, cardHTML: (m) => { data = Cards.load(); return cardHTML(m); }, printRowHeight, fitRowHeight: (m, rh) => { data = Cards.load(); return fitRowHeight(m, rh); },
    /** Print one card from Lot update (owner, 13 Dec 2026): m = { no, blouse, vals, side, design? }. */
    printCard: (m) => { data = Cards.load(); printCard(m); } };
})();
