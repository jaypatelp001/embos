// Backup file (owner, 29 Dec 2026: one file for both firms). Run: node tests/backup.test.js
const B = require("../js/backup.js");
let pass = 0, fail = 0;
const check = (name, got, want) => {
  if (JSON.stringify(got) === JSON.stringify(want)) pass++;
  else { fail++; console.log(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};
let n = 0; const uid = () => "u" + ++n;
const e = (id, machine, date, shift = "Day") => ({ id, machine, date, shift, ops: ["RAMU"], stitch: 500000 });
const st = { month: 6, year: 2026, operators: ["RAMU"], salary: { base: 650, unit: "day" }, rateHistory: [{ from: "2026-06" }], staff: { supervisors: [{ name: "A" }] }, attendance: { x: 1 }, extraPay: { y: 2 }, holidays: { "2026-06-10": { name: "H" } },
  advances: [{ id: "a", op: "RAMU", date: "2026-06-05", amount: 500 }], machines: [{ no: 15, name: "", like: 12, from: "2026-06", to: null, rates: [] }], entries: [e("1", 1, "2026-06-01"), e("2", 1, "2026-06-01", "Night")] };
const sa = { ...st, month: 11, operators: ["SOMU"], advances: [], entries: [e("9", 5, "2026-11-01")] };
const file = (x) => JSON.parse(JSON.stringify(x)); // through the real file format
const same = (a, b) => JSON.stringify({ ...a, month: 0, year: 0 }) === JSON.stringify({ ...b, month: 0, year: 0 });
const sorted = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1)));

const both = file(B.make("f1", st, sa, { lots: { lots: [1] } }, new Date("2026-12-29T00:00:00Z")));
const r = B.read(both);
check("Both firms are in the file, whichever is open", [Object.keys(r.firms), Object.keys(B.read(file(B.make("f2", sa, st, {}))).firms)], [["f1", "f2"], ["f1", "f2"]]);
check("Everything of each firm comes back", [same(sorted(B.fill({ month: 6, year: 2026 }, r.firms.f1, uid)), sorted(st)), same(sorted(B.fill({ month: 11, year: 2026 }, r.firms.f2, uid)), sorted(sa))], [true, true]);
check("The two firms do not mix", [r.firms.f1.operators, r.firms.f2.operators], [["RAMU"], ["SOMU"]]);
check("The other sections are in it", both.lots.lots, [1]);
check("An older EmbOS can still read it", [both.app, both.firm, both.data.entries.length], ["EmbOS", "f1", 2]);
check("Month on screen stays", B.fill({ month: 3, year: 2027, entries: [] }, r.firms.f1, uid).month, 3);
check("A firm never used is left out", Object.keys(B.read(file(B.make("f1", st, null, {}))).firms), ["f1"]);

const old = (firm) => file({ app: "EmbOS", format: 1, firm, data: B.make("f1", st, null, {}).data });
check("Old files: only their own firm", [Object.keys(B.read(old("f1")).firms), Object.keys(B.read(old("f2")).firms), Object.keys(B.read({ ...old("f1"), firm: undefined, app: "StitchSync" }).firms)], [["f1"], ["f2"], ["f1"]]);
const bad = file(both); bad.firms.f2.entries.push({ ...bad.firms.f2.entries[0] });
check("One damaged firm refuses the whole file", [B.read(bad).ok, /same shift appears twice/.test(B.read(bad).error)], [false, true]);
const half = file(both); delete half.firms.f1.entries[0].ops;
check("An entry that is not complete is refused", B.read(half).ok, false);
check("Other files refused", [null, 5, {}, { app: "X", data: st }, { app: "EmbOS" }, { app: "EmbOS", firms: {} }, { app: "EmbOS", firms: { f1: { entries: 1 } } }].map((x) => B.read(x).ok), Array(7).fill(false));
const noId = B.fill({}, { operators: [], entries: [{ ...e("", 1, "2026-06-01"), id: undefined }], advances: [{ op: "A", date: "2026-06-01", amount: 5 }, { op: "A", date: "x", amount: 5 }] }, uid);
check("Missing ids are made, bad upaad left out, missing lists empty", [!!noId.entries[0].id, noId.advances.length, noId.holidays, "salary" in noId], [true, 1, {}, false]);

console.log(`${pass}/${pass + fail} backup checks pass${fail ? `, ${fail} FAIL` : ""}`);
process.exit(fail ? 1 : 0);
