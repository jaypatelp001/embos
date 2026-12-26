// Run: node tests/qa-rules.test.js
// Independent QA pass (28 Nov 2026). Every rule is re-implemented here from the written rules (README,
// M10_TO_M14_PRODUCTION_LOGIC.md, owner decisions) WITHOUT using engine.js / store.js, then compared with the app:
//   A. Bonus rules, all 14 machines: every step boundary ±1, 1–4 operators, both modes, x / blank, plus 30,000
//      random shifts. Same rows through the exported Excel formula (Day and Night rows).
//   B. Validation matrix (what may and may not be saved) for every machine kind.
//   C. Salary by simulation: 40 random months (operators mixed over M-1 … M-14, holidays, leave, extra pay, own day
//      rates, Full-month basis) recalculated from the raw shifts and compared with Store.salary / payroll.
//   D. Move, operator clashes, rates by month, staff salary, Excel workbook recalculation for random months.
// A fixed random seed makes every run identical.
"use strict";
const fs = require("fs");
const path = require("path");
const Engine = require("../js/engine.js");
globalThis.Engine = Engine;
const Store = require("../js/store.js");
const { evalFormula, workbookEvaluator, isErr } = require("./xl-eval.js");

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

// ---------- tiny test harness ----------
const sections = []; let cur = null;
const section = (name) => { cur = { name, pass: 0, fail: 0, samples: [] }; sections.push(cur); };
function check(name, got, want) {
  const ok = Object.is(got, want) || JSON.stringify(got) === JSON.stringify(want);
  if (ok) cur.pass++; else { cur.fail++; if (cur.samples.length < 8) cur.samples.push(`${name}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); }
  return ok;
}
let seed = 20261128;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pick = (a) => a[Math.floor(rnd() * a.length)];
const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));

// =====================================================================
// ORACLE — the rules as written, nothing imported from the app
// =====================================================================
const STD = [1, 2, 3, 4, 5, 6, 7, 8, 9], FLAT = { 11: [400, 200000], 12: [500, 200000], 13: [400, 200000], 14: [400, 300000] };
const RANGE_FROM = [0, 400000, 500000, 550000, 600000, 650000, 700000];
const STITCH_EXTRA = [0, 100, 200, 300, 400, 500, 500];
const FIX_BONUS = [0, 100, 200, 300, 400, 500, 600];
const SHARED = [600, 700, 800, 900, 1000, 1100, 1100]; // ₹600 below 4L (owner answer 1-B, 30 Nov 2026)
const T_EXCEL = { RANGE_FROM, STITCH_EXTRA, FIX_BONUS, SHARED };
const M10_FROM = [400000, 450000, 500000, 550000, 600000], M10_AMT = [400, 500, 550, 650, 750];
const roundHalfUp = (x) => Math.floor(x + 0.5 + 1e-9);

/** Bonus the owner's rules give (null = no bonus). */
const isBandh = (o) => String(o).trim().toUpperCase() === "BANDH";
function oracle(machine, stitch, mode, ops, table = T_EXCEL) {
  const { RANGE_FROM, STITCH_EXTRA, FIX_BONUS, SHARED } = table;
  if (typeof stitch !== "number") return null; // blank or x
  // BANDH = machine closed: never paid, but counted when dividing (owner, 5 Dec 2026). A + BANDH → A gets half.
  const n = Math.max(1, ops.filter((o) => o && String(o).trim()).length);
  ops = ops.filter((o) => o && !isBandh(o));
  if (STD.includes(machine)) {
    if (mode !== "Fixed" && mode !== "Stitch") return null;
    let i = 0; RANGE_FROM.forEach((f, k) => { if (stitch >= f) i = k; });
    // Stitch: 2+ operators share it, rounded (owner, 30 Nov 2026)
    if (mode === "Stitch") { const a = STITCH_EXTRA[i] + Math.floor(stitch / 1000); return n === 1 ? a : roundHalfUp(a / n); }
    const top = i === 0 ? 0 : Math.floor((stitch - RANGE_FROM[i]) / 1000);
    if (n === 1) return 650 + FIX_BONUS[i] + top;
    // 2+ operators: the top-up counts from where the shared amount starts (7L shares ₹1,100 with 6.5L: answer 2-B); rounded (3-B)
    const sStart = i > 1 && SHARED[i] === SHARED[i - 1] ? RANGE_FROM[i - 1] : RANGE_FROM[i];
    const sTop = i === 0 ? 0 : Math.floor((stitch - sStart) / 1000);
    return roundHalfUp((SHARED[i] + sTop) / n);
  }
  // M-14: Stitch = M-10 Stitch (owner, 5 Dec 2026); Fixed and no mode = the old M-14 rule (owner, 6 Dec 2026).
  // M-14 Stitch (owner, 6 Dec 2026): up to 3L → 300; above → full 1,000s + full 1,000s above 3L. Shared by everyone, rounded.
  if (machine === 14 && mode === "Stitch") {
    const a = stitch <= 300000 ? 300 : Math.floor(stitch / 1000) + Math.floor((stitch - 300000) / 1000);
    return n === 1 ? a : roundHalfUp(a / n);
  }
  if (machine === 10) {
    if (mode === "Stitch") { if (ops.length > 1) return null; const a = roundHalfUp(stitch / 1000); return n === 1 ? a : roundHalfUp(a / n); }
    if (mode !== "Fixed") return null;
    let amt = 400;
    M10_FROM.forEach((f, k) => { if (stitch >= f) amt = M10_AMT[k] + Math.floor((stitch - f) / 1000); });
    return roundHalfUp(amt / n);
  }
  const [base, thr] = FLAT[machine];
  return roundHalfUp((base + (stitch <= thr ? 0 : Math.floor((stitch - thr) / 1000))) / n);
}
/** Did this shift pay the ₹650 Fix day wage (1 operator, Fixed, stitches, M-1 … M-9)? */
const soloFix = (e) => STD.includes(e.machine) && e.mode === "Fixed" && typeof e.stitch === "number" && e.ops.filter((o) => o && String(o).trim()).length === 1; // A + BANDH = 2 names, not solo (owner, 5 Dec 2026)

/** Excel bonus cell for one row, Day (row 3) and Night (row 20). */
function excel(machine, stitch, mode, ops) {
  const out = [];
  for (const [shift, r, S, M, A] of [["Day", 3, "G", "H", ["I", "J", "K", "L"]], ["Night", 20, "V", "W", ["X", "Y", "Z", "AA"]]]) {
    const cells = {};
    if (stitch !== null) cells[S + r] = stitch;
    if (mode) cells[M + r] = mode;
    ops.forEach((o, i) => (cells[A[i] + r] = o));
    const f = Engine.kindOf(machine) === "std" ? Engine.excelFormula(r, shift) : Engine.excelFormulaSpecial(machine, r, shift);
    const v = evalFormula(f, cells);
    out.push(isErr(v) ? String(v) : v === "" ? null : v);
  }
  return out;
}
const OPS = ["A", "B", "C", "D"];

// =====================================================================
section("A1. Bonus at every step boundary (±1 stitch), 1–4 operators, all 14 machines");
{
  const points = new Set([0, 1, 999, 1000, 99999, 150000, 199999, 200000, 200999, 201000, 299999, 300000, 300999, 301000, 999999, 1500000]);
  [...RANGE_FROM, ...M10_FROM].forEach((f) => [f - 1001, f - 1000, f - 1, f, f + 1, f + 999, f + 1000, f + 1001].forEach((x) => x >= 0 && points.add(x)));
  for (const m of Engine.MACHINES) for (const s of points) for (let n = 1; n <= 4; n++) for (const mode of m === 14 ? ["Fixed", "Stitch", ""] : Engine.hasMode(m) ? ["Fixed", "Stitch"] : [""]) {
    const ops = OPS.slice(0, n);
    const want = oracle(m, s, mode, ops);
    check(`M-${m} ${s} ${mode || "-"} ${n} op app`, Engine.calcBonus({ machine: m, stitch: s, mode, ops }).bonus, want);
    const [d, nt] = excel(m, s, mode, ops);
    check(`M-${m} ${s} ${mode || "-"} ${n} op Excel day`, d, want);
    check(`M-${m} ${s} ${mode || "-"} ${n} op Excel night`, nt, want);
  }
}

section("A2. 30,000 random shifts on random machines (app and Excel formula)");
for (let i = 0; i < 30000; i++) {
  const m = pick(Engine.MACHINES), n = int(1, 4), ops = OPS.slice(0, n);
  if (rnd() < 0.15) ops[int(0, n - 1)] = pick(["BANDH", "bandh"]); // BANDH somewhere in the operator boxes
  const s = rnd() < 0.03 ? pick([null, "x"]) : int(0, 900000);
  const mode = Engine.hasMode(m) ? pick(["Fixed", "Stitch", "Fixed", "Stitch", ""]) : "";
  const want = oracle(m, s, mode, ops);
  check(`#${i} M-${m} ${s} ${mode} ${n}`, Engine.calcBonus({ machine: m, stitch: s, mode, ops }).bonus, want);
  if (i % 10 === 0) { const [d, nt] = excel(m, s, mode, ops); check(`#${i} Excel`, [d, nt], [want, want]); }
}

section("A3. Special cases");
check("M-10 Stitch, 2 operators: no bonus", Engine.calcBonus({ machine: 10, stitch: 500000, mode: "Stitch", ops: ["A", "B"] }).bonus, null);
check("M-11 ignores any mode typed", Engine.calcBonus({ machine: 11, stitch: 250000, mode: "Fixed", ops: ["A"] }).bonus, 450);
check("No operator typed counts as 1 (M-12 2,50,000 → 550)", Engine.calcBonus({ machine: 12, stitch: 250000, mode: "", ops: [] }).bonus, 550);
check("BANDH counted when dividing (M-11, A + BANDH → ₹450 ÷ 2 = ₹225)", Engine.calcBonus({ machine: 11, stitch: 250000, mode: "", ops: ["A", "BANDH"] }).bonus, 225);
check("…also lowercase, and on M-1 Fixed (A + bandh = 2: shared Fix, no ₹650 wage)", [Engine.calcBonus({ machine: 11, stitch: 250000, mode: "", ops: ["bandh", "A"] }).bonus, Engine.calcBonus({ machine: 1, stitch: 460053, mode: "Fixed", ops: ["A", "BANDH"] }).soloFix, Engine.calcBonus({ machine: 1, stitch: 460053, mode: "Fixed", ops: ["A", "BANDH"] }).bonus], [225, false, oracle(1, 460053, "Fixed", ["A", "BANDH"])]);
check("M-10 Stitch, 1 worker + BANDH: half (3,00,000 → ₹300 ÷ 2 = ₹150)", Engine.calcBonus({ machine: 10, stitch: 300000, mode: "Stitch", ops: ["A", "BANDH"] }).bonus, 150);
check("BANDH alone: no one to pay, amount shown", Engine.calcBonus({ machine: 12, stitch: 250000, mode: "", ops: ["BANDH"] }).bonus, 550);
check("M-10 Stitch with 1 worker + BANDH is allowed", Store.validateEntry({ machine: 10, date: "2030-04-01", shift: "Day", stitch: 300000, mode: "Stitch", ops: ["A", "BANDH"] }).map((x) => x.field), []);
check("Excel formula also counts BANDH (M-11, M-1 Fixed, M-10 Stitch, Day and Night)", [excel(11, 250000, "", ["A", "BANDH"]), excel(1, 460053, "Fixed", ["A", "BANDH"]), excel(10, 300000, "Stitch", ["A", "BANDH"])], [[225, 225], Array(2).fill(oracle(1, 460053, "Fixed", ["A", "BANDH"])), [150, 150]]);
check("Only M-1 … M-9 1-operator Fix pays the day wage", [1, 9, 10, 14].map((m) => Engine.calcBonus({ machine: m, stitch: 450000, mode: "Fixed", ops: ["A"] }).soloFix), [true, true, false, false]);
// M-14 Fixed / Stitch = M-10 (owner, 5 Dec 2026)
check("M-14 Fixed = old M-14 rule (3,99,999 → 499; 4,27,870 → 527; 6,00,000 with 2 → 350)", [Engine.calcBonus({ machine: 14, stitch: 399999, mode: "Fixed", ops: ["A"] }).bonus, Engine.calcBonus({ machine: 14, stitch: 427870, mode: "Fixed", ops: ["A"] }).bonus, Engine.calcBonus({ machine: 14, stitch: 600000, mode: "Fixed", ops: ["A", "B"] }).bonus], [499, 527, 350]);
check("M-14 Stitch (2,26,485 → 300); 2 operators share it (150 each); 4,35,432 ÷ 2 → 285, ÷ 3 → 190", [Engine.calcBonus({ machine: 14, stitch: 226485, mode: "Stitch", ops: ["A"] }).bonus, Engine.calcBonus({ machine: 14, stitch: 226485, mode: "Stitch", ops: ["A", "B"] }).bonus, Engine.calcBonus({ machine: 14, stitch: 435432, mode: "Stitch", ops: ["A", "B"] }).bonus, Engine.calcBonus({ machine: 14, stitch: 435432, mode: "Stitch", ops: ["A", "B", "C"] }).bonus], [300, 150, 285, 190]);
check("M-14 Stitch Excel formula shares too (3,25,346 with 2 → 175)", evalFormula(Engine.excelFormulaSpecial(14, 3, "Day"), { G3: 325346, H3: "Stitch", I3: "A", J3: "B" }), 175);
// Owner's examples, 6 Dec 2026
check("M-14 Stitch owner examples: 3,00,000 → 300; 3,25,346 → 350; 4,35,432 → 570; 3,90,067 → 480; 2,50,000 → 300; 3,25,800 → 350",
  [300000, 325346, 435432, 390067, 250000, 325800].map((x) => Engine.calcBonus({ machine: 14, stitch: x, mode: "Stitch", ops: ["A"] }).bonus), [300, 350, 570, 480, 300, 350]);
check("M-14 Stitch Excel formula = owner examples (Day and Night)", [325346, 435432, 390067, 250000].map((x) => [["Day", 3, "G", "H", "I"], ["Night", 20, "V", "W", "X"]].map(([sh, r, S, M, A]) => evalFormula(Engine.excelFormulaSpecial(14, r, sh), { [S + r]: x, [M + r]: "Stitch", [A + r]: "A" }))), [[350, 350], [570, 570], [480, 480], [300, 300]]);
check("Old M-14 shift with no Fixed/Stitch keeps the old rule (4,12,049 → 512)", Engine.calcBonus({ machine: 14, stitch: 412049, mode: "", ops: ["A"] }).bonus, 512);
check("New M-14 shift must choose Fixed or Stitch; Stitch with 2 allowed (owner, 6 Dec 2026)", [Store.validateEntry({ machine: 14, date: "2030-04-01", shift: "Day", stitch: 300000, mode: "", ops: ["A"] }).map((x) => x.field), Store.validateEntry({ machine: 14, date: "2030-04-01", shift: "Day", stitch: 300000, mode: "Stitch", ops: ["A", "B"] }).map((x) => x.field)], [["mode"], []]);
// M-14 own rates (owner, 5 Dec 2026)
{
  const D = Engine.DEFAULT_SPECIAL;
  const own = { ...Engine.DEFAULT_RATES, special: { ...D, m14: { ...D.m14, minimum: 450, stitchRupees: 2, steps: D.m14.steps.map((x, i) => (i === 0 ? { ...x, amount: 420 } : x)) }, flat: { ...D.flat, machines: { ...D.flat.machines, 14: { base: 450, threshold: 400000 } } } } };
  const b14 = (stitch, mode, ops, r) => Engine.calcBonus({ machine: 14, stitch, mode, ops }, r).bonus;
  const b10 = (stitch, mode, ops, r) => Engine.calcBonus({ machine: 10, stitch, mode, ops }, r).bonus;
  check("M-14 own rates: Fixed ₹450 + ₹1/1,000 above 4L, Stitch ₹2 per 1,000 + ₹1 above 3L (ladder numbers ignored)", [b14(100000, "Fixed", ["A"], own), b14(427870, "Fixed", ["A"], own), b14(435432, "Stitch", ["A"], own)], [450, 477, 1005]);
  check("…M-10 unchanged by M-14 rates", [b10(100000, "Fixed", ["A"], own), b10(427870, "Fixed", ["A"], own), b10(226485, "Stitch", ["A"], own)], [400, 427, 226]);
  const m10only = { ...Engine.DEFAULT_RATES, special: { m10: { ...D.m10, minimum: 450 }, flat: D.flat } };
  check("Month saved before M-14 had own rates: M-14 Stitch copies that month's M-10 rate; Fixed = old rule", [b14(435432, "Stitch", ["A"], { ...Engine.DEFAULT_RATES, special: { m10: { ...D.m10, stitchRupees: 2 }, flat: D.flat } }), b14(100000, "Fixed", ["A"], m10only)], [1005, 400]);
  check("Changing M-10 does not change M-14 Fixed", b14(500000, "Fixed", ["A"], { ...Engine.DEFAULT_RATES, special: { ...D, m10: { ...D.m10, minimum: 999 } } }), 600);
  const [d, n] = (() => { const out = []; for (const [shift, r, S, M, A] of [["Day", 3, "G", "H", "I"], ["Night", 20, "V", "W", "X"]]) { const cells = { [S + r]: 427870, [M + r]: "Fixed", [A + r]: "A" }; out.push(evalFormula(Engine.excelFormulaSpecial(14, r, shift, own), cells)); } return out; })();
  check("Excel M-14 formula uses M-14 rates (4,27,870 Fixed → 477)", [d, n], [477, 477]);
}
check("Very large stitch (15 lakh) M-1 Stitch", Engine.calcBonus({ machine: 1, stitch: 1500000, mode: "Stitch", ops: ["A"] }).bonus, 2000);

// =====================================================================
section("B. Validation — what can be saved (entry form and sheet use the same rules)");
{
  const v = (d) => Store.validateEntry({ date: "2030-04-01", shift: "Day", stitch: 450000, mode: "Fixed", ops: ["A"], ...d }).map((x) => x.field).sort().join(",");
  for (const m of Engine.MACHINES) {
    const k = Engine.kindOf(m);
    check(`M-${m} normal shift saves`, v({ machine: m, mode: k === "flat" ? "" : "Fixed" }), "");
    check(`M-${m} machine off (x) saves without mode`, v({ machine: m, stitch: "x", mode: "" }), "");
    check(`M-${m} missing stitch refused`, v({ machine: m, stitch: null }), "stitch");
    check(`M-${m} text stitch refused`, v({ machine: m, stitch: "abc" }), "stitch");
    check(`M-${m} negative / decimal refused`, [v({ machine: m, stitch: -1 }), v({ machine: m, stitch: 10.5 })], ["stitch", "stitch"]);
    check(`M-${m} no operator refused`, v({ machine: m, ops: [] }), "op1");
    check(`M-${m} same operator twice refused`, v({ machine: m, ops: ["A", "A"] }), "op2");
    check(`M-${m} 4 operators allowed, 5 refused`, [v({ machine: m, ops: ["A", "B", "C", "D"] }), v({ machine: m, ops: ["A", "B", "C", "D", "E"] })], ["", "op4"]);
    check(`M-${m} mode needed?`, v({ machine: m, mode: "" }), k === "flat" ? "" : "mode");
    check(`M-${m} Stitch with 2 operators`, v({ machine: m, mode: "Stitch", ops: ["A", "B"] }), k === "ladder" && m !== 14 ? "mode" : ""); // M-14 Stitch may be shared (owner, 6 Dec 2026)
  }
  check("Missing machine / date / shift", Store.validateEntry({ stitch: 1, mode: "Fixed", ops: ["A"] }).map((x) => x.field).sort().join(","), "date,machine,shift");
}

// =====================================================================
section("C. Salary by simulation — 40 random months recalculated from the raw shifts");
const NAMES = ["TUNA", "VIJAY", "OM", "PRAMOD", "RAJU", "KALU", "SAROJ", "MANOJ"];
function randomMonth(y, m) {
  const st = { year: y, month: m, operators: NAMES.slice(), entries: [] };
  Store.ensureShape(st);
  const dim = Store.daysInMonth(y, m);
  const onlySpecial = pick(NAMES); // one operator works only on M-10 … M-14
  for (const mach of Engine.MACHINES) for (let d = 1; d <= dim; d++) for (const shift of ["Day", "Night"]) {
    if (rnd() < 0.55) continue;
    const special = Engine.kindOf(mach) !== "std";
    let pool = NAMES.filter((x) => special || x !== onlySpecial);
    const n = int(1, special ? 3 : 4), ops = [];
    while (ops.length < n) { const o = pick(pool); if (!ops.includes(o)) ops.push(o); }
    if (ops.length < 4 && rnd() < 0.08) ops.push("BANDH"); // BANDH note next to workers
    const stitch = rnd() < 0.05 ? "x" : int(80000, 760000);
    let mode = stitch === "x" || Engine.kindOf(mach) === "flat" ? "" : pick(["Fixed", "Stitch"]);
    if (Engine.kindOf(mach) === "ladder" && ops.length > 1 && mode === "Stitch") mode = "Fixed";
    st.entries.push({ id: `${mach}-${d}-${shift}`, machine: mach, date: Store.isoDate(y, m, d), shift, stitch, mode, ops, pf: null, sf: null, ps: null, run: null, dno: null, notes: null });
  }
  // holidays, salary settings, extra pay
  const hol = int(0, 3);
  for (let i = 0; i < hol; i++) Store.setHoliday(st, Store.isoDate(y, m, int(1, dim)), "Festival");
  const basis = rnd() < 0.2 ? "full" : "perDay";
  st.salary = { unit: "day", base: pick([650, 700, 612.5]), basis, perOp: rnd() < 0.5 ? { VIJAY: 720 } : {}, paidLeave: pick([0, 1, 2]) };
  if (rnd() < 0.5) Store.setExtraPay(st, "operators", "TUNA", y, m, 1500, "good work");
  return { st, onlySpecial };
}
/** Salary rows the written rules give, from the raw shifts. */
function oracleSalary(st, y, m) {
  const dim = Store.daysInMonth(y, m), pre = `${y}-${String(m).padStart(2, "0")}`;
  const hol = Object.keys(st.holidays).filter((d) => d.startsWith(pre));
  const s = st.salary, rows = {};
  for (const e of st.entries) {
    if (!e.date.startsWith(pre)) continue;
    const b = oracle(e.machine, e.stitch, e.mode, e.ops) || 0;
    for (const o of e.ops) {
      if (o === "BANDH") continue;
      const r = rows[o] = rows[o] || { all: new Set(), rate: new Set(), fix: new Set(), bonus: 0 };
      r.all.add(e.date); if (STD.includes(e.machine)) r.rate.add(e.date); if (soloFix(e)) r.fix.add(e.date);
      r.bonus += b;
    }
  }
  const out = {};
  for (const [o, r] of Object.entries(rows)) {
    const rate = s.perOp[o] ?? s.base, p = r.rate.size;
    const ph = p ? hol.filter((d) => !r.all.has(d)).length : 0;
    const absent = p ? Math.max(0, dim - r.all.size - ph) : 0;
    const leave = p && s.basis === "perDay" ? (absent <= s.paidLeave ? s.paidLeave : 0) : 0; // owner, 2 Dec 2026: absent N or less → N days, else 0
    const days = s.basis === "perDay" ? p - r.fix.size + ph + leave : dim - r.fix.size;
    const base = p ? Math.floor(rate * days + 0.5 + 1e-9) : 0;
    const ex = ((st.extraPay[pre] || {}).operators || {})[o];
    // owner, 4 Dec 2026: typed amount is a full month; paid = amount ÷ dim × (dates worked + holidays not worked)
    const exDays = Math.min(dim, r.all.size + hol.filter((d) => !r.all.has(d)).length);
    const extra = ex ? Math.round((ex.amount * exDays) / dim) : 0;
    out[o] = { daysPresent: p, daysAll: r.all.size, fixDays: r.fix.size, paidHolidays: ph, paidLeave: leave, basePay: base, bonus: r.bonus, extra, total: base + r.bonus + extra };
  }
  return out;
}
for (let k = 0; k < 40; k++) {
  const y = 2030 + Math.floor(k / 12), m = (k % 12) + 1;
  const { st, onlySpecial } = randomMonth(y, m);
  const want = oracleSalary(st, y, m), got = Store.salary(st, y, m);
  for (const r of got.rows) {
    if (!want[r.operator]) { check(`${y}-${m} ${r.operator} has no shifts`, [r.daysAll, r.total], [0, 0]); continue; }
    const pickR = { daysPresent: r.daysPresent, daysAll: r.daysAll, fixDays: r.fixDays, paidHolidays: r.paidHolidays, paidLeave: r.paidLeave, basePay: r.basePay, bonus: r.bonus, extra: r.extra, total: r.total };
    check(`${y}-${m} ${r.operator} (${st.salary.basis})`, pickR, want[r.operator]);
  }
  const o = got.rows.find((r) => r.operator === onlySpecial);
  if (o) check(`${y}-${m} ${onlySpecial} only on M-10 … M-14: bonus only`, [o.daysPresent, o.basePay, o.paidHolidays, o.paidLeave], [0, 0, 0, 0]);
  const pay = Store.payroll(st, y, m);
  check(`${y}-${m} payroll = operators + supervisors + designers`, pay.total, got.totals.total + pay.supervisors.totals.total + pay.designers.totals.total);
  check(`${y}-${m} totals row = sum of rows`, got.totals.total, got.rows.reduce((a, r) => a + r.total, 0));
}

// =====================================================================
section("D1. Move an entry between machines");
{
  const st = { year: 2030, month: 4, operators: ["A", "B"], entries: [] }; Store.ensureShape(st);
  const add = (machine, date, stitch, mode, ops, shift = "Day") => Store.upsert(st, { machine, date, shift, stitch, mode, ops, pf: null, sf: null, ps: null, run: null, dno: null, notes: null });
  const e1 = add(1, "2030-04-01", 450000, "Fixed", ["A"]);
  check("M-1 Fixed → M-10 Fixed: allowed", Store.moveEntry(st, e1.id, { machine: 10, date: "2030-04-01", shift: "Day" }).ok, true);
  check("…now pays the M-10 rule (4,50,000 → 500)", Store.bonus(st, e1).bonus, 500);
  check("M-10 → M-12: allowed, mode cleared", (() => { const r = Store.moveEntry(st, e1.id, { machine: 12, date: "2030-04-01", shift: "Day" }); return [r.ok, e1.mode]; })(), [true, ""]);
  check("M-12 (no mode) → M-3: refused", Store.moveEntry(st, e1.id, { machine: 3, date: "2030-04-01", shift: "Day" }).ok, false);
  const e2 = add(2, "2030-04-02", 300000, "Stitch", ["A", "B"]);
  check("M-2 Stitch with 2 operators → M-10: refused", Store.moveEntry(st, e2.id, { machine: 10, date: "2030-04-02", shift: "Day" }).ok, false);
  check("M-2 Stitch with 2 operators → M-11: allowed (no mode there)", Store.moveEntry(st, e2.id, { machine: 11, date: "2030-04-02", shift: "Day" }).ok, true);
  const e3 = add(5, "2030-04-03", "x", "", ["A"]);
  check("Machine-off shift moves anywhere", [10, 13, 5].map((m, i) => Store.moveEntry(st, e3.id, { machine: m, date: `2030-04-0${4 + i}`, shift: "Day" }).ok), [true, true, true]);
  check("Machine 15 refused", Store.moveEntry(st, e3.id, { machine: 15, date: "2030-04-09", shift: "Day" }).ok, false);
}

section("D2. Operator on two machines in the same shift");
{
  const st = { entries: [] };
  const mk = (machine) => ({ machine, date: "2030-04-01", shift: "Day", ops: ["A"] });
  st.entries.push(mk(10), mk(13), mk(3));
  check("Two of M-10 … M-14: no note", Store.operatorClashes(st, mk(11)).map((c) => c.machine), [3]);
  check("M-14 vs M-13 only: no note", Store.operatorClashes({ entries: [mk(13)] }, mk(14)), []);
  check("M-1 … M-9 vs M-10: noted", Store.operatorClashes({ entries: [mk(10)] }, mk(4)).map((c) => c.machine), [10]);
  check("Different shift: no note", Store.operatorClashes({ entries: [mk(2)] }, { ...mk(3), shift: "Night" }), []);
}

section("D3. Rates by month (M-1 … M-9 and M-10 … M-14)");
{
  const st = { year: 2030, month: 1, operators: [], entries: [] }; Store.ensureShape(st);
  const r = Store.ratesFor(st, 2030, 3);
  r.fixWage = 700; r.special.m10.minimum = 450; r.special.flat.machines[12].base = 600;
  Store.setRates(st, "2030-03", r);
  const b = (m, s, mode, date) => Store.bonus(st, { machine: m, stitch: s, mode, ops: ["A"], date }).bonus;
  check("February keeps the defaults", [b(1, 300000, "Fixed", "2030-02-10"), b(10, 300000, "Fixed", "2030-02-10"), b(12, 100000, "", "2030-02-10")], [650, 400, 500]);
  check("From March the new amounts", [b(1, 300000, "Fixed", "2030-03-10"), b(10, 300000, "Fixed", "2030-03-10"), b(12, 100000, "", "2030-03-10")], [700, 450, 600]);
  check("…and every later month", b(12, 100000, "", "2031-07-01"), 600);
  Store.removeRates(st, "2030-03");
  check("Removing the change brings the defaults back", b(12, 100000, "", "2030-03-10"), 500);
  check("Bad saved numbers fall back to defaults", Engine.normalizeSpecial({ m10: { minimum: -5, stitchPer: 0 }, flat: { machines: { 11: { base: "abc" } } } }).m10.minimum + Engine.normalizeSpecial({ flat: { machines: { 11: { base: "abc" } } } }).flat.machines[11].base, 800);
}

section("D4. Supervisors and designers (monthly salary × days ÷ days in month)");
{
  const st = { year: 2030, month: 2, operators: [], entries: [] }; Store.ensureShape(st);
  Store.setDaysWorked(st, "supervisors", "DHIRU", 2030, 2, 20);
  Store.setDaysWorked(st, "supervisors", "SUDIP", 2030, 2, 0);
  Store.setHoliday(st, "2030-02-14", "Festival");
  const s = Store.staffSalary(st, "supervisors", 2030, 2), row = (n) => s.rows.find((r) => r.name === n);
  check("DHIRU 25,500 × (20 + 1 holiday) ÷ 28", row("DHIRU").pay, Math.floor(25500 * 21 / 28 + 0.5));
  check("0 days worked → no holiday pay", row("SUDIP").pay, 0);
  check("Days not typed → counted as missing", s.totals.missing, 7);
}

section("D5. Excel workbook recalculated cell by cell (5 random months)");
for (let k = 0; k < 5; k++) {
  const y = 2031, m = k + 2;
  const { st } = randomMonth(y, m);
  const sheets = {};
  for (const mach of Engine.MACHINES) sheets[`M-${mach}`] = Exporter.machineSheet(st, mach, y, m);
  const master = Exporter.masterSheet(st, y, m);
  sheets["Master Sheet"] = master.ws;
  sheets["Dashboard - Operator"] = Exporter.dashboardSheet(st, y, m);
  sheets["Salary - Operator"] = Exporter.salarySheet(st, y, m, master.ends);
  sheets["_DaysHelper"] = Exporter.daysHelperSheet(st, y, m);
  sheets["_RateDaysHelper"] = Exporter.rateDaysHelperSheet(st, y, m);
  sheets["_FixHelper"] = Exporter.fixHelperSheet(st, y, m);
  sheets["_HolidayHelper"] = Exporter.holidayHelperSheet(st, y, m);
  const value = workbookEvaluator(sheets);
  let n = 0, bad = 0;
  for (const [name, ws] of Object.entries(sheets)) for (const [addr, c] of Object.entries(ws)) {
    if (!c || !c.f) continue; n++;
    const v = value(name, addr), want = c.v;
    if (!(v === want || (want === "" && v === ""))) bad++;
  }
  check(`${y}-${m}: ${n} formulas recalculate to the app's numbers`, bad, 0);
}

section("D6. Excel backup: which months, and the folder / file names");
{
  const st = { entries: [
    { machine: 1, date: "2026-06-03" }, { machine: 12, date: "2026-06-20" }, { machine: 3, date: "2025-12-31" },
    { machine: 10, date: "2027-01-01" }, { machine: 99, date: "2026-02-02" }, { machine: 2, date: "bad" },
  ] };
  check("Only months with shifts on real machines, oldest first", Exporter.backupMonths(st), ["2025-12", "2026-06", "2027-01"]);
  check("Year folder + month file names", ["2025-12", "2026-06", "2027-01"].map(Exporter.backupPath), ["2025/2025-12 December.xlsx", "2026/2026-06 June.xlsx", "2027/2027-01 January.xlsx"]);
  check("No shifts → no months", Exporter.backupMonths({ entries: [] }), []);
}

// ---------- report ----------
let total = 0, failed = 0;
for (const s of sections) {
  total += s.pass + s.fail; failed += s.fail;
  console.log(`${s.fail ? "FAIL" : "PASS"}  ${s.name} — ${s.pass}/${s.pass + s.fail}`);
  s.samples.forEach((x) => console.log("      " + x));
}
console.log(`\n${total - failed}/${total} checks pass${failed ? `, ${failed} FAIL` : ""}`);
process.exit(failed ? 1 : 0);
