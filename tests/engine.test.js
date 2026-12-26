// Run: node tests/engine.test.js
// Owner's rule (M-1…M-9):
//   STITCH = range extra (0/100/200/300/400/500 from 4L/5L/5.5L/6L/6.5L) + ₹1 per full 1,000 stitches;
//            2+ operators: divided by the operators, rounded (owner, 30 Nov 2026).
//   FIX    = 1 operator: ₹650 + range bonus (650/750/850/950/1050/1150/1250 from 0/4L/5L/5.5L/6L/6.5L/7L).
//            2+ operators: shared amount (600 below 4L, then 700/800/900/1000/1100) ÷ operators, rounded (answers 1-B, 3-B).
//   FIX top-up (both): + ₹1 per full 1,000 stitches above the start of the range (none below 4L); for 2+ added before
//            sharing and counted from the start of the shared amount's range (7L counts from 6.5L, answer 2-B).
const assert = require("assert");
const path = require("path");
const { calcBonus, excelFormula } = require("../js/engine.js");
const rows = require(path.join(__dirname, "expected-june-2026.json"));

// Independent reference implementation of the owner's rule
function reference(r) {
  if (typeof r.stitch !== "number") return null;
  const mode = String(r.mode || "").toLowerCase();
  const n = Math.max(1, r.ops.filter((o) => o && String(o).trim()).length); // BANDH counted when dividing (owner, 5 Dec 2026)
  const R = (x) => Math.floor(x + 0.5 + 1e-9);
  if (mode === "stitch") {
    const s = r.stitch;
    const extra = s < 400000 ? 0 : s < 500000 ? 100 : s < 550000 ? 200 : s < 600000 ? 300 : s < 650000 ? 400 : 500;
    return n === 1 ? extra + Math.floor(s / 1000) : R((extra + Math.floor(s / 1000)) / n);
  }
  if (mode === "fixed") {
    const s = r.stitch;
    const start = s < 400000 ? null : s < 500000 ? 400000 : s < 550000 ? 500000 : s < 600000 ? 550000 : s < 650000 ? 600000 : s < 700000 ? 650000 : 700000;
    const top = start === null ? 0 : Math.floor((s - start) / 1000);
    if (n === 1) return (s < 400000 ? 650 : s < 500000 ? 750 : s < 550000 ? 850 : s < 600000 ? 950 : s < 650000 ? 1050 : s < 700000 ? 1150 : 1250) + top;
    const amt = s < 400000 ? 600 : s < 500000 ? 700 : s < 550000 ? 800 : s < 600000 ? 900 : s < 650000 ? 1000 : 1100;
    const sStart = start === 700000 ? 650000 : start; // 7L shares ₹1,100 with 6.5L, so it counts from 6.5L
    const sTop = sStart === null ? 0 : Math.floor((s - sStart) / 1000);
    return R((amt + sTop) / n);
  }
  return null;
}

let pass = 0, changedFromOldExcel = 0;
for (const r of rows) {
  const got = calcBonus(r).bonus;
  assert.strictEqual(got, reference(r), `Row ${r.machine} ${r.date} ${r.shift}`);
  pass++;
  if (got !== (r.expected ?? null)) changedFromOldExcel++;
}

// Hand-checked examples
const cases = [
  // STITCH: range extra + ₹1 per 1,000; 2+ operators share it, rounded
  [{ stitch: 422019, mode: "Stitch", ops: ["KALU"] }, 522],   // 100 + 422
  [{ stitch: 520432, mode: "Stitch", ops: ["A", "B"] }, 360], // (200 + 520) / 2
  [{ stitch: 350000, mode: "Stitch", ops: ["A"] }, 350],
  [{ stitch: 999, mode: "Stitch", ops: ["A"] }, 0],
  [{ stitch: 1999, mode: "stitch", ops: ["A"] }, 1],
  [{ stitch: 700000, mode: "Stitch", ops: ["A", "B", "C"] }, 400], // (500 + 700) / 3
  [{ stitch: 399999, mode: "Stitch", ops: ["A"] }, 399],
  [{ stitch: 400000, mode: "Stitch", ops: ["A"] }, 500],
  [{ stitch: 649999, mode: "Stitch", ops: ["A"] }, 1049],
  // FIX, 1 operator: ₹650 + range bonus + top-up.  FIX, 2+ operators: (old amount + top-up) shared
  [{ stitch: 350000, mode: "Fixed", ops: ["A"] }, 650],
  [{ stitch: 399999, mode: "Fixed", ops: ["A"] }, 650],
  [{ stitch: 399999, mode: "Fixed", ops: ["A", "B"] }, 300],     // 600 / 2 (answer 1-B)
  [{ stitch: 335015, mode: "Fixed", ops: ["BHABULI", "PRAKASH"] }, 300], // June M-3: 600 / 2, as in the Excel
  [{ stitch: 506022, mode: "Fixed", ops: ["BHABULI", "PRAKASH"] }, 403], // (800 + 6) / 2
  [{ stitch: 520432, mode: "Fixed", ops: ["A", "B", "C"] }, 273], // (800 + 20) / 3 = 273.33, rounded
  [{ stitch: 720000, mode: "Fixed", ops: ["A", "B"] }, 585],      // (1100 + 70 from 6.5L) / 2 (answer 2-B)
  [{ stitch: 400000, mode: "Fixed", ops: ["A"] }, 750],
  [{ stitch: 460053, mode: "Fixed", ops: ["TUNA"] }, 810],
  [{ stitch: 499999, mode: "Fixed", ops: ["A"] }, 849],
  [{ stitch: 520432, mode: "Fixed", ops: ["A", "B"] }, 410],
  [{ stitch: 550000, mode: "Fixed", ops: ["A"] }, 950],
  [{ stitch: 600095, mode: "Fixed", ops: ["A"] }, 1050],
  [{ stitch: 699999, mode: "Fixed", ops: ["A"] }, 1199],
  [{ stitch: 700000, mode: "Fixed", ops: ["A"] }, 1250],
  [{ stitch: 700000, mode: "Fixed", ops: ["A", "B"] }, 575],     // (1100 + 50) / 2
  [{ stitch: 489005, mode: "Fixed", ops: ["A", "B", "C"] }, 263], // (700 + 89) / 3 = 263
  [{ stitch: 560000, mode: "fixed", ops: ["A", "B"] }, 455],
  // 4 operators
  [{ stitch: 710999, mode: "Fixed", ops: ["A", "B", "C", "D"] }, 290], // (1100 + 60 from 6.5L) / 4
  [{ stitch: 520432, mode: "Fixed", ops: ["A", "B", "C", "D"] }, 205], // (800 + 20) / 4
  [{ stitch: 422019, mode: "Fixed", ops: ["A", "B", "C", "D"] }, 181], // (700 + 22) / 4 = 180.5, rounded
  [{ stitch: 422019, mode: "Stitch", ops: ["A", "B", "C", "D"] }, 131], // 522 / 4 = 130.5, rounded
  // No bonus
  [{ stitch: "x", mode: "Fixed", ops: ["A"] }, null],
  [{ stitch: null, mode: "", ops: ["A"] }, null],
  [{ stitch: 500000, mode: "", ops: ["A"] }, null],
];
for (const [input, want] of cases) assert.strictEqual(calcBonus(input).bonus, want, JSON.stringify(input));

// Export formula is the owner's rule
const f = excelFormula(3, "Day");
assert.ok(f.includes('IF(H3="Stitch",IF(COUNTA(I3:L3)<=1,IF(G3<400000,0,IF(G3<500000,100,IF(G3<550000,200,IF(G3<600000,300,IF(G3<650000,400,IF(G3<700000,500,500))))))+INT(G3/1000),ROUND(('), "Stitch part of the Excel formula (shared by 2+)");
assert.ok(f.includes('IF(H3="Fixed",IF(COUNTA(I3:L3)<=1,IF(G3<400000,650,IF(G3<500000,750,IF(G3<550000,850,IF(G3<600000,950,IF(G3<650000,1050,IF(G3<700000,1150,1250))))))+IF(G3<400000,0,INT((G3-IF(G3<400000,0,IF(G3<500000,400000,IF(G3<550000,500000,IF(G3<600000,550000,IF(G3<650000,600000,IF(G3<700000,650000,700000)))))))/1000)),'), "Fixed, 1 operator part of the Excel formula");
assert.ok(f.includes("ROUND((IF(G3<400000,600,IF(G3<500000,700,IF(G3<550000,800,IF(G3<600000,900,IF(G3<650000,1000,IF(G3<700000,1100,1100))))))+IF(G3<400000,0,"), "Fixed, 2+ operators part of the Excel formula");
assert.ok(f.includes("IF(G3<700000,650000,650000)"), "Fixed, 2+ operators: 7L top-up counts from 6.5L");
assert.ok(f.endsWith(')/1000)))/COUNTA(I3:L3),0)),"")))'), "Fixed, 2+ operators: top-up added before sharing, rounded");
assert.ok(excelFormula(7, "Night").includes('COUNTA(X7:AA7)'), "Night formula uses X:AA");
assert.ok(excelFormula(7, "Night").startsWith('IF(NOT(ISNUMBER(V7)),"",IF(W7="Stitch"'), "Night formula reads Stitch in V, mode in W");

console.log(`June 2026 rows calculated with the owner's rule: ${pass}/${rows.length} pass`);
console.log(`  (${changedFromOldExcel} of them give a different bonus than the old Excel formula — expected)`);
console.log(`Hand-checked examples: ${cases.length}/${cases.length} pass`);
console.log("Export formula: pass");
