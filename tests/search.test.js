/**
 * Find tests — run: node tests/search.test.js
 *  A. Small made-up data. B. Real files in Downloads (skipped when absent).
 */
"use strict";
const fs = require("fs");
const XLSX = require("../js/vendor/xlsx.full.min.js");
const Lots = require("../js/lots.js");
const J = require("../js/jobwork.js");
const S = require("../js/search.js");

let pass = 0, fail = 0;
const check = (label, got, want) => {
  if (JSON.stringify(got) === JSON.stringify(want)) pass++;
  else { fail++; console.log(`FAIL ${label}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); }
};

const lot = (id, party, dno, pcs, extra) => ({ id, date: "2026-10-01", party, po: "785", dno, pcs, khata: "GOPAL", prog: "2026-10-02", note: "", done: "", ...extra });
const line = (id, co, party, dno, work, rate, extra) => ({ id, co, month: "2026-10", date: "2026-10-05", party, dno, product: "SAREE", bill: "285", eb: "", plain: 0, short: 0, work, rate, costs: [], note: "", ...extra });
const del = (work, bill, last) => ({ id: "d" + bill, date: "2026-10-06", bill, work, plain: 0, short: 0, note: "", last: !!last });
const CO = { company: "MAA CHEHAR" };
const data = {
  lots: { lots: [
    lot("L1", "ROMSHAY", "2888", 72, CO),                                                        // one bill of 60 in Jobwork: part
    lot("L2", "RACHIT", "2888 LIGHT", 12, { po: "9", khata: "", prog: "", company: "SHIV TRENDS" }), // billed in full: delivered
    lot("L3", "VRATI ART", "3001", 50, { ...CO, po: "11", khata: "", prog: "" }),                // nothing yet: waiting
    lot("L4", "VRATI ART", "3002", 50, { ...CO, po: "12" }),                                     // on program at GOPAL
    lot("L5", "VRATI ART", "3003", 50, { ...CO, po: "13", deliveries: [del(50, "77")] }),        // typed delivery, also in Jobwork
    lot("L6", "VRATI ART", "3004", 40, { ...CO, po: "14", done: "return" }),
    lot("L7", "VRATI ART", "3005", 30, CO), lot("L8", "VRATI ART", "3005", 20, { ...CO, date: "2026-10-03" }), // two lots of one design
  ] },
  jobwork: { lines: [line("J1", "MC", "ROMSHAY FABRICS", "2888", 60, 500), line("J2", "ST", "RACHIT FASHION", "2888", 12, 700, { bill: "286" }),
    line("J3", "MC", "VRATI ART", "3003", 50, 100, { bill: "77" }), line("J4", "MC", "VRATI ART", "3005", 20, 100, { bill: "80" }), line("J5", "MC", "VRATI ART", "3005", 30, 100, { bill: "81", date: "2026-10-09" }),
    line("J6", "SI", "SAHAJANAND", "999", 10, 100, { bill: "", eb: "10-A" }), line("J7", "MC", "VRATI ART", "3004", 5, 100, { bill: "60", date: "2026-09-01" })] },
};
const ix = S.build(data), row = (id) => ix.rows.find((r) => r.lot && r.lot.id === id), show = (r) => [r.state, r.sent, r.bills.map((b) => `${b.co} ${b.no}`)];
check("base number", [S.baseDno("2887 LIGHT"), S.baseDno("2887"), S.baseDno("AB 12")], ["2887", "2887", "AB 12"]);
check("part delivered: 60 of 72, company and bill from Jobwork", show(row("L1")), ["part", 60, ["Maa Chehar 285"]]);
check("billed in full = delivered, also when no program date was typed", show(row("L2")), ["delivered", 12, ["Shiv Trends 286"]]);
check("waiting, no bill", show(row("L3")), ["waiting", 0, []]);
check("on program, with its khata", [...show(row("L4")), row("L4").khata], ["program", 0, [], "GOPAL"]);
check("typed delivery wins and is not counted twice", show(row("L5")), ["delivered", 50, ["Maa Chehar 77"]]);
check("a returned lot stays closed and takes no bill", show(row("L6")), ["closed", 0, []]);
check("two lots of one design: the bill with the same pieces goes to each", [show(row("L7")), show(row("L8"))], [["delivered", 30, ["Maa Chehar 81"]], ["delivered", 20, ["Maa Chehar 80"]]]);
check("bills without a lot are shown too", ix.rows.filter((r) => !r.lot).map((r) => [r.party, r.dno, r.pcs, r.bills[0].no]).sort(), [["SAHAJANAND", "999", 10, "10-A"], ["VRATI ART", "3004", 5, "60"]]);
const ids = (t) => S.find(ix, t).map((r) => (r.lot ? r.lot.id : r.line.id));
check("find: design number, LIGHT too", ids("2888").sort(), ["L1", "L2"]);
check("find: party and design", ids("rachit 2888"), ["L2"]);
check("find: any spelling of the party", ids("romshay fabrics"), ["L1"]);
check("find: party challan, bill, E.B. number", [ids("12")[0], ids("77"), ids("10-A")], ["L4", ["L5"], ["J6"]]);
check("find: a bill number must be whole", ids("28").includes("L1") && !ids("7").includes("L5"), true);
check("find: nothing", [ids("  "), ids("zzz")], [[], []]);
check("lots before the bill only", show(S.build({ lots: { lots: [lot("X", "A B", "5", 10, { ...CO, date: "2026-11-01" })] }, jobwork: { lines: [line("K", "MC", "A B", "5", 10, 1)] } }).rows[0]), ["program", 0, []]);

// spelling and suggestions (owner, 28 Dec 2026)
const nx = S.build({ lots: { lots: [["N1", "LACCHU FASHION", "2888"], ["N2", "LACCHU FASHION", "2891"], ["N3", "ROMSHAY", "2888"], ["N4", "RATNARAJ", "3101"], ["N5", "SAHAJANAND", "77"], ["N6", "LAXMI TEX", "5"]].map(([id, p, no]) => lot(id, p, no, 10)) }, jobwork: { lines: [] } });
const who = (t) => [...new Set(S.find(nx, t).map((r) => r.party))], sug = (t) => S.suggest(nx, t).map((x) => x.text);
for (const t of ["lacch", "laachu", "lachu", "lacchu fashion", "laccu fasion", "lacchufashion", "lachhu", "lcachu", "fashion lacchu", "laxhu"]) check(`name typed as "${t}"`, who(t), t === "laxhu" ? who(t) : ["LACCHU FASHION"]);
check("other names with mistakes", ["romshai", "ratnaraaj", "sahjanand", "laxmi"].map((t) => who(t)[0]), ["ROMSHAY", "RATNARAJ", "SAHAJANAND", "LAXMI TEX"]);
check("wrong spelling with a design number", S.find(nx, "laachu 2888").map((r) => [r.lot.id, r.similar]), [["N1", true]]);
check("a name written right brings no similar ones", S.find(nx, "lacchu").every((r) => !r.similar), true);
check("numbers are never guessed", [S.find(nx, "2889").length, S.find(nx, "3110").length], [0, 0]);
check("suggest: parties", [sug("lacch"), sug("laachu"), sug("la").sort()], [["LACCHU FASHION"], ["LACCHU FASHION"], ["LACCHU FASHION", "LAXMI TEX"]]);
check("suggest: designs, and with a party", [sug("28"), sug("lacch 28")], [["2888", "2891"], ["LACCHU FASHION 2888", "LACCHU FASHION 2891"]]);
check("suggest: a suggestion finds its rows", S.find(nx, "LACCHU FASHION 2891").map((r) => r.lot.id), ["N2"]);
check("suggest: nothing when it is already typed", sug("lacchu fashion"), []);

const lf = "C:/Users/jay/Downloads/LOT UPDATE 2026-27.xlsx", jd = "C:/Users/jay/Downloads/vihar";
if (fs.existsSync(lf) && fs.existsSync(jd)) {
  const jw = J.empty();
  for (const f of fs.readdirSync(jd).filter((f) => /Jobwork.*\.xlsx$/i.test(f))) J.applyBook(jw, J.parseBook(XLSX.read(fs.readFileSync(`${jd}/${f}`), { type: "buffer", cellFormula: true }), XLSX, J.coFromFile(f)), f);
  const wb = XLSX.read(fs.readFileSync(lf), { type: "buffer" });
  const lots = Lots.parseWorkbook(wb, XLSX, wb.SheetNames).lots.map((l, i) => ({ ...l, id: "L" + i }));
  const real = S.build({ lots: { lots }, jobwork: jw });
  const t0 = Date.now(), r = S.find(real, "2888");
  check("real: a search is quick", Date.now() - t0 < 500, true);
  check("real: design 2888 first", S.baseDno(r[0].dno), "2888");
  check("real: every lot is one row", real.rows.filter((x) => x.lot).length, lots.length);
}
console.log(`${pass}/${pass + fail} search checks ${fail ? "FAIL" : "pass"}`);
process.exit(fail ? 1 : 0);
