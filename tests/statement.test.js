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

console.log(`${pass}/${pass + fail} statement checks pass${fail ? `, ${fail} FAIL` : ""}`);
process.exit(fail ? 1 : 0);
