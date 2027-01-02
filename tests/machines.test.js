// Added machines (owner, 2 Jan 2027). Run: node tests/machines.test.js   (runs both firms; f1 / f2 as argument = one)
//  A. A machine like M-x pays exactly what M-x pays, for every built-in machine and every kind of shift
//  B. Own numbers, by month: older months keep their pay
//  C. Rules: number, start, stop, delete, shifts outside its months
//  D. Excel: every formula gives the app's figure; the file comes back with the same shifts
//  E. Backup keeps the machines; a backup without them still restores; machines never mix between firms
"use strict";
if (!process.argv[2]) {
  const { spawnSync } = require("child_process");
  let bad = 0;
  for (const f of ["f1", "f2"]) { const r = spawnSync(process.execPath, [__filename, f], { stdio: "inherit" }); if (r.status !== 0) bad = 1; }
  process.exit(bad);
}
process.env.EMBOS_FIRM = process.argv[2];
const fs = require("fs"), path = require("path");
const XLSX = require("../js/vendor/xlsx.full.min.js");
const Engine = require("../js/engine.js"); globalThis.Engine = Engine;
const Store = require("../js/store.js"); globalThis.Store = Store;
const Importer = require("../js/import.js"), Backup = require("../js/backup.js");
const { workbookEvaluator, isErr } = require("./xl-eval.js");
const win = { Engine, Store, XLSX };
new Function("window", fs.readFileSync(path.join(__dirname, "../js/export.js"), "utf8"))(win);
const SA = Engine.IS_SA;
let pass = 0, fail = 0;
const check = (name, got, want) => {
  if (JSON.stringify(got) === JSON.stringify(want)) pass++;
  else if (++fail <= 25) console.log(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`);
};
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, pickOf = (a) => a[Math.floor(rnd() * a.length)];
const NAMES = ["RAMU", "SOMU", "KALU", "DEVA", "BANDH"];
const clone = (x) => JSON.parse(JSON.stringify(x));
const empty = () => Store.ensureShape({ month: 1, year: 2027, operators: NAMES.slice(0, 4), entries: [] });
const BASE = Engine.BASE_MACHINES, NEW = BASE.length + 1;
const STITCH = [0, 999, 199999, 200000, 200001, 299999, 300000, 300001, 325346, 399999, 400000, 449999, 450000, 500000, 549999, 550000, 600000, 650000, 700000, 812345, "x", null];
const MODES = SA ? ["Pallu", "C", ""].flatMap((p) => ["Fixed", "Stitch", ""].flatMap((m) => ["Multi", "Sequence", ""].map((q) => ({ pallu: p, mode: m, seq: q })))) : ["Fixed", "Stitch", ""].map((mode) => ({ mode }));
const CREWS = [["RAMU"], ["RAMU", "SOMU"], ["RAMU", "SOMU", "KALU"], ["RAMU", "BANDH"], []];

// ---- A
for (const like of BASE) {
  const st = empty();
  Store.setRates(st, "2026-12", { ...clone(Engine.normalizeRates(Engine.DEFAULT_RATES)), fixWage: 700 });
  check(`Add a machine like M-${like}`, Store.addMachine(st, { no: NEW, like, from: "2027-01", rates: null }).ok, true);
  const own = Store.ratesFor(st, 2027, 1);
  for (const rates of [null, own]) { // the same pay, and its own set with the same numbers
    Store.findMachine(st, NEW).rates = [{ from: "2027-01", rates }];
    for (const stitch of STITCH) for (const md of MODES) for (const ops of CREWS) {
      const e = { ...md, date: "2027-01-05", shift: "Day", stitch, ops }, a = Store.bonus(st, { ...e, machine: NEW }), b = Store.bonus(st, { ...e, machine: like });
      check(`M-${NEW} like M-${like}: ${stitch} ${JSON.stringify(md)} × ${ops.length}`, { ...a, explain: 0 }, { ...b, explain: 0 });
      if (a.explain.includes(`M-${like} `) || a.explain.includes(`M-${like}:`)) check(`Its own number in the explanation (${a.explain})`, 0, 1);
    }
  }
  check(`M-${like}: day rate and Fixed / Stitch the same`, [Engine.paysDayRate(NEW), Engine.hasMode(NEW)], [Engine.paysDayRate(like), Engine.hasMode(like)]);
}

// ---- salary: a month on M-like and the same month on the new machine give the same pay
for (const like of BASE) {
  const a = empty(), b = empty();
  Store.setHoliday(a, "2027-01-26", "Republic Day"); Store.setHoliday(b, "2027-01-26", "Republic Day");
  Store.addMachine(b, { no: NEW, like, from: "2027-01" });
  for (let d = 1; d <= 27; d++) for (const shift of ["Day", "Night"]) {
    if (rnd() < 0.2) continue;
    const e = { date: Store.isoDate(2027, 1, d), shift, stitch: Math.floor(rnd() * 800000), ...pickOf(MODES), ops: pickOf(CREWS) };
    Store.upsert(a, { machine: like, ...e }); Store.upsert(b, { machine: NEW, ...e });
  }
  const pay = (st) => { Engine.setMachines(st.machines); return Store.salary(st, 2027, 1).rows.map((r) => [r.operator, r.total, r.daysPresent, r.paidLeave, r.paidHolidays, r.salaryPay]).sort(); };
  check(`Month salary on a machine like M-${like}`, pay(b), pay(a));
}

// ---- B
{
  const st = empty(), like = SA ? 1 : 12;
  Store.addMachine(st, { no: NEW, like, from: "2027-01" });
  const shift = (date) => ({ machine: NEW, date, shift: "Day", stitch: 320000, ops: ["RAMU"], ...(SA ? { pallu: "C", mode: "Fixed", seq: "" } : {}) });
  const pays = () => ["2027-01-05", "2027-02-05", "2027-03-05", "2027-04-05"].map((d) => Store.bonus(st, shift(d)).bonus);
  const old = SA ? 466 : 620;
  check("Same pay", pays(), [old, old, old, old]);
  const r = Store.ratesFor(st, 2027, 3);
  if (SA) r.sa.cFixed = 500; else r.special.flat.machines[12].base = 700;
  const neu = SA ? 500 : 820;
  check("Own pay from March", Store.changeMachine(st, NEW, { name: "  Tajima  big ", like, from: "2027-01", payFrom: "2027-03", rates: r }).ok, true);
  check("January and February stay", pays(), [old, old, neu, neu]);
  check("Name tidied", Store.findMachine(st, NEW).name, "Tajima big");
  check("The machine it is like does not change", Store.bonus(st, { ...shift("2027-03-05"), machine: like }).bonus, old);
  Store.changeMachine(st, NEW, { name: "", like, from: "2027-01", payFrom: "2027-04", rates: null });
  check("Same pay again from April", pays(), [old, old, neu, old]);
  Store.changeMachine(st, NEW, { name: "A", like, from: "2027-01" });
  check("Only the name changed: pay stays", pays(), [old, old, neu, old]);
}

// ---- C
{
  const st = empty(), err = (r) => [r.ok, r.field || ""];
  check("Next number", Store.nextMachineNo(), NEW);
  check("A number in use is refused", err(Store.addMachine(st, { no: 1, like: 1, from: "2027-01" })), [false, "no"]);
  check("Bad numbers refused", [0, 100, 1.5, "x"].map((no) => Store.addMachine(st, { no, like: 1, from: "2027-01" }).ok), [false, false, false, false]);
  check("No type, no month", [err(Store.addMachine(st, { no: NEW, like: 77, from: "2027-01" })), err(Store.addMachine(st, { no: NEW, like: 1, from: "" }))], [[false, "like"], [false, "from"]]);
  Store.addMachine(st, { no: NEW, like: 1, from: "2027-02" });
  check("Twice refused", Store.addMachine(st, { no: NEW, like: 1, from: "2027-02" }).ok, false);
  check("Shown only from its month", [1, 2].map((m) => Store.machinesIn(st, 2027, m).includes(NEW)), [false, true]);
  const d = { machine: NEW, shift: "Day", stitch: 1000, ops: ["RAMU"], pallu: "C", mode: "Stitch", seq: "" };
  check("A shift before its month is refused", Store.validateEntry({ ...d, date: "2027-01-31" }).map((x) => x.field), ["date"]);
  check("A shift in its month is fine", Store.validateEntry({ ...d, date: "2027-02-01" }), []);
  Store.upsert(st, { ...d, date: "2027-03-10" });
  check("Cannot be deleted with shifts", Store.deleteMachine(st, NEW).ok, false);
  check("Cannot stop before its last shift", Store.stopMachine(st, NEW, "2027-02").ok, false);
  check("Cannot start after its first shift", err(Store.changeMachine(st, NEW, { like: 1, from: "2027-04" })), [false, "from"]);
  check("Type stays when it has shifts", err(Store.changeMachine(st, NEW, { like: 2, from: "2027-02" })), [false, "like"]);
  check("Stop after March", Store.stopMachine(st, NEW, "2027-03").ok, true);
  check("Old months still show and pay, new ones do not offer it", [Store.machinesIn(st, 2027, 3).includes(NEW), Store.machinesIn(st, 2027, 4).includes(NEW), Store.salary(st, 2027, 3).rows.find((r) => r.operator === "RAMU").bonus > 0], [true, false, true]);
  check("Moving a shift to a stopped month is refused", Store.moveEntry(st, st.entries[0].id, { machine: NEW, date: "2027-04-02", shift: "Day" }).ok, false);
  check("Run again", [Store.stopMachine(st, NEW, null).ok, Store.machinesIn(st, 2027, 4).includes(NEW)], [true, true]);
  check("Another number after a gap", [Store.addMachine(st, { no: 40, like: 1, from: "2027-02" }).ok, Engine.MACHINES.slice(-2)], [true, [NEW, 40]]);
  check("Without shifts it can be deleted", [Store.deleteMachine(st, 40).ok, Engine.MACHINES.includes(40)], [true, false]);
  st.entries.push({ id: "z", ...d, machine: 33, date: "2027-03-11" });
  check("Shifts of an unknown machine are reported", [Store.unknownMachines(st, 2027, 3), Store.unknownMachines(st, 2027, 2)], [[{ machine: 33, shifts: 1 }], []]);
  while (Engine.MACHINES.length < Engine.MAX_MACHINES) Store.addMachine(st, { no: Store.nextMachineNo(), like: 1, from: "2027-02" });
  check("No more than the limit", Store.addMachine(st, { no: 90, like: 1, from: "2027-02" }).ok, false);
}

// ---- D
{
  const st = empty();
  // one of each kind with the same pay, one of each with its own, and the rest like M-1 up to the limit
  const kinds = SA ? [1] : [1, 10, 12, 14];
  for (const like of kinds) for (const own of [false, true]) {
    const r = Store.ratesFor(st, 2027, 1);
    if (own) {
      r.fixWage = 700; r.ranges[2].shared = 850; r.stitchRupees = 1.5; r.sa.soloMulti = 680; r.sa.steps[1].sequence = 333; r.sa.cRupees = 2.5; r.sa.topRupees = 1.5;
      r.special.m10.minimum = 350; r.special.m10.steps[1].amount = 520; r.special.m14.stitchMinimum = 310; r.special.flat.machines[14] = { base: 450, threshold: 310000 }; r.special.flat.machines[12] = { base: 480, threshold: 250000 }; r.special.flat.rupees = 1.5;
    }
    Store.addMachine(st, { no: Store.nextMachineNo(), like, from: "2027-01", rates: own ? r : null });
  }
  const stopped = Store.nextMachineNo(); Store.addMachine(st, { no: stopped, like: 1, from: "2026-10" }); Store.stopMachine(st, stopped, "2026-12");
  const late = Store.nextMachineNo(); Store.addMachine(st, { no: late, like: 1, from: "2027-02" });
  Store.setHoliday(st, "2027-01-14", "Uttarayan");
  const used = Store.machinesIn(st, 2027, 1);
  for (const k of used) for (let d = 1; d <= 31; d++) for (const shift of ["Day", "Night"]) {
    if (rnd() < 0.55) continue;
    const e = { machine: k, date: Store.isoDate(2027, 1, d), shift, stitch: Math.floor(rnd() * 800000), ...pickOf(MODES.filter((x) => x.mode && (!SA || (x.pallu && x.seq)))), ops: pickOf(CREWS.slice(0, 4)) };
    if (!Engine.hasMode(k)) e.mode = "";
    if (Engine.likeOf(k) === 10) e.mode = "Fixed";
    Store.upsert(st, e);
  }
  const wb = win.Exporter.buildWorkbook(st, 2027, 1), v = workbookEvaluator(wb.Sheets);
  check("Sheets: every machine of the month, no stopped or later one", [used.every((k) => wb.Sheets["M-" + k]), !!wb.Sheets["M-" + stopped], !!wb.Sheets["M-" + late], !!wb.Sheets["New machines"]], [true, false, false, true]);
  let cells = 0, longest = 0;
  for (const name of wb.SheetNames) for (const [a, c] of Object.entries(wb.Sheets[name])) if (c && c.f) {
    const got = v(name, a); cells++; longest = Math.max(longest, c.f.length);
    const ok = isErr(got) ? false : typeof c.v === "number" ? Math.abs(Number(got) - c.v) < 1e-6 : String(typeof got === "symbol" ? "" : got) === String(c.v);
    if (!ok) check(`Excel ${name}!${a} = app`, String(isErr(got) ? got.code : typeof got === "symbol" ? "" : got), String(c.v)); else pass++;
  }
  check("Formulas were checked and fit in Excel", [cells > 800, longest < 8192], [true, true]);

  const file = XLSX.read(XLSX.write(wb, { type: "array", bookType: "xlsx" }), { type: "array", cellDates: true });
  const back = empty(); back.machines = clone(st.machines); Store.ensureShape(back);
  const p = Importer.parseWorkbook(file); Importer.applyImport(back, p, "replace");
  const total = (s) => Store.salary(s, 2027, 1).rows.map((r) => [r.operator, r.total]).sort();
  check("Export, then import: same pay, nothing left out", [total(back), p.unknown], [total(st), []]);
  const plain = empty(), q = Importer.parseWorkbook(file); // the machines are not in this app
  check("Import says which machines are missing", q.unknown.map((x) => x.no), used.filter((k) => !BASE.includes(k)));
  check("…and how many shifts they have", q.unknown.reduce((s, x) => s + x.shifts, 0), st.entries.filter((e) => !BASE.includes(e.machine)).length);
  // a file without the new machine keeps its shifts when the month is replaced
  const noNew = { SheetNames: file.SheetNames.filter((n) => BASE.some((k) => n === "M-" + k)), Sheets: file.Sheets };
  noNew.Sheets = Object.fromEntries(noNew.SheetNames.map((n) => [n, file.Sheets[n]]));
  Store.ensureShape(back); const before = back.entries.filter((e) => !BASE.includes(e.machine)).length;
  Importer.applyImport(back, Importer.parseWorkbook(noNew, { year: 2027, month: 1 }), "replace");
  check("Replace from a file without M-new keeps its shifts", back.entries.filter((e) => !BASE.includes(e.machine)).length, before);
  void plain;

  // the most machines allowed still fit
  Store.ensureShape(st); while (Engine.MACHINES.length < Engine.MAX_MACHINES) Store.addMachine(st, { no: Store.nextMachineNo(), like: 1, from: "2027-01" });
  const big = win.Exporter.buildWorkbook(st, 2027, 1); let max = 0;
  for (const n of big.SheetNames) for (const c of Object.values(big.Sheets[n])) if (c && c.f) max = Math.max(max, c.f.length);
  check("With the most machines every formula is under 8,192 characters", max < 8192, true);
}

// ---- F  more or fewer steps (owner, 2 Jan 2027): pay by hand-written rule = app = Excel
{
  const mk = (n) => Array.from({ length: n }, (_, i) => 300000 + i * 45000);
  for (const n of [1, 2, 5, 9, 12]) for (const like of SA ? [1] : [1, 10]) {
    const st = empty(), r = Store.ratesFor(st, 2027, 1), from = mk(n);
    if (SA) r.sa.steps = from.map((f, i) => ({ from: f, multi: 100 * (i + 1), sequence: 150 * (i + 1) }));
    else if (like === 10) r.special.m10.steps = from.map((f, i) => ({ from: f, amount: 400 + 50 * i }));
    else r.ranges = [{ from: 0, stitchExtra: 0, fixBonus: 0, shared: 600 }, ...from.map((f, i) => ({ from: f, stitchExtra: 100 * (i + 1), fixBonus: 110 * (i + 1), shared: 700 + 100 * i }))];
    Store.addMachine(st, { no: NEW, like, from: "2027-01", rates: r });
    Store.ensureShape(Object.assign(st, clone(st))); // as after saving and opening again
    const kept = Store.ownRates(st, NEW, "2027-01");
    check(`${n} steps are kept (like M-${like})`, (SA ? kept.sa.steps : like === 10 ? kept.special.m10.steps : kept.ranges.slice(1)).map((x) => x.from), from);
    const R = (x) => Math.floor(x + 0.5 + 1e-9);
    const want = (s, c) => { // 1 or 2 operators, Fixed (SA: Pallu Multi)
      let i = -1; from.forEach((f, k) => { if (s >= f) i = k; });
      const up = i < 0 ? 0 : Math.floor((s - from[i]) / 1000);
      if (SA) return R(((c === 1 ? 650 : 600) + (i < 0 ? 0 : 100 * (i + 1)) + up) / c);
      if (like === 10) return R(((i < 0 ? 400 : 400 + 50 * i) + up) / c);
      return c === 1 ? 650 + (i < 0 ? 0 : 110 * (i + 1)) + up : R(((i < 0 ? 600 : 700 + 100 * i) + up) / 2);
    };
    let day = 1;
    for (const s of [0, 299999, ...from.flatMap((f) => [f - 1, f, f + 44321]), 990000].slice(-31)) {
      for (const [shift, ops] of [["Day", ["RAMU"]], ["Night", ["SOMU", "KALU"]]]) {
        const e = { machine: NEW, date: Store.isoDate(2027, 1, day), shift, stitch: s, mode: "Fixed", ops, ...(SA ? { pallu: "Pallu", seq: "Multi" } : {}) };
        check(`${n} steps like M-${like}: ${s} × ${ops.length}`, Store.bonus(st, e).bonus, want(s, ops.length));
        Store.upsert(st, e);
      }
      day++;
    }
    const wb = win.Exporter.buildWorkbook(st, 2027, 1), v = workbookEvaluator(wb.Sheets);
    for (const [a, c] of Object.entries(wb.Sheets["M-" + NEW])) if (c && c.f) {
      check(`Excel formula under 8,192 characters (${n} steps)`, c.f.length < 8192, true);
      if (typeof c.v === "number") check(`Excel ${n} steps ${a}`, Number(v("M-" + NEW, a)), c.v);
    }
  }
}

// ---- E
{
  const st = empty();
  Store.addMachine(st, { no: NEW, name: "Tajima", like: SA ? 1 : 11, from: "2027-01" });
  Store.upsert(st, { machine: NEW, date: "2027-01-02", shift: "Day", stitch: 400000, ops: ["RAMU"], pallu: "C", mode: SA ? "Fixed" : "", seq: "" });
  const was = Store.salary(st, 2027, 1).totals.total;
  const r = Backup.read(clone(Backup.make(Engine.FIRM, st, null, {})));
  const back = empty(); check("Before restore the machine is unknown", Engine.MACHINES.includes(NEW), false);
  Store.ensureShape(Backup.fill(back, r.firms[Engine.FIRM], Store.uid));
  check("Backup and restore: machine and pay are back", [Store.findMachine(back, NEW).name, Store.salary(back, 2027, 1).totals.total], ["Tajima", was]);
  const older = clone(r.firms[Engine.FIRM]); delete older.machines; older.entries = [];
  check("An older backup has no added machines", Store.ensureShape(Backup.fill(back, older, Store.uid)).machines, []);
  check("Older saved data opens", Store.ensureShape({ month: 1, year: 2027, operators: [], entries: [] }).machines, []);
}
console.log(`${Engine.FIRM}: ${pass}/${pass + fail} machine checks pass${fail ? `, ${fail} FAIL` : ""}`);
process.exit(fail ? 1 : 0);
