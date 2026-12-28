/**
 * EmbOS — Search (owner, 26 Dec 2026; made simple 28 Dec 2026). The owner wants four things for every lot:
 * party, design number, where the lot is now, and, when it is delivered, the company and its bill number.
 * Pure functions: they only read the data given to them and never save anything.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./lots.js"), require("./jobwork.js"));
  else root.Search = factory(root.Lots, root.Jobwork);
})(typeof self !== "undefined" ? self : this, function (Lots, J) {
  "use strict";

  const up = (v) => String(v ?? "").replace(/\s+/g, " ").trim().toUpperCase();
  const squash = (v) => up(v).replace(/[^A-Z0-9]/g, "");
  /** "2887 LIGHT" shows under 2887 (owner, 26 Dec 2026): a number followed by words belongs to that number. */
  const baseDno = (v) => { const m = /^(\d+)[\s-]+\D.*$/.exec(up(v)); return m ? m[1] : up(v); };
  const pieces = (l) => l.work + l.plain + l.short;
  const push = (m, k, v) => { if (!m.has(k)) m.set(k, []); m.get(k).push(v); };
  const CO = new Map(J.COS.map((c) => [up(J.CO_NAME[c]), J.CO_NAME[c]]));
  const coName = (v) => CO.get(up(v)) || up(v);

  /**
   * One row for every lot, and one for every bill that has no lot here.
   *   { lot, line, party, names, dno, po, pcs, date, state, sent, khata, bills: [{ co, no }] }
   *   state — "waiting" | "program" | "part" (some pieces delivered) | "delivered" | "closed"
   *
   * A lot is delivered by the deliveries typed in Lot update. Most lots have none, because the bill was only written
   * in the Jobwork books: then the bills of the same party and design are given to its lots, oldest first, never a
   * bill dated before the lot came in. One bill line = one delivery (see lots.js).
   */
  function build(src) {
    const lots = (src.lots && src.lots.lots) || [], lines = (src.jobwork && src.jobwork.lines) || [];
    // One company, many spellings: the same linking the Rate column uses (Jobwork.partyKey), then a unique prefix.
    const gk = (v) => J.partyKey(v).replace(/LIMITED$/, "").replace(/S$/, "");
    const jwKeys = [...new Set(lines.map((l) => gk(l.party)))], cache = new Map();
    const partyOf = (name) => {
      const n = up(name);
      if (cache.has(n)) return cache.get(n);
      let k = gk(n);
      if (!jwKeys.includes(k) && k.length >= 4) {
        const c = jwKeys.filter((q) => q.length >= 4 && (q.startsWith(k) || k.startsWith(q)));
        if (c.length === 1) k = c[0];
      }
      cache.set(n, k);
      return k;
    };
    const names = new Map();
    for (const l of [...lines, ...lots]) { const k = partyOf(l.party); if (!names.has(k)) names.set(k, new Set()); names.get(k).add(up(l.party)); }

    const same = (l) => partyOf(l.party) + "|" + baseDno(l.dno);
    const billsOf = new Map();
    for (const l of lines) push(billsOf, same(l), { line: l, no: J.billText(l), co: J.CO_NAME[l.co] || l.co, left: pieces(l), date: l.date || (l.month ? l.month + "-31" : "") });
    for (const b of billsOf.values()) b.sort((x, y) => x.date.localeCompare(y.date));

    const rows = lots.map((l) => {
      const own = Array.isArray(l.deliveries) ? l.deliveries : [], st = Lots.status(l), co = coName(l.company || l.lotIn);
      const r = { lot: l, line: null, key: same(l), party: up(l.party), names: [...names.get(partyOf(l.party))], dno: up(l.dno), po: up(l.po), pcs: l.pcs, date: l.date || "", khata: up(l.khata),
        state: st, sent: Lots.deliveredPcs(l), bills: [] };
      if (st === "program" && r.sent) r.state = "part";
      const add = (c, no) => { if (!r.bills.some((x) => x.co === c && x.no === no)) r.bills.push({ co: c, no }); };
      for (const d of own) {
        add(co, up(d.bill));
        // the same delivery may also be in the Jobwork books: it is used up here
        const twin = d.bill && (billsOf.get(r.key) || []).find((b) => b.left && b.co === co && squash(b.no) === squash(d.bill));
        if (twin) twin.left = 0;
      }
      r.add = add;
      return r;
    });
    const take = (r, b, n) => { b.left -= n; b.used = true; r.sent += n; r.add(b.co, b.no); };
    const open = rows.filter((r) => ["waiting", "program", "part"].includes(r.state)).sort((a, b) => a.date.localeCompare(b.date));
    const fits = (r, b) => b.left > 0 && (!r.date || !b.date || b.date >= r.date);
    const counted = (r) => typeof r.pcs === "number";
    for (const r of open) { // a bill of exactly the lot's pieces belongs to it
      const b = counted(r) && !r.sent && (billsOf.get(r.key) || []).find((x) => fits(r, x) && !x.used && x.left === r.pcs);
      if (b) take(r, b, b.left);
    }
    for (const r of open) {
      for (const b of billsOf.get(r.key) || []) {
        if (!fits(r, b)) continue;
        if (!counted(r)) { take(r, b, b.left); continue; } // pieces typed as words cannot be compared
        const need = r.pcs - r.sent;
        if (need > 0) take(r, b, Math.min(need, b.left));
      }
      if (r.sent && r.state !== "delivered") r.state = !counted(r) || r.sent >= r.pcs ? "delivered" : "part";
    }
    // bills of no lot (an old lot, or one never typed)
    const lone = new Map();
    for (const [key, list] of billsOf) for (const b of list) {
      if (b.used || !b.left) continue;
      const l = b.line, id = [key, b.co, b.no, b.no ? "" : l.id].join("|");
      const r = lone.get(id) || { lot: null, line: l, key, party: up(l.party), names: [...names.get(partyOf(l.party))], dno: up(l.dno), po: "", pcs: 0, date: l.date || "", khata: "", state: "delivered", sent: 0, bills: [{ co: b.co, no: b.no }] };
      r.pcs += pieces(l); r.sent = r.pcs; lone.set(id, r);
    }
    for (const r of rows) delete r.add;
    return { rows: [...rows, ...lone.values()] };
  }

  /** How well one typed word fits a row: 0 = a whole number or name, 1 = the start of it, 2 = inside a name; -1 = not. */
  function fit(r, w) {
    const t = squash(w);
    if (!t) return 0;
    let best = 9;
    const see = (v, start, inside) => { const s = squash(v); if (s && s === t) best = 0; else if (start && s.startsWith(t)) best = Math.min(best, 1); else if (inside && t.length >= 3 && s.includes(t)) best = Math.min(best, 2); };
    see(r.dno, true); see(baseDno(r.dno), true); see(r.po, true);
    for (const b of r.bills) see(b.no);
    for (const n of r.names) { see(n, true, true); for (const x of n.split(" ")) see(x, true); }
    return best === 9 ? -1 : best;
  }
  /** Rows where every typed word fits ("romshay 2888"), best first, then the newest lot. */
  function find(ix, text) {
    const q = up(text), words = q.split(" ").filter(Boolean);
    if (!words.length) return [];
    const out = [];
    for (const r of ix.rows) {
      const each = words.map((w) => fit(r, w)), whole = words.length > 1 ? fit(r, q) : -1; // "2887 LIGHT" as one name
      const rank = each.every((x) => x >= 0) ? Math.max(...each) : whole;
      if (rank >= 0) out.push({ r, rank });
    }
    return out.sort((a, b) => a.rank - b.rank || b.r.date.localeCompare(a.r.date) || a.r.party.localeCompare(b.r.party)).map((x) => x.r);
  }

  return { build, find, baseDno };
});
