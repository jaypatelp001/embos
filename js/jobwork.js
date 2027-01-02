/**
 * EmbOS — Jobwork bills (owner, 19 Dec 2026). The five "Jobwork 2026-27" Excel books in the app.
 * Full analysis: JOBWORK_EXCEL_ANALYSIS.md.
 *
 * One bill line = one delivery of one design, billed to the party (sale), plus the purchase for the same pieces:
 *   { id, co, month, date, party, from, dno, product, bill, eb, plain, short, work, rate, rateText,
 *     costs: [{ kind, worker, challan, plain, short, work, rate, rateText, paid, note }], note, src }
 *   co      — the company that bills: ST, SI, SA, MC, VF
 *   month   — "yyyy-mm" the line belongs to (the book's month sheet; for a new line the month of its date)
 *   from    — the "(ST)" suffix of the Excel party name: the company the lot came in under ("" = same company)
 *   bill    — the company's bill number; eb — the second "-A" bill series (E.B.No / Excel B.No)
 *   plain / short — pieces sent back without work / short or damaged: never charged, never paid
 *   work × rate = the sale amount. rateText keeps a rate typed as parts ("350+725"). amt = an amount typed by
 *             hand that is not work × rate (a discount, or a lump sum with no rate, as in some Excel rows); else absent.
 *   costs   — kind: saroski (stone setting, own-machine companies), fitting (cut work / stitching), job (outside
 *             embroidery, the lot's khata), cutwork (stitching / cut work), stone (stone, outsourced companies).
 *             Each cost amount = its own work × rate (the work starts as the sale work). paid = "pa"/"paid" written
 *             after the worker name in the Excel: kept in the data, not shown (owner, 25 Dec 2026: no payments).
 *   dels, made — the deliveries of Lot update this line is the bill of (js/lotbill.js, owner 2 Jan 2027); else absent
 *   src     — "xl" for lines read from an Excel book (an import of the same book and month replaces them).
 * Owner decisions (owner said "figure it out like an expert", 19 Dec 2026):
 *   no GST (the books have none); all months of a book are imported.
 * Owner, 25 Dec 2026: Jobwork shows only sale and purchase, like the books. Margin and "Workers to pay"
 * (paid / still to pay) were removed.
 * One list for all 5 companies, saved apart from Production, Lot update and Thread cards.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Jobwork = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const KEY = "embos.jobwork.v1";
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const COS = ["ST", "SI", "SA", "MC", "VF"];
  const CO_NAME = { ST: "Shiv Trends", SI: "Shiv Impex", SA: "Shiv Art", MC: "Maa Chehar", VF: "Veer Fashion" };
  const OWN = ["ST", "SI", "SA"]; // own machines; MC and VF give the embroidery to outside jobworkers
  const KINDS = ["job", "cutwork", "stone", "saroski", "fitting"];
  const KIND_NAME = { job: "Job work", cutwork: "Cut work", stone: "Stone", saroski: "Saroski", fitting: "Fitting" };
  const KIND_WORKER = { job: "Jobworker", cutwork: "Cut work by", stone: "Stone by", saroski: "Saroski by", fitting: "Fitting by" };
  /** Cost lines a new bill line starts with, by company. */
  const DEFAULT_KINDS = { ST: ["saroski"], SI: ["saroski"], SA: ["saroski"], MC: ["job", "cutwork", "stone"], VF: ["job", "cutwork", "stone"] };
  const MAX_TEXT = 80, MAX_NOTE = 300, MAX_PCS = 100000, MAX_RATE = 1000000, MAX_COSTS = 8;

  const clean = (v) => String(v ?? "").replace(/\s+/g, " ").trim();
  const up = (v) => clean(v).toUpperCase();
  const isIso = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s + "T00:00:00Z")) && new Date(s + "T00:00:00Z").toISOString().slice(0, 10) === s;
  const isMonth = (s) => /^\d{4}-(0[1-9]|1[0-2])$/.test(String(s || ""));
  const r2 = (n) => Math.round(n * 100) / 100;
  /** "None" is written many ways in the books: empty, 0, -, X. */
  const none = (v) => { const t = up(v); return t === "" || t === "0" || /^[-–X.]+$/.test(t); };
  /** An amount typed by hand: a number ≥ 0, or null when there is none. */
  const amtOf = (v) => { if (v === null || v === undefined || clean(v) === "") return null; const n = Number(clean(v).replace(/[₹,\s]/g, "")); return Number.isFinite(n) && n >= 0 && n <= 1e9 ? r2(n) : null; };
  const pcs = (v) => { const n = Number(clean(v) || 0); return Number.isFinite(n) && n >= 0 && n <= MAX_PCS ? Math.round(n) : 0; };

  // ---------------------------------------------------------------------------
  // Names (the books spell the same name many ways)
  // ---------------------------------------------------------------------------
  const PARTY_ALIAS = { "INDIAN EMBRODERY": "INDIAN EMBROIDERY", "INDIAN EMBRODARY": "INDIAN EMBROIDERY", "RACHIT FASHION PRIVATE LIMITED": "RACHIT FASHION PVT LTD" };
  const WORKER_ALIAS = { "MANSI F": "MANSI F STUDIO", "NAVNEET": "NAVNIT", "KODAL": "KHODAL", "MUK": "MUKESH", "MUKESH BHAI": "MUKESH", "JAIPAL": "JAYPAL" };
  /** "Rachit Fashion(ST)" → { party: "RACHIT FASHION", from: "ST" }. */
  function splitParty(v) {
    let t = up(v), from = "";
    const m = /\s*\((ST|SI|SA|MC|VF)\)\s*$/.exec(t);
    if (m) { from = m[1]; t = t.slice(0, m.index).trim(); }
    t = t.replace(/\bPRIVATE LIMITED\b/, "PVT LTD").replace(/\bPVT\.? ?LTD\.?$/, "PVT LTD");
    return { party: PARTY_ALIAS[t] || t, from };
  }
  /** "Kalpesh pa" → { worker: "KALPESH", paid: true }; "MANSI (Cloth)" → { worker: "MANSI", note: "Cloth" }. */
  function splitWorker(v) {
    let t = clean(v), note = "", paid = false;
    const br = /\s*\(([^)]*)\)\s*$/.exec(t);
    if (br) { note = clean(br[1]); t = t.slice(0, br.index); }
    if (/\s+(paid|pa)\.?$/i.test(t)) { paid = true; t = t.replace(/\s+(paid|pa)\.?$/i, ""); }
    t = up(t).replace(/^CUT\s+/, "");
    if (none(t)) t = "";
    return { worker: WORKER_ALIAS[t] || t, paid, note };
  }
  /** A rate as typed: 1075, "1075", "350+725" (kept as parts) or "10.5". Returns { rate, rateText } or null. */
  function parseRate(v) {
    if (typeof v === "number") return Number.isFinite(v) && v >= 0 && v <= MAX_RATE ? { rate: r2(v), rateText: "" } : null;
    const t = clean(v).replace(/^=/, "").replace(/[₹,\s]/g, "");
    if (t === "") return { rate: 0, rateText: "" };
    if (!/^\d+(\.\d+)?(\+\d+(\.\d+)?)*$/.test(t)) return null;
    const parts = t.split("+").map(Number), rate = r2(parts.reduce((s, n) => s + n, 0));
    return rate <= MAX_RATE ? { rate, rateText: parts.length > 1 ? parts.join(" + ") : "" } : null;
  }

  // ---------------------------------------------------------------------------
  // Shape, load, save
  // ---------------------------------------------------------------------------
  function empty() { return { v: 1, seq: 0, lines: [], imports: [] }; }
  function costShape(c) {
    const kind = KINDS.includes(c && c.kind) ? c.kind : "job";
    const rt = parseRate(c && (c.rateText || c.rate)) || { rate: 0, rateText: "" };
    const o = { kind, worker: up(c && c.worker).slice(0, MAX_TEXT), challan: up(c && c.challan).slice(0, MAX_TEXT),
      plain: pcs(c && c.plain), short: pcs(c && c.short), work: pcs(c && c.work), rate: rt.rate, rateText: rt.rateText,
      paid: !!(c && c.paid), note: clean(c && c.note).slice(0, MAX_NOTE) };
    const a = amtOf(c && c.amt);
    if (a !== null && Math.abs(a - r2(o.work * o.rate)) > 0.005) o.amt = a;
    return o;
  }
  function lineShape(l) {
    const rt = parseRate(l.rateText || l.rate) || { rate: 0, rateText: "" };
    const date = isIso(l.date) ? l.date : "";
    const o = {
      id: String(l.id || ""), co: COS.includes(l.co) ? l.co : "ST", month: isMonth(l.month) ? l.month : date.slice(0, 7),
      date, party: up(l.party).slice(0, MAX_TEXT), from: COS.includes(l.from) ? l.from : "", dno: up(l.dno).slice(0, MAX_TEXT),
      product: up(l.product).slice(0, MAX_TEXT), bill: up(l.bill).slice(0, MAX_TEXT), eb: up(l.eb).slice(0, MAX_TEXT),
      plain: pcs(l.plain), short: pcs(l.short), work: pcs(l.work), rate: rt.rate, rateText: rt.rateText,
      costs: (Array.isArray(l.costs) ? l.costs : []).slice(0, MAX_COSTS).map(costShape),
      note: clean(l.note).slice(0, MAX_NOTE), src: l.src === "xl" ? "xl" : "",
    };
    const a = amtOf(l.amt);
    if (a !== null && Math.abs(a - r2(o.work * o.rate)) > 0.005) o.amt = a;
    const dels = (Array.isArray(l.dels) ? l.dels : []).filter((k) => typeof k === "string" && k);
    if (dels.length) { o.dels = dels; if (l.made) o.made = true; }
    return o;
  }
  function ensureShape(d) {
    const out = d && typeof d === "object" ? d : empty();
    out.lines = (Array.isArray(out.lines) ? out.lines : []).filter((l) => l && typeof l === "object").map(lineShape);
    out.imports = Array.isArray(out.imports) ? out.imports.slice(-50) : [];
    let seq = Number(out.seq) || 0;
    for (const l of out.lines) { const n = Number(String(l.id).replace(/^J/, "")); if (n > seq) seq = n; }
    for (const l of out.lines) if (!l.id) l.id = "J" + ++seq;
    out.seq = seq;
    out.v = 1;
    return out;
  }
  function load(storage) {
    const s = storage || (typeof localStorage !== "undefined" ? localStorage : null);
    try { return ensureShape(s ? JSON.parse(s.getItem(KEY) || "null") : null); } catch (e) { return empty(); }
  }
  function save(d, storage) {
    const s = storage || (typeof localStorage !== "undefined" ? localStorage : null);
    try { s.setItem(KEY, JSON.stringify(d)); return true; } catch (e) { return false; }
  }

  // ---------------------------------------------------------------------------
  // Money
  // ---------------------------------------------------------------------------
  const saleAmt = (l) => (typeof l.amt === "number" ? l.amt : r2(l.work * l.rate));
  const costAmt = (c) => (typeof c.amt === "number" ? c.amt : r2(c.work * c.rate));
  const costsAmt = (l) => r2(l.costs.reduce((s, c) => s + costAmt(c), 0));
  const billText = (l) => l.bill || l.eb || "";

  // ---------------------------------------------------------------------------
  // Add, change, delete
  // ---------------------------------------------------------------------------
  const fail = (field, error) => ({ ok: false, field, error });
  /** Check a bill line typed in the form. Returns { ok, line } or { ok: false, field, error }. */
  function checkLine(src) {
    const s = src || {};
    if (!COS.includes(s.co)) return fail("co", "Choose the company that bills: ST, SI, SA, MC or VF.");
    if (!isIso(clean(s.date))) return fail("date", "Delivery date: type day, month, year, like 281226.");
    const { party, from } = splitParty(s.party);
    if (!party) return fail("party", "Type the party name.");
    if (party.length > MAX_TEXT) return fail("party", `Party name is too long (${MAX_TEXT} letters at most).`);
    if (!clean(s.dno)) return fail("dno", "Type the design number.");
    for (const k of ["plain", "short", "work"]) {
      const t = clean(s[k]);
      if (t !== "" && !(/^\d+$/.test(t) && Number(t) <= MAX_PCS)) return fail(k, `${k === "work" ? "Work" : k === "plain" ? "Plain" : "Short"}: whole pieces only, like 56.`);
    }
    if (!pcs(s.work) && !pcs(s.plain) && !pcs(s.short)) return fail("work", "Type the pieces: Work (billed), Plain or Short.");
    const rt = parseRate(s.rate);
    if (!rt) return fail("rate", "Rate: a number like 1880, or parts like 350+725.");
    const amt = amtOf(s.amount);
    if (clean(s.amount) !== "" && amt === null) return fail("amount", "Amount: a number in rupees, or leave it empty for Work × Rate.");
    if (pcs(s.work) && !rt.rate && amt === null) return fail("rate", "Type the rate for each worked piece.");
    const costs = [];
    for (const [i, c] of (Array.isArray(s.costs) ? s.costs : []).entries()) {
      const w = splitWorker(c.worker);
      const crt = parseRate(c.rate);
      const used = w.worker || clean(c.rate) || clean(c.challan);
      if (!used) continue; // an empty cost row is left out
      if (!KINDS.includes(c.kind)) return fail(`cost${i}`, "Choose what the cost is for.");
      if (!crt) return fail(`cost${i}`, `${KIND_NAME[c.kind]}: rate is a number like 850, or parts like 391+18.`);
      const camt = amtOf(c.amount);
      if (clean(c.amount) !== "" && camt === null) return fail(`cost${i}`, `${KIND_NAME[c.kind]}: amount is a number in rupees, or empty for Work × Rate.`);
      if (!w.worker) return fail(`cost${i}`, `${KIND_NAME[c.kind]}: type who did the work.`);
      for (const k of ["plain", "short", "work"]) {
        const t = clean(c[k]);
        if (t !== "" && !(/^\d+$/.test(t) && Number(t) <= MAX_PCS)) return fail(`cost${i}`, `${KIND_NAME[c.kind]}: whole pieces only.`);
      }
      costs.push({ kind: c.kind, worker: w.worker, challan: c.challan, plain: clean(c.plain) === "" ? s.plain : c.plain, short: clean(c.short) === "" ? s.short : c.short,
        work: clean(c.work) === "" ? s.work : c.work, rate: crt.rateText ? crt.rateText.replace(/ /g, "") : crt.rate, amt: camt, paid: !!c.paid || w.paid, note: clean(c.note) || w.note });
    }
    if (costs.length > MAX_COSTS) return fail("costs", `${MAX_COSTS} cost lines at most.`);
    const line = lineShape({ id: s.id, co: s.co, month: clean(s.date).slice(0, 7), date: clean(s.date), party, from: COS.includes(s.from) ? s.from : from,
      dno: s.dno, product: s.product, bill: s.bill, eb: s.eb, plain: s.plain, short: s.short, work: s.work, rate: rt.rateText ? rt.rateText.replace(/ /g, "") : rt.rate,
      amt, costs, note: s.note, src: s.src });
    return { ok: true, line };
  }
  /** Add (no id) or change (id) one bill line. A changed Excel line keeps its book month. */
  function saveLine(d, src) {
    const r = checkLine(src);
    if (!r.ok) return r;
    const line = r.line;
    if (src.id) {
      const i = d.lines.findIndex((x) => x.id === src.id);
      if (i < 0) return fail("", "That bill line is no longer in the list.");
      const old = d.lines[i];
      if (old.src === "xl" && old.month && old.date.slice(0, 7) === line.date.slice(0, 7)) line.month = old.month;
      line.src = old.src;
      line.id = old.id;
      if (old.dels) { line.dels = old.dels; if (old.made) line.made = true; } // its delivery in Lot update
      d.lines[i] = line;
    } else {
      line.id = "J" + ++d.seq;
      line.src = "";
      d.lines.push(line);
    }
    return { ok: true, line };
  }
  function removeLine(d, id) {
    const i = d.lines.findIndex((x) => x.id === id);
    if (i < 0) return false;
    d.lines.splice(i, 1);
    return true;
  }
  /** Next bill number of a company: one above the highest plain number used this financial year (Apr–Mar). */
  function nextBill(d, co, iso) {
    const fy = fyOf(String(iso || "").slice(0, 7));
    let max = 0;
    for (const l of d.lines) if (l.co === co && fyOf(l.month) === fy && /^\d+$/.test(l.bill)) max = Math.max(max, Number(l.bill));
    return String(max + 1);
  }
  /** Financial year of a month: "2026-11" → 2026 (Apr 2026 – Mar 2027). */
  function fyOf(ym) { if (!isMonth(ym)) return 0; const [y, m] = ym.split("-").map(Number); return m >= 4 ? y : y - 1; }

  // ---------------------------------------------------------------------------
  // Sheet view (owner, 22 Dec 2026: "just like the original Jobwork books"): one company and month laid out as
  // the Excel blocks, edited one cell at a time like Machine sheets. A row may be half typed (no checks across
  // fields); each cell is checked on its own. Cost pieces follow the sale pieces, as the Excel copy formulas do,
  // unless they were typed differently.
  // ---------------------------------------------------------------------------
  const SALE_FIELDS = ["party", "dno", "product", "date", "bill", "eb", "plain", "short", "work", "rate"];
  const COST_FIELDS = ["worker", "challan", "plain", "short", "work", "rate"];
  /** Rows of one company's month sheet, in the order they were added (an imported book keeps its Excel order). */
  function sheetLines(d, co, month) {
    const seqOf = (l) => Number(String(l.id).replace(/^J/, "")) || 0;
    return d.lines.filter((l) => l.co === co && l.month === month).sort((a, b) => seqOf(a) - seqOf(b));
  }
  /** Cost kinds shown as blocks: the company's usual ones, then any other kind used that month. */
  function sheetKinds(d, co, month) {
    const out = (DEFAULT_KINDS[co] || []).slice();
    for (const l of sheetLines(d, co, month)) for (const c of l.costs) if (!out.includes(c.kind)) out.push(c.kind);
    return KINDS.filter((k) => out.includes(k)).sort((a, b) => out.indexOf(a) - out.indexOf(b));
  }
  /** A new empty row at the bottom of a month sheet. */
  function addRow(d, co, month) {
    if (!COS.includes(co) || !isMonth(month)) return null;
    const l = lineShape({ id: "J" + ++d.seq, co, month, costs: [] });
    d.lines.push(l);
    return l;
  }
  /** How Jobwork writes a date: DD-MM-YY, "28-12-26". */
  const dmy = (iso) => (isIso(iso) ? `${iso.slice(8)}-${iso.slice(5, 7)}-${iso.slice(2, 4)}` : "");
  /** A date typed by hand, DDMMYY (owner, 28 Dec 2026): "051126", "05-11-26", "05/11/2026", "0511", "5" (day of the sheet month). "" = none. */
  function parseDay(v, month) {
    const t = clean(v);
    if (!t) return "";
    if (isIso(t)) return t;
    const [y0, m0] = isMonth(month) ? month.split("-").map(Number) : [new Date().getFullYear(), new Date().getMonth() + 1];
    const m = /^(\d{2})(\d{2})(\d{2}|\d{4})?$/.exec(t) || /^(\d{1,2})(?:[-/. ](\d{1,2})(?:[-/. ](\d{2}|\d{4}))?)?$/.exec(t);
    if (!m) return null;
    const dd = Number(m[1]), mm = m[2] ? Number(m[2]) : m0, yy = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : y0;
    const iso = `${yy}-${String(mm).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;
    return isIso(iso) ? iso : null;
  }
  /** The text a cell editor starts with (what was typed, not the formatted value). */
  function cellText(l, field) {
    const [a, b] = field.includes(".") ? field.split(".") : [null, field];
    const src = a ? l.costs.find((c) => c.kind === a) : l;
    if (!src) return "";
    if (b === "party") return l.party + (l.from ? ` (${l.from})` : "");
    if (b === "rate") return src.rateText ? src.rateText.replace(/ /g, "") : src.rate ? String(src.rate) : "";
    if (b === "date") return dmy(src.date);
    if (["plain", "short", "work"].includes(b)) return src[b] ? String(src[b]) : "";
    return String(src[b] ?? "");
  }
  /**
   * Change one cell. field = a sale field ("party", "work", …) or "kind.field" for a cost block ("job.worker",
   * "stone.rate", …). A cost line is made when its first cell is typed and removed when it is left empty.
   * Returns { ok, line } or { ok: false, error }.
   */
  function setCell(d, id, field, value) {
    const i = d.lines.findIndex((x) => x.id === id);
    if (i < 0) return fail(field, "That row is no longer in the sheet.");
    const l = JSON.parse(JSON.stringify(d.lines[i]));
    const v = clean(value);
    const wholeOk = (t) => t === "" || (/^\d+$/.test(t) && Number(t) <= MAX_PCS);
    const [kind, f] = field.includes(".") ? field.split(".") : [null, field];
    if (!kind) {
      if (!SALE_FIELDS.includes(f)) return fail(field, "This cell is copied from another block; change it there.");
      if (f === "party") { const p = splitParty(v); if (p.party.length > MAX_TEXT) return fail(f, `Party name is too long (${MAX_TEXT} letters at most).`); l.party = p.party; l.from = p.from; }
      else if (f === "date") { const iso = parseDay(v, l.month); if (iso === null) return fail(f, "Date: type day, month, year, like 281226. Only the day (28) also works."); l.date = iso; }
      else if (["plain", "short", "work"].includes(f)) {
        if (!wholeOk(v)) return fail(f, "Whole pieces only, like 56.");
        const old = l[f], nw = pcs(v);
        for (const c of l.costs) if (c[f] === old) { c[f] = nw; delete c.amt; } // cost pieces follow the sale, like the Excel copies
        l[f] = nw; delete l.amt;
      } else if (f === "rate") { const rt = parseRate(v); if (!rt) return fail(f, "Rate: a number like 1880, or parts like 350+725."); l.rate = rt.rateText ? rt.rateText.replace(/ /g, "") : rt.rate; l.rateText = ""; delete l.amt; }
      else { if (v.length > MAX_TEXT) return fail(f, `Too long (${MAX_TEXT} letters at most).`); l[f] = (f === "bill" || f === "eb") && none(v) ? "" : v; }
    } else {
      if (!KINDS.includes(kind) || !COST_FIELDS.includes(f)) return fail(field, "This cell is copied from another block; change it there.");
      let c = l.costs.find((x) => x.kind === kind);
      if (!c) {
        if (!v) return { ok: true, line: d.lines[i] };
        if (l.costs.length >= MAX_COSTS) return fail(field, `${MAX_COSTS} cost blocks at most on one row.`);
        c = { kind, worker: "", challan: "", plain: l.plain, short: l.short, work: l.work, rate: 0, paid: false, note: "" };
        l.costs.push(c);
      }
      if (f === "worker") { const w = splitWorker(v); if (w.worker.length > MAX_TEXT) return fail(f, `Name is too long (${MAX_TEXT} letters at most).`); c.worker = w.worker; if (w.paid) c.paid = true; if (w.note) c.note = w.note; }
      else if (f === "challan") { if (v.length > MAX_TEXT) return fail(f, `Too long (${MAX_TEXT} letters at most).`); c.challan = none(v) ? "" : v; }
      else if (f === "rate") { const rt = parseRate(v); if (!rt) return fail(f, "Rate: a number like 850, or parts like 391+18."); c.rate = rt.rateText ? rt.rateText.replace(/ /g, "") : rt.rate; c.rateText = ""; delete c.amt; }
      else { if (!wholeOk(v)) return fail(f, "Whole pieces only, like 56."); c[f] = pcs(v); delete c.amt; }
      if (!c.worker && !c.challan && !Number(parseRate(c.rate) ? parseRate(c.rate).rate : 0)) l.costs = l.costs.filter((x) => x !== c);
    }
    d.lines[i] = lineShape(l);
    return { ok: true, line: d.lines[i] };
  }

  // ---------------------------------------------------------------------------
  // Lists, filters, totals
  // ---------------------------------------------------------------------------
  /** Names used so far: party, product, dno, or worker (optionally of one cost kind), A to Z. */
  function names(d, what, kind) {
    const set = new Set();
    for (const l of d.lines) {
      if (what === "worker") { for (const c of l.costs) if (c.worker && (!kind || c.kind === kind)) set.add(c.worker); }
      else if (l[what]) set.add(l[what]);
    }
    return [...set].sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
  }
  function months(d) { return [...new Set(d.lines.map((l) => l.month).filter(Boolean))].sort().reverse(); }
  /** Filter: { co, month, q, party }. Newest first. */
  function filter(d, f) {
    const o = f || {}, q = up(o.q);
    return d.lines.filter((l) => (!o.co || l.co === o.co) && (!o.month || l.month === o.month) && (!o.party || l.party === o.party)
      && (!q || [l.party, l.dno, l.product, l.bill, l.eb, l.note, ...l.costs.map((c) => c.worker + " " + c.challan)].join(" | ").includes(q)))
      .sort((a, b) => (b.date || "").localeCompare(a.date || "") || b.co.localeCompare(a.co) || (Number(b.bill) || 0) - (Number(a.bill) || 0) || (b.id > a.id ? 1 : -1));
  }
  /** Totals of a list of lines: pieces, sale, each purchase kind, all purchase (cost). pick(cost) = which purchase counts (default all). */
  function totals(list, pick) {
    const t = { lines: list.length, plain: 0, short: 0, work: 0, sale: 0, cost: 0, byKind: {} };
    for (const k of KINDS) t.byKind[k] = { work: 0, amount: 0 };
    for (const l of list) {
      t.plain += l.plain; t.short += l.short; t.work += l.work; t.sale += saleAmt(l);
      for (const c of l.costs) { if (pick && !pick(c)) continue; t.byKind[c.kind].work += c.work; t.byKind[c.kind].amount += costAmt(c); t.cost += costAmt(c); }
    }
    t.sale = r2(t.sale); t.cost = r2(t.cost);
    for (const k of KINDS) t.byKind[k].amount = r2(t.byKind[k].amount);
    return t;
  }
  /** One company's month: totals, and one row per party (pieces, sale, purchase), biggest sale first. */
  function monthSheet(d, co, month) {
    const list = d.lines.filter((l) => (!co || l.co === co) && l.month === month);
    const by = new Map();
    for (const l of list) { if (!by.has(l.party)) by.set(l.party, []); by.get(l.party).push(l); }
    const parties = [...by.entries()].map(([party, ls]) => ({ party, ...totals(ls) })).sort((a, b) => b.sale - a.sale || a.party.localeCompare(b.party));
    const companies = COS.map((c) => ({ co: c, ...totals(list.filter((l) => l.co === c)) })).filter((x) => x.lines);
    return { co, month, total: totals(list), parties, companies, lines: list.slice().sort((a, b) => (a.date || "").localeCompare(b.date || "") || (Number(a.bill) || 0) - (Number(b.bill) || 0)) };
  }
  /**
   * The Jobwork Dashboard (owner, 25 Dec 2026): one financial year (Apr–Mar), all months or one, one company or all.
   * More filters (owner: "what other filter I need"): f = { party, kind, worker }.
   *   party  — only that party's bill lines (sale and purchase of those lines).
   *   kind / worker — purchase counts only that kind of work and / or that jobworker; the lines (and their sale)
   *             are the bills that had such work. So "MANSI" shows what was given to Mansi and the sale of those bills.
   * Returns totals, one row per month of the year, per company, per party and per jobworker (biggest first).
   */
  function yearSheet(d, co, fy, month, f) {
    const o = f || {}, kind = KINDS.includes(o.kind) ? o.kind : "", worker = up(o.worker), party = up(o.party);
    const pick = kind || worker ? (c) => (!kind || c.kind === kind) && (!worker || c.worker === worker) : null;
    const keep = (l) => (!co || l.co === co) && fyOf(l.month) === fy && (!party || l.party === party) && (!pick || l.costs.some(pick));
    const inYear = d.lines.filter(keep);
    const list = month ? inYear.filter((l) => l.month === month) : inYear;
    const tot = (ls) => totals(ls, pick);
    const group = (ls, key) => { const by = new Map(); for (const l of ls) { const k = key(l); if (!by.has(k)) by.set(k, []); by.get(k).push(l); } return by; };
    const parties = [...group(list, (l) => l.party).entries()].map(([p, ls]) => ({ party: p, ...tot(ls) })).sort((a, b) => b.sale - a.sale || a.party.localeCompare(b.party));
    const companies = COS.map((c) => ({ co: c, ...tot(list.filter((l) => l.co === c)) })).filter((x) => x.lines);
    const months = [...group(inYear, (l) => l.month).entries()].map(([m, ls]) => ({ month: m, ...tot(ls) })).sort((a, b) => a.month.localeCompare(b.month));
    const wk = new Map();
    for (const l of list) for (const c of l.costs) {
      if (!c.worker || (pick && !pick(c))) continue;
      if (!wk.has(c.worker)) wk.set(c.worker, { worker: c.worker, amount: 0, work: 0, lines: 0, kinds: new Set() });
      const w = wk.get(c.worker); w.amount = r2(w.amount + costAmt(c)); w.work += c.work; w.lines++; w.kinds.add(c.kind);
    }
    const workers = [...wk.values()].map((w) => ({ ...w, kinds: KINDS.filter((k) => w.kinds.has(k)) })).sort((a, b) => b.amount - a.amount || a.worker.localeCompare(b.worker));
    const seq = (l) => Number(String(l.id).replace(/^J/, "")) || 0;
    const lines = list.slice().sort((a, b) => (a.date || a.month || "").localeCompare(b.date || b.month || "") || seq(a) - seq(b)); // ledger order: oldest first
    return { co, fy, month: month || "", party, kind, worker, total: tot(list), parties, companies, months, workers, lines };
  }
  /** Choices for the Dashboard filters in one year (and company): parties, jobworkers and kinds used, A to Z. */
  function yearChoices(d, co, fy) {
    const ls = d.lines.filter((l) => (!co || l.co === co) && fyOf(l.month) === fy);
    const parties = new Set(), workers = new Set(), kinds = new Set();
    for (const l of ls) { if (l.party) parties.add(l.party); for (const c of l.costs) { kinds.add(c.kind); if (c.worker) workers.add(c.worker); } }
    const az = (x) => [...x].sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
    return { parties: az(parties), workers: az(workers), kinds: KINDS.filter((k) => kinds.has(k)) };
  }
  /**
   * Rate of a lot (owner, 25 Dec 2026: "the Jobwork rate column in Lot update"). The rate belongs to party + design
   * (92% of party + design pairs in the real books have one rate; design alone only 61%). Party names are written
   * differently in the two books ("ROMSHAY" in Lot update, "ROMSHAY FABRICS" in Jobwork), so a party matches when the
   * names are equal, when one starts with the other, or when the first word is the same and only one such party
   * billed that design. Unclear = no rate. The latest bill wins; the company that did the work is preferred.
   * rateIndex(d) builds the lookup once; rateFor(party, dno, company) → { rate, rateText, party, co, date, bill,
   * rates, lines } or null.
   */
  // Lot update party name → the Jobwork name (owner, 25 Dec 2026: "Jobwork names are the original; match only, keep
  // names"). Used only to find a lot's rate: Lot update keeps showing its own names and nothing saved changes.
  // Names not listed are matched as before (same name, or a Jobwork name that starts with it).
  const PARTY_MATCH = {
    "ROMSHAY": "ROMSHAY FABRICS", "RACHIT": "RACHIT FASHION", "INDIAN": "INDIAN EMBROIDERY", "SAI DESIGNER": "SAI DESIGNER CREATIVE",
    "RATNARAJ": "RATNARAJ CREATION", "RATANRAJ": "RATNARAJ CREATION", "RK": "R.K.TEXTILE", "APARNA": "APARNA CREATION", "SHANKH": "SHANKH DESIGNER",
    "KANVI": "KANVI FASHION", "VRATI": "VRATI ART", "RAJLAXMI": "RAJLAXMI PRINTS", "RAJ LAXMI": "RAJLAXMI PRINTS",
    "RAJLAXMI( APARNA)": "RAJLAXMI PRINTS", "RAJLAXMI (APARNA)": "RAJLAXMI PRINTS", "NEELKAMAL": "NEELKAMAL FASHION",
    "DEEPMALA": "DEEPMALA FASHION", "JAY JAY": "JAYJAY TRENDZ PVT LTD", "JAY JAY TRENDS": "JAYJAY TRENDZ PVT LTD",
    "JAY JAY TENDS": "JAYJAY TRENDZ PVT LTD", "MANAN": "MANAN FASHION", "SHREEKALA": "SHREE KALA", "AABHAR": "AABHAR VASTRAM",
    "ABHAR": "AABHAR VASTRAM", "VANDANA": "VANDANA SAREES", "KANUSRII (KOL)": "KANUSRII DESIGNS PVT LTD", "KANUSRII": "KANUSRII DESIGNS PVT LTD",
    "VEENA": "VEENA EXPORTS", "VEENA SILK": "VEENA EXPORTS", "LOVE KUSH": "LOVE KUSH SAREE CENTRE", "VRIDDHI": "VRIDDHI FASHION",
    "MD CREATION": "M D CREATION", "VAR VADHU": "VAR VADHU DESIGNERS", "VARVADHU": "VAR VADHU DESIGNERS", "MEERA": "MEERA DESIGNER",
    "R K TEXTILE": "R.K.TEXTILE", "MAHAVIR": "MAHAVIR SILK SAREES", "KUNTAL": "KUNTAL ANTIQUE ART", "GAYATRI": "GAYATRI ENTERPRISE",
    "SHRESHTH": "SHRESHTH DESIGNER", "GOROJI": "SHREE GORAJI FASHIONS", "SUBH KANYADAN": "SUBHKANYADAAN WEAVES PVT LTD",
    "KANYADAN": "SUBHKANYADAAN WEAVES PVT LTD", "SALONI": "SHALONI CREATION", "SAHJANAND": "SHRI SAHAJANAND CREATION",
    "MAHADEV": "MAHADEV LIFESTYLE", "PARVATI": "PARVATI FABRICS", "GIRIRAJ": "GIRIRAJ FASHION", "LACCHU": "LACCHU FASHION",
  };
  const LOT_CO = { "SHIV TRENDS": "ST", "SHIV IMPEX": "SI", "SHIV ART": "SA", "MAA CHEHAR": "MC", "VEER FASHION": "VF" };
  /** The company code of a lot's company: "MAA CHEHAR" or "MC" → "MC"; anything else → "". */
  const coOf = (v) => LOT_CO[up(v)] || (COS.includes(up(v)) ? up(v) : "");
  const nameKey = (v) => up(v).replace(/\bPVT\.?\s*LTD\.?|\bPRIVATE\s+LIMITED\b|\bLTD\.?(?=\s|$)/g, " ").replace(/[^A-Z0-9]/g, "");
  const firstWord = (v) => up(v).replace(/[^A-Z0-9 ]/g, " ").trim().split(/\s+/)[0] || "";
  /** One key per company for any spelling of it (also used by Find, js/search.js). */
  const partyKey = (party) => nameKey(PARTY_MATCH[up(party)] || party);
  function rateIndex(d) {
    const byD = new Map();
    for (const l of d.lines) {
      if (!l.dno || !(l.rate > 0)) continue;
      const k = up(l.dno);
      if (!byD.has(k)) byD.set(k, []);
      byD.get(k).push(l);
    }
    const seqOf = (l) => Number(String(l.id).replace(/^J/, "")) || 0;
    return function rateFor(party, dno, company) {
      const ls = byD.get(up(dno)), pk = nameKey(PARTY_MATCH[up(party)] || party);
      if (!ls || !pk) return null;
      let hit = ls.filter((l) => nameKey(l.party) === pk);
      const oneParty = (c) => (c.length && new Set(c.map((l) => nameKey(l.party))).size === 1 ? c : []); // two parties = unclear
      if (!hit.length && pk.length >= 4) hit = oneParty(ls.filter((l) => { const q = nameKey(l.party); return q.length >= 4 && (q.startsWith(pk) || pk.startsWith(q)); }));
      if (!hit.length) {
        const fw = firstWord(party);
        hit = fw.length >= 4 ? oneParty(ls.filter((l) => firstWord(l.party) === fw)) : [];
      }
      if (!hit.length) return null;
      const co = LOT_CO[up(company)] || (COS.includes(up(company)) ? up(company) : "");
      const same = co ? hit.filter((l) => l.co === co) : [];
      const last = (same.length ? same : hit).slice().sort((a, b) => (b.date || b.month || "").localeCompare(a.date || a.month || "") || seqOf(b) - seqOf(a))[0];
      return { rate: last.rate, rateText: last.rateText || "", party: last.party, co: last.co, date: last.date, bill: billText(last), product: last.product || "",
        rates: [...new Set(hit.map((l) => l.rate))].sort((a, b) => a - b), lines: hit.length };
    };
  }
  /** Financial years that have lines, newest first (2026 = Apr 2026 – Mar 2027). */
  function years(d) { return [...new Set(d.lines.map((l) => fyOf(l.month)).filter(Boolean))].sort((a, b) => b - a); }

  // ---------------------------------------------------------------------------
  // Excel import: the five Jobwork books. Blocks are found by their title in row 1, columns by header name in
  // row 2 (the layouts differ by company and month). Everything is worked out again from Work × Rate.
  // ---------------------------------------------------------------------------
  const BLOCK = [[/PARTY\s*SELLER/, "sale"], [/JOB\s*WORK/, "job"], [/STICHING|STITCHING|CUT\s*WORK/, "cutwork"], [/STONE/, "stone"], [/FITTING/, "fitting"], [/SAROSKI/, "saroski"]];
  const hkey = (v) => up(v).replace(/[^A-Z0-9]/g, "");
  const MON = { JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6, JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12 };
  /** "APRIL-26" → "2026-04"; a sheet holding several months ("April-26 TO SEP-26") → "" (use each row's date). */
  function sheetMonth(name) {
    const t = up(name);
    if (/\bTO\b/.test(t)) return "";
    const m = /^([A-Z]{3})[A-Z]*\s*[-' ]?\s*(\d{2,4})$/.exec(t);
    if (!m || !MON[m[1]]) return "";
    const y = m[2].length === 2 ? 2000 + Number(m[2]) : Number(m[2]);
    return `${y}-${String(MON[m[1]]).padStart(2, "0")}`;
  }
  /** Company from the file name: "MC Jobwork 26-27.xlsx" → "MC". */
  function coFromFile(name) { const m = /^\s*(ST|SI|SA|MC|VF)\b/i.exec(String(name || "")); return m ? m[1].toUpperCase() : ""; }
  function isoFromCell(v, XLSX) {
    if (typeof v === "number" && v > 20000 && v < 80000) { const p = XLSX.SSF.parse_date_code(v); return p ? `${p.y}-${String(p.m).padStart(2, "0")}-${String(p.d).padStart(2, "0")}` : ""; }
    if (v instanceof Date && !isNaN(v)) return v.toISOString().slice(0, 10);
    const m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/.exec(clean(v));
    if (m) { const y = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]); const iso = `${y}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`; return isIso(iso) ? iso : ""; }
    return "";
  }
  /** The sheets of a book that look like Jobwork month sheets. */
  function sheetList(wb, XLSX) {
    return wb.SheetNames.map((name) => {
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, defval: "", raw: true, range: 0 });
      const ok = (rows[0] || []).some((v) => /PARTY\s*SELLER/i.test(String(v)));
      return { name, month: sheetMonth(name), ok };
    }).filter((s) => s.ok);
  }
  /**
   * Read one book. co = "ST" … "VF". Returns { ok, co, lines, info: { sheets, rows, sale, byKind, months,
   * typed: [cells where the Excel Amount is not Work × Rate] } } or { ok: false, error }.
   */
  function parseBook(wb, XLSX, co) {
    if (!COS.includes(co)) return { ok: false, error: "Name the file so it starts with ST, SI, SA, MC or VF (like the books: \"MC Jobwork 26-27.xlsx\")." };
    const sheets = sheetList(wb, XLSX);
    if (!sheets.length) return { ok: false, error: "No Jobwork month sheet found (row 1 must say PARTY SELLER)." };
    const lines = [], typed = [];
    for (const sh of sheets) {
      const ws = wb.Sheets[sh.name];
      const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "", raw: true });
      const t1 = rows[0] || [], h2 = rows[1] || [];
      // blocks: start column of each title in row 1, kind by keyword (SAROSKI last: "SAROSKI" is also a column name)
      const starts = [];
      t1.forEach((v, c) => { const t = up(v); if (!t) return; const b = BLOCK.find(([re]) => re.test(t)); if (b) starts.push({ c, kind: b[1] }); });
      starts.sort((a, b) => a.c - b.c);
      const blocks = starts.map((b, i) => {
        const end = i + 1 < starts.length ? starts[i + 1].c : Math.max(h2.length, b.c + 1);
        const cols = {};
        for (let c = b.c; c < end; c++) { const k = hkey(h2[c]); if (k && cols[k] === undefined) cols[k] = c; }
        return { ...b, cols };
      });
      const sale = blocks.find((b) => b.kind === "sale");
      if (!sale) continue;
      const S = sale.cols;
      const col = (cols, ...keys) => { for (const k of keys) if (cols[k] !== undefined) return cols[k]; return -1; };
      const cell = (r, c) => (c < 0 ? "" : rows[r][c]);
      const fcell = (r, c) => (c < 0 ? null : ws[XLSX.utils.encode_cell({ r, c })] || null);
      const rateOf = (r, c) => { const x = fcell(r, c); const f = x && x.f && /^\s*\d+(\.\d+)?(\s*\+\s*\d+(\.\d+)?)+\s*$/.test(x.f) ? x.f : null; return parseRate(f || cell(r, c)) || { rate: 0, rateText: "" }; };
      const sc = {
        party: col(S, "PARTYNAME"), dno: col(S, "DNO", "DESIGNNO"), product: col(S, "PRODUCTNAME"), date: col(S, "DDATE"),
        bill: col(S, "BILLNO"), eb: col(S, "EBNO", "EXCELBNO", "PARTYXLBNO"), plain: col(S, "PLAIN"), short: col(S, "SHORT", "DMG"),
        work: col(S, "WORK"), rate: col(S, "RATE"), amount: col(S, "AMOUNT"),
      };
      for (let r = 2; r < rows.length; r++) {
        const row = rows[r] || [];
        const partyRaw = clean(cell(r, sc.party));
        if (!partyRaw || /^TOTAL/i.test(partyRaw)) continue; // empty, formatting and totals rows
        const date = isoFromCell(cell(r, sc.date), XLSX);
        const { party, from } = splitParty(partyRaw);
        const rt = rateOf(r, sc.rate);
        const bill = cell(r, sc.bill), eb = cell(r, sc.eb);
        const line = {
          co, month: sh.month || date.slice(0, 7), date, party, from, dno: clean(cell(r, sc.dno)), product: clean(cell(r, sc.product)),
          bill: none(bill) ? "" : clean(bill), eb: none(eb) ? "" : clean(eb),
          plain: pcs(cell(r, sc.plain)), short: pcs(cell(r, sc.short)), work: pcs(cell(r, sc.work)), rate: rt.rateText ? rt.rateText.replace(/ /g, "") : rt.rate,
          costs: [], src: "xl",
        };
        const xa = Number(cell(r, sc.amount)) || 0;
        if (Math.abs(r2(line.work * rt.rate) - xa) > 0.01) { line.amt = xa; typed.push(`${sh.name} row ${r + 1}: sale ₹${xa} typed (work × rate = ₹${r2(line.work * rt.rate)})`); }
        for (const b of blocks) {
          if (b.kind === "sale") continue;
          const C = b.cols;
          const wc = b.kind === "job" ? col(C, "JOBWORK") : b.kind === "cutwork" ? col(C, "CUTWORKNAME") : b.kind === "stone" ? col(C, "SAROSKI")
            : b.kind === "fitting" ? col(C, "CUTWORKSTEACHING", "CUTWORKSTITCHING") : col(C, "DAIMOND", "DIAMOND");
          const ch = b.kind === "saroski" ? col(C, "BILLNO") : col(C, "CNO");
          const w = splitWorker(cell(r, wc));
          const crt = rateOf(r, col(C, "RATE"));
          const camt = Number(cell(r, col(C, "AMOUNT"))) || 0;
          if (!w.worker && !crt.rate && !camt) continue; // no cost of this kind on this line
          const c = { kind: b.kind, worker: w.worker || "?", challan: none(cell(r, ch)) ? "" : clean(cell(r, ch)),
            plain: pcs(cell(r, col(C, "PLAIN"))), short: pcs(cell(r, col(C, "SHORT", "DMG"))), work: pcs(cell(r, col(C, "WORK"))),
            rate: crt.rateText ? crt.rateText.replace(/ /g, "") : crt.rate, paid: w.paid, note: w.note };
          if (Math.abs(r2(c.work * crt.rate) - camt) > 0.01) { c.amt = camt; typed.push(`${sh.name} row ${r + 1}: ${KIND_NAME[b.kind]} ₹${camt} typed (work × rate = ₹${r2(c.work * crt.rate)})`); }
          line.costs.push(c);
        }
        lines.push(lineShape(line));
      }
    }
    const t = totals(lines);
    const ms = [...new Set(lines.map((l) => l.month).filter(Boolean))].sort();
    return { ok: true, co, lines, info: { sheets: sheets.map((s) => s.name), rows: lines.length, work: t.work, sale: t.sale, cost: t.cost, byKind: t.byKind, months: ms, typed, noDate: lines.filter((l) => !l.date).length } };
  }
  /**
   * Put a read book in: the Excel lines of the same company and months are replaced (a book read again is not
   * added twice); lines typed in the app are kept. Returns { added, replaced }.
   */
  function applyBook(d, parsed, fileName) {
    const ms = new Set(parsed.info.months);
    const before = d.lines.length;
    d.lines = d.lines.filter((l) => !(l.src === "xl" && l.co === parsed.co && ms.has(l.month)));
    const replaced = before - d.lines.length;
    for (const l of parsed.lines) { const x = { ...l, id: "J" + ++d.seq, src: "xl" }; d.lines.push(x); }
    d.imports.push({ at: new Date().toISOString(), file: clean(fileName).slice(0, 120), co: parsed.co, rows: parsed.lines.length, months: parsed.info.months });
    return { added: parsed.lines.length, replaced };
  }

  // ---------------------------------------------------------------------------
  // Words
  // ---------------------------------------------------------------------------
  function fmtMonth(ym) { if (!isMonth(ym)) return ""; const [y, m] = ym.split("-").map(Number); return `${MONTHS[m - 1]} ${y}`; }
  function fmtDate(iso) { if (!isIso(iso)) return ""; const [y, m, dd] = iso.split("-").map(Number); return `${String(dd).padStart(2, "0")} ${MONTHS[m - 1]} ${String(y).slice(2)}`; }

  return {
    KEY, COS, CO_NAME, OWN, KINDS, KIND_NAME, KIND_WORKER, DEFAULT_KINDS, MAX_COSTS,
    empty, ensureShape, load, save, splitParty, splitWorker, parseRate, none,
    saleAmt, costAmt, costsAmt, billText,
    checkLine, saveLine, removeLine, nextBill, fyOf,
    names, months, years, filter, totals, monthSheet, yearSheet, yearChoices, rateIndex, partyKey, coOf,
    sheetLines, sheetKinds, addRow, parseDay, dmy, cellText, setCell,
    sheetMonth, coFromFile, sheetList, parseBook, applyBook, fmtMonth, fmtDate,
  };
});
