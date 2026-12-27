// Run: node tests/all-cases.test.js
// Every bonus case for M-1 … M-9 (owner's rule), checked three ways.
// Fix: 1 operator = ₹650 day wage + range bonus (replaces that day's base pay); 2+ operators = old amount shared.
//   1. the app's calculation (engine.js)
//   2. the Excel formula the export writes, evaluated with Excel's rules (Day row and Night row)
//   3. a full month scenario with several operators: machine sheet, dashboard, filters, edit, delete, clash,
//      and the exported workbook recalculated cell by cell.
// Expected amounts are written out by hand below — not calculated by the code under test.
"use strict";
const fs = require("fs");
const path = require("path");
const Engine = require("../js/engine.js");
globalThis.Engine = Engine;
const Store = require("../js/store.js");
const { evalFormula, workbookEvaluator, isErr } = require("./xl-eval.js");

// Minimal stand-in for the two SheetJS helpers export.js uses, so the test runs offline.
const XLSX = {
  utils: {
    encode_col: (c) => { let s = ""; c++; while (c) { const r = (c - 1) % 26; s = String.fromCharCode(65 + r) + s; c = Math.floor((c - 1) / 26); } return s; },
    decode_range: (ref) => {
      const cell = (a) => { const m = /^([A-Z]+)(\d+)$/.exec(a); return { c: [...m[1]].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1, r: +m[2] - 1 }; };
      const [a, b] = ref.split(":"); return { s: cell(a), e: cell(b || a) };
    },
  },
};
const win = { Engine, Store, XLSX };
new Function("window", fs.readFileSync(path.join(__dirname, "../js/export.js"), "utf8"))(win);
const Exporter = win.Exporter;

const results = []; // {section, name, ok, detail}
let section = "";
function check(name, got, want, detail = "") {
  const ok = Object.is(got, want) || JSON.stringify(got) === JSON.stringify(want);
  results.push({ section, name, ok, detail: ok ? detail : `${detail} got ${JSON.stringify(got)}, want ${JSON.stringify(want)}` });
}
const inr = (n) => Number(n).toLocaleString("en-IN");
const OPS = [["RAMU"], ["RAMU", "SHYAM"], ["RAMU", "SHYAM", "MOHAN"], ["RAMU", "SHYAM", "MOHAN", "GOPAL"]];

/** Bonus written by the exported Excel formula for this row (Day row 3 and Night row 20). */
function excelBonus(row) {
  const out = [];
  for (const [shift, r, S, M, A] of [["Day", 3, "G", "H", ["I", "J", "K", "L"]], ["Night", 20, "V", "W", ["X", "Y", "Z", "AA"]]]) {
    const cells = {};
    if (row.stitch !== null && row.stitch !== undefined && row.stitch !== "") cells[S + r] = row.stitch;
    const mode = row.excelMode !== undefined ? row.excelMode : Engine.normMode(row.mode);
    if (mode) cells[M + r] = mode;
    (row.ops || []).filter(Boolean).forEach((o, i) => (cells[A[i] + r] = o));
    const v = evalFormula(Engine.excelFormula(r, shift), cells);
    out.push(isErr(v) ? String(v) : v);
  }
  return out;
}
/** Check app + Excel (Day and Night) for one row. want = number or null (no bonus). */
function caseRow(name, row, want) {
  check(name + " — app", Engine.calcBonus(row).bonus, want);
  const [day, night] = excelBonus(row);
  const xWant = want === null ? "" : want;
  check(name + " — Excel day", day, xWant);
  check(name + " — Excel night", night, xWant);
}

// ---------------------------------------------------------------------------
section = "1. Stitch mode — every range × 1, 2, 3, 4 operators";
// Range extra (0/100/200/300/400/500) + ₹1 per full 1,000 stitches; 2+ operators share it, rounded (owner, 30 Nov 2026).
const STITCH_TABLE = [
  [350500, 350], [422019, 522], [520432, 720], [575999, 875], [625000, 1025], [710999, 1210],
];
const shareR = (a, n) => (n === 1 ? a : Math.floor(a / n + 0.5 + 1e-9));
for (const [s, want] of STITCH_TABLE) for (const ops of OPS)
  caseRow(`Stitch ${inr(s)}, ${ops.length} op → ₹${shareR(want, ops.length)} each`, { stitch: s, mode: "Stitch", ops }, shareR(want, ops.length));

section = "2. Fix mode — every range × 1, 2, 3, 4 operators (with top-up)";
// 1 operator: ₹650 + range bonus (650/750/850/950/1,050/1,150/1,250).
// 2+ operators: amount by range (₹600 below 4L) ÷ operators, rounded; 7L counts from 6.5L (owner answers 1-B, 2-B, 3-B).
const FIX_TABLE = [
  // stitches, [1 op, 2 ops, 3 ops, 4 ops] — owner's rule + top-up ₹1 per 1,000 above the range start (none below 4L)
  [350500, [650, 300, 200, 150]],
  [422019, [772, 361, 241, 181]],
  [520432, [870, 410, 273, 205]],
  [575999, [975, 463, 308, 231]],
  [625000, [1075, 513, 342, 256]],
  [680000, [1180, 565, 377, 283]],
  [710999, [1260, 580, 387, 290]],
];
for (const [s, wants] of FIX_TABLE) OPS.forEach((ops, i) =>
  caseRow(`Fix ${inr(s)}, ${ops.length} op → ₹${wants[i]} each`, { stitch: s, mode: "Fixed", ops }, wants[i]));

section = "3. Fix mode — range edges (1 operator: ₹650 + range bonus + top-up; 2 operators: shared)";
const FIX_EDGES = [
  // stitches, 1 op, 2 ops (each) — includes the top-up above the range start
  [0, 650, 300], [10000, 650, 300], [399999, 650, 300], [400000, 750, 350], [499999, 849, 400], [500000, 850, 400], [549999, 899, 425], [550000, 950, 450], [599999, 999, 475], [600000, 1050, 500], [649999, 1099, 525], [650000, 1150, 550], [699999, 1199, 575], [700000, 1250, 575], [1200000, 1750, 825],
];
for (const [s, one, two] of FIX_EDGES) {
  caseRow(`Fix ${inr(s)}, 1 op → ₹${one}`, { stitch: s, mode: "Fixed", ops: ["RAMU"] }, one);
  caseRow(`Fix ${inr(s)}, 2 ops → ₹${two} each`, { stitch: s, mode: "Fixed", ops: ["RAMU", "SHYAM"] }, two);
}

section = "4. Stitch mode — range and thousands edges";
const STITCH_EDGES = [
  [0, 0], [999, 0], [1000, 1], [1999, 1], [399999, 399], [400000, 500], [499999, 599], [500000, 700], [549999, 749],
  [550000, 850], [599999, 899], [600000, 1000], [649999, 1049], [650000, 1150], [1200000, 1700],
];
for (const [s, want] of STITCH_EDGES) caseRow(`Stitch ${inr(s)} → ₹${want}`, { stitch: s, mode: "Stitch", ops: ["RAMU"] }, want);

section = "5. No-bonus and special rows";
caseRow("Machine off (x), Fix → present, no bonus", { stitch: "x", mode: "Fixed", ops: ["RAMU"] }, null);
caseRow("Machine off (x), Stitch → present, no bonus", { stitch: "x", mode: "Stitch", ops: ["RAMU", "SHYAM"] }, null);
caseRow("Machine off (x), no mode → present, no bonus", { stitch: "x", mode: "", ops: ["RAMU"] }, null);
caseRow("No stitches entered → present, no bonus", { stitch: null, mode: "", ops: ["RAMU"] }, null);
caseRow("Stitches but no Fix/Stitch chosen → no bonus", { stitch: 500000, mode: "", ops: ["RAMU"] }, null);
caseRow("Mode typed in small letters (fixed)", { stitch: 520432, mode: "fixed", ops: ["RAMU", "SHYAM"], excelMode: "fixed" }, 410);
caseRow("Mode typed in capitals (STITCH)", { stitch: 520432, mode: "STITCH", ops: ["RAMU"], excelMode: "STITCH" }, 720);
caseRow("Empty operator boxes are not counted (1 op → ₹650 + 200 + 20 top-up)", { stitch: 520432, mode: "Fixed", ops: ["RAMU", "", ""] }, 870);
caseRow("Operator in box 2 only still counts as 1", { stitch: 460053, mode: "Fixed", ops: ["", "SHYAM"] }, 810);
caseRow("Operator in box 4 only still counts as 1", { stitch: 460053, mode: "Fixed", ops: ["", "", "", "SHYAM"] }, 810);
caseRow("Boxes 1 and 4 filled → shared by 2", { stitch: 520432, mode: "Fixed", ops: ["RAMU", "", "", "SHYAM"] }, 410);

section = "6. Real examples from the June 2026 sheet";
caseRow("TUNA, M-1 1 Jun Day, Fix 4,60,053, alone → ₹650 + ₹100 + ₹60 top-up", { stitch: 460053, mode: "Fixed", ops: ["TUNA"] }, 810);
caseRow("KALU, Night, Stitch 4,22,019", { stitch: 422019, mode: "Stitch", ops: ["KALU"] }, 522);
caseRow("Your DEVA test entry, Fix 5,20,432, alone → ₹650 + ₹200 + ₹20 top-up", { stitch: 520432, mode: "Fixed", ops: ["DEVA"] }, 870);
caseRow("BHABULI + PRAKASH, M-3 1 Jun, Fix 5,20,432 → (₹800 + ₹20) ÷ 2", { stitch: 520432, mode: "Fixed", ops: ["BHABULI", "PRAKASH"] }, 410);
caseRow("Fix below 4,00,000 with 2 operators → ₹600 ÷ 2 (owner answer 1-B)", { stitch: 389000, mode: "Fixed", ops: ["RAMU", "SHYAM"] }, 300);
caseRow("BHABULI + PRAKASH, M-3 2 Jun, Fix 3,35,015 → ₹600 ÷ 2, as in the Excel", { stitch: 335015, mode: "Fixed", ops: ["BHABULI", "PRAKASH"] }, 300);
caseRow("Stitch below 4,00,000: ₹1 per 1,000, no range extra", { stitch: 389000, mode: "Stitch", ops: ["RAMU"] }, 389);

// ---------------------------------------------------------------------------
section = "7. Full month with several operators (Feb 2030)";
function makeFeb() {
  const st = { year: 2030, month: 2, operators: ["MOHAN", "RAMU", "SHYAM", "GOPAL"], entries: [] }; // GOPAL: on the list, no shifts
  const add = (machine, date, shift, stitch, mode, ops) => Store.upsert(st, { machine, date, shift, stitch, mode, ops, pf: null, sf: null, ps: null, run: null, dno: null, notes: null });
  add(1, "2030-02-01", "Day", 460053, "Fixed", ["RAMU"]);                        // alone: 650 + 100 = 750
  add(1, "2030-02-01", "Night", 520432, "Fixed", ["RAMU", "SHYAM"]);             // (800 + 20) ÷ 2 = 410 each
  add(2, "2030-02-01", "Day", 422019, "Stitch", ["SHYAM", "MOHAN"]);             // (100 + 422) ÷ 2 = 261 each
  add(2, "2030-02-02", "Day", 680000, "Fixed", ["RAMU", "SHYAM", "MOHAN"]);      // (1100 + 30) ÷ 3 = 377 each
  add(3, "2030-02-02", "Night", 350500, "Stitch", ["MOHAN", "RAMU", "SHYAM"]);   // 350 ÷ 3 = 117 each
  add(9, "2030-02-28", "Day", "x", "", ["RAMU"]);                                // present
  add(9, "2030-02-28", "Night", null, "", ["MOHAN"]);                            // present
  add(1, "2030-03-01", "Day", 500000, "Fixed", ["RAMU"]);                        // March — must not count
  return st;
}
const state = makeFeb();
const E1 = Store.findSlot(state, 1, "2030-02-01", "Day");
const E3 = Store.findSlot(state, 2, "2030-02-01", "Day");

const dash = (f = {}) => Store.dashboard(state, 2030, 2, f);
const op = (d, name) => d.rows.find((r) => r.operator === name);
let d = dash();
check("RAMU: shifts / bonus / present days", [op(d, "RAMU").days, op(d, "RAMU").bonus, op(d, "RAMU").presentDays], [5, 1714, 3], "810+410+377+117+0");
check("SHYAM: shifts / bonus / present days", [op(d, "SHYAM").days, op(d, "SHYAM").bonus, op(d, "SHYAM").presentDays], [4, 1165, 2], "410+261+377+117");
check("MOHAN: shifts / bonus / present days", [op(d, "MOHAN").days, op(d, "MOHAN").bonus, op(d, "MOHAN").presentDays], [4, 755, 3], "261+377+117+0");
check("RAMU per machine (days, bonus)", [1, 2, 3, 9].map((k) => [op(d, "RAMU").per[k].days, op(d, "RAMU").per[k].bonus]), [[2, 1220], [1, 377], [1, 117], [1, 0]]);
check("SHYAM per machine (days, bonus)", [1, 2, 3].map((k) => [op(d, "SHYAM").per[k].days, op(d, "SHYAM").per[k].bonus]), [[1, 410], [2, 638], [1, 117]]);
check("MOHAN per machine (days, bonus)", [2, 3, 9].map((k) => [op(d, "MOHAN").per[k].days, op(d, "MOHAN").per[k].bonus]), [[2, 638], [1, 117], [1, 0]]);
check("Month total bonus (all operators)", d.kpi.bonus, 3634);
check("Shifts / machine-off rows", [d.kpi.shifts, d.kpi.off], [7, 2]);
check("March entry not in February", d.kpi.stitch, 460053 + 520432 + 422019 + 680000 + 350500);

const sheet1 = Store.machineSheet(state, 1, 2030, 2);
check("M-1 sheet has 28 rows for Feb 2030", sheet1.rows.length, 28);
check("M-1 sheet Day / Night bonus totals", [sheet1.totals.Day.bonus, sheet1.totals.Night.bonus], [810, 410]);
check("M-9 28 Feb: x and blank rows shown, no bonus", (() => { const r = Store.machineSheet(state, 9, 2030, 2).rows[27]; return [r.Day.calc.status, r.Night.calc.status, r.Day.calc.bonus, r.Night.calc.bonus]; })(), ["off", "present", null, null]);

section = "8. Dashboard filters";
check("Filter operator RAMU", dash({ operator: "RAMU" }).kpi.bonus, 1714);
check("Filter machine M-2", dash({ machine: "2" }).kpi.bonus, 1653, "261×2 + 377×3");
check("Filter Night shift", dash({ shift: "Night" }).kpi.bonus, 1171, "410×2 + 117×3");
check("Filter Stitch mode", dash({ mode: "Stitch" }).kpi.bonus, 873, "261×2 + 117×3");
check("Filter Fix mode", dash({ mode: "Fixed" }).kpi.bonus, 2761, "810 + 410×2 + 377×3");
check("Stitch + Fix = total", dash({ mode: "Stitch" }).kpi.bonus + dash({ mode: "Fixed" }).kpi.bonus, 3634);
check("Filter date 2 Feb only", dash({ from: "2030-02-02", to: "2030-02-02" }).kpi.bonus, 1482, "377×3 + 117×3");
check("Filter operator + machine (SHYAM on M-2)", op(dash({ operator: "SHYAM", machine: "2" }), "SHYAM").bonus, 638);

section = "9. Edit, delete and operator clash";
Store.upsert(state, { ...E1, stitch: 610000, id: undefined });
d = dash();
check("Edit M-1 1 Feb Day to 6,10,000 → RAMU ₹810 → ₹1,060 (650 + 400 + 10 top-up)", op(d, "RAMU").bonus, 1964);
check("Editing a slot does not add a second row", state.entries.filter((e) => e.machine === 1 && e.date === "2030-02-01" && e.shift === "Day").length, 1);
Store.remove(state, E3.id);
d = dash();
check("Delete M-2 1 Feb Day → SHYAM −261", op(d, "SHYAM").bonus, 904);
check("Delete M-2 1 Feb Day → MOHAN −261", op(d, "MOHAN").bonus, 494);
check("Clash: RAMU on M-4 while on M-1, same date & shift", Store.operatorClashes(state, { machine: 4, date: "2030-02-01", shift: "Day", ops: ["RAMU"] }), [{ op: "RAMU", machine: 1 }]);
check("No clash on a different shift", Store.operatorClashes(state, { machine: 4, date: "2030-02-01", shift: "Night", ops: ["MOHAN"] }), []);

// ---------------------------------------------------------------------------
section = "10. Exported Excel recalculated cell by cell";
function exportCheck(label, st, y, m) {
  const sheets = {};
  for (const k of Engine.MACHINES) sheets[`M-${k}`] = Exporter.machineSheet(st, k, y, m);
  Store.ensureShape(st);
  const master = Exporter.masterSheet(st, y, m);
  sheets["Master Sheet"] = master.ws;
  sheets["Dashboard - Operator"] = Exporter.dashboardSheet(st, y, m);
  sheets["Salary - Operator"] = Exporter.salarySheet(st, y, m, master.ends);
  sheets["Salary - Supervisor"] = Exporter.staffSheet(st, "supervisors", y, m, master.ends);
  sheets["Salary - Designer"] = Exporter.staffSheet(st, "designers", y, m, master.ends);
  sheets["_DaysHelper"] = Exporter.daysHelperSheet(st, y, m);
  sheets["_RateDaysHelper"] = Exporter.rateDaysHelperSheet(st, y, m);
  sheets["_FixHelper"] = Exporter.fixHelperSheet(st, y, m);
  sheets["_HolidayHelper"] = Exporter.holidayHelperSheet(st, y, m);
  const value = workbookEvaluator(sheets);
  for (const name of ["Salary - Operator", "_DaysHelper", "_RateDaysHelper", "_FixHelper", "_HolidayHelper", "Salary - Supervisor", "Salary - Designer", "Master Sheet"]) {
    const ws = sheets[name];
    let n = 0, bad = 0;
    for (const addr of Object.keys(ws)) {
      if (!ws[addr].f) continue;
      n++;
      if (value(name, addr) !== ws[addr].v) bad++;
    }
    check(`${label}: ${name} formulas = app (${n} cells)`, bad, 0);
  }
  let bonusCells = 0, bonusBad = 0, dashCells = 0, dashBad = 0;
  for (const k of Engine.MACHINES) {
    const ws = sheets[`M-${k}`];
    for (const addr of Object.keys(ws)) {
      if (!/^(M|AB)\d+$/.test(addr) || !ws[addr].f) continue;
      bonusCells++;
      const v = value(`M-${k}`, addr), want = ws[addr].v; // v = app's value written next to the formula
      if (!(v === want || (want === "" && v === ""))) bonusBad++;
    }
  }
  const dws = sheets["Dashboard - Operator"];
  for (const addr of Object.keys(dws)) {
    if (!dws[addr].f) continue;
    dashCells++;
    if (value("Dashboard - Operator", addr) !== dws[addr].v) dashBad++;
  }
  check(`${label}: Bonus formulas = app (${bonusCells} cells)`, bonusBad, 0);
  check(`${label}: Dashboard formulas = app (${dashCells} cells)`, dashBad, 0);
  return { sheets, value };
}
exportCheck("Feb 2030 scenario", state, 2030, 2);
const seedBox = {};
new Function("window", fs.readFileSync(path.join(__dirname, "../js/seed-june-2026.js"), "utf8"))(seedBox);
exportCheck("June 2026 real data", Store.fromSeed(seedBox.SEED_JUNE_2026), 2026, 6);
exportCheck("June 2026, base pay by days present", { ...Store.fromSeed(seedBox.SEED_JUNE_2026), salary: { base: 19500, basis: "perDay", perOp: { TUNA: 21000 } } }, 2026, 6);

// ---------------------------------------------------------------------------
section = "12. Salary - Operator (day rate ₹650 × days + bonus; owner 26 Nov 2026)";
{
  const st = makeFeb();
  const sal = () => Store.salary(st, 2030, 2);
  const row = (s, name) => s.rows.find((r) => r.operator === name);
  const pick = (r) => [r.daysPresent, r.basePay, r.bonus, r.total];
  let s = sal();
  check("Default: day rate ₹650, paid by days present", [s.settings.base, s.settings.basis], [650, "perDay"]);
  check("Default by days present: RAMU 3 days, 1 of them a 1-op Fix day", pick(row(s, "RAMU")), [3, 1300, 1714, 3014], "650 × (3 − 1), absent 2+ days → no paid leave");
  check("RAMU has 1 one-operator Fix day; SHYAM and MOHAN none", ["RAMU", "SHYAM", "MOHAN"].map((n) => row(s, n).fixDays), [1, 0, 0]);

  // BANDH = machine closed: never a salary row, even with shifts
  {
    const b = makeFeb();
    b.operators.push("BANDH");
    Store.upsert(b, { machine: 6, date: "2030-02-03", shift: "Day", stitch: null, mode: "", ops: ["BANDH"] });
    Store.upsert(b, { machine: 7, date: "2030-02-03", shift: "Night", stitch: "x", mode: "", ops: ["bandh"] });
    const bs = Store.salary(b, 2030, 2);
    check("BANDH (machine closed) has no salary row", bs.rows.some((r) => r.operator.toUpperCase() === "BANDH"), false);
    check("BANDH rows change nobody's salary", bs.totals.total, Store.salary(makeFeb(), 2030, 2).totals.total);
    check("BANDH still shows on the machine sheet", Store.machineSheet(b, 6, 2030, 2).rows[2].Day.entry.ops[0], "BANDH");
  }

  st.salary = { unit: "day", base: 650, basis: "full", perOp: {} };
  s = sal();
  check("Full month setting still available", s.settings.basis, "full");
  check("RAMU (full month, 1 Fix day): days present, base pay, bonus, total", pick(row(s, "RAMU")), [3, 17550, 1714, 19264], "650 × (28 − 1)");
  check("SHYAM: days present, base pay, bonus, total", pick(row(s, "SHYAM")), [2, 18200, 1165, 19365], "650 × 28");
  check("MOHAN: days present, base pay, bonus, total", pick(row(s, "MOHAN")), [3, 18200, 755, 18955], "x / blank day counts as present");
  check("GOPAL (no shifts this month): nothing paid", pick(row(s, "GOPAL")), [0, 0, 0, 0]);
  check("Month totals: base pay, bonus, total, operators paid", [s.totals.basePay, s.totals.bonus, s.totals.total, s.totals.paid], [53950, 3634, 57584, 3]);
  check("Salary bonus = Dashboard bonus for every operator", s.rows.every((r) => r.bonus === Store.dashboard(st, 2030, 2, {}).rows.find((x) => x.operator === r.operator).bonus), true);

  st.salary = { unit: "day", base: 650, basis: "full", perOp: { SHYAM: 800 } };
  s = sal();
  check("Own day rate for one operator (SHYAM ₹800 × 28)", pick(row(s, "SHYAM")), [2, 22400, 1165, 23565]);
  check("Others keep ₹650 a day (MOHAN, 650 × 28)", row(s, "MOHAN").basePay, 18200);

  st.salary = { unit: "day", base: 650, basis: "perDay", perOp: {} };
  s = sal();
  check("By days present: RAMU 3 days, 1 Fix day", pick(row(s, "RAMU")), [3, 1300, 1714, 3014], "650 × 2, no paid leave (absent 25)");
  check("By days present: SHYAM 2 of 28 days", pick(row(s, "SHYAM")), [2, 1300, 1165, 2465], "650 × 2, no paid leave (absent 26)");
  st.salary = { unit: "day", base: 633.33, basis: "perDay", perOp: {} };
  check("Day rate with paise: 633.33 × 3 = 1,899.99 → ₹1,900", sal().rows.find((r) => r.operator === "MOHAN").basePay, 1900);
  const old = { salary: { base: 19500, basis: "perDay", perOp: { TUNA: 21000, X: 22000 } } };
  Store.ensureShape(old);
  check("Old monthly salaries become day rates once (÷ 30)", [old.salary.unit, old.salary.base, old.salary.perOp.TUNA, old.salary.perOp.X], ["day", 650, 700, 733.33]);
  Store.ensureShape(old);
  check("…and are not divided again", old.salary.base, 650);

  // Present every day of the month → exactly the full base
  const full = { year: 2030, month: 2, operators: ["ANIL", "BABU"], entries: [], salary: { unit: "day", base: 650, basis: "perDay", perOp: {} } };
  for (let dd = 1; dd <= 28; dd++) Store.upsert(full, { machine: 1, date: Store.isoDate(2030, 2, dd), shift: "Day", stitch: 300000, mode: "Fixed", ops: ["ANIL", "BABU"] });
  check("By days present: all 28 days → 650 × (28 + 1 extra day, no absence) = ₹18,850", Store.salary(full, 2030, 2).rows[0].basePay, 18850);
  check("Fix below 4,00,000, 2 operators, every day → ₹300 bonus a day + salary ₹18,850", Store.salary(full, 2030, 2).rows[0].total, 18850 + 300 * 28);
  check("Two machines on the same date = 1 day present", (() => {
    const t = makeFeb();
    Store.upsert(t, { machine: 5, date: "2030-02-01", shift: "Day", stitch: 450000, mode: "Fixed", ops: ["RAMU"] });
    return Store.salary(t, 2030, 2).rows.find((r) => r.operator === "RAMU").daysPresent;
  })(), 3);
}

// ---------------------------------------------------------------------------
section = "13. Four operators on one shift (Mar 2030)";
{
  const st = { year: 2030, month: 3, operators: ["A", "B", "C", "D", "E"], entries: [], salary: { base: 19500, basis: "full", perOp: {} } };
  const add = (machine, date, shift, stitch, mode, ops) => Store.upsert(st, { machine, date, shift, stitch, mode, ops, pf: null, sf: null, ps: null, run: null, dno: null, notes: null });
  add(1, "2030-03-03", "Day", 710999, "Fixed", ["A", "B", "C", "D"]);    // 1,100 ÷ 4 = 275 each
  add(1, "2030-03-03", "Night", 422019, "Stitch", ["A", "B", "C", "D"]); // 100 + 422 = 522 each (not shared)
  add(2, "2030-03-04", "Day", 520432, "Fixed", ["A", "B", "C", "D"]);    // 800 ÷ 4 = 200 each
  add(3, "2030-03-04", "Night", 600000, "Fixed", ["B", "C", "D", "E"]);  // 1,000 ÷ 4 = 250 each
  const d4 = Store.dashboard(st, 2030, 3, {});
  const o4 = (n) => d4.rows.find((r) => r.operator === n);
  check("A: shifts / bonus / present days", [o4("A").days, o4("A").bonus, o4("A").presentDays], [3, 626, 2], "290+131+205 (top-up shared, Stitch shared)");
  check("D (Operator 4 box): shifts / bonus / present days", [o4("D").days, o4("D").bonus, o4("D").presentDays], [4, 876, 2], "290+131+205+250");
  check("E (only as Operator 4): shifts / bonus / present days", [o4("E").days, o4("E").bonus, o4("E").presentDays], [1, 250, 1]);
  check("Month total = 290×4 + 131×4 + 205×4 + 250×4", d4.kpi.bonus, 3504);
  check("Filter operator D", Store.dashboard(st, 2030, 3, { operator: "D" }).kpi.bonus, 876);
  check("Machine sheet keeps Operator 4", Store.machineSheet(st, 1, 2030, 3).rows[2].Day.entry.ops[3], "D");
  check("Clash found for Operator 4", Store.operatorClashes(st, { machine: 5, date: "2030-03-03", shift: "Day", ops: ["D"] }), [{ op: "D", machine: 1 }]);
  const s4 = Store.salary(st, 2030, 3);
  check("Salary D: days present, base pay, bonus, total", (({ daysPresent, basePay, bonus, total }) => [daysPresent, basePay, bonus, total])(s4.rows.find((r) => r.operator === "D")), [2, 20150, 876, 21026], "full month: 650 × 31");

  const m1 = Exporter.machineSheet(st, 1, 2030, 3);
  check("Export headers: L2 Operator 4, M2 Bonus, N2 Notes", [m1.L2.v, m1.M2.v, m1.N2.v], ["Operator 4", "Bonus", "Notes"]);
  check("Export headers: P1 NIGHT, AA2 Operator 4, AB2 Bonus, AC2 Notes", [m1.P1.v, m1.AA2.v, m1.AB2.v, m1.AC2.v], ["NIGHT M-1", "Operator 4", "Bonus", "Notes"]);
  check("Export 3 Mar: L5 = D, M5 = 290, AA5 = D, AB5 = 131", [m1.L5.v, m1.M5.v, m1.AA5.v, m1.AB5.v], ["D", 290, "D", 131]);
  check("Export sheet range A1:AC33", m1["!ref"], "A1:AC33");
  exportCheck("Four operators (Mar 2030)", st, 2030, 3);
}

// ---------------------------------------------------------------------------
section = "14. Fix with 1 operator: ₹650 day wage replaces that day's base (Apr 2030, 30 days)";
{
  const st = { year: 2030, month: 4, operators: ["RAVI", "SONU", "TARA"], entries: [], salary: { base: 19500, basis: "perDay", perOp: {} } };
  const add = (machine, date, shift, stitch, mode, ops) => Store.upsert(st, { machine, date, shift, stitch, mode, ops, pf: null, sf: null, ps: null, run: null, dno: null, notes: null });
  add(1, "2030-04-01", "Day", 520432, "Fixed", ["RAVI"]);          // alone: 850, Fix day
  add(1, "2030-04-01", "Night", 380000, "Fixed", ["RAVI"]);        // alone again, same date: 650 (date counted once)
  add(2, "2030-04-02", "Day", 710999, "Fixed", ["RAVI"]);          // alone, 7,00,000+: 1,250, Fix day
  add(3, "2030-04-03", "Day", 520432, "Fixed", ["RAVI", "SONU"]);  // shared: 400 each, normal base day
  add(4, "2030-04-04", "Day", 422019, "Stitch", ["RAVI"]);         // Stitch: 522, normal base day
  add(5, "2030-04-05", "Day", "x", "", ["RAVI"]);                  // machine off: present, no ₹650, normal base day
  add(6, "2030-04-06", "Day", 600000, "Fixed", ["TARA"]);          // alone: 1,050
  add(6, "2030-04-06", "Night", 450000, "Stitch", ["TARA"]);       // same date, Stitch: 550
  const s = Store.salary(st, 2030, 4);
  const r = (n) => s.rows.find((x) => x.operator === n);
  const pick = (x) => [x.daysPresent, x.fixDays, x.basePay, x.bonus, x.total];
  check("RAVI: present 5, Fix days 2, base 19,500×3÷30, bonus, total", pick(r("RAVI")), [5, 2, 1950, 3712, 5662], "650 × 3, no leave (absent 25)");
  check("SONU: shared Fix day keeps normal base", pick(r("SONU")), [1, 0, 650, 410, 1060], "1 day, no leave (absent 29)");
  check("TARA: Fix alone + Stitch on the same date → 1 Fix day, no base that day", pick(r("TARA")), [1, 1, 0, 1600, 1600], "1,050 + 550, no base, no leave");
  check("Machine off (x) alone on Fix is not a Fix day", Engine.calcBonus({ stitch: "x", mode: "Fixed", ops: ["RAVI"] }).soloFix, undefined);
  st.salary.basis = "full";
  check("Full month: RAVI base = 19,500 × (30 − 2) ÷ 30", Store.salary(st, 2030, 4).rows.find((x) => x.operator === "RAVI").basePay, 18200);
  st.salary.basis = "perDay";
  st.salary.perOp = { RAVI: 21000 };
  check("Own base ₹21,000 (= ₹700 a day): RAVI base = 700 × 3", Store.salary(st, 2030, 4).rows.find((x) => x.operator === "RAVI").basePay, 2100);
  st.salary.perOp = {};
  const all = { year: 2030, month: 4, operators: ["ANIL"], entries: [], salary: { base: 19500, basis: "perDay", perOp: {} } };
  for (let dd = 1; dd <= 30; dd++) Store.upsert(all, { machine: 1, date: Store.isoDate(2030, 4, dd), shift: "Day", stitch: 300000, mode: "Fixed", ops: ["ANIL"] });
  check("Alone on Fix below 4,00,000 every day: 30 × ₹650 + 1 extra day ₹650 (no absence)", pick(Store.salary(all, 2030, 4).rows[0]), [30, 30, 650, 19500, 20150]);
  { const r = Store.salary(all, 2030, 4).rows[0];
    check("Salary page split: solo Fix ₹650 wage counts as salary, bonus 0", [r.dayRate, r.salaryPay, r.bonusOnly, r.salaryPay + r.bonusOnly + r.extra], [650, 20150, 0, r.total]); }
  const fh = Exporter.fixHelperSheet(st, 2030, 4);
  const col = Object.keys(fh).find((a) => /^[A-Z]+1$/.test(a) && fh[a].v === "RAVI").replace("1", "");
  check("_FixHelper marks RAVI on 1 and 2 Apr only", [3, 4, 5, 6, 7].map((rr) => fh[col + rr].v), [1, 1, 0, 0, 0]);
  const sal = Exporter.salarySheet(st, 2030, 4);
  check("Salary sheet headers D–M", ["D5", "E5", "F5", "G5", "H5", "I5", "J5", "K5", "L5", "M5"].map((a) => sal[a].v), ["Days Present (M-1 to M-9)", "1-Operator Fix Days", "Paid Holidays", "Paid Leave", "Day Rate (₹ per day)", "Base Pay", "Bonus", "Extra Pay", "Total Salary Payable", "Notes"]);
  exportCheck("1-operator Fix month (Apr 2030)", st, 2030, 4);
  exportCheck("1-operator Fix month, full-month basis", { ...st, salary: { base: 19500, basis: "full", perOp: { SONU: 22000 } } }, 2030, 4);
}

// ---------------------------------------------------------------------------
section = "15. Bonus rates by month (Staff & Rates page)";
{
  const st = makeFeb();
  Store.ensureShape(st);
  const before = Store.dashboard(st, 2030, 2, {}).kpi.bonus;
  check("No saved rates: default rates (wage ₹650)", Store.ratesFor(st, 2030, 2).fixWage, 650);
  // Change from March 2030: February must not move
  const r = JSON.parse(JSON.stringify(Engine.DEFAULT_RATES)); r.fixWage = 700; r.ranges[2].shared = 900; r.ranges[1].stitchExtra = 150;
  Store.setRates(st, "2030-03", r);
  check("Rates saved from March leave February untouched", Store.dashboard(st, 2030, 2, {}).kpi.bonus, before);
  check("March uses the new wage", Store.ratesFor(st, 2030, 3).fixWage, 700);
  check("Later months keep the March rates", Store.ratesFor(st, 2031, 1).fixWage, 700);
  check("March 1-op Fix 5,00,000 → 700 + 200", Store.bonus(st, { date: "2030-03-01", stitch: 500000, mode: "Fixed", ops: ["RAMU"] }).bonus, 900);
  check("March 2-op Fix 5,20,432 → (900 + 20) ÷ 2", Store.bonus(st, { date: "2030-03-01", stitch: 520432, mode: "Fixed", ops: ["A", "B"] }).bonus, 460);
  check("March Stitch 4,22,019 → 150 + 422", Store.bonus(st, { date: "2030-03-01", stitch: 422019, mode: "Stitch", ops: ["A"] }).bonus, 572);
  // Now change February itself
  Store.setRates(st, "2030-02", r);
  check("Rates saved from February change February", Store.dashboard(st, 2030, 2, {}).kpi.bonus, before + 50 + 25 * 2 + 50 * 2); // wage +50; Stitch (150+422)÷2 +25 ×2; Fix 2-op (900+20)÷2 +50 ×2
  check("Two saved sets, sorted", (st.rateHistory || []).map((h) => h.from), ["2030-02", "2030-03"]);
  Store.removeRates(st, "2030-02");
  check("Removing the February set restores February", Store.dashboard(st, 2030, 2, {}).kpi.bonus, before);
  // Moving a range edge
  const r2 = JSON.parse(JSON.stringify(Engine.DEFAULT_RATES)); r2.ranges[1].from = 380000;
  check("Range edge moved to 3,80,000: Fix 3,89,000 alone → ₹750 + ₹9 top-up", Engine.calcBonus({ stitch: 389000, mode: "Fixed", ops: ["A"] }, r2).bonus, 759);
  check("Rates are cleaned (text → number, sorted)", Engine.normalizeRates({ fixWage: "700", ranges: [{ from: 5, stitchExtra: "1", fixBonus: 0, shared: 0 }, { from: 400000, stitchExtra: 100, fixBonus: 100, shared: 700 }] }).ranges[0].from, 0);
  // Excel: the bonus cells read the Master Sheet rate table
  const st3 = makeFeb(); Store.ensureShape(st3); Store.setRates(st3, "2030-02", r);
  const { sheets, value } = exportCheck("February with changed rates", st3, 2030, 2);
  check("Master Sheet holds the month's wage", sheets["Master Sheet"].K2.v, 700);
  check("Bonus formula reads the Master Sheet", /'Master Sheet'!\$M\$/.test(sheets["M-1"].M3.f), true);
  sheets["Master Sheet"].K2 = { t: "n", v: 800 };
  const v2 = require("./xl-eval.js").workbookEvaluator(sheets);
  check("Changing the wage in Excel recalculates M-1 1 Feb Day (460053 alone → 800 + 100 + 60)", v2("M-1", "M3"), 960);
}

// ---------------------------------------------------------------------------
section = "17. Stitch mode: ₹ per stitches is editable (Staff & Rates page)";
{
  const D = () => JSON.parse(JSON.stringify(Engine.DEFAULT_RATES));
  const sb = (stitch, rates, ops = ["A"]) => Engine.calcBonus({ stitch, mode: "Stitch", ops }, rates).bonus;
  check("Default is ₹1 per 1,000 stitches", [Engine.DEFAULT_RATES.stitchRupees, Engine.DEFAULT_RATES.stitchPer], [1, 1000]);
  check("Default: 4,22,019 → 100 + 422", sb(422019, D()), 522);
  const r2 = D(); r2.stitchRupees = 2; r2.stitchPer = 500;
  check("₹2 per 500: 4,22,019 → 100 + 844 × 2", sb(422019, r2), 1788);
  check("₹2 per 500: 3,50,500 → 701 × 2 (no range extra)", sb(350500, r2), 1402);
  check("₹2 per 500: 499 stitches → ₹0", sb(499, r2), 0);
  check("₹2 per 500: 500 stitches → ₹2", sb(500, r2), 2);
  const r3 = D(); r3.stitchRupees = 1.5;
  check("₹1.5 per 1,000: 4,21,999 → 100 + 421 × 1.5 = 731 (paise dropped)", sb(421999, r3), 731);
  check("₹1.5 per 1,000: 4,22,019 → 100 + 633", sb(422019, r3), 733);
  const r4 = D(); r4.stitchRupees = 0;
  check("₹0 per 1,000: only the range extra (4,22,019 → 100)", sb(422019, r4), 100);
  check("₹0 per 1,000: below 4L → ₹0", sb(350500, r4), 0);
  const r5 = D(); r5.stitchRupees = 0.01; r5.stitchPer = 1;
  check("₹0.01 per stitch: 4,22,019 → 100 + 4,220", sb(422019, r5), 4320);
  const r6 = D(); r6.stitchRupees = 3; r6.stitchPer = 2000;
  check("₹3 per 2,000: 6,51,999 → 500 + 325 × 3", sb(651999, r6), 1475);
  check("Shared by 3 operators: 1,788 ÷ 3 = 596 each", sb(422019, r2, ["A", "B", "C"]), 596);
  check("Fix mode is not affected by the Stitch rate", Engine.calcBonus({ stitch: 520432, mode: "Fixed", ops: ["A"] }, r2).bonus, 870);
  check("Explanation shows the new rate", /₹2 per 500 stitches/.test(Engine.calcBonus({ stitch: 422019, mode: "Stitch", ops: ["A"] }, r2).explain), true);
  // Cleaning
  check("Old saved rates without the fields → ₹1 per 1,000", [Engine.normalizeRates({ fixWage: 650, ranges: D().ranges }).stitchRupees, Engine.normalizeRates({ fixWage: 650, ranges: D().ranges }).stitchPer], [1, 1000]);
  check("Stitch count 0 is refused → 1,000", Engine.normalizeRates({ ...D(), stitchPer: 0 }).stitchPer, 1000);
  check("Negative rupees refused → ₹1", Engine.normalizeRates({ ...D(), stitchRupees: -2 }).stitchRupees, 1);
  check("Text numbers are read (\"2\", \"500\")", [Engine.normalizeRates({ ...D(), stitchRupees: "2", stitchPer: "500" }).stitchRupees, Engine.normalizeRates({ ...D(), stitchRupees: "2", stitchPer: "500" }).stitchPer], [2, 500]);
  check("Rate text", [Engine.perText(r2), Engine.perText(r2, true)], ["₹2 per 500 stitches", "₹2/500"]);
  // By month
  const st = makeFeb(); Store.ensureShape(st);
  const before = Store.dashboard(st, 2030, 2, {}).kpi.bonus;
  Store.setRates(st, "2030-03", r2);
  check("Saved from March: February unchanged", Store.dashboard(st, 2030, 2, {}).kpi.bonus, before);
  check("March Stitch 4,22,019 uses ₹2 per 500", Store.bonus(st, { date: "2030-03-05", stitch: 422019, mode: "Stitch", ops: ["A"] }).bonus, 1788);
  Store.setRates(st, "2030-02", r2);
  check("Saved from February: Feb bonus total recalculated", Store.dashboard(st, 2030, 2, {}).kpi.bonus, before + (894 - 261) * 2 + (467 - 117) * 3); // 1,788 ÷ 2 and 1,402 ÷ 3
  const sh = Store.dashboard(st, 2030, 2, {}).rows.find((r) => r.operator === "SHYAM");
  check("SHYAM's salary bonus follows the new rate", Store.salary(st, 2030, 2).rows.find((r) => r.operator === "SHYAM").bonus, sh.bonus);
  Store.removeRates(st, "2030-02");
  check("Removing the set restores February", Store.dashboard(st, 2030, 2, {}).kpi.bonus, before);
  // Excel
  const st2 = makeFeb(); Store.ensureShape(st2); Store.setRates(st2, "2030-02", r2);
  const { sheets } = exportCheck("February with ₹2 per 500", st2, 2030, 2);
  check("Master Sheet K3 / L3 hold ₹ and stitches", [sheets["Master Sheet"].K3.v, sheets["Master Sheet"].L3.v], [2, 500]);
  check("Stitch part of the bonus formula reads K3 and L3", /INT\(ROUND\(INT\(G3\/'Master Sheet'!\$L\$3\)\*'Master Sheet'!\$K\$3,2\)\)/.test(sheets["M-2"].M3.f), true);
  check("M-2 1 Feb Day in the export = ₹1,788 ÷ 2 = ₹894", sheets["M-2"].M3.v, 894);
  sheets["Master Sheet"].K3 = { t: "n", v: 1 }; sheets["Master Sheet"].L3 = { t: "n", v: 1000 };
  const v3 = require("./xl-eval.js").workbookEvaluator(sheets);
  check("Changing K3/L3 back to ₹1 per 1,000 in Excel → 522 ÷ 2 = 261", v3("M-2", "M3"), 261);
  const st5 = makeFeb(); Store.ensureShape(st5); Store.setRates(st5, "2030-02", r3);
  exportCheck("February with ₹1.5 per 1,000 (paise)", st5, 2030, 2);
  check("Export with default rates reads K3/L3 too", /INT\(ROUND\(INT\(G3\/'Master Sheet'!\$L\$3\)/.test(Exporter.machineSheet(makeFeb(), 2, 2030, 2).M3.f), true);
  check("Formula without the Master Sheet keeps INT(G3/1000)", /\+INT\(G3\/1000\)/.test(Engine.excelFormula(3, "Day")), true);
  check("Formula without the Master Sheet, ₹2 per 500", /INT\(ROUND\(INT\(G3\/500\)\*2,2\)\)/.test(Engine.excelFormula(3, "Day", r2)), true);
  check("Typed in Excel (no Master Sheet), ₹2 per 500: 4,22,019 → 1,788", evalFormula(Engine.excelFormula(3, "Day", r2), { G3: 422019, H3: "Stitch", I3: "A" }), 1788);
}

// ---------------------------------------------------------------------------
section = "18. Fix top-up above the range start (both 1 and 2+ operators, editable)";
{
  const D = () => JSON.parse(JSON.stringify(Engine.DEFAULT_RATES));
  const fb = (stitch, ops, rates) => Engine.calcBonus({ stitch, mode: "Fixed", ops }, rates).bonus;
  check("Default top-up is ₹1 per 1,000", [Engine.DEFAULT_RATES.fixTopRupees, Engine.DEFAULT_RATES.fixTopPer], [1, 1000]);
  check("Your example 4,42,300 alone → 650 + 100 + 42", fb(442300, ["A"]), 792);
  check("4,99,504 alone (M-1 26 Jun Night) → 650 + 100 + 99", fb(499504, ["A"]), 849);
  check("5,00,000 alone: top-up starts again at ₹0", fb(500000, ["A"]), 850);
  check("5,20,432 with 2 operators → (800 + 20) ÷ 2", fb(520432, ["A", "B"]), 410);
  check("5,20,432 with 3 operators → (800 + 20) ÷ 3 = 273.33 → 273", fb(520432, ["A", "B", "C"]), 273);
  check("Below 4,00,000 alone: no top-up (₹650)", fb(399999, ["A"]), 650);
  check("Below 4,00,000 with 2 operators: ₹600 ÷ 2, no top-up", fb(399999, ["A", "B"]), 300);
  check("7,10,999 alone: top-up from 7,00,000 → 650 + 600 + 10", fb(710999, ["A"]), 1260);
  check("Stitch mode has no Fix top-up", Engine.calcBonus({ stitch: 442300, mode: "Stitch", ops: ["A"] }).bonus, 542);
  check("Explanation names the top-up", /₹42 top-up \(42,300 above 4,00,000/.test(Engine.calcBonus({ stitch: 442300, mode: "Fixed", ops: ["A"] }).explain), true);
  const off = D(); off.fixTopRupees = 0;
  check("Top-up ₹0 (off): 4,42,300 alone → ₹750", fb(442300, ["A"], off), 750);
  check("Top-up ₹0 (off): 5,20,432 with 2 → ₹400", fb(520432, ["A", "B"], off), 400);
  const r2 = D(); r2.fixTopRupees = 2; r2.fixTopPer = 500;
  check("₹2 per 500: 4,42,300 alone → 650 + 100 + 84 × 2", fb(442300, ["A"], r2), 918);
  check("₹2 per 500: 5,20,432 with 2 → (800 + 40 × 2) ÷ 2", fb(520432, ["A", "B"], r2), 440);
  const r3 = D(); r3.fixTopRupees = 1.5;
  check("₹1.5 per 1,000: 4,42,300 alone → 650 + 100 + 63 (paise dropped)", fb(442300, ["A"], r3), 813);
  check("Old saved rates without top-up fields → ₹1 per 1,000", [Engine.normalizeRates({ fixWage: 650, ranges: D().ranges }).fixTopRupees, Engine.normalizeRates({ fixWage: 650, ranges: D().ranges }).fixTopPer], [1, 1000]);
  check("Top-up count 0 refused → 1,000", Engine.normalizeRates({ ...D(), fixTopPer: 0 }).fixTopPer, 1000);
  check("Top-up text", [Engine.fixTopText(r2, true), Engine.fixTopText(off, true)], ["₹2/500", ""]);
  // By month
  const st = makeFeb(); Store.ensureShape(st);
  const before = Store.dashboard(st, 2030, 2, {}).kpi.bonus;
  Store.setRates(st, "2030-03", off);
  check("Top-up off from March: February keeps the top-up", Store.dashboard(st, 2030, 2, {}).kpi.bonus, before);
  check("March 4,42,300 alone without top-up → ₹750", Store.bonus(st, { date: "2030-03-02", stitch: 442300, mode: "Fixed", ops: ["A"] }).bonus, 750);
  Store.setRates(st, "2030-02", off);
  check("Top-up off for February: total drops by 110 (60 + 20 + 30)", Store.dashboard(st, 2030, 2, {}).kpi.bonus, before - 110);
  check("RAMU's salary bonus follows", Store.salary(st, 2030, 2).rows.find((r) => r.operator === "RAMU").bonus, 1634);
  // Excel
  const st2 = makeFeb(); Store.ensureShape(st2); Store.setRates(st2, "2030-02", r2);
  const { sheets } = exportCheck("February with Fix top-up ₹2 per 500", st2, 2030, 2);
  check("Master Sheet M2 / N2 hold the top-up", [sheets["Master Sheet"].M2.v, sheets["Master Sheet"].N2.v], [2, 500]);
  check("M-1 1 Feb Day in the export (4,60,053 alone) = 650 + 100 + 120 × 2", sheets["M-1"].M3.v, 990);
  sheets["Master Sheet"].M2 = { t: "n", v: 0 };
  const v4 = require("./xl-eval.js").workbookEvaluator(sheets);
  check("Top-up set to ₹0 in Excel → M-1 1 Feb Day = 750", v4("M-1", "M3"), 750);
  check("…and the shared Night (5,20,432, 2 ops) = 400", v4("M-1", "AB3"), 400);
  sheets["Master Sheet"].M2 = { t: "n", v: 1 }; sheets["Master Sheet"].N2 = { t: "n", v: 1000 };
  const v5 = require("./xl-eval.js").workbookEvaluator(sheets);
  check("Top-up back to ₹1 per 1,000 in Excel → 810 and 410", [v5("M-1", "M3"), v5("M-1", "AB3")], [810, 410]);
  exportCheck("February with top-up off", (() => { const x = makeFeb(); Store.ensureShape(x); Store.setRates(x, "2030-02", off); return x; })(), 2030, 2);
  check("Formula without the Master Sheet, top-up off → no top-up part", /\/1000\)\)\)\/COUNTA/.test(Engine.excelFormula(3, "Day", off)), false);
}

// ---------------------------------------------------------------------------
section = "20. Dashboard TOTAL Days counts each date once (owner, 22 Nov 2026)";
{
  const juneSt = Store.fromSeed(seedBox.SEED_JUNE_2026);
  const jd = Store.dashboard(juneSt, 2026, 6, {});
  const jr = (n) => jd.rows.find((r) => r.operator === n);
  check("DEVA: machine days 27 + 30 + 1 = 58 shifts, TOTAL Days = 30 dates", [jr("DEVA").per[2].days, jr("DEVA").per[5].days, jr("DEVA").per[6].days, jr("DEVA").days, jr("DEVA").presentDays], [27, 30, 1, 58, 30]);
  check("VIJAY: 39 shifts, TOTAL Days = 30", [jr("VIJAY").days, jr("VIJAY").presentDays], [39, 30]);
  check("BHABULI: 36 shifts, TOTAL Days = 28", [jr("BHABULI").days, jr("BHABULI").presentDays], [36, 28]);
  check("No one has more TOTAL Days than days in June", jd.rows.every((r) => r.presentDays <= 30), true);
  check("Salary: all dates = Dashboard TOTAL Days; days present = dates on M-1 … M-9", Store.salary(juneSt, 2026, 6).rows.every((r) => r.daysAll === jr(r.operator).presentDays && r.daysPresent === jr(r.operator).rateDays), true);
  // Feb scenario: RAMU works M-1 Day and Night on 1 Feb → 1 date
  const fd = Store.dashboard(makeFeb(), 2030, 2, {});
  check("RAMU Feb: 5 shifts on 3 dates → TOTAL Days 3", [fd.rows.find((r) => r.operator === "RAMU").days, fd.rows.find((r) => r.operator === "RAMU").presentDays], [5, 3]);
  check("Machine filter M-1: RAMU TOTAL Days = 1 (Day + Night same date)", Store.dashboard(makeFeb(), 2030, 2, { machine: "1" }).rows.find((r) => r.operator === "RAMU").presentDays, 1);
  // Excel
  const { sheets, value } = exportCheck("June 2026 (TOTAL Days = dates)", juneSt, 2026, 6);
  const dws = sheets["Dashboard - Operator"];
  const rowOf = (n) => Object.keys(dws).find((a) => /^A\d+$/.test(a) && dws[a].v === n).slice(1);
  const tc = "AD"; // A + 14 machines × 2 columns → TOTAL Days in AD, Bonus in AE
  check("Excel header AD5 = Days Worked", dws.AD5.v, "Days Worked");
  check("Excel DEVA Days Worked = 30 (formula reads _DaysHelper)", [value("Dashboard - Operator", tc + rowOf("DEVA")), /_DaysHelper/.test(dws[tc + rowOf("DEVA")].f)], [30, true]);
  check("Excel BANDH Days Worked = its dates (8)", value("Dashboard - Operator", tc + rowOf("BANDH")), jr("BANDH").presentDays);
  check("Excel Salary Days Present still reads the right _RateDaysHelper columns", (() => { const ss = sheets["Salary - Operator"]; return Object.keys(ss).filter((a) => /^D\d+$/.test(a) && ss[a].f).every((a) => value("Salary - Operator", a) === ss[a].v); })(), true);
}

// ---------------------------------------------------------------------------
section = "16. Supervisors and designers (Master Sheet)";
{
  const st = makeFeb(); Store.ensureShape(st);
  check("Supervisors from the Master Sheet", st.staff.supervisors.map((p) => p.name).slice(0, 3), ["DHIRU", "SUDIP", "KIRAN"]);
  check("Designers from the Master Sheet (SACHIN = 3,750 × 4)", st.staff.designers.map((p) => [p.name, p.salary]), [["AJAY", 18750], ["SACHIN", 15000], ["AJAY ACCOUNT", 17000], ["PRAMOD SKECHER", 16000]]);
  let sup = Store.staffSalary(st, "supervisors", 2030, 2);
  check("No days typed yet: nothing paid, 9 missing", [sup.totals.pay, sup.totals.missing], [0, 9]);
  Store.setDaysWorked(st, "supervisors", "DHIRU", 2030, 2, 28);
  Store.setDaysWorked(st, "supervisors", "SUDIP", 2030, 2, 20);
  Store.setDaysWorked(st, "supervisors", "REKHABEN", 2030, 2, 13.5);
  sup = Store.staffSalary(st, "supervisors", 2030, 2);
  const p = (n) => sup.rows.find((r) => r.name === n).pay;
  check("DHIRU 28 of 28 days → full ₹25,500", p("DHIRU"), 25500);
  check("SUDIP 20 of 28 days → 22,500 × 20 ÷ 28 = 16,071.43", p("SUDIP"), 16071);
  check("REKHABEN 13.5 days → 4,200 × 13.5 ÷ 28 = 2,025", p("REKHABEN"), 2025);
  check("Days in month used, not 30 (Feb has 28)", sup.daysInMonth, 28);
  Store.setDaysWorked(st, "designers", "AJAY", 2030, 2, 14);
  check("Designer AJAY 14 of 28 days → ₹9,375", Store.staffSalary(st, "designers", 2030, 2).rows[0].pay, 9375);
  check("Days are kept per month (March still empty)", Store.staffSalary(st, "supervisors", 2030, 3).totals.pay, 0);
  check("Payroll total = operators + supervisors + designers", Store.payroll(st, 2030, 2).total, Store.salary(st, 2030, 2).totals.total + 25500 + 16071 + 2025 + 9375);
  check("Add supervisor (name cleaned)", Store.addStaff(st, "supervisors", "  new  person ", 12000).name, "NEW PERSON");
  check("Duplicate name refused", Store.addStaff(st, "supervisors", "dhiru", 1).ok, false);
  Store.updateStaff(st, "supervisors", "DHIRU", 28000);
  check("Salary change flows to pay", Store.staffSalary(st, "supervisors", 2030, 2).rows[0].pay, 28000);
  Store.removeStaff(st, "designers", "SACHIN");
  check("Remove designer", st.staff.designers.length, 3);
  const { sheets } = exportCheck("February with supervisors and designers", st, 2030, 2);
  const sv = sheets["Salary - Supervisor"], ds = sheets["Salary - Designer"];
  check("Supervisor sheet headers", ["B5", "C5", "E5", "F5", "G5"].map((a) => sv[a].v), ["Supervisor Name", "Base Salary", "Days Worked", "Total Days in Month", "Actual Salary"]);
  check("Supervisor salary formula uses days in month", sv.G6.f, 'IF(E6="","",ROUND(C6*IF(E6>0,MIN(F6,E6+$H$3),0)/F6,0))');
  check("Supervisor base salary looks up the Master Sheet", /VLOOKUP\(B6,'Master Sheet'!\$D\$2:\$E\$/.test(sv.C6.f), true);
  check("Designer sheet headers", ["B5", "C5", "D5", "E5", "F5"].map((a) => ds[a].v), ["Designer Name", "Total Days in Month", "Days Worked", "Monthly Base Salary", "Pro-Rated Salary"]);
  check("Master Sheet columns like the original", ["A1", "B1", "D1", "E1", "G1", "H1"].map((a) => sheets["Master Sheet"][a].v), ["Operator Name", "Day Rate (₹ per day)", "Supervisor Name", "Fixed Salary", "Designer Name", "Fixed Salary"]);
  check("Operator day rate looks up the Master Sheet", /VLOOKUP\(B6,'Master Sheet'!\$A\$2:\$B\$/.test(sheets["Salary - Operator"].H6.f), true);
}

section = "22. Extra pay for good work (owner, 26 Nov 2026)";
{
  const st = Store.fromSeed(seedBox.SEED_JUNE_2026);
  Store.ensureShape(st);
  const before = Store.payroll(st, 2026, 6);
  const tuna0 = Store.salary(st, 2026, 6).rows.find((r) => r.operator === "TUNA");
  check("No extra pay yet: every extra is 0", before.extra, 0);
  check("Set ₹2,000 for TUNA (operator)", Store.setExtraPay(st, "operators", "TUNA", 2026, 6, 2000, "  Best   output  ").ok, true);
  const tuna = Store.salary(st, 2026, 6).rows.find((r) => r.operator === "TUNA");
  // Absent days are cut (owner, 4 Dec 2026): TUNA present 29 of 30 June days → 2,000 ÷ 30 × 29 = 1,933.
  check("TUNA: typed 2,000 a month, present 29/30 → paid 1,933, reason tidied", [tuna.extraFull, tuna.extraDays, tuna.extra, tuna.extraNote], [2000, 29, 1933, "Best output"]);
  check("TUNA total = base pay + bonus + extra paid", tuna.total, tuna.basePay + tuna.bonus + 1933);
  check("TUNA total went up by exactly the extra paid", tuna.total - tuna0.total, 1933);
  check("Base pay and bonus unchanged by extra pay", [tuna.basePay, tuna.bonus], [tuna0.basePay, tuna0.bonus]);
  check("Operators total includes the extra paid", Store.salary(st, 2026, 6).totals.total - before.operators.totals.total, 1933);
  check("Other months untouched (July)", Store.extraFor(st, "operators", "TUNA", 2026, 7).amount, 0);
  Store.setDaysWorked(st, "supervisors", "DHIRU", 2026, 6, 30);
  check("Supervisor DHIRU: ₹500 extra", Store.setExtraPay(st, "supervisors", "DHIRU", 2026, 6, 500, "").ok, true);
  const dh = Store.staffSalary(st, "supervisors", 2026, 6).rows.find((r) => r.name === "DHIRU");
  check("DHIRU: pay 25,500 + extra 500 = 26,000", [dh.pay, dh.extra, dh.total], [25500, 500, 26000]);
  check("Designer with no days typed: extra ₹1,000 pays 0 until days are typed", (Store.setExtraPay(st, "designers", "AJAY", 2026, 6, 1000, "Festival"), Store.staffSalary(st, "designers", 2026, 6).rows.find((r) => r.name === "AJAY").total), 0);
  Store.setDaysWorked(st, "designers", "AJAY", 2026, 6, 0);
  check("Designer with 0 days worked: extra pays 0", Store.staffSalary(st, "designers", 2026, 6).rows.find((r) => r.name === "AJAY").total, 0);
  const pay = Store.payroll(st, 2026, 6);
  check("Payroll extra = 1,933 + 500 + 0, paid to 2 people", [pay.extra, pay.extraCount], [2433, 2]);
  check("Payroll total = all three groups' totals", pay.total, pay.operators.totals.total + pay.supervisors.totals.total + pay.designers.totals.total);
  check("Refused: negative", Store.setExtraPay(st, "operators", "TUNA", 2026, 6, -5, "").ok, false);
  check("Refused: paise", Store.setExtraPay(st, "operators", "TUNA", 2026, 6, 10.5, "").ok, false);
  check("Refused: not a number", Store.setExtraPay(st, "operators", "TUNA", 2026, 6, NaN, "").ok, false);
  check("Refused: unknown group", Store.setExtraPay(st, "cooks", "TUNA", 2026, 6, 5, "").ok, false);
  check("Refusal keeps the old amount", Store.extraFor(st, "operators", "TUNA", 2026, 6).amount, 2000);
  check("Reason is cut to 120 characters", (Store.setExtraPay(st, "operators", "RAMU", 2026, 6, 1, "x".repeat(300)), Store.extraFor(st, "operators", "RAMU", 2026, 6).note.length), 120);
  Store.setExtraPay(st, "operators", "RAMU", 2026, 6, 0, "");
  check("Amount 0 and no reason removes the record", st.extraPay["2026-06"].operators.RAMU, undefined);
  const { sheets, value } = exportCheck("June 2026 with extra pay", st, 2026, 6);
  const so = sheets["Salary - Operator"];
  const tr = Object.keys(so).find((a) => /^B\d+$/.test(a) && so[a].v === "TUNA").slice(1);
  check("Excel: TUNA Extra Pay (K) = paid, note shows the cut", [so["K" + tr].v, so["M" + tr].v], [1933, "Extra ₹2000 a month × 29/30 days · Best output"]);
  check("Excel: TUNA total formula adds the extra", so["L" + tr].f, `I${tr}+J${tr}+K${tr}`);
  check("Excel: TUNA total recalculates to the app's total", value("Salary - Operator", "L" + tr), tuna.total);
  const sv = sheets["Salary - Supervisor"], ds = sheets["Salary - Designer"];
  check("Excel: supervisor headers H–J", ["H5", "I5", "J5"].map((a) => sv[a].v), ["Extra Pay", "Total Payable", "Reason for Extra Pay"]);
  check("Excel: DHIRU total 26,000", value("Salary - Supervisor", "I6"), 26000);
  check("Excel: designer headers G–I", ["G5", "H5", "I5"].map((a) => ds[a].v), ["Extra Pay", "Total Payable", "Reason for Extra Pay"]);
  check("Excel: AJAY (0 days) total = 0", value("Salary - Designer", "H6"), 0);
  const extraTotRow = Object.keys(so).find((a) => /^B\d+$/.test(a) && so[a].v === "TOTAL").slice(1);
  check("Excel: Extra Pay column total", value("Salary - Operator", "K" + extraTotRow), 1933);
  check("Shape fix: older data gets an empty extraPay", Store.ensureShape({}).extraPay, {});
}

section = "22b. Extra pay cut for absent days (owner, 4 Dec 2026)";
{
  // Owner's rule: ₹2,000 ÷ days in month × days present. 26 of 30 → 4 days cut; 26 of 31 → 5 days cut.
  check("2,000, 26 of 30 days → 1,733", Store.extraPaid(2000, 26, 30), 1733);
  check("2,000, 26 of 31 days → 1,677", Store.extraPaid(2000, 26, 31), 1677);
  check("Full month → full amount (30 and 31)", [Store.extraPaid(2000, 30, 30), Store.extraPaid(2000, 31, 31)], [2000, 2000]);
  check("February 28 days, 20 present → 1,429", Store.extraPaid(2000, 20, 28), 1429);
  check("0 days → 0; no amount → 0", [Store.extraPaid(2000, 0, 30), Store.extraPaid(0, 30, 30)], [0, 0]);
  check("Never more than the typed amount", Store.extraPaid(2000, 35, 30), 2000);
  check("Half day for staff: 25.5 of 30 → 1,700", Store.extraPaid(2000, 25.5, 30), 1700);
  // Operators: a paid holiday they did not work counts as present.
  const st = Store.fromSeed(seedBox.SEED_JUNE_2026);
  Store.ensureShape(st);
  const tuna = () => Store.salary(st, 2026, 6).rows.find((r) => r.operator === "TUNA");
  const mine = Store.workedDates(st, 2026, 6).get("TUNA");
  const offDay = Array.from({ length: 30 }, (_, i) => `2026-06-${String(i + 1).padStart(2, "0")}`).find((d) => !mine.has(d));
  Store.setExtraPay(st, "operators", "TUNA", 2026, 6, 2000, "");
  check("TUNA 29/30 → 1,933", [tuna().extraDays, tuna().extra], [29, 1933]);
  Store.setHoliday(st, offDay, "Festival");
  check("TUNA's missing day made a paid holiday → 30/30, full 2,000", [tuna().extraDays, tuna().extra], [30, 2000]);
  // Staff: days worked + paid holidays.
  Store.setDaysWorked(st, "supervisors", "DHIRU", 2026, 6, 25);
  Store.setExtraPay(st, "supervisors", "DHIRU", 2026, 6, 2000, "");
  const dh = Store.staffSalary(st, "supervisors", 2026, 6).rows.find((r) => r.name === "DHIRU");
  check("Supervisor 25 days + 1 paid holiday = 26/30 → 1,733", [dh.extraDays, dh.extra, dh.total], [26, 1733, dh.pay + 1733]);
}

section = "23. Paid holidays (owner, 26 Nov 2026)";
{
  // Feb 2030 (28 days). RAMU works 1, 2, 3 Feb; SHYAM 1–2 Feb; MOHAN 1–3 Feb (see makeFeb). GOPAL has no shifts.
  const st = makeFeb();
  Store.ensureShape(st);
  const before = Store.salary(st, 2030, 2);
  const b = (n) => before.rows.find((r) => r.operator === n);
  check("Mark 10 Feb (Diwali) as paid holiday", Store.setHoliday(st, "2030-02-10", "  Diwali ").name, "Diwali");
  check("No name → 'Holiday'", Store.setHoliday(st, "2030-02-14", "").name, "Holiday");
  check("Bad date refused (30 Feb)", Store.setHoliday(st, "2030-02-30", "X").ok, false);
  check("Holidays of the month, in date order", Store.holidaysIn(st, 2030, 2).map((h) => h.date), ["2030-02-10", "2030-02-14"]);
  check("Other months see none (March)", Store.holidaysIn(st, 2030, 3).length, 0);
  let s = Store.salary(st, 2030, 2);
  const r = (n) => s.rows.find((x) => x.operator === n);
  check("SHYAM: 2 paid holidays", r("SHYAM").paidHolidays, 2);
  check("SHYAM base pay = 650 × (2 days + 2 holidays), absent 2+ → no leave", r("SHYAM").basePay, 650 * 4);
  check("SHYAM total up by exactly 2 × 650", r("SHYAM").total - b("SHYAM").total, 1300);
  check("RAMU: Fix day still not paid at base, holidays are", [r("RAMU").paidHolidays, r("RAMU").basePay], [2, 650 * (3 - 1 + 2)]);
  check("GOPAL (no shifts this month) gets no holiday pay", [r("GOPAL").paidHolidays, r("GOPAL").basePay], [0, 0]);
  check("Bonus is not touched by holidays", s.totals.bonus, before.totals.bonus);
  // Working on a holiday is a normal day, not double
  Store.setHoliday(st, "2030-02-01", "Republic");
  s = Store.salary(st, 2030, 2);
  check("SHYAM worked on 1 Feb (now a holiday): still 2 paid holidays, not 3", r("SHYAM").paidHolidays, 2);
  check("…and base pay stays 650 × 4", r("SHYAM").basePay, 2600);
  check("Month total of paid holiday days", s.totals.paidHolidays, s.rows.reduce((t, x) => t + x.paidHolidays, 0));
  // Full month basis: holidays are already inside the month
  st.salary = { unit: "day", base: 650, basis: "full", perOp: {} };
  check("Full month: base pay unchanged by holidays (650 × 28)", Store.salary(st, 2030, 2).rows.find((x) => x.operator === "SHYAM").basePay, 18200);
  st.salary = { unit: "day", base: 650, basis: "perDay", perOp: {} };
  // Supervisors / designers: holidays added to days worked (if > 0), capped at days in month
  Store.setDaysWorked(st, "supervisors", "DHIRU", 2030, 2, 20);
  Store.setDaysWorked(st, "supervisors", "SUDIP", 2030, 2, 27);
  Store.setDaysWorked(st, "supervisors", "KIRAN", 2030, 2, 0);
  const sup = Store.staffSalary(st, "supervisors", 2030, 2);
  const p = (n) => sup.rows.find((x) => x.name === n);
  check("DHIRU 20 days + 3 holidays: 25,500 × 23 ÷ 28", [p("DHIRU").paidHolidays, p("DHIRU").pay], [3, Math.round(25500 * 23 / 28)]);
  check("SUDIP 27 days + 3 holidays is capped at 28", [p("SUDIP").paidHolidays, p("SUDIP").pay], [1, 22500]);
  check("KIRAN 0 days: no holiday pay", [p("KIRAN").paidHolidays, p("KIRAN").pay], [0, 0]);
  check("Not entered yet (—): no holiday pay", p("HARI SHANKAR").pay, 0);
  // Excel
  const { sheets, value } = exportCheck("Feb 2030 with paid holidays", st, 2030, 2);
  const so = sheets["Salary - Operator"];
  const row = Object.keys(so).find((a) => /^B\d+$/.test(a) && so[a].v === "SHYAM").slice(1);
  check("Excel: SHYAM Paid Holidays (F) recalculates to 2", value("Salary - Operator", "F" + row), 2);
  check("Excel: SHYAM base pay formula adds holidays", so["I" + row].f, `IF(D${row}>0,ROUND(H${row}*(D${row}-E${row}+F${row}+G${row}),0),0)`);
  check("Excel: SHYAM base pay recalculates to 2,600", value("Salary - Operator", "I" + row), 2600);
  check("Excel: supervisor sheet holds the holiday count (H3)", sheets["Salary - Supervisor"].H3.v, 3);
  check("Excel: DHIRU recalculates with holidays", value("Salary - Supervisor", "G6"), Math.round(25500 * 23 / 28));
  const hs = Exporter.holidaysSheet(st, 2030, 2);
  check("Excel Holidays sheet lists the 3 dates with names", [hs.A5.v, hs.C5.v, hs.C6.v, hs.C7.v], ["01-02-2030", "Republic", "Diwali", "Holiday"]);
  // Remove
  Store.removeHoliday(st, "2030-02-14");
  check("Remove a holiday", Store.holidaysIn(st, 2030, 2).length, 2);
  check("Shape fix: older data gets empty holidays", Store.ensureShape({}).holidays, {});
}

section = "24. Move an entry to another date / machine / shift (owner, 26 Nov 2026)";
{
  const st = makeFeb();
  Store.ensureShape(st);
  const e = Store.findSlot(st, 1, "2030-02-01", "Day"); // RAMU alone, Fix 4,60,053
  const id = e.id, feb0 = Store.salary(st, 2030, 2).rows.find((r) => r.operator === "RAMU");
  check("Same place refused", Store.moveEntry(st, id, { machine: 1, date: "2030-02-01", shift: "Day" }).ok, false);
  check("Bad date refused", Store.moveEntry(st, id, { machine: 1, date: "2030-02-30", shift: "Day" }).ok, false);
  check("Bad machine refused", Store.moveEntry(st, id, { machine: 15, date: "2030-02-05", shift: "Day" }).ok, false);
  check("Bad shift refused", Store.moveEntry(st, id, { machine: 1, date: "2030-02-05", shift: "Evening" }).ok, false);
  const taken = Store.moveEntry(st, id, { machine: 1, date: "2030-02-01", shift: "Night" });
  check("Target with an entry: nothing changes, it is reported", [taken.ok, !!taken.taken, Store.findSlot(st, 1, "2030-02-01", "Day").id], [false, true, id]);
  const n0 = st.entries.length;
  const r = Store.moveEntry(st, id, { machine: 1, date: "2030-03-05", shift: "Day" });
  check("Move to another month: ok, same id, numbers kept", [r.ok, r.entry.id, r.entry.stitch, r.entry.ops.join()], [true, id, 460053, "RAMU"]);
  check("Old slot is empty, new slot has it", [Store.findSlot(st, 1, "2030-02-01", "Day"), Store.findSlot(st, 1, "2030-03-05", "Day").id], [undefined, id]);
  check("Number of entries unchanged", st.entries.length, n0);
  const feb1 = Store.salary(st, 2030, 2).rows.find((x) => x.operator === "RAMU");
  check("February: RAMU loses that shift's bonus (750 + top-up 60)", feb0.bonus - feb1.bonus, 810);
  check("March: RAMU has it", Store.machineSheet(st, 1, 2030, 3).rows[4].Day.calc.bonus, 810);
  // Replace
  const before = st.entries.length;
  const night = Store.findSlot(st, 1, "2030-02-01", "Night");
  const r2 = Store.moveEntry(st, id, { machine: 1, date: "2030-02-01", shift: "Night" }, true);
  check("Replace: moved and the old target entry deleted", [r2.ok, r2.replaced.id, st.entries.length, Store.findSlot(st, 1, "2030-02-01", "Night").id], [true, night.id, before - 1, id]);
  check("Gone entry cannot be moved", Store.moveEntry(st, "nope", { machine: 2, date: "2030-02-05", shift: "Day" }).ok, false);
  // Rates of the new month are used
  const rr = JSON.parse(JSON.stringify(Engine.DEFAULT_RATES)); rr.fixWage = 700;
  Store.setRates(st, "2030-04", rr);
  Store.moveEntry(st, id, { machine: 3, date: "2030-04-10", shift: "Day" });
  check("Moved into a month with other rates: bonus uses them (700 + 100 + 60)", Store.bonus(st, Store.findSlot(st, 3, "2030-04-10", "Day")).bonus, 860);
}

section = "25. Paid leave: 1 absent day a month paid (owner, 28 Nov 2026)";
{
  // April 2030 has 30 days. Pairs on each machine so no shift is a 1-operator Fix day.
  // ANIL works every day, BALU every day but 7 Apr, CHOTU 1–25 Apr, DINU only 1 Apr.
  const st = { year: 2030, month: 4, operators: ["ANIL", "BALU", "CHOTU", "DINU"], entries: [], salary: { unit: "day", base: 650, basis: "perDay", perOp: {} } };
  const add = (k, dd, ops) => Store.upsert(st, { machine: k, date: Store.isoDate(2030, 4, dd), shift: "Day", stitch: 300000, mode: "Fixed", ops });
  for (let dd = 1; dd <= 30; dd++) {
    add(1, dd, dd === 1 ? ["ANIL", "PAL", "DINU"] : ["ANIL", "PAL"]);
    if (dd !== 7) add(2, dd, ["BALU", "QUIN"]);
    if (dd <= 25) add(3, dd, ["CHOTU", "RONY"]);
  }
  Store.ensureShape(st);
  let s = Store.salary(st, 2030, 4);
  const r = (n) => s.rows.find((x) => x.operator === n);
  const pick = (x) => [x.daysPresent, x.absent, x.paidLeave, x.basePay];
  check("Default: 1 paid leave day a month", s.settings.paidLeave, 1);
  check("ANIL present all 30 days: no absence → 1 extra day paid", pick(r("ANIL")), [30, 0, 1, 20150]);
  check("BALU absent 1 day: that day is paid", pick(r("BALU")), [29, 1, 1, 19500]);
  check("CHOTU absent 5 days: no leave pay", pick(r("CHOTU")), [25, 5, 0, 650 * 25]);
  check("DINU 1 day: absent 29 → no leave", pick(r("DINU")), [1, 29, 0, 650]);
  check("Bonus not touched by leave", s.totals.bonus, Store.dashboard(st, 2030, 4, {}).kpi.bonus);
  check("Month total of paid leave days", s.totals.paidLeave, s.rows.reduce((t, x) => t + x.paidLeave, 0));
  st.salary.paidLeave = 2;
  s = Store.salary(st, 2030, 4);
  check("2 leave days a month: CHOTU (5 absent) 0, BALU (1 absent) 2, ANIL (0 absent) 2", [r("CHOTU").paidLeave, r("BALU").paidLeave, r("ANIL").paidLeave], [0, 2, 2]);
  st.salary.paidLeave = 0;
  s = Store.salary(st, 2030, 4);
  check("0 = off: CHOTU paid only days present", pick(r("CHOTU")), [25, 5, 0, 650 * 25]);
  st.salary.paidLeave = 1;
  Store.setHoliday(st, "2030-04-07", "Festival");
  s = Store.salary(st, 2030, 4);
  check("BALU's only absent day is a paid holiday: holiday paid, 0 absent → 1 extra day", [r("BALU").paidHolidays, r("BALU").absent, r("BALU").paidLeave, r("BALU").basePay], [1, 0, 1, 20150]);
  check("CHOTU worked on the holiday (7 Apr): normal day, still 5 absent, no leave", [r("CHOTU").paidHolidays, r("CHOTU").absent, r("CHOTU").paidLeave, r("CHOTU").basePay], [0, 5, 0, 650 * 25]);
  check("Operator on the list with no shifts: no salary row, no leave pay", Store.salary({ ...st, operators: st.operators.concat("ZERO") }, 2030, 4).rows.some((x) => x.operator === "ZERO" && x.basePay > 0), false);
  st.salary.basis = "full";
  s = Store.salary(st, 2030, 4);
  check("Full month: leave adds nothing (whole month paid already)", [r("CHOTU").paidLeave, r("CHOTU").basePay], [0, 19500]);
  st.salary.basis = "perDay";
  check("Old saved salary settings (no leave setting) get 1 day", Store.salarySettings({ salary: { base: 19500, basis: "perDay", perOp: {} } }).paidLeave, 1);
  check("A wrong leave value falls back to 1", Store.salarySettings({ salary: { unit: "day", base: 650, paidLeave: -3 } }).paidLeave, 1);
  // Excel
  const { sheets } = exportCheck("April 2030 with paid leave", st, 2030, 4);
  const so = sheets["Salary - Operator"];
  const rowOf = (n) => Object.keys(so).find((a) => /^B\d+$/.test(a) && so[a].v === n).slice(1);
  const cr = rowOf("CHOTU");
  const value = workbookEvaluator(sheets);
  check("Excel: leave days a month in E2", so.E2.v, 1);
  check("Excel: CHOTU Paid Leave (G) formula", /^IF\(D\d+>0,IF\(MAX\(0,C\d+-SUM\('_DaysHelper'!\w+3:\w+\d+\)-F\d+\)<=\$E\$2,\$E\$2,0\),0\)$/.test(so["G" + cr].f), true);
  check("Excel: CHOTU Paid Leave recalculates to 0 (5 absent)", value("Salary - Operator", "G" + cr), 0);
  check("Excel: CHOTU base pay recalculates", value("Salary - Operator", "I" + cr), 650 * 25);
  check("Excel: ANIL (0 absent) Paid Leave recalculates to 1", value("Salary - Operator", "G" + rowOf("ANIL")), 1);
  check("Excel: ANIL base pay 650 × 31", value("Salary - Operator", "I" + rowOf("ANIL")), 650 * 31);
  const ws2 = { ...sheets, "Salary - Operator": { ...so, E2: { t: "n", v: 5 } } };
  check("Excel: typing 5 in E2 recalculates CHOTU to 5 leave days", workbookEvaluator(ws2)("Salary - Operator", "G" + cr), 5);
  const ws3 = { ...sheets, "Salary - Operator": { ...so, E2: { t: "n", v: 4 } } };
  check("Excel: typing 4 in E2 → CHOTU (5 absent) 0", workbookEvaluator(ws3)("Salary - Operator", "G" + cr), 0);
}

section = "26. Shared shift rules (entry form and machine sheet, owner 28 Nov 2026)";
{
  const ok = { machine: 1, date: "2030-02-05", shift: "Day", stitch: 450000, mode: "Fixed", ops: ["RAMU"] };
  const f = (d) => Store.validateEntry(d).map((x) => x.field);
  check("A complete shift passes", Store.validateEntry(ok), []);
  check("Machine off (x) needs no mode", f({ ...ok, stitch: "x", mode: "" }), []);
  check("Missing machine, date, shift", f({ ...ok, machine: null, date: "", shift: null }), ["machine", "date", "shift"]);
  check("No stitch", f({ ...ok, stitch: null }), ["stitch"]);
  check("Text in stitch (NaN)", f({ ...ok, stitch: NaN }), ["stitch"]);
  check("Other text in stitch", f({ ...ok, stitch: "abc" }), ["stitch"]);
  check("Negative / decimal stitch", [f({ ...ok, stitch: -5 }), f({ ...ok, stitch: 10.5 })], [["stitch"], ["stitch"]]);
  check("Stitches without Fixed/Stitch", f({ ...ok, mode: "" }), ["mode"]);
  check("No operator", f({ ...ok, ops: [] }), ["op1"]);
  check("Same operator twice", Store.validateEntry({ ...ok, ops: ["RAMU", "SHYAM", "RAMU"] }).map((x) => [x.field, x.name]), [["op3", "RAMU"]]);
  check("More than 4 operators", f({ ...ok, ops: ["A", "B", "C", "D", "E"] }), ["op4"]);
  // A shift typed in the sheet saves exactly like one from the form (same upsert, same bonus)
  const st = makeFeb(); Store.ensureShape(st);
  const before = Store.findSlot(st, 1, "2030-02-01", "Day");
  const sheetSave = { machine: 1, date: "2030-02-01", shift: "Day", stitch: 520432, mode: "Fixed", ops: ["RAMU"], pf: 4, sf: null, ps: before.ps ?? null, run: null, dno: null, notes: "edited in sheet" };
  check("Sheet edit passes the rules", Store.validateEntry(sheetSave), []);
  const saved = Store.upsert(st, { ...sheetSave, savedAt: 1 });
  check("Sheet edit keeps the entry id (no duplicate)", [saved.id, st.entries.filter((e) => e.machine === 1 && e.date === "2030-02-01" && e.shift === "Day").length], [before.id, 1]);
  check("Sheet edit: new bonus (1 operator Fix 5,20,432 → 850 + 20 top-up)", Store.bonus(st, saved).bonus, 870);
}

section = "27. Machines M-10 … M-14 (Excel rules, owner answers 28 Nov 2026)";
{
  const b = (machine, stitch, mode, ops, rates) => Engine.calcBonus({ machine, stitch, mode, ops }, rates).bonus;
  // M-10 Stitch: ROUND(stitches ÷ 1,000), 1 operator only
  check("M-10 Stitch rounds (153,499 → 153, 153,500 → 154, 2,26,485 → 226)", [b(10, 153499, "Stitch", ["OM"]), b(10, 153500, "Stitch", ["OM"]), b(10, 226485, "Stitch", ["OM"])], [153, 154, 226]);
  check("M-10 Stitch with 2 operators: no bonus (not allowed)", b(10, 300000, "Stitch", ["OM", "KALU"]), null);
  // M-10 Fixed ladder
  check("M-10 Fixed ladder (1 operator)", [399999, 400000, 449999, 450000, 499999, 500000, 549999, 550000, 599999, 600000, 650000, 700000].map((x) => b(10, x, "Fixed", ["MAHENDRA"])),
    [400, 400, 449, 500, 549, 550, 599, 650, 699, 750, 800, 850]);
  check("M-10 Fixed shared and rounded (4,27,870 ÷ 2 = 213.5 → 214; 4L ÷ 3 → 133)", [b(10, 427870, "Fixed", ["A", "B"]), b(10, 400000, "Fixed", ["A", "B", "C"])], [214, 133]);
  check("M-10 Fixed with 4 operators (owner: 4 allowed) 6,00,000 → 750 ÷ 4 = 187.5 → 188", b(10, 600000, "Fixed", ["A", "B", "C", "D"]), 188);
  check("M-10 needs Fixed or Stitch", Engine.calcBonus({ machine: 10, stitch: 300000, mode: "", ops: ["A"] }).status, "nomode");
  // M-11 … M-14
  check("M-11 / M-13: ₹400, +₹1 per full 1,000 above 2L", [b(11, 199999, "", ["A"]), b(11, 200000, "", ["A"]), b(11, 200999, "", ["A"]), b(11, 201000, "", ["A"]), b(13, 300482, "", ["A"])], [400, 400, 400, 401, 500]);
  check("M-12: ₹500 above 2L, shared (2 ops 1,74,764 → 250; 3 ops 2,03,475 → 168)", [b(12, 250000, "", ["A"]), b(12, 174764, "", ["A", "B"]), b(12, 203475, "", ["A", "B", "C"])], [550, 250, 168]);
  check("M-14: ₹400 above 3L (2,99,999 → 400, 3,00,000 → 400, 3,01,000 → 401, 4,12,049 → 512)", [299999, 300000, 301000, 412049].map((x) => b(14, x, "", ["A"])), [400, 400, 401, 512]);
  check("M-11 … M-14 ignore a mode value", b(12, 250000, "Stitch", ["A", "B"]), 275);
  check("x = machine off, blank = present: no bonus on M-10 … M-14", [b(10, "x", "", ["A"]), b(11, null, "", ["A"]), b(14, "x", "", ["BANDH"])], [null, null, null]);
  check("No day wage inside these bonuses (soloFix false)", Engine.calcBonus({ machine: 10, stitch: 500000, mode: "Fixed", ops: ["A"] }).soloFix, false);
  check("M-1 … M-9 unchanged (M-1 Fix 1 op 4,60,053 → 810)", b(1, 460053, "Fixed", ["TUNA"]), 810);

  // Validation
  const f = (d) => Store.validateEntry({ date: "2030-04-01", shift: "Day", ...d }).map((x) => x.field);
  check("M-11 needs no Fixed/Stitch", f({ machine: 11, stitch: 250000, mode: "", ops: ["A"] }), []);
  check("M-10 still needs Fixed/Stitch", f({ machine: 10, stitch: 250000, mode: "", ops: ["A"] }), ["mode"]);
  check("M-10 Stitch with 2 operators is refused (STRICT)", f({ machine: 10, stitch: 250000, mode: "Stitch", ops: ["A", "B"] }), ["mode"]);
  check("M-10 Stitch with 1 operator is fine; Fixed with 2 is fine", [f({ machine: 10, stitch: 250000, mode: "Stitch", ops: ["A"] }), f({ machine: 10, stitch: 250000, mode: "Fixed", ops: ["A", "B"] })], [[], []]);
  check("4 operators allowed on M-12", f({ machine: 12, stitch: 250000, mode: "", ops: ["A", "B", "C", "D"] }), []);

  // A month: April 2030 (30 days), paid holiday 10 Apr
  const st = { year: 2030, month: 4, operators: ["PREM", "RAVI", "SONU"], entries: [] };
  Store.ensureShape(st);
  const add = (machine, date, shift, stitch, mode, ops) => Store.upsert(st, { machine, date, shift, stitch, mode, ops, pf: null, sf: null, ps: null, run: null, dno: null, notes: null });
  add(11, "2030-04-01", "Day", 201000, "", ["PREM"]);          // 401
  add(11, "2030-04-02", "Day", 250000, "", ["PREM"]);          // 450
  add(11, "2030-04-03", "Day", 150000, "", ["PREM"]);          // 400
  add(1, "2030-04-01", "Day", 520432, "Fixed", ["RAVI", "SONU"]); // (800 + 20) ÷ 2 = 410 each, day rate day
  add(10, "2030-04-02", "Day", 427870, "Fixed", ["RAVI"]);     // 427, bonus only
  add(13, "2030-04-03", "Night", 250000, "", ["RAVI"]);        // 450
  add(14, "2030-04-03", "Night", 350000, "", ["RAVI"]);        // 450
  Store.setHoliday(st, "2030-04-10", "Festival");
  const sal = Store.salary(st, 2030, 4), row = (n) => sal.rows.find((r) => r.operator === n);
  check("PREM (only M-11): bonus only — no day rate, no holiday, no leave", [row("PREM").daysPresent, row("PREM").daysAll, row("PREM").paidHolidays, row("PREM").paidLeave, row("PREM").basePay, row("PREM").bonus, row("PREM").total], [0, 3, 0, 0, 0, 1251, 1251]);
  check("RAVI: 1 day on M-1 earns the day rate; holiday paid, no leave (absent 26); M-10/13/14 bonus only",
    [row("RAVI").daysPresent, row("RAVI").daysAll, row("RAVI").bonusOnlyDays, row("RAVI").paidHolidays, row("RAVI").absent, row("RAVI").paidLeave, row("RAVI").basePay, row("RAVI").bonus],
    [1, 3, 2, 1, 26, 0, 650 * 2, 410 + 427 + 450 + 450]);
  check("PREM still counted as paid (has shifts)", sal.totals.paid, 3);
  // Two of M-10 … M-14 in one shift: no note; with M-1 … M-9 still noted
  check("RAVI on M-13 and M-14 the same night: no clash note", Store.operatorClashes(st, { machine: 13, date: "2030-04-03", shift: "Night", ops: ["RAVI"] }), []);
  check("M-11 together with M-1 the same shift: still noted", Store.operatorClashes(st, { machine: 11, date: "2030-04-01", shift: "Day", ops: ["RAVI"] }), [{ op: "RAVI", machine: 1 }]);
  // Move between machine kinds
  const m11 = Store.findSlot(st, 11, "2030-04-03", "Day");
  check("Move M-11 → M-12: ok, mode stays empty", (() => { const r = Store.moveEntry(st, m11.id, { machine: 12, date: "2030-04-03", shift: "Day" }); return [r.ok, r.entry.mode, Store.bonus(st, r.entry).bonus]; })(), [true, "", 500]);
  check("Move M-12 → M-3 refused (no Fixed/Stitch on the shift)", Store.moveEntry(st, m11.id, { machine: 3, date: "2030-04-03", shift: "Day" }).ok, false);
  Store.moveEntry(st, m11.id, { machine: 11, date: "2030-04-03", shift: "Day" });
  const st2 = add(1, "2030-04-05", "Day", 300000, "Stitch", ["RAVI", "SONU"]);
  check("Move a 2-operator Stitch shift to M-10 refused", Store.moveEntry(st, st2.id, { machine: 10, date: "2030-04-05", shift: "Day" }).ok, false);
  check("Move a Fixed shift M-1 → M-10: ok, M-10 rule applies", (() => { const e = add(1, "2030-04-06", "Day", 450000, "Fixed", ["RAVI"]); const r = Store.moveEntry(st, e.id, { machine: 10, date: "2030-04-06", shift: "Day" }); return [r.ok, Store.bonus(st, r.entry).bonus]; })(), [true, 500]);
  Store.remove(st, st2.id); Store.remove(st, Store.findSlot(st, 10, "2030-04-06", "Day").id);

  // Rates by month (owner: editable)
  check("Old saved rates without M-10 … M-14 get the Excel defaults", Engine.normalizeRates({ ranges: Engine.DEFAULT_RATES.ranges }).special, Engine.normalizeSpecial(Engine.DEFAULT_SPECIAL));
  const may = Store.ratesFor(st, 2030, 5);
  may.special.m10.minimum = 500; may.special.m10.steps[1].amount = 520; may.special.flat.machines[11].base = 450; may.special.flat.machines[14].threshold = 250000; may.special.flat.rupees = 2;
  Store.setRates(st, "2030-05", may);
  add(11, "2030-05-01", "Day", 150000, "", ["PREM"]);
  add(11, "2030-05-02", "Day", 201500, "", ["PREM"]);
  add(10, "2030-05-01", "Day", 300000, "Fixed", ["RAVI"]);
  add(10, "2030-05-02", "Day", 451000, "Fixed", ["RAVI"]);
  add(14, "2030-05-01", "Night", 260000, "", ["RAVI", "SONU"]);
  check("May rates: M-11 base 450 (+₹2 per 1,000 above 2L)", [Store.bonus(st, Store.findSlot(st, 11, "2030-05-01", "Day")).bonus, Store.bonus(st, Store.findSlot(st, 11, "2030-05-02", "Day")).bonus], [450, 452]);
  check("May rates: M-10 minimum 500, 4.5L step 520 (+1)", [Store.bonus(st, Store.findSlot(st, 10, "2030-05-01", "Day")).bonus, Store.bonus(st, Store.findSlot(st, 10, "2030-05-02", "Day")).bonus], [500, 521]);
  check("May rates: M-14 above 2.5L, ₹2 per 1,000, shared by 2", Store.bonus(st, Store.findSlot(st, 14, "2030-05-01", "Night")).bonus, 210);
  check("April keeps the old rates", Store.bonus(st, Store.findSlot(st, 11, "2030-04-03", "Day")).bonus, 400);

  // Excel export recalculates M-10 … M-14 from the Master Sheet
  const apr = exportCheck("April 2030 with M-10 … M-14", st, 2030, 4);
  check("Excel: PREM base pay 0, bonus 1,251", (() => { const ss = apr.sheets["Salary - Operator"]; const r = Object.keys(ss).find((a) => /^B\d+$/.test(a) && ss[a].v === "PREM").slice(1); return [apr.value("Salary - Operator", "D" + r), apr.value("Salary - Operator", "I" + r), apr.value("Salary - Operator", "J" + r)]; })(), [0, 0, 1251]);
  check("Excel: M-11 header says Fixed/Stitch is not used", apr.sheets["M-11"].H2.v, "Fixed/Stitch (not used)");
  const mayX = exportCheck("May 2030 with changed M-10 … M-14 rates", st, 2030, 5);
  check("Excel Master Sheet holds the May M-10 minimum (Q3) and M-11 base", [mayX.sheets["Master Sheet"].Q3.v, mayX.sheets["Master Sheet"].Q15.v], [500, 450]);
  // Formulas typed into later in Excel
  const xs = (machine, cells, shift = "Day") => { const v = evalFormula(Engine.excelFormulaSpecial(machine, 3, shift), cells); return isErr(v) ? String(v) : v; };
  check("Excel M-10: Stitch typed with 2 operators → blank", xs(10, { G3: 300000, H3: "Stitch", I3: "A", J3: "B" }), "");
  check("Excel M-10: Stitch 1 operator 1,53,500 → 154", xs(10, { G3: 153500, H3: "Stitch", I3: "A" }), 154);
  check("Excel M-10: Fixed 2 operators 4,27,870 → 214", xs(10, { G3: 427870, H3: "Fixed", I3: "A", J3: "B" }), 214);
  check("Excel M-12: Night, 3 operators 2,03,475 → 168", xs(12, { V3: 203475, X3: "A", Y3: "B", AA3: "C" }, "Night"), 168);
  check("Excel M-14: x typed → blank", xs(14, { G3: "x", I3: "A" }), "");

  // Real June 2026: the 300 M-10 … M-14 halves from the Excel (bonus totals as the Excel Dashboard credits them)
  const june = Store.fromSeed(seedBox.SEED_JUNE_2026); Store.ensureShape(june);
  const jd = Store.dashboard(june, 2026, 6, {});
  check("June: M-10 … M-14 credited bonus = Excel Dashboard", [10, 11, 12, 13, 14].map((k) => jd.byMachine[k].bonus), [23191, 25314, 26642, 24751, 28668]);
  const js = Store.salary(june, 2026, 6), jr = (n) => js.rows.find((r) => r.operator === n);
  check("June: PRAMOD (only M-13/M-14) = bonus only ₹26,650", [jr("PRAMOD").daysPresent, jr("PRAMOD").basePay, jr("PRAMOD").total], [0, 0, 26650]);
  check("June: operator total = ₹5,01,320 (M-1 … M-9, shared Fix ₹600 below 4L, rounded; paid leave only if absent 1 day or less) + ₹1,28,566 for M-10 … M-14", js.totals.total, 501320 + 128566);
}

section = "28. Advances / upaad (owner, 9 Dec 2026)";
{
  const st = Store.fromSeed(seedBox.SEED_JUNE_2026); Store.ensureShape(st);
  const earned = Store.earnedFor(st, "TUNA", 2026, 6);
  check("TUNA earned so far = Salary page total", earned, Store.salary(st, 2026, 6).rows.find((r) => r.operator === "TUNA").total);
  const a1 = Store.saveAdvance(st, { op: "tuna", date: "2026-06-05", amount: 5000, note: " medical " });
  check("Advance saved (name made upper case, note trimmed)", [a1.ok, st.advances[0].op, st.advances[0].note], [true, "TUNA", "medical"]);
  const big = Store.saveAdvance(st, { op: "TUNA", date: "2026-06-10", amount: earned - 4999 });
  check("More than earned − already taken is blocked", [big.ok, big.field, big.left], [false, "amount", earned - 5000]);
  check("Exactly what is left is allowed", Store.saveAdvance(st, { op: "TUNA", date: "2026-06-10", amount: earned - 5000 }).ok, true);
  check("Nothing left: ₹1 more is blocked", Store.saveAdvance(st, { op: "TUNA", date: "2026-06-11", amount: 1 }).ok, false);
  check("Operator not on the list is blocked", Store.saveAdvance(st, { op: "NOBODY", date: "2026-06-11", amount: 10 }).field, "op");
  check("Paise, 0 and blank amounts are blocked", ["10.5", 0, ""].map((v) => Store.saveAdvance(st, { op: "PRAKASH", date: "2026-06-11", amount: v }).ok), [false, false, false]);
  check("Bad date is blocked", Store.saveAdvance(st, { op: "PRAKASH", date: "2026-06-31", amount: 10 }).field, "date");
  check("No earnings that month (July): blocked", Store.saveAdvance(st, { op: "PRAKASH", date: "2026-07-02", amount: 10 }).ok, false);
  const sal = Store.salary(st, 2026, 6), t = sal.rows.find((r) => r.operator === "TUNA");
  check("Salary row: advance and net pay = total − advance", [t.advance, t.net], [earned, 0]);
  check("Salary totals: net = total − advance", sal.totals.net, sal.totals.total - sal.totals.advance);
  // Editing: its own amount is not counted twice
  const id = st.advances[0].id;
  check("Edit keeps the limit right (own amount not counted twice)", Store.saveAdvance(st, { id, op: "TUNA", date: "2026-06-05", amount: 5000 }).ok, true);
  check("Edit changes the record, no new record", st.advances.length, 2);
  // 60% signal
  const pk = Store.earnedFor(st, "PRAKASH", 2026, 6), six = Math.ceil(pk * 0.6);
  Store.saveAdvance(st, { op: "PRAKASH", date: "2026-06-12", amount: six - 1 });
  let row = Store.advanceSummary(st, 2026, 6).rows.find((r) => r.op === "PRAKASH");
  check("Just under 60%: no warning", row.warn, false);
  Store.saveAdvance(st, { op: "PRAKASH", date: "2026-06-13", amount: 1 });
  row = Store.advanceSummary(st, 2026, 6).rows.find((r) => r.op === "PRAKASH");
  check("60% reached: warning", [row.warn, row.advance], [true, six]);
  check("Summary counts operators at 60%", Store.advanceSummary(st, 2026, 6).totals.warn, 2);
  // Remove
  check("Delete removes it", [Store.removeAdvance(st, id), st.advances.some((a) => a.id === id)], [true, false]);
  // Other month untouched
  check("Advance only cuts its own month", Store.salary(st, 2026, 5).totals.advance, 0);
  // Excel sheet formulas
  const ws = Exporter.advancesSheet(st, 2026, 6);
  const ev = workbookEvaluator({ Advances: ws });
  const first = 5;
  check("Excel Advances: SUMIF advance = app", ev("Advances", "C" + first), Store.advanceSummary(st, 2026, 6).rows.filter((r) => r.advance).sort((a, b) => a.op.localeCompare(b.op))[0].advance);
  check("Excel Advances: net = total − advance", ev("Advances", "E" + first), ws["B" + first].v - ws["C" + first].v);
}

section = "29. Upaad more than pay goes to the next month (owner, 27 Dec 2026)";
{
  const st = Store.fromSeed(seedBox.SEED_JUNE_2026); Store.ensureShape(st);
  const row = (y, m, op) => Store.salary(st, y, m).rows.find((r) => r.operator === op) || {};
  const card = (y, m, op) => Store.advanceSummary(st, y, m).rows.find((r) => r.op === op) || {};
  const jun = st.entries.slice(), pay = Store.earnedFor(st, "TUNA", 2026, 6), only = pay + 10000;
  const july = jun.map((e) => ({ ...e, id: "j" + e.id, date: e.date.replace("2026-06", "2026-07") }));
  check("Owner's example: pay 20,000, upaad 30,000 = nothing paid, 10,000 to next month", Store.settle(20000, 30000, 0), { advance: 30000, carry: 0, net: 0, next: 10000 });
  check("Next month: pay 20,000 less the 10,000 = 10,000 paid", Store.settle(20000, 0, 10000), { advance: 0, carry: 10000, net: 10000, next: 0 });
  const ask = Store.saveAdvance(st, { op: "TUNA", date: "2026-06-20", amount: only });
  check("More than the pay is not saved until it is confirmed", [ask.ok, ask.over, st.advances.length], [false, 10000, 0]);
  check("Confirmed: saved", Store.saveAdvance(st, { op: "TUNA", date: "2026-06-20", amount: only, over: true }).ok, true);
  check("June: net 0, 10,000 to July", [row(2026, 6, "TUNA").net, row(2026, 6, "TUNA").next, card(2026, 6, "TUNA").next], [0, 10000, 10000]);
  check("May has nothing carried", Store.carryInto(st, 2026, 5).size, 0);
  check("July without shifts: 10,000 still waits, and shows on the Upaad page", [card(2026, 7, "TUNA").carry, card(2026, 7, "TUNA").next], [10000, 10000]);
  check("August too, once and not twice", [...Store.carryInto(st, 2026, 8)], [["TUNA", 10000]]);
  st.entries = jun.concat(july);
  const jp = Store.earnedFor(st, "TUNA", 2026, 7);
  check("July pay is cut by 10,000", [row(2026, 7, "TUNA").carry, row(2026, 7, "TUNA").net], [10000, jp - 10000]);
  check("Paid back in July: August has nothing", Store.carryInto(st, 2026, 8).size, 0);
  check("July pay left counts the extra", Store.saveAdvance(st, { op: "TUNA", date: "2026-07-20", amount: jp - 9999 }).over, 1);
  Store.saveAdvance(st, { op: "TUNA", date: "2026-07-20", amount: jp, over: true });
  check("Extra adds up over two months", Store.carryInto(st, 2026, 8).get("TUNA"), 10000);
  const s = Store.salary(st, 2026, 7).totals;
  check("July totals: pay − upaad − from June + to August = net", s.total - s.advance - s.carry + s.next, s.net);
  const ws = Exporter.advancesSheet(st, 2026, 7), ev = workbookEvaluator({ Advances: ws });
  check("Excel Advances: from last month, net, to next month", ["D5", "E5", "F5", "H5"].map((c) => ev("Advances", c)), [10000, 0, 10000, "YES"]);
  Store.removeAdvance(st, st.advances[0].id);
  check("June upaad deleted: July is right by itself", [row(2026, 7, "TUNA").carry, row(2026, 7, "TUNA").net], [0, 0]);
  const dec = Store.fromSeed(seedBox.SEED_JUNE_2026); Store.ensureShape(dec);
  Store.saveAdvance(dec, { op: "TUNA", date: "2026-12-05", amount: 700, over: true });
  check("December goes to January of the next year", [...Store.carryInto(dec, 2027, 1)], [["TUNA", 700]]);
  dec.entries = []; for (let k = 1; k <= 12; k++) dec.entries.push(...jun.map((e) => ({ ...e, date: e.date.replace("2026-06", Store.ym(2026, k)) })));
  dec.advances = []; for (let k = 1; k <= 12; k++) dec.advances.push({ id: "a" + k, op: "TUNA", date: Store.ym(2026, k) + "-05", amount: 5000 });
  const time = () => { const t0 = Date.now(); Store.carryInto(dec, 2027, 1); return Date.now() - t0; };
  console.log(`  12 full months of carry: first ${time()} ms, again ${time()} ms`);
  const decPay = () => Store.earnedFor(dec, "BASANT", 2026, 12), extra = () => Store.carryInto(dec, 2027, 1).get("BASANT") || 0;
  dec.advances = [{ id: "x", op: "BASANT", date: "2026-12-05", amount: 90000 }];
  check("BASANT is paid by day rate (else the next check proves nothing)", Store.salary(dec, 2026, 12).rows.find((r) => r.operator === "BASANT").basePay > 0, true);
  const p1 = decPay(), x1 = extra();
  dec.salary = { ...Store.DEFAULT_SALARY, unit: "day", base: 900, perOp: {} };
  const p2 = decPay(), x2 = extra();
  dec.entries = dec.entries.filter((e) => !e.date.startsWith("2026-12"));
  check("A changed day rate or removed shifts change the extra at once", [x1, x2, p1 !== p2, extra()], [90000 - p1, 90000 - p2, true, 90000]);
}

section = "11. Excel safety — values typed into the exported file later";
const xl = (cells) => { const v = evalFormula(Engine.excelFormula(3, "Day"), cells); return isErr(v) ? String(v) : v; };
check("x typed in Stitch with Fixed chosen → blank", xl({ G3: "x", H3: "Fixed", I3: "RAMU" }), "");
check("x typed in Stitch with Stitch chosen → blank", xl({ G3: "x", H3: "Stitch", I3: "RAMU" }), "");
check("Stitches typed with no mode → blank", xl({ G3: 500000, I3: "RAMU" }), "");
check("Fixed with no operator → treated as 1 operator (₹650 + 200)", xl({ G3: 500000, H3: "Fixed" }), 850);
check("Fixed, 1 operator typed in Excel → ₹650 + range bonus + top-up", xl({ G3: 710999, H3: "Fixed", K3: "RAMU" }), 1260);
check("Fixed, 2 operators typed in Excel → (1,100 + 60 from 6.5L) shared", xl({ G3: 710999, H3: "Fixed", I3: "A", L3: "B" }), 580);
check("Fixed with 4 operators typed in Excel → shared by 4", xl({ G3: 500000, H3: "Fixed", I3: "A", J3: "B", K3: "C", L3: "D" }), 200);
check("Night row: Fixed with 4 operators (X–AA)", (() => { const v = evalFormula(Engine.excelFormula(3, "Night"), { V3: 650000, W3: "Fixed", X3: "A", Y3: "B", Z3: "C", AA3: "D" }); return isErr(v) ? String(v) : v; })(), 275);

// ---------------------------------------------------------------------------
let cur = "", failed = 0;
for (const r of results) {
  if (r.section !== cur) { cur = r.section; console.log("\n" + cur); }
  if (!r.ok) failed++;
  console.log(`  ${r.ok ? "PASS" : "FAIL"}  ${r.name}${r.detail ? "  (" + r.detail + ")" : ""}`);
}
console.log(`\n${results.length - failed}/${results.length} checks pass${failed ? `, ${failed} FAIL` : ""}`);
process.exitCode = failed ? 1 : 0;
