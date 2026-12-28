/**
 * Thread cards (MAIN.xlsx) tests — run: node tests/cards.test.js
 *  A. Every design in the real MAIN.xlsx (if present): the app card = the Excel card formulas
 *     (FILTER of the design's non-blank threads per column, needle n = the n-th), Patta and Back.
 *  B. Editing, copying, deleting, blouse type, card counts, dates.
 */
"use strict";
const fs = require("fs");
const path = require("path");
const XLSX = require("../js/vendor/xlsx.full.min.js");
const Cards = require("../js/cards.js");

const sections = [];
let cur;
const section = (name) => { cur = { name, pass: 0, fail: 0, samples: [] }; sections.push(cur); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function check(label, got, want) {
  if (same(got, want)) cur.pass++;
  else { cur.fail++; if (cur.samples.length < 8) cur.samples.push(`${label}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); }
}

section("A. Real MAIN.xlsx: every design's card = the Excel card");
{
  const file = ["C:/Users/jay/Downloads/MAIN.xlsx", path.join(__dirname, "fixtures/main.xlsx")].find((f) => fs.existsSync(f));
  if (!file) check("MAIN.xlsx present (skipped)", true, true);
  else {
    const wb = XLSX.read(fs.readFileSync(file), { type: "buffer" });
    const p = Cards.parseMain(wb, XLSX);
    check("Read", p.ok, true);
    check("153 designs, 748 thread lines", [p.stats.designs, p.stats.threadRows], [153, 748]);
    check("Design 1033 typed twice (rows 196 and 271)", p.stats.duplicates, [{ no: "1033", rows: ["196", "271"] }]);
    check("106 designs without Back Blouse", p.stats.noBack.length, 106);
    check("Text design numbers", p.stats.textNos.slice().sort(), ["1028 COP", "121 LACE", "3097 D"]);
    const d = Cards.empty();
    Cards.applyImport(d, p, "MAIN.xlsx");
    // Oracle straight from the sheet, the way the Excel formulas work:
    // FILTER(column, (Design No. = D.No) * (column <> "")), INDEX n-th, trimmed text.
    const rows = XLSX.utils.sheet_to_json(wb.Sheets.Master, { header: 1, defval: "" }).slice(1);
    const key = (v) => String(v).trim().toUpperCase();
    const oracle = (no, colIdx) => rows.filter((r) => String(r[0]).trim() !== "" && key(r[0]) === no && String(r[colIdx]).trim() !== "").map((r) => String(r[colIdx]).replace(/\s+/g, " ").trim());
    let n = 0;
    for (const des of Cards.list(d)) {
      for (const [blouse, bi] of [["Patta", 3], ["Back", 4]]) {
        const c = Cards.card(des, blouse);
        const want = { p: oracle(des.no, 1), c: oracle(des.no, 2), bl: oracle(des.no, bi) };
        const count = Math.max(want.p.length, want.c.length, want.bl.length);
        check(`${des.no} ${blouse}: needles`, c.count, count);
        check(`${des.no} ${blouse}: Pallu/Skt`, c.needles.map((x) => x.p).filter(Boolean), want.p);
        check(`${des.no} ${blouse}: C`, c.needles.map((x) => x.c).filter(Boolean), want.c);
        check(`${des.no} ${blouse}: blouse`, c.needles.map((x) => x.blouse).filter(Boolean), want.bl);
        check(`${des.no}: fits the 18-needle card`, count <= Cards.MAX_NEEDLES, true);
        n++;
      }
      const first = rows.find((r) => key(r[0]) === des.no && String(r[5]).trim() !== "");
      check(`${des.no}: bobbin`, des.bobbin, first ? String(first[5]).trim().toUpperCase() : "");
    }
    check("Cards checked", n, 306);
    check("Imported designs: usual counts, blouse from the threads", [Cards.list(d).every((x) => x.qty.cp === 1 && x.qty.b === 1 && x.qty.pallu === 8 && x.qty.skt === 12), Cards.list(d).every((x) => x.blouse === (Cards.column(x, "pa").length || !Cards.column(x, "b").length ? "Patta" : "Back"))], [true, true]);
    const c3116 = Cards.card(Cards.get(d, "3116"), "Patta");
    check("Example 3116: 1 needle, M327 VISCO+", [c3116.count, c3116.needles[0].p, Cards.get(d, 3116).bobbin], [1, "M327 VISCO+", "CHIKU"]);
    check("Biggest design is 3066 with 12 needles", Math.max(...Cards.list(d).map(Cards.needleCount)), 12);
    check("Search 3097 finds 3097 and 3097 D", Cards.search(d, "3097").map((x) => x.no), ["3097", "3097 D"]);
    check("Search is not case sensitive", Cards.search(d, "121 lace").map((x) => x.no), ["121 LACE"]);
  }
}

section("B. Edit, copy, delete, blouse and card counts (owner, 5 Dec 2026)");
{
  const d = Cards.empty();
  const Q = { cp: 1, b: 1, pallu: 8, skt: 12 };
  const base = { blouse: "Patta", qty: Q };
  check("Needs a number", Cards.saveDesign(d, null, { ...base, no: " ", rows: [{ p: "A", pa: "X" }] }).ok, false);
  check("Needs a thread", Cards.saveDesign(d, null, { ...base, no: "500", rows: [{ p: " " }] }).ok, false);
  check("Needs Patta or Back chosen", Cards.saveDesign(d, null, { qty: Q, no: "500", rows: [{ p: "A", pa: "X" }] }).error, "Choose Patta Blouse, Back Blouse, Allover or Allover Blouse.");
  check("Back chosen with no Back thread still saves (owner, 22 Dec 2026)", Cards.saveDesign(Cards.empty(), null, { ...base, blouse: "Back", no: "500", rows: [{ p: "A", pa: "X" }] }).ok, true);
  check("Counts must be numbers 0 to 999", [Cards.saveDesign(d, null, { ...base, qty: { ...Q, skt: "1.5.2" }, no: "500", rows: [{ p: "A", pa: "X" }] }).error, Cards.saveDesign(d, null, { ...base, qty: { ...Q, skt: "abc" }, no: "500", rows: [{ p: "A", pa: "X" }] }).ok, Cards.saveDesign(d, null, { ...base, qty: { ...Q, cp: "" }, no: "500", rows: [{ p: "A", pa: "X" }] }).ok, Cards.saveDesign(d, null, { ...base, qty: { ...Q, pallu: 1000 }, no: "500", rows: [{ p: "A", pa: "X" }] }).ok], ["SKT: type a number from 0 to 999, like 8 or 1.5, or X when it is not worked.", false, false, false]);
  { // decimals like 1.5 are allowed (owner, 19 Dec 2026)
    const d2 = Cards.empty();
    const r2 = Cards.saveDesign(d2, null, { ...base, qty: { ...Q, cp: "1.5", skt: ".5" }, no: "501", rows: [{ p: "A", pa: "X" }] });
    check("Counts allow decimals like 1.5", [r2.ok, Cards.get(d2, "501").qty.cp, Cards.get(d2, "501").qty.skt], [true, 1.5, 0.5]);
  }
  { // design note, printed in the card NOTE box (owner, 19 Dec 2026)
    const d3 = Cards.empty();
    const mk = (extra) => ({ ...base, qty: Q, no: "600", rows: [{ p: "A", pa: "X" }], ...extra });
    // Owner, 26 Dec 2026: the card NOTE box is always empty. A design never keeps a note, old ones are dropped on load.
    Cards.saveDesign(d3, null, mk({ cardNote: "  use   gold  zari " }));
    const saved = "cardNote" in Cards.get(d3, "600");
    const cp = Cards.copyDesign(d3, "600", "601");
    const copied = cp.ok && "cardNote" in Cards.get(d3, "601");
    const old = JSON.parse(JSON.stringify(d3)); old.designs["600"].cardNote = "No khata in the Excel";
    const back = Cards.ensureShape(old);
    check("No design note: not saved, not copied, old one dropped on load", [saved, copied, "cardNote" in back.designs["600"]], [false, false, false]);
  }
  { // note typed in the design editor (owner, 28 Dec 2026)
    const e = Cards.empty(), mk = (x) => ({ ...base, qty: Q, no: "610", rows: [{ p: "A", pa: "X" }], ...x }), of = (no) => Cards.get(e, no).remark;
    Cards.saveDesign(e, null, mk({ remark: "  use   gold  zari " }));
    Cards.saveDesign(e, "610", mk({})); const kept = of("610");
    Cards.copyDesign(e, "610", "611");
    Cards.saveDesign(e, "610", mk({ no: "612", remark: "use gold zari" }));
    check("Design note: saved, kept when not sent, copied, moves with a new number", [kept, of("611"), of("612")], ["use gold zari", "use gold zari", "use gold zari"]);
    check("Design note: loads back", Cards.ensureShape(JSON.parse(JSON.stringify(e))).designs["611"].remark, "use gold zari");
    Cards.applyImport(e, { designs: { "611": { no: "611", rows: [] }, "613": { no: "613", rows: [] } }, stats: {} }, "MAIN.xlsx");
    check("Design note: stays when MAIN.xlsx is loaded again", [of("611"), of("613")], ["use gold zari", undefined]);
    Cards.saveDesign(e, "611", mk({ no: "611", remark: " " })); check("Design note: cleared", "remark" in Cards.get(e, "611"), false);
  }
  const r = Cards.saveDesign(d, null, { blouse: "Patta", qty: { cp: "2", b: " 1 ", pallu: 6, skt: "10" }, no: " 500 ", bobbin: "white", rows: [{ p: " R1 ", c: "C1", pa: "", b: "" }, { p: "", c: "", pa: "", b: "" }, { p: "R2", c: "", pa: "P1", b: "" }] });
  check("Saved, trimmed, empty line dropped", [r.ok, r.design.no, r.design.bobbin, r.design.rows.length, r.design.blouse, r.design.qty], [true, "500", "WHITE", 2, "Patta", { cp: 2, b: 1, pallu: 6, skt: 10 }]);
  check("The card prints the design's own counts", Cards.legend(Cards.get(d, 500)), ["C-PALLU = 2", "BLOUSE = 1", "PALLU = 6", "SKT = 10"]);
  {
    // X = not worked: saved as X and left off the print card (owner, 22 Dec 2026)
    const dx = Cards.empty();
    const rx = Cards.saveDesign(dx, null, { blouse: "Patta", qty: { cp: "x", b: "1", pallu: " X ", skt: "12" }, no: "800", rows: [{ p: "A" }] });
    check("Counts: X (any case, any box) saves as X", [rx.ok, rx.design.qty], [true, { cp: "X", b: 1, pallu: "X", skt: 12 }]);
    check("Counts: X boxes are not printed", Cards.legend(rx.design), ["BLOUSE = 1", "SKT = 12"]);
    check("Counts: X in BLOUSE too", Cards.legend(Cards.saveDesign(dx, null, { blouse: "Back", qty: { cp: 1, b: "x", pallu: 8, skt: 12 }, no: "801", rows: [{ p: "A" }] }).design), ["C-PALLU = 1", "PALLU = 8", "SKT = 12"]);
    check("Counts: all X = nothing printed", Cards.legend(Cards.saveDesign(dx, null, { blouse: "Patta", qty: { cp: "X", b: "X", pallu: "X", skt: "X" }, no: "802", rows: [{ p: "A" }] }).design), []);
    check("Counts: XX or a word in C-PALLU / PALLU / SKT still refused", [Cards.saveDesign(dx, null, { blouse: "Patta", qty: { cp: "xx", b: 1, pallu: 8, skt: 12 }, no: "803", rows: [{ p: "A" }] }).ok,
      Cards.saveDesign(dx, null, { blouse: "Patta", qty: { cp: 1, b: 1, pallu: "ALL", skt: 12 }, no: "803", rows: [{ p: "A" }] }).ok], [false, false]);
    check("Counts: X kept after reload", Cards.ensureShape(JSON.parse(JSON.stringify(dx))).designs["800"].qty, { cp: "X", b: 1, pallu: "X", skt: 12 });
    check("Counts: decimals and whole numbers still fine", Cards.saveDesign(dx, null, { blouse: "Patta", qty: { cp: "1.5", b: "2", pallu: "8", skt: "12.25" }, no: "804", rows: [{ p: "A" }] }).design.qty, { cp: 1.5, b: 2, pallu: 8, skt: 12.25 });
  }
  check("Card skips blanks like the Excel FILTER", Cards.card(Cards.get(d, 500), "Patta").needles, [{ n: 1, p: "R1", c: "C1", blouse: "P1" }, { n: 2, p: "R2", c: "", blouse: "" }]);
  check("Back Blouse empty → warning", Cards.checks(Cards.get(d, "500")).includes("No Back Blouse threads"), true);
  check("Same number twice refused", Cards.saveDesign(d, null, { ...base, no: "500", rows: [{ p: "X", pa: "Y" }] }).ok, false);
  const many = Array.from({ length: 19 }, (_, i) => ({ p: "T" + i, pa: "P" }));
  check("More than 18 needles refused", Cards.saveDesign(d, null, { ...base, no: "501", rows: many }).ok, false);
  const back = Cards.saveDesign(d, null, { blouse: "Back", qty: Q, no: "600", rows: [{ p: "A", b: "BK1" }] });
  check("Back Blouse design", [back.ok, back.design.blouse, Cards.card(back.design, back.design.blouse).needles[0].blouse], [true, "Back", "BK1"]);
  // Allover (owner, 13 Dec 2026): only Pallu / SKT is printed
  const allo = Cards.saveDesign(d, null, { blouse: "Allover", qty: Q, no: "650", rows: [{ p: "A1", c: "C1" }, { p: "", c: "C2" }, { p: "A2" }] });
  check("Allover design saved", [allo.ok, allo.design.blouse], [true, "Allover"]);
  check("Allover card: Pallu / SKT only", [Cards.card(allo.design, "Allover").count, Cards.card(allo.design, "Allover").needles.map((x) => x.p), Cards.card(allo.design, "Allover").blouseLabel, Cards.card(allo.design, "Allover").allover], [2, ["A1", "A2"], "Allover", true]);
  check("Allover needs a Pallu / SKT thread", Cards.saveDesign(d, null, { blouse: "Allover", qty: Q, no: "651", rows: [{ c: "C1", pa: "P" }] }).ok, false);
  check("Allover kept after reload", Cards.ensureShape(JSON.parse(JSON.stringify(d))).designs["650"].blouse, "Allover");
  check("Summary counts Allover apart", [Cards.summary(d).allover, Cards.summary(d).back], [1, 1]);
  // BLOUSE count (was B): a number or a word like ALLOVER; the other counts stay numbers (owner, 19 Dec 2026)
  {
    const e = Cards.empty(), R = [{ p: "A", pa: "X" }];
    let nn = 800; const sv = (q) => Cards.saveDesign(e, null, { blouse: "Patta", no: String(nn++), rows: R, qty: { ...Q, ...q } });
    check("Count names", Cards.QTY.map(([, l]) => l), ["C-PALLU", "BLOUSE", "PALLU", "SKT"]);
    check("BLOUSE takes a word, saved in capitals", [sv({ b: " all over " }).design.qty.b, Cards.legend(sv({ b: "allover" }).design)[1]], ["ALL OVER", "BLOUSE = ALLOVER"]);
    check("BLOUSE takes 1.5", sv({ b: "1.5" }).design.qty.b, 1.5);
    check("BLOUSE word over 12 letters refused", sv({ b: "ABCDEFGHIJKLM" }).error, "BLOUSE: type a number like 1 or 1.5, a word like ALLOVER (12 letters at most), or X when it is not worked.");
    check("BLOUSE empty refused", sv({ b: "" }).ok, false);
    check("C-PALLU, PALLU, SKT: numbers or X only (no words)", [sv({ cp: "ALL" }).error, sv({ pallu: "x" }).ok, sv({ skt: "ALLOVER" }).ok], ["C-PALLU: type a number from 0 to 999, like 8 or 1.5, or X when it is not worked.", true, false]);
    const kept = sv({ b: "allover" }).design.no;
    check("BLOUSE word kept after reload", Cards.ensureShape(JSON.parse(JSON.stringify(e))).designs[kept].qty.b, "ALLOVER");
    check("Broken saved BLOUSE → usual 1", Cards.normQty({ cp: 1, b: "#?", pallu: 8, skt: 12 }).b, 1);
  }
  // Allover Blouse (owner, 19 Dec 2026): blouse column becomes Front Blouse · Back Blouse · Sleeve 1 · Sleeve 2
  {
    const e = Cards.empty();
    const ab = Cards.saveDesign(e, null, { blouse: "AlloverBlouse", qty: Q, no: "700", bobbin: "white", cardNote: "x",
      rows: [{ p: "P1", c: "C1", fb: "F1", b: "B1", s1: "S1", s2: "T1", ao: "A9" }, { p: "P2", c: "", fb: "F2", b: "", s1: "S1B", s2: "" }, { p: "", fb: "F3" }, { p: "", c: "", pa: "", b: "", fb: "", s1: "", s2: "" }] });
    check("Allover Blouse design saved", [ab.ok, ab.design.blouse, ab.design.rows.length], [true, "AlloverBlouse", 3]);
    check("Allover Blouse label", Cards.BLOUSE_LABEL.AlloverBlouse, "Allover Blouse");
    const k = Cards.card(ab.design, "AlloverBlouse");
    check("Allover Blouse card: 5 blouse columns in order", k.abCols, ["Front Blouse", "Back Blouse", "Sleeve 1", "Sleeve 2", "Allover"]);
    check("Allover Blouse card: needles, each column on its own", [k.count, k.blouseLabel, k.needles.map((x) => [x.p, x.c, ...x.ab])],
      [3, "Allover Blouse", [["P1", "C1", "F1", "B1", "S1", "T1", "A9"], ["P2", "", "F2", "", "S1B", "", ""], ["", "", "F3", "", "", "", ""]]]);
    check("Allover Blouse card keeps the counts (not Allover)", [!!k.allover, Cards.legend(ab.design).length], [false, 4]);
    check("Allover Blouse needle count", Cards.needleCount(ab.design), 3);
    check("Empty extra boxes are not kept on a row", Object.keys(ab.design.rows[1]).sort(), ["b", "c", "fb", "p", "pa", "s1"]);
    check("Allover Blouse with only Pallu / SKT saves (owner, 22 Dec 2026)", Cards.saveDesign(e, null, { blouse: "AlloverBlouse", qty: Q, no: "701", rows: [{ p: "P" }] }).ok, true);
    check("Patta / Back with only Pallu / SKT saves too", [Cards.saveDesign(e, null, { blouse: "Patta", qty: Q, no: "705", rows: [{ p: "P" }] }).ok, Cards.saveDesign(e, null, { blouse: "Back", qty: Q, no: "706", rows: [{ p: "P" }] }).ok], [true, true]);
    check("Allover Blouse: Allover column alone is enough", Cards.saveDesign(e, null, { blouse: "AlloverBlouse", qty: Q, no: "704", rows: [{ ao: "Q" }] }).ok, true);
    check("Allover Blouse: Sleeve 2 alone is enough", Cards.saveDesign(e, null, { blouse: "AlloverBlouse", qty: Q, no: "702", rows: [{ s2: "Z" }] }).ok, true);
    const re = Cards.ensureShape(JSON.parse(JSON.stringify(e)));
    check("Allover Blouse kept after reload", [re.designs["700"].blouse, re.designs["700"].rows[0]], ["AlloverBlouse", { p: "P1", c: "C1", pa: "", b: "B1", fb: "F1", s1: "S1", s2: "T1", ao: "A9" }]);
    check("Lost blouse with only front / sleeve threads → Allover Blouse", Cards.ensureShape({ designs: { "9": { no: "9", rows: [{ p: "A", s1: "S" }] } } }).designs["9"].blouse, "AlloverBlouse");
    check("Copy keeps the four columns", (() => { const r = Cards.copyDesign(e, "700", "703"); return [r.ok, r.design.blouse, r.design.rows[0]]; })(),
      [true, "AlloverBlouse", { p: "P1", c: "C1", pa: "", b: "B1", fb: "F1", s1: "S1", s2: "T1", ao: "A9" }]);
    check("Thread list has front / sleeve threads", ["F1", "S1B", "T1"].every((t) => Cards.threads(e).includes(t)), true);
    check("Summary counts Allover Blouse apart", [Cards.summary(e).alloverBlouse, Cards.summary(e).allover], [5, 0]); // 701 (Pallu only) now saves too
    check("Only Pallu / SKT on an Allover Blouse design is not flagged", Cards.checks({ ...ab.design, rows: [{ p: "A", c: "", pa: "", b: "" }] }).includes("No Allover Blouse threads"), false);
    check("Patta card of the same design ignores front / sleeves", Cards.card(ab.design, "Patta").needles.map((x) => [x.p, x.blouse]), [["P1", ""], ["P2", ""]]);
    check("Back card uses its Back Blouse column", Cards.card(ab.design, "Back").needles[0].blouse, "B1");
    check("Old Patta rows keep the Excel shape", Object.keys(Cards.ensureShape({ designs: { "8": { no: "8", rows: [{ p: "A", c: "B", pa: "C", b: "" }] } } }).designs["8"].rows[0]), ["p", "c", "pa", "b"]);
  }
  Cards.deleteDesign(d, "650");
  check("Rename keeps blouse and counts", [Cards.saveDesign(d, "500", { ...Cards.get(d, 500), no: "500A" }).ok, !!Cards.get(d, "500"), Cards.get(d, "500a").qty.cp], [true, false, 2]);
  check("Copy keeps blouse and counts", [Cards.copyDesign(d, "500A", "777").ok, Cards.get(d, "777").rows.length, Cards.get(d, "777").qty, Cards.get(d, "777").blouse], [true, 2, { cp: 2, b: 1, pallu: 6, skt: 10 }, "Patta"]);
  check("Copy onto an existing number refused", Cards.copyDesign(d, "500A", "777").ok, false);
  check("Delete", [Cards.deleteDesign(d, "777"), !!Cards.get(d, "777")], [true, false]);
  check("Summary", Cards.summary(d), { designs: 2, needles: 3, patta: 1, back: 1, allover: 0, alloverBlouse: 0, bobbins: 1 });
  check("Date like the Excel card", [Cards.fmtDate("2026-12-03"), Cards.fmtDate("2027-01-09"), Cards.fmtDate("")], ["03-Dec-26", "09-Jan-27", ""]);
  // Older saved data: printed cards dropped, blouse guessed, the usual counts added
  const old = Cards.ensureShape({ v: 1, history: [{ no: "1" }], designs: { 9: { no: 9, rows: [{ p: "A", b: "B1" }] }, 8: { no: 8, rows: [{ p: "A", pa: "P1", b: "B1" }] } } });
  check("Old data: no printed cards, blouse guessed, counts 1/1/8/12", [old.history, old.designs[9].blouse, old.designs[8].blouse, old.designs[9].qty], [undefined, "Back", "Patta", { cp: 1, b: 1, pallu: 8, skt: 12 }]);
  // Save and load through storage
  const mem = { v: {}, getItem(k) { return this.v[k] ?? null; }, setItem(k, x) { this.v[k] = String(x); } };
  check("Save", Cards.save(d, mem), true);
  const back2 = Cards.load(mem);
  check("Load gives the same designs", [Object.keys(back2.designs), back2.designs["500A"].qty, back2.designs["600"].blouse], [Object.keys(d.designs), { cp: 2, b: 1, pallu: 6, skt: 10 }, "Back"]);
  check("Broken saved data → empty list, no crash", Cards.load({ getItem: () => "{bad" }).designs, {});
}

section("C. Card fields: add, rename, delete, move; the card prints from the list");
{
  const L = Cards.defaultLayout();
  check("Excel card fields in order", L.fields.map((f) => f.label), ["PARTY", "Party Challan No.", "Piece", "D. No.", "Date", "Signature", "BOBIN", "PCS", "COLOUR", "TON TO TON", "NOTE"]);
  check("Excel card: 9 side lines, head 7, side 3, note", [L.sideRows, Cards.headFields(L).length, Cards.sideFields(L).map((f) => f.label), Cards.noteField(L).label], [9, 7, ["PCS", "COLOUR", "TON TO TON"], "NOTE"]);
  check("Default list is valid", Cards.checkLayout(L).ok, true);
  const edit = (fn) => { const x = JSON.parse(JSON.stringify(L)); fn(x); return Cards.checkLayout(x); };
  // add
  const added = edit((x) => x.fields.push({ label: "Machine", kind: "text" }));
  check("Add a field: gets an id", [added.ok, added.layout.fields.length, !!added.layout.fields[11].id], [true, 12, true]);
  // rename (dno can be renamed)
  check("Rename design number field", edit((x) => { x.fields[3].label = "Design"; }).layout.fields[3].label, "Design");
  // delete
  check("Delete PCS", edit((x) => x.fields.splice(7, 1)).layout.fields.map((f) => f.id).includes("pcs"), false);
  check("Delete the note box: no note", Cards.noteField(edit((x) => x.fields.splice(10, 1)).layout), null);
  check("Delete all side columns", Cards.sideFields(edit((x) => x.fields.splice(7, 3)).layout).length, 0);
  // move
  check("Move Date to the top", edit((x) => x.fields.unshift(x.fields.splice(4, 1)[0])).layout.fields[0].label, "Date");
  // refused
  check("Design number cannot be deleted", edit((x) => x.fields.splice(3, 1)), { ok: false, error: "The card needs exactly one design number field." });
  check("Bobbin cannot be deleted", edit((x) => x.fields.splice(6, 1)).ok, false);
  check("Two design numbers refused", edit((x) => x.fields.push({ label: "D2", kind: "dno" })).ok, false);
  check("Empty name refused", edit((x) => { x.fields[0].label = "  "; }).error, "Field 1 (Typed text) needs a name.");
  check("Same name twice refused (any case)", edit((x) => x.fields.push({ label: "party", kind: "text" })).ok, false);
  check("Name over 30 letters refused", edit((x) => { x.fields[0].label = "x".repeat(31); }).ok, false);
  check("Unknown kind refused", edit((x) => { x.fields[0].kind = "photo"; }).ok, false);
  check("Two notes refused", edit((x) => x.fields.push({ label: "NOTE 2", kind: "note" })).ok, false);
  check("Five side columns allowed", edit((x) => { x.fields.push({ label: "S4", kind: "side" }, { label: "S5", kind: "side" }); }).ok, true);
  check("Sixth side column refused", edit((x) => { x.fields.push({ label: "S4", kind: "side" }, { label: "S5", kind: "side" }, { label: "S6", kind: "side" }); }).ok, false);
  check("Side lines 1..20", [edit((x) => { x.sideRows = 0; }).ok, edit((x) => { x.sideRows = "20"; }).layout.sideRows, edit((x) => { x.sideRows = 2.5; }).ok], [false, 20, false]);
  check("Duplicate ids repaired", (() => { const r = edit((x) => x.fields.push({ id: "party", label: "Other", kind: "text" })); return r.layout.fields[11].id !== "party"; })(), true);
  // repair of saved data
  check("Missing layout → Excel card", Cards.normLayout(undefined), L);
  check("Broken layout → Excel card", Cards.normLayout({ fields: [{ kind: "zzz" }] }), L);
  const lost = Cards.normLayout({ sideRows: 5, fields: [{ id: "a", label: "PARTY", kind: "text" }] });
  check("Saved list without design number / bobbin: both added back", [lost.sideRows, lost.fields.map((f) => f.kind)], [5, ["text", "text", "dno", "bobbin"]]);
  check("Saved list from before 17 Dec 2026 gets Challan No. after PARTY, no Khata", lost.fields.map((f) => f.label).slice(0, 2), ["PARTY", "Party Challan No."]);
  check("Card saved with Challan No. only (cv 1) gets no Khata", Cards.normLayout({ sideRows: 9, cv: 1, fields: [{ id: "a", label: "PARTY", kind: "text" }, { id: "challan", label: "Party Challan No.", kind: "text" }, { id: "d", label: "D", kind: "dno" }, { id: "b", label: "B", kind: "bobbin" }] }).fields.map((f) => f.label), ["PARTY", "Party Challan No.", "D", "B"]);
  check("Card saved with Khata (cv 2) loses it once", Cards.normLayout({ sideRows: 9, cv: 2, fields: [{ id: "a", label: "PARTY", kind: "text" }, { id: "khata", label: "Khata", kind: "text" }, { id: "d", label: "D", kind: "dno" }, { id: "b", label: "B", kind: "bobbin" }] }).fields.map((f) => f.label), ["PARTY", "D", "B"]);
  check("Khata field added again by the owner (cv 3) stays", Cards.normLayout({ sideRows: 9, cv: 3, fields: [{ id: "khata", label: "Khata", kind: "text" }, { id: "d", label: "D", kind: "dno" }, { id: "b", label: "B", kind: "bobbin" }] }).fields.length, 3);
  check("Challan No. deleted by the owner stays deleted", Cards.normLayout({ sideRows: 9, cv: 2, fields: [{ id: "a", label: "PARTY", kind: "text" }, { id: "d", label: "D", kind: "dno" }, { id: "b", label: "B", kind: "bobbin" }] }).fields.length, 3);
  check("Old saved data gets the Excel card fields", Cards.ensureShape({ v: 2, designs: {} }).layout, L);
  // print rows (job-ticket card, 13 Dec 2026): head strip 1.6 per line of 3 fields (at least 2 lines) + counts 1
  // + needle heading 1 + max(needles, side lines × 0.8) + note 2
  check("Card rows: 12 needles", Cards.cardRows(L, 12), 3.2 + 1 + 1 + 12 + 2);
  check("Card rows: 0 needles, the 9-line side table sets the body", Cards.cardRows(L, 0), 3.2 + 1 + 1 + 7.2 + 2);
  const tall = edit((x) => { x.sideRows = 20; x.fields.splice(10, 1); }).layout;
  check("Card rows: long side table wins", Cards.cardRows(tall, 2), 3.2 + 1 + 1 + 16);
  const small = edit((x) => { x.fields = x.fields.filter((f) => f.kind === "dno" || f.kind === "bobbin"); }).layout;
  check("Card rows: head strip is at least 2 lines (big design number)", Cards.cardRows(small, 3), 3.2 + 1 + 1 + 3);
  // stored with the designs
  const mem = { v: {}, getItem(k) { return this.v[k] ?? null; }, setItem(k, x) { this.v[k] = String(x); } };
  const d = Cards.empty(); d.layout = added.layout;
  Cards.save(d, mem);
  check("Field list saved and loaded", Cards.load(mem).layout.fields.map((f) => f.label).pop(), "Machine");
}

section("D. Thread list for the needle boxes (owner, 5 Dec 2026)");
{
  const d = Cards.empty(), Q = { cp: 1, b: 1, pallu: 8, skt: 12 };
  Cards.saveDesign(d, null, { blouse: "Patta", qty: Q, no: "1", rows: [{ p: "10", c: " 8 ", pa: "R2" }, { p: "8", c: "", pa: "" }] });
  Cards.saveDesign(d, null, { blouse: "Back", qty: Q, no: "2", rows: [{ p: "R10", c: "9", b: "BK1" }] });
  check("Every part, once each, in number order", Cards.threads(d), ["8", "9", "10", "BK1", "R2", "R10"]);
  check("No designs → empty list", Cards.threads(Cards.empty()), []);
  // Owner, 6 Dec 2026: needle box search, best match first
  const T = ["04 VISCO+", "25 V+/48-D ROYAL", "48-D:-ROYAL", "48D ROYAL", "427 KOMAL", "534 G+", "1414:-V+", "4076 GERMAN MUSTURD", "K422 D KIRAN", "M441 VISCO+", "M419 VISCO+", "160 POLRAC", "9049 G+/358 SHRADHA", "N294 ROYAL", "YWD JARI AKSHARLON"];
  check("'4': same code, then starts with 4, then code starts with 4, then a word, then anywhere", Cards.rankThreads(T, "4"),
    ["04 VISCO+", "48-D:-ROYAL", "48D ROYAL", "427 KOMAL", "4076 GERMAN MUSTURD", "K422 D KIRAN", "M419 VISCO+", "M441 VISCO+", "25 V+/48-D ROYAL", "534 G+", "1414:-V+", "9049 G+/358 SHRADHA", "N294 ROYAL"]);
  check("'48d' finds both spellings first", Cards.rankThreads(T, "48d").slice(0, 2), ["48-D:-ROYAL", "48D ROYAL"]);
  check("'422' → K422 D KIRAN first", Cards.rankThreads(T, "422")[0], "K422 D KIRAN");
  check("'royal' → every ROYAL thread, a word start", Cards.rankThreads(T, "royal"), ["25 V+/48-D ROYAL", "48-D:-ROYAL", "48D ROYAL", "N294 ROYAL"]);
  check("Two words must both match ('358 shr')", Cards.rankThreads(T, "358 shr"), ["9049 G+/358 SHRADHA"]);
  check("Nothing typed → nothing", Cards.rankThreads(T, "  "), []);
}

let total = 0, failed = 0;
for (const s of sections) {
  total += s.pass + s.fail; failed += s.fail;
  console.log(`${s.fail ? "FAIL" : "PASS"}  ${s.name} — ${s.pass}/${s.pass + s.fail}`);
  s.samples.forEach((x) => console.log("      " + x));
}
console.log(`\n${total - failed}/${total} thread card checks pass${failed ? `, ${failed} FAIL` : ""}`);
process.exit(failed ? 1 : 0);
