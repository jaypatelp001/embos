/* EmbOS — Search (owner, 26 Dec 2026; one simple list since 28 Dec 2026: "party name, design number, lot position,
   and if delivered the company with the bill number"). Opens from the start page, the top bar box, the phone's bottom bar and Ctrl+K.
   Logic is in search.js; this file draws it. It never changes data. */
(function () {
  "use strict";
  const S = window.Search, J = window.Jobwork, Lots = window.Lots;
  const dlg = document.getElementById("findDlg");
  if (!S || !J || !Lots || !dlg) return;
  const $ = (s) => dlg.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = (n) => Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });
  const PAGE = 50;
  const boxes = ["pickQ", "topQ"].map((id) => document.getElementById(id)).filter(Boolean); // start page, top bar
  let ix = null, found = [], limit = PAGE, timer;

  const load = () => { ix = S.build({ lots: Lots.load(), jobwork: J.load() }); };
  /** Where the lot is, in words. */
  function position(r) {
    if (r.state === "waiting") return ["wait", "Waiting", ""];
    if (r.state === "program") return ["prog", "On program", r.khata];
    if (r.state === "part") return ["part", "Part delivered", typeof r.pcs === "number" ? `${num(r.sent)} of ${num(r.pcs)} pcs` : ""];
    if (r.state === "closed") return ["shut", Lots.DONE[r.lot.done] || "Closed", ""];
    return ["done", "Delivered", ""];
  }
  function billText(r) {
    const by = new Map();
    for (const b of r.bills) { if (!by.has(b.co)) by.set(b.co, []); if (b.no) by.get(b.co).push(b.no); }
    return [...by].map(([co, nos]) => `<b>${esc(co)}</b><span>${nos.length ? `Bill ${esc(nos.join(", "))}` : "No bill number"}</span>`).join("");
  }
  function rowHtml(r, i) {
    const [cls, word, more] = position(r);
    const facts = [r.po && `Challan ${r.po}`, r.pcs !== "" && r.pcs != null && `${typeof r.pcs === "number" ? num(r.pcs) : r.pcs} pcs`, r.date && (r.lot ? `came ${Lots.fmtShort(r.date)}` : J.dmy(r.date))].filter(Boolean).join(", ");
    return `<tr data-i="${i}" tabindex="0" title="${r.lot ? "Open this lot" : "Open this bill"}"><td class="fs-party"><b>${esc(r.party)}</b><small>${esc(facts)}</small></td><td class="fs-dno">${esc(r.dno) || "–"}</td>
      <td><span class="fs-pos ${cls}">${word}</span>${more ? `<small>${esc(more)}</small>` : ""}</td><td class="fs-bill">${billText(r)}</td></tr>`;
  }
  function draw() {
    const box = $("#fdList"), q = $("#fdQ").value.trim();
    $("#fdClear").hidden = !q;
    const sug = q ? S.suggest(ix, q) : [];
    $("#fdSug").hidden = !sug.length;
    $("#fdSug").innerHTML = sug.map((x) => `<button type="button" data-sug="${esc(x.text)}">${esc(x.text)} <small>${num(x.lots)}</small></button>`).join("");
    if (!q) { box.innerHTML = '<p class="fs-none">Type a party name, a design number, a challan or a bill number.</p>'; return; }
    if (!found.length) { box.innerHTML = `<p class="fs-none">Nothing found for <b>${esc(q)}</b>.</p>`; return; }
    box.innerHTML = `${found[0].similar ? `<p class="fs-near">No name is written like <b>${esc(q)}</b>. These sound or look similar.</p>` : ""}<table class="fs-table"><thead><tr><th>Party</th><th>Design</th><th>Lot position</th><th>Company and bill no.</th></tr></thead><tbody>${found.slice(0, limit).map(rowHtml).join("")}</tbody></table>
      ${found.length > limit ? `<button type="button" class="btn fs-more" id="fsMore">Show more (${num(found.length - limit)})</button>` : ""}`;
  }
  function run() { limit = PAGE; found = S.find(ix, $("#fdQ").value); draw(); $("#fdList").scrollTop = 0; }

  function open(text) {
    load();
    $("#fdQ").value = text || "";
    run();
    if (!dlg.open) dlg.showModal();
    const i = $("#fdQ"); i.focus(); i.setSelectionRange(i.value.length, i.value.length);
  }
  function close() { clearTimeout(timer); if (dlg.open) dlg.close(); for (const b of boxes) b.value = ""; }
  /** Leave the search and open the lot (or the bill, when there is no lot). */
  function go(r) {
    close();
    if (window.closeStartPage) window.closeStartPage();
    const hash = r.lot ? "#lots/list" : "#jobs/year";
    if (location.hash !== hash) location.hash = hash;
    setTimeout(() => (r.lot ? window.LotsUI.open(r.lot.id) : window.JobsUI.openLine(r.line.id)), 60);
  }

  dlg.addEventListener("click", (e) => {
    const t = e.target;
    if (t === dlg || t.closest("#fdClose")) return close();
    if (t.closest("#fdClear")) { $("#fdQ").value = ""; run(); return $("#fdQ").focus(); }
    const sg = t.closest("[data-sug]"); if (sg) { $("#fdQ").value = sg.dataset.sug; run(); return $("#fdQ").focus(); }
    if (t.closest("#fsMore")) { const y = $("#fdList").scrollTop; limit += PAGE * 4; draw(); $("#fdList").scrollTop = y; return; }
    const tr = t.closest("tr[data-i]"); if (tr) go(found[Number(tr.dataset.i)]);
  });
  $("#fdQ").addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(run, 90); });
  dlg.addEventListener("cancel", (e) => { e.preventDefault(); close(); });
  dlg.addEventListener("keydown", (e) => {
    e.stopPropagation(); // page keys (N, P, /, 1–3) stay off while the box is open
    if (e.key === "Escape") { e.preventDefault(); return close(); }
    const rows = [...dlg.querySelectorAll("tr[data-i]")], at = rows.indexOf(document.activeElement);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const k = at + (e.key === "ArrowDown" ? 1 : -1);
      if (k < 0) $("#fdQ").focus(); else if (rows[k]) rows[k].focus();
    } else if (e.key === "Enter" && at >= 0) { e.preventDefault(); go(found[Number(rows[at].dataset.i)]); }
    else if (e.key === "Enter" && e.target.id === "fdQ") { e.preventDefault(); clearTimeout(timer); run(); if (!matchMedia("(hover: hover)").matches) e.target.blur(); }
  });
  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (e.key === "k" || e.key === "K")) { e.preventDefault(); open(); }
  });
  const rf = document.getElementById("railFind"); // phone bottom bar
  if (rf) rf.addEventListener("click", () => open());

  // Start page box and top bar box: the first letter opens the search with it.
  for (const pq of boxes) {
    pq.addEventListener("input", () => { if (pq.value.trim()) open(pq.value); });
    pq.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); open(pq.value); } });
  }
  const tries = document.getElementById("pickTry"); // examples come from this browser's data
  if (tries) tries.addEventListener("click", (e) => { const b = e.target.closest("[data-try]"); if (b) open(b.dataset.try); });
  function startExamples() {
    if (!tries) return;
    load();
    const last = ix.rows.filter((r) => r.lot).sort((a, b) => b.date.localeCompare(a.date)), get = (k) => (last.find((r) => r[k]) || {})[k];
    const billed = ix.rows.find((r) => r.bills.some((b) => b.no)), ex = [["Party", get("party")], ["Design", get("dno")], ["Challan", get("po")], ["Bill", billed && billed.bills.find((b) => b.no).no]].filter((x) => x[1]);
    tries.innerHTML = ex.length ? `<span>Try</span>${ex.map(([k, v]) => `<button type="button" data-try="${esc(v)}">${k} <b>${esc(v)}</b></button>`).join("")}` : "";
  }
  window.Find = { open, startExamples };
})();
