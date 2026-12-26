/* EmbOS — Find (owner, 26 Dec 2026): the search box over Lot update, Jobwork and Thread cards.
   Ctrl+K or the magnifier on the rail. Logic is in search.js; this file draws it and opens the existing
   lot window, bill line window, party ledger and design card. It never changes data. */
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
  const RECENT = "embos.search.recent";
  const FIRST = 5; // rows per group before "Show all"
  const STATUS = { waiting: "Waiting", program: "On program", delivered: "Delivered", closed: "Closed" };

  let ix = null, view = { kind: "results" }, stack = [], opened = new Set(), before = null;

  const recent = () => { try { return JSON.parse(localStorage.getItem(RECENT)) || []; } catch (e) { return []; } };
  const remember = (item) => { try { localStorage.setItem(RECENT, JSON.stringify([item, ...recent().filter((x) => x.act !== item.act || x.arg !== item.arg)].slice(0, 8))); } catch (e) { /* not kept */ } };

  const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const ICON = {
    design: svg('<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/>'),
    party: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>'),
    lot: svg('<path d="M21 16V8l-9-5-9 5v8l9 5 9-5z"/><path d="m3.3 8 8.7 5 8.7-5"/><path d="M12 22v-9"/>'),
    line: svg('<path d="M5 2v20l2-1 2 1 3-1 3 1 2-1 2 1V2l-2 1-2-1-3 1-3-1-2 1z"/><path d="M9 9h6"/><path d="M9 14h6"/>'),
    card: svg('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18"/><path d="M8 10v9"/>'),
    worker: svg('<circle cx="9" cy="8" r="3.5"/><path d="M2 20c0-3.5 3-5.5 7-5.5s7 2 7 5.5"/><path d="M16 5a3.5 3.5 0 0 1 0 6.5"/><path d="M19 15c2 1 3 2.6 3 5"/>'),
    checks: svg('<path d="M11 4 3 20h18z"/><path d="M12 10v4"/><path d="M12 17h.01"/>'),
  };
  ICON.bank = svg('<path d="M3 21h18"/><path d="M3 10h18"/><path d="M5 6l7-3 7 3"/><path d="M4 10v11"/><path d="M20 10v11"/><path d="M12 14v3"/>');
  ICON.challan = ICON.lot; ICON.bill = ICON.line;
  const KIND = { design: "Design", party: "Party", lot: "Lot", line: "Bill line", card: "Thread card", challan: "Party challan", bill: "Bill", worker: "Khata / jobworker", bank: "Statement" };

  // ---------- one row = one button: what it does (act, arg) and what it shows ----------
  const item = (act, arg, title, sub, right) => `<button type="button" class="fd-item" data-act="${act}" data-arg="${esc(arg)}" data-title="${esc(title)}">
      <span class="fd-ic fd-ic-${act}">${ICON[act] || ICON.design}</span><span class="fd-t">${esc(title)}</span><span class="fd-r">${esc(right || "")}</span><span class="fd-s">${esc(sub || "")}</span></button>`;
  function group(name, rows) {
    if (!rows.length) return "";
    const all = opened.has(name), shown = all ? rows : rows.slice(0, FIRST);
    return `<section class="fd-group"><h3>${esc(name)} <span>${num(rows.length)}</span></h3>${shown.join("")}${rows.length > FIRST ? `<button type="button" class="fd-more" data-more="${esc(name)}">${all ? "Show fewer" : `Show all ${num(rows.length)}`}</button>` : ""}</section>`;
  }
  const lotRow = (l) => item("lot", l.id, `${l.party} · ${l.dno || "no D. No."}`,
    [l.po ? `Challan ${l.po}` : "", `${l.pcs} pcs`, l.khata ? `Khata ${l.khata}` : "no khata", l.note].filter(Boolean).join(" · "),
    `${STATUS[Lots.status(l)]} · ${Lots.fmtShort(l.date)}`);
  const billRow = (l) => item("line", l.id, `${l.co} ${J.billText(l) ? "· Bill " + J.billText(l) : "· no bill no."} · ${l.dno}`,
    [l.party, `${num(l.work)} pcs × ${l.rateText || num(l.rate)}`, J.fmtDate(l.date) || J.fmtMonth(l.month)].join(" · "), rs(J.saleAmt(l)));

  /** Statement lines (owner, 26 Dec 2026): every typed word in the particular, bill no., C.No, bank, note or amount. */
  function bankRows(text) {
    const terms = text.trim().toUpperCase().split(/\s+/);
    if (!window.Statement || !window.BankUI || !window.BankUI.unlocked()) return []; // locked statements are not searched
    const d = window.Statement.load();
    return d.rows.filter((x) => { const hay = [x.party, x.bill, x.cno, x.bank, x.note, x.amount, window.Statement.CO_NAME[x.co]].join(" | ").toUpperCase(); return terms.every((t) => hay.includes(t)); })
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((x) => item("bank", x.id, `${x.party || "—"} · ${rs(x.amount)}`, [window.Statement.CO_NAME[x.co], x.side === "dep" ? "Deposit" : "Withdraw", x.cno, x.note].filter(Boolean).join(" · "), window.Statement.fmtDate(x.date)));
  }

  // ---------- views ----------
  /** Real words from this browser's data, to show what can be typed. */
  function examples() {
    const top = (list, size) => list.slice().sort((a, b) => size(b) - size(a))[0];
    const d = top([...ix.designs.values()], (x) => x.lots.length + x.lines.length);
    const p = top([...ix.parties.values()], (x) => x.lots.length + x.lines.length);
    const l = ix.lots.find((x) => x.po), k = ix.lots.find((x) => x.khata), c = ix.cards.find((x) => x.bobbin);
    return [["Design", d && d.dno], ["Party", p && p.name], ["Challan", l && l.po], ["Khata", k && k.khata], ["Colour", c && c.bobbin]].filter(([, v]) => v);
  }
  function results() {
    const text = $("#fdQ").value;
    if (!text.trim()) {
      const r = recent(), ex = examples();
      return `<div class="fd-try"><span>Try</span>${ex.map(([k, v]) => `<button type="button" class="fd-chip" data-try="${esc(v)}"><small>${k}</small>${esc(v)}</button>`).join("")}</div>`
        + (ex.length ? "" : `<p class="fd-none">Nothing to search yet. Import lots or Jobwork books first.</p>`)
        + group("Opened lately", r.filter((x) => x.act !== "bank" || (window.BankUI && window.BankUI.unlocked())).map((x) => item(x.act, x.arg, x.title, KIND[x.act] || "", "")))
        + `<section class="fd-group"><h3>Reports</h3>${item("checks", "", "Check these", "Pieces received and billed that do not match, and designs with no thread card", "")}</section>`;
    }
    const q = S.query(ix, text);
    const designs = () => group("Design", q.designs.map((d) => item("design", d.dno, d.dno, d.parties.slice(0, 4).join(", ") + (d.parties.length > 4 ? ` +${d.parties.length - 4}` : ""),
      [plural(d.lots, "lot"), plural(d.lines, "bill line")].join(" · "))));
    const parties = () => group("Party", q.parties.map((p) => item("party", p.key, p.name, p.names.filter((n) => n !== p.name).join(", "), [plural(p.lots, "lot"), plural(p.lines, "bill line")].join(" · "))));
    const challans = () => group("Party challan", q.challans.map((c) => item("challan", `${c.po}|${c.lots[0].party}`, `Challan ${c.po} · ${c.party}`, c.lots.map((l) => l.dno).join(", "), `${plural(c.lots.length, "lot")} · ${plural(c.lines.length, "bill line")}`)));
    const bills = () => group("Bills", q.bills.map((b) => item(b.lines.length === 1 ? "line" : "bill", b.lines.length === 1 ? b.lines[0].id : `${b.co}|${b.field}|${b.no}`, `${J.CO_NAME[b.co]} · ${b.field} ${b.no}`,
      [...new Set(b.lines.map((l) => l.party))].join(", ") + " · " + b.lines.map((l) => l.dno).join(", "), rs(b.lines.reduce((a, l) => a + J.saleAmt(l), 0)))));
    const workers = () => group("Khata and jobworker", q.workers.map((w) => item("worker", w.name, w.name, "Lots given and job bills", "")));
    const jobChallans = () => group("Job challan", q.jobChallans.map((c) => item("line", c.line.id, `Job challan ${c.challan} · ${c.worker || "no name"}`, `${c.line.party} · ${c.line.dno}`, `${c.line.co} · ${J.fmtDate(c.line.date)}`)));
    const colours = () => group("Thread colour", q.colours.map((c) => item("card", c.no, `Design ${c.no}`, `Used in ${c.where.join(" and ")}`, "")));
    const notes = () => group("Notes and products", q.notes.map((n) => (n.lot ? item("lot", n.lot.id, `${n.lot.party} · ${n.lot.dno}`, n.text, "Lot") : item("line", n.line.id, `${n.line.party} · ${n.line.dno}`, n.text, n.line.co))));
    // The best match on top: an exact design number, then challan and bill numbers, then party names
    const exactDesign = q.designs[0] && q.designs[0].rank === 0;
    const order = exactDesign ? [designs, challans, bills, parties] : /\d/.test(q.q) ? [challans, bills, designs, parties] : [parties, workers, designs, challans, bills];
    const rest = [designs, parties, challans, bills, workers, jobChallans, colours, notes].filter((f) => !order.includes(f));
    const bank = () => group("Statement", bankRows(text));
    return [...order, ...rest, bank].map((f) => f()).join("") || `<p class="fd-none">Nothing matches “${esc(text.trim())}”. Only the data in this browser is searched.</p>`;
  }

  const figs = (list) => `<div class="fd-figs">${list.map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join("")}</div>`;

  function designView(dno) {
    const d = S.designPage(ix, dno);
    if (!d) return `<p class="fd-none">That design is not in the data any more.</p>`;
    return `<h2>Design ${esc(d.dno)}${d.variants.length > 1 ? ` <small>includes ${esc(d.variants.filter((v) => v !== d.dno).join(", "))}</small>` : ""}</h2>
      ${figs([["Lots", num(d.lots)], ["Pieces in", num(d.pcsIn)], ["Pieces billed", num(d.billed)], ["Parties", num(d.parties.length)]])}
      <div class="fd-tw"><table class="fd-table"><thead><tr><th>Party</th><th class="n">Pieces in</th><th class="n">Billed</th><th class="n">Waiting lots</th><th class="n">Rate</th><th class="n">Sale</th></tr></thead>
      <tbody>${d.parties.map((p) => `<tr><td><button type="button" class="fd-link" data-act="party" data-arg="${esc(p.key)}">${esc(p.name)}</button></td><td class="n">${num(p.pcsIn)}</td><td class="n">${num(p.billed)}</td><td class="n">${p.waiting ? num(p.waiting) : "–"}</td>
        <td class="n">${p.rate == null ? "–" : num(p.rate)}${p.rates.length > 1 ? `<small>${p.rates.length} rates</small>` : ""}</td><td class="n">${p.sale ? rs(p.sale) : "–"}</td></tr>`).join("")}</tbody></table></div>
      ${group("Thread card", d.cards.map((c) => item("card", c.no, `Design ${c.no}`, `${Cards.needleCount(c)} needles${c.bobbin ? " · bobbin " + c.bobbin : ""}`, "Open card")))}
      ${d.cards.length ? "" : `<p class="fd-none">No thread card for this design.</p>`}
      ${group("Lots", d.parties.flatMap((p) => p.lots).sort((a, b) => b.date.localeCompare(a.date)).map(lotRow))}
      ${group("Bill lines", d.parties.flatMap((p) => p.lines).sort((a, b) => (b.date || "").localeCompare(a.date || "")).map(billRow))}
      ${group("Jobworkers", d.workers.map((w) => item("worker", w.worker, w.worker, `${plural(w.work, "piece")} · ${plural(w.lines, "line")}`, rs(w.amount))))}`;
  }

  function partyView(key) {
    const p = S.partyPage(ix, key);
    if (!p) return `<p class="fd-none">That party is not in the data any more.</p>`;
    return `<h2>${esc(p.name)}${p.names.length > 1 ? ` <small>also written ${esc(p.names.filter((n) => n !== p.name).join(", "))}</small>` : ""}</h2>
      ${figs([["Waiting lots", num(p.status.waiting)], ["On program", num(p.status.program)], ["Delivered", num(p.status.delivered)], ["Pieces in", num(p.pcsIn)], ["Sale", rs(p.sale)], ["Purchase", rs(p.cost)]])}
      ${p.ledgerName ? `<p><button type="button" class="btn" data-act="ledger" data-arg="${esc(p.ledgerName)}">Open ledger in Jobwork</button></p>` : ""}
      ${group("Waiting lots", p.lots.filter((l) => Lots.status(l) === "waiting").map(lotRow))}
      ${group("Designs", p.designs.map((d) => item("design", d.dno, d.dno, `${plural(d.lots, "lot")} · ${num(d.pcsIn)} pcs in · ${num(d.billed)} billed`, d.sale ? rs(d.sale) : "")))}
      ${group("Latest bill lines", p.lines.map(billRow))}
      ${group("Latest lots", p.lots.map(lotRow))}`;
  }

  function workerView(name) {
    const w = S.workerPage(ix, name);
    return `<h2>${esc(w.name)}</h2>
      ${figs([["Lots given", num(w.lots.length)], ["Lot pieces", num(w.pcs)], ["Billed work", num(w.work)], ["Purchase", rs(w.amount)], ["Job challans", num(w.challans.length)]])}
      ${group("Lots given", w.lots.map(lotRow))}${group("Job bill lines", w.lines.map(billRow))}`;
  }

  function challanView(arg) {
    const [po, party] = arg.split("|");
    const c = S.query(ix, po).challans.find((x) => x.po === po && ix.partyOf(x.party) === ix.partyOf(party));
    if (!c) return `<p class="fd-none">That challan is not in the data any more.</p>`;
    return `<h2>Challan ${esc(c.po)} <small>${esc(c.party)}</small></h2>${group("Lots of this challan", c.lots.map(lotRow))}${group("Bill lines of these designs", c.lines.map(billRow))}`;
  }

  function billView(arg) {
    const [co, field, no] = arg.split("|");
    const list = ix.lines.filter((l) => l.co === co && String(field === "Bill" ? l.bill : l.eb) === no);
    return `<h2>${esc(J.CO_NAME[co] || co)} <small>${esc(field)} ${esc(no)}</small></h2>${group("Bill lines", list.map(billRow))}`;
  }

  function checksView() {
    const c = S.checks(ix);
    const row = (r) => item("design", r.dno, `${r.party} · ${r.dno}`, "", `${num(r.pcsIn)} in · ${num(r.billed)} billed`);
    return `<h2>Check these</h2>
      <p class="fd-none">Hints only, not pending work. The books may stop earlier than Lot update, and repeat lots of one design are added together.</p>
      ${!ix.lines.length ? `<p class="fd-none">Import the Jobwork books to compare pieces.</p>` : ""}
      ${group("Billed less than received", c.less.map(row))}${group("Billed more than received", c.more.map(row))}${group("Waiting but already billed", c.waiting.map(row))}
      ${group("Design with no thread card", c.noCard.map((r) => item("design", r.dno, r.dno, "", plural(r.lots, "lot"))))}`;
  }

  const VIEWS = { results, design: designView, party: partyView, worker: workerView, challan: challanView, bill: billView, checks: checksView };
  function draw() {
    $("#fdBody").innerHTML = VIEWS[view.kind](view.arg);
    $("#fdBack").hidden = view.kind === "results";
  }

  // ---------- open / close / go ----------
  function open() {
    if (dlg.open) { $("#fdQ").select(); return; }
    if (document.querySelector("dialog[open]") || document.documentElement.classList.contains("picking")) return;
    ix = S.build({ lots: Lots.load(), jobwork: J.load(), cards: Cards.load() });
    before = document.activeElement;
    view = { kind: "results" }; stack = []; opened = new Set(); $("#fdQ").value = ""; // start with "Opened lately"
    dlg.showModal(); draw(); $("#fdQ").focus();
  }
  const close = () => { dlg.close(); if (before && before.focus && before.isConnected) before.focus({ preventScroll: true }); };
  function back() {
    if (view.kind === "results") return close();
    view = stack.pop() || { kind: "results" }; opened = new Set(); draw(); $("#fdQ").focus();
  }
  /** Go to a page of the app, then open the thing on it. */
  const goThen = (hash, fn) => { dlg.close(); if (location.hash !== hash) location.hash = hash; setTimeout(fn, 60); };
  function act(el) {
    const { act: what, arg, title } = el.dataset;
    if (title && what !== "checks" && what !== "ledger") remember({ act: what, arg, title });
    if (what === "lot") return goThen("#lots/list", () => window.LotsUI.open(arg));
    if (what === "line") return goThen("#jobs/year", () => window.JobsUI.openLine(arg));
    if (what === "ledger") return goThen("#jobs/year", () => window.JobsUI.party(arg));
    if (what === "bank") return goThen("#bank/sheet", () => window.BankUI.open(arg));
    if (what === "card") return goThen("#cards/dash", () => window.CardsUI.openDesign(arg));
    stack.push(view); view = { kind: what, arg }; opened = new Set(); draw();
    $("#fdBody").scrollTop = 0; $("#fdQ").focus();
  }

  dlg.addEventListener("click", (e) => {
    const t = e.target;
    if (t === dlg || t.closest("#fdClose")) return close();
    if (t.closest("#fdBack")) return back();
    const m = t.closest("[data-more]");
    if (m) { const n = m.dataset.more, y = $("#fdBody").scrollTop; if (!opened.delete(n)) opened.add(n); draw(); $("#fdBody").scrollTop = y; return; }
    const c = t.closest("[data-try]");
    if (c) { $("#fdQ").value = c.dataset.try; view = { kind: "results" }; stack = []; opened = new Set(); draw(); $("#fdQ").focus(); return; }
    const a = t.closest("[data-act]");
    if (a) act(a);
  });
  let timer;
  $("#fdQ").addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(() => { view = { kind: "results" }; stack = []; opened = new Set(); draw(); $("#fdBody").scrollTop = 0; }, 90); });
  dlg.addEventListener("cancel", (e) => { e.preventDefault(); back(); });
  dlg.addEventListener("keydown", (e) => {
    e.stopPropagation(); // page keys (N, P, /, 1–3) stay off while the box is open
    if (e.key === "Escape") { e.preventDefault(); back(); return; }
    const rows = [...dlg.querySelectorAll("#fdBody .fd-item, #fdBody .fd-more, #fdBody .fd-link")];
    const i = rows.indexOf(document.activeElement), inBox = e.target.id === "fdQ";
    if (e.key === "ArrowDown") { e.preventDefault(); const n = rows[Math.min(rows.length - 1, i + 1)]; if (n) n.focus(); return; }
    if (e.key === "ArrowUp") { e.preventDefault(); if (i <= 0) $("#fdQ").focus(); else rows[i - 1].focus(); return; }
    if (e.key === "Enter" && inBox) {
      e.preventDefault(); clearTimeout(timer); view = { kind: "results" }; draw();
      const first = dlg.querySelector("#fdBody .fd-item"); if (first && $("#fdQ").value.trim()) act(first);
    }
  });
  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (e.key === "k" || e.key === "K")) { e.preventDefault(); open(); }
  });
  const btn = document.getElementById("railFind");
  if (btn) btn.addEventListener("click", open);
  window.Find = { open };
})();
