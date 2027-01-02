/**
 * EmbOS — a delivery in Lot update makes its bill line in Jobwork (owner, 2 Jan 2027: new deliveries only, all 5
 * companies). Pure rules: this file changes the lots / jobwork data it is given, it never reads or saves the browser.
 *
 * The link is one key, kept on both sides:
 *   delivery.jw = "K…"            a delivery saved since this feature (older ones have none and are left alone)
 *   line.dels   = ["K…"]          the deliveries this Jobwork line is the bill of
 *   line.made   = true            the line was made by the delivery: it follows its changes and is deleted with it.
 *                                 A line that was already in Jobwork (typed or from Excel) is only linked, never changed.
 * Who decides: pieces, date, product, rate typed at the delivery go to the line, only the boxes that were changed, so a
 * correction typed in Jobwork stays. The bill number may also be typed first in Jobwork; it then comes back to the delivery.
 * Party: written as Jobwork already writes it; the lot keeps its own spelling.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.LotBill = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const up = (v) => String(v ?? "").replace(/\s+/g, " ").trim().toUpperCase();
  const squash = (v) => up(v).replace(/[^A-Z0-9]/g, "");
  const pieces = (x) => (x.work || 0) + (x.plain || 0) + (x.short || 0);
  const newKey = () => "K" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const delsOf = (l) => (Array.isArray(l.deliveries) ? l.deliveries : []);
  const keys = new Map(); // party → its key, worked out once for each spelling
  const pk = (J, v) => { if (!keys.has(v)) keys.set(v, J.partyKey(v)); return keys.get(v); };
  const linked = (line) => Array.isArray(line.dels) && line.dels.length > 0;
  const linesOf = (jd, key) => (key ? jd.lines.filter((l) => linked(l) && l.dels.includes(key)) : []);

  /** The party as Jobwork writes it: the same name in another spelling, else the party billed for this design, else as it is. */
  function partyName(J, jd, lot, co) {
    const own = new Set(delsOf(lot).map((d) => d.jw).filter(Boolean)), count = new Map();
    jd = { lines: jd.lines.filter((l) => !(l.made && l.dels && own.has(l.dels[0]))) }; // not from the lines this lot made itself
    const key = pk(J, lot.party);
    for (const l of jd.lines) if (l.party && pk(J, l.party) === key) count.set(l.party, (count.get(l.party) || 0) + 1);
    if (count.size) return [...count].sort((a, b) => b[1] - a[1])[0][0];
    const hit = lot.dno ? J.rateIndex(jd)(lot.party, lot.dno, co) : null;
    return hit ? hit.party : J.splitParty(lot.party).party;
  }

  /** The sale side of the bill line of one delivery. co "" = the lot has no company, so no line can be made. */
  function saleOf(J, jd, lot, del) {
    const co = J.coOf(lot.company) || J.coOf(lot.lotIn), from = J.coOf(lot.lotIn);
    return { co, from: from && from !== co ? from : "", party: partyName(J, jd, lot, co), dno: up(lot.dno), date: del.date, product: up(del.product), bill: up(del.bill),
      plain: del.plain || 0, short: del.short || 0, work: del.work || 0, rate: del.rate || 0 };
  }

  const sameWork = (J, l, s) => l.co === s.co && squash(l.dno) === squash(s.dno) && !!squash(s.dno) && pk(J, l.party) === pk(J, s.party);
  const hasBill = (l, bill) => !!squash(bill) && (squash(l.bill) === squash(bill) || squash(l.eb) === squash(bill));

  /**
   * Lines already in Jobwork for this delivery (typed there, or read from an Excel book), so nothing is billed twice.
   *   with a bill number: same company, party, design and number, while pieces of those lines are not used by other deliveries
   *   without one: a single free line of the same day and exactly the same pieces
   */
  function already(J, jd, lots, s, key) {
    const mine = jd.lines.filter((l) => !l.made && sameWork(J, l, s));
    if (!s.bill) {
      const one = mine.filter((l) => !linked(l) && l.date === s.date && l.work === s.work && l.plain === s.plain && l.short === s.short);
      return one.length === 1 ? one : [];
    }
    const rows = mine.filter((l) => hasBill(l, s.bill));
    if (!rows.length) return [];
    const keys = new Set(rows.flatMap((l) => l.dels || []));
    let used = 0;
    for (const lot of lots) for (const d of delsOf(lot)) {
      if (d.jw === key && key) continue;
      if (d.jw ? keys.has(d.jw) : hasBill({ bill: d.bill, eb: "" }, s.bill) && sameWork(J, { co: J.coOf(lot.company) || J.coOf(lot.lotIn), dno: lot.dno, party: partyName(J, jd, lot, s.co) }, s)) used += pieces(d);
    }
    return rows.reduce((n, l) => n + pieces(l), 0) > used ? rows : [];
  }
  const link = (rows, key) => { for (const l of rows) if (!linked(l)) l.dels = [key]; else if (!l.dels.includes(key)) l.dels.push(key); };

  /**
   * A delivery goes to Jobwork. Gives the delivery its key. Returns
   *   { how: "made", line } · { how: "linked", line, differs } (was there already; differs = other pieces) ·
   *   { how: "none", why } (the lot has no company)
   */
  function put(J, jd, lots, lot, del) {
    if (!del.jw) del.jw = newKey();
    if (linesOf(jd, del.jw).length) return { how: "linked", line: linesOf(jd, del.jw)[0], differs: false };
    const s = saleOf(J, jd, lot, del);
    if (!s.co) return { how: "none", why: "the lot has no company" };
    const rows = already(J, jd, lots, s, del.jw);
    if (rows.length) { link(rows, del.jw); return { how: "linked", line: rows[0], differs: rows.reduce((n, l) => n + pieces(l), 0) < pieces(del) }; }
    const line = J.addRow(jd, s.co, s.date.slice(0, 7));
    Object.assign(line, s, { rateText: "", dels: [del.jw], made: true });
    return { how: "made", line };
  }

  /**
   * The lot or the delivery was changed. was = { lot, del } before. Only what changed is written, and only into a line
   * the delivery made. Returns { how: "changed" | "linked" | "same" | "gone", line?, twin? } — twin = another line with
   * the new bill number was found and now carries the delivery.
   */
  function change(J, jd, lots, lot, del, was) {
    const rows = linesOf(jd, del.jw);
    if (!rows.length) return { how: "gone" };
    const old = saleOf(J, jd, was.lot, was.del), now = saleOf(J, jd, lot, del), made = rows.find((l) => l.made);
    const diff = Object.keys(now).filter((k) => old[k] !== now[k]);
    if (!diff.length) return { how: "same", line: rows[0] };
    if (!made) {
      // Only linked. With another bill number (or design, party, company) it is another bill: find or make that one.
      if (!now.bill || !diff.some((k) => ["bill", "co", "dno", "party"].includes(k)) || rows.some((l) => sameWork(J, l, now) && hasBill(l, now.bill))) return { how: "same", line: rows[0] };
      unlink(jd, del.jw);
      const r = put(J, jd, lots, lot, del);
      return r.how === "none" ? { how: "gone" } : { how: r.how === "made" ? "changed" : "linked", line: r.line };
    }
    if (diff.some((k) => ["bill", "co", "dno", "party"].includes(k)) && now.co) {
      const twin = now.bill ? already(J, jd, lots, now, del.jw) : [];
      if (twin.length) { moveCosts(made, twin[0]); J.removeLine(jd, made.id); link(twin, del.jw); return { how: "linked", line: twin[0], twin: true }; }
    }
    let line = made;
    for (const k of diff) {
      if (["plain", "short", "work", "rate"].includes(k)) { const r = J.setCell(jd, made.id, k, now[k] || ""); if (r.ok) line = r.line; }
    }
    for (const k of diff) {
      if (k === "date") { if (!line.month || line.month === old.date.slice(0, 7)) line.month = now.date.slice(0, 7); line.date = now.date; }
      else if (k === "co") { if (now.co) line.co = now.co; }
      else if (["from", "party", "dno", "product", "bill"].includes(k)) line[k] = now[k];
    }
    return { how: "changed", line };
  }
  /** Purchase details typed on a line that is going away move to the line that stays, when it has none of that kind. */
  function moveCosts(from, to) { for (const c of from.costs) if (!to.costs.some((x) => x.kind === c.kind)) to.costs.push(c); }

  function unlink(jd, key) { for (const l of jd.lines) if (linked(l) && l.dels.includes(key)) { l.dels = l.dels.filter((k) => k !== key); if (!l.dels.length) delete l.dels; } }
  /** The line a deleted delivery takes with it, or null (never made one, or Jobwork had the line before). */
  const madeLine = (jd, key) => linesOf(jd, key).find((l) => l.made) || null;
  /** The delivery is deleted. keepLine = leave its line in Jobwork as an ordinary line. */
  function remove(J, jd, key, keepLine) {
    const made = madeLine(jd, key);
    if (made && !keepLine) J.removeLine(jd, made.id);
    else if (made) delete made.made;
    unlink(jd, key);
  }

  /** Bill numbers typed in Jobwork come back to their deliveries. Returns how many deliveries changed. */
  function billsBack(J, jd, lots) {
    const no = new Map();
    for (const l of jd.lines) if (linked(l) && J.billText(l)) for (const k of l.dels) if (!no.has(k)) no.set(k, J.billText(l));
    let n = 0;
    if (no.size) for (const lot of lots) for (const d of delsOf(lot)) { const b = d.jw && no.get(d.jw); if (b && squash(b) !== squash(d.bill)) { d.bill = b; n++; } }
    return n;
  }

  /**
   * Read an Excel book into Jobwork (J.applyBook), without counting deliveries twice:
   *  - links of Excel lines that are replaced go to the same bills in the new book
   *  - a line made by a delivery goes away when the book now has that bill (its purchase details are kept)
   * A delivery whose bill is no longer in the book gets its own line again. Returns J.applyBook's answer + joined.
   */
  function applyBook(J, jd, lots, parsed, file) {
    const keysIn = () => new Set(jd.lines.flatMap((l) => l.dels || [])), before = keysIn();
    const res = J.applyBook(jd, parsed, file), here = keysIn();
    let joined = 0;
    for (const lot of lots) for (const d of delsOf(lot)) {
      if (!d.jw) continue;
      const made = madeLine(jd, d.jw);
      if (!made) {
        if (here.has(d.jw) || (J.coOf(lot.company) || J.coOf(lot.lotIn)) !== parsed.co) continue;
        if (before.has(d.jw)) { if (put(J, jd, lots, lot, d).how === "linked") joined++; continue; } // its Excel line was replaced
        const found = already(J, jd, lots, saleOf(J, jd, lot, d), d.jw); // its line was deleted in Jobwork: only link, never make it again
        if (found.length) { link(found, d.jw); joined++; }
        continue;
      }
      if (made.co !== parsed.co) continue;
      const s = { co: made.co, party: made.party, dno: made.dno, date: d.date, bill: J.billText(made), work: made.work, plain: made.plain, short: made.short };
      let rows = already(J, jd, lots, s, d.jw);
      if (!rows.length && !s.bill) { // no number yet: the one new bill of the same pieces, up to a month later
        const last = new Date(Date.parse(s.date + "T00:00:00Z") + 31 * 86400000).toISOString().slice(0, 10);
        rows = jd.lines.filter((l) => !l.made && !linked(l) && l.src === "xl" && sameWork(J, l, made) && l.date >= s.date && l.date <= last && l.work === made.work && l.plain === made.plain && l.short === made.short);
        if (rows.length > 1) rows = [];
      }
      if (!rows.length) continue;
      moveCosts(made, rows[0]); J.removeLine(jd, made.id); link(rows, d.jw); joined++;
    }
    return { ...res, joined };
  }

  /** Lines made by deliveries that still need a bill number or a rate. */
  const needs = (J, l) => (!l.made ? "" : [J.billText(l) ? "" : "bill", l.work && !l.rate && typeof l.amt !== "number" ? "rate" : ""].filter(Boolean).join(" "));

  return { put, change, remove, madeLine, linesOf, billsBack, applyBook, needs, partyName };
});
