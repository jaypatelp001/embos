/**
 * Lot update tests — run: node tests/lots.test.js
 *  A. Real "LOT UPDATE 2026-27.xlsx" (if present): October + November sheets = the Excel, row for row.
 *  B. New lot, change, program, delete, checks.
 *  C. Filters, totals, month summary, Excel export.
 */
"use strict";
const fs = require("fs");
const path = require("path");
const XLSX = require("../js/vendor/xlsx.full.min.js");
const Lots = require("../js/lots.js");

const sections = [];
let cur;
const section = (name) => { cur = { name, pass: 0, fail: 0, samples: [] }; sections.push(cur); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function check(label, got, want) {
  if (same(got, want)) cur.pass++;
  else { cur.fail++; if (cur.samples.length < 8) cur.samples.push(`${label}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); }
}

section("A. Real LOT UPDATE file: October + November = the Excel");
{
  const file = ["C:/Users/jay/Downloads/LOT UPDATE 2026-27.xlsx", path.join(__dirname, "fixtures/lot-update.xlsx")].find((f) => fs.existsSync(f));
  if (!file) check("LOT UPDATE file present (skipped)", true, true);
  else {
    const wb = XLSX.read(fs.readFileSync(file), { type: "buffer" });
    check("9 month sheets found", Lots.sheetList(wb, XLSX).map((s) => s.name), ["APRIL-26", "MAY-26", "JUNE-26", "JULY-26", "AUG-26", "SEP-26", "OCT-26", "NOV-26", "DEC-26"]);
    const p = Lots.parseWorkbook(wb, XLSX, ["OCT-26", "NOV-26"]);
    check("217 lots, 13,739 pcs (8,327 + 5,412)", [p.info.rows, p.info.pcs], [217, 13739]);
    check("2 lot returns, 4 all clear, 2 waiting, nothing skipped", [p.info.returns, p.info.clear, p.info.waiting, p.info.skipped.length], [2, 4, 2, 0]);
    // Oracle: every non-empty Excel row, read straight from the sheet.
    const raw = [];
    for (const name of ["OCT-26", "NOV-26"]) {
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: "" }).slice(1).filter((r) => r.some((c) => String(c).trim() !== ""));
      raw.push(...rows);
    }
    check("Row count = Excel", p.lots.length, raw.length);
    let partyOk = 0, pcsOk = 0, poOk = 0;
    p.lots.forEach((l, i) => {
      const r = raw[i];
      if (l.party === String(r[1]).replace(/\s+/g, " ").trim().toUpperCase()) partyOk++;
      if (String(l.pcs) === String(r[6]).replace(/\s+/g, " ").trim().toUpperCase()) pcsOk++;
      if (l.po === String(r[4]).replace(/\s+/g, " ").trim().toUpperCase()) poOk++;
    });
    check("Every party, PCS, PO = Excel", [partyOk, pcsOk, poOk], [raw.length, raw.length, raw.length]);
    const dateText = p.lots.filter((l) => l.party === "ABHAR" && l.po === "1594");
    check("Date typed as text 25-10-26 is read", dateText.map((l) => l.date), ["2026-10-25", "2026-10-25"]);
    check("Company typos folded", Lots.names({ lots: p.lots }, "company").slice().sort(), Lots.COMPANIES.slice().sort());
    const d = Lots.empty();
    check("Import adds 217", Lots.importLots(d, p.lots, "LOT UPDATE 2026-27.xlsx", "2026-12-13T10:00:00Z"), { added: 217, skipped: 0 });
    check("Importing the same months again adds nothing", Lots.importLots(d, p.lots, "again"), { added: 0, skipped: 217 });
    check("Ids unique", new Set(d.lots.map((l) => l.id)).size, 217);
    const oct = Lots.monthSummary(d, "2026-10");
    check("October: programmed lots / pcs", [oct.programmed.lots, oct.programmed.pcs], [118, 7927]);
    check("October top khata ST 48 lots 2,909 pcs", oct.byKhata[0], { name: "ST", lots: 48, pcs: 2909 });
    // Month sheet (owner, 13 Dec 2026): the whole financial year holds every imported lot; October = its program month
    const fyAll = Lots.monthSheet(d, "2026-27", "");
    check("Month sheet: year 2026-27 = all 217 lots, 13,739 pcs", [fyAll.count, fyAll.pcs], [217, 13739]);
    check("Month sheet: October rows = October programmed + October waiting", Lots.monthSheet(d, "2026-27", "2026-10").count,
      d.lots.filter((l) => Lots.monthOf(l) === "2026-10").length);
    check("Month sheet: financial years", Lots.fyList(d), ["2026-27"]);
  }
}

section("B. New lot, change, program, delete");
{
  const d = Lots.empty();
  const head = { date: "2026-12-02", party: " lacchu ", lotIn: "maa chehar", company: "shiv trend", po: "488" };
  let r = Lots.addLots(d, head, [{ dno: "2844", pcs: "42" }, { dno: "", pcs: "", khata: "" }, { dno: "8027", pcs: 42, khata: "gopal", prog: "2026-12-04" }]);
  check("Two lines saved, empty line skipped", [r.ok, r.ids], [true, ["L1", "L2"]]);
  check("Names in capitals, company typo folded", [d.lots[0].party, d.lots[0].company, d.lots[0].lotIn, d.lots[1].khata], ["LACCHU", "SHIV TRENDS", "MAA CHEHAR", "GOPAL"]);
  check("Status waiting / program", d.lots.map(Lots.status), ["waiting", "program"]);
  check("No lines", Lots.addLots(d, head, [{}, {}]).ok, false);
  check("No party", Lots.addLots(d, { ...head, party: "" }, [{ pcs: 5 }]).field, "party");
  check("Bad date", Lots.addLots(d, { ...head, date: "2026-02-30" }, [{ pcs: 5 }]).field, "date");
  check("No pieces on line 2", (({ field, line }) => ({ field, line }))(Lots.addLots(d, head, [{ pcs: 5 }, { dno: "11" }])), { field: "pcs", line: 1 });
  check("Program date needs khata", Lots.addLots(d, head, [{ pcs: 5, prog: "2026-12-03" }]).field, "khata");
  check("Pieces 0 refused", Lots.addLots(d, head, [{ pcs: 0 }]).field, "pcs");
  check("Pieces as text kept (840 M)", (Lots.addLots(d, head, [{ pcs: "840 m" }]), d.lots[2].pcs), "840 M");
  check("Text pieces not in totals", Lots.summary(d.lots).pcs, 84);
  check("Lot-in company defaults to company", (Lots.addLots(d, { ...head, lotIn: "" }, [{ pcs: 10 }]), d.lots[3].lotIn), "SHIV TRENDS");
  check("Nothing saved on a failed add", d.lots.length, 4);

  r = Lots.setProgram(d, ["L1", "L3"], "navneet", "2026-12-05");
  check("Program two lots, khata spelling folded", [r.ok, r.count, d.lots[0].khata, d.lots[0].prog, d.lots[2].khata], [true, 2, "NAVNIT", "2026-12-05", "NAVNIT"]);
  check("Program needs khata when the lot has none", Lots.setProgram(d, ["L4"], "", "2026-12-05").field, "khata");
  check("Program needs date", Lots.setProgram(d, ["L4"], "ST", "").field, "prog");
  r = Lots.updateLot(d, "L4", { done: "return" });
  check("Lot return closes", [r.ok, Lots.status(d.lots[3])], [true, "closed"]);
  check("Closed lot is not programmed", Lots.setProgram(d, ["L4"], "ST", "2026-12-06").ok, false);
  check("Change pieces", (Lots.updateLot(d, "L2", { pcs: "50" }), d.lots[1].pcs), 50);
  check("Bad change refused, lot kept", [Lots.updateLot(d, "L2", { party: "" }).ok, d.lots[1].party], [false, "LACCHU"]);
  check("Clear program date", (Lots.updateLot(d, "L1", { prog: "" }), Lots.status(d.lots[0])), "waiting");
  check("Empty khata box keeps the lot's own khata", (Lots.setProgram(d, ["L1"], "", "2026-12-07"), [d.lots[0].khata, d.lots[0].prog]), ["NAVNIT", "2026-12-07"]);
  check("Back to waiting", (Lots.updateLot(d, "L1", { prog: "" }), Lots.status(d.lots[0])), "waiting");
  check("Delete", [Lots.removeLot(d, "L2"), d.lots.length, Lots.removeLot(d, "L2")], [true, 3, false]);
  const again = Lots.ensureShape(JSON.parse(JSON.stringify(d)));
  check("Save and load keeps everything", again.lots, d.lots);
  check("New id after reload continues", (Lots.addLots(again, head, [{ pcs: 1 }]), again.lots[3].id), "L5"); // L2 was deleted; numbers are never reused
  const mem = { v: null, getItem() { return this.v; }, setItem(k, v) { this.v = v; } };
  check("save + load with a store", (Lots.save(d, mem), Lots.load(mem).lots.length), 3);
  check("Broken store gives empty", Lots.load({ getItem: () => "{bad" }).lots, []);
  check("Waited days", [Lots.daysWaited({ date: "2026-12-01", prog: "" }, "2026-12-08"), Lots.daysWaited({ date: "2026-12-01", prog: "2026-12-03" }, "2026-12-08")], [7, 2]);
}

section("C. Filters, totals, export");
{
  const d = Lots.empty();
  Lots.addLots(d, { date: "2026-10-30", party: "ABHAR", company: "SHIV IMPEX", po: "1625" }, [{ dno: "3124", pcs: 64, khata: "ST", prog: "2026-11-04" }, { dno: "3122", pcs: 64 }]);
  Lots.addLots(d, { date: "2026-11-02", party: "ROMSHAY", company: "MAA CHEHAR", po: "1574" }, [{ dno: "3067", pcs: 76, khata: "GOPAL", prog: "2026-11-08", note: "dark col rachit" }]);
  Lots.addLots(d, { date: "2026-09-12", party: "KANVI", company: "SHIV ART", po: "9" }, [{ pcs: 16, done: "clear" }]);
  check("Months: program month, or lot month while waiting", Lots.months(d), ["2026-11", "2026-10", "2026-09"]);
  check("November shows its program lots + older waiting lot", Lots.filter(d, { month: "2026-11" }).map((l) => l.dno), ["3067", "3124", "3122"]);
  check("Strict month: waiting lot from October not in November", Lots.filter(d, { month: "2026-11", strictMonth: true }).map((l) => l.dno), ["3067", "3124"]);
  check("Waiting only", Lots.filter(d, { status: "waiting" }).map((l) => l.dno), ["3122"]);
  check("Search by note + party", Lots.filter(d, { q: "rachit romshay" }).map((l) => l.dno), ["3067"]);
  check("Search by PO", Lots.filter(d, { q: "1625" }).length, 2);
  check("Khata filter", Lots.filter(d, { khata: "GOPAL" }).length, 1);
  check("Company filter matches lot-in or company", Lots.filter(d, { company: "SHIV IMPEX" }).length, 2);
  check("Newest first", Lots.filter(d, {}).map((l) => l.date), ["2026-11-02", "2026-10-30", "2026-10-30", "2026-09-12"]);
  check("Oldest first (waiting page)", Lots.filter(d, { oldestFirst: true }).map((l) => l.date)[0], "2026-09-12");
  const s = Lots.summary(d.lots);
  check("Totals", [s.lots, s.pcs, s.waiting, s.program, s.closed], [4, 220, { lots: 1, pcs: 64 }, { lots: 2, pcs: 140 }, { lots: 1, pcs: 16 }]);
  check("By khata (programmed)", s.byKhata, [{ name: "GOPAL", lots: 1, pcs: 76 }, { name: "ST", lots: 1, pcs: 64 }]);
  const nov = Lots.monthSummary(d, "2026-11");
  check("November summary", [nov.programmed, nov.cameIn, nov.waitDays, nov.byDay.map((x) => x.day)], [{ lots: 2, pcs: 140 }, { lots: 1, pcs: 76 }, 5.5, ["2026-11-04", "2026-11-08"]]);
  const rows = Lots.exportRows(Lots.filter(d, { status: "all" }));
  check("Export header has PROGRAM DATE", rows[0][8], "PROGRAM DATE");
  check("Export row", rows[1], ["02-11-26", "ROMSHAY", "MAA CHEHAR", "MAA CHEHAR", "1574", "3067", 76, "GOPAL", "08-11-26", "dark col rachit", "On program"]);
  check("Export closed row", rows[4].slice(9), ["ALL CLEAR", "All clear"]);
  check("Dates", [Lots.fmtDate("2026-10-08"), Lots.fmtShort("2026-10-08"), Lots.fmtMonth("2026-10"), Lots.toIso("25-10-26"), Lots.toIso("31/02/2026")], ["08-10-26", "8 Oct", "October 2026", "2026-10-25", ""]);
  check("Suggestions most used first", Lots.names(d, "party")[0], "ABHAR");
}

section("D. Month sheet: financial year and month (owner, 13 Dec 2026)");
{
  check("Financial year of a month", [Lots.fyOf("2026-04"), Lots.fyOf("2026-10"), Lots.fyOf("2027-03"), Lots.fyOf("2027-04-02"), Lots.fyOf("")], ["2026-27", "2026-27", "2026-27", "2027-28", ""]);
  check("12 months, April first", [Lots.fyMonths("2026-27").length, Lots.fyMonths("2026-27")[0], Lots.fyMonths("2026-27")[8], Lots.fyMonths("2026-27")[9], Lots.fyMonths("2026-27")[11]], [12, "2026-04", "2026-12", "2027-01", "2027-03"]);
  const d = Lots.empty();
  const add = (date, party, po, pcs, khata, prog, extra) => { const r = Lots.addLots(d, { date, party, po, company: "SHIV TRENDS" }, [{ pcs, khata, prog, dno: "1" }]); if (extra) Lots.updateLot(d, r.ids[0], extra); return r.ids[0]; };
  add("2026-09-20", "ABHAR", "10", 80, "ST", "2026-10-05");       // came in Sept, programmed Oct -> October
  add("2026-10-02", "RACHIT", "11", 42, "SA", "2026-10-03");
  add("2026-10-02", "RACHIT", "11", 42, "SA", "2026-10-03");
  add("2026-10-20", "VRATI", "12", 72, "", "");                   // waiting, came in Oct -> October
  add("2027-02-10", "MEERA", "13", 70, "KHODAL", "2027-02-11");   // Feb 2027 is still FY 2026-27
  add("2027-04-03", "INDIAN", "14", 48, "ST", "2027-04-04");      // next year
  const oct = Lots.monthSheet(d, "2026-27", "2026-10");
  check("October: program month, plus waiting lot that came in October", [oct.count, oct.pcs, oct.waiting], [4, 236, 1]);
  check("October rows oldest lot date first", oct.blocks[0].lots.map((l) => l.date), ["2026-09-20", "2026-10-02", "2026-10-02", "2026-10-20"]);
  const yr = Lots.monthSheet(d, "2026-27", "");
  check("Whole year: month blocks in order", yr.blocks.map((b) => [b.ym, b.count, b.pcs]), [["2026-10", 4, 236], ["2027-02", 1, 70]]);
  check("Whole year total leaves out next year", [yr.count, yr.pcs], [5, 306]);
  check("Financial years newest first", Lots.fyList(d), ["2027-28", "2026-27"]);
  check("Empty month", Lots.monthSheet(d, "2026-27", "2026-12").count, 0);
}

section("E. Lot fills its thread card (owner, 13 Dec 2026)");
{
  const Cards = require("../js/cards.js");
  const lay = Cards.defaultLayout();
  const lot = { party: "ABHAR", po: "892", khata: "ST", pcs: 80, prog: "2026-10-24", note: "DARK COL HIND", dno: "3013" };
  check("PARTY, Challan No., Piece, Date from the lot; lot note NOT on the card (owner, 22 Dec 2026)", Lots.cardVals(lot, lay, "2026-12-13"), { party: "ABHAR", challan: "892", piece: "80", date: "2026-10-24" });
  check("Not programmed yet: today's date", Lots.cardVals({ ...lot, prog: "", note: "" }, lay, "2026-12-13"), { party: "ABHAR", challan: "892", piece: "80", date: "2026-12-13" });
  check("Pieces typed as text stay text", Lots.cardVals({ ...lot, pcs: "840 M" }, lay).piece, "840 M");
  const renamed = { fields: [{ id: "f1", label: "Customer", kind: "text" }, { id: "f2", label: "Qty", kind: "number" }, { id: "dno", label: "D", kind: "dno" }, { id: "bobin", label: "B", kind: "bobbin" }] };
  check("Renamed card fields still filled", Lots.cardVals(lot, renamed, "2026-12-13"), { f1: "ABHAR", f2: "80" });
  // a new design typed in the Program box is saved with the same Thread cards rules
  const cd = Cards.empty();
  const rows = Array.from({ length: 12 }, () => ({ p: "", c: "", pa: "", b: "" })); rows[0] = { p: "RED", c: "GOLD", pa: "RED", b: "" };
  const r = Cards.saveDesign(cd, null, { no: "3013", bobbin: "red", blouse: "Patta", qty: { ...Cards.DEFAULT_QTY }, rows });
  check("New design from a lot: saved, empty needle lines dropped", [r.ok, Cards.get(cd, "3013").rows.length, Cards.get(cd, "3013").bobbin], [true, 1, "RED"]);
  check("Same design number again is refused", Cards.saveDesign(cd, null, { no: "3013", blouse: "Patta", qty: Cards.DEFAULT_QTY, rows }).ok, false);
}

section("F. Delivery: part deliveries, then delivered (owner, 17 Dec 2026)");
{
  const d = Lots.empty();
  const r = Lots.addLots(d, { date: "2026-12-01", party: "ROMSHAY", po: "1574", company: "SHIV TRENDS" }, [{ dno: "3067", pcs: 76, khata: "ST", prog: "2026-12-03" }, { dno: "1", pcs: 10 }, { dno: "2", pcs: "840 M", khata: "GOPAL", prog: "2026-12-03" }]);
  const [a, w, t] = r.ids;
  check("Waiting lot cannot be delivered", Lots.addDelivery(d, w, { date: "2026-12-05", work: 5 }).ok, false);
  check("Date before program refused", Lots.addDelivery(d, a, { date: "2026-12-02", work: 5 }).field, "date");
  check("No pieces refused", Lots.addDelivery(d, a, { date: "2026-12-05", work: 0 }).field, "work");
  const p1 = Lots.addDelivery(d, a, { date: "2026-12-05", bill: "45", work: 40, plain: 1, short: 1 });
  check("Part delivery: still on program, 42 sent, 34 left", [p1.ok, Lots.status(Lots.get(d, a)), Lots.deliveredPcs(Lots.get(d, a)), Lots.leftPcs(Lots.get(d, a)), p1.delivery.last], [true, "program", 42, 34, false]);
  check("More than left refused", Lots.addDelivery(d, a, { date: "2026-12-07", work: 35 }).error, "Only 34 pcs are left to deliver in this lot.");
  const p2 = Lots.addDelivery(d, a, { date: "2026-12-08", bill: "10-a", work: 34 });
  check("Second delivery completes the lot: delivered, marked last, bill in capitals", [Lots.status(Lots.get(d, a)), p2.delivery.last, p2.delivery.bill], ["delivered", true, "10-A"]);
  check("Delivered lot takes no more", Lots.addDelivery(d, a, { date: "2026-12-09", work: 1 }).ok, false);
  check("Text pieces: delivered only when marked last", [Lots.addDelivery(d, t, { date: "2026-12-06", work: 300 }).ok, Lots.status(Lots.get(d, t)), Lots.addDelivery(d, t, { date: "2026-12-07", work: 200, last: true }).ok, Lots.status(Lots.get(d, t))], [true, "program", true, "delivered"]);
  const lists = Lots.deliveryLists(d);
  check("Lists: nothing to deliver, two delivered (newest last delivery first)", [lists.toDo.length, lists.done.map((l) => l.dno)], [0, ["3067", "2"]]);
  check("Summary counts delivered", Lots.summary(d.lots).delivered, { lots: 2, pcs: 76 });
  check("Delivered lots still count as programmed in their month", Lots.monthSummary(d, "2026-12").programmed.lots, 2);
  check("Undo: delete a delivery puts the lot back on program", [Lots.removeDelivery(d, a, p2.delivery.id), Lots.status(Lots.get(d, a)), Lots.leftPcs(Lots.get(d, a))], [true, "program", 34]);
  const mem = { v: {}, getItem(k) { return this.v[k] ?? null; }, setItem(k, x) { this.v[k] = String(x); } };
  Lots.save(d, mem);
  check("Deliveries saved and loaded", Lots.load(mem).lots.find((l) => l.id === a).deliveries.map((x) => [x.date, x.bill, x.work, x.plain, x.short]), [["2026-12-05", "45", 40, 1, 1]]);
  { const r = Lots.addLots(d, { date: "2026-12-01", party: "EDITCO", company: "SHIV ART" }, [{ dno: "77", pcs: "50", khata: "SA", prog: "2026-12-02" }]);
    const id = r.ids[0], E = () => Lots.get(d, id);
    const x1 = Lots.addDelivery(d, id, { date: "2026-12-03", work: 20 }).delivery;
    Lots.addDelivery(d, id, { date: "2026-12-04", work: 30 });
    check("Change a delivery: over the lot's pieces refused", Lots.updateDelivery(d, id, x1.id, { date: "2026-12-03", work: 21 }).error, "Only 20 pcs are left to deliver in this lot.");
    const u = Lots.updateDelivery(d, id, x1.id, { date: "2026-12-03", work: 10, bill: "7", rate: "90" });
    check("Change a delivery: saved, same id, pieces and rate new", [u.ok, E().deliveries.length, E().deliveries[0].id === x1.id, Lots.deliveredPcs(E()), E().deliveries[0].rate], [true, 2, true, 40, 90]);
    check("Lot pieces cannot go below delivered", Lots.updateLot(d, id, { pcs: "39" }).field, "pcs");
    Lots.updateDelivery(d, id, x1.id, { date: "2026-12-03", work: 20 });
    check("Raising the pieces of a complete lot puts it back to deliver", [Lots.status(E()), Lots.updateLot(d, id, { pcs: "60" }).ok, Lots.status(E()), Lots.leftPcs(E())], ["delivered", true, "program", 10]);
    Lots.removeLot(d, id); }
  check("Export status column", Lots.exportRows([Lots.get(d, t)])[1].slice(-1)[0], "Delivered");
  const L = () => Lots.get(d, a);
  check("No rate typed: no lot rate, amount = pieces × the given rate", [Lots.typedRate(L()), Lots.amount(L(), 10)], [null, 760]);
  check("Bad rate refused", Lots.addDelivery(d, a, { date: "2026-12-10", work: 4, rate: "abc" }).field, "rate");
  const p3 = Lots.addDelivery(d, a, { date: "2026-12-10", work: 4, rate: "350+25" });
  check("Typed rate kept, parts added up", [p3.delivery.rate, Lots.typedRate(L()).rate], [375, 375]);
  Lots.addDelivery(d, a, { date: "2026-12-11", work: 10, rate: "400" });
  check("Two rates: latest wins, each delivery at its own rate", [Lots.typedRate(L()).rates, Lots.amount(L(), 400)], [[375, 400], 4 * 375 + 72 * 400]);
  Lots.save(d, mem);
  const pd = Lots.addDelivery(d, a, { date: "2026-12-12", work: 1, product: "dupatta (extra)" });
  Lots.save(d, mem);
  check("Product typed at delivery kept in capitals, saved and loaded", [pd.delivery.product, Lots.load(mem).lots.find((l) => l.id === a).deliveries.find((x) => x.id === pd.delivery.id).product], ["DUPATTA (EXTRA)", "DUPATTA (EXTRA)"]);
  Lots.removeDelivery(d, a, pd.delivery.id); Lots.save(d, mem);
  check("Rate saved and loaded", Lots.load(mem).lots.find((l) => l.id === a).deliveries.map((x) => x.rate ?? 0), [0, 375, 400]);
}

section("G. Rate of a lot (owner, 29 Dec 2026): typed for a new design, known for an old one");
{
  const J = require("../js/jobwork.js");
  const d = Lots.empty(), head = { date: "2026-12-10", party: "Romshay", lotIn: "SHIV TRENDS", company: "MAA CHEHAR", po: "1" };
  const jw = J.empty(), bill = (co, party, dno, rate, date) => J.saveLine(jw, { co, party, dno, rate, date, bill: "1", product: "SAREE", work: 10, costs: [] });
  bill("MC", "ROMSHAY FABRICS", "2888", 450, "2026-11-05");
  const job = (p, n, c) => { const r = J.rateIndex(jw)(p, n, c); return r && { ...r, company: J.CO_NAME[r.co] }; };
  const typed = (p, n, c) => Lots.lotRates(d, J.partyKey)(p, n, c), start = (p, n, c = "MAA CHEHAR") => { const r = Lots.newerRate(job(p, n, c), typed(p, n, c), c); return r && r.rate; };
  check("Old design: the Jobwork rate, for either spelling of the party", [start("ROMSHAY", "2888"), start("romshay fabrics", "2888")], [450, 450]);
  check("New design: nothing known", [start("ROMSHAY", "3001"), start("VRATI ART", "2888"), start("", "2888"), start("ROMSHAY", "")], [null, null, null, null]);
  const r = Lots.addLots(d, head, [{ dno: "3001", pcs: 50, rate: "500" }, { dno: "2888", pcs: 40, rate: "" }, { dno: "3002", pcs: 10, rate: "350+25" }, { rate: "" }]);
  const L = (i) => Lots.get(d, r.ids[i]);
  check("Typed rate saved, parts added up, no rate = no field", [r.ok, L(0).rate, "rate" in L(1), L(2).rate, r.ids.length], [true, 500, false, 375, 3]);
  check("New design is known the next time, other parties not", [start("ROMSHAY FABRICS", "3001"), start("RATNARAJ", "3001")], [500, null]);
  check("Bad rate refused with its line", (({ ok, field, line }) => [ok, field, line])(Lots.addLots(d, head, [{ dno: "1", pcs: 5 }, { dno: "2", pcs: 5, rate: "abc" }])), [false, "rate", 1]);
  check("A rate without pieces is not skipped silently", Lots.addLots(d, head, [{ rate: "90" }]).field, "pcs");
  Lots.addLots(d, { ...head, date: "2026-12-12" }, [{ dno: "2888", pcs: 5, rate: 480 }]);
  check("Rate typed after the last bill is the newest", start("ROMSHAY", "2888"), 480);
  bill("MC", "ROMSHAY FABRICS", "2888", 470, "2026-12-20");
  check("A newer Jobwork bill wins again", start("ROMSHAY", "2888"), 470);
  bill("ST", "ROMSHAY FABRICS", "3001", 999, "2026-12-25");
  check("The lot's own company goes before another company's newer rate", [start("ROMSHAY", "3001"), start("ROMSHAY", "3001", "SHIV TRENDS")], [500, 999]);
  const id = r.ids[0];
  check("Change the rate", [Lots.updateLot(d, id, { rate: "520" }).ok, Lots.get(d, id).rate], [true, 520]);
  check("Other changes keep it", [Lots.updateLot(d, id, { pcs: 55 }).ok, Lots.get(d, id).rate], [true, 520]);
  const mem = { v: {}, getItem(k) { return this.v[k] ?? null; }, setItem(k, x) { this.v[k] = x; } };
  Lots.save(d, mem);
  check("Saved and loaded, none stays none", [Lots.get(Lots.load(mem), id).rate, "rate" in Lots.get(Lots.load(mem), r.ids[1])], [520, false]);
  check("Emptied: no rate", [Lots.updateLot(d, id, { rate: "" }).ok, "rate" in Lots.get(d, id)], [true, false]);
  Lots.updateLot(d, id, { khata: "GOPAL", prog: "2026-12-11" }); Lots.addDelivery(d, id, { date: "2026-12-15", work: 5, rate: 530 });
  check("A rate typed at delivery is known too", typed("ROMSHAY", "3001", "MAA CHEHAR").rate, 530);
}

let fails = 0, total = 0;
for (const s of sections) {
  total += s.pass + s.fail; fails += s.fail;
  console.log(`${s.fail ? "FAIL" : "PASS"}  ${s.name} — ${s.pass}/${s.pass + s.fail}`);
  for (const x of s.samples) console.log("      " + x);
}
console.log(`${total - fails}/${total} lot checks pass${fails ? `, ${fails} FAIL` : ""}`);
process.exit(fails ? 1 : 0);
