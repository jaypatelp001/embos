/*
 * EmbOS — Excel import (owner, 29 Nov 2026).
 *
 * Reads a monthly "ST PRODUCTION" workbook (the client's own file, or one exported by EmbOS) and turns every
 * filled Day / Night half on M-1 … M-14 into a shift entry. Bonus and salary are NOT read from the file: the app
 * works them out again from the shifts with the rules in force (Engine / Store).
 *
 *  - Columns are found by their header text in row 2 (Date, P/F, S/F, P/S Stitch, Running Stitch, D.No, Stitch,
 *    Fixed/Stitch, Operator 1 … 4, Bonus, Notes). A second "Date" header starts the Night block. So the original
 *    layout (3 operators, no Fixed/Stitch on M-11 … M-14) and the EmbOS export (4 operators) both work.
 *  - The month comes from "Salary - Operator" (Month in B3, Year in D3), else from the dates on the machine sheets.
 *  - Each sheet row is a day of the month: row 3 = day 1. The date typed in the row is only checked, not trusted.
 *  - Messy typing is cleaned and listed: names moved up to Operator 1, small letters, spaces, a number typed as
 *    text, BANDH with no stitch (= machine off), text in Stitch, stitches with no Fixed/Stitch, …
 *  - Rows with only a note (for example "HOLIDAY DIWALI") are not shifts; they are listed so holidays can be marked.
 *  - "Days Worked" of supervisors and designers are read from their salary sheets.
 */
(function (root) {
  "use strict";
  const Engine = root.Engine || (typeof require !== "undefined" ? require("./engine.js") : null);
  const Store = root.Store || (typeof require !== "undefined" ? require("./store.js") : null);
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const FIRST_ROW = 3; // row 3 = day 1 on every machine sheet

  const key = (h) => String(h == null ? "" : h).toLowerCase().replace(/\(.*?\)/g, "").replace(/[^a-z0-9]/g, "");
  const HEADER = {
    date: "date", pf: "pf", sf: "sf", psstitch: "ps", runningstitch: "run", dno: "dno", stitch: "stitch", fixedstitch: "mode",
    operator1: "op1", operator2: "op2", operator3: "op3", operator4: "op4", bonus: "bonus", notes: "notes",
    // Firm 2 (SA PRODUCTION) only
    pallucpallu: "pallu", pallu: "pallu", multisequence: "seq",
  };
  const SA = Engine.IS_SA;
  const FILE_NAME = SA ? "SA PRODUCTION" : "ST PRODUCTION";
  const isBandh = (o) => String(o || "").trim().toUpperCase() === "BANDH";

  // ---------- reading cells (SheetJS worksheet objects) ----------
  function colName(c) { let s = ""; c++; while (c) { const r = (c - 1) % 26; s = String.fromCharCode(65 + r) + s; c = Math.floor((c - 1) / 26); } return s; }
  function cell(ws, addr) {
    const c = ws && ws[addr];
    if (!c) return null;
    if (c.t === "e") return { error: c.w || "#ERROR" };
    if (c.t === "z") return null;
    if (c.v === undefined || c.v === null || c.v === "") return null;
    return c.v;
  }
  /** "1,23,456" / " 123456 " → 123456; anything else → null. */
  function textNumber(s) {
    const t = String(s).trim();
    return /^\d[\d,]*$/.test(t) ? Number(t.replace(/,/g, "")) : null;
  }
  /** A design-detail value as the app stores it: numbers as numbers, other text kept. */
  function detail(v) {
    if (v === null || v === undefined || (v && v.error)) return null;
    if (typeof v === "number") return v;
    if (v instanceof Date) return null;
    const n = textNumber(v);
    return n !== null ? n : String(v).trim() || null;
  }
  /** Day of month of a date cell, or null (SheetJS gives a Date when read with cellDates, else a serial number). */
  function dayOf(v, y, m) {
    let d = null;
    if (v instanceof Date) {
      const a = new Date(v.getTime() + 12 * 3600 * 1000); // midnight in any time zone → same calendar day
      d = { y: a.getUTCFullYear(), m: a.getUTCMonth() + 1, d: a.getUTCDate() };
    } else if (typeof v === "number" && v > 30000 && v < 80000) {
      const a = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000);
      d = { y: a.getUTCFullYear(), m: a.getUTCMonth() + 1, d: a.getUTCDate() };
    }
    if (!d) return null;
    return { ...d, same: d.y === y && d.m === m };
  }

  /** The Day and Night blocks of a machine sheet, found from the header row. */
  function blocksOf(ws) {
    const ref = ws["!ref"];
    if (!ref) return null;
    const lastCol = (() => { const m = /:([A-Z]+)\d+$/.exec(ref); if (!m) return 40; return [...m[1]].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1; })();
    const blocks = [];
    for (let c = 0; c <= Math.max(lastCol, 30); c++) {
      const k = HEADER[key(cell(ws, colName(c) + "2"))];
      if (!k) continue;
      if (k === "date") blocks.push({ start: c, cols: {} });
      if (blocks.length && blocks[blocks.length - 1].cols[k] === undefined) blocks[blocks.length - 1].cols[k] = colName(c);
    }
    const out = {};
    blocks.forEach((b, i) => {
      const band = String(cell(ws, colName(b.start) + "1") || "").toUpperCase();
      const shift = band.includes("NIGHT") ? "Night" : band.includes("DAY") ? "Day" : i === 0 ? "Day" : "Night";
      if (!out[shift]) out[shift] = b.cols;
    });
    return out;
  }

  /** Month of the file: { y, m, from } or null. */
  function findMonth(wb) {
    for (const name of ["Salary - Operator", "Salary - Supervisor", "Salary - Designer"]) {
      const ws = wb.Sheets[name];
      if (!ws) continue;
      const lm = key(cell(ws, "A3")), m = Number(cell(ws, "B3")), y = Number(cell(ws, "D3"));
      if (lm === "month" && m >= 1 && m <= 12 && y >= 2000 && y <= 2100) return { y, m, from: `"${name}" sheet (Month ${m}, Year ${y})` };
    }
    const votes = new Map();
    for (const k of Engine.MACHINES) {
      const ws = wb.Sheets[`M-${k}`]; if (!ws) continue;
      for (let r = FIRST_ROW; r < FIRST_ROW + 31; r++) {
        const d = dayOf(cell(ws, "A" + r), 0, 0);
        if (d) { const id = `${d.y}-${d.m}`; votes.set(id, (votes.get(id) || 0) + 1); }
      }
    }
    let best = null;
    for (const [id, n] of votes) if (!best || n > best.n) best = { id, n };
    if (!best) return null;
    const [y, m] = best.id.split("-").map(Number);
    return { y, m, from: "the dates on the machine sheets" };
  }

  /** "1–7, 13–27" */
  function dayRanges(days) {
    const s = [...new Set(days)].sort((a, b) => a - b), out = [];
    for (let i = 0; i < s.length; i++) {
      let j = i; while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++;
      out.push(i === j ? String(s[i]) : `${s[i]}–${s[j]}`); i = j;
    }
    return out.join(", ");
  }

  /** How many Day / Night rows of a machine sheet have a stitch count or an operator. */
  function filledShifts(ws, dim) {
    const blocks = blocksOf(ws); let n = 0;
    for (const c of Object.values(blocks || {})) for (let r = FIRST_ROW; r < FIRST_ROW + dim; r++)
      if (["stitch", "op1", "op2", "op3", "op4"].some((f) => { const v = c[f] ? cell(ws, c[f] + r) : null; return v !== null && !(v && v.error); })) n++;
    return n;
  }

  /**
   * Read the workbook. opts = { year, month } to force the month.
   * Returns { ok, error?, year, month, monthFrom, shifts, perMachine, days, noteDays, problems, staffDays, staffSalaries, sheets }
   *   problems: [{ level: "fixed" | "check", title, items: [string] }]
   */
  function parseWorkbook(wb, opts = {}) {
    const inFile = Engine.MACHINES.filter((k) => wb.Sheets[`M-${k}`]);
    if (!inFile.length) return { ok: false, error: `This file has no machine sheets (M-1 … M-${Engine.BASE_MACHINES.length}). Choose the monthly ${FILE_NAME} Excel file.` };
    const found = opts.year && opts.month ? { y: opts.year, m: opts.month, from: "the month you chose" } : findMonth(wb);
    if (!found) return { ok: false, needMonth: true, error: "The month could not be found in this file. Choose the month below." };
    const y = found.y, m = found.m, dim = Store.daysInMonth(y, m);
    const P = new Map();
    const add = (level, title, item) => { const k = level + "|" + title; if (!P.has(k)) P.set(k, { level, title, items: [] }); if (item) P.get(k).items.push(item); };
    const shifts = [], noteDays = new Map(), perMachine = {};
    const where = (k, day, shift) => `M-${k}, ${day} ${MONTHS[m - 1].slice(0, 3)}, ${shift}`;

    const month = Store.ym(y, m), machines = inFile.filter((k) => Engine.runsIn(k, month));
    // Sheets with shifts of a machine the software does not know, or that does not run in this month (owner, 2 Jan 2027).
    // Their shifts are not read, so this is always said out loud: [{ no, shifts, known }].
    const unknown = wb.SheetNames.map((n) => /^M-(\d{1,2})$/.exec(n)).filter(Boolean).map((x) => Number(x[1])).filter((k) => !machines.includes(k))
      .map((no) => ({ no, shifts: filledShifts(wb.Sheets[`M-${no}`], dim), known: Engine.MACHINES.includes(no) })).filter((x) => x.shifts);

    for (const k of machines) {
      const ws = wb.Sheets[`M-${k}`];
      const blocks = blocksOf(ws);
      perMachine[k] = 0;
      if (!blocks || !blocks.Day) { add("check", "Machine sheet not read (headers not found in row 2)", `M-${k}`); continue; }
      for (const shift of ["Day", "Night"]) {
        const c = blocks[shift];
        if (!c) { add("check", "Machine sheet not read (headers not found in row 2)", `M-${k} ${shift}`); continue; }
        if (!c.stitch || !c.op1) { add("check", "Machine sheet not read (headers not found in row 2)", `M-${k} ${shift}: Stitch or Operator 1 column missing`); continue; }
        const opCols = ["op1", "op2", "op3", "op4"].map((x) => c[x]).filter(Boolean);
        for (let r = FIRST_ROW; r < FIRST_ROW + 31; r++) {
          const day = r - FIRST_ROW + 1;
          const get = (f) => (c[f] ? cell(ws, c[f] + r) : null);
          const rawOps = opCols.map((col) => cell(ws, col + r));
          const stitchRaw = get("stitch"), modeRaw = get("mode"), notesRaw = get("notes"), palluRaw = SA ? get("pallu") : null, seqRaw = SA ? get("seq") : null;
          const details = ["pf", "sf", "ps", "run", "dno"].map(get);
          const anyOps = rawOps.some((o) => o !== null && !(o && o.error));
          const filled = anyOps || stitchRaw !== null || (modeRaw !== null && !(modeRaw && modeRaw.error)) || details.some((v) => v !== null && !(v && v.error));
          if (day > dim) {
            if (filled) add("check", "Data below the last day of the month (not imported)", `M-${k} ${shift}, sheet row ${r}`);
            continue;
          }
          if (!filled) {
            if (notesRaw !== null && !(notesRaw && notesRaw.error)) {
              const t = String(notesRaw).trim();
              if (!noteDays.has(t)) noteDays.set(t, new Set());
              noteDays.get(t).add(day);
            }
            continue;
          }
          const w = where(k, day, shift);
          // date typed in the row: only checked
          const dv = c.date ? cell(ws, c.date + r) : null;
          const dd = dayOf(dv, y, m);
          if (dv !== null && (!dd || !dd.same || dd.d !== day)) add("fixed", "Wrong date typed in the row (the row's day is used)", `${w}: shows ${dv instanceof Date ? `${dd ? `${dd.d}/${dd.m}/${dd.y}` : dv}` : String(dv && dv.error ? dv.error : dv)}`);
          // operators
          const ops = [];
          rawOps.forEach((o) => {
            if (o === null || (o && o.error)) return;
            const clean = Store.cleanName(o);
            if (!clean) return;
            if (String(o) !== clean) add("fixed", "Name in small letters or with extra spaces (written in capitals)", `${w}: "${o}" → ${clean}`);
            if (ops.includes(clean)) { add("check", "Same name twice on one shift (kept once)", `${w}: ${clean}`); return; }
            ops.push(clean);
          });
          if (rawOps[0] === null && ops.length) add("fixed", "Name not in Operator 1 (moved up)", `${w}: ${ops.join(", ")}`);
          if (ops.length > Engine.MAX_OPS) { add("check", `More than ${Engine.MAX_OPS} names on one shift (first ${Engine.MAX_OPS} kept)`, `${w}: ${ops.join(", ")}`); ops.length = Engine.MAX_OPS; }
          // stitch
          let stitch = null;
          if (stitchRaw && stitchRaw.error) { stitch = null; add("check", "Excel error in Stitch (treated as no stitches)", `${w}: ${stitchRaw.error}`); }
          else if (typeof stitchRaw === "number") {
            stitch = Math.round(stitchRaw);
            if (stitch !== stitchRaw) add("fixed", "Stitch with decimals (rounded)", `${w}: ${stitchRaw}`);
            if (stitch < 0) { add("check", "Negative stitch (treated as machine off)", `${w}: ${stitchRaw}`); stitch = "x"; }
            else if (stitch > 1500000) add("check", "Very high stitch — check for an extra digit", `${w}: ${stitch}`);
          } else if (stitchRaw !== null) {
            const t = String(stitchRaw).trim(), n = textNumber(t);
            if (/^x$/i.test(t)) stitch = "x";
            else if (n !== null) { stitch = n; add("fixed", "Stitch typed as text (read as a number)", `${w}: "${t}"`); }
            else { stitch = "x"; add("check", "Text in Stitch (treated as machine off)", `${w}: "${t}"`); }
          }
          const real = Engine.realOps(ops);
          if (stitch === null && ops.length && !real.length) { stitch = "x"; add("fixed", "BANDH with no stitch (marked machine off: x)", w); }
          else if (stitch === null && real.length) add("check", "Workers but no stitches (marked present, no bonus)", `${w}: ${real.join(", ")}`);
          if (!ops.length && typeof stitch === "number") add("check", "Stitches but no operator name (nobody gets this bonus)", `${w}: ${stitch}`);
          // Fixed / Stitch
          let mode = "";
          if (Engine.hasMode(k) && stitch !== "x") {
            const t = String(modeRaw && !modeRaw.error ? modeRaw : "").trim().toLowerCase();
            mode = t === "fixed" || t === "fix" ? "Fixed" : t === "stitch" ? "Stitch" : "";
            if (t && !mode) add("check", "Unknown value in Fixed/Stitch (no bonus)", `${w}: "${modeRaw}"`);
            else if (!t && typeof stitch === "number" && Engine.likeOf(k) === 14 && !SA) add("check", "M-14 with no Fixed/Stitch (Fixed rule used: ₹400 + ₹1 per 1,000 above 3,00,000)", `${w}: ${stitch}`);
            else if (!t && typeof stitch === "number") add("check", "Stitches but no Fixed/Stitch chosen (no bonus)", `${w}: ${stitch}`); // C Pallu too (owner, 8 Dec 2026)
            if (Engine.kindOf(k) === "ladder" && mode === "Stitch" && real.length > 1) add("check", `M-${k} Stitch with 2 or more workers (not allowed, no bonus — change to Fixed)`, `${w}: ${real.join(", ")}`);
          }
          // Firm 2: Pallu / C Pallu and Multi / Sequence
          let pallu = "", seq = "";
          if (SA && stitch !== "x") {
            const pt = String(palluRaw && !palluRaw.error ? palluRaw : "").trim();
            pallu = Engine.normPallu(pt);
            if (pt && !pallu) add("check", "Unknown value in Pallu / C Pallu (no bonus)", `${w}: "${pt}"`);
            else if (!pt && typeof stitch === "number") add("check", "Stitches but no Pallu / C Pallu chosen (no bonus)", `${w}: ${stitch}`);
            const st = String(seqRaw && !seqRaw.error ? seqRaw : "").trim();
            seq = Engine.normSeq(st);
            if (st && !seq) add("check", "Unknown value in Multi / Sequence", `${w}: "${st}"`);
            else if (!seq && pallu === "Pallu" && mode === "Fixed" && typeof stitch === "number") add("check", "Pallu + Fixed but no Multi / Sequence chosen (no bonus)", `${w}: ${stitch}`);
          }
          const notes = notesRaw === null || (notesRaw && notesRaw.error) ? null : String(notesRaw).trim() || null;
          if (typeof notesRaw === "number") add("fixed", "Number in Notes (kept as text)", `${w}: ${notesRaw}`);
          const [pf, sf, ps, run, dno] = details.map(detail);
          shifts.push(SA ? { machine: k, date: Store.isoDate(y, m, day), shift, stitch, pallu, mode, seq, ops, pf, sf, ps, run, dno, notes }
            : { machine: k, date: Store.isoDate(y, m, day), shift, stitch, mode, ops, pf, sf, ps, run, dno, notes });
          perMachine[k]++;
        }
      }
    }
    Engine.MACHINES.filter((k) => Engine.runsIn(k, month) && !machines.includes(k)).forEach((k) => add("check", "Machine sheet missing in the file", `M-${k}`));

    // staff days worked and salaries
    const staffDays = { supervisors: {}, designers: {} }, staffSalaries = { supervisors: {}, designers: {} };
    const readStaff = (sheet, group, nameKey) => {
      const ws = wb.Sheets[sheet]; if (!ws) return;
      let nameCol = null, daysCol = null, headRow = null;
      for (let r = 1; r <= 8 && headRow === null; r++) for (let c = 0; c < 12; c++) {
        const h = key(cell(ws, colName(c) + r));
        if (h === nameKey) { nameCol = colName(c); headRow = r; }
        if (h === "daysworked") daysCol = colName(c);
      }
      if (!nameCol || !daysCol) return;
      for (let r = headRow + 1; r < headRow + 60; r++) {
        const n = cell(ws, nameCol + r); if (n === null || n && n.error) continue;
        const name = Store.cleanName(n); if (!name || name === "TOTAL") continue;
        const d = cell(ws, daysCol + r);
        const v = typeof d === "number" ? d : textNumber(d || "");
        if (v !== null && v >= 0 && v <= dim) staffDays[group][name] = v;
        else if (d !== null) add("check", "Days worked is not a number (not imported)", `${sheet}: ${name} "${d}"`);
      }
    };
    readStaff("Salary - Supervisor", "supervisors", "supervisorname");
    readStaff("Salary - Designer", "designers", "designername");
    const ms = wb.Sheets["Master Sheet"];
    if (ms) for (const [group, nc, sc] of [["supervisors", "D", "E"], ["designers", "G", "H"]]) {
      for (let r = 2; r < 80; r++) {
        const n = cell(ms, nc + r); if (n === null || n && n.error) continue;
        const s = cell(ms, sc + r);
        if (typeof s === "number") staffSalaries[group][Store.cleanName(n)] = s;
      }
    }
    const problems = [...P.values()].sort((a, b) => (a.level === b.level ? b.items.length - a.items.length : a.level === "check" ? -1 : 1));
    const days = shifts.map((s) => Number(s.date.slice(8)));
    return {
      ok: true, year: y, month: m, monthFrom: found.from, shifts, perMachine, days: dayRanges(days),
      noteDays: [...noteDays.entries()].map(([text, set]) => ({ text, days: dayRanges([...set]), list: [...set].sort((a, b) => a - b) })),
      problems, staffDays, staffSalaries, machines, unknown,
    };
  }

  /** Notes that look like a holiday, with their days: [{ text, list }] */
  const holidayNotes = (parsed) => parsed.noteDays.filter((n) => /hol[iy]?\s*day|holday|diwali|festival|rajaa?|chutti/i.test(n.text));

  /**
   * Put the shifts in the app. mode = "add" (only empty machine/date/shift slots; nothing in the app changes)
   * or "replace" (every shift of that month in the app is deleted first).
   * Returns { added, skipped, removed, newNames, staffSet, undo } — undo is what `undo()` needs.
   */
  function applyImport(state, parsed, mode) {
    Store.ensureShape(state);
    const { year: y, month: m } = parsed;
    const undo = { entries: JSON.parse(JSON.stringify(state.entries)), operators: state.operators.slice(), attendance: JSON.parse(JSON.stringify(state.attendance || {})) };
    let removed = 0;
    // An added machine that has no sheet in the file keeps its shifts: the owner's own Excel may not have it yet.
    const cleared = (k) => Engine.BASE_MACHINES.includes(k) || parsed.machines.includes(k);
    if (mode === "replace") {
      const keep = state.entries.filter((e) => !(Store.inMonth(e, y, m) && cleared(e.machine)));
      removed = state.entries.length - keep.length;
      state.entries = keep;
    }
    let added = 0, skipped = 0;
    const now = Date.now();
    for (const s of parsed.shifts) {
      if (Store.findSlot(state, s.machine, s.date, s.shift)) { skipped++; continue; }
      state.entries.push({ id: Store.uid(), ...JSON.parse(JSON.stringify(s)), savedAt: now });
      added++;
    }
    const newNames = [];
    for (const s of parsed.shifts) for (const o of s.ops) if (!isBandh(o) && !state.operators.includes(o) && !newNames.includes(o)) newNames.push(o);
    state.operators.push(...newNames);
    let staffSet = 0;
    for (const group of ["supervisors", "designers"]) {
      const known = new Set(state.staff[group].map((p) => p.name));
      const month = ((state.attendance[Store.ym(y, m)] || {})[group]) || {};
      for (const [name, days] of Object.entries(parsed.staffDays[group])) {
        if (!known.has(name)) continue;
        if (mode === "add" && Number.isFinite(month[name])) continue;
        Store.setDaysWorked(state, group, name, y, m, days);
        staffSet++;
      }
    }
    return { added, skipped, removed, newNames, staffSet, undo };
  }

  function undoImport(state, undo) {
    state.entries = undo.entries;
    state.operators = undo.operators;
    state.attendance = undo.attendance;
  }

  /** What the import would do, before doing it (for the preview). */
  function previewCounts(state, parsed) {
    const inApp = state.entries.filter((e) => Store.inMonth(e, parsed.year, parsed.month) && (Engine.BASE_MACHINES.includes(e.machine) || parsed.machines.includes(e.machine))).length;
    let wouldAdd = 0;
    for (const s of parsed.shifts) if (!Store.findSlot(state, s.machine, s.date, s.shift)) wouldAdd++;
    const names = new Set(); parsed.shifts.forEach((s) => s.ops.forEach((o) => { if (!isBandh(o) && !state.operators.includes(o)) names.add(o); }));
    const staffKnown = {}, staffUnknown = [], salaryDiff = [];
    for (const group of ["supervisors", "designers"]) {
      const list = (state.staff && state.staff[group]) || [];
      const known = new Set(list.map((p) => p.name));
      staffKnown[group] = Object.keys(parsed.staffDays[group]).filter((n) => known.has(n)).length;
      Object.keys(parsed.staffDays[group]).filter((n) => !known.has(n)).forEach((n) => staffUnknown.push(n));
      for (const [n, sal] of Object.entries(parsed.staffSalaries[group])) {
        const p = list.find((x) => x.name === n);
        if (p && p.salary !== sal) salaryDiff.push({ group, name: n, app: p.salary, excel: sal });
      }
    }
    return { inApp, wouldAdd, existing: parsed.shifts.length - wouldAdd, newNames: [...names], staffKnown, staffUnknown, salaryDiff };
  }

  const api = { parseWorkbook, applyImport, undoImport, previewCounts, holidayNotes, dayRanges, blocksOf, findMonth };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Importer = api;
})(typeof window !== "undefined" ? window : globalThis);
