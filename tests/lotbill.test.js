// A delivery in Lot update makes its bill line in Jobwork (js/lotbill.js). Run: node tests/lotbill.test.js
"use strict";
const J = require("../js/jobwork.js"); globalThis.Jobwork = J;
const Lots = require("../js/lots.js"); globalThis.Lots = Lots;
const B = require("../js/lotbill.js");
let pass = 0, fail = 0;
const check = (name, got, want) => { if (JSON.stringify(got) === JSON.stringify(want)) pass++; else if (++fail <= 20) console.log(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); };
const clone = (x) => JSON.parse(JSON.stringify(x));
const reopen = (w) => { w.L = Lots.ensureShape(clone(w.L)); w.Jd = J.ensureShape(clone(w.Jd)); }; // saved and opened again
function world(lines = [], lot = {}) {
  const L = Lots.ensureShape({ lots: [{ id: "L1", date: "2026-12-01", party: "LACCHU", lotIn: "MAA CHEHAR", company: "SHIV TRENDS", po: "9", dno: "611", pcs: 100, khata: "ST", prog: "2026-12-05", ...lot }] });
  const Jd = J.ensureShape({ lines: lines.map((x) => ({ co: "ST", date: "2026-11-02", party: "LACCHU FASHION", dno: "500", product: "SAREE (JOB)", bill: "7", work: 10, rate: 90, costs: [], ...x })) });
  return { L, Jd };
}
// what lots-ui.js does
function deliver(w, x) { const r = Lots.addDelivery(w.L, "L1", { date: "2026-12-10", bill: "45", work: 100, plain: 0, short: 0, rate: "850", product: "saree (job)", ...x }); if (!r.ok) throw Error(r.error); const how = B.put(J, w.Jd, w.L.lots, r.lot, r.delivery); reopen(w); return how; }
function edit(w, i, x) { const lot = Lots.get(w.L, "L1"), was = clone({ lot, del: lot.deliveries[i] }), d = lot.deliveries[i]; const r = Lots.updateDelivery(w.L, "L1", d.id, { ...d, rate: d.rate || "", ...x }); if (!r.ok) throw Error(r.error); const out = B.change(J, w.Jd, w.L.lots, r.lot, r.delivery, was); reopen(w); return out; }
function editLot(w, patch) { const lot = Lots.get(w.L, "L1"), was = clone(lot); const r = Lots.updateLot(w.L, "L1", patch); if (!r.ok) throw Error(r.error); for (const d of lot.deliveries) if (d.jw) B.change(J, w.Jd, w.L.lots, lot, d, { lot: was, del: d }); reopen(w); }
const made = (w) => w.Jd.lines.filter((l) => l.made);
const show = (l) => [l.co, l.from, l.party, l.dno, l.date, l.month, l.product, l.bill, l.work, l.plain, l.short, l.rate, J.saleAmt(l)];

{ // new line
  const w = world([{}]), before = clone(w.Jd.lines[0]);
  const r = deliver(w, { work: 90, plain: 6, short: 4 });
  check("A delivery makes one line", [r.how, w.Jd.lines.length], ["made", 2]);
  check("Everything of the sale is there; party as Jobwork writes it", show(made(w)[0]), ["ST", "MC", "LACCHU FASHION", "611", "2026-12-10", "2026-12", "SAREE (JOB)", "45", 90, 6, 4, 850, 76500]);
  check("The lot keeps its own party name", w.L.lots[0].party, "LACCHU");
  check("Other lines are not touched", w.Jd.lines[0], before);
  check("It passes the Jobwork checks", J.checkLine({ ...made(w)[0], amount: "" }).ok, true);
  check("It is in the month sheet", J.sheetLines(w.Jd, "ST", "2026-12").length, 1);
  check("Saved twice: still one line", [B.put(J, w.Jd, w.L.lots, w.L.lots[0], w.L.lots[0].deliveries[0]).how, w.Jd.lines.length], ["linked", 2]);
  check("Nothing missing", B.needs(J, made(w)[0]), "");
}
{ // part deliveries, changes, delete
  const w = world();
  deliver(w, { work: 40, bill: "45" }); deliver(w, { work: 60, bill: "46", date: "2026-12-20" });
  check("Each part delivery has its own line", made(w).map((l) => [l.work, l.bill]), [[40, "45"], [60, "46"]]);
  // purchase typed in Jobwork on the first line, and its rate corrected there
  const id = made(w)[0].id; J.setCell(w.Jd, id, "saroski.worker", "KALPESH"); J.setCell(w.Jd, id, "saroski.rate", "12"); J.setCell(w.Jd, id, "rate", "900"); reopen(w);
  edit(w, 0, { work: 38, short: 2 });
  let l = made(w)[0];
  check("Pieces follow, purchase pieces too; the rate typed in Jobwork stays", [l.work, l.short, l.costs[0].work, l.costs[0].worker, l.rate], [38, 2, 38, "KALPESH", 900]);
  edit(w, 0, { rate: "870", product: "DUPATTA" }); l = made(w)[0];
  check("Rate and product changed in the delivery", [l.rate, l.product, l.costs.length], [870, "DUPATTA", 1]);
  edit(w, 1, { date: "2027-01-03" });
  check("Another month: the line goes to that sheet", [made(w)[1].month, J.sheetLines(w.Jd, "ST", "2027-01").length], ["2027-01", 1]);
  editLot(w, { dno: "612", party: "LACCHU FASHION", company: "SHIV IMPEX" });
  check("Lot corrected: every line follows", made(w).map((x) => [x.co, x.from, x.dno]), [["SI", "MC", "612"], ["SI", "MC", "612"]]);
  editLot(w, { party: "NEHA SAREES" });
  check("Party corrected on the lot", made(w).map((x) => x.party), ["NEHA SAREES", "NEHA SAREES"]);
  editLot(w, { note: "hello", po: "77" });
  check("Other lot boxes change nothing in Jobwork", made(w).map((x) => x.note), ["", ""]);
  const d = w.L.lots[0].deliveries[1]; Lots.removeDelivery(w.L, "L1", d.id); B.remove(J, w.Jd, d.jw); reopen(w);
  check("Delivery deleted: its line goes, the other stays", made(w).map((x) => x.bill), ["45"]);
  const a = w.L.lots[0].deliveries[0]; B.remove(J, w.Jd, a.jw, true); reopen(w);
  check("Kept on request: an ordinary line", [w.Jd.lines.length, w.Jd.lines[0].made, w.Jd.lines[0].dels], [1, undefined, undefined]);
}
{ // bill number later
  const w = world(); deliver(w, { bill: "", rate: "" });
  check("Bill and rate missing are marked", B.needs(J, made(w)[0]), "bill rate");
  J.setCell(w.Jd, made(w)[0].id, "bill", "51"); check("Bill typed in Jobwork comes back", [B.billsBack(J, w.Jd, w.L.lots), w.L.lots[0].deliveries[0].bill], [1, "51"]);
  check("…once", B.billsBack(J, w.Jd, w.L.lots), 0);
  reopen(w); edit(w, 0, { rate: "800" });
  check("Then the rate from the delivery; the bill stays", [made(w)[0].bill, made(w)[0].rate, B.needs(J, made(w)[0])], ["51", 800, ""]);
  const p = world(); deliver(p, { work: 0, plain: 100, bill: "3", rate: "" }); check("Only plain pieces need no rate", B.needs(J, made(p)[0]), "");
}
{ // already in Jobwork
  const row = { dno: "611", bill: "45", date: "2026-12-10", work: 100, rate: 850 };
  let w = world([row]), r = deliver(w);
  check("Same bill is there: linked, not added", [r.how, r.differs, w.Jd.lines.length, made(w).length], ["linked", false, 1, 0]);
  edit(w, 0, { rate: "999" }); check("A line that was there is not changed", w.Jd.lines[0].rate, 850);
  const k = w.L.lots[0].deliveries[0].jw; B.remove(J, w.Jd, k); check("…and not deleted", [w.Jd.lines.length, w.Jd.lines[0].dels], [1, undefined]);
  w = world([{ ...row, bill: "", eb: "45-A" }]); check("Second bill series (E.B.No)", deliver(w, { bill: "45-a" }).how, "linked");
  w = world([{ ...row, party: "LACCHU FASHION" }]); deliver(w, { work: 40 }); deliver(w, { work: 60 });
  check("One bill, two part deliveries: both on that line", [w.Jd.lines.length, w.Jd.lines[0].dels.length], [1, 2]);
  w = world([{ ...row, work: 40 }]); deliver(w, { work: 40 }); deliver(w, { work: 60 });
  check("The bill there covers only the first part: the second makes its own", [w.Jd.lines.length, made(w).map((l) => l.work)], [2, [60]]);
  w = world([row], { deliveries: [{ id: "D1", date: "2026-12-08", bill: "45", work: 50 }] }); w.Jd.lines[0].work = 50; deliver(w, { work: 50 });
  check("The bill there belongs to an old delivery: a new line", [w.Jd.lines.length, made(w).length], [2, 1]);
  for (const [name, x] of [["bill", { bill: "46" }], ["design", { dno: "612" }], ["company", { co: "SI" }], ["party", { party: "NEHA" }]]) { w = world([{ ...row, ...x }]); check(`Another ${name}: not the same bill`, deliver(w).how, "made"); }
  w = world([{ ...row }]); check("No number yet, same day and pieces: linked", deliver(w, { bill: "" }).how, "linked");
  check("…and the number comes back", [B.billsBack(J, w.Jd, w.L.lots), w.L.lots[0].deliveries[0].bill], [1, "45"]);
  w = world([row]); deliver(w, { bill: "", date: "2026-12-11" }); J.setCell(w.Jd, made(w)[0].id, "saroski.worker", "RAVI"); J.setCell(w.Jd, made(w)[0].id, "saroski.rate", "5"); reopen(w);
  r = edit(w, 0, { bill: "45" });
  check("Number typed later and that bill is there: one line, purchase kept", [r.twin, w.Jd.lines.length, w.Jd.lines[0].costs.map((c) => c.worker)], [true, 1, ["RAVI"]]);
  edit(w, 0, { bill: "88" }); check("Then another number: its own line; the old bill is as it was", [w.Jd.lines.map((l) => [l.bill, !!l.made, (l.dels || []).length])], [[["45", false, 0], ["88", true, 1]]]);
}
{ // no company; old deliveries
  let w = world([], { company: "", lotIn: "" }); check("No company on the lot: no line", [deliver(w).how, w.Jd.lines.length], ["none", 0]);
  const lot = w.L.lots[0]; Lots.updateLot(w.L, "L1", { company: "VEER FASHION" }); check("Company typed: it can go then", [B.put(J, w.Jd, w.L.lots, lot, lot.deliveries[0]).how, w.Jd.lines[0].co], ["made", "VF"]);
  w = world([], { company: "" }); deliver(w); check("Only 'Lot in company'", [made(w)[0].co, made(w)[0].from], ["MC", ""]);
  w = world([], { deliveries: [{ id: "D1", date: "2026-12-08", bill: "44", work: 50 }] }); const d0 = w.L.lots[0].deliveries[0];
  check("An old delivery has no key and is left alone", [d0.jw, B.applyBook(J, w.Jd, w.L.lots, { co: "ST", lines: [], info: { months: ["2026-12"] } }, "x").joined, w.Jd.lines.length], [undefined, 0, 0]);
}
{ // Excel books
  const xl = (x) => J.ensureShape({ lines: [{ id: "x", co: "ST", month: "2026-12", date: "2026-12-10", party: "LACCHU FASHION", dno: "611", product: "SAREE (JOB)", bill: "45", work: 100, rate: 850, costs: [], ...x }] }).lines[0];
  const book = (...lines) => ({ co: "ST", lines, info: { months: ["2026-12"] } });
  const read = (w, ...lines) => { const r = B.applyBook(J, w.Jd, w.L.lots, book(...clone(lines)), "b.xlsx"); reopen(w); return r; };
  let w = world(); deliver(w); J.setCell(w.Jd, made(w)[0].id, "saroski.worker", "RAVI"); J.setCell(w.Jd, made(w)[0].id, "saroski.rate", "5"); reopen(w);
  read(w, xl({}), xl({ dno: "9", bill: "46" }));
  check("The book has the bill: one line, purchase kept", [w.Jd.lines.length, made(w).length, w.Jd.lines.find((l) => l.bill === "45").costs.length], [2, 0, 1]);
  read(w, xl({}), xl({ dno: "9", bill: "46" }));
  check("The same book again: still linked", [w.Jd.lines.length, w.Jd.lines.filter((l) => l.dels).length], [2, 1]);
  read(w, xl({ dno: "9", bill: "46" }));
  check("The bill is no longer in the book: the delivery has its line again", [w.Jd.lines.length, made(w).map((l) => l.bill)], [2, ["45"]]);
  w = world(); deliver(w); read(w, xl({ bill: "46" })); check("Another bill in the book: both stay", w.Jd.lines.length, 2);
  w = world(); deliver(w, { bill: "" }); read(w, xl({ date: "2026-12-15" })); B.billsBack(J, w.Jd, w.L.lots);
  check("No number yet, the book has one bill of these pieces: joined", [w.Jd.lines.length, w.L.lots[0].deliveries[0].bill], [1, "45"]);
  w = world(); deliver(w, { bill: "" }); read(w, xl({}), xl({ bill: "47" })); check("Two such bills: not guessed", w.Jd.lines.length, 3);
  w = world(); deliver(w); J.removeLine(w.Jd, made(w)[0].id); read(w, xl({ dno: "9", bill: "46" })); check("A line deleted in Jobwork does not come back by an import", w.Jd.lines.length, 1);
  w = world(); deliver(w); const other = clone(w.Jd.lines); B.applyBook(J, w.Jd, w.L.lots, { co: "SI", lines: [clone(xl({ co: "SI" }))], info: { months: ["2026-12"] } }, "x"); check("A book of another company does not touch it", w.Jd.lines.filter((l) => l.co === "ST"), other);
}
{ // the Jobwork window keeps the link; search counts the pieces once; Outstanding has the bill
  const w = world(); deliver(w, { work: 40 });
  const l = made(w)[0]; const r = J.saveLine(w.Jd, { ...l, amount: "", rate: 860 }); reopen(w);
  check("Saved in the Jobwork window: still linked", [r.ok, made(w).length, made(w)[0].rate], [true, 1, 860]);
  const S = require("../js/search.js"), ix = S.build({ lots: w.L, jobwork: w.Jd }), rows = ix.rows.filter((x) => x.dno === "611");
  check("Search: one row, 40 of 100 sent, one bill", rows.map((x) => [x.state, x.sent, x.bills.length, x.bills[0].no]), [["part", 40, 1, "45"]]);
  const St = require("../js/statement.js"); check("Outstanding has the bill", St.bills(St.empty(), J, w.Jd.lines).map((b) => [b.no, b.amount]), [["45", 34400]]);
}
{ // many random steps: pieces in Jobwork = pieces delivered, and every link has both ends
  let seed = 3; const rnd = (n) => { seed = (seed * 16807) % 2147483647; return seed % n; };
  for (let t = 0; t < 300; t++) {
    const w = world([{}, { dno: "700", bill: "9" }], { pcs: 500 }), fixed = clone(w.Jd.lines);
    for (let s = 0; s < 12; s++) {
      const lot = w.L.lots[0], n = lot.deliveries.length, k = rnd(6);
      if (k < 2 && !Lots.isDelivered(lot)) deliver(w, { work: 1 + rnd(40), plain: rnd(3), bill: ["", "45", "46", "47"][rnd(4)], rate: ["", "850"][rnd(2)] });
      else if (k === 2 && n) { const i = rnd(n); edit(w, i, { work: 1 + rnd(30), bill: ["", "45", "48"][rnd(3)], last: false }); }
      else if (k === 3 && n) { const d = lot.deliveries[rnd(n)]; Lots.removeDelivery(w.L, "L1", d.id); B.remove(J, w.Jd, d.jw); reopen(w); }
      else if (k === 4) editLot(w, { dno: ["611", "612"][rnd(2)], company: ["SHIV TRENDS", "MAA CHEHAR"][rnd(2)] });
      else if (k === 5 && n) { const m = made(w); if (m.length) { J.setCell(w.Jd, m[rnd(m.length)].id, "bill", String(60 + rnd(5))); B.billsBack(J, w.Jd, w.L.lots); reopen(w); } }
    }
    const ds = w.L.lots[0].deliveries, sum = (a) => a.reduce((x, y) => x + y.work + y.plain + y.short, 0);
    check("Pieces in Jobwork = pieces delivered", sum(made(w)), sum(ds));
    check("Each delivery has one line, each line its delivery", made(w).map((l) => l.dels[0]).sort(), ds.map((d) => d.jw).sort());
    check("Bill numbers agree", ds.every((d) => B.linesOf(w.Jd, d.jw)[0].bill === d.bill), true);
    check("The other lines never change", w.Jd.lines.filter((l) => !l.made), fixed);
  }
}
console.log(`${pass}/${pass + fail} delivery to Jobwork checks pass${fail ? `, ${fail} FAIL` : ""}`);
process.exit(fail ? 1 : 0);
