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

  /**
   * Outstanding (owner, 27 Dec 2026), kept beside the rows:
   *   pays — { deposit id: { bill key: [received, less] } }: which bills a deposit paid; less = discount, never to come
   *   hand — { bill key: amount }: marked paid by hand (cash, or a bank book that is not here)
   *   skip — { deposit id: true }: not a bill payment
   *   old  — bills typed here because they are not in Jobwork (last year): { id, co, party, bill, date, amount }
   */
  const empty = () => ({ v: 1, seq: 0, rows: [], openings: {}, imports: [], pays: {}, hand: {}, skip: {}, old: [] });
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
    const deposits = new Set(out.rows.filter((x) => x.side === "dep").map((x) => x.id)), pays = {}, hand = {}, skip = {};
    for (const [id, m] of Object.entries(out.pays || {})) {
      if (!deposits.has(id)) continue;
      const ok = Object.entries(m || {}).map(([k, v]) => [k, (Array.isArray(v) ? v : []).map(money)]).filter(([, v]) => v[0] >= 0 && v[1] >= 0 && v[0] + v[1] > 0);
      if (ok.length) pays[id] = Object.fromEntries(ok);
    }
    for (const [k, v] of Object.entries(out.hand || {})) if (money(v) > 0) hand[k] = money(v);
    for (const id of Object.keys(out.skip || {})) if (deposits.has(id)) skip[id] = true;
    out.pays = pays; out.hand = hand; out.skip = skip;
    out.old = (Array.isArray(out.old) ? out.old : []).filter((x) => x && x.id && COS.includes(x.co) && isIso(x.date) && money(x.amount) > 0)
      .map((x) => ({ id: String(x.id), co: x.co, party: text(x.party), bill: text(x.bill), date: x.date, amount: money(x.amount) }));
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
    // the bills it paid stay ticked only while the line still fits them
    const mine = old && d.pays[old.id];
    const unticked = !!mine && (old.co !== row.co || row.side !== "dep" || old.party !== row.party || row.amount < r2(Object.values(mine).reduce((n, v) => n + v[0], 0)));
    if (unticked) delete d.pays[old.id];
    return { ok: true, row, unticked };
  }
  function removeRow(d, id) {
    const i = d.rows.findIndex((x) => x.id === id);
    if (i < 0) return false;
    d.rows.splice(i, 1);
    delete d.pays[id]; delete d.skip[id];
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
    const out = d.rows.filter((x) => x.co === co && x.src === "xl" && ms.has(x.month));
    d.rows = d.rows.filter((x) => !out.includes(x));
    const replaced = before - d.rows.length;
    // A line that was there before keeps its id, so the bills ticked for it stay ticked. First the lines that are
    // the same in everything, then the ones with the same amount and date (a name or bill number was corrected).
    const ids = p.rows.map(() => ""), same = (keys) => p.rows.forEach((x, i) => {
      if (ids[i]) return;
      const k = out.findIndex((y) => keys.every((f) => (x[f] || "") === (y[f] || "")));
      if (k >= 0) ids[i] = out.splice(k, 1)[0].id;
    });
    same(["month", "side", "amount", "date", "party", "bill", "cno", "bank"]); same(["month", "side", "amount", "date"]);
    p.rows.forEach((x, i) => d.rows.push({ ...x, co, id: ids[i] || "S" + ++d.seq, src: "xl" }));
    const unticked = out.filter((x) => d.pays[x.id]).length;
    for (const x of out) { delete d.pays[x.id]; delete d.skip[x.id]; }
    for (const m of p.months) { if (p.openings[m] !== undefined) d.openings[`${co}|${m}`] = p.openings[m]; else delete d.openings[`${co}|${m}`]; }
    d.imports.push({ at: new Date().toISOString(), file: clean(fileName).slice(0, 120), co, rows: p.rows.length, months: p.months });
    return { added: p.rows.length, replaced, unticked };
  }

  // ---------------------------------------------------------------------------
  // Outstanding: bills of Jobwork (and old ones typed here) less what deposits paid. J = the Jobwork module.
  // Names and numbers are only compared, nothing in Jobwork is changed.
  // ---------------------------------------------------------------------------
  const squash = (v) => up(v).replace(/[^A-Z0-9]/g, "");
  const seen = new Map(); // a name always gives the same key: worked out once
  const nameKey = (J, v) => { if (!seen.has(v)) seen.set(v, squash(J.splitParty(v).party)); return seen.get(v); };
  const byAge = (a, b) => a.date.localeCompare(b.date) || (parseInt(a.no, 10) || 0) - (parseInt(b.no, 10) || 0) || a.key.localeCompare(b.key);
  /** The bill a Jobwork line belongs to. */
  const billKey = (J, l) => { const month = l.month || l.date.slice(0, 7); return [l.co, fyOf(month), J.billText(l) || "~" + month, nameKey(J, l.party)].join("|"); };
  /** Every bill: lines with the same company, year, number and party are one bill. Lines without a number: one per month. */
  function bills(d, J, lines) {
    const map = new Map();
    for (const l of lines) {
      const amount = J.saleAmt(l), month = l.month || l.date.slice(0, 7);
      if (!amount || !isMonth(month)) continue;
      const no = J.billText(l), pk = nameKey(J, l.party), key = billKey(J, l);
      const b = map.get(key) || { key, co: l.co, no, party: l.party, pk, date: "", month, amount: 0, old: "" };
      b.amount = r2(b.amount + amount);
      if (l.date && (!b.date || l.date < b.date)) b.date = l.date;
      map.set(key, b);
    }
    for (const x of d.old) map.set("OLD|" + x.id, { key: "OLD|" + x.id, co: x.co, no: x.bill, party: x.party, pk: nameKey(J, x.party), date: x.date, month: x.date.slice(0, 7), amount: x.amount, old: x.id });
    return [...map.values()].map((b) => ({ ...b, date: b.date || b.month + "-01" })).sort(byAge);
  }
  /** Bill numbers written in a statement line, picked from a list of bills: "137", "4, 6", "4*10" or "4-10" (4 to 10). */
  function billsNamed(t, list) {
    const all = up(t), whole = list.filter((b) => b.no && squash(b.no) === squash(all));
    if (!all || whole.length) return whole;
    const out = new Set();
    for (const part of all.split(/[,&+\s]+|\bAND\b/).filter(Boolean)) {
      const range = /^(\d+)[*-](\d+)$/.exec(part);
      for (const b of list) {
        if (!b.no) continue;
        if (range ? /^\d+$/.test(b.no) && Number(b.no) >= Number(range[1]) && Number(b.no) <= Number(range[2]) : squash(b.no) === squash(part)) out.add(b);
      }
    }
    return [...out];
  }
  /**
   * Everything the Outstanding page shows.
   *   bills — each with paid (deposits), less (discount), hand, due and from [{ id, amount, less }]
   *   deps  — each deposit with used, free, pk (party key of its bills), skip, suggest [bill keys], exact (suggestion = its amount)
   */
  function outstanding(d, J, lines, without) {
    const list = bills(d, J, lines).map((b) => ({ ...b, paid: 0, less: 0, hand: 0, from: [] })), by = new Map(list.map((b) => [b.key, b]));
    const alias = new Map(); // "ROMSHAY" was ticked on bills of "ROMSHAY FASHION": use that party the next time
    const rows = d.rows.filter((x) => x.side === "dep"), used = new Map();
    for (const x of rows) {
      if (x.id === without) continue;
      for (const [k, [amount, less]] of Object.entries(d.pays[x.id] || {})) {
        const b = by.get(k);
        if (!b) continue; // the bill is no longer in Jobwork: its money is free again
        b.paid = r2(b.paid + amount); b.less = r2(b.less + less); b.from.push({ id: x.id, amount, less });
        used.set(x.id, r2((used.get(x.id) || 0) + amount));
        alias.set(x.co + "|" + nameKey(J, x.party), b.pk);
      }
    }
    for (const b of list) {
      const rest = Math.max(0, r2(b.amount - b.paid - b.less));
      b.hand = Math.min(rest, d.hand[b.key] || 0); b.due = r2(rest - b.hand);
    }
    const own = new Set(COS.map((c) => nameKey(J, CO_NAME[c])));
    const deps = rows.map((x) => {
      const mine = nameKey(J, x.party), pk = alias.get(x.co + "|" + mine) || mine, free = r2(x.amount - (used.get(x.id) || 0));
      const open = list.filter((b) => b.co === x.co && b.pk === pk && b.due > 0);
      const pick = billsNamed(x.bill, open);
      return { row: x, used: used.get(x.id) || 0, free, pk, skip: !!d.skip[x.id] || (own.has(mine) && !list.some((b) => b.co === x.co && b.pk === pk)),
        suggest: pick.map((b) => b.key), exact: pick.length > 0 && r2(pick.reduce((n, b) => n + b.due, 0)) === free };
    });
    return { bills: list, deps };
  }
  /** Tick the bills one deposit paid (replaces its earlier ticks). Oldest bill first; close = what is missing is a discount. */
  function setMatch(d, J, lines, id, keys, close) {
    const row = d.rows.find((x) => x.id === id && x.side === "dep");
    if (!row) return fail("", "This deposit is no longer in the list.");
    const pick = outstanding(d, J, lines, id).bills.filter((b) => keys.includes(b.key) && b.co === row.co && b.due > 0);
    const m = {};
    let left = row.amount;
    for (const b of pick) {
      const got = Math.min(left, b.due), less = close ? r2(b.due - got) : 0;
      left = r2(left - got);
      if (got + less > 0) m[b.key] = [got, less];
    }
    if (Object.keys(m).length) { d.pays[id] = m; delete d.skip[id]; } else delete d.pays[id];
    return { ok: true, bills: Object.keys(m).length, left };
  }
  /** Tick every deposit whose party, bill number and amount all agree with open bills. One at a time, so no bill is paid twice. */
  function matchExact(d, J, lines, co) {
    let n = 0;
    for (;;) { // each round ticks every deposit that fits; one whose bill was taken in this round is looked at again
      const { bills: list, deps } = outstanding(d, J, lines), due = new Map(list.map((b) => [b.key, b.due])), taken = new Set();
      for (const x of deps) {
        if (!x.exact || x.skip || x.used || (co && x.row.co !== co) || x.suggest.some((k) => taken.has(k))) continue;
        d.pays[x.row.id] = Object.fromEntries(x.suggest.map((k) => [k, [due.get(k), 0]]));
        x.suggest.forEach((k) => taken.add(k)); n++;
      }
      if (!taken.size) return n;
    }
  }
  /**
   * The payment mark of Jobwork (owner, 29 Dec 2026): statusOf(line) → "paid", "part", "pending", or "" for a line
   * without an amount. The same answer as the Outstanding page; nothing is written, not even the deposits that fit.
   */
  function billStatus(d, J, lines) {
    const copy = { ...d, pays: { ...d.pays } };
    matchExact(copy, J, lines);
    const by = new Map(outstanding(copy, J, lines).bills.map((b) => [b.key, b.due <= 0 ? "paid" : b.due < b.amount ? "part" : "pending"]));
    return (l) => by.get(billKey(J, l)) || "";
  }
  /** Take back "paid" from a bill. A deposit that paid it is set aside, so it is not matched by itself again. */
  function unpay(d, key) {
    delete d.hand[key];
    for (const [id, m] of Object.entries(d.pays)) if (m[key]) { delete d.pays[id]; d.skip[id] = true; }
  }
  /** Mark the rest of a bill paid by hand, or take that back. */
  function setHand(d, J, lines, key, on) {
    delete d.hand[key];
    if (!on) return;
    const b = outstanding(d, J, lines).bills.find((x) => x.key === key);
    if (b && b.due > 0) d.hand[key] = b.due;
  }
  /** Add or change a bill that is not in Jobwork. */
  function saveOld(d, J, lines, src, id) {
    if (!COS.includes(src.co)) return fail("co", "Choose the company.");
    if (!clean(src.party)) return fail("party", "Type the party.");
    if (!clean(src.bill)) return fail("bill", "Type the bill number.");
    if (!isIso(clean(src.date))) return fail("date", "Choose the bill date.");
    const amount = money(src.amount);
    if (amount === null || amount <= 0) return fail("amount", "Amount: a number above 0.");
    const pk = nameKey(J, src.party), fy = fyOf(clean(src.date).slice(0, 7));
    if (bills(d, J, lines).some((b) => b.old !== (id || "-") && b.co === src.co && b.pk === pk && squash(b.no) === squash(src.bill) && fyOf(b.month) === fy)) return fail("bill", "This bill is already in the list.");
    const rec = { id: id || "O" + ++d.seq, co: src.co, party: text(src.party), bill: text(src.bill), date: clean(src.date), amount };
    const i = d.old.findIndex((x) => x.id === rec.id);
    if (i >= 0) d.old[i] = rec; else d.old.push(rec);
    return { ok: true, bill: rec };
  }
  function removeOld(d, id) {
    d.old = d.old.filter((x) => x.id !== id); delete d.hand["OLD|" + id];
    for (const [row, m] of Object.entries(d.pays)) { delete m["OLD|" + id]; if (!Object.keys(m).length) delete d.pays[row]; }
  }

  return { KEY, COS, CO_NAME, empty, ensureShape, load, save, money, fmtMonth, fmtDate, fyOf, saveRow, removeRow, months, monthSheet, balance, setOpening, years, year,
    sheetMonth, coFromText, parseBook, doubles, applyBook, bills, billsNamed, outstanding, setMatch, matchExact, billStatus, setHand, unpay, saveOld, removeOld };
});
