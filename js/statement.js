/*
 * EmbOS · Statements (owner, 26 Dec 2026): the bank statement books. One workbook per company, one sheet per month,
 * Deposit on the left and Withdraw on the right. Pure logic, no page code.
 * Data: { v, seq, rows: [{ id, co, month, side: "dep"|"wd", amount, party, bill, cno, bank, date, note, src }],
 *         openings: { "SA|2026-04": 180806.62 }, imports: [] }
 * A month's opening balance is the month before's closing. Only the first month of a company keeps its own opening.
 * One list for all 5 companies, saved apart from the other sections.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Statement = api;
})(typeof self !== "undefined" ? self : this, function () {
  const KEY = "embos.statement.v1";
  const COS = ["ST", "SI", "SA", "VF", "MC"];
  const CO_NAME = { ST: "Shiv Trends", SI: "Shiv Impex", SA: "Shiv Art", MC: "Maa Chehar", VF: "Veer Fashion" };
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const MAX = 100, MAX_NOTE = 200, MAX_AMOUNT = 1e9;

  const clean = (v) => String(v ?? "").replace(/\s+/g, " ").trim();
  const up = (v) => clean(v).toUpperCase();
  const r2 = (n) => Math.round(n * 100) / 100;
  const isMonth = (v) => /^\d{4}-(0[1-9]|1[0-2])$/.test(String(v || ""));
  const isIso = (v) => /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(String(v || ""));
  const fail = (field, error) => ({ ok: false, field, error });
  /** "₹ 1,80,806.62" → 180806.62; "" or not a number → null. */
  const money = (v) => { const t = clean(v).replace(/[₹,\s]/g, ""); if (!t) return null; const n = Number(t); return Number.isFinite(n) && Math.abs(n) <= MAX_AMOUNT ? r2(n) : null; };
  const fmtMonth = (ym) => (isMonth(ym) ? `${MONTHS[Number(ym.slice(5)) - 1]} ${ym.slice(0, 4)}` : "");
  const fmtDate = (iso) => (isIso(iso) ? `${iso.slice(8)} ${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(2, 4)}` : "");
  const fyOf = (ym) => Number(ym.slice(0, 4)) - (Number(ym.slice(5)) < 4 ? 1 : 0);

  const empty = () => ({ v: 1, seq: 0, rows: [], openings: {}, imports: [] });
  const text = (v, n = MAX) => up(v).slice(0, n);
  function ensureShape(d) {
    const out = d && typeof d === "object" ? d : empty();
    out.rows = (Array.isArray(out.rows) ? out.rows : []).filter((x) => x && COS.includes(x.co) && isMonth(x.month) && money(x.amount) !== null).map((x) => ({
      id: String(x.id || ""), co: x.co, month: x.month, side: x.side === "wd" ? "wd" : "dep", amount: money(x.amount), party: text(x.party), bill: text(x.bill),
      cno: text(x.cno), bank: text(x.bank), date: isIso(x.date) ? x.date : "", note: text(x.note, MAX_NOTE), src: x.src === "xl" ? "xl" : "",
    }));
    let seq = Number(out.seq) || 0;
    for (const x of out.rows) seq = Math.max(seq, Number(x.id.replace(/^S/, "")) || 0);
    for (const x of out.rows) if (!x.id) x.id = "S" + ++seq;
    out.seq = seq;
    const op = {};
    for (const [k, v] of Object.entries(out.openings || {})) { const [co, m] = k.split("|"); if (COS.includes(co) && isMonth(m) && money(v) !== null) op[k] = money(v); }
    out.openings = op;
    if (!Array.isArray(out.imports)) out.imports = [];
    out.v = 1;
    return out;
  }
  function load(storage) {
    const st = storage || (typeof localStorage !== "undefined" ? localStorage : null);
    try { const t = st && st.getItem(KEY); return ensureShape(t ? JSON.parse(t) : empty()); } catch (e) { return empty(); }
  }
  function save(d, storage) {
    const st = storage || (typeof localStorage !== "undefined" ? localStorage : null);
    try { st.setItem(KEY, JSON.stringify(d)); return true; } catch (e) { return false; }
  }

  // ---------------------------------------------------------------------------
  // Rows
  // ---------------------------------------------------------------------------
  /** Add (no id) or change one row. Returns { ok, row } or { ok:false, field, error }. */
  function saveRow(d, src, id) {
    const old = id ? d.rows.find((x) => x.id === id) : null;
    if (id && !old) return fail("", "This line is no longer in the list.");
    if (!COS.includes(src.co)) return fail("co", "Choose the company.");
    const amount = money(src.amount);
    if (amount === null || amount <= 0) return fail("amount", "Amount: a number above 0.");
    if (!clean(src.party)) return fail("party", "Type the particular.");
    const date = clean(src.date);
    if (!isIso(date)) return fail("date", "Choose the date.");
    for (const k of ["party", "bill", "cno", "bank"]) if (clean(src[k]).length > MAX) return fail(k, `Too long (${MAX} letters at most).`);
    if (clean(src.note).length > MAX_NOTE) return fail("note", `Note is too long (${MAX_NOTE} letters at most).`);
    const month = isMonth(src.month) ? src.month : date.slice(0, 7);
    const row = { id: old ? old.id : "S" + ++d.seq, co: src.co, month, side: src.side === "wd" ? "wd" : "dep", amount, party: text(src.party), bill: text(src.bill),
      cno: text(src.cno), bank: src.side === "wd" ? "" : text(src.bank), date, note: text(src.note, MAX_NOTE), src: old ? old.src : "" };
    if (old) d.rows[d.rows.indexOf(old)] = row; else d.rows.push(row);
    return { ok: true, row };
  }
  function removeRow(d, id) {
    const i = d.rows.findIndex((x) => x.id === id);
    if (i < 0) return false;
    d.rows.splice(i, 1);
    return true;
  }

  // ---------------------------------------------------------------------------
  // Balances
  // ---------------------------------------------------------------------------
  /** Months of a company that have rows or a typed opening, oldest first. */
  const months = (d, co) => [...new Set([...d.rows.filter((x) => x.co === co).map((x) => x.month), ...Object.keys(d.openings).filter((k) => k.startsWith(co + "|")).map((k) => k.slice(3))])].sort();
  const sum = (list) => r2(list.reduce((n, x) => n + x.amount, 0));
  /**
   * One month of one company: { opening, dep: [rows], wd: [rows], in, out, closing, first, book }.
   * book = the opening written in the imported Excel when it is not the carried one (else null).
   */
  function monthSheet(d, co, month) {
    const all = months(d, co);
    const first = !all.length || month <= all[0];
    let opening = 0;
    if (first) opening = d.openings[`${co}|${month}`] || 0;
    else {
      const start = all[0];
      opening = d.openings[`${co}|${start}`] || 0;
      for (const x of d.rows) if (x.co === co && x.month < month) opening += x.side === "dep" ? x.amount : -x.amount;
      opening = r2(opening);
    }
    const inMonth = d.rows.filter((x) => x.co === co && x.month === month);
    const order = (a, b) => (a.date || "9999").localeCompare(b.date || "9999") || Number(a.id.slice(1)) - Number(b.id.slice(1));
    const dep = inMonth.filter((x) => x.side === "dep").sort(order), wd = inMonth.filter((x) => x.side === "wd").sort(order);
    const inn = sum(dep), out = sum(wd);
    const own = d.openings[`${co}|${month}`];
    return { co, month, opening, dep, wd, in: inn, out, closing: r2(opening + inn - out), first, book: !first && own !== undefined && Math.abs(own - opening) > 0.005 ? own : null };
  }
  /** Balance of a company after its last month (null when it has nothing). */
  function balance(d, co) { const m = months(d, co); return m.length ? monthSheet(d, co, m[m.length - 1]).closing : null; }
  function setOpening(d, co, month, v) {
    const n = money(v);
    if (n === null) return fail("opening", "Opening balance: a number.");
    d.openings[`${co}|${month}`] = n;
    return { ok: true };
  }
  const years = (d) => [...new Set([...d.rows.map((x) => fyOf(x.month)), ...Object.keys(d.openings).map((k) => fyOf(k.slice(3)))])].sort((a, b) => b - a);
  /** The Dashboard of a financial year, for one company or "" = all. */
  function year(d, co, fy) {
    const rows = d.rows.filter((x) => fyOf(x.month) === fy && (!co || x.co === co));
    const dep = rows.filter((x) => x.side === "dep"), wd = rows.filter((x) => x.side === "wd");
    const parties = (list) => {
      const m = new Map();
      for (const x of list) { const g = m.get(x.party) || { party: x.party || "—", lines: 0, amount: 0 }; g.lines++; g.amount = r2(g.amount + x.amount); m.set(x.party, g); }
      return [...m.values()].sort((a, b) => b.amount - a.amount || a.party.localeCompare(b.party));
    };
    const cos = COS.map((c) => ({ co: c, months: months(d, c).filter((m) => fyOf(m) === fy), balance: balance(d, c),
      in: sum(d.rows.filter((x) => x.co === c && x.side === "dep" && fyOf(x.month) === fy)), out: sum(d.rows.filter((x) => x.co === c && x.side === "wd" && fyOf(x.month) === fy)) }));
    const list = [...new Set((co ? [co] : COS).flatMap((c) => months(d, c)).filter((m) => fyOf(m) === fy))].sort().map((m) => {
      const s = (co ? [co] : COS).filter((c) => months(d, c).length && months(d, c)[0] <= m).map((c) => monthSheet(d, c, m));
      const add = (k) => r2(s.reduce((n, x) => n + x[k], 0));
      return { month: m, opening: add("opening"), in: add("in"), out: add("out"), closing: add("closing") };
    });
    // Balance at the start of the year: of the first month in it, else what the earlier years closed with.
    const opening = r2((co ? [co] : COS).reduce((n, c) => {
      const m = months(d, c), here = m.find((x) => fyOf(x) === fy), before = m.filter((x) => fyOf(x) < fy).pop();
      return n + (here ? monthSheet(d, c, here).opening : before ? monthSheet(d, c, before).closing : 0);
    }, 0));
    return { opening, closing: r2(opening + sum(dep) - sum(wd)), in: sum(dep), out: sum(wd), lines: rows.length, balance: r2(cos.filter((c) => !co || c.co === co).reduce((n, c) => n + (c.balance || 0), 0)), cos, months: list, from: parties(dep), to: parties(wd) };
  }

  // ---------------------------------------------------------------------------
  // Excel: "SHIV ART 2026-27.xlsx", sheets like APRIL-26
  // ---------------------------------------------------------------------------
  const MON3 = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
  /** "APRIL-26" → "2026-04"; else "". */
  function sheetMonth(name) {
    const m = /^([A-Z]+)[\s.\-_']*(\d{2}|\d{4})$/.exec(up(name));
    const i = m ? MON3.indexOf(m[1].slice(0, 3)) : -1;
    return i < 0 ? "" : `${m[2].length === 2 ? "20" + m[2] : m[2]}-${String(i + 1).padStart(2, "0")}`;
  }
  const coFromText = (t) => {
    const u = up(t).replace(/[^A-Z]/g, "");
    return u.includes("SHIVTREND") ? "ST" : u.includes("SHIVIMPEX") ? "SI" : u.includes("SHIVART") ? "SA" : u.includes("MAACHEHAR") ? "MC" : u.includes("VEERFASHION") ? "VF" : "";
  };
  function toIso(v, XLSX) {
    if (typeof v === "number" && v > 20000 && v < 80000) { const p = XLSX.SSF.parse_date_code(v); return `${p.y}-${String(p.m).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`; }
    const t = up(v);
    let m = /^(\d{1,2})[-/. ](\d{1,2}|[A-Z]{3,})[-/. ](\d{2}|\d{4})$/.exec(t);
    if (!m) return "";
    const mo = /^\d/.test(m[2]) ? Number(m[2]) : MON3.indexOf(m[2].slice(0, 3)) + 1;
    const iso = `${m[3].length === 2 ? "20" + m[3] : m[3]}-${String(mo).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
    return isIso(iso) ? iso : "";
  }
  /** Read a workbook. Returns { ok, co, months, rows, openings, skipped } or { ok:false, error }. */
  function parseBook(wb, XLSX, fileName) {
    const out = { ok: true, co: coFromText(fileName), months: [], rows: [], openings: {}, skipped: 0 };
    for (const name of wb.SheetNames) {
      const month = sheetMonth(name), ws = wb.Sheets[name];
      if (!month || !ws || !ws["!ref"]) continue;
      const R = XLSX.utils.decode_range(ws["!ref"]);
      const cell = (r, c) => (c === undefined ? undefined : ws[XLSX.utils.encode_cell({ r, c })]);
      const val = (r, c) => { const x = cell(r, c); return x === undefined || x.v === undefined ? "" : x.v; };
      let head = -1;
      for (let r = 0; r <= Math.min(R.e.r, 10) && head < 0; r++) { let n = 0; for (let c = 0; c <= R.e.c; c++) if (up(val(r, c)) === "AMOUNT") n++; if (n >= 1) head = r; }
      if (head < 0) continue;
      const starts = [];
      for (let c = 0; c <= R.e.c; c++) if (up(val(head, c)) === "AMOUNT") starts.push(c);
      const sides = starts.slice(0, 2).map((s, i) => {
        const end = i === 0 && starts[1] !== undefined ? starts[1] : R.e.c + 1, col = {};
        for (let c = s; c < end; c++) {
          const h = up(val(head, c)).replace(/[^A-Z]/g, "");
          const k = h === "AMOUNT" ? "amount" : h === "PARTICULAR" || h === "PARTICULARS" ? "party" : h === "BILLNO" ? "bill" : h === "CNO" ? "cno" : h === "BN" ? "bank" : h === "DATE" ? "date" : h === "NOTE" ? "note" : "";
          if (k && col[k] === undefined) col[k] = c;
        }
        return { side: i === 0 ? "dep" : "wd", col };
      });
      if (!out.co) for (let r = 0; r < head && !out.co; r++) for (let c = 0; c <= R.e.c && !out.co; c++) out.co = coFromText(val(r, c));
      out.months.push(month);
      for (const { side, col } of sides) {
        for (let r = head + 1; r <= R.e.r; r++) {
          const a = cell(r, col.amount), party = up(val(r, col.party));
          if (a && a.f && /^\s*SUM\s*\(/i.test(a.f)) continue; // the total line
          const amount = money(val(r, col.amount));
          if (/^(BALANCE|TOTAL)\b/.test(party)) continue;
          if (side === "dep" && /^OPENING\b/.test(party)) { if (amount !== null) out.openings[month] = amount; continue; }
          if (amount === null || amount === 0) { if (party) out.skipped++; continue; }
          out.rows.push({ month, side, amount, party, bill: up(val(r, col.bill)), cno: up(val(r, col.cno)), bank: up(val(r, col.bank)),
            date: toIso(val(r, col.date), XLSX), note: up(val(r, col.note)) });
        }
      }
    }
    if (!out.months.length) return { ok: false, error: "No month sheet with an AMOUNT column was found (sheets like APRIL-26)." };
    return out;
  }
  /** Lines typed here that look the same as a line in the book: they would be counted twice. */
  const doubles = (d, p, co) => d.rows.filter((x) => x.co === co && x.src !== "xl" && p.rows.some((y) => y.side === x.side && y.amount === x.amount && y.date === x.date)).length;
  /** Put a read book into the data: the book's months replace what was imported before; typed lines stay. */
  function applyBook(d, p, co, fileName) {
    const ms = new Set(p.months);
    const before = d.rows.length;
    d.rows = d.rows.filter((x) => !(x.co === co && x.src === "xl" && ms.has(x.month)));
    const replaced = before - d.rows.length;
    for (const x of p.rows) d.rows.push({ ...x, co, id: "S" + ++d.seq, src: "xl" });
    for (const m of p.months) { if (p.openings[m] !== undefined) d.openings[`${co}|${m}`] = p.openings[m]; else delete d.openings[`${co}|${m}`]; }
    d.imports.push({ at: new Date().toISOString(), file: clean(fileName).slice(0, 120), co, rows: p.rows.length, months: p.months });
    return { added: p.rows.length, replaced };
  }

  return { KEY, COS, CO_NAME, empty, ensureShape, load, save, money, fmtMonth, fmtDate, fyOf, saveRow, removeRow, months, monthSheet, balance, setOpening, years, year,
    sheetMonth, coFromText, parseBook, doubles, applyBook };
});
