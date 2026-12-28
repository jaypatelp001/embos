/**
 * Jobwork bills tests — run: node tests/jobwork.test.js
 *  A. Real Jobwork books (if present in Downloads/vihar): every month's money = the Excel.
 *  B. Names, rates, checks, add / change / delete, bill numbers.
 *  C. Totals, month sheet, year page (sale and purchase).
 */
"use strict";
const fs = require("fs");
const path = require("path");
const XLSX = require("../js/vendor/xlsx.full.min.js");
const J = require("../js/jobwork.js");

const sections = [];
let cur;
const section = (name) => { cur = { name, pass: 0, fail: 0, samples: [] }; sections.push(cur); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function check(label, got, want) {
  if (same(got, want)) cur.pass++;
  else { cur.fail++; if (cur.samples.length < 8) cur.samples.push(`${label}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); }
}

section("A. Real Jobwork books: each month's money = the Excel");
{
  const dir = ["C:/Users/jay/Downloads/vihar", path.join(__dirname, "fixtures/jobwork")].find((f) => fs.existsSync(f));
  const files = dir ? fs.readdirSync(dir).filter((f) => /Jobwork.*\.xlsx$/i.test(f)) : [];
  if (files.length < 5) check("Jobwork books present (skipped)", true, true);
  else {
    const d = J.empty(), rows = {};
    for (const f of files) {
      const co = J.coFromFile(f);
      const p = J.parseBook(XLSX.read(fs.readFileSync(path.join(dir, f)), { type: "buffer", cellFormula: true }), XLSX, co);
      check(`${f} read`, p.ok, true);
      if (p.ok) { J.applyBook(d, p, f); rows[co] = p.lines.length; }
    }
    check("Bill lines per book (1,253 in all)", rows, { MC: 440, SA: 176, SI: 251, ST: 311, VF: 75 });
    const m = (co, ym) => J.monthSheet(d, co, ym).total;
    // section 6 of JOBWORK_EXCEL_ANALYSIS.md (Excel sums of the Amount columns)
    check("ST Apr: sale, saroski", [m("ST", "2026-04").sale, m("ST", "2026-04").byKind.saroski.amount], [2956670, 889705]);
    check("ST Aug: work, sale, saroski", [m("ST", "2026-08").work, m("ST", "2026-08").sale, m("ST", "2026-08").byKind.saroski.amount], [2916, 5456490, 1756155]);
    check("ST Nov", [m("ST", "2026-11").sale, m("ST", "2026-11").byKind.saroski.amount], [1075300, 282300]);
    check("SI Oct", [m("SI", "2026-10").sale, m("SI", "2026-10").byKind.saroski.amount], [4048390, 1378555]);
    check("SI Jun: the Excel's typed 10% discounts kept", m("SI", "2026-06").sale, 909212.5);
    check("SA Apr: fitting ₹17,205", [m("SA", "2026-04").sale, m("SA", "2026-04").byKind.fitting.amount], [2447805, 17205]);
    check("SA May / Jun: no costs", [m("SA", "2026-05").cost, m("SA", "2026-06").cost], [0, 0]);
    check("MC Apr: sale, job, cut, stone", [m("MC", "2026-04").sale, m("MC", "2026-04").byKind.job.amount, m("MC", "2026-04").byKind.cutwork.amount, m("MC", "2026-04").byKind.stone.amount], [1754240, 1154873, 42595.5, 179915]);
    check("MC Sep: job work with typed lump sums = ₹35,55,806", [m("MC", "2026-09").sale, m("MC", "2026-09").byKind.job.amount, m("MC", "2026-09").byKind.stone.amount], [6436285, 3555806, 1762160]);
    check("MC Oct", [m("MC", "2026-10").sale, m("MC", "2026-10").byKind.job.amount, m("MC", "2026-10").byKind.cutwork.amount, m("MC", "2026-10").byKind.stone.amount], [7084680, 3976223, 164096, 1951660]);
    const vf = (ms) => ms.reduce((t, ym) => { const x = m("VF", ym); return [t[0] + x.sale, t[1] + x.byKind.job.amount, t[2] + x.byKind.cutwork.amount, t[3] + x.byKind.stone.amount]; }, [0, 0, 0, 0]);
    check("VF Apr–Sep (one sheet, months from the dates)", vf(["2026-04", "2026-05", "2026-06", "2026-07", "2026-08", "2026-09"]), [4404370, 2514888, 86385, 1061035]);
    check("VF Oct–Nov", vf(["2026-10", "2026-11"]).map((n) => Math.round(n)), [1452280, 785535, 33810, 386708]);
    const rate = d.lines.find((l) => l.co === "MC" && l.month === "2026-07" && l.rateText);
    check("A rate typed as parts is kept (MC Jul 350 + 725)", rate && [rate.rate, rate.rateText], [1075, "350 + 725"]);
    const kp = d.lines.find((l) => l.costs.some((c) => c.kind === "cutwork" && c.worker === "KALPESH" && c.paid));
    check("'Kalpesh pa' → KALPESH, paid", !!kp, true);
    check("'(ST)' party suffix → from", d.lines.some((l) => l.co === "ST" && l.from === "MC" && l.party === "LACCHU FASHION"), true);
    // a book read again replaces its lines, never doubles them
    const before = d.lines.length;
    const f = files.find((x) => /^ST/i.test(x));
    const again = J.applyBook(d, J.parseBook(XLSX.read(fs.readFileSync(path.join(dir, f)), { type: "buffer", cellFormula: true }), XLSX, "ST"), f);
    check("Same book again: replaced, not added", [d.lines.length, again.replaced], [before, 311]);
  }
}

section("B. Names, rates, checks, add / change / delete");
{
  check("Party suffix", J.splitParty("Rachit Fashion(ST)"), { party: "RACHIT FASHION", from: "ST" });
  check("Party spellings folded", [J.splitParty("Indian Embrodery").party, J.splitParty("Rachit Fashion Private Limited").party], ["INDIAN EMBROIDERY", "RACHIT FASHION PVT LTD"]);
  check("Worker 'paid' and '(Cloth)'", [J.splitWorker("Jaypal paid"), J.splitWorker("MANSI (Cloth)"), J.splitWorker("CUT KALPESH"), J.splitWorker("-")],
    [{ worker: "JAYPAL", paid: true, note: "" }, { worker: "MANSI", paid: false, note: "Cloth" }, { worker: "KALPESH", paid: false, note: "" }, { worker: "", paid: false, note: "" }]);
  check("Rates", [J.parseRate("350+725"), J.parseRate("10.5"), J.parseRate(""), J.parseRate("abc")], [{ rate: 1075, rateText: "350 + 725" }, { rate: 10.5, rateText: "" }, { rate: 0, rateText: "" }, null]);
  check("Sheet months", ["APRIL-26", "June-26", "SEP-26", "April-26 TO SEP-26"].map(J.sheetMonth), ["2026-04", "2026-06", "2026-09", ""]);
  check("Company from file name", ["MC Jobwork 26-27.xlsx", "st jobwork.xlsx", "book.xlsx"].map(J.coFromFile), ["MC", "ST", ""]);

  const d = J.empty();
  const base = { co: "MC", date: "2026-12-05", party: "Vrati Art", dno: "3034", product: "Saree (Job)", bill: "", plain: "0", short: "3", work: "73", rate: "1880",
    costs: [{ kind: "job", worker: "Khodal", challan: "8", rate: "1180" }, { kind: "cutwork", worker: "Nitin", rate: "50" }, { kind: "stone", worker: "", rate: "" }] };
  const err = (o) => J.checkLine({ ...base, ...o }).error;
  check("No company", err({ co: "" }), "Choose the company that bills: ST, SI, SA, MC or VF.");
  check("No date", err({ date: "" }), "Delivery date: type day, month, year, like 281226.");
  check("No party", err({ party: " " }), "Type the party name.");
  check("No design", err({ dno: "" }), "Type the design number.");
  check("Pieces must be whole", err({ work: "7.5" }), "Work: whole pieces only, like 56.");
  check("No pieces at all", err({ work: "", short: "", plain: "" }), "Type the pieces: Work (billed), Plain or Short.");
  check("Bad rate", err({ rate: "12a" }), "Rate: a number like 1880, or parts like 350+725.");
  check("No rate", err({ rate: "" }), "Type the rate for each worked piece.");
  check("Cost with a rate but no worker", err({ costs: [{ kind: "job", worker: "", rate: "900" }] }), "Job work: type who did the work.");
  const r = J.saveLine(d, base);
  check("Saved: empty stone row left out, cost work = sale work", [r.ok, r.line.costs.length, r.line.costs.map((c) => [c.kind, c.worker, c.work, c.short])], [true, 2, [["job", "KHODAL", 73, 3], ["cutwork", "NITIN", 73, 3]]]);
  check("Money: sale 1,37,240 · purchase 86,140 + 3,650", [J.saleAmt(r.line), J.costsAmt(r.line)], [137240, 89790]);
  check("Month from the date, upper-case names", [r.line.month, r.line.party, r.line.product], ["2026-12", "VRATI ART", "SAREE (JOB)"]);
  const typed = J.saveLine(d, { ...base, amount: "120000" });
  check("Typed amount (discount) used for the sale", J.saleAmt(typed.line), 120000);
  check("Typed amount equal to work × rate is not kept", "amt" in J.saveLine(d, { ...base, amount: "137240" }).line, false);
  const ch = J.saveLine(d, { ...base, id: r.line.id, work: "70", rate: "350+725" });
  check("Changed: same id, rate parts kept", [ch.line.id, ch.line.rate, ch.line.rateText, d.lines.length], [r.line.id, 1075, "350 + 725", 3]);
  check("Delete", [J.removeLine(d, typed.line.id), d.lines.length], [true, 2]);

  const b = J.empty();
  J.saveLine(b, { ...base, co: "ST", bill: "41" });
  J.saveLine(b, { ...base, co: "ST", bill: "7-A" });
  J.saveLine(b, { ...base, co: "SI", bill: "90" });
  J.saveLine(b, { ...base, co: "ST", date: "2026-03-20", bill: "300" }); // last financial year
  check("Next bill number per company and year", [J.nextBill(b, "ST", "2026-12-10"), J.nextBill(b, "SI", "2026-12-10"), J.nextBill(b, "VF", "2026-12-10")], ["42", "91", "1"]);
  check("Financial year", [J.fyOf("2026-04"), J.fyOf("2027-03"), J.fyOf("x")], [2026, 2026, 0]);
  check("Shape survives a reload", J.ensureShape(JSON.parse(JSON.stringify(d))).lines.map((l) => [l.id, J.saleAmt(l), J.costsAmt(l)]), d.lines.map((l) => [l.id, J.saleAmt(l), J.costsAmt(l)]));
}

section("C. Totals, month sheet, year page (owner, 25 Dec 2026: sale and purchase only)");
{
  const d = J.empty();
  const add = (o) => J.saveLine(d, { co: "MC", date: "2026-11-03", party: "A", dno: "1", work: "10", rate: "100", costs: [{ kind: "job", worker: "GOPAL", rate: "60" }, { kind: "stone", worker: "MANSI", rate: "10" }], ...o }).line;
  add({});
  add({ party: "B", work: "20" });
  add({ co: "ST", party: "A", costs: [{ kind: "saroski", worker: "MANSI", rate: "20" }] });
  add({ date: "2026-10-30", party: "A" });
  const ms = J.monthSheet(d, "MC", "2026-11");
  check("MC Nov totals", [ms.total.lines, ms.total.work, ms.total.sale, ms.total.byKind.job.amount, ms.total.byKind.stone.amount, ms.total.cost], [2, 30, 3000, 1800, 300, 2100]);
  check("Parties, biggest sale first", ms.parties.map((p) => [p.party, p.sale, p.cost]), [["B", 2000, 1400], ["A", 1000, 700]]);
  check("All companies of the month", J.monthSheet(d, "", "2026-11").companies.map((c) => [c.co, c.sale]), [["ST", 1000], ["MC", 3000]]);
  check("No margin, no workers to pay", ["margin" in J.totals(d.lines), typeof J.margin, typeof J.workers, typeof J.setPaid], [false, "undefined", "undefined", "undefined"]);
  check("Filter by search, company, month", [J.filter(d, { q: "gopal" }).length, J.filter(d, { co: "ST" }).length, J.filter(d, { month: "2026-10" }).length], [3, 1, 1]);
  check("Months, newest first", J.months(d), ["2026-11", "2026-10"]);
  check("Names", [J.names(d, "party"), J.names(d, "worker", "stone")], [["A", "B"], ["MANSI"]]);
  add({ date: "2026-03-15", party: "C" }); // last financial year (2025–26)
  check("Financial years, newest first", J.years(d), [2026, 2025]);
  const y = J.yearSheet(d, "", 2026, "");
  check("Year 2026–27, all companies: sale and purchase", [y.total.lines, y.total.sale, y.total.cost], [4, 5000, 3000]);
  check("Year: one row per month, oldest first", y.months.map((m) => [m.month, m.sale, m.cost]), [["2026-10", 1000, 700], ["2026-11", 4000, 2300]]);
  check("Year: by company and by party", [y.companies.map((c) => [c.co, c.sale]), y.parties.map((p) => [p.party, p.sale])], [[["ST", 1000], ["MC", 4000]], [["A", 3000], ["B", 2000]]]);
  const ym = J.yearSheet(d, "MC", 2026, "2026-11");
  check("Year filtered to MC and one month = that month", [ym.total.sale, ym.total.cost, ym.months.length], [3000, 2100, 2]);
  check("Last year apart", [J.yearSheet(d, "", 2025, "").total.sale], [1000]);
  // Dashboard filters (owner, 25 Dec 2026): party = its bills; kind / jobworker = only that purchase, sale of those bills
  const yt = (f) => { const x = J.yearSheet(d, "", 2026, "", f).total; return [x.lines, x.sale, x.cost]; };
  check("Filter party A", yt({ party: "a" }), [3, 3000, 1600]);
  check("Filter work Stone: only stone purchase", yt({ kind: "stone" }), [3, 4000, 400]);
  check("Filter jobworker MANSI: stone + saroski given to her", [yt({ worker: "Mansi" }), J.yearSheet(d, "", 2026, "", { worker: "MANSI" }).total.byKind.saroski.amount], [[4, 5000, 600], 200]);
  check("Jobworker and work together", [yt({ worker: "GOPAL", kind: "stone" }), yt({ worker: "GOPAL", kind: "job", party: "B" })], [[0, 0, 0], [1, 2000, 1200]]);
  check("Unknown kind is ignored", yt({ kind: "xyz" }), yt({}));
  check("Jobworkers ranked by purchase", J.yearSheet(d, "", 2026, "").workers.map((x) => [x.worker, x.amount, x.kinds]), [["GOPAL", 2400, ["job"]], ["MANSI", 600, ["stone", "saroski"]]]);
  check("Party ledger lines: oldest first, every firm", J.yearSheet(d, "", 2026, "", { party: "A" }).lines.map((l) => [l.co, l.date]), [["MC", "2026-10-30"], ["MC", "2026-11-03"], ["ST", "2026-11-03"]]);
  check("Months follow the filter", J.yearSheet(d, "", 2026, "", { party: "B" }).months.map((m) => [m.month, m.sale]), [["2026-11", 2000]]);
  check("Filter choices of a year and company", J.yearChoices(d, "MC", 2026), { parties: ["A", "B"], workers: ["GOPAL", "MANSI"], kinds: ["job", "stone"] });
  {
    // Lot update Rate (owner, 25 Dec 2026): party + design, latest bill, names written differently in the two books
    const r = J.empty();
    const bill = (o) => J.saveLine(r, { co: "MC", work: "10", ...o });
    bill({ date: "2026-06-01", party: "Romshay Fabrics", dno: "2945", rate: "1920" });
    bill({ date: "2026-08-01", party: "Romshay Fabrics", dno: "2945", rate: "1985" });
    bill({ co: "ST", date: "2026-09-01", party: "Romshay Fabrics", dno: "2945", rate: "2000" });
    bill({ date: "2026-09-02", party: "Rachit Fashion Pvt Ltd", dno: "100", rate: "350+150" });
    bill({ date: "2026-09-01", party: "Shree Goraji", dno: "7", rate: "50" });
    bill({ date: "2026-09-01", party: "Shree Ram", dno: "7", rate: "60" });
    const f = J.rateIndex(r), pick = (x) => x && [x.rate, x.co, x.rates];
    check("Rate: short lot name, the company that did the work wins", pick(f("ROMSHAY", "2945", "MAA CHEHAR")), [1985, "MC", [1920, 1985, 2000]]);
    check("Rate: no company = the latest bill of any company", pick(f("Romshay Fabrics", "2945", "")), [2000, "ST", [1920, 1985, 2000]]);
    check("Rate: PVT LTD ignored, rate parts kept", [f("RACHIT FASHION", "100", "").rate, f("RACHIT FASHION", "100", "").rateText], [500, "350 + 150"]);
    check("Rate: unclear party or unknown design = none", [f("SHREE", "7", ""), f("ROMSHAY", "9999", ""), f("", "2945", "")], [null, null, null]);
    check("Rate: full name of one of two similar parties", f("SHREE GORAJI FASHIONS", "7", "").rate, 50);
    // Lot name → Jobwork name list (owner, 25 Dec 2026: match only, lot names kept)
    bill({ date: "2026-09-03", party: "Aabhar Vastram", dno: "3014", rate: "1200" });
    bill({ date: "2026-09-03", party: "Lacchu", dno: "8031", rate: "900" });
    bill({ date: "2026-09-04", party: "Lacchu Fashion", dno: "8031", rate: "1065" });
    const g = J.rateIndex(r);
    check("Rate: ABHAR (lot spelling) finds AABHAR VASTRAM", [g("ABHAR", "3014", "").rate, g("ABHAR", "3014", "").party], [1200, "AABHAR VASTRAM"]);
    check("Rate: LACCHU finds LACCHU FASHION", g("LACCHU", "8031", "").rate, 1065);
  }
}

section("D. Sheet view: one cell at a time, like the Jobwork books (owner, 22 Dec 2026)");
{
  const d = J.empty();
  const l = J.addRow(d, "MC", "2026-11");
  check("Add row: empty row in the sheet month", [l.co, l.month, l.party, l.work, l.costs.length], ["MC", "2026-11", "", 0, 0]);
  check("Bad company or month: no row", [J.addRow(d, "XX", "2026-11"), J.addRow(d, "MC", "2026-13")], [null, null]);
  const set = (f, v) => J.setCell(d, l.id, f, v);
  const row = () => d.lines.find((x) => x.id === l.id);
  check("Party with (ST) suffix", [set("party", "Lacchu Fashion (ST)").ok, row().party, row().from], [true, "LACCHU FASHION", "ST"]);
  check("Date: day only = the sheet month", [set("date", "5").ok, row().date], [true, "2026-11-05"]);
  check("Date: day-month-year", [set("date", "07/11/26").ok, row().date], [true, "2026-11-07"]);
  check("Date: wrong day refused", set("date", "31-2").ok, false);
  check("Date: empty clears it", [set("date", "").ok, row().date], [true, ""]);
  set("work", "56"); set("rate", "350+725");
  check("Rate typed as parts", [row().rate, row().rateText, J.saleAmt(row())], [1075, "350 + 725", 60200]);
  check("Pieces: whole numbers only", [set("work", "5.5").ok, set("plain", "-1").ok, row().work], [false, false, 56]);
  check("Cost block made by its first cell, pieces copied from the sale", [set("job.worker", "gopal").ok, row().costs.map((c) => [c.kind, c.worker, c.work])], [true, [["job", "GOPAL", 56]]]);
  set("job.rate", "600"); set("stone.worker", "MANSI"); set("stone.rate", "300"); set("stone.work", "50");
  check("Cost amounts", [J.costsAmt(row())], [600 * 56 + 300 * 50]);
  set("work", "60");
  check("Sale work changes: copied cost work follows, a typed different one stays", row().costs.map((c) => [c.kind, c.work]), [["job", 60], ["stone", 50]]);
  check("Worker 'paid' word marks it paid", [set("job.worker", "Gopal paid").ok, row().costs[0].worker, row().costs[0].paid], [true, "GOPAL", true]);
  check("Copied cell cannot be typed", [set("amount", "5").ok, set("job.party", "X").ok], [false, false]);
  set("stone.worker", ""); set("stone.rate", "");
  check("Cost block emptied: removed", row().costs.map((c) => c.kind), ["job"]);
  check("Empty value on a missing cost block: nothing made", [set("cutwork.challan", "").ok, row().costs.length], [true, 1]);
  check("Cell text for the editor", [J.cellText(row(), "party"), J.cellText(row(), "rate"), J.cellText(row(), "job.rate"), J.cellText(row(), "cutwork.worker")], ["LACCHU FASHION (ST)", "350+725", "600", ""]);
  check("Typed Excel amount is dropped when work or rate changes", (() => { const x = J.addRow(d, "ST", "2026-11"); J.setCell(d, x.id, "work", "10"); J.setCell(d, x.id, "rate", "100"); d.lines.find((y) => y.id === x.id).amt = 900; J.setCell(d, x.id, "rate", "110"); return d.lines.find((y) => y.id === x.id).amt; })(), undefined);
  const l2 = J.addRow(d, "MC", "2026-11");
  check("Sheet rows in the order they were added", J.sheetLines(d, "MC", "2026-11").map((x) => x.id), [l.id, l2.id]);
  check("Blocks: company's usual ones", [J.sheetKinds(d, "MC", "2026-11"), J.sheetKinds(d, "SA", "2026-11")], [["job", "cutwork", "stone"], ["saroski"]]);
  J.setCell(d, l2.id, "fitting.worker", "CHIRAG");
  check("Blocks: another kind used that month is added", J.sheetKinds(d, "MC", "2026-11"), ["job", "cutwork", "stone", "fitting"]);
  check("Dates typed as DDMMYY", ["281226", "28122026", "2812", "28", "28-12-26", "28/12/26", "311126", "321226", "28122"].map((t) => J.parseDay(t, "2026-12")), ["2026-12-28", "2026-12-28", "2026-12-28", "2026-12-28", "2026-12-28", "2026-12-28", null, null, null]);
  check("Date cell: shown and edited as DD-MM-YY", [set("date", "071126").ok, J.cellText(row(), "date"), set("date", J.cellText(row(), "date")).ok, row().date], [true, "07-11-26", true, "2026-11-07"]);
  set("date", "");
  check("parseDay", [J.parseDay("5-11", "2026-11"), J.parseDay("2026-12-01", "2026-11"), J.parseDay("abc", "2026-11")], ["2026-11-05", "2026-12-01", null]);
}

let total = 0, failed = 0;
for (const s of sections) {
  total += s.pass + s.fail; failed += s.fail;
  console.log(`${s.fail ? "FAIL" : "PASS"}  ${s.name} — ${s.pass}/${s.pass + s.fail}`);
  s.samples.forEach((x) => console.log("      " + x));
}
console.log(`\n${total - failed}/${total} jobwork checks pass${failed ? `, ${failed} FAIL` : ""}`);
process.exit(failed ? 1 : 0);
