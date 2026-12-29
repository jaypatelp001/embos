// Statements (owner, 26 Dec 2026). Run: node tests/statement.test.js
const XLSX = require("../js/vendor/xlsx.full.min.js");
const S = require("../js/statement.js");

let pass = 0, fail = 0;
const check = (name, got, want) => {
  if (JSON.stringify(got) === JSON.stringify(want)) pass++;
  else { fail++; console.log(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};

// A small book laid out like the real one: Deposit A–G, Withdraw J–O, opening first, SUM total, balance line.
const sheet = (opening, dep, wd) => {
  const ws = XLSX.utils.aoa_to_sheet([
    ["SHIV ART", "", "", "", "", "", "", "", "", "SHIV ART"], ["DEPOSIT", "", "", "", "", "", "", "", "", "WITHDRAW"],
    ["AMOUNT", "PARTICULAR", "BILL NO", "C.NO", "B.N", "DATE", "NOTE", "", "", "AMOUNT", "PARTICULAR", "BILL NO", "C.NO", "DATE", "NOTE"],
    [opening, "OPENING"],
  ]);
  dep.forEach((r, i) => XLSX.utils.sheet_add_aoa(ws, [r], { origin: { r: 4 + i, c: 0 } }));
  wd.forEach((r, i) => XLSX.utils.sheet_add_aoa(ws, [r], { origin: { r: 3 + i, c: 9 } }));
  ws["A9"] = { t: "n", v: 999999, f: "SUM(A4:A8)" };
  XLSX.utils.sheet_add_aoa(ws, [["", "BALANCE", 12345]], { origin: "A10" });
  return ws;
};
const wb = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(wb, sheet(1000, [[500, "vrati art", 137, 3233, "HDFC", "26/04/26"], [250.5, "ROMSHAY", "4*10", "NEFT", "ICICI", "25-Apr-26"]], [[300, "VIPUL", "INTREST", "NEFT", "03/04/26"]]), "APRIL-26");
XLSX.utils.book_append_sheet(wb, sheet(1450.5, [[100, "VRATI ART", "", "", "", "01/05/26"]], [[2000, "VEER FASHION", "", "NEFT", "13/05/26", "loan"]]), "MAY-26");

const p = S.parseBook(wb, XLSX, "statement.xlsx");
check("Company from the sheet title, months from sheet names", [p.co, p.months], ["SA", ["2026-04", "2026-05"]]);
check("Lines and openings (total and balance lines left out)", [p.rows.length, p.openings], [5, { "2026-04": 1000, "2026-05": 1450.5 }]);
check("A deposit line", p.rows[0], { month: "2026-04", side: "dep", amount: 500, party: "VRATI ART", bill: "137", cno: "3233", bank: "HDFC", date: "2026-04-26", note: "" });

const d = S.empty();
S.applyBook(d, p, "SA", "a.xlsx");
const a = S.monthSheet(d, "SA", "2026-04"), m = S.monthSheet(d, "SA", "2026-05");
check("April: opening, in, out, closing", [a.opening, a.in, a.out, a.closing], [1000, 750.5, 300, 1450.5]);
check("May carries April's closing", [m.opening, m.closing, m.book, S.balance(d, "SA")], [1450.5, -449.5, null, -449.5]);
check("Lines in date order", a.dep.map((x) => x.date), ["2026-04-25", "2026-04-26"]);
S.applyBook(d, p, "SA", "a.xlsx");
check("Import again replaces, no double", d.rows.length, 5);

const r = S.saveRow(d, { co: "SA", side: "dep", amount: "1,000", party: "new party", date: "2026-05-20" });
check("Typed line: saved in capitals, month from its date", [r.ok, r.row.party, r.row.month, r.row.amount], [true, "NEW PARTY", "2026-05", 1000]);
check("Refused: no amount, no particular, no date", [S.saveRow(d, { co: "SA", amount: "", party: "X", date: "2026-05-01" }).field, S.saveRow(d, { co: "SA", amount: 5, party: "", date: "2026-05-01" }).field, S.saveRow(d, { co: "SA", amount: 5, party: "X" }).field], ["amount", "party", "date"]);
S.saveRow(d, { co: "SA", side: "dep", amount: 1000, party: "NEW PARTY 2", date: "2026-05-20" }, r.row.id);
check("Change a line keeps its id", [d.rows.length, d.rows.find((x) => x.id === r.row.id).party], [6, "NEW PARTY 2"]);
S.applyBook(d, p, "SA", "a.xlsx");
check("Typed lines stay after an import", [d.rows.length, S.doubles(d, { rows: [{ side: "dep", amount: 1000, date: "2026-05-20" }] }, "SA")], [6, 1]);
S.saveRow(d, { co: "SA", side: "dep", amount: 10, party: "LATE", date: "2026-04-28" });
check("Excel opening that no longer matches the carried one is reported", [S.monthSheet(d, "SA", "2026-05").opening, S.monthSheet(d, "SA", "2026-05").book], [1460.5, 1450.5]);

const y = S.year(d, "", 2026);
check("Dashboard: totals, balance, biggest party in", [y.in, y.out, y.balance, y.from[0].party], [1860.5, 2300, 560.5, "NEW PARTY 2"]);
check("Dashboard: opening + deposit - withdraw = balance", [y.opening, y.closing], [1000, 560.5]);
check("Dashboard: a year with no lines opens with the balance before it", [S.year(d, "SA", 2027).opening, S.year(d, "SA", 2025).opening], [560.5, 0]);
check("Dashboard: month lines", y.months.map((x) => [x.month, x.closing]), [["2026-04", 1460.5], ["2026-05", 560.5]]);
const mem = { v: {}, getItem(k) { return this.v[k] ?? null; }, setItem(k, x) { this.v[k] = String(x); } };
S.save(d, mem);
check("Saved and loaded", [S.load(mem).rows.length, S.load(mem).openings], [d.rows.length, d.openings]);
check("Remove a line", [S.removeRow(d, r.row.id), d.rows.length], [true, 6]);

// Outstanding (owner, 27 Dec 2026): bills of Jobwork less what the deposits paid
{
  const J = require("../js/jobwork.js"), j = J.empty();
  const line = (bill, amount, date, party = "VRATI ART", co = "SA") => { const r = J.saveLine(j, { co, date, party, dno: "101", product: "SAREE", bill, work: 1, rate: amount, costs: [] }); if (!r.ok) throw new Error(r.error); };
  line("135", 40000, "2026-04-10"); line("136", 60000, "2026-04-20"); line("137", 30000, "2026-05-05"); line("137", 20000, "2026-05-05"); line("138", 30000, "2026-05-20"); line("139", 20000, "2026-06-01"); line("135", 999, "2026-04-10", "VRATI ART", "ST");
  const o = S.empty(), L = j.lines;
  const dep = (amount, bill, date, party = "VRATI ART") => S.saveRow(o, { co: "SA", side: "dep", amount, party, bill, date }).row.id;
  const see = () => S.outstanding(o, J, L), due = () => see().bills.filter((b) => b.co === "SA" && b.due > 0).map((b) => [b.no, b.due]), of = (id) => see().deps.find((x) => x.row.id === id);
  check("Two lines of one bill are one bill; another company's 135 is its own", see().bills.map((b) => [b.co, b.no, b.amount]), [["SA", "135", 40000], ["ST", "135", 999], ["SA", "136", 60000], ["SA", "137", 50000], ["SA", "138", 30000], ["SA", "139", 20000]]);
  const a1 = dep(40000, "135", "2026-05-01"), a2 = dep(60000, "136", "2026-05-02");
  check("Nothing is paid until it is ticked", due().length, 5);
  check("Exact ones ticked together", S.matchExact(o, J, L), 2);
  check("Owner's example: 5 bills, 2 paid, 3 remain with amounts", due(), [["137", 50000], ["138", 30000], ["139", 20000]]);
  const a3 = dep(95000, "137*139", "2026-06-10");
  check("137*139 suggests bills 137 to 139, not exact", [of(a3).suggest.length, of(a3).exact], [3, false]);
  S.setMatch(o, J, L, a3, of(a3).suggest, false);
  check("Paid less, part paid: the rest stays on the newest bill", [due(), of(a3).free], [[["139", 5000]], 0]);
  S.setMatch(o, J, L, a3, see().bills.filter((b) => b.co === "SA").map((b) => b.key), true);
  check("Paid less, closed: nothing remains, 5,000 is discount", [due(), see().bills.reduce((n, b) => n + b.less, 0)], [[], 5000]);
  S.setMatch(o, J, L, a3, [], false);
  check("Ticks taken off: the bills are open again", due().length, 3);
  const k138 = see().bills.find((b) => b.no === "138").key;
  S.setHand(o, J, L, k138, true); check("Marked paid by hand", due().map((x) => x[0]), ["137", "139"]);
  S.setHand(o, J, L, k138, false); check("Taken back", due().length, 3);
  S.setMatch(o, J, L, a3, [k138], false);
  check("More money than the bill: the rest of the deposit is free", of(a3).free, 65000);
  check("Deposit made smaller than its bills: unticked", [S.saveRow(o, { co: "SA", side: "dep", amount: 100, party: "VRATI ART", date: "2026-06-10" }, a3).unticked, due().length], [true, 3]);
  S.removeRow(o, a2); check("Deposit deleted: its bill is open again", due().map((x) => x[0]), ["136", "137", "138", "139"]);
  const od = S.saveOld(o, J, L, { co: "SA", party: "Vrati Art", bill: "88", date: "2026-02-10", amount: "12,000" });
  check("Old bill comes first", [od.ok, due()[0]], [true, ["88", 12000]]);
  check("Same bill twice refused, last year's same number allowed", [S.saveOld(o, J, L, { co: "SA", party: "VRATI ART", bill: "137", date: "2026-05-05", amount: 1 }).field, S.saveOld(o, J, L, { co: "SA", party: "VRATI ART", bill: "137", date: "2026-01-05", amount: 1 }).ok], ["bill", true]);
  const own = dep(5000, "", "2026-06-11", "SHIV TRENDS"), other = dep(20000, "", "2026-06-12", "VRATI A.");
  check("Money from our own company is not a bill payment", [of(own).skip, of(other).skip], [true, false]);
  S.setMatch(o, J, L, other, [see().bills.find((b) => b.no === "139").key], false);
  check("A name ticked once is known the next time", (() => { const n = dep(30000, "138", "2026-06-13", "VRATI A."); return [of(n).suggest.length, of(n).exact]; })(), [1, true]);
  const text0 = JSON.stringify(o); check("Saved and loaded with all ticks", JSON.stringify(S.ensureShape(JSON.parse(text0))), text0);
  check("Older data without these fields loads", (({ pays, hand, skip, old }) => [pays, hand, skip, old])(S.ensureShape({ rows: [] })), [{}, {}, {}, []]);
  { // one deposit paid 137; Undo opens it and the app does not match it by itself again
    const u = S.empty(); S.saveRow(u, { co: "SA", side: "dep", amount: 50000, party: "VRATI ART", bill: "137", date: "2026-06-01" });
    S.saveRow(u, { co: "SA", side: "dep", amount: 30000, party: "VRATI ART", bill: "", date: "2026-06-02" });
    const n = S.matchExact(u, J, L), b = () => S.outstanding(u, J, L).bills.find((x) => x.no === "137" && x.co === "SA"), was = b().due;
    S.unpay(u, b().key);
    check("Matched by itself only with a bill number; Undo stays undone", [n, was, S.matchExact(u, J, L), b().due], [1, 0, 0, 50000]);
  }
  { // the mark in Jobwork (owner, 29 Dec 2026)
    const m = S.empty(), at = (no, co = "SA") => S.billStatus(m, J, L)(L.find((l) => l.bill === no && l.co === co));
    const pay = (amount, bill) => S.saveRow(m, { co: "SA", side: "dep", amount, party: "VRATI ART", bill, date: "2026-06-01" }).row.id;
    check("Mark: pending before any payment", at("137"), "pending");
    const id = pay(50000, "137"), t0 = JSON.stringify(m);
    check("Mark: paid by a deposit that fits, both lines of the bill, another company's bill not", [L.filter((l) => l.bill === "137").map(S.billStatus(m, J, L)), at("135", "ST")], [["paid", "paid"], "pending"]);
    check("Mark: only read, nothing written", JSON.stringify(m), t0);
    S.matchExact(m, J, L); S.unpay(m, S.outstanding(m, J, L).bills.find((b) => b.no === "137" && b.co === "SA").key);
    check("Mark: Undo in Outstanding makes it pending", at("137"), "pending");
    const p2 = pay(10000, ""); S.setMatch(m, J, L, p2, [S.outstanding(m, J, L).bills.find((b) => b.no === "138").key], false);
    check("Mark: part paid", at("138"), "part");
    S.setHand(m, J, L, S.outstanding(m, J, L).bills.find((b) => b.no === "139").key, true);
    check("Mark: marked paid by hand", at("139"), "paid");
    check("Mark: a line without an amount has none", S.billStatus(m, J, L)({ co: "SA", month: "2026-06", date: "", party: "VRATI ART", bill: "999", eb: "", work: 0, rate: 0 }), "");
    const q = S.empty(); for (const n of [1, 2]) S.saveRow(q, { co: "SA", side: "dep", amount: 40000, party: "VRATI ART", bill: "135", date: "2026-05-0" + n });
    check("Two deposits for one bill: only the first is matched", [S.matchExact(q, J, L), Object.keys(q.pays).length], [1, 1]);
  }
  // import again keeps ticks
  const e = S.empty(); S.applyBook(e, p, "SA", "a.xlsx");
  const id = e.rows.find((x) => x.amount === 500).id; line("137", 500, "2026-04-26", "VRATI ART", "SA");
  S.setMatch(e, J, L, id, S.outstanding(e, J, L).bills.filter((b) => b.no === "138").map((b) => b.key), false);
  const fixed = { ...p, rows: p.rows.map((x) => (x.amount === 500 ? { ...x, bill: "138" } : x)) };
  check("Import again: a corrected line keeps its ticked bill", [S.applyBook(e, fixed, "SA", "a.xlsx").unticked, !!e.pays[id], e.rows.find((x) => x.id === id).bill], [0, true, "138"]);
  check("Import without that line: told so, tick removed", [S.applyBook(e, { ...p, rows: p.rows.filter((x) => x.amount !== 500) }, "SA", "a.xlsx").unticked, Object.keys(e.pays).length], [1, 0]);
}

console.log(`${pass}/${pass + fail} statement checks pass${fail ? `, ${fail} FAIL` : ""}`);
process.exit(fail ? 1 : 0);
