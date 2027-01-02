/* EmbOS — Machines: add, change and stop a machine on screen (owner, 2 Jan 2027: "easy, not technical").
   A new machine is "like" a built-in machine of the same firm, so it uses a formula that is already tested.
   The rules and the saving are in store.js (addMachine, changeMachine, stopMachine); this file draws the card on
   Staff & Rates and one window with four short questions. app.js starts it with createMachinesUI(ctx). */
window.createMachinesUI = function (ctx) {
  "use strict";
  const { state, toast, changed, Y, M } = ctx;
  const SA = Engine.IS_SA;
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = (n) => Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });
  const rs = (n) => "₹" + num(n);
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const ratesAt = (month) => { const [y, m] = month.split("-").map(Number); return Store.ratesFor(state, y, m); };
  const X = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';
  const PLUS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/><path d="M12 5v14"/></svg>';

  // ---------------------------------------------------------------------------
  // The types to choose from, in plain words, with the amounts of the month chosen
  // ---------------------------------------------------------------------------
  const first = Engine.BASE_MACHINES[0];
  function types(month) {
    const r = ratesAt(month), sp = r.special, f = sp.flat;
    const above = (k) => `${rs(f.machines[k].base)} a shift, then ${rs(f.rupees)} more for every ${num(f.per)} stitches above ${num(f.machines[k].threshold)}`;
    if (SA) return [{ like: first, title: "M-1 to M-5", tag: "Salary + bonus", text: "Pallu or C Pallu, Multi or Sequence, Fixed or Stitch" }];
    return [
      { like: 1, title: "M-1 to M-9", tag: "Salary + bonus", text: `Day salary, plus bonus. Fixed or Stitch. Bonus grows from ${num((r.ranges[1] || r.ranges[0]).from)} stitches` },
      { like: 10, title: "M-10", tag: "Bonus only", text: `Fixed: ${rs(sp.m10.minimum)}, grows in steps from ${num(sp.m10.steps[0].from)} stitches. Stitch: 1 operator only` },
      ...[11, 12, 13].map((k) => ({ like: k, title: `M-${k}`, tag: "Bonus only", text: above(k) })),
      { like: 14, title: "M-14", tag: "Bonus only", text: `Fixed: ${above(14)}. Stitch: ${rs(sp.m14.stitchMinimum)} up to ${num(sp.m14.stitchAbove)} stitches` },
    ];
  }
  const likeText = (like) => (SA ? "M-1 to M-5" : like <= 9 ? "M-1 to M-9" : `M-${like}`);

  // ---------------------------------------------------------------------------
  // The amounts a type has, written as sentences. "₹" = whole rupees, "₹." = may have paise, "n" = stitches.
  // ---------------------------------------------------------------------------
  function fields(like) {
    const flat = (k) => ({ label: "Every shift", parts: [["₹", `special.flat.machines.${k}.base`], "up to", ["n", `special.flat.machines.${k}.threshold`], "stitches, then", ["₹.", "special.flat.rupees"], "more for every", ["n", "special.flat.per"], "stitches above"] });
    if (SA) return [
      { label: "Salary, 1 operator", parts: ["Multi", ["₹", "sa.soloMulti"], "Sequence", ["₹", "sa.soloSequence"]] },
      { label: "Salary, 2 or more (shared)", parts: ["Multi", ["₹", "sa.multi"], "Sequence", ["₹", "sa.sequence"]] },
      { label: "Pallu + Fixed: bonus", table: "sa.steps", head: ["From stitches", "Multi", "Sequence"], cols: [["n", "from"], ["₹", "multi"], ["₹", "sequence"]] },
      { label: "Above each step", parts: [["₹.", "sa.topRupees"], "more for every", ["n", "sa.topPer"], "stitches"] },
      { label: "Pallu + Stitch", parts: ["Multi", ["₹.", "sa.stitchMultiRupees"], "Sequence", ["₹.", "sa.stitchRupees"], "for every", ["n", "sa.stitchPer"], "stitches"] },
      { label: "C Pallu", parts: ["Fixed", ["₹", "sa.cFixed"], "a shift. Stitch", ["₹.", "sa.cRupees"], "for every", ["n", "sa.cPer"], "stitches"] },
    ];
    if (like === 10) return [
      { label: "Fixed: small count", parts: [["₹", "special.m10.minimum"], "below the first step"] },
      { label: "Fixed: steps", table: "special.m10.steps", head: ["From stitches", "Pays"], cols: [["n", "from"], ["₹", "amount"]] },
      { label: "Above each step", parts: [["₹.", "special.m10.topRupees"], "more for every", ["n", "special.m10.topPer"], "stitches"] },
      { label: "Stitch", parts: [["₹.", "special.m10.stitchRupees"], "for every", ["n", "special.m10.stitchPer"], "stitches"] },
    ];
    if (like === 14) return [
      { ...flat(14), label: "Fixed" },
      { label: "Stitch: small count", parts: [["₹", "special.m14.stitchMinimum"], "up to", ["n", "special.m14.stitchAbove"], "stitches"] },
      { label: "Stitch: above that", parts: [["₹.", "special.m14.stitchRupees"], "for every", ["n", "special.m14.stitchPer"], "stitches, and", ["₹.", "special.m14.stitchAboveRupees"], "more for each block above the limit"] },
    ];
    if (like >= 11) return [flat(like)];
    return [
      { label: "Day wage", parts: [["₹", "fixWage"], "for 1 operator on Fixed"] },
      { label: "Bonus", table: "ranges", head: ["From stitches", "Stitch: extra", "Fixed, 1 operator: bonus", "Fixed, 2 or more: shared"], cols: [["n", "from"], ["₹", "stitchExtra"], ["₹", "fixBonus"], ["₹", "shared"]], zero: true },
      { label: "Stitch", parts: [["₹.", "stitchRupees"], "for every", ["n", "stitchPer"], "stitches"] },
      { label: "Fixed: above each step", parts: [["₹.", "fixTopRupees"], "more for every", ["n", "fixTopPer"], "stitches"] },
    ];
  }
  const MAX_STEPS = 12; // lines in one step table of a machine
  const minSteps = (f) => (f.zero ? 2 : 1); // "ranges" starts with the 0 line, which always stays
  const at = (o, path) => path.split(".").reduce((x, k) => x[k], o);
  const put = (o, path, v) => { const ks = path.split("."), last = ks.pop(); ks.reduce((x, k) => x[k], o)[last] = v; };
  const readNum = (t) => { const s = String(t).replace(/[₹,\s]/g, ""); return s === "" ? NaN : Number(s); };
  function box(kind, path, label, off) {
    const money = kind !== "n";
    return `<span class="mx-in${money ? " is-rs" : ""}">${money ? '<i aria-hidden="true">₹</i>' : ""}<input class="input" inputmode="${kind === "₹." ? "decimal" : "numeric"}" autocomplete="off" data-kind="${kind}" data-path="${path}" value="${num(at(d.rates, path))}" aria-label="${esc(label)}"${off ? " disabled" : ""}></span>`;
  }
  function amountsHtml() {
    return fields(d.like).map((f) => {
      if (f.parts) return `<div class="mx-row"><span class="mx-lab">${f.label}</span><span class="mx-say">${f.parts.map((p) => (Array.isArray(p) ? box(p[0], p[1], `${f.label} ${p[0] === "n" ? "stitches" : "rupees"}`) : `<span>${p}</span>`)).join(" ")}</span></div>`;
      const list = at(d.rates, f.table);
      return `<div class="mx-row"><span class="mx-lab">${f.label}</span><div class="mx-tw"><table class="mx-table"><thead><tr>${f.head.map((h) => `<th>${h}</th>`).join("")}<th><span class="sr-only">Remove</span></th></tr></thead><tbody>${list.map((_, i) =>
        `<tr>${f.cols.map(([k, key], c) => `<td>${box(k, `${f.table}.${i}.${key}`, `${f.head[c]}, line ${i + 1}`, f.zero && i === 0 && c === 0)}</td>`).join("")}<td>${list.length > minSteps(f) && !(f.zero && i === 0) ? `<button type="button" class="icon-btn mx-del" data-step-del="${i}" data-steps="${f.table}" aria-label="Remove line ${i + 1}" title="Remove this step">${X}</button>` : ""}</td></tr>`).join("")}</tbody></table>
        <button type="button" class="btn btn-sm mx-addstep" data-step-add="${f.table}"${list.length >= MAX_STEPS ? " disabled" : ""}>${PLUS}Add step</button></div></div>`;
    }).join("");
  }
  /** Check the typed amounts into d.rates. Returns "" or what is wrong; marks the wrong boxes. */
  function readAmounts() {
    let bad = "";
    dlg.querySelectorAll("[data-path]").forEach((i) => {
      const k = i.dataset.kind, v = readNum(i.value);
      const ok = Number.isFinite(v) && (k === "n" ? Number.isInteger(v) && v >= (i.disabled ? 0 : 1) : k === "₹" ? Number.isInteger(v) && v >= 0 : v >= 0);
      i.classList.toggle("invalid", !ok);
      if (ok) put(d.rates, i.dataset.path, v);
      else if (!bad) bad = k === "n" ? "Type a whole number of stitches in the red box." : k === "₹" ? "Type whole rupees in the red box." : "Type rupees in the red box.";
    });
    if (bad) return bad;
    for (const f of fields(d.like)) if (f.table) {
      const list = at(d.rates, f.table), i = list.findIndex((x, k) => k && x.from <= list[k - 1].from);
      if (i > 0) { const el = dlg.querySelector(`[data-path="${f.table}.${i}.from"]`); if (el) el.classList.add("invalid"); return "Each line must start at more stitches than the line above it."; }
    }
    return "";
  }

  /** One more line after the last: it goes on by the same jump as the two lines above it. */
  function addStep(path) {
    const bad = readAmounts();
    if (bad) { fail(bad); const el = $(".invalid"); if (el) el.focus(); return; }
    const list = at(d.rates, path), a = list[list.length - 1], up = list[list.length - 2], b = up && up.from ? up : null; // the 0 line is no step
    const next = {};
    for (const k of Object.keys(a)) next[k] = a[k] + (b ? Math.max(0, a[k] - b[k]) : k === "from" ? 50000 : 100);
    list.push(next);
    redraw(`[data-path="${path}.${list.length - 1}.from"]`);
  }
  function removeStep(path, i) {
    readAmounts(); // keep what is typed in the other boxes
    at(d.rates, path).splice(i, 1);
    redraw(`[data-step-add="${path}"]`);
  }
  /** Draw again at the same place, with the focus on a box. */
  function redraw(sel) {
    const keep = $(".mx-body").scrollTop; draw(); $(".mx-body").scrollTop = keep;
    const el = $(sel); if (el) { el.focus({ preventScroll: true }); if (el.select) el.select(); el.scrollIntoView({ block: "nearest" }); }
  }

  // ---------------------------------------------------------------------------
  // The window
  // ---------------------------------------------------------------------------
  const dlg = document.createElement("dialog");
  dlg.className = "mx-dlg"; dlg.setAttribute("aria-labelledby", "mxTitle");
  document.body.appendChild(dlg);
  const $ = (s) => dlg.querySelector(s);
  let d = null; // what is typed: { no, edit, name, like, from, own, rates, payFrom, try }

  const nowMonth = () => Store.ym(Y(), M());
  function seg(name, label, list, value) {
    return `<div class="field"><span class="field-label" id="mx-${name}">${label}</span><div class="seg" role="radiogroup" aria-labelledby="mx-${name}">${list.map(([v, t]) => `<button type="button" role="radio" data-try="${name}" data-value="${v}" aria-checked="${String(v) === String(value)}">${t}</button>`).join("")}</div></div>`;
  }
  const radio = (name, value, on, title, text, tag, off) => `<label class="mx-pick${off ? " is-off" : ""}"><input type="radio" name="${name}" value="${value}"${on ? " checked" : ""}${off ? " disabled" : ""}><span class="mx-pick-in"><b>${title}${tag ? `<em class="${tag === "Bonus only" ? "is-bonus" : ""}">${tag}</em>` : ""}</b><small>${text}</small></span></label>`;

  function draw() {
    const shifts = d.edit ? Store.machineShifts(state, d.no).length : 0, list = types(d.from || nowMonth());
    const what = d.edit ? `Change M-${d.no}` : "Add machine";
    dlg.innerHTML = `<form class="mx-form" novalidate>
      <header class="mx-head"><h2 id="mxTitle">${what}</h2><button type="button" class="icon-btn" data-mx-close aria-label="Close">${X}</button></header>
      <div class="mx-body">
        <section class="mx-sec"><h3>${d.edit ? "Machine" : "1. New machine"}</h3>
          <div class="mx-top${d.edit ? " is-edit" : ""}">
            ${d.edit ? "" : `<label class="field"><span class="field-label">Machine number</span><span class="mx-in mx-no"><i aria-hidden="true">M-</i><input class="input" id="mxNo" inputmode="numeric" maxlength="2" autocomplete="off" value="${esc(d.no)}"></span></label>`}
            <label class="field"><span class="field-label">Name <span class="opt">if you want</span></span><input class="input" id="mxName" maxlength="24" autocomplete="off" value="${esc(d.name)}" placeholder="Tajima"></label>
            <label class="field"><span class="field-label">Starts from</span><input type="month" class="input" id="mxFrom" value="${d.from}"></label>
          </div></section>
        ${SA || d.edit && shifts ? "" : `<section class="mx-sec"><h3>${d.edit ? "" : "2. "}Which machine is it like?</h3><div class="mx-types">${list.map((t) => radio("mxLike", t.like, t.like === d.like, `Like ${t.title}`, t.text, t.tag)).join("")}</div></section>`}
        <section class="mx-sec"><h3>${d.edit ? "" : SA ? "2. " : "3. "}How much does it pay?</h3>
          <div class="mx-pays">${radio("mxPay", "same", !d.own, `Same as ${likeText(d.like)}`, `When you change the pay of ${likeText(d.like)}, this machine changes too`)}${radio("mxPay", "own", d.own, "Different amounts", "Only for this machine")}</div>
          ${d.own ? `<div class="mx-amounts">${amountsHtml()}</div>` : ""}
          ${d.edit ? `<label class="field mx-payfrom" id="mxPayRow"${payTouched() ? "" : " hidden"}><span class="field-label">New pay starts from</span><input type="month" class="input" id="mxPayFrom" value="${d.payFrom}"></label><p class="mx-effect" id="mxEffect"></p>` : ""}
        </section>
        <section class="mx-sec mx-try"><h3>${d.edit ? "" : SA ? "3. " : "4. "}Check the pay</h3>
          <div class="mx-tryrow">
            <label class="field"><span class="field-label">Stitches</span><input class="input" id="mxSt" inputmode="numeric" autocomplete="off" value="${esc(d.try.stitch)}"></label>
            ${SA ? seg("pallu", "Work", [["Pallu", "Pallu"], ["C", "C Pallu"]], d.try.pallu) : ""}
            ${Engine.hasMode(d.like) ? seg("mode", "Fixed / Stitch", [["Fixed", "Fixed"], ["Stitch", "Stitch"]], d.try.mode) : ""}
            ${SA && d.try.pallu !== "C" ? seg("seq", "Multi / Sequence", [["Multi", "Multi"], ["Sequence", "Sequence"]], d.try.seq) : ""}
            ${seg("ops", "Operators", [1, 2, 3, 4].map((n) => [n, n]), d.try.ops)}
          </div>
          <div class="mx-result" id="mxResult" role="status" aria-live="polite"></div>
        </section>
      </div>
      <footer class="mx-foot"><p class="mx-err" id="mxErr" role="alert" hidden></p><button type="button" class="btn" data-mx-close>Cancel</button><button type="submit" class="btn btn-primary" id="mxSave"></button></footer>
    </form>`;
    live();
  }
  /** In Change: has the pay part been changed from what is saved? */
  function payTouched() { return d.edit && (d.own !== !!d.was || (d.own && JSON.stringify(d.rates) !== JSON.stringify(d.was))); }

  /** Everything that follows the typing: button name, the pay example, the effect on shifts already entered. */
  function live() {
    const bad = d.own ? readAmounts() : "";
    $("#mxSave").textContent = d.edit ? "Save" : `Add M-${d.no || "…"}`;
    const t = d.try, st = readNum(t.stitch), ops = Array.from({ length: t.ops }, (_, i) => "OP" + i);
    const row = { machine: d.like, stitch: st, mode: Engine.hasMode(d.like) ? t.mode : "", pallu: t.pallu, seq: t.seq, ops };
    const base = ratesAt(d.from || nowMonth()), out = $("#mxResult");
    if (bad) out.innerHTML = `<p class="mx-wait">${bad}</p>`;
    else if (!Number.isInteger(st) || st < 0) out.innerHTML = `<p class="mx-wait">Type the stitches of one shift to see the pay.</p>`;
    else {
      const r = Engine.calcBonus(row, d.own ? d.rates : base), old = Engine.calcBonus(row, base);
      if (r.bonus === null) out.innerHTML = `<p class="mx-wait">${t.mode === "Stitch" && t.ops > 1 ? "On this type, Stitch is for 1 operator only. Choose Fixed, or 1 operator." : esc(r.explain)}</p>`;
      else {
        const sal = Math.min(r.bonus, r.salaryPart || 0), day = Engine.paysDayRate(d.like) && !SA && !r.soloFix;
        const note = sal ? `Salary ${rs(sal)} + bonus ${rs(r.bonus - sal)}` : day ? "Bonus. The day salary is paid as on M-1 to M-9" : SA ? "Bonus" : "Bonus only, no day salary";
        out.innerHTML = `<p class="mx-pay"><span>${t.ops === 1 ? "The operator gets" : "Each operator gets"}</span><b>${rs(r.bonus)}</b><small>${note}</small></p>${d.own && old.bonus !== null && old.bonus !== r.bonus ? `<p class="mx-old">${likeText(d.like)} pays ${rs(old.bonus)} for the same work</p>` : ""}`;
      }
    }
    if (d.edit) {
      const touched = payTouched(); $("#mxPayRow").hidden = !touched;
      $("#mxEffect").textContent = touched && !bad ? effect() : "";
    }
  }
  /** What a new pay does to shifts already entered. */
  function effect() {
    if (!/^\d{4}-\d{2}$/.test(d.payFrom)) return "";
    const trial = { ...state, machines: clone(state.machines) }, x = Store.findMachine(trial, d.no);
    x.rates = x.rates.filter((h) => h.from !== d.payFrom).concat({ from: d.payFrom, rates: d.own ? d.rates : null });
    const list = Store.machineShifts(state, d.no).filter((e) => e.date.slice(0, 7) >= d.payFrom);
    if (!list.length) return `No shifts entered from ${Store.monthText(d.payFrom)} yet. Older months keep their pay.`;
    const sum = (s) => list.reduce((t, e) => t + (Store.bonus(s, e).bonus || 0) * (e.ops || []).length, 0), a = sum(state), b = sum(trial);
    return `${list.length} ${list.length === 1 ? "shift is" : "shifts are"} already entered from ${Store.monthText(d.payFrom)}. Their pay ${a === b ? "stays" : `changes from ${rs(a)} to`} ${rs(b)}.`;
  }

  const show = () => { draw(); if (!dlg.open) dlg.showModal(); dlg.querySelector(".mx-body").scrollTop = 0; };
  const tryStart = () => ({ stitch: "5,00,000", mode: "Fixed", pallu: "Pallu", seq: "Multi", ops: 2 });
  /** preset = { no, from, done } — used by the Excel import, which knows the missing machine. */
  function openAdd(preset = {}) {
    if (Engine.MACHINES.length >= Engine.MAX_MACHINES) return toast(`At most ${Engine.MAX_MACHINES} machines in one firm.`, true);
    d = { edit: false, no: preset.no || Store.nextMachineNo(), name: "", like: first, from: preset.from || nowMonth(), own: false, rates: null, try: tryStart(), done: preset.done };
    show();
    const n = $("#mxName"); if (matchMedia("(hover: hover)").matches) n.focus();
  }
  function openChange(no) {
    const x = Store.findMachine(state, no); if (!x) return;
    const month = x.to && x.to < nowMonth() ? x.to : x.from > nowMonth() ? x.from : nowMonth(), own = Store.ownRates(state, no, month);
    d = { edit: true, no, name: x.name || "", like: x.like, from: x.from, own: !!own, was: own ? Engine.normalizeRates(own) : null, rates: own ? clone(Engine.normalizeRates(own)) : null, payFrom: month, try: tryStart() };
    show();
  }
  /** "Stop using it": a small window with one question. */
  function openStop(no) {
    const x = Store.findMachine(state, no); if (!x) return;
    const last = Store.machineShifts(state, no).map((e) => e.date.slice(0, 7)).sort().pop();
    const to = [last || x.from, nowMonth(), x.from].sort().pop();
    d = { stop: no };
    dlg.innerHTML = `<form class="mx-form mx-small" novalidate><header class="mx-head"><h2 id="mxTitle">Stop M-${no}</h2><button type="button" class="icon-btn" data-mx-close aria-label="Close">${X}</button></header>
      <div class="mx-body"><section class="mx-sec"><label class="field"><span class="field-label">Last month it works</span><input type="month" class="input" id="mxTo" value="${to}"></label>
        <p class="hint">After this month M-${no} is not shown. Its old shifts and pay stay. You can start it again any time.</p></section></div>
      <footer class="mx-foot"><p class="mx-err" id="mxErr" role="alert" hidden></p><button type="button" class="btn" data-mx-close>Cancel</button><button type="submit" class="btn btn-primary">Stop M-${no}</button></footer></form>`;
    if (!dlg.open) dlg.showModal();
  }
  const fail = (msg, sel) => { const e = $("#mxErr"); e.hidden = false; e.textContent = msg; const el = sel && $(sel); if (el) { el.classList.add("invalid"); el.focus(); } };
  const WHERE = { no: "#mxNo", from: "#mxFrom", payFrom: "#mxPayFrom", to: "#mxTo" };
  function save() {
    if (d.stop) {
      const r = Store.stopMachine(state, d.stop, $("#mxTo").value);
      if (!r.ok) return fail(r.error, WHERE[r.field]);
      dlg.close(); changed(); return toast(`M-${r.machine.no} stops after ${Store.monthText(r.machine.to)}.`);
    }
    if (d.own) { const bad = readAmounts(); if (bad) { fail(bad); const el = $(".invalid"); if (el) el.focus(); return; } }
    const rates = d.own ? d.rates : null;
    const r = d.edit ? Store.changeMachine(state, d.no, { name: d.name, like: d.like, from: d.from, payFrom: d.payFrom, rates: payTouched() || d.like !== Store.findMachine(state, d.no).like ? rates : undefined })
      : Store.addMachine(state, { no: readNum(d.no), name: d.name, like: d.like, from: d.from, rates });
    if (!r.ok) return fail(r.error, WHERE[r.field]);
    const done = d.done; dlg.close(); changed();
    toast(d.edit ? `M-${r.machine.no} saved.` : `M-${r.machine.no} added from ${Store.monthText(r.machine.from)}. It pays like ${likeText(r.machine.like)}${rates ? " with its own amounts" : ""}.`);
    if (done) done();
  }

  dlg.addEventListener("click", (e) => {
    if (e.target === dlg || e.target.closest("[data-mx-close]")) return dlg.close();
    const add = e.target.closest("[data-step-add]"), del = e.target.closest("[data-step-del]");
    if (add) return addStep(add.dataset.stepAdd);
    if (del) return removeStep(del.dataset.steps, Number(del.dataset.stepDel));
    const b = e.target.closest("[data-try]");
    if (b) {
      const k = b.dataset.try; d.try[k] = k === "ops" ? Number(b.dataset.value) : b.dataset.value;
      if (k === "pallu") { const keep = dlg.querySelector(".mx-body").scrollTop; draw(); dlg.querySelector(".mx-body").scrollTop = keep; const again = $(`[data-try="pallu"][data-value="${d.try.pallu}"]`); if (again) again.focus(); return; }
      b.parentElement.querySelectorAll("button").forEach((x) => x.setAttribute("aria-checked", String(x === b)));
      live();
    }
  });
  dlg.addEventListener("input", (e) => {
    if (d.stop) return;
    const t = e.target;
    $("#mxErr").hidden = true; t.classList.remove("invalid");
    if (t.id === "mxNo") d.no = t.value.replace(/\D/g, "");
    else if (t.id === "mxName") d.name = t.value;
    else if (t.id === "mxSt") d.try.stitch = t.value;
    else if (t.id === "mxPayFrom") d.payFrom = t.value;
    live();
  });
  dlg.addEventListener("change", (e) => {
    const t = e.target;
    if (!d.stop && ["mxLike", "mxPay"].includes(t.name) || t.id === "mxFrom") {
      if (t.name === "mxLike") { d.like = Number(t.value); d.own = false; d.rates = null; }
      else if (t.name === "mxPay") { d.own = t.value === "own"; d.rates = d.own ? clone(d.was || ratesAt(d.edit ? d.payFrom : d.from || nowMonth())) : null; }
      else d.from = t.value;
      const keep = $(".mx-body").scrollTop; draw(); $(".mx-body").scrollTop = keep;
      const back = t.id ? $("#" + t.id) : $(`input[name="${t.name}"]:checked`); if (back) back.focus({ preventScroll: true });
    } else if (t.dataset.path || t.id === "mxSt") { const v = readNum(t.value); if (Number.isFinite(v)) t.value = num(v); } // 200000 → 2,00,000
  });
  dlg.addEventListener("keydown", (e) => {
    e.stopPropagation(); // the page's own keys stay off while the window is open
    if (e.key === "Enter" && e.target.matches("input")) { e.preventDefault(); e.target.blur(); } // never adds by accident
    const r = e.target.closest('[role="radio"]');
    if (r && /^Arrow(Left|Right)$/.test(e.key)) { const n = e.key === "ArrowRight" ? r.nextElementSibling : r.previousElementSibling; if (n) { e.preventDefault(); n.focus(); } }
  });
  dlg.addEventListener("submit", (e) => { e.preventDefault(); save(); });

  // ---------------------------------------------------------------------------
  // The Machines card on Staff & Rates
  // ---------------------------------------------------------------------------
  const card = document.getElementById("machCard");
  function render() {
    const list = state.machines || [], now = nowMonth(), base = Engine.BASE_MACHINES, lastB = base[base.length - 1];
    document.getElementById("machCount").textContent = `M-1 to M-${lastB}${list.length ? ` and ${list.length} added` : ""}`;
    document.getElementById("machList").innerHTML = list.length ? list.map((x) => {
      const own = !!Store.ownRates(state, x.no, x.to && x.to < now ? x.to : x.from > now ? x.from : now), n = Store.machineShifts(state, x.no).length, off = x.to && x.to < now;
      const when = off ? `Stopped after ${Store.monthText(x.to)}` : x.from > now ? `Starts ${Store.monthText(x.from)}` : x.to === x.from ? `Only ${Store.monthText(x.from)}` : `From ${Store.monthText(x.from)}${x.to ? ` to ${Store.monthText(x.to)}` : ""}`;
      return `<li class="${off ? "is-off" : ""}"><span class="m-tag" style="--route:var(--m${x.no})">M-${x.no}</span><div class="mach-what"><b>${esc(x.name || `Like ${likeText(x.like)}`)}</b><span>${x.name ? `Like ${likeText(x.like)}. ` : ""}${own ? "Different amounts" : "Same pay"}. ${when}. ${n ? `${num(n)} ${n === 1 ? "shift" : "shifts"}` : "No shifts yet"}</span></div>
        <div class="mach-acts"><button type="button" class="btn btn-sm" data-mach-change="${x.no}">Change</button>${x.to ? `<button type="button" class="btn btn-sm" data-mach-again="${x.no}">Start again</button>` : n ? `<button type="button" class="btn btn-sm" data-mach-stop="${x.no}">Stop</button>` : `<button type="button" class="btn btn-sm" data-mach-del="${x.no}">Delete</button>`}</div></li>`;
    }).join("") : `<li class="mach-none">Got a new machine? Press <b>Add machine</b>, choose which machine it is like, and it is ready in every page.</li>`;
  }
  card.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    const no = Number(b.dataset.machChange || b.dataset.machStop || b.dataset.machAgain || b.dataset.machDel);
    if (b.dataset.machChange) openChange(no);
    else if (b.dataset.machStop) openStop(no);
    else if (b.dataset.machAgain) { Store.stopMachine(state, no, null); changed(); toast(`M-${no} works again.`); }
    else if (b.dataset.machDel && confirm(`Delete M-${no}? It has no shifts.`)) { const r = Store.deleteMachine(state, no); if (!r.ok) return toast(r.error, true); changed(); toast(`M-${no} deleted.`); }
  });
  document.addEventListener("click", (e) => { if (e.target.closest("[data-add-machine]")) openAdd(); });
  return { render, openAdd };
};
