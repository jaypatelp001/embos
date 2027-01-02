/*
 * EmbOS data store: entries saved in the browser (localStorage),
 * plus the aggregations that rebuild the machine sheet and the dashboard.
 */
(function (root) {
  "use strict";
  const Engine = root.Engine || (typeof require !== "undefined" ? require("./engine.js") : null);

  // Each firm keeps its own data in this browser (owner, 30 Nov 2026). Firm 1 keeps the original key.
  const KEY = Engine.FIRM === "f2" ? "embos.firm2.v1" : "stitchsync.v1";

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function emptyState() {
    const now = new Date();
    return ensureShape({ month: now.getMonth() + 1, year: now.getFullYear(), operators: [], entries: [] });
  }

  function fromSeed(seed) {
    return ensureShape({
      month: seed.month,
      year: seed.year,
      operators: seed.operators.slice(),
      entries: seed.entries.map((e) => ({ id: uid(), ...e })),
    });
  }

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) { /* storage unavailable: fall through */ }
    return null;
  }

  function save(state) {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
      return true;
    } catch (e) {
      return false;
    }
  }

  const pad = (n) => String(n).padStart(2, "0");
  const isoDate = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
  const daysInMonth = (y, m) => new Date(y, m, 0).getDate();

  function inMonth(entry, y, m) {
    return entry.date.slice(0, 7) === `${y}-${pad(m)}`;
  }

  function slotKey(e) {
    return `${e.machine}|${e.date}|${e.shift}`;
  }

  function findSlot(state, machine, date, shift) {
    return state.entries.find((e) => e.machine === machine && e.date === date && e.shift === shift) || null;
  }

  /** Insert or replace the entry for a machine/date/shift slot. */
  function upsert(state, entry) {
    const existing = findSlot(state, entry.machine, entry.date, entry.shift);
    if (existing) {
      Object.assign(existing, entry, { id: existing.id });
      return existing;
    }
    const e = { id: uid(), ...entry };
    state.entries.push(e);
    return e;
  }

  function remove(state, id) {
    state.entries = state.entries.filter((e) => e.id !== id);
  }

  /**
   * The rules every saved shift must pass (the entry form and the machine sheet both use these).
   * d = { machine, date, shift, stitch (number | "x" | null | NaN), mode, ops[] }.
   * Returns [{ field, msg }]; field is machine | date | shift | stitch | mode | op1…op4.
   */
  function validateEntry(d) {
    const errs = [];
    if (!d.machine) errs.push({ field: "machine", msg: "Choose a machine." });
    if (!d.date) errs.push({ field: "date", msg: "Choose a date." });
    else if (d.machine && Engine.MACHINES.includes(Number(d.machine)) && !Engine.runsIn(d.machine, String(d.date).slice(0, 7))) errs.push({ field: "date", msg: `M-${d.machine} does not run in this month. See Staff & Rates, Machines.` });
    if (!d.shift) errs.push({ field: "shift", msg: "Choose Day or Night shift." });
    if (d.stitch === null || d.stitch === undefined) errs.push({ field: "stitch", msg: "Enter the stitch count, or mark the machine off (x)." });
    else if (Number.isNaN(d.stitch) || (typeof d.stitch === "number" && (d.stitch < 0 || !Number.isInteger(d.stitch)))) errs.push({ field: "stitch", msg: "Stitch must be a whole number, for example 520432." });
    else if (typeof d.stitch === "string" && d.stitch !== "x") errs.push({ field: "stitch", msg: "Stitch must be a whole number, or x for machine off." });
    if (Engine.IS_SA) {
      // Firm 2 (SA): Pallu or C Pallu always; Fixed/Stitch for both; Multi/Sequence for Pallu + Fixed (owner, 8 / 9 Dec 2026).
      if (typeof d.stitch === "number") {
        const p = Engine.normPallu(d.pallu);
        if (!p) errs.push({ field: "pallu", msg: "Choose Pallu or C Pallu." });
        // Owner, 8 Dec 2026: C Pallu also needs Fixed / Stitch. C Pallu + Fixed has one salary, so no Multi / Sequence needed (9 Dec 2026).
        if (p && !Engine.normMode(d.mode)) errs.push({ field: "mode", msg: "Choose Fixed or Stitch." });
        if (p === "Pallu" && Engine.normMode(d.mode) === "Fixed" && !Engine.normSeq(d.seq)) errs.push({ field: "seq", msg: "Choose Multi or Sequence." });
      }
    } else {
      const withMode = !d.machine || Engine.hasMode(d.machine); // M-11 … M-13 have no Fixed/Stitch (M-14 has, owner 5 Dec 2026)
      if (typeof d.stitch === "number" && withMode && !d.mode) errs.push({ field: "mode", msg: "Choose Fixed or Stitch." });
    }
    const ops = d.ops || [];
    // Owner, 28 Nov 2026 (strict): M-10 Stitch mode is for one operator only; 2 or more must use Fixed.
    // M-14 Stitch allows 2+ operators, shared and rounded like every machine (owner, 6 Dec 2026).
    if (Engine.kindOf(d.machine) === "ladder" && Engine.likeOf(d.machine) !== 14 && d.mode === "Stitch" && d.stitch !== "x" && Engine.realOps(ops).length > 1)
      errs.push({ field: "mode", msg: `M-${d.machine} Stitch mode is for 1 operator only. With 2 or more operators choose Fixed.` });
    if (!ops.length) errs.push({ field: "op1", msg: "Enter at least Operator 1." });
    if (ops.length > 4) errs.push({ field: "op4", msg: "At most 4 operators on one shift." });
    const seen = new Set();
    ops.forEach((o, i) => { if (seen.has(o)) errs.push({ field: "op" + (i + 1), msg: `${o} is entered twice on this shift.`, name: o }); seen.add(o); });
    return errs;
  }

  /**
   * Move an entry to another machine / date / shift (owner, 26 Nov 2026: fix a shift typed on the wrong date).
   * The entry keeps its id and all its numbers. If the target already has an entry, nothing changes unless
   * replace is true; then that entry is deleted. Returns { ok, entry?, replaced?, taken?, error? }.
   */
  function moveEntry(state, id, to, replace = false) {
    const e = state.entries.find((x) => x.id === id);
    if (!e) return { ok: false, error: "That entry no longer exists." };
    const machine = Number(to && to.machine), date = to && to.date, shift = to && to.shift;
    if (!Engine.MACHINES.includes(machine)) return { ok: false, error: "Choose a machine." };
    const [y, m, d] = String(date || "").split("-").map(Number);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || "")) || m < 1 || m > 12 || d < 1 || d > daysInMonth(y, m)) return { ok: false, error: "Choose a real date." };
    if (shift !== "Day" && shift !== "Night") return { ok: false, error: "Choose Day or Night." };
    if (e.machine === machine && e.date === date && e.shift === shift) return { ok: false, error: "The entry is already there. Choose a different date, machine or shift." };
    // The shift must also be valid on the new machine (M-11 … M-13 have no Fixed/Stitch; M-10 Stitch = 1 operator).
    const newMode = Engine.hasMode(machine) ? e.mode : "";
    if (typeof e.stitch === "number" && Engine.hasMode(machine) && !Engine.normMode(e.mode))
      return { ok: false, error: `M-${e.machine} shifts have no Fixed / Stitch, so this one cannot go to M-${machine}. Enter it on M-${machine} as a new shift and delete this one.` };
    const modeErr = validateEntry({ ...e, machine, date, shift, mode: newMode }).find((x) => x.field === "mode" || x.field === "date");
    if (modeErr) return { ok: false, error: modeErr.msg };
    const other = findSlot(state, machine, date, shift);
    if (other && other.id !== id) {
      if (!replace) return { ok: false, taken: other };
      remove(state, other.id);
    }
    const moved = state.entries.find((x) => x.id === id);
    moved.machine = machine; moved.date = date; moved.shift = shift; moved.mode = newMode; moved.savedAt = Date.now();
    return { ok: true, entry: moved, replaced: other && other.id !== id ? other : null };
  }

  /** Other machines where these operators are already booked for the same date + shift. */
  function operatorClashes(state, entry) {
    const out = [];
    // Firm 2 (SA): the same workers run several machines in one shift (e.g. the C Pallu crews), as in its Excel.
    if (Engine.IS_SA) return out;
    for (const e of state.entries) {
      if (e.date !== entry.date || e.shift !== entry.shift || e.machine === entry.machine) continue;
      // One person running two of M-10 … M-14 together is normal (owner, 28 Nov 2026): no note, both bonuses paid.
      if (!Engine.paysDayRate(e.machine) && !Engine.paysDayRate(entry.machine)) continue;
      for (const op of entry.ops) if (e.ops.includes(op)) out.push({ op, machine: e.machine });
    }
    return out;
  }

  /** Rows for one machine sheet: one row per calendar day with Day and Night halves. */
  function machineSheet(state, machine, y, m) {
    const rows = [];
    const n = daysInMonth(y, m);
    const index = new Map();
    for (const e of state.entries) if (e.machine === machine && inMonth(e, y, m)) index.set(slotKey(e), e);
    // basic = the day wage inside the shift pay (calc.salaryPart); SA shows it in its own column (owner, 5 Dec 2026).
    const totals = { Day: { stitch: 0, bonus: 0, basic: 0, shifts: 0 }, Night: { stitch: 0, bonus: 0, basic: 0, shifts: 0 } };
    for (let d = 1; d <= n; d++) {
      const date = isoDate(y, m, d);
      const row = { date, day: d };
      for (const shift of ["Day", "Night"]) {
        const e = index.get(`${machine}|${date}|${shift}`) || null;
        const calc = e ? bonus(state, e) : null;
        row[shift] = e ? { entry: e, calc } : null;
        if (e) {
          totals[shift].shifts++;
          if (typeof e.stitch === "number") totals[shift].stitch += e.stitch;
          if (calc.bonus != null) { totals[shift].bonus += calc.bonus; totals[shift].basic += Math.min(calc.bonus, calc.salaryPart || 0); }
        }
      }
      rows.push(row);
    }
    return { rows, totals };
  }

  function matchesFilters(e, f) {
    if (!f) return true;
    if (f.machine && e.machine !== Number(f.machine)) return false;
    if (f.shift && e.shift !== f.shift) return false;
    if (f.mode && Engine.normMode(e.mode) !== f.mode) return false;
    if (f.from && e.date < f.from) return false;
    if (f.to && e.date > f.to) return false;
    if (f.operator && !e.ops.includes(f.operator)) return false;
    return true;
  }

  /**
   * Dashboard - Operator, exactly like the Excel sheet:
   *  Days  per machine = number of shift rows the operator is listed on (Day and Night count separately)
   *  Bonus per machine = sum of the row Bonus for every row the operator is listed on
   * Plus presentDays = distinct dates worked (for the coming salary sheet).
   */
  function dashboard(state, y, m, filters) {
    const machines = Engine.MACHINES;
    const byOp = new Map();
    const ensure = (op) => {
      if (!byOp.has(op)) {
        const per = {};
        machines.forEach((k) => (per[k] = { days: 0, bonus: 0, basic: 0 }));
        byOp.set(op, { operator: op, per, days: 0, bonus: 0, shiftSalary: 0, dates: new Set(), rateDates: new Set(), fixDates: new Set(), stitch: 0 });
      }
      return byOp.get(op);
    };
    state.operators.forEach(ensure);

    const kpi = { bonus: 0, basic: 0, stitch: 0, shifts: 0, fixed: 0, stitchMode: 0, off: 0 };
    const byMachine = {};
    machines.forEach((k) => (byMachine[k] = { bonus: 0, basic: 0, stitch: 0, shifts: 0 }));

    for (const e of state.entries) {
      if (!inMonth(e, y, m) || !machines.includes(e.machine)) continue;
      if (!matchesFilters(e, filters)) continue;
      const calc = bonus(state, e);
      const b = calc.bonus || 0;
      const sal = Math.min(b, calc.salaryPart || 0); // day wage inside the shift pay (basic)
      kpi.shifts++;
      byMachine[e.machine].shifts++;
      if (typeof e.stitch === "number") {
        kpi.stitch += e.stitch;
        byMachine[e.machine].stitch += e.stitch;
      } else kpi.off++;
      const mode = Engine.normMode(e.mode);
      if (calc.bonus != null) {
        if (mode === "Fixed") kpi.fixed++;
        if (mode === "Stitch") kpi.stitchMode++;
      }
      for (const op of e.ops) {
        if (filters && filters.operator && op !== filters.operator) continue;
        const r = ensure(op);
        r.per[e.machine].days++;
        r.per[e.machine].bonus += b;
        r.per[e.machine].basic += sal;
        r.days++;
        r.bonus += b;
        r.shiftSalary += sal;
        r.dates.add(e.date);
        if (Engine.paysDayRate(e.machine)) r.rateDates.add(e.date);
        if (calc.soloFix) r.fixDates.add(e.date);
        if (typeof e.stitch === "number") r.stitch += e.stitch;
        kpi.bonus += b;
        kpi.basic += sal;
        byMachine[e.machine].bonus += b;
        byMachine[e.machine].basic += sal;
      }
    }
    let rows = [...byOp.values()].map((r) => ({ ...r, bonusOnly: r.bonus - r.shiftSalary, presentDays: r.dates.size, rateDays: r.rateDates.size, fixDays: r.fixDates.size }));
    if (filters && filters.operator) rows = rows.filter((r) => r.operator === filters.operator);
    kpi.operators = rows.filter((r) => r.days > 0 && !isMarker(r.operator)).length;
    return { rows, kpi, byMachine };
  }

  // ---------------------------------------------------------------------------
  // Salary - Operator: base pay (a DAY RATE, owner 26 Nov 2026) + bonus.
  //   Day rate     = rupees per day worked, e.g. ₹650. Until 26 Nov 2026 the base was a monthly salary (₹19,500);
  //                  older saved data is turned into a day rate once: monthly ÷ 30, to the paisa (₹19,500 → ₹650).
  //   Days present = distinct dates the operator is on any machine (Day + Night on one date = 1 day).
  //   Fix days     = dates with a 1-operator Fix shift. That shift pays ₹650 + range bonus, which replaces the
  //                  day's base pay (owner 22 Nov 2026); the ₹650 is inside the bonus.
  //   Paid holidays= festival days marked on the Holidays page (state.holidays, owner 26 Nov 2026) that the
  //                  operator did NOT work. Paid at the day rate, only to operators present at least 1 day that
  //                  month. Working on a holiday is paid as a normal day (not twice).
  //   Base pay     = "perDay" (default): day rate × (days present − Fix days + paid holidays + paid leave), rounded
  //                  "full": day rate × (days in month − Fix days) if present at least 1 day, else 0
  //                  (the full month already includes every holiday)
  //   Paid leave   = (owner, 28 Nov 2026) each operator gets up to N leave days a month (default 1) paid at the
  //                  day rate when absent: min(N, days absent), days absent = days in month − days present − paid
  //                  holidays. Only operators present at least 1 day that month; not carried to the next month.
  //                  With "full" the whole month is paid already, so leave adds nothing.
  //   Extra pay    = money the owner adds for good work that month (state.extraPay, owner 26 Nov 2026).
  //                  The typed amount is for a full month; absent days are cut (owner, 4 Dec 2026):
  //                  paid = amount ÷ days in month × (dates worked on any machine + paid holidays not worked).
  //                  e.g. ₹2,000, present 26 of 30 days → ₹1,733.
  //   Total        = base pay + bonus + extra pay (bonus = TOTAL column of Dashboard - Operator)
  //   BANDH is the "machine closed" marker used in the operator column, not a person: no salary row.
  //   M-10 … M-14 (owner, 28 Nov 2026): BONUS ONLY, as in the Excel. Only dates on M-1 … M-9 count as "days
  //                  present" for the day rate, and only operators with at least 1 such date get paid holidays and
  //                  paid leave. A date worked only on M-10 … M-14 is still not an absence (it is not a leave day),
  //                  and a holiday worked on any machine is not paid again.
  // ---------------------------------------------------------------------------
  // Firm 2 (SA): no day rate in the Excel ("Additional Salary" is empty, ÷ 30 a day), so ₹0. Paid holidays and paid
  // leave (same rule as ST, owner 2 Dec 2026) are paid at the operator's basic salary a day: Multi ₹600 or
  // Sequence ₹733 (Staff & Rates), whichever kind of shift the operator worked more that month (tie = Multi).
  const DEFAULT_SALARY = Engine.IS_SA
    ? { unit: "day", base: 0, basis: "perDay", perOp: {}, paidLeave: 1 }
    : { unit: "day", base: 650, basis: "perDay", perOp: {}, paidLeave: 1 };
  const MAX_LEAVE = 31;
  const leaveOk = (n) => Number.isInteger(n) && n >= 0 && n <= MAX_LEAVE;
  const NOT_OPERATORS = ["BANDH"];
  const isMarker = (name) => NOT_OPERATORS.includes(String(name || "").trim().toUpperCase());
  const MONTH_TO_DAY = 30;
  const round2 = (x) => Math.round(x * 100) / 100;
  const toDayRate = (monthly) => round2(monthly / MONTH_TO_DAY);

  /** Salary settings with day rates. Older data (monthly salaries, no unit) is read as monthly ÷ 30. */
  function salarySettings(state) {
    const s = state.salary || {};
    const old = s.unit !== "day";
    const conv = (v) => (old ? toDayRate(v) : v);
    const perOp = {};
    for (const [k, v] of Object.entries(s.perOp || {})) if (Number.isFinite(v)) perOp[k] = conv(v);
    return {
      base: Number.isFinite(s.base) ? conv(s.base) : DEFAULT_SALARY.base, basis: s.basis === "full" ? "full" : "perDay", perOp,
      paidLeave: leaveOk(s.paidLeave) ? s.paidLeave : DEFAULT_SALARY.paidLeave,
    };
  }

  /** Base pay for the month from a day rate. */
  function basePay(rate, basis, daysPresent, daysInMonthN, fixDays = 0, paidHolidays = 0, paidLeave = 0) {
    if (!daysPresent) return 0;
    const days = basis === "perDay" ? daysPresent - fixDays + paidHolidays + paidLeave : daysInMonthN - fixDays;
    return Math.floor(rate * days + 0.5 + 1e-9);
  }

  // ---------------------------------------------------------------------------
  // Paid holidays (owner, 26 Nov 2026): festival days when the factory is closed but the day is paid.
  //   state.holidays = { "YYYY-MM-DD": { name } }
  // ---------------------------------------------------------------------------
  const HOLIDAY_NAME_MAX = 40;
  const validIso = (iso) => {
    if (typeof iso !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
    const [y, m, d] = iso.split("-").map(Number);
    return m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m);
  };

  /** Holidays of one month, sorted by date: [{ date, name }]. */
  function holidaysIn(state, y, m) {
    const pre = ym(y, m) + "-";
    return Object.entries(state.holidays || {})
      .filter(([d]) => d.startsWith(pre) && validIso(d))
      .map(([date, h]) => ({ date, name: (h && h.name) || "Holiday" }))
      .sort((a, b) => a.date.localeCompare(b.date));
  }

  function setHoliday(state, iso, name) {
    ensureShape(state);
    if (!validIso(iso)) return { ok: false, error: "Choose a real date." };
    const n = String(name || "").replace(/\s+/g, " ").trim().slice(0, HOLIDAY_NAME_MAX) || "Holiday";
    state.holidays[iso] = { name: n };
    return { ok: true, name: n };
  }

  function removeHoliday(state, iso) {
    ensureShape(state);
    delete state.holidays[iso];
  }

  /** Dates each operator worked this month (any machine, Day or Night): Map(name → Set(iso)). */
  function workedDates(state, y, m) {
    const map = new Map();
    for (const e of state.entries) {
      if (!Engine.MACHINES.includes(e.machine) || !inMonth(e, y, m)) continue;
      for (const op of e.ops || []) {
        if (!op) continue;
        if (!map.has(op)) map.set(op, new Set());
        map.get(op).add(e.date);
      }
    }
    return map;
  }

  /** SA: shifts each operator worked this month by kind: Map(name → { multi, sequence }); blank Multi/Sequence = Multi. */
  function seqShifts(state, y, m) {
    const map = new Map();
    for (const e of state.entries) {
      if (!Engine.MACHINES.includes(e.machine) || !inMonth(e, y, m)) continue;
      const k = Engine.normSeq(e.seq) === "Sequence" ? "sequence" : "multi";
      for (const op of e.ops || []) {
        if (!op || isMarker(op)) continue;
        if (!map.has(op)) map.set(op, { multi: 0, sequence: 0 });
        map.get(op)[k]++;
      }
    }
    return map;
  }

  /** Pay earned in one month, before any upaad is cut. */
  function payOf(state, y, m) {
    const set = salarySettings(state);
    if (Engine.IS_SA) set.basis = "perDay"; // SA: no "Full month" (pay is per shift)
    const dim = daysInMonth(y, m);
    const { rows } = dashboard(state, y, m, {});
    const hol = holidaysIn(state, y, m).map((h) => h.date);
    const worked = workedDates(state, y, m);
    const sa = Engine.IS_SA ? ratesFor(state, y, m).sa : null;
    const kinds = Engine.IS_SA ? seqShifts(state, y, m) : null;
    const out = rows.filter((r) => !isMarker(r.operator)).map((r) => {
      const base = Number.isFinite(set.perOp[r.operator]) ? set.perOp[r.operator] : set.base;
      const mine = worked.get(r.operator) || new Set();
      const rate = r.rateDays; // dates on M-1 … M-9
      const paidHolidays = rate ? hol.filter((d) => !mine.has(d)).length : 0;
      const absent = rate ? Math.max(0, dim - r.presentDays - paidHolidays) : 0;
      // Paid leave (owner, 2 Dec 2026), N = paidLeave days: absent N days or less → N days paid
      // (no absence = N extra days, 1 absent = that day paid); absent more than N → no leave pay.
      const paidLeave = rate && set.basis === "perDay" && absent <= set.paidLeave ? set.paidLeave : 0;
      let pay, leaveKind = null, leaveRate = base;
      if (sa) {
        // SA: day rate × days present + basic salary a day (Multi / Sequence) × (paid holidays + paid leave).
        const k = kinds.get(r.operator) || { multi: 0, sequence: 0 };
        leaveKind = k.sequence > k.multi ? "Sequence" : "Multi";
        // Owner, 5 Dec 2026: paid holidays and paid leave at the 1-operator basic (Multi ₹650 / Sequence ₹733).
        leaveRate = leaveKind === "Sequence" ? sa.soloSequence : sa.soloMulti;
        pay = rate ? Math.floor(base * (rate - r.fixDays) + leaveRate * (paidHolidays + paidLeave) + 0.5 + 1e-9) : 0;
      } else pay = basePay(base, set.basis, rate, dim, r.fixDays, paidHolidays, paidLeave);
      const ex = extraFor(state, "operators", r.operator, y, m);
      // Extra pay days: every date worked (any machine) + holidays not worked; only if present at least 1 day.
      const extraDays = r.presentDays ? Math.min(dim, r.presentDays + hol.filter((d) => !mine.has(d)).length) : 0;
      const extra = extraPaid(ex.amount, extraDays, dim);
      return {
        operator: r.operator, daysInMonth: dim, daysPresent: rate, daysAll: r.presentDays, bonusOnlyDays: r.presentDays - rate,
        fixDays: r.fixDays, shifts: r.days, paidHolidays, absent, paidLeave, leaveKind, leaveRate,
        base, custom: Number.isFinite(set.perOp[r.operator]), basePay: pay, bonus: r.bonus,
        // Salary page split (owner, 3 Dec 2026): salary = base pay + the basic salary inside shift pay
        // (ST: ₹650 wage of 1-operator Fix shifts; SA: Multi / Sequence basic ÷ operators); bonus only = the rest.
        dayRate: sa ? leaveRate : base, shiftSalary: r.shiftSalary, salaryPay: pay + r.shiftSalary, bonusOnly: r.bonus - r.shiftSalary,
        extra, extraFull: ex.amount, extraDays, extraNote: ex.note, total: pay + r.bonus + extra,
      };
    });
    const totals = out.reduce((t, r) => {
      t.basePay += r.basePay; t.bonus += r.bonus; t.salaryPay += r.salaryPay; t.bonusOnly += r.bonusOnly; t.extra += r.extra; t.total += r.total; t.paidHolidays += r.paidHolidays; t.paidLeave += r.paidLeave;
      if (r.daysAll) t.paid++;
      if (r.extra) t.extraCount++;
      return t;
    }, { basePay: 0, bonus: 0, salaryPay: 0, bonusOnly: 0, extra: 0, total: 0, paid: 0, extraCount: 0, paidHolidays: 0, paidLeave: 0 });
    return { rows: out, totals, settings: set, daysInMonth: dim, holidays: hol.length };
  }

  /**
   * Upaad against pay for one operator and one month (owner, 27 Dec 2026).
   * carry = extra upaad from the month before, advance = given this month, total = pay earned.
   * net = what is paid out (never below 0), next = what the pay did not cover: it goes to the next month.
   */
  function settle(total, advance, carry) {
    const rest = total - advance - carry;
    return { advance, carry, net: Math.max(0, rest), next: Math.max(0, -rest) };
  }

  // Pay of past months, kept so it is not worked out again on every screen. The key is everything the pay is made
  // from (that month's shifts and all settings), so any change to them works it out afresh.
  const payCache = new Map(); // "YYYY-MM" → { key, pay }
  function payOnce(state, month, entries, settingsKey) {
    const key = settingsKey + JSON.stringify(entries), hit = payCache.get(month);
    if (hit && hit.key === key) return hit.pay;
    const [y, m] = month.split("-").map(Number);
    const pay = new Map(payOf({ ...state, entries }, y, m).rows.map((r) => [r.operator, r.total]));
    payCache.set(month, { key, pay });
    return pay;
  }

  /**
   * Extra upaad that comes into this month: Map(operator → ₹). Worked out from the first upaad month up to the
   * month before, never stored, so a corrected shift or a deleted upaad corrects every later month by itself.
   */
  function carryInto(state, y, m) {
    const key = ym(y, m), given = new Map();
    for (const a of state.advances || []) {
      const k = String((a && a.date) || "").slice(0, 7);
      if (!k || k >= key) continue;
      if (!given.has(k)) given.set(k, new Map());
      given.get(k).set(a.op, (given.get(k).get(a.op) || 0) + a.amount);
    }
    let bal = new Map();
    if (!given.size) return bal;
    const shifts = new Map(); // entries by month, so each month reads only its own
    for (const e of state.entries) { const k = String(e.date).slice(0, 7); if (k < key) { if (!shifts.has(k)) shifts.set(k, []); shifts.get(k).push(e); } }
    const months = [...given.keys()].sort();
    const settingsKey = JSON.stringify({ ...state, entries: 0, advances: 0 });
    let cur = months[0];
    while (cur && cur < key) {
      const g = given.get(cur) || new Map();
      if (!g.size && !bal.size) { cur = months.find((k) => k > cur); continue; }
      const [cy, cm] = cur.split("-").map(Number);
      const pay = shifts.has(cur) ? payOnce(state, cur, shifts.get(cur), settingsKey) : new Map();
      const out = new Map();
      for (const op of new Set([...bal.keys(), ...g.keys()])) {
        const { next } = settle(pay.get(op) || 0, g.get(op) || 0, bal.get(op) || 0);
        if (next > 0) out.set(op, next);
      }
      bal = out;
      cur = cm === 12 ? ym(cy + 1, 1) : ym(cy, cm + 1);
    }
    return bal;
  }

  /** The month's pay with upaad cut: each row also has advance, carry, net and next (see settle). */
  function salary(state, y, m) {
    const sal = payOf(state, y, m), carry = carryInto(state, y, m), adv = new Map();
    for (const a of advancesIn(state, y, m)) adv.set(a.op, (adv.get(a.op) || 0) + a.amount);
    for (const k of ["advance", "carry", "net", "next"]) sal.totals[k] = 0;
    for (const r of sal.rows) {
      Object.assign(r, settle(r.total, adv.get(r.operator) || 0, carry.get(r.operator) || 0));
      for (const k of ["advance", "carry", "net", "next"]) sal.totals[k] += r[k];
    }
    return sal;
  }

  // ---------------------------------------------------------------------------
  // Bonus rates by month (Staff & Rates page).
  //   state.rateHistory = [{ from: "YYYY-MM", rates }] — each set applies from its month until the next set.
  //   Months before the first set (and an empty history) use Engine.DEFAULT_RATES.
  // ---------------------------------------------------------------------------
  const ym = (y, m) => `${y}-${pad(m)}`;

  /** The rates of a month. With `machine`: an added machine that has its own numbers gives those instead. */
  function ratesFor(state, y, m, machine) {
    const key = ym(y, m);
    const own = machine === undefined ? null : ownRates(state, machine, key);
    if (own) return Engine.normalizeRates(own);
    let found = null;
    for (const h of state.rateHistory || []) if (h.from <= key && (!found || h.from >= found.from)) found = h;
    return Engine.normalizeRates(found ? found.rates : Engine.DEFAULT_RATES);
  }

  /** Save a rate set that applies from month `from` ("YYYY-MM") onward; replaces a set with the same month. */
  function setRates(state, from, rates) {
    const list = (state.rateHistory || []).filter((h) => h.from !== from);
    list.push({ from, rates: Engine.normalizeRates(rates), v: 2 });
    list.sort((a, b) => a.from.localeCompare(b.from));
    state.rateHistory = list;
    return list;
  }

  function removeRates(state, from) {
    state.rateHistory = (state.rateHistory || []).filter((h) => h.from !== from);
  }

  /** Bonus for one entry with the rates of the entry's month. */
  function bonus(state, e) {
    const [y, m] = String(e.date || "").split("-").map(Number);
    return Engine.calcBonus(e, y && m ? ratesFor(state, y, m, e.machine) : undefined);
  }

  // ---------------------------------------------------------------------------
  // Added machines (owner, 2 Jan 2027: "Add machine" on screen; each firm with its own formulas).
  //   state.machines = [{ no, name, like, from, to, rates: [{ from, rates }] }]
  //     like  — the built-in machine whose formula it uses
  //     from  — first month "YYYY-MM"; to — last month when it was stopped, else null
  //     rates — from that month on: null = the same numbers as the other machines (they follow every change there),
  //             or a full rate set of its own. Older months keep what they had.
  //   Built-in machines are not in this list. A machine with shifts is never deleted, only stopped.
  // ---------------------------------------------------------------------------
  const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
  const NAME_MAX = 24;
  const findMachine = (state, no) => (state.machines || []).find((x) => x.no === Number(no)) || null;
  /** The machine's own rate set in a month, or null when it uses the same numbers as the others. */
  function ownRates(state, no, month) {
    const x = findMachine(state, no);
    if (!x) return null;
    let found = null;
    for (const h of x.rates || []) if (h.from <= month && (!found || h.from >= found.from)) found = h;
    return found ? found.rates : null;
  }
  const machineShifts = (state, no) => state.entries.filter((e) => e.machine === Number(no));
  /** Machines to show for a month: built in, added ones that run then, and any with shifts in it. */
  function machinesIn(state, y, m) {
    const key = ym(y, m);
    return Engine.MACHINES.filter((k) => Engine.runsIn(k, key) || state.entries.some((e) => e.machine === k && inMonth(e, y, m)));
  }
  /** Shifts of a month on machines the software does not know: [{ machine, shifts }]. Their pay is not counted. */
  function unknownMachines(state, y, m) {
    const map = new Map();
    for (const e of state.entries) if (inMonth(e, y, m) && !Engine.MACHINES.includes(e.machine)) map.set(e.machine, (map.get(e.machine) || 0) + 1);
    return [...map].map(([machine, shifts]) => ({ machine, shifts })).sort((a, b) => a.machine - b.machine);
  }
  const nextMachineNo = () => Math.max(...Engine.MACHINES) + 1;
  const monthText = (key) => `${["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][Number(key.slice(5)) - 1]} ${key.slice(0, 4)}`;
  const tidyName = (v) => String(v || "").replace(/\s+/g, " ").trim().slice(0, NAME_MAX);

  /** d = { no, name, like, from, rates (own set or null) } → { ok, machine } or { ok: false, field, error }. */
  function addMachine(state, d) {
    ensureShape(state);
    const no = Number(d.no);
    if (!Number.isInteger(no) || no < 1 || no > 99) return { ok: false, field: "no", error: "Type a machine number from 1 to 99." };
    if (Engine.MACHINES.includes(no)) return { ok: false, field: "no", error: `M-${no} is already there. Use another number.` };
    if (Engine.MACHINES.length >= Engine.MAX_MACHINES) return { ok: false, field: "no", error: `At most ${Engine.MAX_MACHINES} machines in one firm.` };
    if (!Engine.BASE_MACHINES.includes(Number(d.like))) return { ok: false, field: "like", error: "Choose which machine it is like." };
    if (!MONTH_RE.test(String(d.from || ""))) return { ok: false, field: "from", error: "Choose the month it starts." };
    const first = machineShifts(state, no).map((e) => e.date.slice(0, 7)).sort()[0]; // shifts saved earlier without the machine
    if (first && first < d.from) return { ok: false, field: "from", error: `M-${no} already has shifts in ${monthText(first)}. Start it from ${monthText(first)}.` };
    const x = { no, name: tidyName(d.name), like: Number(d.like), from: d.from, to: null, rates: [{ from: d.from, rates: d.rates ? Engine.normalizeRates(d.rates) : null }] };
    state.machines.push(x);
    state.machines.sort((a, b) => a.no - b.no);
    Engine.setMachines(state.machines);
    return { ok: true, machine: x };
  }

  /** d = { name, like, from, payFrom, rates }: payFrom = the month the numbers change from. rates undefined = no change. */
  function changeMachine(state, no, d) {
    ensureShape(state);
    const x = findMachine(state, no);
    if (!x) return { ok: false, error: "That machine is not on the list." };
    const months = machineShifts(state, no).map((e) => e.date.slice(0, 7)).sort();
    if (!MONTH_RE.test(String(d.from || ""))) return { ok: false, field: "from", error: "Choose the month it starts." };
    if (months.length && months[0] < d.from) return { ok: false, field: "from", error: `M-${no} has shifts in ${monthText(months[0])}, so it cannot start later.` };
    if (x.to && d.from > x.to) return { ok: false, field: "from", error: `M-${no} was stopped after ${monthText(x.to)}.` };
    if (months.length && Number(d.like) !== x.like) return { ok: false, field: "like", error: `M-${no} already has shifts, so its type cannot change.` };
    if (!Engine.BASE_MACHINES.includes(Number(d.like))) return { ok: false, field: "like", error: "Choose which machine it is like." };
    if (d.rates !== undefined && !MONTH_RE.test(String(d.payFrom || ""))) return { ok: false, field: "payFrom", error: "Choose the month the new pay starts." };
    x.name = tidyName(d.name);
    if (Number(d.like) !== x.like) { x.like = Number(d.like); x.rates = [{ from: d.from, rates: null }]; } // no shifts yet: start clean
    x.from = d.from;
    if (d.rates !== undefined) {
      const from = d.payFrom < x.from ? x.from : d.payFrom;
      x.rates = x.rates.filter((h) => h.from !== from).concat({ from, rates: d.rates ? Engine.normalizeRates(d.rates) : null }).sort((a, b) => a.from.localeCompare(b.from));
    }
    // The first numbers always reach back to the start month.
    if (x.rates[0] && x.rates[0].from > x.from) x.rates[0].from = x.from;
    Engine.setMachines(state.machines);
    return { ok: true, machine: x };
  }

  /** Stop after a month ("YYYY-MM"), or run again with null. Shifts after that month must not exist. */
  function stopMachine(state, no, to) {
    const x = findMachine(state, no);
    if (!x) return { ok: false, error: "That machine is not on the list." };
    if (to !== null) {
      if (!MONTH_RE.test(String(to || ""))) return { ok: false, field: "to", error: "Choose the last month." };
      if (to < x.from) return { ok: false, field: "to", error: `M-${no} started in ${monthText(x.from)}. Choose that month or a later one.` };
      const last = machineShifts(state, no).map((e) => e.date.slice(0, 7)).sort().pop();
      if (last && last > to) return { ok: false, field: "to", error: `M-${no} has shifts in ${monthText(last)}. Choose ${monthText(last)} or a later month.` };
    }
    x.to = to;
    Engine.setMachines(state.machines);
    return { ok: true, machine: x };
  }

  /** Delete a machine added by mistake. Refused when it has shifts. */
  function deleteMachine(state, no) {
    if (!findMachine(state, no)) return { ok: false, error: "That machine is not on the list." };
    if (machineShifts(state, no).length) return { ok: false, error: `M-${no} has shifts, so it cannot be deleted. Stop it instead.` };
    state.machines = state.machines.filter((x) => x.no !== Number(no));
    Engine.setMachines(state.machines);
    return { ok: true };
  }

  // ---------------------------------------------------------------------------
  // Supervisors and designers (Master Sheet), paid by days worked:
  //   salary = monthly salary × days worked ÷ days in the month, rounded to the rupee (owner, 22 Nov 2026).
  //   Days worked is typed once per person per month: state.attendance["YYYY-MM"][group][name] = days.
  //   Paid holidays (owner, 26 Nov 2026): every holiday of the month is added to the days worked of anyone who
  //   worked at least 1 day, up to the days in the month. Type only the days the person actually came.
  // ---------------------------------------------------------------------------
  const STAFF_GROUPS = ["supervisors", "designers"];
  const DEFAULT_STAFF = Engine.IS_SA ? { supervisors: [], designers: [] } : {
    supervisors: [
      { name: "DHIRU", salary: 25500 }, { name: "SUDIP", salary: 22500 }, { name: "KIRAN", salary: 21000 },
      { name: "HARI SHANKAR", salary: 22500 }, { name: "MUNNA ALTER", salary: 21000 }, { name: "MEENAMASI", salary: 9000 },
      { name: "RESHAMABEN", salary: 9000 }, { name: "SHOBHABEN", salary: 9000 }, { name: "REKHABEN", salary: 4200 },
    ],
    designers: [
      { name: "AJAY", salary: 18750 }, { name: "SACHIN", salary: 15000 }, { name: "AJAY ACCOUNT", salary: 17000 },
      { name: "PRAMOD SKECHER", salary: 16000 },
    ],
  };
  const copyStaff = () => JSON.parse(JSON.stringify(DEFAULT_STAFF));

  /** Fill in parts an older saved state does not have yet (staff lists, rate history, attendance). */
  function ensureShape(state) {
    if (!state.staff || typeof state.staff !== "object") state.staff = copyStaff();
    for (const g of STAFF_GROUPS) if (!Array.isArray(state.staff[g])) state.staff[g] = copyStaff()[g];
    if (!Array.isArray(state.rateHistory)) state.rateHistory = [];
    if (!state.attendance || typeof state.attendance !== "object") state.attendance = {};
    if (!state.extraPay || typeof state.extraPay !== "object" || Array.isArray(state.extraPay)) state.extraPay = {};
    if (!state.holidays || typeof state.holidays !== "object" || Array.isArray(state.holidays)) state.holidays = {};
    if (!Array.isArray(state.advances)) state.advances = [];
    state.machines = (Array.isArray(state.machines) ? state.machines : []).filter((x) => x && Number.isInteger(x.no) && !Engine.BASE_MACHINES.includes(x.no) && Engine.BASE_MACHINES.includes(x.like) && MONTH_RE.test(String(x.from)));
    for (const x of state.machines) if (!Array.isArray(x.rates)) x.rates = [];
    Engine.setMachines(state.machines); // the engine works with this firm's machines
    // Monthly base salaries saved before 26 Nov 2026 become day rates (monthly ÷ 30), once.
    if (state.salary && typeof state.salary === "object" && state.salary.unit !== "day") {
      const set = salarySettings(state);
      state.salary = { ...state.salary, unit: "day", base: set.base, perOp: set.perOp };
    }
    // SA (owner, 2 Dec 2026): paid leave was 0 in SA; it becomes 1 day once, like ST (leaveV: 2 marks it done).
    if (Engine.IS_SA && state.salary && typeof state.salary === "object" && state.salary.leaveV !== 2) {
      if (!state.salary.paidLeave) state.salary.paidLeave = 1;
      state.salary.leaveV = 2;
    }
    // Owner, 30 Nov 2026 (answer 1-B): Fixed with 2+ operators below 4L shares ₹600, as in the Excel. Rate sets saved
    // before that still say ₹0 there; they move to ₹600 once (v: 2 marks sets saved or moved after the change).
    for (const h of state.rateHistory) {
      if (!h || h.v === 2 || !h.rates || !Array.isArray(h.rates.ranges) || !h.rates.ranges[0]) continue;
      if (Number(h.rates.ranges[0].shared) === 0) h.rates.ranges[0].shared = 600;
      h.v = 2;
    }
    return state;
  }

  const cleanName = (n) => String(n || "").trim().toUpperCase().replace(/\s+/g, " ");

  function addStaff(state, group, name, salary) {
    ensureShape(state);
    const n = cleanName(name);
    if (!n) return { ok: false, error: "Enter a name." };
    if (state.staff[group].some((p) => p.name === n)) return { ok: false, error: `${n} is already on the list.` };
    if (!Number.isFinite(salary) || salary < 0) return { ok: false, error: "Enter the monthly salary as a number." };
    state.staff[group].push({ name: n, salary: Math.round(salary) });
    return { ok: true, name: n };
  }

  function updateStaff(state, group, name, salary) {
    ensureShape(state);
    const p = state.staff[group].find((x) => x.name === name);
    if (!p || !Number.isFinite(salary) || salary < 0) return false;
    p.salary = Math.round(salary);
    return true;
  }

  function removeStaff(state, group, name) {
    ensureShape(state);
    state.staff[group] = state.staff[group].filter((x) => x.name !== name);
  }

  function setDaysWorked(state, group, name, y, m, days) {
    ensureShape(state);
    const key = ym(y, m);
    const month = (state.attendance[key] = state.attendance[key] || {});
    const g = (month[group] = month[group] || {});
    if (days === null || days === undefined || days === "") delete g[name];
    else g[name] = days;
  }

  function staffPay(salaryAmt, days, dim) {
    if (!Number.isFinite(days) || days <= 0) return 0;
    return Math.floor((salaryAmt * days) / dim + 0.5 + 1e-9);
  }

  function staffSalary(state, group, y, m) {
    ensureShape(state);
    const dim = daysInMonth(y, m);
    const att = ((state.attendance[ym(y, m)] || {})[group]) || {};
    const hol = holidaysIn(state, y, m).length;
    const rows = state.staff[group].map((p) => {
      const days = Number.isFinite(att[p.name]) ? att[p.name] : null;
      const paidHolidays = days > 0 ? Math.min(hol, dim - days) : 0;
      const pay = staffPay(p.salary, days === null ? null : days + paidHolidays, dim);
      const ex = extraFor(state, group, p.name, y, m);
      const extraDays = days > 0 ? Math.min(dim, days + paidHolidays) : 0;
      const extra = extraPaid(ex.amount, extraDays, dim);
      return { name: p.name, salary: p.salary, daysInMonth: dim, daysWorked: days, paidHolidays, pay, extra, extraFull: ex.amount, extraDays, extraNote: ex.note, total: pay + extra };
    });
    const totals = rows.reduce((t, r) => {
      t.salary += r.salary; t.pay += r.pay; t.extra += r.extra; t.total += r.total;
      if (r.daysWorked) t.paid++;
      if (r.daysWorked === null) t.missing++;
      if (r.extra) t.extraCount++;
      return t;
    }, { salary: 0, pay: 0, extra: 0, total: 0, paid: 0, missing: 0, extraCount: 0 });
    return { rows, totals, daysInMonth: dim, holidays: hol };
  }

  /** Everything payable this month: operators + supervisors + designers. */
  function payroll(state, y, m) {
    const ops = salary(state, y, m), sup = staffSalary(state, "supervisors", y, m), des = staffSalary(state, "designers", y, m);
    return {
      operators: ops, supervisors: sup, designers: des,
      extra: ops.totals.extra + sup.totals.extra + des.totals.extra,
      extraCount: ops.totals.extraCount + sup.totals.extraCount + des.totals.extraCount,
      total: ops.totals.total + sup.totals.total + des.totals.total,
    };
  }

  // ---------------------------------------------------------------------------
  // Extra pay (owner, 26 Nov 2026): money the owner gives one person on top of the month's salary, for good
  // work. Whole rupees, 0 or more, with an optional reason. Kept per month and per group:
  //   state.extraPay["YYYY-MM"][group][name] = { amount, note }     group = operators | supervisors | designers
  // ---------------------------------------------------------------------------
  const PAY_GROUPS = ["operators", "supervisors", "designers"];
  const MAX_EXTRA = 10000000; // ₹1 crore: anything above is a typing mistake
  const NOTE_MAX = 120;

  /** Extra pay actually paid: the full-month amount ÷ days in month × days counted present, rounded to rupees. */
  function extraPaid(amount, days, dim) {
    if (!amount || !(days > 0)) return 0;
    return Math.floor((amount * Math.min(days, dim)) / dim + 0.5 + 1e-9);
  }

  function extraFor(state, group, name, y, m) {
    const rec = (((state.extraPay || {})[ym(y, m)] || {})[group] || {})[name];
    const amount = rec && Number.isFinite(rec.amount) && rec.amount > 0 ? Math.round(rec.amount) : 0;
    const note = rec && typeof rec.note === "string" ? rec.note : "";
    return { amount, note };
  }

  /**
   * Set (or clear) one person's extra pay for a month. amount: whole rupees ≥ 0; 0 or empty with no reason
   * removes the record. Returns { ok, error? }.
   */
  function setExtraPay(state, group, name, y, m, amount, note) {
    ensureShape(state);
    if (!PAY_GROUPS.includes(group)) return { ok: false, error: "Unknown group." };
    if (!name) return { ok: false, error: "No name." };
    const a = amount === null || amount === undefined || amount === "" ? 0 : Number(amount);
    if (!Number.isFinite(a) || a < 0) return { ok: false, error: "Extra pay must be a number of rupees, 0 or more." };
    if (a !== Math.round(a)) return { ok: false, error: "Extra pay must be whole rupees (no paise)." };
    if (a > MAX_EXTRA) return { ok: false, error: "That extra pay looks too big. Check the number." };
    const n = String(note || "").replace(/\s+/g, " ").trim().slice(0, NOTE_MAX);
    const key = ym(y, m);
    const month = state.extraPay[key] || {};
    const g = month[group] || {};
    if (!a && !n) delete g[name];
    else g[name] = n ? { amount: a, note: n } : { amount: a };
    if (Object.keys(g).length) month[group] = g; else delete month[group];
    if (Object.keys(month).length) state.extraPay[key] = month; else delete state.extraPay[key];
    return { ok: true };
  }

  // ---------------------------------------------------------------------------
  // Advances / upaad (owner, 9 Dec 2026): cash an operator takes during the month.
  //   state.advances = [{ id, op, date: "YYYY-MM-DD", amount, note }]
  //   It is cut from the pay of the month of its date (Option A). More than the pay earned so far can be given
  //   when the user says so (d.over); what the month's pay does not cover is cut from the next month, and on
  //   until it is paid back (owner, 27 Dec 2026; before that it was refused). See settle and carryInto.
  //   Net pay = total payable − advances − extra from last month. 60% or more of the pay taken = warning.
  // ---------------------------------------------------------------------------
  const ADVANCE_WARN = 0.6;
  const MAX_ADVANCE = 10000000;

  function advancesIn(state, y, m, op) {
    const key = ym(y, m);
    return (state.advances || [])
      .filter((a) => a && String(a.date).slice(0, 7) === key && (!op || a.op === op))
      .sort((a, b) => a.date.localeCompare(b.date) || a.op.localeCompare(b.op));
  }

  function advanceTotal(state, op, y, m, exceptId) {
    return advancesIn(state, y, m, op).reduce((s, a) => s + (a.id === exceptId ? 0 : a.amount), 0);
  }

  /** Earned this month so far by one operator: the Salary page total (salary + bonus + extra). */
  function earnedFor(state, op, y, m, sal) {
    const r = (sal || payOf(state, y, m)).rows.find((x) => x.operator === op);
    return r ? r.total : 0;
  }

  /** Every operator with earnings, advances or extra from last month: earned, advance, carry, left to give, percent taken, net, next. */
  function advanceSummary(state, y, m) {
    const sal = payOf(state, y, m), carry = carryInto(state, y, m);
    const map = new Map();
    for (const r of sal.rows) map.set(r.operator, { op: r.operator, earned: r.total, advance: 0, count: 0, last: "" });
    for (const op of carry.keys()) if (!map.has(op)) map.set(op, { op, earned: 0, advance: 0, count: 0, last: "" });
    for (const a of advancesIn(state, y, m)) {
      if (!map.has(a.op)) map.set(a.op, { op: a.op, earned: 0, advance: 0, count: 0, last: "" });
      const o = map.get(a.op);
      o.advance += a.amount; o.count++; if (a.date > o.last) o.last = a.date;
    }
    const rows = [...map.values()].map((o) => {
      const s = settle(o.earned, o.advance, carry.get(o.op) || 0), cut = s.advance + s.carry;
      const pct = o.earned > 0 ? cut / o.earned : (cut > 0 ? 1 : 0);
      return { ...o, ...s, left: s.net, pct, warn: cut > 0 && pct >= ADVANCE_WARN };
    });
    const totals = rows.reduce((t, r) => { t.earned += r.earned; t.advance += r.advance; t.net += r.net; t.carry += r.carry; t.next += r.next; if (r.next) t.over++; if (r.count) t.people++; if (r.warn) t.warn++; t.count += r.count; return t; },
      { earned: 0, advance: 0, net: 0, carry: 0, next: 0, over: 0, people: 0, warn: 0, count: 0 });
    return { rows, totals };
  }

  /** Add or change (d.id) one advance. More than the pay left needs d.over = true, else { ok: false, over: ₹ extra }. */
  function saveAdvance(state, d) {
    ensureShape(state);
    const op = cleanName(d.op);
    if (!op) return { ok: false, field: "op", error: "Choose the operator." };
    if (!state.operators.includes(op)) return { ok: false, field: "op", error: `${op} is not on the operator list. Choose a name from the list.` };
    const date = String(d.date || "");
    if (!validIso(date)) return { ok: false, field: "date", error: "Choose the date the advance was given." };
    const a = Number(d.amount);
    if (d.amount === "" || d.amount === null || d.amount === undefined || !Number.isFinite(a) || a <= 0) return { ok: false, field: "amount", error: "Type the advance amount in rupees (more than 0)." };
    if (a !== Math.round(a)) return { ok: false, field: "amount", error: "Advance must be whole rupees (no paise)." };
    if (a > MAX_ADVANCE) return { ok: false, field: "amount", error: "That amount looks too big. Check the number." };
    const [y, m] = date.split("-").map(Number);
    const earned = earnedFor(state, op, y, m);
    const taken = advanceTotal(state, op, y, m, d.id);
    const carry = carryInto(state, y, m).get(op) || 0;
    const left = Math.max(0, earned - taken - carry);
    if (a > left && !d.over) {
      return { ok: false, field: "amount", earned, taken, carry, left, over: a - left,
        error: earned <= 0 ? `${op} has earned nothing yet in this month. No advance can be given.`
          : `Too much. ${op} has earned ₹${earned.toLocaleString("en-IN")} so far${taken ? ` and already took ₹${taken.toLocaleString("en-IN")}` : ""}. At most ₹${left.toLocaleString("en-IN")} can be given.` };
    }
    const note = String(d.note || "").replace(/\s+/g, " ").trim().slice(0, NOTE_MAX);
    const rec = { id: d.id || uid(), op, date, amount: a };
    if (note) rec.note = note;
    const i = d.id ? state.advances.findIndex((x) => x.id === d.id) : -1;
    if (i >= 0) state.advances[i] = rec; else state.advances.push(rec);
    return { ok: true, id: rec.id };
  }

  function removeAdvance(state, id) {
    const i = (state.advances || []).findIndex((x) => x.id === id);
    if (i < 0) return false;
    state.advances.splice(i, 1);
    return true;
  }

  const api = {
    KEY, uid, emptyState, fromSeed, load, save, isoDate, daysInMonth, inMonth, findSlot, upsert, remove, moveEntry, validateEntry, operatorClashes,
    machineSheet, dashboard, matchesFilters, salary, salarySettings, basePay, toDayRate, DEFAULT_SALARY, MAX_LEAVE, NOT_OPERATORS, isMarker,
    ratesFor, setRates, removeRates, bonus, ym,
    findMachine, ownRates, machinesIn, unknownMachines, nextMachineNo, machineShifts, addMachine, changeMachine, stopMachine, deleteMachine, monthText,
    STAFF_GROUPS, DEFAULT_STAFF, ensureShape, addStaff, updateStaff, removeStaff, setDaysWorked, staffPay, staffSalary, payroll, cleanName,
    PAY_GROUPS, extraFor, extraPaid, setExtraPay, holidaysIn, setHoliday, removeHoliday, workedDates,
    ADVANCE_WARN, advancesIn, advanceTotal, earnedFor, carryInto, settle, advanceSummary, saveAdvance, removeAdvance,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Store = api;
})(typeof window !== "undefined" ? window : globalThis);
