/*
 * Firm 2 (SA PRODUCTION) tests — run with the firm set before anything loads:
 *   node tests/firm2.test.js        (sets EMBOS_FIRM=f2 itself)
 *
 *  A. Every bonus in the real November Excel (11.SA PRODUCTION NOV26.xlsx, if present) = app
 *  B. App = an independent copy of the Excel rule, for 30,000 random shifts and every step boundary (±1 stitch)
 *  C. Excel export: every formula in 4 random months recalculates to the app's numbers
 *  D. Saving rules (Pallu / Fixed / Multi), store key, defaults, salary, rates by month
 *  E. Export → Excel file → import gives back the same shifts
 */
"use strict";
process.env.EMBOS_FIRM = "f2";
const fs = require("fs");
const path = require("path");
const XLSXlib = require("../js/vendor/xlsx.full.min.js");
const Engine = require("../js/engine.js"); globalThis.Engine = Engine;
const Store = require("../js/store.js"); globalThis.Store = Store;
const Importer = require("../js/import.js");
const { workbookEvaluator, evalFormula } = require("./xl-eval.js");

const win = { Engine, Store, XLSX: XLSXlib };
new Function("window", fs.readFileSync(path.join(__dirname, "../js/export.js"), "utf8"))(win);
const Exporter = win.Exporter;

// ---------- tiny harness ----------
const sections = [];
let cur = null;
const section = (name) => { cur = { name, pass: 0, fail: 0, samples: [] }; sections.push(cur); };
function check(label, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) cur.pass++; else { cur.fail++; if (cur.samples.length < 8) cur.samples.push(`${label}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); }
}
let seed = 20261130;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pick = (a) => a[Math.floor(rnd() * a.length)];

// ---------- independent copy of the Excel rule (from the SA workbook formula, BANDH counted: owner, 5 Dec 2026) ----------
// ps: P/S Stitch. Below 40,000 the shift pays at least the basic salary (owner, 1 Dec 2026; not in the Excel).
function oracle(stitch, pallu, mode, seq, ops, ps) {
  if (typeof stitch !== "number") return null;
  const n = Math.max(1, ops.filter((o) => o && String(o).trim()).length);
  const R = (x) => Math.floor(x + 0.5 + 1e-9);
  const lad = (S, a) => S < 400000 ? 0 : S < 500000 ? a[0] + Math.floor((S - 400000) / 1000) : S < 550000 ? a[1] + Math.floor((S - 500000) / 1000)
    : S < 600000 ? a[2] + Math.floor((S - 550000) / 1000) : S < 650000 ? a[3] + Math.floor((S - 600000) / 1000) : a[4] + Math.floor((S - 650000) / 1000);
  // Basic salary (owner, 5 Dec 2026): 1 operator alone Multi 650 / Sequence 733; 2 or more Multi 600 / Sequence 733 (shared).
  const multiBasic = n === 1 ? 650 : 600;
  const low = typeof ps === "number" && ps < 40000, basic = seq === "Sequence" ? 733 : multiBasic;
  const fl = (x) => (low ? Math.max(x, basic) : x);
  // Owner, 8 Dec 2026: no P/S rule. C + Stitch = ₹2 per 1,000 (bonus); C + Fixed = only the Multi / Sequence basic (no bonus).
  if (pallu === "C") return mode === "Stitch" ? R(2 * stitch / 1000 / n) : mode === "Fixed" ? R(466 / n) : null; // C + Fixed: one salary ₹466, Multi / Sequence / blank alike (owner, 9 Dec 2026)
  if (pallu !== "Pallu") return null;
  // Pallu + Stitch: Sequence ₹1.5, Multi or blank ₹1 per 1,000 (owner, 5 Dec 2026; the Excel paid ₹1.5 for all)
  // Owner, 5 Dec 2026 (later the same day): stitch money only, no basic, as in the Excel; low P/S still lifts it to the basic
  // Owner, 6 Dec 2026: + range bonus = the Fixed step extra (Multi 100…500 / Sequence 150…600); no ₹1 per 1,000 above the step (8 Dec 2026)
  const rng = (S, a) => S < 400000 ? 0 : S < 500000 ? a[0] : S < 550000 ? a[1] : S < 600000 ? a[2] : S < 650000 ? a[3] : a[4];
  if (mode === "Stitch") return R((rng(stitch, seq === "Sequence" ? [150, 300, 400, 500, 600] : [100, 200, 300, 400, 500]) + (seq === "Sequence" ? 1.5 : 1) * stitch / 1000) / n);
  if (mode !== "Fixed") return null;
  if (seq === "Sequence") return R((733 + lad(stitch, [150, 300, 400, 500, 600])) / n);
  if (seq === "Multi") return R((multiBasic + lad(stitch, [100, 200, 300, 400, 500])) / n);
  return null;
}

section("Firm set-up");
check("Firm", Engine.FIRM, "f2");
check("Machines M-1 … M-5", Engine.MACHINES, [1, 2, 3, 4, 5]);
check("Own saved data", Store.KEY, "embos.firm2.v1");
check("No day rate, 1 paid leave day by default", [Store.DEFAULT_SALARY.base, Store.DEFAULT_SALARY.paidLeave], [0, 1]);
check("No supervisors / designers by default", Store.emptyState().staff, { supervisors: [], designers: [] });

section("A. Real November Excel: every bonus cell = app");
{
  const file = ["C:/Users/jay/Downloads/11.SA PRODUCTION NOV26.xlsx", path.join(__dirname, "fixtures/sa-nov-2026.xlsx")].find((f) => fs.existsSync(f));
  if (!file) check("SA November file present (skipped)", true, true);
  else {
    const wb = XLSXlib.read(fs.readFileSync(file), { type: "buffer" });
    let n = 0;
    for (const k of [1, 2, 3, 4, 5]) {
      const ws = wb.Sheets[`M-${k}`];
      for (const [S, P, M, Q, A, Z, B, PS] of [["G", "H", "I", "J", "K", "N", "O", "D"], ["X", "Y", "Z", "AA", "AB", "AE", "AF", "U"]]) {
        const cols = A === "K" ? ["K", "L", "M", "N"] : ["AB", "AC", "AD", "AE"];
        for (let r = 3; r <= 33; r++) {
          const v = (c) => (ws[c + r] ? ws[c + r].v : null);
          const ops = cols.map(v).filter(Boolean).map(String);
          const st = v(S);
          if (st === null && !ops.length) continue;
          const row = { machine: k, stitch: typeof st === "number" ? st : st === null ? null : String(st), pallu: v(P), mode: v(M), seq: v(Q), ops };
          // The November Excel paid the ₹600 Multi basic to 1 operator too: compare with solo = 600 (owner rule before 5 Dec 2026).
          const app = Engine.calcBonus(row, { ...Engine.DEFAULT_RATES, sa: { ...Engine.DEFAULT_SA, soloMulti: 600 } }).bonus;
          const xl = v(B);
          // Pallu + Stitch with Multi/blank: new ₹1 rate (owner, 5 Dec 2026), so compare with the rule, not the old Excel cell
          const pStitch = typeof st === "number" && Engine.normPallu(v(P)) === "Pallu" && Engine.normMode(v(M)) === "Stitch";
          const cRow = typeof st === "number" && Engine.normPallu(v(P)) === "C"; // C Pallu rule changed 8 Dec 2026: compare with the rule
          if (cRow) check(`M-${k} row ${r} ${S} C Pallu = new rule`, (Engine.calcBonus(row).bonus) ?? 0, oracle(st, "C", Engine.normMode(v(M)), Engine.normSeq(v(Q)), ops) ?? 0);
          else if (pStitch) check(`M-${k} row ${r} ${S} Pallu Stitch = stitch money, no basic`, (Engine.calcBonus(row).bonus) ?? 0, oracle(st, "Pallu", "Stitch", Engine.normSeq(v(Q)), ops) ?? 0);
          else check(`M-${k} row ${r} ${S} (no P/S = the Excel)`, app == null ? 0 : app, xl === "" || xl === null ? 0 : xl);
          const withPs = Engine.calcBonus({ ...row, ps: v(PS) }).bonus;
          check(`M-${k} row ${r} ${S} with P/S ${v(PS)}`, withPs == null ? 0 : withPs, typeof st === "number" ? (oracle(st, v(P), v(M), v(Q), ops, v(PS)) ?? 0) : 0);
          n++;
        }
      }
    }
    check("Rows checked", n > 200, true);
  }
}

section("B. App = Excel rule: 30,000 random shifts + every step boundary");
{
  const names = ["ARUN", "SANJAY", "RAJESH", "KABI", "BANDH"];
  for (let i = 0; i < 30000; i++) {
    const stitch = rnd() < 0.03 ? "x" : Math.floor(rnd() * 900000);
    const pallu = pick(["Pallu", "Pallu", "C", ""]), mode = pick(["Fixed", "Stitch", ""]), seq = pick(["Multi", "Sequence", ""]);
    const ops = names.slice().sort(() => rnd() - 0.5).slice(0, 1 + Math.floor(rnd() * 4));
    const ps = rnd() < 0.4 ? Math.floor(rnd() * 80000) : null;
    check(`${stitch} ${pallu} ${mode} ${seq} ${ops} ps ${ps}`, Engine.calcBonus({ machine: 1, stitch, pallu, mode, seq, ops, ps }).bonus, oracle(stitch, pallu, mode, seq, ops, ps));
  }
  for (const b of [400000, 500000, 550000, 600000, 650000]) for (const d of [-1, 0, 1, 999, 1000]) for (const seq of ["Multi", "Sequence"]) for (const n of [1, 2, 3, 4]) {
    const ops = ["A", "B", "C", "D"].slice(0, n);
    check(`${b + d} ${seq} ×${n}`, Engine.calcBonus({ machine: 2, stitch: b + d, pallu: "Pallu", mode: "Fixed", seq, ops }).bonus, oracle(b + d, "Pallu", "Fixed", seq, ops));
  }
  check("Example: Pallu Fixed Sequence 5,20,074", Engine.calcBonus({ machine: 1, stitch: 520074, pallu: "Pallu", mode: "Fixed", seq: "Sequence", ops: ["A"] }).bonus, 1053);
  check("Example: C Pallu 3,23,991 ÷ 3", Engine.calcBonus({ machine: 4, stitch: 323991, pallu: "C", mode: "Stitch", ops: ["A", "B", "C"] }).bonus, 216);
  check("Example: BANDH counted when dividing (A + BANDH → half)", Engine.calcBonus({ machine: 4, stitch: 400000, pallu: "C", mode: "Stitch", ops: ["A", "BANDH"] }).bonus, 400);
  check("C Pallu written as 'C Pallu' is read", Engine.normPallu(" c pallu "), "C");
  // C Pallu (owner, 8 Dec 2026): the P/S 40,000 rule is removed
  const lp = (row, rates) => Engine.calcBonus({ machine: 4, ...row }, rates).bonus;
  check("C + Stitch: ₹2 per 1,000, P/S ignored (68,092, P/S 14,283, 2 operators → 136 ÷ 2)", lp({ stitch: 68092, pallu: "C", mode: "Stitch", seq: "Multi", ps: 14283, ops: ["SANJAY", "KARTIK"] }), 68);
  check("C + Stitch: Multi, Sequence or blank all the same (1,00,403 ÷ 3 → 67)", ["Multi", "Sequence", ""].map((q) => lp({ stitch: 100403, pallu: "C", mode: "Stitch", seq: q, ops: ["A", "B", "C"] })), [67, 67, 67]);
  check("C + Stitch rate editable (₹2.5 per 1,000 → 170)", lp({ stitch: 68092, pallu: "C", mode: "Stitch", ops: ["A"] }, { ...Engine.DEFAULT_RATES, sa: { ...Engine.DEFAULT_SA, cRupees: 2.5 } }), 170);
  check("C + Fixed Multi: salary ₹466, any stitches (1 → 466, 2 → 233, 3 → 155)", [["A"], ["A", "B"], ["A", "B", "C"]].map((o) => lp({ stitch: 839027, pallu: "C", mode: "Fixed", seq: "Multi", ops: o })), [466, 233, 155]);
  check("C + Fixed Sequence: 1 → 466, 2 → 233, 4 → 117", [["A"], ["A", "B"], ["A", "B", "C", "D"]].map((o) => lp({ stitch: 68092, pallu: "C", mode: "Fixed", seq: "Sequence", ops: o })), [466, 233, 117]);
  check("C + Fixed: P/S does not matter", [lp({ stitch: 68092, pallu: "C", mode: "Fixed", seq: "Multi", ps: 100, ops: ["A"] }), lp({ stitch: 68092, pallu: "C", mode: "Fixed", seq: "Multi", ps: 90000, ops: ["A"] })], [466, 466]);
  check("C + Fixed salary editable (₹500): one amount for Multi, Sequence and blank; Pallu basic not used", ["Multi", "Sequence", ""].map((q) => lp({ stitch: 68092, pallu: "C", mode: "Fixed", seq: q, ops: ["A", "B"] }, { ...Engine.DEFAULT_RATES, sa: { ...Engine.DEFAULT_SA, cFixed: 500, soloMulti: 999, multi: 999, sequence: 999 } })), [250, 250, 250]);
  check("Old saved rates without the C Pallu salary → ₹466; the 9 Dec Multi box is read", [Engine.normalizeRates({ sa: {} }).sa.cFixed, Engine.normalizeRates({ sa: { cFixedMulti: 480 } }).sa.cFixed], [466, 480]);
  check("Excel formula: C + Fixed Sequence 2 operators → 233; C + Stitch 1,62,499 → 325 (Day and Night)", [["Day", 3], ["Night", 20]].map(([sh, r]) => { const [S, P, M, Q, A, Z] = Engine.SA_COLS[sh]; const B = String.fromCharCode(A.charCodeAt(A.length - 1) + 1); const pre = A.length > 1 ? A.slice(0, -1) : ""; return [evalFormula(Engine.excelFormulaSA(r, sh), { [S + r]: 68092, [P + r]: "C", [M + r]: "Fixed", [Q + r]: "Sequence", [A + r]: "A", [pre + B + r]: "B" }), evalFormula(Engine.excelFormulaSA(r, sh), { [S + r]: 162499, [P + r]: "C", [M + r]: "Stitch", [A + r]: "A" })]; }), [[233, 325], [233, 325]]);
  check("C + Fixed without Multi / Sequence → same ₹466", lp({ stitch: 68092, pallu: "C", mode: "Fixed", ops: ["A"] }), 466);
  check("C without Fixed / Stitch → no pay yet", lp({ stitch: 68092, pallu: "C", seq: "Multi", ops: ["A"] }), null);
  check("C + Fixed: all salary, no bonus · C + Stitch: all bonus", [Engine.calcBonus({ machine: 4, stitch: 68092, pallu: "C", mode: "Fixed", seq: "Multi", ops: ["A", "B"] }).salaryPart, Engine.calcBonus({ machine: 4, stitch: 68092, pallu: "C", mode: "Stitch", ops: ["A", "B"] }).salaryPart], [233, 0]);
  check("Pallu + Stitch, low P/S: ₹100 (no P/S rule anywhere)", lp({ stitch: 100000, pallu: "Pallu", mode: "Stitch", seq: "Multi", ps: 20000, ops: ["A"] }), 100);
  check("M-5 1 Nov Pallu Fixed Multi 4,07,617, P/S 39,116, 3 operators → unchanged ₹236", lp({ stitch: 407617, pallu: "Pallu", mode: "Fixed", seq: "Multi", ps: 39116, ops: ["A", "B", "C"] }), 236);
  check("Machine off (x) → no pay", lp({ stitch: "x", pallu: "C", mode: "Fixed", seq: "Multi", ops: ["A"] }), null);
  // 1 operator alone vs 2 or more (owner, 5 Dec 2026)
  const one = (mode, seq, ops, sa) => Engine.calcBonus({ machine: 1, stitch: 300000, pallu: "Pallu", mode, seq, ops }, sa && { ...Engine.DEFAULT_RATES, sa: { ...Engine.DEFAULT_SA, ...sa } });
  check("Fixed Multi below 4L: 1 operator ₹650, 2 operators ₹600 ÷ 2", [one("Fixed", "Multi", ["A"]).bonus, one("Fixed", "Multi", ["A", "B"]).bonus], [650, 300]);
  check("Fixed Sequence below 4L: 1 operator ₹733, 2 operators ₹733 ÷ 2", [one("Fixed", "Sequence", ["A"]).bonus, one("Fixed", "Sequence", ["A", "B"]).bonus], [733, 367]);
  check("Stitch Multi 3L: no basic → 1 operator 300, 2 operators 300 ÷ 2", [one("Stitch", "Multi", ["A"]).bonus, one("Stitch", "Multi", ["A", "B"]).bonus], [300, 150]);
  check("BANDH counts as an operator: A + BANDH → 2-operator basic", one("Fixed", "Multi", ["A", "BANDH"]).bonus, 300);
  check("1-operator basic editable (Multi ₹700, Sequence ₹750)", [one("Fixed", "Multi", ["A"], { soloMulti: 700 }).bonus, one("Fixed", "Sequence", ["A"], { soloSequence: 750 }).bonus], [700, 750]);
  check("2-operator basic editable, 1 operator unchanged", [one("Fixed", "Multi", ["A", "B"], { multi: 800 }).bonus, one("Fixed", "Multi", ["A"], { multi: 800 }).bonus], [400, 650]);
  check("1 operator: salary part = 1-operator basic (Fixed)", one("Fixed", "Multi", ["A"]).salaryPart, 650);
  check("Pallu + Stitch has no salary part (no basic inside)", one("Stitch", "Multi", ["A"]).salaryPart, 0);
  check("Explanation says 1 operator", /basic \(1 operator\) ₹650/.test(one("Fixed", "Multi", ["A"]).explain), true);
  check("Old saved rates without the 1-operator basic → ₹650 / ₹733", [Engine.normalizeRates({ sa: { multi: 600 } }).sa.soloMulti, Engine.normalizeRates({ sa: {} }).sa.soloSequence], [650, 733]);
  check("Explanation names the rule", /C Pallu Fixed: salary ₹466 for the shift, no bonus/.test(Engine.calcBonus({ machine: 4, stitch: 68092, pallu: "C", mode: "Fixed", seq: "Multi", ops: ["A"] }).explain), true);
}

// random month for export / salary
function randomMonth(y, m) {
  const st = Store.emptyState();
  st.operators = ["ARUN", "SANJAY", "RAJESH", "KABI", "KARTIK"];
  const dim = Store.daysInMonth(y, m);
  for (const k of Engine.MACHINES) for (let d = 1; d <= dim; d++) for (const shift of ["Day", "Night"]) {
    if (rnd() < 0.25) continue;
    const ops = rnd() < 0.05 ? ["BANDH"] : st.operators.slice().sort(() => rnd() - 0.5).slice(0, 1 + Math.floor(rnd() * 3));
    const stitch = ops[0] === "BANDH" ? "x" : Math.floor(50000 + rnd() * 700000);
    const pallu = pick(["Pallu", "Pallu", "C"]), mode = pick(["Fixed", "Stitch"]), seq = pick(["Multi", "Sequence"]);
    const ps = rnd() < 0.3 ? Math.floor(rnd() * 80000) : null;
    Store.upsert(st, { machine: k, date: Store.isoDate(y, m, d), shift, stitch, pallu, mode, seq, ops, ps, dno: 3000 + d });
  }
  return st;
}

section("C. Excel export: every formula recalculates to the app's numbers");
for (let k = 0; k < 4; k++) {
  const y = 2031, m = k + 1;
  const st = randomMonth(y, m);
  if (k === 1) { Store.setRates(st, Store.ym(y, m), { ...Engine.DEFAULT_RATES, sa: { ...Engine.DEFAULT_SA, multi: 650, cRupees: 2.5 } }); }
  if (k === 2) { st.salary = { unit: "day", base: 500, basis: "perDay", perOp: { ARUN: 600 }, paidLeave: 1 }; Store.setHoliday(st, Store.isoDate(y, m, 10), "Test"); }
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
  let n = 0, bad = 0, first = "";
  for (const [name, ws] of Object.entries(sheets)) for (const [addr, c] of Object.entries(ws)) {
    if (!c || !c.f) continue; n++;
    const v = value(name, addr), want = c.v;
    if (!(v === want || (want === "" && v === ""))) { bad++; if (!first) first = `${name}!${addr} got ${v} want ${want}`; }
  }
  check(`${y}-${m}: ${n} formulas${first ? " · " + first : ""}`, bad, 0);
  check(`${y}-${m}: headings like the SA Excel`, [sheets["M-1"].H2.v, sheets["M-1"].J2.v, sheets["M-1"].K2.v, sheets["M-1"].O2.v, sheets["M-1"].AF2.v], ["Pallu / C Pallu", "Multi / Sequence", "Operator 1", "Bonus", "Bonus"]);
}

section("D. Saving rules, salary, rates by month");
{
  const base = { machine: 1, date: "2026-11-01", shift: "Day", stitch: 500000, ops: ["ARUN"] };
  const fields = (d) => Store.validateEntry(d).map((x) => x.field);
  check("No Pallu → asks for it", fields({ ...base }), ["pallu"]);
  check("Pallu, no Fixed/Stitch → asks", fields({ ...base, pallu: "Pallu" }), ["mode"]);
  check("Pallu + Fixed, no Multi/Sequence → asks", fields({ ...base, pallu: "Pallu", mode: "Fixed" }), ["seq"]);
  check("Pallu + Fixed + Multi → OK", fields({ ...base, pallu: "Pallu", mode: "Fixed", seq: "Multi" }), []);
  check("C Pallu needs Fixed / Stitch (owner, 8 Dec 2026)", fields({ ...base, pallu: "C" }), ["mode"]);
  check("C Pallu + Stitch needs nothing else", fields({ ...base, pallu: "C", mode: "Stitch" }), []);
  check("C Pallu + Fixed needs nothing else (one salary, owner 9 Dec 2026)", fields({ ...base, pallu: "C", mode: "Fixed" }), []);
  check("Pallu + Fixed still needs Multi / Sequence", fields({ ...base, pallu: "Pallu", mode: "Fixed" }), ["seq"]);
  check("Machine off needs nothing", fields({ ...base, stitch: "x" }), []);
  check("No 'also on M-x' notes in SA", Store.operatorClashes({ entries: [{ ...base, machine: 2, pallu: "C" }] }, { ...base, pallu: "C" }), []);
  const st = Store.emptyState();
  st.operators = ["ARUN"];
  Store.upsert(st, { ...base, pallu: "Pallu", mode: "Fixed", seq: "Multi" });            // 850 (1 operator: basic 650 + step 200)
  Store.upsert(st, { ...base, shift: "Night", pallu: "C", mode: "Stitch" });                // 1000
  Store.upsert(st, { ...base, date: "2026-11-02", pallu: "Pallu", mode: "Stitch" });       // 700 (blank = Multi: range 200 + ₹1 per 1,000, no basic)
  let s = Store.salary(st, 2026, 11).rows[0];
  check("Bonus only by default (₹0 day rate)", [s.daysPresent, s.basePay, s.bonus, s.total], [2, 0, 2550, 2550]);
  st.salary = { unit: "day", base: 500, basis: "perDay", perOp: {}, paidLeave: 0 };
  s = Store.salary(st, 2026, 11).rows[0];
  check("Day rate × days present + bonus", [s.basePay, s.total], [1000, 3550]);
  Store.setRates(st, "2026-11", { ...Engine.DEFAULT_RATES, sa: { ...Engine.DEFAULT_SA, soloMulti: 700 } });
  check("Rates from Nov: Multi 1-operator basic ₹700", Store.bonus(st, st.entries[0]).bonus, 900);
  check("October keeps the default", Engine.calcBonus({ ...st.entries[0] }, Store.ratesFor(st, 2026, 10)).bonus, 850);
  const ps = (seq, sa) => Engine.calcBonus({ machine: 1, stitch: 400000, pallu: "Pallu", mode: "Stitch", seq, ops: ["A"] }, sa && { ...Engine.DEFAULT_RATES, sa: { ...Engine.DEFAULT_SA, ...sa } }).bonus;
  check("Pallu Stitch 4,00,000, 1 operator, no basic: Multi 100 + 400, blank = Multi, Sequence 150 + 600", [ps("Multi"), ps(""), ps("Sequence")], [500, 500, 750]);
  check("Multi Stitch rate editable (₹1.25 → 100 + 500), Sequence unchanged", [ps("Multi", { stitchMultiRupees: 1.25 }), ps("Sequence", { stitchMultiRupees: 1.25 })], [600, 750]);
  check("Stitch money + range bonus only (no ₹1/1,000 above the step): 3,99,999 Multi → 400; 4,35,000 → 435 + 100; 4,50,000 → 550; 6,20,000 Sequence → 930 + 500", [399999, 435000, 450000].map((x) => Engine.calcBonus({ machine: 1, stitch: x, pallu: "Pallu", mode: "Stitch", seq: "Multi", ops: ["A"] }).bonus).concat(Engine.calcBonus({ machine: 1, stitch: 620000, pallu: "Pallu", mode: "Stitch", seq: "Sequence", ops: ["A"] }).bonus), [400, 535, 550, 1430]);
  check("4,35,000 Multi with 2 operators: 535 ÷ 2 = 267.5 → 268", Engine.calcBonus({ machine: 1, stitch: 435000, pallu: "Pallu", mode: "Stitch", seq: "Multi", ops: ["A", "B"] }).bonus, 268);
  check("5,78,000 Multi: 578 + 300 = 878; 3 operators → 293", [["A"], ["A", "B", "C"]].map((o) => Engine.calcBonus({ machine: 1, stitch: 578000, pallu: "Pallu", mode: "Stitch", seq: "Multi", ops: o }).bonus), [878, 293]);
  check("Excel formula: Stitch Multi 4,35,000 → 535 (Day and Night)", [["Day", 3], ["Night", 20]].map(([sh, r]) => { const [S, P, M, Q, A] = Engine.SA_COLS[sh]; return evalFormula(Engine.excelFormulaSA(r, sh), { [S + r]: 435000, [P + r]: "Pallu", [M + r]: "Stitch", [Q + r]: "Multi", [A + r]: "A" }); }), [535, 535]);
  const sp = (seq, stitch, ops) => Engine.calcBonus({ machine: 1, stitch, pallu: "Pallu", mode: "Stitch", seq, ops, ps: 50000 });
  check("Stitch: all bonus, no salary part (6,00,000 Sequence → 500 + 900)", [sp("Sequence", 600000, ["A"]).bonus, sp("Sequence", 600000, ["A"]).salaryPart], [1400, 0]);
  check("Stitch shared by 2: (100 + 4,00,000 × ₹1) ÷ 2 = 250", [sp("Multi", 400000, ["A", "B"]).bonus, sp("Multi", 400000, ["A", "B"]).salaryPart], [250, 0]);
  check("Stitch with half-rupee: Sequence 3,33,333 → 499.9995 = 500", sp("Sequence", 333333, ["A"]).bonus, 500);
  const fx = (seq, stitch) => Engine.calcBonus({ machine: 1, stitch, pallu: "Pallu", mode: "Fixed", seq, ops: ["A"] });
  check("Fixed 1 operator: Multi 5,20,074 → 650 + 200 + 20 = 870, salary 650", [fx("Multi", 520074).bonus, fx("Multi", 520074).salaryPart], [870, 650]);
  check("Fixed unchanged: Sequence 3,00,000 (below 4L) → 733, all salary", [fx("Sequence", 300000).bonus, fx("Sequence", 300000).salaryPart], [733, 733]);
  check("C Pallu + Stitch: 4,00,000 → ₹800", Engine.calcBonus({ machine: 1, stitch: 400000, pallu: "C", mode: "Stitch", ops: ["A"] }).bonus, 800);
  check("Old saved rates without the Multi rate → ₹1", Engine.normalizeRates({ sa: { stitchRupees: 1.5 } }).sa.stitchMultiRupees, 1);
}

section("F. SA paid holidays and paid leave at the Multi / Sequence 1-operator basic (owner, 2 + 5 Dec 2026)");
{
  // November 2026 = 30 days. Holiday 15 Nov (nobody works).
  const y = 2026, m = 11;
  const st = Store.emptyState();
  st.operators = ["FULL", "SEQ", "TWO", "TIE", "ONE"];
  const add = (d, ops, seq, k = 1, shift = "Day") => Store.upsert(st, { machine: k, date: Store.isoDate(y, m, d), shift, stitch: 300000, pallu: "C", seq, ops });
  for (let d = 1; d <= 30; d++) {
    if (d === 15) continue;
    add(d, ["FULL"], "Multi", 1);                               // every day but the holiday: 0 absent
    if (d !== 3) add(d, ["SEQ"], d <= 20 ? "Sequence" : "Multi", 2); // 1 absent, mostly Sequence
    if (d > 2) add(d, ["TWO"], "Multi", 3);                     // 2 absent
    if (d <= 10) add(d, ["TIE"], d % 2 ? "Multi" : "Sequence", 4); // 5 Multi, 5 Sequence
  }
  add(1, ["ONE"], "", 5);                                       // blank Multi / Sequence = Multi
  const sal = () => Store.salary(st, y, m);
  const r = (n) => sal().rows.find((x) => x.operator === n);
  const pick = (x) => [x.daysPresent, x.paidHolidays, x.absent, x.paidLeave, x.leaveKind, x.leaveRate, x.basePay];
  check("Holiday marked", Store.setHoliday(st, "2026-11-15", "Festival").ok, true);
  check("FULL: 29 days + holiday, 0 absent → holiday + 1 extra day at Multi ₹650", pick(r("FULL")), [29, 1, 0, 1, "Multi", 650, 1300]);
  check("SEQ: 1 absent, mostly Sequence → holiday + leave at ₹733", pick(r("SEQ")), [28, 1, 1, 1, "Sequence", 733, 1466]);
  check("TWO: 2 absent → holiday only, no leave", pick(r("TWO")), [27, 1, 2, 0, "Multi", 650, 650]);
  check("TIE: 5 Multi + 5 Sequence → Multi; 19 absent → holiday only", pick(r("TIE")), [10, 1, 19, 0, "Multi", 650, 650]);
  check("ONE: blank Multi/Sequence counts as Multi", [r("ONE").leaveKind, r("ONE").leaveRate], ["Multi", 650]);
  check("Bonus is added on top", r("FULL").total, r("FULL").basePay + r("FULL").bonus);
  Store.setRates(st, "2026-11", { ...Engine.DEFAULT_RATES, sa: { ...Engine.DEFAULT_SA, multi: 500, sequence: 500 } });
  check("2-or-more basic changed → leave rate stays at the 1-operator basic", [r("FULL").leaveRate, r("SEQ").leaveRate], [650, 733]);
  Store.setRates(st, "2026-11", { ...Engine.DEFAULT_RATES, sa: { ...Engine.DEFAULT_SA, soloMulti: 700, soloSequence: 800 } });
  check("1-operator basic changed on Staff & Rates → leave rate follows", [r("FULL").leaveRate, r("FULL").basePay, r("SEQ").leaveRate, r("SEQ").basePay], [700, 1400, 800, 1600]);
  st.salary = { unit: "day", base: 0, basis: "perDay", perOp: {}, paidLeave: 0, leaveV: 2 };
  check("Paid leave 0 = off: holiday still paid", [r("FULL").paidLeave, r("FULL").basePay], [0, 700]);
  st.salary = { unit: "day", base: 0, basis: "perDay", perOp: {}, paidLeave: 1, leaveV: 2 };
  Store.removeHoliday(st, "2026-11-15");
  check("No holiday: FULL 1 absent (15 Nov) → 1 leave day", [r("FULL").absent, r("FULL").paidLeave, r("FULL").basePay], [1, 1, 700]);
  Store.setHoliday(st, "2026-11-15", "Festival");
  // Old SA data saved with paid leave 0 becomes 1 once
  const old = { ...Store.emptyState(), salary: { unit: "day", base: 0, basis: "perDay", perOp: {}, paidLeave: 0 } };
  Store.ensureShape(old);
  check("Old SA settings: paid leave 0 → 1 (once)", [old.salary.paidLeave, old.salary.leaveV], [1, 2]);
  old.salary.paidLeave = 0; Store.ensureShape(old);
  check("…and 0 set after that stays 0", old.salary.paidLeave, 0);
  // Excel: the Salary sheet recalculates to the same numbers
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
  const so = sheets["Salary - Operator"];
  const rowOf = (n) => Object.keys(so).find((a) => /^B\d+$/.test(a) && so[a].v === n).slice(1);
  for (const n of ["FULL", "SEQ", "TWO", "TIE", "ONE"]) {
    const row = rowOf(n), want = r(n);
    check(`Excel ${n}: leave, rate, base pay recalculate`, [value("Salary - Operator", "G" + row), value("Salary - Operator", "H" + row), value("Salary - Operator", "I" + row)], [want.paidLeave, want.leaveRate, want.basePay]);
  }
  check("Excel: Sequence rate reads Master Sheet L7 (1-operator basic)", so["H" + rowOf("SEQ")].f, "'Master Sheet'!$L$7");
  check("Excel: notes say which rate", so["M" + rowOf("SEQ")].v, "Sequence rate");
  check("Excel heading", so.H5.v, "Holiday / Leave Rate (₹ per day)");
  const ws2 = { ...sheets, "Master Sheet": { ...sheets["Master Sheet"], L7: { t: "n", v: 900 } } };
  check("Excel: typing ₹900 in Master Sheet L7 → SEQ base pay 900 × 2", workbookEvaluator(ws2)("Salary - Operator", "I" + rowOf("SEQ")), 1800);
}

section("G. Salary page: salary and bonus in separate columns (owner, 3 Dec 2026)");
{
  const st = Store.emptyState();
  st.operators = ["A", "B", "C"];
  const d = (n) => Store.isoDate(2026, 11, n);
  Store.upsert(st, { machine: 1, date: d(1), shift: "Day", stitch: 520074, pallu: "Pallu", mode: "Fixed", seq: "Sequence", ops: ["A"] }); // 1053 = 733 + 320
  Store.upsert(st, { machine: 4, date: d(1), shift: "Night", stitch: 323991, pallu: "C", mode: "Stitch", seq: "Multi", ops: ["B", "C"] }); // 648 ÷ 2 = 324, all bonus (C Pallu stitch money, owner 8 Dec 2026)
  Store.upsert(st, { machine: 4, date: d(2), shift: "Day", stitch: 100000, pallu: "C", mode: "Stitch", seq: "Multi", ops: ["B", "C"] }); // 200 ÷ 2 = 100, all bonus
  Store.upsert(st, { machine: 4, date: d(3), shift: "Day", stitch: 100000, pallu: "C", mode: "Fixed", seq: "Multi", ops: ["B", "C"] }); // C + Fixed: 466 ÷ 2 = 233, all salary
  const rows = Store.salary(st, 2026, 11).rows, r = (n) => rows.find((x) => x.operator === n);
  check("A: Sequence shift 1,053 → salary 733, bonus 320", [r("A").salaryPay, r("A").bonusOnly, r("A").dayRate], [733, 320, 733]);
  check("B: C + Stitch 324 + 100 = bonus 424; C + Fixed 233 = salary (owner, 9 Dec 2026)", [r("B").salaryPay, r("B").bonusOnly], [233, 424]);
  for (const x of rows) check(`${x.operator}: salary + bonus + extra = total`, x.salaryPay + x.bonusOnly + x.extra, x.total);
}

section("E. Export → Excel file → import gives the same shifts");
{
  const y = 2031, m = 6;
  const st = randomMonth(y, m);
  const wb = Exporter.buildWorkbook(st, y, m);
  const back = XLSXlib.read(XLSXlib.write(wb, { type: "array", bookType: "xlsx" }), { type: "array", cellDates: true });
  const p = Importer.parseWorkbook(back);
  check("Read", [p.ok, p.year, p.month], [true, y, m]);
  const key = (e) => `${e.machine}|${e.date}|${e.shift}`;
  const want = new Map(st.entries.map((e) => [key(e), e]));
  check("Same number of shifts", p.shifts.length, st.entries.length);
  for (const s of p.shifts) {
    const e = want.get(key(s));
    check(`${key(s)}`, e ? [s.stitch, s.pallu, s.mode, s.seq, s.ops, s.dno] : null, e ? [e.stitch, e.stitch === "x" ? "" : e.pallu, e.stitch === "x" ? "" : e.mode, e.stitch === "x" ? "" : e.seq, e.ops, e.dno] : "missing");
  }
}

let total = 0, failed = 0;
for (const s of sections) {
  total += s.pass + s.fail; failed += s.fail;
  console.log(`${s.fail ? "FAIL" : "PASS"}  ${s.name} — ${s.pass}/${s.pass + s.fail}`);
  s.samples.forEach((x) => console.log("      " + x));
}
console.log(`\n${total - failed}/${total} Firm 2 checks pass${failed ? `, ${failed} FAIL` : ""}`);
process.exit(failed ? 1 : 0);
