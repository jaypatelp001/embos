// Run: node tests/import.test.js
// Excel import (owner, 29 Nov 2026), tested with the real SheetJS library:
//   1. Round trip: every month EmbOS exports (June sample + random months) imports back to the same shifts and pay.
//   2. The client's original layout (3 operators, no Fixed/Stitch on M-11 … M-14), built cell by cell, with every kind
//      of messy typing the June and November files contain.
//   3. Add-only vs replace, importing twice, new names, staff days, undo.
//   4. The client's real files, when they are on this computer (skipped otherwise).
"use strict";
const fs = require("fs");
const path = require("path");
const XLSX = require("../js/vendor/xlsx.full.min.js");
const Engine = require("../js/engine.js"); globalThis.Engine = Engine;
const Store = require("../js/store.js"); globalThis.Store = Store;
const Importer = require("../js/import.js");
const win = { Engine, Store, XLSX };
new Function("window", fs.readFileSync(path.join(__dirname, "../js/export.js"), "utf8"))(win);
const Exporter = win.Exporter;

let pass = 0, fail = 0; const fails = [];
function check(name, got, want) {
  const ok = Object.is(got, want) || JSON.stringify(got) === JSON.stringify(want);
  if (ok) pass++; else { fail++; fails.push(`${name}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); }
}
const toBytes = (wb) => XLSX.write(wb, { type: "array", bookType: "xlsx", compression: true });
const readBack = (bytes) => XLSX.read(bytes, { type: "array", cellDates: true });
const slot = (e) => `${e.machine}|${e.date}|${e.shift}`;
const FIELDS = ["stitch", "mode", "ops", "pf", "sf", "ps", "run", "dno", "notes"];
const norm = (e) => {
  const o = {}; FIELDS.forEach((f) => (o[f] = e[f] === undefined || e[f] === "" ? null : e[f]));
  if (!Engine.hasMode(e.machine) || o.stitch === "x") o.mode = "";
  if (o.mode === null) o.mode = "";
  if (o.stitch === null && o.ops.length && !Engine.realOps(o.ops).length) o.stitch = "x"; // BANDH only = machine off
  if (o.notes !== null) o.notes = String(o.notes);
  return JSON.stringify(o);
};

// ---------------------------------------------------------------- 1. round trip
const box = {}; new Function("window", fs.readFileSync(path.join(__dirname, "../js/seed-june-2026.js"), "utf8"))(box);
function roundTrip(label, st, y, m) {
  Store.ensureShape(st);
  const wb = readBack(toBytes(Exporter.buildWorkbook(st, y, m)));
  const p = Importer.parseWorkbook(wb);
  check(`${label}: read ok, month found`, [p.ok, p.year, p.month], [true, y, m]);
  const mine = st.entries.filter((e) => Store.inMonth(e, y, m) && Engine.MACHINES.includes(e.machine));
  const got = new Map(p.shifts.map((s) => [slot(s), s]));
  let same = 0; const bad = [];
  for (const e of mine) { const s = got.get(slot(e)); if (s && norm(s) === norm(e)) same++; else if (bad.length < 3) bad.push([slot(e), e && norm(e), s && norm(s)]); }
  check(`${label}: all ${mine.length} shifts come back the same`, [same, p.shifts.length, bad], [mine.length, mine.length, []]);
  const fresh = { year: y, month: m, operators: [], entries: [], salary: st.salary, rateHistory: st.rateHistory, staff: st.staff, holidays: st.holidays }; Store.ensureShape(fresh);
  Importer.applyImport(fresh, p, "replace");
  check(`${label}: same salary total after import`, Store.salary(fresh, y, m).totals.total, Store.salary(st, y, m).totals.total);
  return p;
}
roundTrip("June 2026 sample (840 shifts, M-1 … M-14)", Store.fromSeed(box.SEED_JUNE_2026), 2026, 6);
let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pick = (a) => a[Math.floor(rnd() * a.length)];
for (let t = 0; t < 4; t++) {
  const y = 2031, m = 2 + t * 3, dim = Store.daysInMonth(y, m), names = ["TUNA", "OM", "KALU", "PRAMOD", "RAJU", "SIBA"];
  const st = { year: y, month: m, operators: names.slice(), entries: [] };
  for (const k of Engine.MACHINES) for (let d = 1; d <= dim; d++) for (const shift of ["Day", "Night"]) {
    if (rnd() < 0.5) continue;
    const ops = []; const n = 1 + Math.floor(rnd() * 4); while (ops.length < n) { const o = pick(names); if (!ops.includes(o)) ops.push(o); }
    if (rnd() < 0.08) ops[ops.length - 1] = "BANDH";
    const stitch = rnd() < 0.06 ? "x" : 50000 + Math.floor(rnd() * 700000);
    let mode = stitch === "x" || !Engine.hasMode(k) ? "" : pick(["Fixed", "Stitch"]);
    if (k === 10 && mode === "Stitch" && Engine.realOps(ops).length > 1) mode = "Fixed";
    st.entries.push({ id: `${k}${d}${shift}`, machine: k, date: Store.isoDate(y, m, d), shift, stitch, mode, ops,
      pf: rnd() < 0.3 ? Math.floor(rnd() * 9) : null, sf: null, ps: rnd() < 0.3 ? Math.floor(rnd() * 200000) : null,
      run: rnd() < 0.4 ? Math.floor(rnd() * 150000) : null, dno: rnd() < 0.4 ? 3000 + Math.floor(rnd() * 200) : null, notes: rnd() < 0.1 ? "check thread" : null });
  }
  roundTrip(`Random month ${y}-${m} (${st.entries.length} shifts)`, st, y, m);
}

// ---------------------------------------------------------------- 2. original layout, messy typing
function originalBook(y, m, rowsByMachine, extra = {}) {
  const wb = XLSX.utils.book_new();
  const H10 = ["Date", "P/F", "S/F", "P/S Stitch", "Running Stitch", "D.No", "Stitch", "Fixed/Stitch", "Operator 1", "Operator 2", "Operator 3", "Bonus", "Notes"];
  const H11 = ["Date", "P/F", "S/F", "P/S Stitch", "Running Stitch", "D.No", "Stitch", "Operator 1", "Operator 2", "Operator 3", "Bonus", "Notes"];
  for (const k of Engine.MACHINES) {
    const H = k >= 11 ? H11 : H10, w = H.length + 1;
    const aoa = [[`DAY M-${k}`, ...Array(w - 1).fill(null), `NIGHT M-${k}`], [...H, null, ...H]];
    const dim = Store.daysInMonth(y, m);
    for (let d = 1; d <= 31; d++) {
      const row = Array(w * 2 - 1).fill(null);
      if (d <= dim) { row[0] = new Date(Date.UTC(y, m - 1, d)); row[w] = new Date(Date.UTC(y, m - 1, d)); }
      for (const [shift, base] of [["Day", 0], ["Night", w]]) {
        const r = ((rowsByMachine[k] || {})[d] || {})[shift];
        if (!r) continue;
        const col = (h) => base + H.indexOf(h);
        if ("stitch" in r) row[col("Stitch")] = r.stitch;
        if (k < 11 && "mode" in r) row[col("Fixed/Stitch")] = r.mode;
        (r.ops || []).forEach((o, i) => (row[col("Operator 1") + i] = o));
        if ("notes" in r) row[col("Notes")] = r.notes;
        if ("dno" in r) row[col("D.No")] = r.dno;
        if ("date" in r) row[base] = r.date;
      }
      aoa.push(row);
    }
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa, { cellDates: true }), `M-${k}`);
  }
  if (!extra.noSalarySheet) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["SALARY - OPERATOR"], [], ["Month", m, "Year", y]]), "Salary - Operator");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["SALARY - SUPERVISOR"], [], ["Month", m, "Year", y], [], ["Sr. No.", "Supervisor Name", "Base Salary", "Per Day", "Days Worked"], [1, "DHIRU", 25500, 850, 24], [2, "sudip ", 22500, 750, null], [3, "NEW GUY", 9000, 300, 20], [4, "KIRAN", 21000, 700, "abc"]]), "Salary - Supervisor");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["Operator Name", "Fixed Salary", null, "Supervisor Name", "Fixed Salary"], ["TUNA", null, null, "DHIRU", 26500], ["OM", null, null, "SUDIP", 22500]]), "Master Sheet");
  return readBack(toBytes(wb));
}
{
  const R = {
    1: { 1: { Day: { stitch: 553671, mode: "Fixed", ops: ["SIBA"], dno: 3013 }, Night: { stitch: "4,60,053", mode: "fixed", ops: [null, " tuna ", "OM"] } },
         2: { Day: { stitch: "x", ops: ["BANDH"] }, Night: { ops: ["bandh"], notes: "power cut" } },
         3: { Day: { stitch: 500000, ops: ["KALU"] }, Night: { stitch: 520000, mode: "Fix", ops: ["KALU", "KALU"] } },
         4: { Day: { stitch: "abc", mode: "Fixed", ops: ["KALU"] }, Night: { stitch: 300000, mode: "Fixed", ops: [] } },
         5: { Day: { stitch: 480000, mode: "Fixed", ops: ["OM"], date: new Date(Date.UTC(2026, 6, 3)) }, Night: { stitch: 2000000, mode: "Stitch", ops: ["OM"], notes: -174 } },
         8: { Day: { notes: "HOLIDAY DIWALI" }, Night: { notes: "HOLIDAY DIWALI" } }, 9: { Day: { notes: "HOLDAY DIWALI" } },
         31: { Day: { stitch: 400000, mode: "Fixed", ops: ["OM"] } } },
    10: { 6: { Day: { stitch: 300000, mode: "Stitch", ops: ["OM", "KALU"] }, Night: { stitch: 300000, mode: "Stitch", ops: ["OM", "BANDH"] } } },
    12: { 7: { Day: { stitch: 203475, ops: ["BASANT", "RAJA", "BICHI"] }, Night: { stitch: 250000, ops: ["A", "B", "C"] } } },
  };
  const wb = originalBook(2026, 11, R);
  const p = Importer.parseWorkbook(wb);
  const s = (k, d, sh) => p.shifts.find((x) => x.machine === k && x.date === `2026-11-${String(d).padStart(2, "0")}` && x.shift === sh);
  check("Original layout: month from Salary - Operator", [p.ok, p.year, p.month], [true, 2026, 11]);
  check("Columns found by header (M-1 and M-12, Day and Night)", [s(1, 1, "Day").stitch, s(1, 1, "Day").dno, s(12, 7, "Night").ops], [553671, 3013, ["A", "B", "C"]]);
  check("Name moved up + small letters / spaces fixed", s(1, 1, "Night").ops, ["TUNA", "OM"]);
  check("Stitch typed as text '4,60,053' read as a number; 'fixed' read as Fixed", [s(1, 1, "Night").stitch, s(1, 1, "Night").mode], [460053, "Fixed"]);
  check("BANDH with x, and bandh with no stitch → machine off", [s(1, 2, "Day").stitch, s(1, 2, "Night").stitch, s(1, 2, "Night").ops, s(1, 2, "Night").notes], ["x", "x", ["BANDH"], "power cut"]);
  check("No Fixed/Stitch → imported, flagged", [s(1, 3, "Day").mode, p.problems.some((x) => /no Fixed\/Stitch/.test(x.title))], ["", true]);
  check("'Fix' read as Fixed; same name twice kept once", [s(1, 3, "Night").mode, s(1, 3, "Night").ops], ["Fixed", ["KALU"]]);
  check("Text in Stitch → machine off, flagged", [s(1, 4, "Day").stitch, p.problems.some((x) => /Text in Stitch/.test(x.title))], ["x", true]);
  check("Stitches but no name → imported, flagged", [s(1, 4, "Night").stitch, p.problems.some((x) => /no operator name/.test(x.title))], [300000, true]);
  check("Wrong typed date (July) → row's day used, flagged", [s(1, 5, "Day").date, p.problems.some((x) => /Wrong date/.test(x.title) && x.items.some((i) => /M-1, 5 Nov/.test(i)))], ["2026-11-05", true]);
  check("Very high stitch flagged; number in Notes kept as text", [p.problems.some((x) => /Very high/.test(x.title)), s(1, 5, "Night").notes], [true, "-174"]);
  check("Notes-only days are not shifts; holiday notes found", [!!s(1, 8, "Day"), Importer.holidayNotes(p).flatMap((h) => h.list).sort()], [false, [8, 9]]);
  check("Row 31 in a 30-day month: not imported, flagged", [p.shifts.some((x) => x.date.endsWith("-31")), p.problems.some((x) => /below the last day/.test(x.title))], [false, true]);
  check("M-10 Stitch with 2 workers flagged; with worker + BANDH not flagged", p.problems.filter((x) => /M-10 Stitch/.test(x.title)).flatMap((x) => x.items).length, 1);
  check("M-11 … M-14 have no mode after import", s(12, 7, "Day").mode, "");
  check("Staff days: known names only, number only", p.staffDays.supervisors, { DHIRU: 24, "NEW GUY": 20 });
  check("Salary from Master Sheet", p.staffSalaries.supervisors.DHIRU, 26500);

  // 3. apply: add / replace / twice / undo
  const st = { year: 2026, month: 11, operators: ["TUNA", "OM", "KALU"], entries: [] }; Store.ensureShape(st);
  Store.upsert(st, { machine: 1, date: "2026-11-01", shift: "Day", stitch: 111111, mode: "Fixed", ops: ["TUNA"] });
  Store.upsert(st, { machine: 2, date: "2026-11-20", shift: "Day", stitch: 222222, mode: "Fixed", ops: ["OM"] });
  Store.upsert(st, { machine: 1, date: "2026-10-31", shift: "Day", stitch: 333333, mode: "Fixed", ops: ["OM"] });
  const pv = Importer.previewCounts(st, p);
  check("Preview: in app / new / already there / new names / salary diff", [pv.inApp, pv.wouldAdd, pv.existing, pv.newNames.sort(), pv.salaryDiff.map((d) => d.name), pv.staffUnknown],
    [2, p.shifts.length - 1, 1, ["A", "B", "BASANT", "BICHI", "C", "RAJA", "SIBA"], ["DHIRU"], ["NEW GUY"]]);
  const a1 = Importer.applyImport(st, p, "add");
  check("Add: typed shift kept, others added, October untouched", [a1.added, a1.skipped, Store.findSlot(st, 1, "2026-11-01", "Day").stitch, !!Store.findSlot(st, 2, "2026-11-20", "Day"), !!Store.findSlot(st, 1, "2026-10-31", "Day")], [p.shifts.length - 1, 1, 111111, true, true]);
  check("New names added (BANDH never)", [st.operators.includes("SIBA"), st.operators.includes("BANDH")], [true, false]);
  check("Staff days set for known supervisors", ((st.attendance["2026-11"] || {}).supervisors || {}), { DHIRU: 24 });
  const a2 = Importer.applyImport(st, p, "add");
  check("Import twice: nothing doubled", [a2.added, st.entries.length], [0, 3 + p.shifts.length - 1]);
  const a3 = Importer.applyImport(st, p, "replace");
  check("Replace: month replaced by the file, October kept", [a3.removed, a3.added, Store.findSlot(st, 1, "2026-11-01", "Day").stitch, !!Store.findSlot(st, 2, "2026-11-20", "Day"), !!Store.findSlot(st, 1, "2026-10-31", "Day")], [p.shifts.length + 1, p.shifts.length, 553671, false, true]);
  Importer.undoImport(st, a3.undo); Importer.undoImport(st, a2.undo); Importer.undoImport(st, a1.undo);
  check("Undo brings back exactly what was there", [st.entries.length, st.operators, Store.findSlot(st, 1, "2026-11-01", "Day").stitch, JSON.stringify(st.attendance)], [3, ["TUNA", "OM", "KALU"], 111111, "{}"]);

  // month not found
  const noMonth = Importer.parseWorkbook(originalBook(2026, 11, {}, { noSalarySheet: true }));
  check("No salary sheet: month from the dates on the sheets", [noMonth.ok, noMonth.month, noMonth.year], [true, 11, 2026]);
  const forced = Importer.parseWorkbook(originalBook(2026, 11, R), { year: 2026, month: 12 });
  check("Month chosen by hand is used", [forced.year, forced.month, forced.shifts[0].date.slice(0, 7)], [2026, 12, "2026-12"]);
  check("Not a production file", Importer.parseWorkbook(readBack(toBytes((() => { const w = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(w, XLSX.utils.aoa_to_sheet([["hello"]]), "Sheet1"); return w; })()))).ok, false);
  check("Day ranges text", Importer.dayRanges([1, 2, 3, 5, 7, 8, 13]), "1–3, 5, 7–8, 13");
}

// ---------------------------------------------------------------- 4. the client's real files (if present)
const REAL = [
  ["C:/Users/jay/Desktop/6. ST PRODUCTION JUNE-26.xlsx", (p) => {
    check("Real June file: 840 shifts, June 2026", [p.ok, p.year, p.month, p.shifts.length], [true, 2026, 6, 840]);
    const st = { year: 2026, month: 6, operators: [], entries: [] }; Store.ensureShape(st); Importer.applyImport(st, p, "replace");
    check("Real June file: salary = June sample (₹6,29,886; paid leave only if absent 1 day or less)", Store.salary(st, 2026, 6).totals.total, 629886);
  }],
  ["C:/Users/jay/Desktop/11.ST PRODUCTION NOV-26.xlsx", (p) => {
    check("Real November file: 616 shifts on days 1–7, 13–27", [p.ok, p.year, p.month, p.shifts.length, p.days], [true, 2026, 11, 616, "1–7, 13–27"]);
    check("Real November file: Diwali days found", [...new Set(Importer.holidayNotes(p).flatMap((h) => h.list))].sort((a, b) => a - b), [8, 9, 10, 11, 12]);
    const st = { year: 2026, month: 11, operators: [], entries: [] }; Store.ensureShape(st); Importer.applyImport(st, p, "replace");
    check("Real November file: operator salary ₹4,58,109 (paid leave only if absent 1 day or less)", Store.salary(st, 2026, 11).totals.total, 458109);
  }],
];
let skipped = 0;
for (const [f, test] of REAL) {
  if (!fs.existsSync(f)) { skipped++; continue; }
  test(Importer.parseWorkbook(XLSX.read(fs.readFileSync(f), { type: "buffer", cellDates: true })));
}

fails.forEach((f) => console.log("  FAIL  " + f));
console.log(`\n${pass}/${pass + fail} import checks pass${fail ? `, ${fail} FAIL` : ""}${skipped ? ` (${skipped} real-file test${skipped === 1 ? "" : "s"} skipped: file not on this computer)` : ""}`);
process.exit(fail ? 1 : 0);
