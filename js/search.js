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
    const linked = new Map(); // delivery key → its bill lines
    for (const bs of billsOf.values()) for (const b of bs) for (const k of b.line.dels || []) push(linked, k, b);
    for (const b of billsOf.values()) b.sort((x, y) => x.date.localeCompare(y.date));

    const rows = lots.map((l) => {
      const own = Array.isArray(l.deliveries) ? l.deliveries : [], st = Lots.status(l), co = coName(l.company || l.lotIn);
      const r = { lot: l, line: null, pk: partyOf(l.party), key: same(l), party: up(l.party), dno: up(l.dno), po: up(l.po), pcs: l.pcs, date: l.date || "", khata: up(l.khata),
        state: st, sent: Lots.deliveredPcs(l), bills: [] };
      if (st === "program" && r.sent) r.state = "part";
      const add = (c, no) => { if (!r.bills.some((x) => x.co === c && x.no === no)) r.bills.push({ co: c, no }); };
      for (const d of own) {
        const mine = d.jw ? linked.get(d.jw) : null; // its own bill line in Jobwork (js/lotbill.js): the same pieces, not one more delivery
        if (mine) { for (const b of mine) { b.left = 0; b.used = true; } add(mine[0].co, mine[0].no || up(d.bill)); continue; }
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
      const r = lone.get(id) || { lot: null, line: l, pk: partyOf(l.party), key, party: up(l.party), dno: up(l.dno), po: "", pcs: 0, date: l.date || "", khata: "", state: "delivered", sent: 0, bills: [{ co: b.co, no: b.no }] };
      r.pcs += pieces(l); r.sent = r.pcs; lone.set(id, r);
    }
    for (const r of rows) delete r.add;
    // every party once, with all its spellings, ready for comparing
    const parties = new Map([...names].map(([k, set]) => [k, { key: k, name: [...set][0], rows: 0, keys: [...set].flatMap((n) => [n, ...n.split(" ")].map((x, i) => ({ s: squash(x), ph: sound(x), full: !i }))).filter((x) => x.s) }]));
    const all = [...rows, ...lone.values()];
    for (const r of all) parties.get(r.pk).rows++;
    return { rows: all, parties };
  }

  /** A name as it sounds, so spellings of one name become the same: LACCHU, LACHU and LAACHU → LACU. */
  function sound(v) {
    return squash(v).replace(/PH/g, "F").replace(/([CKGTDBSJ])H/g, "$1").replace(/W/g, "V").replace(/Z/g, "J").replace(/Q|CK/g, "K").replace(/X/g, "KS")
      .replace(/EE/g, "I").replace(/OO/g, "U").replace(/Y/g, "I").replace(/(.)\1+/g, "$1");
  }
  /** Letters to change so that `a` becomes the start of `b` (missing, extra, wrong or swapped letters). */
  function typos(a, b) {
    let before = null, prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const row = [i];
      for (let j = 1; j <= b.length; j++) {
        row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (before && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1);
      }
      before = prev; prev = row;
    }
    return Math.min(...prev);
  }
  const NO = 9, CLOSE = 3; // CLOSE and above: not written like that, only similar
  /** How well a typed word fits a party name: 0 whole, 1 start, 2 inside, 3 sounds the same, 4 one or two wrong letters. */
  function fitName(p, t) {
    let best = NO;
    for (const k of p.keys) best = Math.min(best, k.s === t ? 0 : k.s.startsWith(t) ? 1 : k.full && t.length >= 3 && k.s.includes(t) ? 2 : NO);
    if (best < NO || /\d/.test(t)) return best;
    const h = sound(t);
    if (h.length < 3) return NO;
    if (p.keys.some((k) => k.ph.startsWith(h))) return CLOSE;
    const allow = h.length >= 7 ? 2 : h.length >= 4 ? 1 : 0;
    const near = (x, y, n) => x[0] === y[0] && typos(x, y) <= n; // the first letter is nearly always right
    return p.keys.some((k) => (allow && near(h, k.ph, allow)) || (t.length >= 5 && near(t, k.s, 1))) ? CLOSE + 1 : NO;
  }
  /** How well a typed word fits the numbers of a row: design and party challan by their start, a bill only whole. */
  function fitNumber(r, t) {
    let best = NO;
    for (const v of [r.dno, baseDno(r.dno), r.po]) { const x = squash(v); if (x) best = Math.min(best, x === t ? 0 : x.startsWith(t) ? 1 : NO); }
    return r.bills.some((b) => squash(b.no) === t) ? 0 : best;
  }
  /** Rows where every typed word fits ("romshay 2888"), best first, then the newest lot. */
  function find(ix, text) {
    const words = up(text).split(" ").map(squash).filter(Boolean), whole = squash(text);
    if (!words.length) return [];
    const names = new Map(); // each party is compared once per word, not once per lot
    const name = (pk, t) => { const k = pk + "|" + t; if (!names.has(k)) names.set(k, fitName(ix.parties.get(pk), t)); return names.get(k); };
    const fit = (r, t) => Math.min(fitNumber(r, t), name(r.pk, t));
    const out = [];
    for (const r of ix.rows) {
      const rank = Math.min(Math.max(...words.map((t) => fit(r, t))), words.length > 1 ? fit(r, whole) : NO); // "2887 LIGHT" as one name
      if (rank < NO) out.push({ r, rank });
    }
    const best = Math.min(...out.map((x) => x.rank)); // similar names only when nothing is written like that
    return out.filter((x) => best >= CLOSE || x.rank < CLOSE).sort((a, b) => a.rank - b.rank || b.r.date.localeCompare(a.r.date) || a.r.party.localeCompare(b.r.party))
      .map((x) => Object.assign(x.r, { similar: x.rank >= CLOSE }));
  }
  /**
   * What the user may be typing: [{ text, kind, lots }]. Letters → party names; a number → the designs that start
   * with it, with the party in front when one is typed too ("lacch 28" → "LACCHU FASHION 2888").
   */
  function suggest(ix, text, limit = 6) {
    const words = up(text).split(" ").filter((w) => squash(w)), nums = words.filter((w) => /\d/.test(w)), alpha = words.filter((w) => !/\d/.test(w));
    if (!words.length) return [];
    let out = [];
    const ranked = [...ix.parties.values()].map((p) => ({ p, rank: alpha.length ? Math.min(Math.max(...alpha.map((w) => fitName(p, squash(w)))), fitName(p, squash(alpha.join("")))) : 0 })).filter((x) => x.rank < NO);
    const best = Math.min(...ranked.map((x) => x.rank)), parties = ranked.filter((x) => best >= CLOSE || x.rank < CLOSE).sort((a, b) => a.rank - b.rank || b.p.rows - a.p.rows);
    if (!nums.length) out = parties.map((x) => ({ text: x.p.name, kind: "Party", lots: x.p.rows }));
    else {
      const t = squash(nums.join("")), ok = new Map(parties.map((x) => [x.p.key, x.p.name])), by = new Map();
      for (const r of ix.rows) {
        const d = baseDno(r.dno);
        if (!ok.has(r.pk) || !squash(d).startsWith(t)) continue;
        const label = alpha.length ? `${ok.get(r.pk)} ${d}` : d;
        by.set(label, (by.get(label) || 0) + 1);
      }
      out = [...by].map(([label, lots]) => ({ text: label, kind: "Design", lots })).sort((a, b) => a.text.length - b.text.length || a.text.localeCompare(b.text, undefined, { numeric: true }));
    }
    return out.filter((x) => squash(x.text) !== squash(text)).slice(0, limit);
  }

  return { build, find, suggest, sound, baseDno };
});
