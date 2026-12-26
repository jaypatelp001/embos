// Run: node tests/dashboard.test.js
// Rebuilds "Dashboard - Operator" (M-1…M-14) from the raw June entries.
//  - Days per operator per machine must equal the Excel dashboard (days don't depend on the bonus rule).
//  - Bonus per operator per machine must equal the sum of that operator's row bonuses (owner's rule).
const path = require("path");
const fs = require("fs");
const Engine = require("../js/engine.js");
globalThis.Engine = Engine;
const Store = require("../js/store.js");

const sandbox = {};
new Function("window", fs.readFileSync(path.join(__dirname, "../js/seed-june-2026.js"), "utf8"))(sandbox);
const state = Store.fromSeed(sandbox.SEED_JUNE_2026);
const excel = require("./expected-dashboard-june-2026.json");
const { rows } = Store.dashboard(state, 2026, 6, {});
let fail = 0;

// 1. Days = Excel
let dayCells = 0;
for (const [op, per] of Object.entries(excel)) {
  const r = rows.find((x) => x.operator === op);
  for (const m of Object.keys(per)) {
    dayCells++;
    if (!r || r.per[m].days !== per[m][0]) { fail++; console.log("DAYS", op, m, per[m][0], r && r.per[m].days); }
  }
}

// 1b. M-10 … M-14: Days AND Bonus = the Excel Dashboard (same rules as the Excel; owner 28 Nov 2026)
const excel10 = require("./expected-dashboard-june-2026-m10-m14.json").operators;
let cells10 = 0;
for (const [op, per] of Object.entries(excel10)) {
  const r = rows.find((x) => x.operator === op);
  for (const m of Object.keys(per)) {
    cells10++;
    const got = r ? [r.per[m].days, r.per[m].bonus] : [0, 0];
    if (got[0] !== per[m][0] || got[1] !== per[m][1]) { fail++; console.log("M-10..14", op, m, per[m], got); }
  }
}

// 2. Bonus = independent sum of row bonuses
const expectBonus = {};
for (const e of state.entries) {
  const b = Engine.calcBonus(e).bonus || 0;
  for (const op of e.ops) {
    expectBonus[op] = expectBonus[op] || {};
    expectBonus[op][e.machine] = (expectBonus[op][e.machine] || 0) + b;
  }
}
let bonusCells = 0;
for (const r of rows) for (const m of Engine.MACHINES) {
  bonusCells++;
  const want = (expectBonus[r.operator] || {})[m] || 0;
  if (r.per[m].bonus !== want) { fail++; console.log("BONUS", r.operator, m, want, r.per[m].bonus); }
}

// 3. Filtered totals
for (const op of state.operators) {
  const d = Store.dashboard(state, 2026, 6, { operator: op });
  const own = rows.find((r) => r.operator === op).bonus;
  if (d.kpi.bonus !== own) { fail++; console.log("Filter total wrong for", op, d.kpi.bonus, own); }
}
for (const k of [1, 3, 9]) {
  const d = Store.dashboard(state, 2026, 6, { machine: String(k) });
  const col = rows.reduce((s, r) => s + r.per[k].bonus, 0);
  if (d.kpi.bonus !== col) { fail++; console.log("Machine filter wrong", k, d.kpi.bonus, col); }
}

if (fail) { console.log(`${fail} FAILURES`); process.exit(1); }
console.log(`Days (operator × machine) match Excel: ${dayCells}/${dayCells}`);
console.log(`M-10 … M-14 Days and Bonus (operator × machine) match the Excel Dashboard: ${cells10}/${cells10}`);
console.log(`Bonus (operator × machine) match row totals: ${bonusCells}/${bonusCells}`);
console.log("Filtered totals (operator and machine filters): pass");
const total = rows.reduce((s, r) => s + r.bonus, 0);
console.log(`June 2026 total bonus, M-1…M-14 (owner's rules): ₹${total.toLocaleString("en-IN")}`);
