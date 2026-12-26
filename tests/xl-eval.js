// Tiny Excel formula evaluator, used only by the tests.
// Covers what the export writes: IF, INT, ROUND, MAX, SUM, COUNTA, ISNUMBER, NOT, COUNTIF, SUMIF, IFERROR, VLOOKUP (exact),
// comparisons, + - * /, cell refs, ranges and 'Sheet'!refs — with Excel's rules:
//   blank cell = 0 in maths and "" in text compares, text compares case-insensitively,
//   any number < any text, maths on text such as "x" gives #VALUE!, IF only evaluates the branch it takes.
"use strict";
const BLANK = Symbol("blank");
class XErr { constructor(code) { this.code = code; } toString() { return this.code; } }
const isErr = (v) => v instanceof XErr;

const colNum = (s) => [...s].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
const colName = (n) => { let s = ""; n++; while (n) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); } return s; };

function tokenize(s) {
  const t = []; let i = 0;
  while (i < s.length) {
    const c = s[i], rest = s.slice(i);
    if (c === " ") { i++; continue; }
    if (c === '"') {
      let j = i + 1, v = "";
      while (j < s.length) { if (s[j] === '"') { if (s[j + 1] === '"') { v += '"'; j += 2; continue; } break; } v += s[j++]; }
      t.push({ k: "str", v }); i = j + 1; continue;
    }
    let m = /^(?:'([^']+)'!|([A-Za-z0-9_]+)!)?\$?([A-Z]{1,3})\$?(\d+)(?::\$?([A-Z]{1,3})\$?(\d+))?/.exec(rest);
    if (m && s[i + m[0].length] !== "(") {
      t.push({ k: "ref", sheet: m[1] || m[2] || null, c1: m[3], r1: +m[4], c2: m[5] || m[3], r2: m[6] ? +m[6] : +m[4] });
      i += m[0].length; continue;
    }
    if (/[0-9.]/.test(c)) { m = /^[0-9]*\.?[0-9]+(E[+-]?\d+)?/i.exec(rest); t.push({ k: "num", v: Number(m[0]) }); i += m[0].length; continue; }
    m = /^[A-Z][A-Z0-9.]*/i.exec(rest);
    if (m) { t.push({ k: "fn", v: m[0].toUpperCase() }); i += m[0].length; continue; }
    const two = s.slice(i, i + 2);
    if (["<=", ">=", "<>"].includes(two)) { t.push({ k: "op", v: two }); i += 2; continue; }
    if ("=<>+-*/,()".includes(c)) { t.push({ k: "op", v: c }); i++; continue; }
    throw new Error(`Unexpected "${c}" in ${s}`);
  }
  return t;
}

function parse(tokens) {
  let p = 0;
  const peek = () => tokens[p], next = () => tokens[p++];
  const isOp = (v) => peek() && peek().k === "op" && peek().v === v;
  const CMP = ["=", "<", ">", "<=", ">=", "<>"];
  function expr() { let a = additive(); while (peek() && peek().k === "op" && CMP.includes(peek().v)) { const op = next().v; a = { t: "cmp", op, a, b: additive() }; } return a; }
  function additive() { let a = term(); while (isOp("+") || isOp("-")) { const op = next().v; a = { t: "bin", op, a, b: term() }; } return a; }
  function term() { let a = unary(); while (isOp("*") || isOp("/")) { const op = next().v; a = { t: "bin", op, a, b: unary() }; } return a; }
  function unary() { if (isOp("-")) { next(); return { t: "neg", a: unary() }; } if (isOp("+")) { next(); return unary(); } return primary(); }
  function primary() {
    const tk = next();
    if (!tk) throw new Error("Formula ends too early");
    if (tk.k === "num" || tk.k === "str") return { t: "lit", v: tk.v };
    if (tk.k === "ref") return { t: "ref", ...tk };
    if (tk.k === "fn") {
      if (!isOp("(") && /^(TRUE|FALSE)$/i.test(tk.v)) return { t: "lit", v: tk.v.toUpperCase() === "TRUE" };
      if (!isOp("(")) throw new Error(`Expected ( after ${tk.v}`);
      next();
      const args = [];
      if (!isOp(")")) { args.push(expr()); while (isOp(",")) { next(); args.push(expr()); } }
      if (!isOp(")")) throw new Error(`Missing ) for ${tk.v}`);
      next();
      return { t: "fn", name: tk.v, args };
    }
    if (tk.k === "op" && tk.v === "(") { const e = expr(); if (!isOp(")")) throw new Error("Missing )"); next(); return e; }
    throw new Error("Unexpected token " + JSON.stringify(tk));
  }
  const e = expr();
  if (p !== tokens.length) throw new Error("Unbalanced formula");
  return e;
}

function toNum(v) {
  if (isErr(v)) return v;
  if (v === BLANK) return 0;
  if (typeof v === "number") return v;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (typeof v === "string" && v.trim() !== "" && isFinite(Number(v))) return Number(v);
  return new XErr("#VALUE!");
}
function truthy(v) {
  if (isErr(v)) return v;
  if (typeof v === "boolean") return v;
  if (typeof v === "number") return v !== 0;
  if (v === BLANK) return false;
  return new XErr("#VALUE!");
}
function cmp(a, b) {
  if (a === BLANK) a = typeof b === "string" ? "" : typeof b === "boolean" ? false : 0;
  if (b === BLANK) b = typeof a === "string" ? "" : typeof a === "boolean" ? false : 0;
  const rank = (v) => (typeof v === "number" ? 0 : typeof v === "string" ? 1 : 2);
  if (rank(a) !== rank(b)) return rank(a) - rank(b);
  if (typeof a === "string") { a = a.toLowerCase(); b = b.toLowerCase(); }
  return a < b ? -1 : a > b ? 1 : 0;
}
const critMatch = (c, crit) =>
  typeof crit === "string" ? typeof c === "string" && c.toLowerCase() === crit.toLowerCase()
    : typeof crit === "number" ? c === crit : false;

function evaluate(node, ctx) {
  const scalar = (n) => { const v = ev(n); if (v && v.range) return v.cells.length === 1 ? v.cells[0] : new XErr("#VALUE!"); return v; };
  const list = (n) => { const v = ev(n); return v && v.range ? v.cells : [v]; };
  function ev(n) {
    switch (n.t) {
      case "lit": return n.v;
      case "ref": {
        const cells = [];
        for (let r = n.r1; r <= n.r2; r++) for (let c = colNum(n.c1); c <= colNum(n.c2); c++) cells.push(ctx.get(n.sheet, colName(c), r));
        return n.r1 === n.r2 && n.c1 === n.c2 ? cells[0] : { range: true, cells };
      }
      case "neg": { const a = toNum(scalar(n.a)); return isErr(a) ? a : -a; }
      case "bin": {
        const a = toNum(scalar(n.a)), b = toNum(scalar(n.b));
        if (isErr(a)) return a; if (isErr(b)) return b;
        if (n.op === "/" && b === 0) return new XErr("#DIV/0!");
        return n.op === "+" ? a + b : n.op === "-" ? a - b : n.op === "*" ? a * b : a / b;
      }
      case "cmp": {
        const a = scalar(n.a), b = scalar(n.b);
        if (isErr(a)) return a; if (isErr(b)) return b;
        const c = cmp(a, b);
        return { "=": c === 0, "<>": c !== 0, "<": c < 0, ">": c > 0, "<=": c <= 0, ">=": c >= 0 }[n.op];
      }
      case "fn": {
        const A = n.args;
        switch (n.name) {
          case "IF": { const c = truthy(scalar(A[0])); if (isErr(c)) return c; return c ? scalar(A[1]) : A.length > 2 ? scalar(A[2]) : false; }
          case "INT": { const x = toNum(scalar(A[0])); return isErr(x) ? x : Math.floor(x); }
          case "ROUND": {
            const x = toNum(scalar(A[0])), d = toNum(scalar(A[1]));
            if (isErr(x)) return x; if (isErr(d)) return d;
            const f = 10 ** d, r = Math.floor(Math.abs(x) * f + 0.5 + 1e-9) / f;
            return x < 0 ? -r : r;
          }
          case "MAX": { let m = -Infinity; for (const a of A) for (const x of list(a)) { const v = toNum(x); if (isErr(v)) return v; if (v > m) m = v; } return m === -Infinity ? 0 : m; }
          case "MIN": { let m = Infinity; for (const a of A) for (const x of list(a)) { const v = toNum(x); if (isErr(v)) return v; if (v < m) m = v; } return m === Infinity ? 0 : m; }
          case "SUM": { let t = 0; for (const a of A) for (const x of list(a)) { if (isErr(x)) return x; if (typeof x === "number") t += x; } return t; }
          case "COUNTA": return A.reduce((k, a) => k + list(a).filter((x) => x !== BLANK).length, 0);
          case "ISNUMBER": return typeof scalar(A[0]) === "number";
          case "AND": { let ok = true; for (const a of A) { const c = truthy(scalar(a)); if (isErr(c)) return c; if (!c) ok = false; } return ok; }
          case "NOT": { const c = truthy(scalar(A[0])); return isErr(c) ? c : !c; }
          case "COUNTIF": { const crit = scalar(A[1]); return list(A[0]).filter((c) => critMatch(c, crit)).length; }
          case "SUMIF": {
            const crit = scalar(A[1]), rc = list(A[0]), sc = list(A[2]);
            return rc.reduce((s, c, i) => s + (critMatch(c, crit) && typeof sc[i] === "number" ? sc[i] : 0), 0);
          }
          case "IFERROR": { const v = scalar(A[0]); return isErr(v) ? scalar(A[1]) : v; }
          case "VLOOKUP": {
            // exact match only (4th argument FALSE), case-insensitive like Excel
            const key = scalar(A[0]), tbl = ev(A[1]), col = toNum(scalar(A[2]));
            if (isErr(key)) return key;
            const ref = A[1], width = colNum(ref.c2) - colNum(ref.c1) + 1, cells = tbl.range ? tbl.cells : [tbl];
            for (let i = 0; i < cells.length; i += width) if (cmp(cells[i], key) === 0 && cells[i] !== BLANK) return cells[i + col - 1];
            return new XErr("#N/A");
          }
          default: throw new Error("Function not supported by the test evaluator: " + n.name);
        }
      }
    }
    throw new Error("Bad node");
  }
  return scalar(node);
}

/** Evaluate a formula on one sheet. cells: { "G3": 520432, "H3": "Fixed", ... } (missing = blank). */
function evalFormula(formula, cells) {
  return evaluate(parse(tokenize(formula)), { get: (_s, c, r) => (cells[c + r] === undefined || cells[c + r] === null ? BLANK : cells[c + r]) });
}

/** Evaluate every formula in a SheetJS-style workbook {SheetName: ws}; formula cells are recalculated, not read from their cached value. */
function workbookEvaluator(sheets) {
  const memo = new Map();
  function cellValue(sheet, addr) {
    const key = sheet + "!" + addr;
    if (memo.has(key)) return memo.get(key);
    const c = sheets[sheet] && sheets[sheet][addr];
    let v;
    if (!c) v = BLANK;
    else if (c.f) v = evaluate(parse(tokenize(c.f)), { get: (s, col, r) => cellValue(s || sheet, col + r) });
    else v = c.v === undefined || c.v === null ? BLANK : c.v;
    memo.set(key, v);
    return v;
  }
  return cellValue;
}

module.exports = { evalFormula, workbookEvaluator, BLANK, XErr, isErr };
