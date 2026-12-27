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
const data = {
  lots: { lots: [lot("L1", "ROMSHAY", "2888", 72), lot("L2", "RACHIT", "2888 LIGHT", 10, { po: "9", khata: "", prog: "" })] },
  jobwork: { lines: [line("J1", "MC", "ROMSHAY FABRICS", "2888", 60, 500, { costs: [{ kind: "job", worker: "GOPAL", challan: "41", work: 60, rate: 100 }] }),
    line("J2", "ST", "RACHIT FASHION", "2888", 12, 700)] },
  cards: { designs: { 2888: { no: "2888", bobbin: "COFFEE", rows: [{ p: "GOLD" }] } } },
};
const ix = S.build(data);
check("base number", [S.baseDno("2887 LIGHT"), S.baseDno("2887"), S.baseDno("AB 12")], ["2887", "2887", "AB 12"]);
const d = S.designPage(ix, "2888 light");
check("design page joins LIGHT and splits by party", [d.dno, d.variants, d.parties.length, d.pcsIn, d.billed, d.cards.length], ["2888", ["2888", "2888 LIGHT"], 2, 82, 72, 1]);
check("lot and bill spellings are one party", [d.parties[0].name, d.parties[0].lots.length, d.parties[0].lines.length], ["ROMSHAY FABRICS", 1, 1]);
const q = S.query(ix, "2888");
check("number: design first", [q.designs[0].dno, q.designs[0].lots, q.designs[0].lines], ["2888", 2, 2]);
check("party + number narrows", [S.query(ix, "rachit 2888").designs[0].lots, S.query(ix, "rachit 2888").designs[0].lines], [1, 1]);
check("challan", S.query(ix, "785").challans.map((c) => [c.po, c.party, c.lots.length, c.lines.length]), [["785", "ROMSHAY FABRICS", 1, 1]]);
check("bill by company", S.query(ix, "285").bills.map((b) => b.co).sort(), ["MC", "ST"]);
check("job challan", S.query(ix, "41").jobChallans.map((c) => c.worker), ["GOPAL"]);
check("worker", [S.query(ix, "gopal").workers.map((w) => w.name), S.workerPage(ix, "gopal").amount, S.workerPage(ix, "gopal").lots.length], [["GOPAL"], 6000, 1]);
check("colour", S.query(ix, "coffee").colours.map((c) => c.no), ["2888"]);
check("party page", [S.partyPage(ix, q.parties.length ? q.parties[0].key : ix.partyOf("romshay")) !== null, S.partyPage(ix, ix.partyOf("ROMSHAY")).pcsIn], [true, 72]);
const c = S.checks(ix);
check("checks", [c.less.map((r) => r.dno), c.more.map((r) => r.party), c.waiting.length], [["2888"], ["RACHIT FASHION"], 1]);
const fl = S.flow([lot("F1", "A", "1", 100, { deliveries: [{ id: "d", date: "2026-10-03", work: 30, plain: 5, short: 0 }] }), lot("F2", "A", "1", 40, { khata: "", prog: "" }), lot("F3", "A", "1", 20, { deliveries: [{ id: "e", date: "2026-10-03", work: 20, plain: 0, short: 0 }] }), lot("F4", "A", "1", 7, { done: "return" }), lot("F5", "A", "1", "2 THAN")], data.jobwork.lines);
check("where the pieces are", fl, { lots: 5, in: 167, waiting: 40, program: 65, delivered: 55, closed: 7, text: 1, billed: 72 });
check("empty query", S.query(ix, "  ").designs, []);

const lf = "C:/Users/jay/Downloads/LOT UPDATE 2026-27.xlsx", jd = "C:/Users/jay/Downloads/vihar";
if (fs.existsSync(lf) && fs.existsSync(jd)) {
  const jw = J.empty();
  for (const f of fs.readdirSync(jd).filter((f) => /Jobwork.*\.xlsx$/i.test(f))) J.applyBook(jw, J.parseBook(XLSX.read(fs.readFileSync(`${jd}/${f}`), { type: "buffer", cellFormula: true }), XLSX, J.coFromFile(f)), f);
  const wb = XLSX.read(fs.readFileSync(lf), { type: "buffer" });
  const lots = Lots.parseWorkbook(wb, XLSX, wb.SheetNames).lots.map((l, i) => ({ ...l, id: "L" + i }));
  const real = S.build({ lots: { lots }, jobwork: jw });
  const t0 = Date.now(), r = S.query(real, "2888");
  check("real: a search is quick", Date.now() - t0 < 500, true);
  check("real: design 2888 found", r.designs[0].dno, "2888");
  const rom = S.query(real, "romshay").parties[0];
  const page = S.partyPage(real, rom.key);
  check("real: ROMSHAY is one party", [page.names.includes("ROMSHAY"), page.names.includes("ROMSHAY FABRICS"), page.lots.length > 100, page.lines.length > 100], [true, true, true, true]);
  check("real: every lot belongs to one party", [...real.parties.values()].reduce((a, p) => a + p.lots.length, 0), lots.length);
}
console.log(`${pass}/${pass + fail} search checks ${fail ? "FAIL" : "pass"}`);
process.exit(fail ? 1 : 0);
