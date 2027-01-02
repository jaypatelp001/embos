/**
 * EmbOS — Lot update (owner, 13 Dec 2026). The "LOT UPDATE 2026-27.xlsx" register in the app.
 *
 * One lot = one design of one party order (PO) that came in, and the khata it goes to.
 *   { id, date, party, lotIn, company, po, dno, pcs, khata, prog, note, done }
 *   date  — day the lot came in (ISO yyyy-mm-dd)
 *   lotIn — company the lot came in under; company — company that does the work
 *   khata — who does the work: ST, SA (own machines) or an outside khata (GOPAL, KHODAL, …)
 *   prog  — PROGRAM DATE: day the lot goes to the machine for production (was "GIVEN DATE" in the Excel).
 *           The record ends there (owner: no finish / challan step).
 *   rate  — the rate typed for this lot when it came in or later (owner, 29 Dec 2026); absent = no rate typed, then the
 *           rate of the party's last Jobwork bill of the design is shown.
 *   done  — "" | "return" (LOT RETURN) | "clear" (ALL CLEAR): the lot is closed without a program.
 *   deliveries — [{ id, date, bill, work, plain, short, note, last, rate?, product? }] (owner, 17 Dec 2026): the pieces sent back to
 *           the party, often in parts. A delivery line is the same thing as one bill line of the Jobwork books.
 * Status: done → closed; on program and fully delivered → delivered; prog → program (on machine); else waiting.
 * Fully delivered = the delivered pieces (work + plain + short) reach the lot's pieces, or a delivery is marked
 * as the last one (for pieces typed as text like "840 M", or when the rest will not come).
 * One list for all 5 companies (owner), saved apart from Production and Thread cards.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Lots = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const KEY = "embos.lots.v1";
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const COMPANIES = ["SHIV TRENDS", "SHIV IMPEX", "SHIV ART", "MAA CHEHAR", "VEER FASHION"];
  // Spellings seen in the Excel, folded into one name.
  const COMPANY_ALIAS = { "SHIV TREND": "SHIV TRENDS", "SHIV IMEPX": "SHIV IMPEX", "SHIVART": "SHIV ART", "SHIV ARTS": "SHIV ART", "MAA CHEHER": "MAA CHEHAR" };
  const KHATA_ALIAS = { "NAVNEET": "NAVNIT", "KODAL": "KHODAL", "MUK": "MUKESH", "MUKESH BHAI": "MUKESH" };
  const DONE = { return: "Lot return", clear: "All clear" };
  const STATUS = { waiting: "Waiting", program: "On program", delivered: "Delivered", closed: "Closed" };
  const MAX_TEXT = 60, MAX_NOTE = 400, MAX_LINES = 40;

  const clean = (v) => String(v ?? "").replace(/\s+/g, " ").trim();
  const up = (v) => clean(v).toUpperCase();
  const isIso = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s + "T00:00:00Z")) && new Date(s + "T00:00:00Z").toISOString().slice(0, 10) === s;
  const company = (v) => { const c = up(v); return COMPANY_ALIAS[c] || c; };
  const khata = (v) => { const k = up(v); return KHATA_ALIAS[k] || k; };
  /** Pieces as typed: a whole number stays a number; "840 M", "54/6", "24 TP" stay text (not added to totals). */
  function pcsValue(v) {
    if (typeof v === "number" && isFinite(v)) return Math.round(v * 100) / 100;
    const t = up(v);
    return /^\d+(\.\d+)?$/.test(t) ? Number(t) : t;
  }
  const pcsNum = (l) => (typeof l.pcs === "number" ? l.pcs : 0);
  // Deliveries (owner, 17 Dec 2026)
  const dels = (l) => (Array.isArray(l.deliveries) ? l.deliveries : []);
  /** Pieces sent back so far: worked + plain + short, over every delivery of the lot. */
  const deliveredPcs = (l) => dels(l).reduce((n, x) => n + (x.work || 0) + (x.plain || 0) + (x.short || 0), 0);
  const isDelivered = (l) => !!l.prog && dels(l).length > 0 && (dels(l).some((x) => x.last) || (typeof l.pcs === "number" && deliveredPcs(l) >= l.pcs));
  /** Pieces still to deliver (null when the lot's pieces are text). */
  const leftPcs = (l) => (typeof l.pcs === "number" ? Math.max(0, l.pcs - deliveredPcs(l)) : null);
  const status = (l) => (l.done ? "closed" : l.prog ? (isDelivered(l) ? "delivered" : "program") : "waiting");
  /** The month a lot belongs to: its program month, or the month it came in while it waits. */
  const monthOf = (l) => String(l.prog || l.date || "").slice(0, 7);
  const dayNo = (iso) => Math.round(Date.parse(iso + "T00:00:00Z") / 86400000);
  /** Whole days from the lot date to today (or to its program date once programmed). */
  function daysWaited(l, today) {
    if (!isIso(l.date)) return 0;
    const end = l.prog && isIso(l.prog) ? l.prog : today;
    return Math.max(0, dayNo(end) - dayNo(l.date));
  }

  /** Rate typed at delivery: "850", "₹ 850" or parts "350+725" → the sum; "" → 0; anything else → null. */
  function parseLotRate(v) {
    const t = clean(v).replace(/[₹,\s]/g, "");
    if (!t) return 0;
    if (!/^\d+(\.\d+)?(\+\d+(\.\d+)?)*$/.test(t)) return null;
    const n = Math.round(t.split("+").reduce((a, x) => a + Number(x), 0) * 100) / 100;
    return n <= 100000 ? n : null;
  }
  const rateField = (v) => { const r = parseLotRate(v); return r ? { rate: r } : {}; };
  function empty() { return { v: 1, seq: 0, lots: [], importedAt: null, importInfo: null }; }
  const wholePcs = (v) => { const n = Number(String(v ?? "").trim() || 0); return Number.isInteger(n) && n >= 0 && n <= 100000 ? n : 0; };
  function ensureShape(d) {
    const out = d && typeof d === "object" ? d : empty();
    if (!Array.isArray(out.lots)) out.lots = [];
    out.lots = out.lots.filter((l) => l && typeof l === "object").map((l) => ({
      id: String(l.id || ""), date: isIso(l.date) ? l.date : "", party: up(l.party), lotIn: company(l.lotIn), company: company(l.company),
      po: up(l.po), dno: up(l.dno), pcs: pcsValue(l.pcs), khata: khata(l.khata), prog: isIso(l.prog) ? l.prog : "",
      note: clean(l.note).slice(0, MAX_NOTE), done: DONE[l.done] ? l.done : "", ...rateField(l.rate),
      deliveries: (Array.isArray(l.deliveries) ? l.deliveries : []).filter((x) => x && isIso(x.date)).map((x, i) => ({
        id: String(x.id || "D" + (i + 1)), date: x.date, bill: up(x.bill).slice(0, MAX_TEXT),
        work: wholePcs(x.work), plain: wholePcs(x.plain), short: wholePcs(x.short), note: clean(x.note).slice(0, MAX_NOTE), last: !!x.last, ...rateField(x.rate), ...(clean(x.product) ? { product: up(x.product).slice(0, MAX_TEXT) } : {}),
        ...(typeof x.jw === "string" && x.jw ? { jw: x.jw } : {}), // its bill line in Jobwork (js/lotbill.js)
      })),
    }));
    let seq = Number(out.seq) || 0;
    for (const l of out.lots) {
      const n = Number(String(l.id).replace(/^L/, ""));
      if (n > seq) seq = n;
    }
    for (const l of out.lots) if (!l.id) l.id = "L" + ++seq;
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
  // Add, change, delete
  // ---------------------------------------------------------------------------
  const fail = (field, error, line) => ({ ok: false, field, error, line });

  /** Check one lot. Returns { ok, lot } or { ok:false, field, error }. */
  function checkLot(src) {
    const lot = {
      date: clean(src.date), party: up(src.party), lotIn: company(src.lotIn), company: company(src.company), po: up(src.po),
      dno: up(src.dno), pcs: pcsValue(src.pcs), khata: khata(src.khata), prog: clean(src.prog), note: clean(src.note), done: DONE[src.done] ? src.done : "",
    };
    if (!isIso(lot.date)) return fail("date", "Choose the date the lot came in.");
    if (!lot.party) return fail("party", "Type the party name.");
    if (lot.party.length > MAX_TEXT) return fail("party", `Party name is too long (${MAX_TEXT} letters at most).`);
    if (!lot.company) return fail("company", "Choose the company that does the work.");
    if (!lot.lotIn) lot.lotIn = lot.company;
    for (const k of ["po", "dno", "khata", "lotIn", "company"]) if (lot[k].length > MAX_TEXT) return fail(k, `This box is too long (${MAX_TEXT} letters at most).`);
    if (lot.pcs === "" ) return fail("pcs", "Type the pieces.");
    if (typeof lot.pcs === "number" && (lot.pcs <= 0 || lot.pcs > 100000)) return fail("pcs", "Pieces must be more than 0.");
    if (typeof lot.pcs === "string" && lot.pcs.length > 20) return fail("pcs", "Pieces box is too long.");
    if (lot.prog && !isIso(lot.prog)) return fail("prog", "Program date is not a real date.");
    if (lot.prog && !lot.khata) return fail("khata", "Type the khata that runs the program, or clear the program date.");
    if (lot.note.length > MAX_NOTE) return fail("note", `Note is too long (${MAX_NOTE} letters at most).`);
    const rate = parseLotRate(src.rate);
    if (rate === null) return fail("rate", "Rate: a number like 850, or leave it empty.");
    if (rate) lot.rate = rate;
    return { ok: true, lot };
  }

  /**
   * New lot: the order details once (date, party, companies, PO) and one line per design.
   * Empty lines are skipped. Returns { ok, ids } or { ok:false, field, error, line }.
   */
  function addLots(d, head, lines) {
    const used = (lines || []).map((x, i) => ({ x, i })).filter(({ x }) => [x.dno, x.pcs, x.rate, x.khata, x.prog, x.note].some((v) => clean(v) !== ""));
    if (!used.length) return fail("pcs", "Add at least one design line with its pieces.", 0);
    if (used.length > MAX_LINES) return fail("pcs", `One lot can have ${MAX_LINES} design lines at most.`, 0);
    const made = [];
    for (const { x, i } of used) {
      const r = checkLot({ ...head, ...x });
      if (!r.ok) return { ...r, line: ["date", "party", "company", "lotIn", "po"].includes(r.field) ? -1 : i };
      made.push(r.lot);
    }
    const ids = made.map((l) => { const id = "L" + ++d.seq; d.lots.push({ id, ...l, deliveries: [] }); return id; });
    return { ok: true, ids };
  }

  const get = (d, id) => d.lots.find((l) => l.id === id) || null;

  function updateLot(d, id, patch) {
    const l = get(d, id);
    if (!l) return fail("", "This lot is not in the list any more.");
    const r = checkLot({ ...l, ...patch });
    if (!r.ok) return r;
    // Pieces cannot go below what is already delivered. Raising the pieces of a lot that was complete by count
    // puts it back to deliver.
    const sent = deliveredPcs(l);
    if (typeof r.lot.pcs === "number" && r.lot.pcs < sent) return fail("pcs", `${sent} pcs are already delivered: pieces cannot be less.`);
    if (typeof l.pcs === "number" && typeof r.lot.pcs === "number" && sent >= l.pcs && r.lot.pcs > sent) for (const x of dels(l)) x.last = false;
    Object.assign(l, r.lot);
    if (!r.lot.rate) delete l.rate; // emptied: back to the known rate
    return { ok: true, lot: l };
  }

  /**
   * Send lots to the machine on one program date. khataName empty = each lot keeps the khata it already has
   * (lots can wait with a khata already chosen); a lot with no khata then needs one.
   */
  function setProgram(d, ids, khataName, progDate) {
    const k = khata(khataName), p = clean(progDate);
    if (!isIso(p)) return fail("prog", "Choose the program date.");
    const open = ids.map((id) => get(d, id)).filter((l) => l && !l.done);
    if (!open.length) return fail("", "No open lot was picked.");
    const noKhata = open.filter((l) => !k && !l.khata);
    if (noKhata.length) return fail("khata", noKhata.length === open.length ? "Type the khata." : `Type the khata: ${noKhata.length} of the picked lots have none yet.`);
    for (const l of open) { if (k) l.khata = k; l.prog = p; }
    return { ok: true, count: open.length };
  }

  /**
   * Deliver pieces of a lot back to the party (owner, 17 Dec 2026). x = { date, bill, work, plain, short, note, last }.
   * The lot must be on program and not closed. Pieces cannot go past the lot's pieces. The delivery that reaches the
   * lot's pieces is marked as the last one by itself. Returns { ok, lot, delivery } or { ok:false, field, error }.
   */
  function addDelivery(d, id, x) {
    const l = get(d, id);
    if (!l) return fail("", "This lot is not in the list any more.");
    if (l.done) return fail("", "This lot is closed (" + DONE[l.done] + ").");
    if (!l.prog) return fail("", "Send the lot to program first: only lots on program can be delivered.");
    if (isDelivered(l)) return fail("", "This lot is already fully delivered.");
    const r = checkDelivery(l, x, l.deliveries || []);
    if (!r.ok) return r;
    if (!Array.isArray(l.deliveries)) l.deliveries = [];
    const nextId = "D" + (l.deliveries.reduce((m, y) => Math.max(m, Number(String(y.id).slice(1)) || 0), 0) + 1);
    const delivery = { id: nextId, ...r.delivery };
    l.deliveries.push(delivery);
    sortDels(l);
    return { ok: true, lot: l, delivery };
  }
  const sortDels = (l) => l.deliveries.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  /** The boxes of one delivery, checked against the lot's other deliveries. */
  function checkDelivery(l, x, others) {
    const date = clean(x.date);
    if (!isIso(date)) return fail("date", "Choose the delivery date.");
    if (date < l.prog) return fail("date", "The delivery date is before the program date.");
    const n = {};
    for (const k of ["work", "plain", "short"]) {
      const t = String(x[k] ?? "").trim();
      const v = Number(t || 0);
      if (!Number.isInteger(v) || v < 0 || v > 100000) return fail(k, "Pieces must be whole numbers (0 or more).");
      n[k] = v;
    }
    const total = n.work + n.plain + n.short;
    if (!total) return fail("work", "Type the pieces delivered.");
    const left = typeof l.pcs === "number" ? Math.max(0, l.pcs - deliveredPcs({ deliveries: others })) : null;
    if (left !== null && total > left) return fail("work", `Only ${left} pcs are left to deliver in this lot.`);
    const rate = parseLotRate(x.rate);
    if (rate === null) return fail("rate", "Rate: a number like 850, or leave it empty.");
    const product = up(x.product);
    if (product.length > MAX_TEXT) return fail("product", `Product is too long (${MAX_TEXT} letters at most).`);
    const bill = up(x.bill);
    if (bill.length > MAX_TEXT) return fail("bill", `Bill no. is too long (${MAX_TEXT} letters at most).`);
    const note = clean(x.note);
    if (note.length > MAX_NOTE) return fail("note", `Note is too long (${MAX_NOTE} letters at most).`);
    return { ok: true, delivery: { date, bill, ...n, note, last: !!x.last || (left !== null && total === left), ...(rate ? { rate } : {}), ...(product ? { product } : {}) } };
  }
  /** Change a saved delivery (owner, 26 Dec 2026). Same checks as a new one; the pieces cannot pass the lot's pieces. */
  function updateDelivery(d, id, delId, x) {
    const l = get(d, id);
    if (!l) return fail("", "This lot is not in the list any more.");
    if (l.done) return fail("", "This lot is closed (" + DONE[l.done] + ").");
    const i = dels(l).findIndex((y) => y.id === delId);
    if (i < 0) return fail("", "This delivery is not in the list any more.");
    const r = checkDelivery(l, x, l.deliveries.filter((y) => y.id !== delId));
    if (!r.ok) return r;
    const delivery = l.deliveries[i] = { id: delId, ...r.delivery, ...(l.deliveries[i].jw ? { jw: l.deliveries[i].jw } : {}) };
    sortDels(l);
    return { ok: true, lot: l, delivery };
  }
  /** The rate typed at this lot's deliveries (latest one wins), or null. Never written into Jobwork (owner, 26 Dec 2026). */
  function typedRate(l) {
    const hit = dels(l).filter((x) => x.rate > 0);
    if (!hit.length) return null;
    const last = hit[hit.length - 1];
    return { rate: last.rate, date: last.date, bill: last.bill, rates: [...new Set(hit.map((x) => x.rate))].sort((a, b) => a - b) };
  }
  /**
   * Rates typed in Lot update, by party and design (owner, 29 Dec 2026): of the lot itself or at a delivery. The next
   * lot of the same party and design starts with the newest one; the company that does the work is preferred.
   * keyOf(party) = one key for every spelling of a party (Jobwork.partyKey).
   * lotRates(d, keyOf) → (party, dno, company) → { rate, date, company, po, rates } or null.
   */
  function lotRates(d, keyOf) {
    const by = new Map(), seq = (l) => Number(String(l.id).slice(1)) || 0;
    for (const l of d.lots) {
      if (!l.dno) continue;
      const add = (rate, date) => { if (!(rate > 0)) return; const k = keyOf(l.party) + "|" + up(l.dno); if (!by.has(k)) by.set(k, []); by.get(k).push({ rate, date: date || "", company: l.company, po: l.po, seq: seq(l) }); };
      add(l.rate, l.date);
      for (const x of dels(l)) add(x.rate, x.date);
    }
    return (party, dno, co) => {
      const all = up(party) && up(dno) ? by.get(keyOf(party) + "|" + up(dno)) : null;
      if (!all) return null;
      const mine = all.filter((x) => x.company === company(co)), last = (mine.length ? mine : all).slice().sort((a, b) => b.date.localeCompare(a.date) || b.seq - a.seq)[0];
      return { rate: last.rate, date: last.date, company: last.company, po: last.po, rates: [...new Set(all.map((x) => x.rate))].sort((a, b) => a - b) };
    };
  }
  /** Of a Jobwork rate and a Lot update rate: the one of the lot's own company, else the newer one. Either may be null. */
  function newerRate(job, lot, co) {
    if (!job || !lot) return job || lot || null;
    const c = company(co), a = company(job.company) === c, b = company(lot.company) === c;
    if (a !== b) return a ? job : lot;
    return (lot.date || "") >= (job.date || "") ? lot : job;
  }
  /** Lot amount: each delivery at its own rate, everything else at `rate`. With one rate this is pieces × rate. */
  function amount(l, rate) {
    if (!(rate > 0) || typeof l.pcs !== "number" || !(l.pcs > 0)) return 0;
    let sum = 0, sent = 0;
    for (const x of dels(l)) { const n = x.work + x.plain + x.short; sent += n; sum += n * (x.rate > 0 ? x.rate : rate); }
    return Math.round((sum + Math.max(0, l.pcs - sent) * rate) * 100) / 100;
  }
  function removeDelivery(d, id, delId) {
    const l = get(d, id);
    if (!l || !Array.isArray(l.deliveries)) return false;
    const i = l.deliveries.findIndex((x) => x.id === delId);
    if (i < 0) return false;
    l.deliveries.splice(i, 1);
    return true;
  }
  /** Lots to deliver (on program, not fully delivered; oldest program first) and fully delivered ones (newest first). */
  function deliveryLists(d) {
    const toDo = d.lots.filter((l) => status(l) === "program").sort((a, b) => (a.prog < b.prog ? -1 : a.prog > b.prog ? 1 : 0));
    const lastDate = (l) => dels(l).reduce((m, x) => (x.date > m ? x.date : m), "");
    const done = d.lots.filter((l) => status(l) === "delivered").sort((a, b) => (lastDate(a) < lastDate(b) ? 1 : lastDate(a) > lastDate(b) ? -1 : 0));
    return { toDo, done, lastDate };
  }

  function removeLot(d, id) {
    const i = d.lots.findIndex((l) => l.id === id);
    if (i < 0) return false;
    d.lots.splice(i, 1);
    return true;
  }

  // ---------------------------------------------------------------------------
  // Lists and totals
  // ---------------------------------------------------------------------------
  /** Newest lot date first; inside a day by party, PO, design number (same order as typed). */
  function sortLots(list, oldestFirst) {
    const s = list.slice().sort((a, b) => (a.date === b.date ? 0 : a.date < b.date ? -1 : 1)
      || a.party.localeCompare(b.party) || a.po.localeCompare(b.po, undefined, { numeric: true }) || (Number(String(a.id).slice(1)) - Number(String(b.id).slice(1))));
    if (oldestFirst) return s;
    // newest day first, but keep the order inside one day
    const days = [];
    for (const l of s) { if (!days.length || days[days.length - 1][0].date !== l.date) days.push([]); days[days.length - 1].push(l); }
    return days.reverse().flat();
  }

  /**
   * Filter: { q, status: "all"|"waiting"|"program"|"closed", month: "yyyy-mm"|"", company, khata, party }.
   * Waiting lots are shown in every month (they are still to do), unless a month-only view is asked (strictMonth).
   */
  function filter(d, f) {
    const q = up(f && f.q);
    const terms = q ? q.split(" ") : [];
    return sortLots(d.lots.filter((l) => {
      const st = status(l);
      if (f.status && f.status !== "all" && st !== f.status) return false;
      if (f.month && monthOf(l) !== f.month && !(st === "waiting" && !f.strictMonth && monthOf(l) <= f.month)) return false;
      if (f.company && l.company !== f.company && l.lotIn !== f.company) return false;
      if (f.khata && l.khata !== f.khata) return false;
      if (f.party && l.party !== f.party) return false;
      if (terms.length) {
        const hay = [l.party, l.po, l.dno, l.khata, l.company, l.lotIn, up(l.note), String(l.pcs)].join(" | ");
        if (!terms.every((t) => hay.includes(t))) return false;
      }
      return true;
    }), f.oldestFirst);
  }

  function group(list, key) {
    const m = new Map();
    for (const l of list) {
      const k = key(l) || "—";
      const g = m.get(k) || { name: k, lots: 0, pcs: 0 };
      g.lots++; g.pcs += pcsNum(l);
      m.set(k, g);
    }
    return [...m.values()].sort((a, b) => b.pcs - a.pcs || b.lots - a.lots || a.name.localeCompare(b.name));
  }

  /** Totals of a list. */
  function summary(list) {
    const by = (st) => { const x = list.filter((l) => status(l) === st); return { lots: x.length, pcs: x.reduce((n, l) => n + pcsNum(l), 0) }; };
    return {
      lots: list.length, pcs: list.reduce((n, l) => n + pcsNum(l), 0), parties: new Set(list.map((l) => l.party)).size,
      waiting: by("waiting"), program: by("program"), delivered: by("delivered"), closed: by("closed"),
      byKhata: group(list.filter((l) => status(l) === "program"), (l) => l.khata),
      byCompany: group(list.filter((l) => status(l) !== "closed"), (l) => l.company),
      byParty: group(list.filter((l) => status(l) !== "closed"), (l) => l.party),
    };
  }

  /** Month view for the Summary page: lots programmed that month. */
  function monthSummary(d, month) {
    const prog = d.lots.filter((l) => (status(l) === "program" || status(l) === "delivered") && l.prog.slice(0, 7) === month);
    const came = d.lots.filter((l) => l.date.slice(0, 7) === month);
    const days = new Map();
    for (const l of prog) { const g = days.get(l.prog) || { day: l.prog, lots: 0, pcs: 0 }; g.lots++; g.pcs += pcsNum(l); days.set(l.prog, g); }
    return {
      month, programmed: { lots: prog.length, pcs: prog.reduce((n, l) => n + pcsNum(l), 0) },
      cameIn: { lots: came.length, pcs: came.reduce((n, l) => n + pcsNum(l), 0) },
      waitDays: prog.length ? Math.round(prog.reduce((n, l) => n + daysWaited(l), 0) / prog.length * 10) / 10 : 0,
      byKhata: group(prog, (l) => l.khata), byCompany: group(prog, (l) => l.company), byParty: group(prog, (l) => l.party),
      byDay: [...days.values()].sort((a, b) => (a.day < b.day ? -1 : 1)),
    };
  }

  /** Months that have lots, newest first. */
  function months(d) { return [...new Set(d.lots.map(monthOf).filter(Boolean))].sort().reverse(); }

  /** Names typed before, most used first (for the suggestion lists). */
  function names(d, field) {
    const c = new Map();
    const add = (v) => { if (v) c.set(v, (c.get(v) || 0) + 1); };
    for (const l of d.lots) { if (field === "company") { add(l.company); add(l.lotIn); } else add(l[field]); }
    if (field === "company") for (const x of COMPANIES) if (!c.has(x)) c.set(x, 0);
    return [...c.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([k]) => k);
  }

  // ---------------------------------------------------------------------------
  // Excel: read "LOT UPDATE" month sheets, write the same columns back
  // ---------------------------------------------------------------------------
  const HEADS = {
    date: ["DATE"], party: ["PARTY NAME", "PARTY"], lotIn: ["LOT IN COMPANY"], company: ["COMPANY"], po: ["PO.NO", "PO NO", "PO"],
    dno: ["D.NO", "D NO", "DESIGN NO"], pcs: ["PCS", "PIECES"], khata: ["KHATA"], prog: ["PROGRAM DATE", "GIVEN DATE"], note: ["NOTE"],
  };
  const normHead = (v) => up(v).replace(/\s*\.\s*/g, ".").replace(/\s+/g, " ");

  /** Excel day number or text "25-10-26" / "25/10/2026" → ISO; "" when it is not a date. */
  function toIso(v, XLSX) {
    if (v instanceof Date && !isNaN(v)) return `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, "0")}-${String(v.getDate()).padStart(2, "0")}`;
    if (typeof v === "number" && v > 20000 && v < 80000 && XLSX && XLSX.SSF) {
      const p = XLSX.SSF.parse_date_code(v);
      if (p) return `${p.y}-${String(p.m).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`;
    }
    const m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})$/.exec(clean(v));
    if (m) {
      const y = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
      const iso = `${y}-${String(m[2]).padStart(2, "0")}-${String(m[1]).padStart(2, "0")}`;
      return isIso(iso) ? iso : "";
    }
    return isIso(clean(v)) ? clean(v) : "";
  }

  /** The month sheets of a workbook that look like the lot register: [{ name, rows }]. */
  function sheetList(wb, XLSX) {
    return wb.SheetNames.map((name) => {
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: "" });
      const h = (rows[0] || []).map(normHead);
      const ok = h.includes("PARTY NAME") && h.includes("PCS");
      const n = ok ? rows.slice(1).filter((r) => r.some((c) => clean(c) !== "")).length : 0;
      return { name, ok, rows: n };
    }).filter((s) => s.ok);
  }

  /** Read the chosen sheets. Returns { ok, lots, info: { sheets, rows, pcs, returns, clear, waiting, fixed, skipped } }. */
  function parseWorkbook(wb, XLSX, pick) {
    const want = pick && pick.length ? pick : sheetList(wb, XLSX).map((s) => s.name);
    const lots = [], skipped = [];
    let fixed = 0;
    for (const name of want) {
      const ws = wb.Sheets[name];
      if (!ws) continue;
      const rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: "" });
      const h = (rows[0] || []).map(normHead);
      const col = {};
      for (const [k, list] of Object.entries(HEADS)) col[k] = h.findIndex((x) => list.includes(x));
      if (col.party < 0 || col.pcs < 0) continue;
      rows.slice(1).forEach((r, i) => {
        const cell = (k) => (col[k] >= 0 ? r[col[k]] : "");
        if (!r.some((c) => clean(c) !== "")) return;
        const rowNo = i + 2;
        let note = cell("note");
        note = typeof note === "number" && toIso(note, XLSX) ? toIso(note, XLSX).split("-").reverse().join("-") : clean(note);
        const kRaw = up(cell("khata")), pRaw = cell("prog");
        let done = /LOT RETURN/.test(up(note)) ? "return" : "";
        let kh = kRaw, prog = toIso(pRaw, XLSX);
        if (kRaw === "ALL CLEAR" || up(pRaw) === "ALL CLEAR") { done = done || "clear"; kh = kRaw === "ALL CLEAR" ? "" : kRaw; prog = ""; }
        else if (clean(pRaw) && !prog) { note = [note, `Program date typed as "${clean(pRaw)}"`].filter(Boolean).join(" · "); fixed++; }
        let date = toIso(cell("date"), XLSX);
        if (!date && prog) { date = prog; note = [note, `Lot date was "${clean(cell("date"))}"`].filter(Boolean).join(" · "); fixed++; }
        const src = { date, party: cell("party"), lotIn: cell("lotIn"), company: cell("company") || cell("lotIn"), po: cell("po"), dno: cell("dno"), pcs: cell("pcs"), khata: kh, prog, note, done };
        if (src.prog && !clean(src.khata)) { src.note = [src.note, "No khata in the Excel"].filter(Boolean).join(" · "); src.prog = ""; fixed++; }
        const res = checkLot(src);
        if (!res.ok) { skipped.push({ sheet: name, row: rowNo, why: res.error }); return; }
        res.lot.src = `${name} row ${rowNo}`;
        lots.push(res.lot);
      });
    }
    const info = {
      sheets: want, rows: lots.length, pcs: lots.reduce((n, l) => n + pcsNum(l), 0),
      returns: lots.filter((l) => l.done === "return").length, clear: lots.filter((l) => l.done === "clear").length,
      waiting: lots.filter((l) => status(l) === "waiting").length, fixed, skipped,
    };
    return { ok: lots.length > 0, lots, info, error: lots.length ? "" : "No lots found in the chosen sheets." };
  }

  const sameKey = (l) => [l.date, l.party, l.po, l.dno, String(l.pcs), l.khata, l.prog, l.done].join("|");
  /** Add read lots; ones already in the app (same date, party, PO, design, pieces, khata, program) are skipped. */
  function importLots(d, lots, fileName, when) {
    const have = new Map();
    for (const l of d.lots) have.set(sameKey(l), (have.get(sameKey(l)) || 0) + 1);
    let added = 0, skipped = 0;
    const seen = new Map();
    for (const src of lots) {
      const k = sameKey(src);
      const n = (seen.get(k) || 0) + 1; seen.set(k, n);
      if (n <= (have.get(k) || 0)) { skipped++; continue; } // the same row was imported before
      const { src: _s, ...l } = src;
      d.lots.push({ id: "L" + ++d.seq, ...l, deliveries: [] });
      added++;
    }
    d.importedAt = when || new Date().toISOString();
    d.importInfo = { file: fileName || "", added, skipped };
    return { added, skipped };
  }

  /** "2026-10-08" → "08-10-26" (the Excel's day-month-year). */
  function fmtDate(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
    return m ? `${m[3]}-${m[2]}-${m[1].slice(2)}` : "";
  }
  /** "2026-10-08" → "8 Oct". */
  function fmtShort(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
    return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]}` : "";
  }
  /** "2026-10" → "October 2026". */
  function fmtMonth(ym) {
    const full = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    const m = /^(\d{4})-(\d{2})$/.exec(String(ym || ""));
    return m ? `${full[Number(m[2]) - 1]} ${m[1]}` : "";
  }

  // ---------------------------------------------------------------------------
  // Month sheet (owner, 13 Dec 2026): the month as the owner's Excel sheet shows it, with a financial year filter
  // ---------------------------------------------------------------------------
  /** Financial year (April to March) of a month or date: "2026-10" → "2026-27", "2027-02" → "2026-27". */
  function fyOf(ym) {
    const m = /^(\d{4})-(\d{2})/.exec(String(ym || ""));
    if (!m) return "";
    const y = Number(m[1]) - (Number(m[2]) < 4 ? 1 : 0);
    return `${y}-${String((y + 1) % 100).padStart(2, "0")}`;
  }
  /** The 12 months of a financial year, April first: "2026-27" → ["2026-04" … "2027-03"]. */
  function fyMonths(fy) {
    const y = Number(String(fy || "").slice(0, 4));
    if (!y) return [];
    return Array.from({ length: 12 }, (_, k) => `${k < 9 ? y : y + 1}-${String(((k + 3) % 12) + 1).padStart(2, "0")}`);
  }
  /** Financial years that have lots, newest first. */
  function fyList(d) { return [...new Set(d.lots.map((l) => fyOf(monthOf(l))).filter(Boolean))].sort().reverse(); }
  /**
   * Lots of one month (ym), or of the whole financial year month by month (ym empty), oldest lot date first,
   * the same rows as the owner's month sheet: a lot sits in its program month, a lot not yet programmed in the
   * month it came in. Returns { blocks: [{ ym, lots, count, pcs, waiting, returns, clear }], count, pcs, waiting, returns, clear }.
   */
  function monthSheet(d, fy, ym) {
    const want = ym ? [ym] : fyMonths(fy);
    const tally = (lots) => ({ count: lots.length, pcs: lots.reduce((n, l) => n + pcsNum(l), 0),
      waiting: lots.filter((l) => status(l) === "waiting").length,
      returns: lots.filter((l) => l.done === "return").length, clear: lots.filter((l) => l.done === "clear").length });
    const blocks = want.map((m) => { const lots = sortLots(d.lots.filter((l) => monthOf(l) === m), true); return { ym: m, lots, ...tally(lots) }; })
      .filter((b) => b.count);
    return { blocks, ...tally(blocks.flatMap((b) => b.lots)) };
  }

  /**
   * What a lot fills on its thread card (owner, 13 Dec 2026). The lot's D. No. is the card's design number.
   * Party → the PARTY field (else the first typed text field), pcs → Piece (else the first number field),
   * program date → every date field (today when not programmed yet). The lot note is NOT printed (owner,
   * 22 Dec 2026): the card NOTE box has its own Note box in the lot window (owner, 2 Jan 2027).
   * layout = the card fields the owner set up in Thread cards ({ fields: [{ id, label, kind }] }).
   */
  function cardVals(l, layout, today) {
    const fields = (layout && Array.isArray(layout.fields)) ? layout.fields : [];
    const vals = {};
    const text = fields.find((f) => f.kind === "text" && f.id === "party") || fields.find((f) => f.kind === "text");
    const numF = fields.find((f) => f.kind === "number" && f.id === "piece") || fields.find((f) => f.kind === "number");
    const challan = fields.find((f) => f.kind === "text" && (f.id === "challan" || /challan/i.test(String(f.label || ""))));
    const khataF = fields.find((f) => f.kind === "text" && (f.id === "khata" || /khata/i.test(String(f.label || ""))));
    if (text && text !== challan && text !== khataF) vals[text.id] = String(l.party || "");
    if (challan) vals[challan.id] = String(l.po || ""); // the lot's party challan no. (lot "PO no.")
    if (khataF) vals[khataF.id] = String(l.khata || ""); // the khata that runs the program
    if (numF) vals[numF.id] = l.pcs === "" || l.pcs == null ? "" : String(l.pcs);
    for (const f of fields) if (f.kind === "date") vals[f.id] = l.prog || today || "";
    return vals;
  }

  const EXPORT_HEAD = ["DATE", "PARTY NAME", "LOT IN COMPANY", "COMPANY", "PO.NO", "D.NO", "PCS", "KHATA", "PROGRAM DATE", "NOTE", "STATUS"];
  /** Rows for an Excel sheet, same columns as the owner's register (GIVEN DATE is now PROGRAM DATE). */
  function exportRows(list) {
    return [EXPORT_HEAD].concat(list.map((l) => [fmtDate(l.date), l.party, l.lotIn, l.company, l.po, l.dno, l.pcs, l.khata, fmtDate(l.prog),
      [l.done ? DONE[l.done].toUpperCase() : "", l.note].filter(Boolean).join(" · "), l.done ? DONE[l.done] : STATUS[status(l)]]));
  }

  return {
    KEY, COMPANIES, DONE, STATUS, MAX_LINES, empty, ensureShape, load, save, checkLot, addLots, get, updateLot, setProgram, removeLot,
    status, deliveredPcs, leftPcs, isDelivered, addDelivery, updateDelivery, removeDelivery, typedRate, lotRates, newerRate, parseLotRate, amount, deliveryLists, monthOf, daysWaited, pcsNum, sortLots, filter, summary, monthSummary, months, names,
    sheetList, parseWorkbook, importLots, toIso, fmtDate, fmtShort, fmtMonth, exportRows, isIso,
    fyOf, fyMonths, fyList, monthSheet, cardVals,
  };
});
