/* EmbOS — Thread cards (MAIN.xlsx): the design thread list and the printed card.
 *
 * One design list for BOTH firms (owner, 3 Dec 2026), saved in this browser under its own key.
 * A design is the Excel "Master" rows of one Design No., in order:
 *   rows[i] = { p: Pallu / Skirt thread, c: C Pallu thread, pa: Patta Blouse thread, b: Back Blouse thread }
 *   bobbin  = the "bobin" colour (the Excel keeps it on the design's first row).
 * The card works exactly like the Excel FILTER formulas: each column takes that design's non-blank threads
 * in order, and needle 1 gets the 1st, needle 2 the 2nd, … (so a blank cell never shifts a column).
 * Each design also has (owner, 5 Dec 2026):
 *   blouse = "Patta" | "Back" | "Allover" — the blouse the design is made with (the matching card opens with it).
 *            Allover (owner, 13 Dec 2026): the card prints only NO + Pallu ---- SKT (no C, no blouse column).
 *            AlloverBlouse (owner, 19 Dec 2026): card like Patta / Back, but the one blouse column becomes four:
 *            Front Blouse (fb) · Back Blouse (b) · Sleeve 1 (s1) · Sleeve 2 (s2) · Allover (ao, added the same day).
 *            fb, s1, s2, ao are kept on a row only
 *            when typed, so designs without them keep the Excel shape { p, c, pa, b }.
 *   qty    = { cp, b, pallu, skt } — the C-PALLU / B / PALLU / SKT counts printed on the card (Excel 1 / 1 / 8 / 12)
 * Printed cards are no longer kept (owner, 5 Dec 2026).
 *
 * Card fields (owner, 5 Dec 2026): what the matching card asks for and prints is a list the owner edits
 * (add, rename, delete, move). d.layout = { sideRows, fields: [{ id, label, kind }] }, kinds:
 *   text / number / date — typed on the matching card, printed in the card head
 *   blank   — printed empty in the head (Signature)
 *   side    — a column of the side table at the left of the card (PCS, COLOUR, TON TO TON), sideRows lines
 *   note    — the box under the needles (one at most)
 *   dno / bobbin — filled from the design; can be renamed and moved, never deleted
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Cards = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const KEY = "embos.cards.v1";
  const MAX_NEEDLES = 18;        // the Excel card has needles 1 … 18
  const COLS = ["p", "c", "pa", "b", "fb", "s1", "s2", "ao"];
  const EXTRA = ["fb", "s1", "s2", "ao"]; // Allover Blouse only (owner, 19 Dec 2026)
  // The four blouse columns of an Allover Blouse card, left to right.
  const AB_COLS = Object.freeze([["fb", "Front Blouse"], ["b", "Back Blouse"], ["s1", "Sleeve 1"], ["s2", "Sleeve 2"], ["ao", "Allover"]]);
  /** One needle line in the saved shape: p, c, pa, b always; fb, s1, s2 only when typed. */
  function rowOf(r) {
    const o = { p: clean(r && r.p), c: clean(r && r.c), pa: clean(r && r.pa), b: clean(r && r.b) };
    for (const k of EXTRA) { const v = clean(r && r[k]); if (v) o[k] = v; }
    return o;
  }
  // The four counts printed at the top right of the card (Excel G1, G3, G4, G5), per design.
  // "B" is printed as BLOUSE, and the BLOUSE count may be a word like ALLOVER (owner, 19 Dec 2026)
  const QTY = [["cp", "C-PALLU"], ["b", "BLOUSE"], ["pallu", "PALLU"], ["skt", "SKT"]];
  const MAX_QTY_WORD = 12;
  const DEFAULT_QTY = Object.freeze({ cp: 1, b: 1, pallu: 8, skt: 12 });
  const MAX_QTY = 999;
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  // Printed at the top right of a card with no counts of its own (the Excel's G1, G3, G4, G5).
  const LEGEND = QTY.map(([k, label]) => `${label} = ${DEFAULT_QTY[k]}`);

  const clean = (v) => String(v ?? "").replace(/\s+/g, " ").trim();
  /** Design numbers are compared as trimmed upper-case text: 3116, "3097 D", "121 LACE". */
  const normNo = (v) => {
    if (typeof v === "number" && isFinite(v)) return String(Math.round(v * 1000) / 1000);
    return clean(v).toUpperCase();
  };
  const blank = (v) => clean(v) === "";

  // ---------------------------------------------------------------------------
  // Card fields
  // ---------------------------------------------------------------------------
  const KINDS = {
    text: "Typed text", number: "Number", date: "Date", blank: "Empty box (sign or write by hand)",
    side: "Side table column", note: "Note box under the needles",
    dno: "Design number (from the design)", bobbin: "Bobbin colour (from the design)",
  };
  const FIXED = ["dno", "bobbin"];                              // always on the card
  const HEAD = ["text", "number", "date", "blank", "dno", "bobbin"]; // printed in the card head
  const MAX_LABEL = 30, MAX_HEAD = 12, MAX_SIDE = 5, MAX_SIDE_ROWS = 20, DEFAULT_SIDE_ROWS = 9;
  // The Excel card (MAIN.xlsx Sheet1): PCS | COLOUR | TON TO TON at the left, then PARTY … BOBIN, then NOTE.
  const DEFAULT_FIELDS = Object.freeze([
    { id: "party", label: "PARTY", kind: "text" },
    { id: "challan", label: "Party Challan No.", kind: "text" }, // party challan no. = the lot's challan (owner, 17 Dec 2026)
    { id: "piece", label: "Piece", kind: "number" },
    { id: "dno", label: "D. No.", kind: "dno" },
    { id: "date", label: "Date", kind: "date" },
    { id: "sign", label: "Signature", kind: "blank" },
    { id: "bobin", label: "BOBIN", kind: "bobbin" },
    { id: "pcs", label: "PCS", kind: "side" },
    { id: "colour", label: "COLOUR", kind: "side" },
    { id: "ton", label: "TON TO TON", kind: "side" },
    { id: "note", label: "NOTE", kind: "note" },
  ].map(Object.freeze));
  function defaultLayout() { return { sideRows: DEFAULT_SIDE_ROWS, fields: DEFAULT_FIELDS.map((f) => ({ ...f })), cv: 3 }; }
  const newFieldId = () => "f" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  /** Check a field list typed by the owner. Returns { ok, layout } or { ok: false, error }. */
  function checkLayout(input) {
    const src = input && typeof input === "object" ? input : {};
    const list = Array.isArray(src.fields) ? src.fields : [];
    const fields = [], seen = new Set(), ids = new Set();
    for (const [i, f] of list.entries()) {
      const kind = f && KINDS[f.kind] ? f.kind : null;
      if (!kind) return { ok: false, error: `Field ${i + 1}: choose what kind of field it is.` };
      const label = clean(f.label);
      if (!label) return { ok: false, error: `Field ${i + 1} (${KINDS[kind]}) needs a name.` };
      if (label.length > MAX_LABEL) return { ok: false, error: `"${label.slice(0, 20)}…" is too long: ${MAX_LABEL} letters at most.` };
      const key = label.toUpperCase();
      if (seen.has(key)) return { ok: false, error: `Two fields are called "${label}". Give each field its own name.` };
      seen.add(key);
      let id = clean(f.id) || newFieldId();
      if (ids.has(id)) id = newFieldId();
      ids.add(id);
      fields.push({ id, label, kind });
    }
    for (const k of FIXED) {
      const n = fields.filter((f) => f.kind === k).length;
      if (n !== 1) return { ok: false, error: `The card needs exactly one ${KINDS[k].replace(/ \(.*/, "").toLowerCase()} field.` };
    }
    if (fields.filter((f) => f.kind === "note").length > 1) return { ok: false, error: "Only one note box fits under the needles." };
    if (fields.filter((f) => HEAD.includes(f.kind)).length > MAX_HEAD) return { ok: false, error: `The card head has room for ${MAX_HEAD} fields at most.` };
    if (fields.filter((f) => f.kind === "side").length > MAX_SIDE) return { ok: false, error: `The side table has room for ${MAX_SIDE} columns at most.` };
    const r = Number(clean(src.sideRows));
    if (!Number.isInteger(r) || r < 1 || r > MAX_SIDE_ROWS) return { ok: false, error: `Side table lines: a whole number from 1 to ${MAX_SIDE_ROWS}.` };
    return { ok: true, layout: { sideRows: r, fields, cv: 3 } };
  }
  /** Saved layout, repaired if it is missing or broken (falls back to the Excel card). */
  function normLayout(l) {
    if (!l || typeof l !== "object" || !Array.isArray(l.fields)) return defaultLayout();
    const fixed = l.fields.slice();
    // Owner, 17 Dec 2026: cards saved before this date get the Challan No. field once, after the first typed text
    // field (PARTY). cv: 1 marks a list that already had the chance, so deleting the field later is respected.
    const cv = Number(l.cv) || 0;
    if (cv < 1 && !fixed.some((f) => f && (f.id === "challan" || /challan/i.test(String(f.label || ""))))) {
      const at = fixed.findIndex((f) => f && f.kind === "text");
      fixed.splice(at < 0 ? 0 : at + 1, 0, { id: "challan", label: "Party Challan No.", kind: "text" });
    }
    // cv 3 (owner, 19 Dec 2026): the Khata field (added 17 Dec, cv 2) is taken off the card once.
    // cv: 3 marks a list that already had it removed, so a Khata field the owner adds later stays.
    if (cv < 3) {
      const at = fixed.findIndex((f) => f && f.id === "khata");
      if (at >= 0) fixed.splice(at, 1);
    }
    for (const k of FIXED) if (!fixed.some((f) => f && f.kind === k)) fixed.push({ ...DEFAULT_FIELDS.find((f) => f.kind === k) });
    const res = checkLayout({ sideRows: l.sideRows ?? DEFAULT_SIDE_ROWS, fields: fixed });
    return res.ok ? res.layout : defaultLayout();
  }
  const headFields = (layout) => layout.fields.filter((f) => HEAD.includes(f.kind));
  const sideFields = (layout) => layout.fields.filter((f) => f.kind === "side");
  const noteField = (layout) => layout.fields.find((f) => f.kind === "note") || null;
  /** Card rows on paper (head, needle heading, needles, note), for the print row height. */
  // Job-ticket card (13 Dec 2026): head strip = 1.6 rows per line of 3 fields (at least 2 lines, for the big
  // design number), counts line = 1, needle heading = 1, needles (the side table beside them needs 0.8 row a line),
  // note box = 2. Print shrinks rows further if long text wraps (fitRowHeight in cards-ui.js).
  function cardRows(layout, needles) {
    const others = headFields(layout).filter((f) => f.kind !== "dno").length;
    const head = Math.max(2, Math.ceil(others / 3)) * 1.6;
    const side = sideFields(layout).length ? layout.sideRows * 0.8 : 0;
    const body = 1 + Math.max(Math.max(1, needles), side);
    return Math.round((head + 1 + body + (noteField(layout) ? 2 : 0)) * 10) / 10;
  }

  function empty() { return { v: 2, designs: {}, layout: defaultLayout(), importedAt: null, importInfo: null }; }

  /** A number 0 … 999, decimals allowed like 1.5 (owner, 19 Dec 2026), or null when the text is not one. */
  function qtyNum(v) {
    const t = clean(v);
    if (!/^(\d+(\.\d+)?|\.\d+)$/.test(t)) return null;
    const n = Math.round(Number(t) * 1000) / 1000;
    return n <= MAX_QTY ? n : null;
  }
  /** One count: a number (qtyNum); the BLOUSE count (b) may also be a word in capitals, like ALLOVER. Else null. */
  function qtyVal(k, v) {
    // X = this part is not worked: the count is left off the print card (owner, 22 Dec 2026). Any of the four boxes.
    if (clean(v).toUpperCase() === "X") return "X";
    const n = qtyNum(v);
    if (n !== null || k !== "b") return n;
    const t = clean(v).toUpperCase();
    return t.length <= MAX_QTY_WORD && /^[A-Z0-9][A-Z0-9 .\/+-]*$/.test(t) && /[A-Z]/.test(t) ? t : null;
  }
  function normQty(q) {
    const src = q && typeof q === "object" ? q : {};
    const out = {};
    for (const [k] of QTY) { const n = qtyVal(k, src[k]); out[k] = n === null ? DEFAULT_QTY[k] : n; }
    return out;
  }
  const BLOUSES = ["Patta", "Back", "Allover", "AlloverBlouse"];
  const BLOUSE_LABEL = { Patta: "Patta Blouse", Back: "Back Blouse", Allover: "Allover", AlloverBlouse: "Allover Blouse" };
  /** Patta unless the design only has Back Blouse threads (or Allover Blouse threads: front / sleeves). */
  function guessBlouse(design) {
    const hasPa = design.rows.some((r) => r.pa), hasB = design.rows.some((r) => r.b);
    if (!hasPa && design.rows.some((r) => EXTRA.some((k) => r[k]))) return "AlloverBlouse";
    return hasB && !hasPa ? "Back" : "Patta";
  }

  const MAX_REMARK = 160;
  const remarkOf = (v) => clean(v).slice(0, MAX_REMARK);

  function ensureShape(d) {
    if (!d || typeof d !== "object") return empty();
    if (!d.designs || typeof d.designs !== "object") d.designs = {};
    delete d.history; // printed cards are no longer kept (owner, 5 Dec 2026)
    d.layout = normLayout(d.layout);
    for (const [k, x] of Object.entries(d.designs)) {
      if (!x || !Array.isArray(x.rows)) { delete d.designs[k]; continue; }
      x.no = normNo(x.no || k);
      x.bobbin = clean(x.bobbin).toUpperCase();
      x.rows = x.rows.map(rowOf);
      x.blouse = BLOUSES.includes(x.blouse) ? x.blouse : guessBlouse(x);
      x.qty = normQty(x.qty);
      delete x.cardNote; // old design notes, some filled in by mistake (owner, 26 Dec 2026): dropped
      x.remark = remarkOf(x.remark); // the note typed in the design editor (owner, 28 Dec 2026), printed in the card NOTE box
      if (!x.remark) delete x.remark;
    }
    d.v = 2;
    return d;
  }

  function load(storage) {
    try {
      const s = storage || (typeof localStorage !== "undefined" ? localStorage : null);
      const raw = s && s.getItem(KEY);
      return ensureShape(raw ? JSON.parse(raw) : empty());
    } catch (e) { return empty(); }
  }
  function save(d, storage) {
    try {
      const s = storage || (typeof localStorage !== "undefined" ? localStorage : null);
      if (!s) return false;
      s.setItem(KEY, JSON.stringify(d));
      return true;
    } catch (e) { return false; }
  }

  // ---------------------------------------------------------------------------
  // MAIN.xlsx → designs
  // ---------------------------------------------------------------------------
  /**
   * Read the "Master" sheet (Design No. | Pallu/Skt | C | Patta Blouse | Back Blouse | bobin).
   * Returns { ok, designs, stats } or { ok: false, error }.
   */
  function parseMain(wb, XLSX) {
    const names = wb.SheetNames || [];
    const pickSheet = () => {
      const byName = names.find((n) => /^master$/i.test(clean(n)));
      if (byName) return byName;
      return names.find((n) => {
        const rows = XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: "", blankrows: false });
        return rows.slice(0, 5).some((r) => /design/i.test(String(r[0])));
      });
    };
    const sheet = pickSheet();
    if (!sheet) return { ok: false, error: "This file has no Master sheet with a \"Design No.\" column. Choose MAIN.xlsx." };
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[sheet], { header: 1, defval: "", raw: true, blankrows: true });
    const hi = rows.findIndex((r) => /design/i.test(String(r[0])));
    if (hi < 0) return { ok: false, error: "The Master sheet has no \"Design No.\" heading in column A." };
    const head = rows[hi].map((h) => clean(h).toLowerCase());
    const col = (test, fallback) => { const i = head.findIndex(test); return i >= 0 ? i : fallback; };
    const ci = {
      no: 0,
      p: col((h) => /pallu/.test(h) && !/^c\b/.test(h), 1),
      c: col((h) => h === "c" || h === "c pallu" || h === "c-pallu", 2),
      pa: col((h) => /patta/.test(h), 3),
      b: col((h) => /back/.test(h), 4),
      bobbin: col((h) => /bob/.test(h), 5),
    };
    const designs = {};
    const blocks = {};              // design → list of [first row, last row] blocks, to find designs typed twice
    const stats = { sheet, threadRows: 0, blankRows: 0, spaces: 0, textNos: [], duplicates: [], noBack: [], noPatta: [], noBobbin: [], tooMany: [] };
    let last = null;
    rows.slice(hi + 1).forEach((r, i) => {
      const excelRow = hi + 2 + i;
      const raw = r[ci.no];
      if (blank(raw)) { stats.blankRows++; last = null; return; }
      const no = normNo(raw);
      const cell = (k) => {
        const v = r[ci[k]];
        const s = typeof v === "string" ? v : v === null || v === undefined ? "" : String(v);
        if (s !== s.trim() || /\s{2,}/.test(s)) stats.spaces++;
        return clean(s);
      };
      const row = { p: cell("p"), c: cell("c"), pa: cell("pa"), b: cell("b") };
      const bob = cell("bobbin").toUpperCase();
      if (typeof raw === "string" && !/^\d+$/.test(clean(raw))) { if (!stats.textNos.includes(no)) stats.textNos.push(no); }
      if (!designs[no]) designs[no] = { no, bobbin: "", rows: [] };
      const d = designs[no];
      if (bob && !d.bobbin) d.bobbin = bob;
      if (COLS.some((k) => row[k])) { d.rows.push(row); stats.threadRows++; }
      if (last === no) blocks[no][blocks[no].length - 1][1] = excelRow;
      else (blocks[no] = blocks[no] || []).push([excelRow, excelRow]);
      last = no;
    });
    for (const [no, b] of Object.entries(blocks)) {
      if (b.length > 1) stats.duplicates.push({ no, rows: b.map(([a, z]) => (a === z ? String(a) : `${a}–${z}`)) });
    }
    for (const d of Object.values(designs)) {
      d.blouse = guessBlouse(d);
      d.qty = { ...DEFAULT_QTY };
      if (d.rows.every((r) => !r.b)) stats.noBack.push(d.no);
      if (d.rows.every((r) => !r.pa)) stats.noPatta.push(d.no);
      if (!d.bobbin) stats.noBobbin.push(d.no);
      if (needleCount(d) > MAX_NEEDLES) stats.tooMany.push(d.no);
      const dup = stats.duplicates.find((x) => x.no === d.no);
      if (dup) d.note = `Typed twice in MAIN.xlsx (rows ${dup.rows.join(" and ")}): both kept, as the Excel card shows them.`;
    }
    stats.designs = Object.keys(designs).length;
    if (!stats.designs) return { ok: false, error: "No designs found in the Master sheet." };
    return { ok: true, designs, stats };
  }

  /** Put the designs read from MAIN.xlsx into the saved data (replaces the design list). */
  function applyImport(d, parsed, fileName) {
    const before = d.designs || {};
    d.designs = parsed.designs;
    for (const [no, x] of Object.entries(d.designs)) if (before[no] && before[no].remark) x.remark = before[no].remark; // the Excel has no design note: keep the typed one
    d.importedAt = new Date().toISOString();
    d.importInfo = { file: fileName || "MAIN.xlsx", designs: parsed.stats.designs, threadRows: parsed.stats.threadRows };
    return d;
  }

  // ---------------------------------------------------------------------------
  // The card
  // ---------------------------------------------------------------------------
  function column(design, k) { return (design ? design.rows : []).map((r) => r[k]).filter((v) => !blank(v)); }
  function needleCount(design) { return Math.max(0, ...COLS.map((k) => column(design, k).length)); }

  /**
   * The needle list of a card, like the Excel: blouse = "Patta" or "Back".
   * Returns { needles: [{ n, p, c, blouse }], count, blouseLabel }.
   */
  function card(design, blouse) {
    if (blouse === "AlloverBlouse") {
      // Allover Blouse: Pallu / SKT, C, then Front Blouse · Back Blouse · Sleeve 1 · Sleeve 2 · Allover, each column on its own
      const p = column(design, "p"), c = column(design, "c"), cols = AB_COLS.map(([k]) => column(design, k));
      const count = Math.max(p.length, c.length, ...cols.map((x) => x.length));
      const needles = [];
      for (let i = 0; i < count; i++) needles.push({ n: i + 1, p: p[i] || "", c: c[i] || "", blouse: "", ab: cols.map((x) => x[i] || "") });
      return { needles, count, blouseLabel: "Allover Blouse", abCols: AB_COLS.map(([, l]) => l) };
    }
    if (blouse === "Allover") {
      // Allover: only the Pallu / SKT threads, one needle each
      const p = column(design, "p");
      return { needles: p.map((t, i) => ({ n: i + 1, p: t, c: "", blouse: "" })), count: p.length, blouseLabel: "Allover", allover: true };
    }
    const bk = blouse === "Back" ? "b" : "pa";
    const p = column(design, "p"), c = column(design, "c"), bl = column(design, bk);
    const count = Math.max(p.length, c.length, bl.length);
    const needles = [];
    for (let i = 0; i < count; i++) needles.push({ n: i + 1, p: p[i] || "", c: c[i] || "", blouse: bl[i] || "" });
    return { needles, count, blouseLabel: blouse === "Back" ? "Back Blouse" : "Patta Blouse" };
  }

  /** The four counts printed on the card: ["C-PALLU = 1", "BLOUSE = 1", "PALLU = 8", "SKT = 12"]. */
  function legend(design) {
    const q = normQty(design && design.qty);
    return QTY.filter(([k]) => q[k] !== "X").map(([k, label]) => `${label} = ${q[k]}`); // X = not worked, not printed
  }

  /** Things to look at for a design, in plain words. */
  function checks(design) {
    if (!design) return [];
    const out = [];
    if (!needleCount(design)) out.push("No threads entered");
    if (!column(design, "b").length) out.push("No Back Blouse threads");
    if (!column(design, "pa").length) out.push("No Patta Blouse threads");
    if (!design.bobbin) out.push("No bobbin colour");
    if (needleCount(design) > MAX_NEEDLES) out.push(`More than ${MAX_NEEDLES} needles`);
    if (design.note) out.push(design.note);
    return out;
  }

  // ---------------------------------------------------------------------------
  // Find, edit, copy, delete
  // ---------------------------------------------------------------------------
  const byNo = (a, b) => a.localeCompare(b, "en", { numeric: true });
  function list(d) { return Object.values(d.designs).sort((a, b) => byNo(a.no, b.no)); }
  function get(d, no) { return d.designs[normNo(no)] || null; }

  /** Designs matching typed text: exact first, then starting with it, then containing it. */
  function search(d, q, limit = 12) {
    const t = normNo(q);
    if (!t) return [];
    const all = list(d);
    const exact = all.filter((x) => x.no === t);
    const starts = all.filter((x) => x.no !== t && x.no.startsWith(t));
    const has = all.filter((x) => !x.no.startsWith(t) && x.no.includes(t));
    return exact.concat(starts, has).slice(0, limit);
  }

  /**
   * Save a design from the editor. oldNo = the number it had (null for a new design).
   * Returns { ok, design } or { ok: false, error }.
   */
  function saveDesign(d, oldNo, input) {
    const no = normNo(input.no);
    if (!no) return { ok: false, error: "Type the design number." };
    const old = oldNo ? normNo(oldNo) : null;
    if (no !== old && d.designs[no]) return { ok: false, error: `Design ${no} is already in the list. Open it from the list, or use another number.` };
    const rows = (input.rows || []).map(rowOf).filter((r) => COLS.some((k) => r[k]));
    if (!rows.length) return { ok: false, error: "Type at least one thread." };
    const blouse = BLOUSES.includes(input.blouse) ? input.blouse : null;
    if (!blouse) return { ok: false, error: "Choose Patta Blouse, Back Blouse, Allover or Allover Blouse." };
    const qty = {};
    for (const [k, label] of QTY) {
      const n = qtyVal(k, input.qty && input.qty[k]);
      if (n === null) return { ok: false, error: k === "b"
        ? `${label}: type a number like 1 or 1.5, a word like ALLOVER (${MAX_QTY_WORD} letters at most), or X when it is not worked.`
        : `${label}: type a number from 0 to ${MAX_QTY}, like 8 or 1.5, or X when it is not worked.` };
      qty[k] = n;
    }
    // Any one thread is enough for every blouse (owner, 22 Dec 2026: "only Pallu ---- SKT typed must be allowed");
    // the print card shows only the columns that have threads. Allover still needs Pallu / SKT: it prints nothing else.
    if (blouse === "Allover" && !rows.some((r) => r.p)) return { ok: false, error: "Allover prints only Pallu / SKT: type at least one Pallu / SKT thread." };
    const design = { no, bobbin: clean(input.bobbin).toUpperCase(), blouse, qty, rows };
    if (needleCount(design) > MAX_NEEDLES) return { ok: false, error: `A card has ${MAX_NEEDLES} needles at most. This design has ${needleCount(design)}.` };
    const prev = old ? d.designs[old] : null;
    const remark = remarkOf(input.remark === undefined ? prev && prev.remark : input.remark);
    if (remark) design.remark = remark;
    if (prev && prev.note && no === old) design.note = prev.note;
    if (old && old !== no) delete d.designs[old];
    d.designs[no] = design;
    return { ok: true, design };
  }


  function deleteDesign(d, no) { const k = normNo(no); const had = !!d.designs[k]; delete d.designs[k]; return had; }

  function copyDesign(d, fromNo, newNo) {
    const src = get(d, fromNo);
    if (!src) return { ok: false, error: "Design not found." };
    return saveDesign(d, null, { no: newNo, bobbin: src.bobbin, blouse: src.blouse, qty: { ...src.qty }, rows: src.rows.map((r) => ({ ...r })), remark: src.remark });
  }

  /** Bobbin colours used so far (for the pick list), A to Z. */
  function bobbins(d) { return [...new Set(list(d).map((x) => x.bobbin).filter(Boolean))].sort(); }
  // The bobbin colours of the owner's MAIN.xlsx, offered when no design with a bobbin is saved yet (owner, 17 Dec 2026)
  const DEFAULT_BOBBINS = Object.freeze(["WHITE", "CHIKU", "DARK CHIKU", "L-CHIKU", "COFFEE", "MARRON", "TON TO TON"]);
  /** Bobbin colours to pick from: the ones used in saved designs, else the usual ones. */
  function bobbinChoices(d) { const b = bobbins(d); return b.length ? b : DEFAULT_BOBBINS.slice(); }
  /**
   * Every thread already used in any design, any part (Pallu / SKT, C Pallu, Patta, Back), once each, in number
   * order (8 before 10). For the "pick or type" list on the needle boxes (owner, 5 Dec 2026).
   */
  function threads(d) {
    const set = new Set();
    for (const x of list(d)) for (const r of x.rows || []) for (const k of COLS) if (!blank(r[k])) set.add(String(r[k]).trim());
    return [...set].sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }));
  }

  /** Search key: upper case without spaces, dashes, colons or dots ("48-D:-ROYAL" → "48DROYAL"). */
  const tkey = (s) => String(s || "").toUpperCase().replace(/[\s\-:.]+/g, "");
  /** Number of a thread code, without letters in front or leading zeros ("M441-VISCO+" → "441", "04 VISCO+" → "4"). */
  function tcode(s) { const m = String(s || "").toUpperCase().match(/^[A-Z]{0,3}[\s-]?0*(\d+)/); return m ? m[1] : ""; }
  /**
   * Threads matching what is typed in a needle box, best first (owner, 6 Dec 2026: the browser list matched "4"
   * anywhere, in random order). Every typed word must be in the name (spaces, dashes and colons ignored). Order:
   * 1 same name · 2 same code number ("4" → 04 VISCO+) · 3 name starts with it ("4" → 48D ROYAL) · 4 code number
   * starts with it ("4" → M441 VISCO+, K422 D KIRAN) · 5 a word starts with it · 6 anywhere. Number order inside each.
   */
  function rankThreads(all, q, limit = 50) {
    const words = String(q || "").toUpperCase().split(/[\s\-:\/]+/).filter(Boolean);
    if (!words.length) return [];
    const qk = tkey(q), qn = /^\d+$/.test(qk) ? String(Number(qk)) : null, w0 = tkey(words[0]);
    const out = [];
    for (const t of all) {
      const k = tkey(t);
      if (!words.every((w) => k.includes(tkey(w)))) continue;
      const code = tcode(t);
      const tier = k === qk ? 0 : qn && code === qn ? 1 : k.startsWith(qk) ? 2 : qn && code.startsWith(qn) ? 3
        : String(t).toUpperCase().split(/[\s\-:\/+()]+/).some((x) => x.startsWith(w0)) ? 4 : 5;
      out.push({ t, tier });
    }
    out.sort((a, b) => a.tier - b.tier || a.t.localeCompare(b.t, undefined, { numeric: true, sensitivity: "base" }));
    return out.slice(0, limit).map((x) => x.t);
  }

  /** Counts for the dashboard filters. */
  function summary(d) {
    const all = list(d);
    return {
      designs: all.length,
      needles: all.reduce((n, x) => n + needleCount(x), 0),
      patta: all.filter((x) => x.blouse === "Patta").length,
      back: all.filter((x) => x.blouse === "Back").length,
      allover: all.filter((x) => x.blouse === "Allover").length,
      alloverBlouse: all.filter((x) => x.blouse === "AlloverBlouse").length,
      bobbins: bobbins(d).length,
    };
  }

  /** "2026-12-03" → "03-Dec-26", the Excel card's date format (dd-mmm-yy). */
  function fmtDate(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
    if (!m) return "";
    return `${m[3]}-${MONTHS[Number(m[2]) - 1]}-${m[1].slice(2)}`;
  }

  return {
    KEY, BLOUSES, BLOUSE_LABEL, COLS, AB_COLS, MAX_NEEDLES, MAX_QTY, QTY, DEFAULT_QTY, LEGEND, empty, ensureShape, load, save, normNo,
    KINDS, FIXED, HEAD, MAX_REMARK, MAX_SIDE_ROWS, DEFAULT_FIELDS, defaultLayout, checkLayout, normLayout, headFields, sideFields, noteField, cardRows,
    parseMain, applyImport, card, column, needleCount, checks, legend, normQty, qtyVal, guessBlouse,
    list, get, search, saveDesign, deleteDesign, copyDesign, bobbins, bobbinChoices, DEFAULT_BOBBINS, threads, rankThreads, summary, fmtDate,
  };
});
