/**
 * EmbOS — Find (owner, 26 Dec 2026). One search over Lot update, Jobwork and Thread cards. See SEARCH_PLAN.md.
 * Pure functions: they only read the data given to them and never save anything.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./lots.js"), require("./jobwork.js"), require("./cards.js"));
  else root.Search = factory(root.Lots, root.Jobwork, root.Cards);
})(typeof self !== "undefined" ? self : this, function (Lots, J, Cards) {
  "use strict";

  const up = (v) => String(v ?? "").replace(/\s+/g, " ").trim().toUpperCase();
  const squash = (v) => up(v).replace(/[^A-Z0-9]/g, "");
  const r2 = (n) => Math.round(n * 100) / 100;
  /** "2887 LIGHT" shows under 2887 (owner, 26 Dec 2026): a number followed by words belongs to that number. */
  const baseDno = (v) => { const m = /^(\d+)[\s-]+\D.*$/.exec(up(v)); return m ? m[1] : up(v); };
  const nums = (l) => (typeof l.pcs === "number" ? l.pcs : 0);
  const billed = (l) => l.work + l.plain + l.short;
  const newestLot = (a, b) => (b.date || "").localeCompare(a.date || "");
  const newestBill = (a, b) => (b.date || b.month || "").localeCompare(a.date || a.month || "") || (Number(b.bill) || 0) - (Number(a.bill) || 0);
  const push = (m, k, v) => { if (!m.has(k)) m.set(k, []); m.get(k).push(v); };

  /** Build once per opening of the search box. src = { lots, jobwork, cards } as their load() returns. */
  function build(src) {
    const lots = (src.lots && src.lots.lots) || [], lines = (src.jobwork && src.jobwork.lines) || [];
    const cards = Object.values((src.cards && src.cards.designs) || {});

    // One company, many spellings: the same linking the Rate column uses (Jobwork.partyKey), then a unique prefix.
    const gk = (v) => J.partyKey(v).replace(/LIMITED$/, "").replace(/S$/, "");
    const jwKeys = [...new Set(lines.map((l) => gk(l.party)))];
    const cache = new Map();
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
    const parties = new Map(); // key → { key, name, names:Set, lots, lines }
    const party = (name) => {
      const k = partyOf(name);
      if (!parties.has(k)) parties.set(k, { key: k, name: up(name), names: new Set(), lots: [], lines: [] });
      const p = parties.get(k); p.names.add(up(name)); return p;
    };
    for (const l of lines) party(l.party).lines.push(l);
    for (const l of lots) party(l.party).lots.push(l);

    const designs = new Map(); // base number → { dno, variants:Set, lots, lines, cards }
    const design = (no) => {
      const k = baseDno(no);
      if (!designs.has(k)) designs.set(k, { dno: k, variants: new Set(), lots: [], lines: [], cards: [] });
      const d = designs.get(k); d.variants.add(up(no)); return d;
    };
    for (const l of lots) if (l.dno) design(l.dno).lots.push(l);
    for (const l of lines) if (l.dno) design(l.dno).lines.push(l);
    for (const c of cards) design(c.no).cards.push(c);

    return { lots, lines, cards, parties, designs, partyOf };
  }

  const nameOf = (ix, l) => (ix.parties.get(ix.partyOf(l.party)) || {}).name || up(l.party);

  /** Everything about one design number, split by party. */
  function designPage(ix, dno) {
    const d = ix.designs.get(baseDno(dno));
    if (!d) return null;
    const by = new Map();
    const row = (l) => { const k = ix.partyOf(l.party); if (!by.has(k)) by.set(k, { key: k, name: nameOf(ix, l), lots: [], lines: [] }); return by.get(k); };
    for (const l of d.lots) row(l).lots.push(l);
    for (const l of d.lines) row(l).lines.push(l);
    const parties = [...by.values()].map((p) => {
      const lastBill = p.lines.filter((l) => l.rate > 0).sort(newestBill)[0] || null;
      return { ...p, lots: p.lots.sort(newestLot), lines: p.lines.sort(newestBill), pcsIn: p.lots.reduce((a, l) => a + nums(l), 0),
        billed: p.lines.reduce((a, l) => a + billed(l), 0), sale: r2(p.lines.reduce((a, l) => a + J.saleAmt(l), 0)),
        waiting: p.lots.filter((l) => Lots.status(l) === "waiting").length, rate: lastBill ? lastBill.rate : null,
        rates: [...new Set(p.lines.map((l) => l.rate).filter((r) => r > 0))] };
    }).sort((a, b) => b.lots.length + b.lines.length - (a.lots.length + a.lines.length));
    return { dno: d.dno, variants: [...d.variants].sort(), parties, cards: d.cards, workers: workersOf(d.lines),
      pcsIn: parties.reduce((a, p) => a + p.pcsIn, 0), billed: parties.reduce((a, p) => a + p.billed, 0),
      lots: d.lots.length, lines: d.lines.length };
  }

  /**
   * Where the pieces of these lots are (owner, 27 Dec 2026): in = waiting + program + delivered + closed.
   * A part delivery counts as delivered; the rest of that lot stays on program. A lot closed by its last delivery
   * is delivered in full. Pieces typed as words cannot be counted (text = how many such lots).
   */
  function flow(lots, lines) {
    const f = { lots: lots.length, in: 0, waiting: 0, program: 0, delivered: 0, closed: 0, text: 0, billed: (lines || []).reduce((a, l) => a + billed(l), 0) };
    for (const l of lots) {
      if (typeof l.pcs !== "number") { f.text++; continue; }
      const st = Lots.status(l), sent = Math.min(l.pcs, Lots.deliveredPcs(l));
      f.in += l.pcs;
      if (st === "program") { f.delivered += sent; f.program += l.pcs - sent; } else f[st] += l.pcs;
    }
    return f;
  }

  /** Jobworkers of a list of bill lines, biggest purchase first. */
  function workersOf(lines) {
    const m = new Map();
    for (const l of lines) for (const c of l.costs) {
      if (!c.worker) continue;
      const w = m.get(c.worker) || { worker: c.worker, amount: 0, work: 0, lines: 0 };
      w.amount = r2(w.amount + J.costAmt(c)); w.work += c.work; w.lines++;
      m.set(c.worker, w);
    }
    return [...m.values()].sort((a, b) => b.amount - a.amount);
  }

  function partyPage(ix, key) {
    const p = ix.parties.get(key);
    if (!p) return null;
    const st = { waiting: 0, program: 0, delivered: 0, closed: 0 };
    for (const l of p.lots) st[Lots.status(l)]++;
    const t = J.totals(p.lines);
    const by = new Map();
    const row = (no) => { const k = baseDno(no); if (!by.has(k)) by.set(k, { dno: k, lots: 0, pcsIn: 0, billed: 0, sale: 0 }); return by.get(k); };
    for (const l of p.lots) if (l.dno) { const x = row(l.dno); x.lots++; x.pcsIn += nums(l); }
    for (const l of p.lines) if (l.dno) { const x = row(l.dno); x.billed += billed(l); x.sale = r2(x.sale + J.saleAmt(l)); }
    return { key, name: p.name, names: [...p.names].sort(), status: st, pcsIn: p.lots.reduce((a, l) => a + nums(l), 0),
      sale: t.sale, cost: t.cost, billed: p.lines.reduce((a, l) => a + billed(l), 0),
      designs: [...by.values()].sort((a, b) => b.sale - a.sale || b.lots - a.lots),
      lots: p.lots.slice().sort(newestLot), lines: p.lines.slice().sort(newestBill),
      ledgerName: p.lines.length ? p.lines.slice().sort(newestBill)[0].party : "" };
  }

  /** A khata (who does the lot) or a jobworker (who was paid for work) with this name. */
  function workerPage(ix, name) {
    const n = up(name);
    const lots = ix.lots.filter((l) => l.khata === n).sort(newestLot);
    const lines = ix.lines.filter((l) => l.costs.some((c) => up(c.worker) === n)).sort(newestBill);
    const costs = lines.flatMap((l) => l.costs.filter((c) => up(c.worker) === n));
    return { name: n, lots, lines, pcs: lots.reduce((a, l) => a + nums(l), 0),
      work: costs.reduce((a, c) => a + c.work, 0), amount: r2(costs.reduce((a, c) => a + J.costAmt(c), 0)),
      challans: [...new Set(costs.map((c) => c.challan).filter(Boolean))] };
  }

  /** rank: 0 = the whole word, 1 = starts with it, 2 = somewhere inside (3 letters or more). */
  const rank = (value, q) => {
    const v = squash(value), t = squash(q);
    if (!t || !v) return -1;
    return v === t ? 0 : v.startsWith(t) ? 1 : t.length >= 3 && v.includes(t) ? 2 : -1;
  };
  const byRank = (a, b) => a.rank - b.rank || b.weight - a.weight;

  /**
   * Run a search. A word that names a party narrows the numbers typed with it ("romshay 2888").
   * Returns groups, each a list of results, best first.
   */
  function query(ix, text) {
    const q = up(text), out = { q, designs: [], parties: [], challans: [], bills: [], workers: [], jobChallans: [], colours: [], notes: [] };
    if (!q) return out;
    const words = q.split(" ");
    const numeric = words.filter((w) => /\d/.test(w)), alpha = words.filter((w) => !/\d/.test(w));
    const partyList = [...ix.parties.values()];
    const named = (p, t) => [...p.names].some((n) => squash(n).includes(squash(t)));
    let only = null; // party keys a number is narrowed to
    if (numeric.length && alpha.length) {
      const hit = partyList.filter((p) => alpha.every((t) => named(p, t)));
      if (hit.length) only = new Set(hit.map((p) => p.key));
    }
    const mine = (l) => !only || only.has(ix.partyOf(l.party));
    const num = only ? numeric.join(" ") : q;

    for (const p of partyList) {
      const r = Math.min(...[...p.names, p.key].map((n) => rank(n, only ? alpha.join(" ") : q)).filter((x) => x >= 0));
      if (Number.isFinite(r)) out.parties.push({ rank: r, weight: p.lots.length + p.lines.length, key: p.key, name: p.name, names: [...p.names], lots: p.lots.length, lines: p.lines.length });
    }
    for (const d of ix.designs.values()) {
      const lots = d.lots.filter(mine), lines = d.lines.filter(mine);
      if (only && !lots.length && !lines.length) continue;
      const r = Math.min(...[d.dno, ...d.variants].map((v) => rank(v, num)).filter((x) => x >= 0));
      if (Number.isFinite(r)) out.designs.push({ rank: r, weight: lots.length + lines.length, dno: d.dno, lots: lots.length, lines: lines.length, cards: d.cards.length,
        parties: [...new Set([...lots, ...lines].map((l) => nameOf(ix, l)))] });
    }

    // Numbers: challan, bill and job challan must be whole or start with what was typed
    if (/\d/.test(num)) {
      const po = new Map();
      for (const l of ix.lots) if (l.po && mine(l) && rank(l.po, num) >= 0 && rank(l.po, num) < 2) push(po, `${l.po}|${ix.partyOf(l.party)}`, l);
      for (const list of po.values()) {
        const k = ix.partyOf(list[0].party), dnos = new Set(list.map((l) => baseDno(l.dno)));
        out.challans.push({ rank: rank(list[0].po, num), weight: list.length, po: list[0].po, party: nameOf(ix, list[0]), lots: list.sort(newestLot),
          lines: ix.lines.filter((x) => ix.partyOf(x.party) === k && dnos.has(baseDno(x.dno))).sort(newestBill) });
      }
      const bills = new Map(), jc = new Map();
      for (const l of ix.lines) {
        if (!mine(l)) continue;
        for (const [field, no] of [["Bill", l.bill], ["E.B.No", l.eb]]) if (no && squash(no) === squash(num)) push(bills, `${l.co}|${field}|${no}`, l);
        for (const c of l.costs) if (c.challan && squash(c.challan) === squash(num)) out.jobChallans.push({ rank: 0, weight: 0, challan: c.challan, worker: c.worker, line: l });
      }
      for (const [k, list] of bills) { const [co, field, no] = k.split("|"); out.bills.push({ rank: 0, weight: list.length, co, field, no, lines: list }); }
    }

    // Words: khata / jobworker, thread colour, notes and product names
    if (!/^\d+$/.test(q)) {
      const names = new Set([...ix.lots.map((l) => l.khata), ...ix.lines.flatMap((l) => l.costs.map((c) => up(c.worker)))].filter(Boolean));
      for (const n of names) {
        const r = rank(n, q);
        if (r >= 0) out.workers.push({ rank: r, weight: ix.lots.filter((l) => l.khata === n).length, name: n });
      }
      if (q.length >= 3) {
        for (const c of ix.cards) {
          const where = [];
          if (up(c.bobbin).includes(q)) where.push("bobbin");
          if ((c.rows || []).some((r) => Object.values(r).some((v) => up(v).includes(q)))) where.push("thread");
          if (where.length) out.colours.push({ rank: 0, weight: 0, no: c.no, where });
        }
        const all = (s) => words.every((w) => s.includes(w));
        for (const l of ix.lots) if (l.note && all(up(l.note))) out.notes.push({ rank: 0, weight: 0, lot: l, text: l.note });
        for (const l of ix.lines) { const s = up(`${l.product} ${l.note || ""}`); if (all(s)) out.notes.push({ rank: 1, weight: 0, line: l, text: [l.product, l.note].filter(Boolean).join(" · ") }); }
      }
    }
    for (const k of Object.keys(out)) if (Array.isArray(out[k])) out[k].sort(byRank);
    return out;
  }

  /**
   * "Check this" lists, by party and design. They are hints for a person, never "pending" work: the books may
   * stop earlier than Lot update and repeat lots of one design are added together.
   */
  function checks(ix) {
    const out = { less: [], more: [], waiting: [], noCard: [] };
    for (const p of ix.parties.values()) {
      const by = new Map();
      for (const l of p.lots) if (l.dno && !l.done) push(by, baseDno(l.dno), l);
      for (const [dno, lots] of by) {
        const lines = p.lines.filter((l) => baseDno(l.dno) === dno);
        if (!lines.length) continue;
        const pcsIn = lots.reduce((a, l) => a + nums(l), 0), done = lines.reduce((a, l) => a + billed(l), 0);
        const row = { key: p.key, party: p.name, dno, pcsIn, billed: done };
        if (lots.every((l) => Lots.status(l) === "waiting")) out.waiting.push(row);
        if (!lots.every((l) => typeof l.pcs === "number")) continue; // pieces typed as text cannot be compared
        if (done < pcsIn) out.less.push(row); else if (done > pcsIn) out.more.push(row);
      }
    }
    for (const d of ix.designs.values()) if (d.lots.length && !d.cards.length) out.noCard.push({ dno: d.dno, lots: d.lots.length });
    out.less.sort((a, b) => b.pcsIn - b.billed - (a.pcsIn - a.billed));
    out.more.sort((a, b) => b.billed - b.pcsIn - (a.billed - a.pcsIn));
    out.noCard.sort((a, b) => b.lots - a.lots);
    return out;
  }

  return { build, query, flow, designPage, partyPage, workerPage, checks, baseDno };
});
