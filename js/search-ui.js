/* EmbOS — Search (owner, 26 Dec 2026; new layout 27 Dec 2026: "current bar and results are confusing").
   One box over Lot update, Jobwork, Thread cards and Statements. Left: what matches, by kind. Right: the answer
   for the match that is picked, so nothing has to be opened to read it. Opens from the start page, the top bar and
   Ctrl+K. Logic is in search.js; this file draws it. It never changes data. */
(function () {
  "use strict";
  const S = window.Search, J = window.Jobwork, Lots = window.Lots, Cards = window.Cards;
  const dlg = document.getElementById("findDlg");
  if (!S || !J || !Lots || !Cards || !dlg) return;
  const $ = (s) => dlg.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = (n) => Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });
  const rs = (n) => "₹" + num(n);
  const plural = (n, w, many) => `${num(n)} ${n === 1 ? w : many || w + "s"}`;
  const uniq = (a) => [...new Set(a.filter(Boolean))];
  const some = (a, n = 3) => a.slice(0, n).join(", ") + (a.length > n ? ` and ${a.length - n} more` : "");
  const RECENT = "embos.search.recent";
  const FIRST = 5; // rows of one kind while every kind is shown
  const ROWS = 8;  // rows of a table in the answer before "Show all"
  const STATUS = { waiting: "Waiting", program: "On program", delivered: "Delivered", closed: "Closed" };
  const icon = (id) => `<svg class="ph" viewBox="0 0 256 256" aria-hidden="true"><use href="#ph-${id}"/></svg>`;
  /** Every kind of match: its plain name, its icon and its own colour (css .fk-*). */
  const KIND = {
    design: { one: "Design", many: "Designs", ic: "palette" }, party: { one: "Party", many: "Parties", ic: "users-three" },
    challan: { one: "Party challan", many: "Party challans", ic: "package" }, bill: { one: "Bill", many: "Bills", ic: "receipt" },
    worker: { one: "Khata / jobworker", many: "Khata and jobworkers", ic: "factory" }, job: { one: "Job challan", many: "Job challans", ic: "receipt" },
    thread: { one: "Thread colour", many: "Thread colours", ic: "yarn" }, note: { one: "Note", many: "Notes and products", ic: "notebook" },
    bank: { one: "Statement", many: "Statements", ic: "bank" },
  };

  let ix = null, list = [], cur = null, stack = [], only = "", full = new Set(), before = null, timer;
  const bankOpen = () => !!(window.Statement && window.BankUI && window.BankUI.unlocked());

  const recent = () => { try { return (JSON.parse(localStorage.getItem(RECENT)) || []).filter((x) => x && KIND[x.kind] && (x.kind !== "bank" || bankOpen())); } catch (e) { return []; } };
  function remember(r) {
    try { localStorage.setItem(RECENT, JSON.stringify([{ kind: r.kind, key: r.key, title: r.title }, ...recent().filter((x) => x.kind !== r.kind || x.key !== r.key)].slice(0, 6))); } catch (e) { /* not kept */ }
  }

  // ---------------------------------------------------------------------------
  // Matches: { kind, key, title, sub, right }
  // ---------------------------------------------------------------------------
  function bankMatches(text) {
    if (!bankOpen()) return []; // locked statements are not searched
    const T = window.Statement, terms = text.trim().toUpperCase().split(/\s+/);
    return T.load().rows.filter((x) => { const hay = [x.party, x.bill, x.cno, x.bank, x.note, x.amount, T.CO_NAME[x.co]].join(" | ").toUpperCase(); return terms.every((t) => hay.includes(t)); })
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((x) => ({ kind: "bank", key: x.id, title: x.party || "No name", sub: `${x.side === "dep" ? "Deposit" : "Withdraw"}, ${T.CO_NAME[x.co]}, ${T.fmtDate(x.date)}`, right: rs(x.amount) }));
  }
  function search(text) {
    const q = S.query(ix, text);
    const M = {
      design: q.designs.map((d) => ({ kind: "design", key: d.dno, title: d.dno, sub: some(d.parties), right: d.lots ? plural(d.lots, "lot") : "no lot" })),
      party: q.parties.map((p) => ({ kind: "party", key: p.key, title: p.name, sub: p.names.length > 1 ? `Also written ${some(p.names.filter((n) => n !== p.name), 2)}` : "", right: p.lots ? plural(p.lots, "lot") : "no lot" })),
      challan: q.challans.map((c) => ({ kind: "challan", key: `${c.po}|${c.lots[0].party}`, title: c.po, sub: `${c.party}, ${uniq(c.lots.map((l) => l.dno)).length > 1 ? "designs" : "design"} ${some(uniq(c.lots.map((l) => l.dno))) || "not typed"}`, right: plural(c.lots.length, "lot") })),
      bill: q.bills.map((b) => ({ kind: "bill", key: `${b.co}|${b.field}|${b.no}`, title: `${b.field} ${b.no}`, sub: `${J.CO_NAME[b.co]} to ${some(uniq(b.lines.map((l) => l.party)), 2)}`, right: rs(b.lines.reduce((a, l) => a + J.saleAmt(l), 0)) })),
      worker: q.workers.map((w) => ({ kind: "worker", key: w.name, title: w.name, sub: "", right: w.weight ? plural(w.weight, "lot") : "" })),
      job: q.jobChallans.map((c) => ({ kind: "job", key: c.line.id, title: `Job challan ${c.challan}`, sub: `${c.worker || "No name"}, design ${c.line.dno}, ${c.line.party}`, right: J.fmtDate(c.line.date) })),
      thread: q.colours.map((c) => ({ kind: "thread", key: c.no, title: `Design ${c.no}`, sub: `Used in ${c.where.join(" and ")}`, right: "" })),
      note: q.notes.map((n) => (n.lot ? { kind: "note", key: "lot|" + n.lot.id, title: n.text, sub: `Lot of ${n.lot.party}, design ${n.lot.dno || "not typed"}`, right: Lots.fmtShort(n.lot.date) }
        : { kind: "note", key: "line|" + n.line.id, title: n.text, sub: `Bill of ${n.line.party}, design ${n.line.dno}`, right: J.fmtDate(n.line.date) })),
      bank: bankMatches(text),
    };
    // Best kind on top: a whole design number, then challan and bill numbers, then names.
    const exact = M.design.length && q.designs[0].rank === 0;
    const order = exact ? ["design", "challan", "bill", "party"] : /\d/.test(q.q) ? ["challan", "bill", "design", "party"] : ["party", "worker", "design", "challan", "bill"];
    const kinds = uniq([...order, ...Object.keys(KIND)]);
    return kinds.flatMap((k) => M[k]);
  }

  // ---------------------------------------------------------------------------
  // The answer (right side)
  // ---------------------------------------------------------------------------
  /** Where the pieces are: came in = waiting + on program + delivered (+ closed). Billed comes from Jobwork. */
  function flow(lots, lines, noBill) {
    const f = S.flow(lots, lines);
    const box = (cls, label, pcs, sub) => `<div class="fa-step ${cls}${pcs ? "" : " zero"}"><span>${label}</span><b>${num(pcs)}</b><small>${sub}</small></div>`;
    return `<div class="fa-flow">
        ${box("in", "Came in", f.in, plural(f.lots, "lot"))}
        ${box("wait", "Waiting", f.waiting, f.waiting ? "not on machine yet" : "nothing waiting")}
        ${box("prog", "On program", f.program, "at the machine")}
        ${box("done", "Delivered", f.delivered, "sent to party")}
        ${noBill ? "" : box("bill", "Billed", f.billed, lines.length ? "in Jobwork" : "no bill yet")}
      </div>${f.closed || f.text ? `<p class="fa-hint">${[f.closed ? `${num(f.closed)} pieces are in closed lots.` : "", f.text ? `${plural(f.text, "lot")} with pieces typed as words ${f.text === 1 ? "is" : "are"} not counted.` : ""].filter(Boolean).join(" ")}</p>` : ""}`;
  }
  const table = (id, title, head, rows, note) => {
    if (!rows.length) return "";
    const all = full.has(id), show = all ? rows : rows.slice(0, ROWS);
    return `<section class="fa-sec"><h3>${title} <span>${num(rows.length)}</span></h3><div class="fa-tw"><table class="fa-table"><thead><tr>${head}</tr></thead><tbody>${show.join("")}</tbody></table></div>
      ${rows.length > ROWS ? `<button type="button" class="fa-more" data-full="${id}">${all ? "Show fewer" : `Show all ${num(rows.length)}`}</button>` : ""}${note || ""}</section>`;
  };
  const link = (kind, key, text) => `<button type="button" class="fa-link" data-view="${kind}" data-key="${esc(key)}" data-title="${esc(text)}">${esc(text)}</button>`;
  const byDate = (a, b) => (b.date || "").localeCompare(a.date || "");
  const chip = (l) => { const st = Lots.status(l); return `<span class="fa-chip s-${st}">${STATUS[st]}</span>`; };
  const lotTable = (lots, o = {}) => table(o.id || "lots", o.title || "Lots", `<th>Date</th>${o.party ? "<th>Party</th>" : ""}<th>Challan</th>${o.dno ? "<th>Design</th>" : ""}<th class="n">Pieces</th><th>Khata</th><th>Status</th><th></th>`,
    lots.slice().sort(byDate).map((l) => `<tr><td>${esc(Lots.fmtShort(l.date))}</td>${o.party ? `<td>${esc(l.party)}</td>` : ""}<td>${esc(l.po) || "–"}</td>${o.dno ? `<td>${l.dno ? link("design", S.baseDno(l.dno), l.dno) : "–"}</td>` : ""}
      <td class="n"><b>${esc(typeof l.pcs === "number" ? num(l.pcs) : l.pcs)}</b></td><td>${esc(l.khata) || "–"}</td><td>${chip(l)}</td><td class="n"><button type="button" class="fa-open" data-go="lot" data-key="${esc(l.id)}">Open</button></td></tr>`));
  const billTable = (lines, o = {}) => table("bills", o.title || "Bills in Jobwork", `<th>Date</th><th>Our company</th><th>Bill no.</th>${o.party ? "<th>Party</th>" : ""}${o.dno ? "<th>Design</th>" : ""}<th class="n">Pieces</th><th class="n">Rate</th><th class="n">Amount</th><th></th>`,
    lines.slice().sort(byDate).map((l) => `<tr><td>${esc(J.fmtDate(l.date) || J.fmtMonth(l.month))}</td><td>${esc(J.CO_NAME[l.co] || l.co)}</td><td>${esc(J.billText(l)) || "–"}</td>${o.party ? `<td>${esc(l.party)}</td>` : ""}${o.dno ? `<td>${link("design", S.baseDno(l.dno), l.dno)}</td>` : ""}
      <td class="n">${num(l.work)}</td><td class="n">${esc(l.rateText || num(l.rate))}</td><td class="n"><b>${rs(J.saleAmt(l))}</b></td><td class="n"><button type="button" class="fa-open" data-go="line" data-key="${esc(l.id)}">Open</button></td></tr>`));
  const facts = (a) => `<dl class="fa-facts">${a.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>`;
  const btn = (go, key, text, main) => `<button type="button" class="btn${main ? " btn-primary" : ""}" data-go="${go}" data-key="${esc(key)}">${text}</button>`;
  const frame = (kind, title, sub, acts, body) => `<header class="fa-head fk-${kind}"><span class="fk-ic">${icon(KIND[kind].ic)}</span>
      <div><p>${KIND[kind].one}</p><h2 tabindex="-1">${esc(title)}</h2>${sub ? `<small>${esc(sub)}</small>` : ""}</div><div class="fa-acts">${acts || ""}</div></header>${body}`;
  const gone = '<p class="fa-none">This is not in the data any more.</p>';

  const ANSWER = {
    design(key) {
      const d = S.designPage(ix, key); if (!d) return gone;
      const lots = d.parties.flatMap((p) => p.lots), lines = d.parties.flatMap((p) => p.lines), v = d.variants.filter((x) => x !== d.dno);
      return frame("design", d.dno, `${d.parties.length === 1 ? `Only for ${d.parties[0].name}` : `Used by ${d.parties.length} parties`}${v.length ? `. Includes ${v.join(", ")}` : ""}`,
        (lots.length ? btn("lots", d.dno, "Show in Lot register", true) : "") + (d.cards.length ? btn("card", d.cards[0].no, "Thread card") : '<span class="fa-miss">No thread card yet</span>'),
        flow(lots, lines)
        + table("parties", d.parties.length > 1 ? "Party by party" : "Party", '<th>Party</th><th class="n">Came in</th><th class="n">Billed</th><th class="n">Last rate</th><th class="n">Sale</th>',
          d.parties.map((p) => `<tr><td>${link("party", p.key, p.name)}</td><td class="n">${num(p.pcsIn)}</td><td class="n">${num(p.billed)}</td><td class="n">${p.rate == null ? "–" : rs(p.rate)}</td><td class="n"><b>${p.sale ? rs(p.sale) : "–"}</b></td></tr>`))
        + lotTable(lots, { party: d.parties.length > 1 }) + billTable(lines, { party: d.parties.length > 1 })
        + table("workers", "Jobworkers", '<th>Name</th><th class="n">Pieces</th><th class="n">Purchase</th>', d.workers.map((w) => `<tr><td>${link("worker", w.worker, w.worker)}</td><td class="n">${num(w.work)}</td><td class="n"><b>${rs(w.amount)}</b></td></tr>`)));
    },
    party(key) {
      const p = S.partyPage(ix, key); if (!p) return gone;
      return frame("party", p.name, p.names.length > 1 ? `Also written ${p.names.filter((n) => n !== p.name).join(", ")}` : "",
        (p.ledgerName ? btn("ledger", p.ledgerName, "Open ledger", true) : "") + (p.lots.length ? btn("lots", p.lots[0].party, "Show in Lot register", !p.ledgerName) : ""),
        flow(p.lots, p.lines) + (p.lines.length ? facts([["Sale", rs(p.sale)], ["Purchase", rs(p.cost)]]) : "")
        + lotTable(p.lots.filter((l) => Lots.status(l) === "waiting"), { dno: true, title: "Waiting lots", id: "wlots" })
        + table("designs", "Designs", '<th>Design</th><th class="n">Lots</th><th class="n">Came in</th><th class="n">Billed</th><th class="n">Sale</th>', p.designs.map((d) => `<tr><td>${link("design", d.dno, d.dno)}</td><td class="n">${num(d.lots)}</td><td class="n">${num(d.pcsIn)}</td><td class="n">${num(d.billed)}</td><td class="n"><b>${d.sale ? rs(d.sale) : "–"}</b></td></tr>`))
        + lotTable(p.lots, { dno: true, title: "All lots, newest first" }) + billTable(p.lines, { dno: true }));
    },
    challan(key) {
      const [po, party] = key.split("|"), c = S.query(ix, po).challans.find((x) => x.po === po && ix.partyOf(x.party) === ix.partyOf(party)); if (!c) return gone;
      return frame("challan", c.po, `From ${c.party}, ${J.fmtDate(c.lots[0].date)}`, btn("lots", c.po, "Show in Lot register", true),
        flow(c.lots, [], true) + lotTable(c.lots, { dno: true, title: "Lots of this challan" })
        + billTable(c.lines, { dno: true, title: "Bills of the same designs" }));
    },
    bill(key) {
      const [co, field, no] = key.split("|"), lines = ix.lines.filter((l) => l.co === co && String(field === "Bill" ? l.bill : l.eb) === no); if (!lines.length) return gone;
      return billAnswer("bill", `${field} ${no}`, lines);
    },
    job(key) {
      const l = ix.lines.find((x) => x.id === key); if (!l) return gone;
      return billAnswer("job", `Job challan ${uniq(l.costs.map((c) => c.challan)).join(", ")}`, [l]);
    },
    worker(key) {
      const w = S.workerPage(ix, key);
      return frame("worker", w.name, [w.lots.length ? "Khata in Lot update" : "", w.lines.length ? "Jobworker in Jobwork" : ""].filter(Boolean).join(" and "), w.lots.length ? btn("lots", w.name, "Show in Lot register", true) : "",
        (w.lots.length ? flow(w.lots, [], true) : "")
        + (w.lines.length ? facts([["Pieces billed by them", num(w.work)], ["Purchase from them", rs(w.amount)], ["Job challans", num(w.challans.length)]]) : "")
        + lotTable(w.lots, { party: true, dno: true, title: "Lots given" }) + billTable(w.lines, { party: true, dno: true, title: "Bills with their work" }));
    },
    thread(key) { return ANSWER.design(S.baseDno(key)); },
    note(key) {
      const [what, id] = key.split("|");
      if (what === "line") { const l = ix.lines.find((x) => x.id === id); return l ? billAnswer("note", l.note || l.product, [l]) : gone; }
      const l = ix.lots.find((x) => x.id === id); if (!l) return gone;
      return frame("note", l.note, `Lot of ${l.party}`, btn("lot", l.id, "Open this lot", true), lotTable([l], { party: true, dno: true, title: "Lot" }));
    },
    bank(id) {
      const T = window.Statement, x = bankOpen() && T.load().rows.find((r) => r.id === id); if (!x) return gone;
      return frame("bank", x.party || "No name", `${x.side === "dep" ? "Deposit in" : "Withdraw from"} ${T.CO_NAME[x.co]}`, btn("bank", x.id, "Open in Statements", true),
        facts([["Amount", rs(x.amount)], ["Date", T.fmtDate(x.date)], ["Bill no.", x.bill || "–"], ["C.No", x.cno || "–"], ...(x.bank ? [["Bank", x.bank]] : [])]) + (x.note ? `<p class="fa-hint">${esc(x.note)}</p>` : ""));
    },
    checks() {
      const c = S.checks(ix), head = '<th>Party</th><th>Design</th><th class="n">Came in</th><th class="n">Billed</th><th class="n">Difference</th>';
      const row = (r) => `<tr><td>${link("party", r.key, r.party)}</td><td>${link("design", r.dno, r.dno)}</td><td class="n">${num(r.pcsIn)}</td><td class="n">${num(r.billed)}</td><td class="n"><b>${num(Math.abs(r.pcsIn - r.billed))}</b></td></tr>`;
      return `<header class="fa-head"><div><h2 tabindex="-1">Things to check</h2><small>Lot update and Jobwork compared, party by party. A difference is a hint to look, not always a mistake.</small></div></header>
        ${ix.lines.length ? "" : '<p class="fa-none">Import the Jobwork books first, then pieces can be compared.</p>'}
        ${table("less", "Billed less than came in", head, c.less.map(row))}${table("more", "Billed more than came in", head, c.more.map(row))}${table("wbill", "Still waiting but already billed", head, c.waiting.map(row))}
        ${table("nocard", "Designs with no thread card", '<th>Design</th><th class="n">Lots</th>', c.noCard.map((r) => `<tr><td>${link("design", r.dno, r.dno)}</td><td class="n">${num(r.lots)}</td></tr>`))}`;
    },
  };
  function billAnswer(kind, title, lines) {
    const costs = lines.flatMap((l) => l.costs.filter((c) => c.worker || c.work).map((c) => ({ ...c, l })));
    return frame(kind, title, `${J.CO_NAME[lines[0].co]} to ${uniq(lines.map((l) => l.party)).join(", ")}`, lines.length === 1 ? btn("line", lines[0].id, "Open this bill", true) : "",
      facts([["Amount", rs(lines.reduce((a, l) => a + J.saleAmt(l), 0))], ["Pieces", num(lines.reduce((a, l) => a + l.work, 0))], ["Date", J.fmtDate(lines[0].date) || J.fmtMonth(lines[0].month)]])
      + billTable(lines, { dno: true, party: uniq(lines.map((l) => l.party)).length > 1, title: "On this bill" })
      + table("costs", "Work bought for it", '<th>Jobworker</th><th>Challan</th><th class="n">Pieces</th><th class="n">Amount</th>', costs.map((c) => `<tr><td>${c.worker ? link("worker", c.worker, c.worker) : "–"}</td><td>${esc(c.challan) || "–"}</td><td class="n">${num(c.work)}</td><td class="n"><b>${rs(J.costAmt(c))}</b></td></tr>`)));
  }

  // ---------------------------------------------------------------------------
  // Drawing
  // ---------------------------------------------------------------------------
  /** Real words from this browser's data, to show what can be typed. */
  function examples() {
    const top = (a) => a.slice().sort((x, y) => y.lots.length + y.lines.length - (x.lots.length + x.lines.length))[0];
    const d = top([...ix.designs.values()]), p = top([...ix.parties.values()]), l = ix.lots.find((x) => x.po), k = ix.lots.find((x) => x.khata), b = ix.lines.find((x) => x.bill);
    return [["design", "Design number", d && d.dno, "Where it is, pieces, rate and bills"], ["party", "Party name", p && p.name, "Lots waiting, delivered and total sale"],
      ["challan", "Party challan number", l && l.po, "Every lot of that challan"], ["bill", "Bill number", b && b.bill, "Party, pieces, rate and amount"],
      ["worker", "Khata or jobworker", k && k.khata, "Lots given and work bought"]].filter((x) => x[2]);
  }
  const mark = (title, q) => {
    const t = String(title), w = q.trim().split(/\s+/).filter(Boolean).sort((a, b) => b.length - a.length)[0] || "", i = w ? t.toUpperCase().indexOf(w.toUpperCase()) : -1;
    return i < 0 ? esc(t) : `${esc(t.slice(0, i))}<mark>${esc(t.slice(i, i + w.length))}</mark>${esc(t.slice(i + w.length))}`;
  };
  const rowHtml = (r, q) => `<button type="button" class="fd-item fk-${r.kind}" data-kind="${r.kind}" data-key="${esc(r.key)}" data-title="${esc(r.title)}" aria-pressed="false">
      <span class="fk-ic">${icon(KIND[r.kind].ic)}</span><span class="fd-t">${mark(r.title, q)}</span><span class="fd-r">${esc(r.right || "")}</span>${r.sub ? `<span class="fd-s">${esc(r.sub)}</span>` : ""}</button>`;

  function drawList() {
    const text = $("#fdQ").value, box = $("#fdList"), tabs = $("#fdTabs");
    $("#fdClear").hidden = !text;
    if (!text.trim()) {
      list = []; only = ""; tabs.innerHTML = ""; tabs.hidden = true;
      const r = recent();
      box.innerHTML = `<h3 class="fd-h">${r.length ? "Opened lately" : "Start here"}</h3>${r.length ? r.map((x) => rowHtml({ ...x, sub: KIND[x.kind].one }, "")).join("") : '<p class="fd-none">Type in the box above. Results come as you type.</p>'}
        <h3 class="fd-h">Report</h3><button type="button" class="fd-item fk-checks" data-kind="checks" data-key="" aria-pressed="false"><span class="fk-ic">${icon("list-bullets")}</span><span class="fd-t">Things to check</span><span class="fd-s">Pieces that came in and billed do not match</span></button>`;
      return;
    }
    list = search(text);
    const kinds = uniq(list.map((r) => r.kind)), n = (k) => list.filter((r) => r.kind === k).length;
    if (only && !kinds.includes(only)) only = "";
    tabs.hidden = kinds.length < 2;
    tabs.innerHTML = [["", "All", list.length], ...kinds.map((k) => [k, KIND[k].many, n(k)])].map(([k, t, c]) => `<button type="button" class="fd-tab${k ? " fk-" + k : ""}" data-only="${k}" aria-pressed="${k === only}">${t}<b>${num(c)}</b></button>`).join("");
    const locked = window.Statement && !bankOpen() && window.Statement.load().rows.length ? '<p class="fd-lock">Statements are locked, so they are not searched. Open Statements first.</p>' : "";
    box.innerHTML = (list.length ? kinds.filter((k) => !only || k === only).map((k) => {
      const rows = list.filter((r) => r.kind === k), shown = only ? rows.slice(0, 200) : rows.slice(0, FIRST);
      return `<section class="fd-group"><h3 class="fd-h">${KIND[k].many}</h3>${shown.map((r) => rowHtml(r, text)).join("")}${rows.length > shown.length && !only ? `<button type="button" class="fd-more" data-only="${k}">Show all ${num(rows.length)} ${KIND[k].many.toLowerCase()}</button>` : ""}</section>`;
    }).join("") : `<p class="fd-none"><b>Nothing found for “${esc(text.trim())}”.</b> Check the spelling, or type only the first few letters or numbers.</p>`) + locked;
  }
  function drawAnswer() {
    const box = $("#fdAnswer");
    const reading = dlg.classList.contains("reading"); // phone: the answer covers the list
    $("#fdBack").hidden = !stack.length && !reading;
    $("#fdBack").querySelector("span").textContent = stack.length ? `Back to ${stack[stack.length - 1].title || "report"}` : "Back to results";
    dlg.querySelectorAll("#fdList .fd-item").forEach((b) => b.setAttribute("aria-pressed", String(!!cur && !stack.length && b.dataset.kind === cur.kind && b.dataset.key === cur.key)));
    if (!cur) {
      const ex = examples();
      box.innerHTML = $("#fdQ").value.trim() ? "" : ex.length ? `<div class="fa-start"><h2>What can I type?</h2><p>Any one of these. Press an example to try it.</p>
          ${ex.map(([k, t, v, d]) => `<button type="button" class="fa-ex fk-${k}" data-try="${esc(v)}"><span class="fk-ic">${icon(KIND[k].ic)}</span><span><b>${t}</b><small>${d}</small></span><kbd>${esc(v)}</kbd></button>`).join("")}
          <p class="fa-tip">Two words also work: a party and a design, like <b>${esc((ex[1] || ex[0])[2].split(" ")[0].toLowerCase())} ${esc(ex[0][2])}</b></p></div>`
        : '<p class="fa-none">Nothing to search yet. Import the lot Excel or the Jobwork books first.</p>';
      return;
    }
    box.innerHTML = ANSWER[cur.kind](cur.key);
  }
  /** Pick one match and show its answer. deep = came from a link inside an answer, so Back returns. */
  function pick(r, deep) {
    if (deep) stack.push(cur); else stack = []; // Back walks through these
    cur = r; full = new Set(); drawAnswer(); $("#fdAnswer").scrollTop = 0; if (deep) $(".fd-body").scrollTop = 0;
  }
  const wide = () => window.matchMedia("(min-width: 821px)").matches;
  function run() {
    only = ""; stack = []; cur = null; drawList(); $("#fdList").scrollTop = 0; $("#fdAnswer").scrollTop = 0;
    dlg.classList.remove("reading");
    if (list.length && wide()) cur = list[0]; // the best match is answered at once
    drawAnswer();
  }

  // ---------------------------------------------------------------------------
  // Open / close / go to the page
  // ---------------------------------------------------------------------------
  function open(text) {
    if (dlg.open) { $("#fdQ").select(); return; }
    if (document.querySelector("dialog[open]")) return;
    ix = S.build({ lots: Lots.load(), jobwork: J.load(), cards: Cards.load() });
    before = document.activeElement;
    const q = $("#fdQ"); q.value = typeof text === "string" ? text : "";
    dlg.showModal(); run(); q.focus(); q.setSelectionRange(q.value.length, q.value.length);
  }
  function close() {
    clearTimeout(timer); dlg.close();
    const pq = document.getElementById("pickQ"); if (pq) pq.value = "";
    if (before && before.focus && before.isConnected) before.focus({ preventScroll: true });
  }
  function back() {
    if (stack.length) { cur = stack.pop(); full = new Set(); drawAnswer(); return; }
    if (dlg.classList.contains("reading")) { dlg.classList.remove("reading"); cur = null; drawAnswer(); return; }
    if ($("#fdQ").value) { $("#fdQ").value = ""; run(); $("#fdQ").focus(); return; }
    close();
  }
  /** Go to a page of the app, then open the thing on it. */
  function goThen(hash, fn) {
    if (cur && KIND[cur.kind]) remember(cur);
    before = null; close();
    if (window.closeStartPage) window.closeStartPage();
    if (location.hash !== hash) location.hash = hash;
    setTimeout(fn, 60);
  }
  const GO = {
    lot: (k) => goThen("#lots/list", () => window.LotsUI.open(k)), lots: (k) => goThen("#lots/list", () => window.LotsUI.find(k)),
    line: (k) => goThen("#jobs/year", () => window.JobsUI.openLine(k)), ledger: (k) => goThen("#jobs/year", () => window.JobsUI.party(k)),
    bank: (k) => goThen("#bank/sheet", () => window.BankUI.open(k)), card: (k) => goThen("#cards/dash", () => window.CardsUI.openDesign(k)),
  };

  dlg.addEventListener("click", (e) => {
    const t = e.target, hit = (s) => t.closest(s);
    let n;
    if (t === dlg || hit("#fdClose")) return close();
    if (hit("#fdBack")) return back();
    if (hit("#fdClear")) { $("#fdQ").value = ""; run(); return $("#fdQ").focus(); }
    if ((n = hit("[data-only]"))) { only = n.dataset.only; drawList(); $("#fdList").scrollTop = 0; const f = list.find((r) => !only || r.kind === only); if (f && wide()) pick(f); return; }
    if ((n = hit("[data-try]"))) { $("#fdQ").value = n.dataset.try; run(); return $("#fdQ").focus(); }
    if ((n = hit("[data-full]"))) { const id = n.dataset.full, y = $("#fdAnswer").scrollTop; if (!full.delete(id)) full.add(id); drawAnswer(); $("#fdAnswer").scrollTop = y; return; }
    if ((n = hit("[data-go]"))) return GO[n.dataset.go](n.dataset.key);
    if ((n = hit("[data-view]"))) return pick({ kind: n.dataset.view, key: n.dataset.key, title: n.dataset.title }, true);
    if ((n = hit(".fd-item"))) { dlg.classList.toggle("reading", !wide()); pick({ kind: n.dataset.kind, key: n.dataset.key, title: n.dataset.title }); $(".fd-body").scrollTop = 0; if (cur.kind !== "checks") remember(cur); }
  });
  $("#fdQ").addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(run, 90); });
  dlg.addEventListener("cancel", (e) => { e.preventDefault(); back(); });
  dlg.addEventListener("keydown", (e) => {
    e.stopPropagation(); // page keys (N, P, /, 1–3) stay off while the box is open
    if (e.key === "Escape") { e.preventDefault(); back(); return; }
    const rows = [...dlg.querySelectorAll("#fdList .fd-item")], inBox = e.target.id === "fdQ", inList = !!e.target.closest("#fdList");
    if ((e.key === "ArrowDown" || e.key === "ArrowUp") && rows.length && (inBox || inList)) { // move through the matches; the answer follows
      e.preventDefault();
      const i = rows.findIndex((b) => b.getAttribute("aria-pressed") === "true"), k = Math.max(0, Math.min(rows.length - 1, i + (e.key === "ArrowDown" ? 1 : -1))), b = rows[k];
      pick({ kind: b.dataset.kind, key: b.dataset.key, title: b.dataset.title }); b.scrollIntoView({ block: "nearest" });
      if (inList) b.focus();
      return;
    }
    if (e.key === "Enter" && inBox) { e.preventDefault(); clearTimeout(timer); if (!cur) run(); if (!wide()) e.target.blur(); }
  });
  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (e.key === "k" || e.key === "K")) { e.preventDefault(); open(); }
  });
  const top = document.getElementById("railFind");
  if (top) top.addEventListener("click", () => open());

  // Start page box: the first letter opens the search with it; examples come from this browser's data.
  const pq = document.getElementById("pickQ"), tries = document.getElementById("pickTry");
  if (pq) {
    pq.addEventListener("input", () => { if (pq.value.trim()) open(pq.value); });
    pq.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); open(pq.value); } });
  }
  if (tries) tries.addEventListener("click", (e) => { const b = e.target.closest("[data-try]"); if (b) open(b.dataset.try); });
  function startExamples() {
    if (!tries) return;
    ix = S.build({ lots: Lots.load(), jobwork: J.load(), cards: Cards.load() });
    const ex = examples().slice(0, 4);
    tries.innerHTML = ex.length ? `<span>Try</span>${ex.map(([k, t, v]) => `<button type="button" data-try="${esc(v)}">${KIND[k].one} <b>${esc(v)}</b></button>`).join("")}` : "";
  }
  window.Find = { open, startExamples };
})();
