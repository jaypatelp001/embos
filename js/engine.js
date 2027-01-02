/*
 * EmbOS bonus engine — machines M-1 … M-14.
 *
 * M-10 … M-14 (owner answers of 28 Nov 2026, Excel "ST PRODUCTION" rules; see M10_TO_M14_PRODUCTION_LOGIC.md):
 *   M-10 STITCH: ROUND(stitches ÷ 1,000) — ONE operator only (2+ operators must use Fixed).
 *   M-10 FIXED : ₹400 below 4L; from 4L ₹400, 4.5L ₹500, 5L ₹550, 5.5L ₹650, 6L ₹750 at the step start,
 *                + ₹1 per full 1,000 above the step start; ÷ operators, ROUNDED.
 *   M-14 (owner, 5 Dec 2026): Fixed / Stitch choice. Stitch (owner, 6 Dec 2026), any number of operators (shared, rounded):
 *                up to 3,00,000 → ₹300; above → ₹1 per full 1,000 stitches + ₹1 per full 1,000 above 3,00,000
 *                (3,25,346 → 325 + 25 = 350). Own rates: special.m14 stitchRupees / stitchPer / stitchMinimum /
 *                stitchAbove / stitchAboveRupees.
 *                Fixed (owner, 6 Dec 2026: back to the old Excel rule) = ₹400 + ₹1 per full 1,000 above 3L,
 *                ÷ operators, ROUNDED (special.flat.machines[14] + flat ₹ per stitches, like M-11 … M-13).
 *                An older M-14 shift saved without Fixed/Stitch uses that same old rule.
 *   M-11 … M-13: base + ₹1 per full 1,000 above a threshold (M-11/M-13 ₹400 > 2L, M-12 ₹500 > 2L);
 *                ÷ operators, ROUNDED. No Fixed/Stitch choice.
 *   Bonus only: no day wage, no day rate on these machines (see Store.salary). All numbers editable by month.
 *
 * The amounts live in a RATES table (editable on the Staff & Rates page, applied from a chosen month).
 * Default rates = the owner's rules confirmed 21–22 Nov 2026:
 *   STITCH : range extra + ₹1 for every full 1,000 stitches (same as the Excel sheet; both numbers editable):
 *            below 4L +₹0 · 4L +₹100 · 5L +₹200 · 5.5L +₹300 · 6L +₹400 · 6.5L+ +₹500.
 *            2+ operators: the amount is divided by the operators, rounded to the rupee (owner, 30 Nov 2026:
 *            "anything produced is divided by the number of operators"; before, each got the full amount).
 *   FIX, 1 operator: ₹650 day wage + range bonus — below 4L ₹650, 4L ₹750, 5L ₹850, 5.5L ₹950,
 *            6L ₹1,050, 6.5L ₹1,150, 7L+ ₹1,250. On that date the ₹650 replaces the day's share of the
 *            monthly base salary (see Store.salary).
 *   FIX top-up (both 1 and 2+ operators, owner 22 Nov 2026, as in the June sheet): + ₹1 for every full 1,000
 *            stitches above the start of the range (none below 4L); editable. For 2+ it is added before sharing.
 *   FIX, 2+ operators: the shared amount (₹600 base + range extra) divided equally, as in the original Excel
 *            (owner answers 1-B, 2-B, 3-B, approved 30 Nov 2026): below 4L ₹600 (3,35,015 with 2 → ₹300 each),
 *            then 700/800/900/1000/1100. The top-up counts from the start of the shared amount's range, so above
 *            7L it still counts from 6.5L (7,20,000 ÷ 2 → ₹585). Rounded to the rupee (₹363.50 → ₹364).
 */
(function (root) {
  "use strict";

  /** Operators who really worked: BANDH (machine closed) is never paid, it has no salary row. */
  const realOps = (ops) => (ops || []).filter((o) => o && String(o).trim().toUpperCase() !== "BANDH");
  /**
   * How many ways a bonus is divided: every name on the shift, BANDH included (owner, 5 Dec 2026).
   * A + BANDH divides by 2: A gets half and BANDH's half is paid to nobody. Minimum 1.
   */
  const shareCount = (ops) => Math.max(1, (ops || []).filter((o) => o && String(o).trim()).length);

  // Excel INT() = floor (drops the paise).
  const xInt = (x) => Math.floor(x);

  // Seven stitch ranges. For each one:
  //   stitchExtra — STITCH range extra (added to ₹stitchRupees per stitchPer stitches)
  //   fixBonus    — FIX with 1 operator: bonus added to the day wage
  //   shared      — FIX with 2+ operators: amount shared by the operators
  // M-10 … M-14 defaults = the Excel formulas (owner, 28 Nov 2026: keep exactly as Excel, editable by month).
  const DEFAULT_SPECIAL = Object.freeze({
    m10: {
      stitchRupees: 1, stitchPer: 1000, // Stitch: ROUND(stitches × ₹ ÷ per)
      minimum: 400,                     // Fixed below the first step
      topRupees: 1, topPer: 1000,       // Fixed: ₹ per full block above the step start
      steps: [
        { from: 400000, amount: 400 }, { from: 450000, amount: 500 }, { from: 500000, amount: 550 },
        { from: 550000, amount: 650 }, { from: 600000, amount: 750 },
      ],
    },
    // M-14 Fixed / Stitch (owner, 5 Dec 2026): own rates, same defaults as M-10
    m14: {
      stitchRupees: 1, stitchPer: 1000, minimum: 400, topRupees: 1, topPer: 1000,
      // Stitch (owner, 6 Dec 2026): up to stitchAbove pays stitchMinimum; above it, + stitchAboveRupees per stitchPer above
      stitchMinimum: 300, stitchAbove: 300000, stitchAboveRupees: 1,
      steps: [
        { from: 400000, amount: 400 }, { from: 450000, amount: 500 }, { from: 500000, amount: 550 },
        { from: 550000, amount: 650 }, { from: 600000, amount: 750 },
      ],
    },
    flat: {
      rupees: 1, per: 1000, // ₹ per full block above the threshold
      machines: {
        11: { base: 400, threshold: 200000 }, 12: { base: 500, threshold: 200000 },
        13: { base: 400, threshold: 200000 }, 14: { base: 400, threshold: 300000 },
      },
    },
  });
  // Which firm this page works for (js/firm.js sets window.EMBOS_FIRM; tests set EMBOS_FIRM in the environment).
  //   f1 = ST PRODUCTION (14 machines, rules below) · f2 = SA PRODUCTION (5 machines, Pallu / Multi rules, see calcSA).
  const FIRM = (root.EMBOS_FIRM || (typeof process !== "undefined" && process.env && process.env.EMBOS_FIRM) || "f1") === "f2" ? "f2" : "f1";
  const SA = FIRM === "f2";

  const STD_MACHINES = SA ? [1, 2, 3, 4, 5] : [1, 2, 3, 4, 5, 6, 7, 8, 9];
  const FLAT_MACHINES = SA ? [] : [11, 12, 13];
  /** Machines paid by "base + ₹ per block above a limit": M-11 … M-13 always, M-14 in Fixed mode (owner, 6 Dec 2026). */
  const FLAT_RULE_MACHINES = SA ? [] : [...FLAT_MACHINES, 14];
  /** Machines with the M-10 Fixed / Stitch rule and rates: M-10 and M-14 (owner, 5 Dec 2026). */
  const LADDER_MACHINES = SA ? [] : [10, 14];
  /** The machines written in the software. Added machines (owner, 2 Jan 2027) come after them, see setMachines. */
  const BASE_MACHINES = SA ? STD_MACHINES.slice() : [...STD_MACHINES, 10, 11, 12, 13, 14];
  /** Every machine: built in + added. The same array is filled again by setMachines, so every file sees the change. */
  const MACHINES = BASE_MACHINES.slice();
  const MAX_MACHINES = 30; // built in + added; the hidden Excel day formulas stay under 8,192 characters
  const added = new Map(); // no → { like, from: "YYYY-MM", to: "YYYY-MM" | null }

  // ---------------------------------------------------------------------------
  // Added machines (owner, 2 Jan 2027). A new machine "works like" a built-in machine of its firm: it uses the same
  // tested formula, with that machine's numbers or its own (Store.ratesFor). Nothing is calculated here for it.
  //   list = state.machines: [{ no, name, like, from, to, rates }]
  // ---------------------------------------------------------------------------
  function setMachines(list) {
    added.clear();
    for (const x of Array.isArray(list) ? list : []) if (x && Number.isInteger(x.no) && !BASE_MACHINES.includes(x.no) && BASE_MACHINES.includes(x.like)) added.set(x.no, { like: x.like, from: x.from, to: x.to || null });
    MACHINES.length = 0;
    MACHINES.push(...BASE_MACHINES, ...[...added.keys()].sort((a, b) => a - b));
  }
  /** The built-in machine whose formula this machine uses (a built-in machine: itself). */
  const likeOf = (machine) => { const x = added.get(Number(machine)); return x ? x.like : Number(machine); };
  /** Does the machine run in this month ("YYYY-MM")? Built-in machines always do. */
  function runsIn(machine, month) {
    const x = added.get(Number(machine));
    return x ? x.from <= month && (!x.to || month <= x.to) : BASE_MACHINES.includes(Number(machine));
  }
  /** "std" = M-1 … M-9 · "ladder" = M-10, M-14 · "flat" = M-11 … M-13 · "sa" = every machine of Firm 2 */
  function kindOf(machine) {
    const m = likeOf(machine);
    if (SA) return "sa";
    return LADDER_MACHINES.includes(m) ? "ladder" : FLAT_MACHINES.includes(m) ? "flat" : "std";
  }
  /** Machines with a Fixed / Stitch choice (M-1 … M-10; every Firm 2 machine). */
  const hasMode = (machine) => kindOf(machine) !== "flat";
  /** Machines whose days earn the operator day rate, paid holidays and paid leave (M-1 … M-9; every Firm 2 machine). */
  const paysDayRate = (machine) => kindOf(machine) === "std" || kindOf(machine) === "sa";

  // ---------------------------------------------------------------------------
  // Firm 2 — SA PRODUCTION (Excel "11.SA PRODUCTION NOV26", every bonus cell, 30 Nov 2026):
  //   C Pallu            : ₹2 per 1,000 stitches (Fixed/Stitch and Multi/Sequence not used)
  //   Pallu + Stitch     : ₹1.50 per 1,000 stitches
  //   Pallu + Fixed      : Multi ₹600 / Sequence ₹733 + step extra (from 4L / 5L / 5.5L / 6L / 6.5L:
  //                        Multi 100/200/300/400/500, Sequence 150/300/400/500/600) + ₹1 per full 1,000 above the
  //                        step start (nothing below 4L)
  //   Every amount is shared by the operators (BANDH not counted) and ROUNDED to the rupee. All numbers editable.
  //   C Pallu (owner, 8 Dec 2026 — the low P/S Stitch 40,000 rule is REMOVED):
  //     C + Stitch = ₹2 per 1,000 stitches (cRupees / cPer), all bonus, shared by the operators, rounded.
  //     C + Fixed  = its own fixed salary, no bonus (owner, 9 Dec 2026): ONE amount, ₹466 (cFixed, editable), for Multi,
  //                  Sequence or blank alike; the whole shift, the same for any number of operators, shared by them.
  // ---------------------------------------------------------------------------
  const DEFAULT_SA = Object.freeze({
    cRupees: 2, cPer: 1000,            // C Pallu: ₹ per stitches
    cFixed: 466,                       // C Pallu + Fixed salary for the shift, Multi and Sequence alike, shared (owner, 9 Dec 2026)
    stitchRupees: 1.5, stitchPer: 1000, // Pallu + Stitch + Sequence: ₹ per stitches
    stitchMultiRupees: 1,              // Pallu + Stitch + Multi (or blank): ₹ per the same stitches (owner, 5 Dec 2026)
    topRupees: 1, topPer: 1000,        // Pallu + Fixed: ₹ per full block above the step start
    multi: 600, sequence: 733,         // basic salary of a shift worked by 2 or more operators (shared)
    soloMulti: 650, soloSequence: 733, // basic salary of a shift worked by 1 operator (owner, 5 Dec 2026)
    steps: [
      { from: 400000, multi: 100, sequence: 150 }, { from: 500000, multi: 200, sequence: 300 },
      { from: 550000, multi: 300, sequence: 400 }, { from: 600000, multi: 400, sequence: 500 },
      { from: 650000, multi: 500, sequence: 600 },
    ],
  });
  function normalizeSA(a) {
    const D = DEFAULT_SA, src = a && typeof a === "object" ? a : {};
    const whole = (v, d, min = 0) => { const n = Number(v); return v !== null && v !== undefined && v !== "" && Number.isFinite(n) && n >= min ? Math.round(n) : d; };
    const money = (v, d) => { const n = Number(v); return v !== null && v !== "" && v !== undefined && Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : d; };
    const DS = D.steps;
    const steps = (Array.isArray(src.steps) && src.steps.length ? src.steps : DS)
      .map((x, i) => { const d = DS[i] || DS[DS.length - 1]; return { from: whole(x && x.from, d.from, 1), multi: whole(x && x.multi, d.multi), sequence: whole(x && x.sequence, d.sequence) }; })
      .sort((x, y) => x.from - y.from);
    return {
      cRupees: money(src.cRupees, D.cRupees), cPer: whole(src.cPer, D.cPer, 1),
      cFixed: whole(src.cFixed ?? src.cFixedMulti, D.cFixed),
      stitchRupees: money(src.stitchRupees, D.stitchRupees), stitchPer: whole(src.stitchPer, D.stitchPer, 1),
      stitchMultiRupees: money(src.stitchMultiRupees, D.stitchMultiRupees),
      topRupees: money(src.topRupees, D.topRupees), topPer: whole(src.topPer, D.topPer, 1),
      multi: whole(src.multi, D.multi), sequence: whole(src.sequence, D.sequence),
      soloMulti: whole(src.soloMulti, D.soloMulti), soloSequence: whole(src.soloSequence, D.soloSequence),
      steps,
    };
  }
  /** "Pallu" | "C" | "" */
  function normPallu(v) {
    const t = String(v || "").trim().toLowerCase().replace(/\s+/g, " ");
    return t === "c" || t === "c pallu" || t === "cpallu" ? "C" : t === "pallu" ? "Pallu" : "";
  }
  /** "Multi" | "Sequence" | "" */
  function normSeq(v) {
    const t = String(v || "").trim().toLowerCase();
    return t === "multi" ? "Multi" : t === "sequence" || t === "seq" ? "Sequence" : "";
  }

  const DEFAULT_RATES = Object.freeze({
    fixWage: 650,
    stitchRupees: 1,   // STITCH: ₹stitchRupees for every full stitchPer stitches
    stitchPer: 1000,
    fixTopRupees: 1,   // FIX top-up: ₹fixTopRupees for every full fixTopPer stitches above the range start
    fixTopPer: 1000,   //   (not in the lowest range; added before sharing)
    ranges: [
      { from: 0,      stitchExtra: 0,   fixBonus: 0,   shared: 600 },
      { from: 400000, stitchExtra: 100, fixBonus: 100, shared: 700 },
      { from: 500000, stitchExtra: 200, fixBonus: 200, shared: 800 },
      { from: 550000, stitchExtra: 300, fixBonus: 300, shared: 900 },
      { from: 600000, stitchExtra: 400, fixBonus: 400, shared: 1000 },
      { from: 650000, stitchExtra: 500, fixBonus: 500, shared: 1100 },
      { from: 700000, stitchExtra: 500, fixBonus: 600, shared: 1100 },
    ],
    special: DEFAULT_SPECIAL,
    sa: DEFAULT_SA,
  });

  /** Clean the M-10 … M-14 rates: every missing or bad number falls back to the Excel default. */
  function normalizeSpecial(sp) {
    const D = DEFAULT_SPECIAL;
    const src = sp && typeof sp === "object" ? sp : {};
    const whole = (v, d, min = 0) => { const n = Number(v); return v !== null && v !== undefined && v !== "" && Number.isFinite(n) && n >= min ? Math.round(n) : d; };
    const money = (v, d) => { const n = Number(v); return v !== null && v !== "" && v !== undefined && Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : d; };
    /** One Fixed / Stitch rate set (M-10 or M-14). */
    const ladderSet = (a, DL) => {
      const DS = DL.steps;
      const steps = (Array.isArray(a.steps) && a.steps.length ? a.steps : DS)
        .map((x, i) => ({ from: whole(x && x.from, (DS[i] || DS[DS.length - 1]).from, 1), amount: whole(x && x.amount, (DS[i] || DS[DS.length - 1]).amount) }))
        .sort((x, y) => x.from - y.from);
      return {
        stitchRupees: money(a.stitchRupees, DL.stitchRupees), stitchPer: whole(a.stitchPer, DL.stitchPer, 1),
        minimum: whole(a.minimum, DL.minimum), topRupees: money(a.topRupees, DL.topRupees), topPer: whole(a.topPer, DL.topPer, 1),
        steps,
      };
    };
    const a = src.m10 && typeof src.m10 === "object" ? src.m10 : {};
    const m10 = ladderSet(a, D.m10);
    // M-14 own rates (owner, 5 Dec 2026). A month saved before that has none: it copies that month's M-10 rates.
    const m14 = src.m14 && typeof src.m14 === "object" ? ladderSet(src.m14, D.m14) : JSON.parse(JSON.stringify(m10));
    // M-14 Stitch limit (owner, 6 Dec 2026)
    const s14 = src.m14 && typeof src.m14 === "object" ? src.m14 : {};
    m14.stitchMinimum = whole(s14.stitchMinimum, D.m14.stitchMinimum);
    m14.stitchAbove = whole(s14.stitchAbove, D.m14.stitchAbove);
    m14.stitchAboveRupees = money(s14.stitchAboveRupees, D.m14.stitchAboveRupees);
    const b = src.flat && typeof src.flat === "object" ? src.flat : {};
    const bm = b.machines && typeof b.machines === "object" ? b.machines : {};
    const machines = {};
    // M-14 here = its Fixed rule (old Excel rule; owner, 6 Dec 2026), also used by older shifts without Fixed/Stitch.
    for (const k of FLAT_RULE_MACHINES) {
      const x = bm[k] || {}, d = D.flat.machines[k];
      machines[k] = { base: whole(x.base, d.base), threshold: whole(x.threshold, d.threshold) };
    }
    return { m10, m14, flat: { rupees: money(b.rupees, D.flat.rupees), per: whole(b.per, D.flat.per, 1), machines } };
  }

  /** Clean a rates object: whole rupees, ranges sorted by "from", the first range always starts at 0. */
  function normalizeRates(r) {
    const src = r && Array.isArray(r.ranges) && r.ranges.length ? r : DEFAULT_RATES;
    const num = (v, d) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Math.round(Number(v)) : d);
    const ranges = src.ranges.map((x, i) => ({
      from: i === 0 ? 0 : num(x.from, 0),
      stitchExtra: num(x.stitchExtra, 0),
      fixBonus: num(x.fixBonus, 0),
      shared: num(x.shared, 0),
    })).sort((a, b) => a.from - b.from);
    // Rupees may have paise (e.g. 1.5); the stitch count must be a whole number of at least 1.
    const rupees = Number(src.stitchRupees);
    const stitchRupees = src.stitchRupees === undefined || src.stitchRupees === null || src.stitchRupees === "" || !Number.isFinite(rupees) || rupees < 0
      ? DEFAULT_RATES.stitchRupees : Math.round(rupees * 100) / 100;
    const per = Math.round(Number(src.stitchPer));
    const stitchPer = Number.isFinite(per) && per >= 1 ? per : DEFAULT_RATES.stitchPer;
    const fr = Number(src.fixTopRupees);
    const fixTopRupees = src.fixTopRupees === undefined || src.fixTopRupees === null || src.fixTopRupees === "" || !Number.isFinite(fr) || fr < 0
      ? DEFAULT_RATES.fixTopRupees : Math.round(fr * 100) / 100;
    const fp = Math.round(Number(src.fixTopPer));
    const fixTopPer = Number.isFinite(fp) && fp >= 1 ? fp : DEFAULT_RATES.fixTopPer;
    return { fixWage: num(src.fixWage, DEFAULT_RATES.fixWage), stitchRupees, stitchPer, fixTopRupees, fixTopPer, ranges, special: normalizeSpecial(r && r.special), sa: normalizeSA(r && r.sa) };
  }

  /** "₹1 per 1,000 stitches" for the rates in force. */
  function perText(rates, short) {
    const r = normalizeRates(rates || DEFAULT_RATES);
    return short ? `₹${fmt(r.stitchRupees)}/${fmt(r.stitchPer)}` : `₹${fmt(r.stitchRupees)} per ${fmt(r.stitchPer)} stitches`;
  }

  /** ₹rupees × full blocks of `per` stitches, paise dropped (Excel: INT(ROUND(INT(count/per)*rupees,2))). */
  const blocks = (count, rupees, per) => xInt(Math.round(xInt(count / per) * rupees * 100) / 100);

  /** Stitch-mode amount for the stitch count. */
  function perStitchAmount(stitch, rates) {
    const r = normalizeRates(rates || DEFAULT_RATES);
    return blocks(stitch, r.stitchRupees, r.stitchPer);
  }

  /** "₹1 per 1,000 stitches above the range start" (Fix top-up). */
  function fixTopText(rates, short) {
    const r = normalizeRates(rates || DEFAULT_RATES);
    if (!r.fixTopRupees) return short ? "" : "no top-up";
    return short ? `₹${fmt(r.fixTopRupees)}/${fmt(r.fixTopPer)}` : `₹${fmt(r.fixTopRupees)} per ${fmt(r.fixTopPer)} stitches above the range start`;
  }

  /** Fix top-up for the stitch count: blocks above the start of its range; none in the lowest range. */
  function fixTopUp(stitch, rates) {
    const r = normalizeRates(rates || DEFAULT_RATES);
    const tiers = tiersOf(r);
    let i = 0;
    tiers.forEach((t, k) => { if (stitch >= t.from) i = k; });
    if (i === 0) return { topUp: 0, start: null };
    return { topUp: blocks(stitch - tiers[i].from, r.fixTopRupees, r.fixTopPer), start: tiers[i].from };
  }

  /** Top-up for a Fix shift with 2+ operators: blocks above the start of the shared amount's range; none below the first range. */
  function sharedTopUp(stitch, rates) {
    const r = normalizeRates(rates || DEFAULT_RATES);
    const tiers = tiersOf(r);
    let i = 0;
    tiers.forEach((t, k) => { if (stitch >= t.from) i = k; });
    if (i === 0) return { topUp: 0, start: null };
    const start = tiers[i].sharedFrom;
    return { topUp: blocks(stitch - start, r.fixTopRupees, r.fixTopPer), start };
  }

  /** The ranges with ready-to-use amounts (soloAmount = wage + bonus for a 1-operator Fix shift). */
  function tiersOf(rates) {
    const r = normalizeRates(rates);
    const tiers = r.ranges.map((x) => ({ from: x.from, stitchExtra: x.stitchExtra, soloAmount: r.fixWage + x.fixBonus, fixedAmount: x.shared, fixBonus: x.fixBonus }));
    // 2+ operators: the top-up counts from where the shared amount starts. A range with the same shared amount as the
    // range before it (7L: ₹1,100 like 6.5L) keeps counting from the earlier start (owner answer 2-B). Never range 0.
    tiers.forEach((t, i) => { t.sharedFrom = i > 1 && t.fixedAmount === tiers[i - 1].fixedAmount ? tiers[i - 1].sharedFrom : t.from; });
    return tiers;
  }

  const TIERS = tiersOf(DEFAULT_RATES);
  const FIX_WAGE = DEFAULT_RATES.fixWage;

  function tierFor(stitch, rates) {
    const tiers = rates ? tiersOf(rates) : TIERS;
    let t = tiers[0];
    for (const tier of tiers) if (stitch >= tier.from) t = tier;
    return t;
  }

  function normMode(mode) {
    const m = String(mode || "").trim().toLowerCase();
    return m === "fixed" ? "Fixed" : m === "stitch" ? "Stitch" : "";
  }

  function isNumber(v) {
    return typeof v === "number" && isFinite(v);
  }

  /**
   * Calculate the bonus for one shift row.
   * @param {{stitch:number|string|null, mode:string, ops:string[]}} row
   * @param {object} [rates] rates in force for the row's month (default rates when omitted)
   * @returns {{bonus:number|null, perOperator:number|null, split:boolean, explain:string, status:string}}
   *   bonus       — value written in the sheet's Bonus cell = what each listed operator is credited
   *   soloFix     — true for a Fix shift with 1 operator: the amount includes the day wage
   */
  function calcBonus(row, rates) {
    if (SA) return calcSA(row, rates);
    if (row && kindOf(row.machine) !== "std") return calcSpecial(row, rates);
    const stitch = row.stitch;
    const mode = normMode(row.mode);
    const n = shareCount(row.ops);

    if (stitch === null || stitch === undefined || stitch === "") {
      return { bonus: null, perOperator: null, split: false, status: "present", explain: "No stitches entered — operator marked present, no bonus." };
    }
    if (!isNumber(stitch)) {
      return { bonus: null, perOperator: null, split: false, status: "off", explain: "Machine off (x) — operator marked present, no bonus." };
    }
    if (!mode) {
      return { bonus: null, perOperator: null, split: false, status: "nomode", explain: "Choose Fixed or Stitch to calculate the bonus." };
    }

    const tiers = rates ? tiersOf(rates) : TIERS;
    const wage = rates ? normalizeRates(rates).fixWage : FIX_WAGE;
    let t = tiers[0];
    for (const tier of tiers) if (stitch >= tier.from) t = tier;
    const first = tiers[1] ? fmt(tiers[1].from) : "the first range";

    if (mode === "Stitch") {
      const perAmt = perStitchAmount(stitch, rates);
      const amount = t.stitchExtra + perAmt;
      const pt = perText(rates);
      const what = t.stitchExtra
        ? `${fmt(stitch)} stitches: range extra ₹${fmt(t.stitchExtra)} + ${pt} (₹${fmt(perAmt)}) = ₹${fmt(amount)}`
        : `${fmt(stitch)} stitches: ${pt} = ₹${fmt(amount)}, no range extra`;
      if (n === 1) return { bonus: amount, perOperator: amount, split: false, status: "ok", explain: `${what}.` };
      // 2+ operators: divided by the operators, rounded (owner, 30 Nov 2026)
      const bonus = xRound(amount / n);
      return { bonus, perOperator: bonus, split: true, status: "ok", explain: `${what}, shared by ${n} = ₹${fmt(bonus)} each${amount % n ? " (rounded)" : ""}.` };
    }

    // Fixed
    const rangeLabel = (tier) => {
      const i = tiers.indexOf(tier), next = tiers[i + 1];
      return i === 0 ? `below ${first}` : next ? `${fmt(tier.from)} – ${fmt(next.from - 1)}` : `${fmt(tier.from)} and above`;
    };
    const nr = rates ? normalizeRates(rates) : normalizeRates(DEFAULT_RATES);
    const { topUp, start } = fixTopUp(stitch, nr);
    const topTxt = topUp ? ` + ₹${fmt(topUp)} top-up (${fmt(stitch - start)} above ${fmt(start)}, ₹${fmt(nr.fixTopRupees)} per ${fmt(nr.fixTopPer)})` : "";
    if (n === 1) {
      const extra = t.soloAmount - wage;
      const total = t.soloAmount + topUp;
      const explain = extra || topUp
        ? `1 operator on Fix: ₹${fmt(wage)} day wage + ₹${fmt(extra)} bonus (${rangeLabel(t)})${topTxt} = ₹${fmt(total)}. Replaces this day's base pay.`
        : `1 operator on Fix: ${fmt(stitch)} stitches (${rangeLabel(t)}), so ₹${fmt(wage)} day wage only. Replaces this day's base pay.`;
      // salaryPart: the day wage inside this pay (shown as salary, not bonus, on the Salary page).
      return { bonus: total, perOperator: total, split: false, soloFix: true, topUp, salaryPart: Math.min(total, wage), status: "ok", explain };
    }
    const sh = sharedTopUp(stitch, nr);
    const shTxt = sh.topUp ? ` + ₹${fmt(sh.topUp)} top-up (${fmt(stitch - sh.start)} above ${fmt(sh.start)}, ₹${fmt(nr.fixTopRupees)} per ${fmt(nr.fixTopPer)})` : "";
    const pool = t.fixedAmount + sh.topUp;
    if (pool === 0) {
      return { bonus: 0, perOperator: 0, split: false, soloFix: false, topUp: 0, status: "ok", explain: `${n} operators on Fix: ${fmt(stitch)} stitches (${rangeLabel(t)}), so no Fix bonus. Normal base pay for the day.` };
    }
    const bonus = xRound(pool / n); // rounded to the rupee, as in the Excel (owner answer 3-B)
    const explain = `${n} operators on Fix: ${fmt(stitch)} stitches is in the ${rangeLabel(t)} range: ₹${fmt(t.fixedAmount)}${shTxt ? `${shTxt} = ₹${fmt(pool)}` : ""} shared by ${n} = ₹${fmt(bonus)} each${pool % n ? " (rounded)" : ""}. Normal base pay for the day.`;
    return { bonus, perOperator: bonus, split: true, soloFix: false, topUp: sh.topUp, status: "ok", explain };
  }

  function fmt(n) {
    return Number(n).toLocaleString("en-IN");
  }

  // Excel ROUND(x, 0) for amounts ≥ 0: halves go up (213.5 → 214).
  const xRound = (x) => Math.floor(x + 0.5 + 1e-9);

  /** The Fixed / Stitch rate set of a machine: M-14 has its own (owner, 5 Dec 2026), else M-10's. */
  const ladderRates = (sp, machine) => (likeOf(machine) === 14 ? sp.m14 : sp.m10);
  /** M-10 / M-14 Fixed amount for one shift before sharing: { amount, step (index, -1 below the first), above, extra }. L = rate set. */
  function m10Fixed(stitch, L) {
    let i = -1;
    L.steps.forEach((st, k) => { if (stitch >= st.from) i = k; });
    if (i < 0) return { amount: L.minimum, step: -1, above: 0, extra: 0 };
    const above = stitch - L.steps[i].from, extra = blocks(above, L.topRupees, L.topPer);
    return { amount: L.steps[i].amount + extra, step: i, above, extra };
  }

  /**
   * M-14 Stitch amount for one shift before sharing (owner, 6 Dec 2026): up to the limit (3,00,000) the minimum (₹300);
   * above it ₹1 per full 1,000 stitches + ₹1 per full 1,000 above the limit. 3,25,346 → 325 + 25 = 350.
   */
  function m14StitchAmount(stitch, L) {
    if (stitch <= L.stitchAbove) return { amount: L.stitchMinimum, low: true, base: 0, extra: 0 };
    const base = blocks(stitch, L.stitchRupees, L.stitchPer), extra = blocks(stitch - L.stitchAbove, L.stitchAboveRupees, L.stitchPer);
    return { amount: base + extra, low: false, base, extra };
  }
  /** M-11 … M-13 amount for one shift before sharing (also M-14 Fixed and older M-14 shifts without Fixed/Stitch). */
  function flatAmount(machine, stitch, sp) {
    const r = sp.flat.machines[likeOf(machine)];
    const extra = stitch <= r.threshold ? 0 : blocks(stitch - r.threshold, sp.flat.rupees, sp.flat.per);
    return { amount: r.base + extra, base: r.base, threshold: r.threshold, extra };
  }

  /** Bonus for a shift on M-10 … M-14 (bonus only — no day wage on these machines). */
  function calcSpecial(row, rates) {
    const machine = Number(row.machine), kind = kindOf(machine), like = likeOf(machine);
    const sp = normalizeRates(rates || DEFAULT_RATES).special;
    const stitch = row.stitch;
    const nOps = realOps(row.ops).length, n = shareCount(row.ops); // nOps: real people (M-10 / M-14 Stitch is 1 person only)
    const base = { soloFix: false, topUp: 0 };
    if (stitch === null || stitch === undefined || stitch === "") return { ...base, bonus: null, perOperator: null, split: false, status: "present", explain: "No stitches entered — operator marked present, no bonus." };
    if (!isNumber(stitch)) return { ...base, bonus: null, perOperator: null, split: false, status: "off", explain: "Machine off (x) — operator marked present, no bonus." };
    const share = (amount, what) => {
      const bonus = xRound(amount / n);
      const sep = what.includes(" + ") ? " = " : ": ";
      const explain = n === 1 ? `${what}${sep}₹${fmt(amount)}.` : `${what}${sep}₹${fmt(amount)}, shared by ${n} = ₹${fmt(bonus)} each${amount % n ? " (rounded)" : ""}.`;
      return { ...base, bonus, perOperator: bonus, split: n > 1, status: "ok", explain: explain + " Bonus only on this machine (no day rate)." };
    };
    const mode = normMode(row.mode);
    // M-14 Fixed = the old Excel M-14 rule (owner, 6 Dec 2026); older M-14 shifts without Fixed/Stitch use it too.
    const m14Flat = like === 14 && mode !== "Stitch";
    if (kind === "flat" || m14Flat) {
      const f = flatAmount(machine, stitch, sp);
      const name = m14Flat ? (mode === "Fixed" ? `M-${machine} Fixed` : `M-${machine} (no Fixed/Stitch chosen, Fixed rule)`) : `M-${machine}`;
      const what = f.extra
        ? `${name}: ₹${fmt(f.base)} + ₹${fmt(f.extra)} (${fmt(stitch - f.threshold)} stitches above ${fmt(f.threshold)}, ₹${fmt(sp.flat.rupees)} per ${fmt(sp.flat.per)})`
        : `${name}: ${fmt(stitch)} stitches, not above ${fmt(f.threshold)}`;
      return share(f.amount, what);
    }
    if (!mode) return { ...base, bonus: null, perOperator: null, split: false, status: "nomode", explain: "Choose Fixed or Stitch to calculate the bonus." };
    if (mode === "Stitch") {
      // M-10 Stitch: 1 operator only. M-14 Stitch: 2+ operators allowed, shared like every machine (owner, 6 Dec 2026).
      if (nOps > 1 && like !== 14) return { ...base, bonus: null, perOperator: null, split: false, status: "invalid", explain: `M-${machine} Stitch mode is for 1 operator only. With 2 or more operators choose Fixed.` };
      const L = ladderRates(sp, machine);
      let amount, what;
      if (like === 14) {
        const a = m14StitchAmount(stitch, L);
        amount = a.amount;
        what = a.low
          ? `M-${machine} Stitch: ${fmt(stitch)} stitches, up to ${fmt(L.stitchAbove)} = ₹${fmt(amount)}`
          : `M-${machine} Stitch: ₹${fmt(a.base)} (₹${fmt(L.stitchRupees)} per ${fmt(L.stitchPer)}) + ₹${fmt(a.extra)} (${fmt(stitch - L.stitchAbove)} above ${fmt(L.stitchAbove)}) = ₹${fmt(amount)}`;
      } else {
        amount = xRound((stitch * L.stitchRupees) / L.stitchPer);
        what = `M-${machine} Stitch: ${fmt(stitch)} stitches × ₹${fmt(L.stitchRupees)} per ${fmt(L.stitchPer)}, rounded = ₹${fmt(amount)}`;
      }
      const bonus = n > 1 ? xRound(amount / n) : amount;
      const explain = n > 1 ? `${what}, shared by ${n}${nOps < n ? " (BANDH counted)" : ""} = ₹${fmt(bonus)} each${amount % n ? " (rounded)" : ""}.` : `${what}.`;
      return { ...base, bonus, perOperator: bonus, split: n > 1, status: "ok", explain: `${explain}${like === 14 ? "" : " 1 operator only."} Bonus only on this machine (no day rate).` };
    }
    const L = ladderRates(sp, machine), f = m10Fixed(stitch, L);
    const what = f.step < 0
      ? `M-${machine} Fixed: ${fmt(stitch)} stitches, below ${fmt(L.steps[0].from)}`
      : `M-${machine} Fixed: ₹${fmt(L.steps[f.step].amount)} from ${fmt(L.steps[f.step].from)}${f.extra ? ` + ₹${fmt(f.extra)} (${fmt(f.above)} above, ₹${fmt(L.topRupees)} per ${fmt(L.topPer)})` : ""}`;
    return share(f.amount, what);
  }

  /** The M-10 … M-14 rate lines for a machine, for the entry form: [{ label, amount, on }] (M-14 Fixed = the old flat rule). */
  function specialLadder(machine, rates, stitch) {
    const sp = normalizeRates(rates || DEFAULT_RATES).special, kind = kindOf(machine);
    const has = typeof stitch === "number" && isFinite(stitch);
    if (kind === "flat" || likeOf(machine) === 14) {
      const r = sp.flat.machines[likeOf(machine)];
      return [
        { label: `Up to ${fmt(r.threshold)}`, amount: `₹${fmt(r.base)}`, on: has && stitch <= r.threshold },
        { label: `Above ${fmt(r.threshold)}`, amount: `₹${fmt(r.base)} + ₹${fmt(sp.flat.rupees)}/${fmt(sp.flat.per)} above`, on: has && stitch > r.threshold },
      ];
    }
    if (kind !== "ladder") return [];
    const L = ladderRates(sp, machine), f = has ? m10Fixed(stitch, L) : null;
    return [{ label: `Below ${fmt(L.steps[0].from)}`, amount: `₹${fmt(L.minimum)}`, on: !!f && f.step === -1 }]
      .concat(L.steps.map((st, i) => {
        const next = L.steps[i + 1];
        return { label: next ? `${fmt(st.from)} – ${fmt(next.from - 1)}` : `${fmt(st.from)} and above`, amount: `₹${fmt(st.amount)} + ₹${fmt(L.topRupees)}/${fmt(L.topPer)} above`, on: !!f && f.step === i };
      }));
  }

  /** IF(s<from1,v0,IF(s<from2,v1,…,vLast)) */
  function ladder(s, froms, vals) {
    let expr = String(vals[vals.length - 1]);
    for (let i = vals.length - 1; i >= 1; i--) expr = `IF(${s}<${froms[i]},${vals[i - 1]},${expr})`;
    return expr;
  }

  /**
   * Excel formula for a bonus cell, so exported sheets keep calculating.
   * `rates` gives the numbers; `refs` (optional) gives cell references instead, e.g. the rate table on the
   * Master Sheet: { from: [...7], stitchExtra: [...7], solo: [...7], shared: [...7], rupees, per, topRupees, topPer }.
   */
  function excelFormula(r, shift, rates, refs) {
    // Day: G Stitch, H Fixed/Stitch, I-L Operators 1-4.  Night: V Stitch, W Fixed/Stitch, X-AA Operators 1-4.
    const [S, M, A, B, C, D] = shift === "Night" ? ["V", "W", "X", "Y", "Z", "AA"] : ["G", "H", "I", "J", "K", "L"];
    const s = S + r, m = M + r;
    const n = `COUNTA(${A}${r}:${D}${r})`; // every name, BANDH included (owner, 5 Dec 2026)
    const t = tiersOf(rates || DEFAULT_RATES);
    const nr = normalizeRates(rates || DEFAULT_RATES);
    const v = refs || {
      from: t.map((x) => x.from),
      stitchExtra: t.map((x) => x.stitchExtra),
      solo: t.map((x) => x.soloAmount),
      shared: t.map((x) => x.fixedAmount),
    };
    // Not a number (blank, "x" machine off, any text) → no bonus, same as the app.
    // Fix, 1 operator: wage + range bonus.  Fix, 2+ operators: shared amount ÷ operators, rounded.
    // Stitch, 2+ operators: the Stitch amount ÷ operators, rounded (owner, 30 Nov 2026).
    // Stitch amount per block: the default ₹1 per 1,000 keeps the original sheet's INT(s/1000).
    const perPart = refs && refs.per && refs.rupees
      ? `INT(ROUND(INT(${s}/${refs.per})*${refs.rupees},2))`
      : nr.stitchRupees === 1 ? `INT(${s}/${nr.stitchPer})` : `INT(ROUND(INT(${s}/${nr.stitchPer})*${nr.stitchRupees},2))`;
    // Fix top-up: blocks above the range start (1 operator) or above the start of the shared amount's range
    // (2+ operators: 7L keeps counting from 6.5L); none in the lowest range.
    const topRef = refs && refs.topRupees && refs.topPer;
    const topOf = (starts) => {
      const above = `(${s}-${ladder(s, v.from, starts)})`;
      return topRef
        ? `IF(${s}<${v.from[1]},0,INT(ROUND(INT(${above}/${refs.topPer})*${refs.topRupees},2)))`
        : !nr.fixTopRupees ? "0"
        : nr.fixTopRupees === 1 ? `IF(${s}<${v.from[1]},0,INT(${above}/${nr.fixTopPer}))`
        : `IF(${s}<${v.from[1]},0,INT(ROUND(INT(${above}/${nr.fixTopPer})*${nr.fixTopRupees},2)))`;
    };
    const sharedStarts = t.map((x) => v.from[t.findIndex((y) => y.from === x.sharedFrom)]);
    const top = topOf(v.from), topShared = topOf(sharedStarts);
    const plusTop = top === "0" ? "" : `+${top}`, plusShared = topShared === "0" ? "" : `+${topShared}`;
    const stitchAmt = `${ladder(s, v.from, v.stitchExtra)}+${perPart}`;
    return `IF(NOT(ISNUMBER(${s})),"",IF(${m}="Stitch",IF(${n}<=1,${stitchAmt},ROUND((${stitchAmt})/${n},0)),IF(${m}="Fixed",IF(${n}<=1,${ladder(s, v.from, v.solo)}${plusTop},ROUND((${ladder(s, v.from, v.shared)}${plusShared})/${n},0)),"")))`;
  }

  /**
   * Excel formula for a Bonus cell on M-10 … M-14 (same 14-column layout as M-1 … M-9; column H/W is unused on
   * M-11 … M-14). `refs.special` (optional) gives Master Sheet cells instead of numbers:
   *   { m10: { stitchRupees, stitchPer, minimum, topRupees, topPer, from: [...], amount: [...] },
   *     flat: { rupees, per, base: { 11: ref, … }, threshold: { 11: ref, … } } }
   */
  function excelFormulaSpecial(machine, r, shift, rates, refs) {
    const [S, M, A, B, C, D] = shift === "Night" ? ["V", "W", "X", "Y", "Z", "AA"] : ["G", "H", "I", "J", "K", "L"];
    const s = S + r, m = M + r;
    const cnt = `(COUNTA(${A}${r}:${D}${r})-COUNTIF(${A}${r}:${D}${r},"BANDH"))`; // real people (M-10 / M-14 Stitch: 1 only)
    const n = `MAX(1,COUNTA(${A}${r}:${D}${r}))`; // divide by every name, BANDH included (owner, 5 Dec 2026)
    const sp = normalizeRates(rates || DEFAULT_RATES).special;
    const R = refs && refs.special, like = likeOf(machine);
    const blk = (x, rupees, per, numRupees) => (!R && numRupees === 1 ? `INT((${x})/${per})` : `INT(ROUND(INT((${x})/${per})*${rupees},2))`);
    if (kindOf(machine) === "flat") {
      const base = R ? R.flat.base[like] : sp.flat.machines[like].base;
      const thr = R ? R.flat.threshold[like] : sp.flat.machines[like].threshold;
      const rup = R ? R.flat.rupees : sp.flat.rupees, per = R ? R.flat.per : sp.flat.per;
      return `IF(NOT(ISNUMBER(${s})),"",ROUND((${base}+IF(${s}<=${thr},0,${blk(`${s}-${thr}`, rup, per, sp.flat.rupees)}))/${n},0))`;
    }
    const L = ladderRates(sp, machine);
    const v = R ? (like === 14 ? R.m14 : R.m10) : { stitchRupees: L.stitchRupees, stitchPer: L.stitchPer, minimum: L.minimum, topRupees: L.topRupees, topPer: L.topPer, from: L.steps.map((x) => x.from), amount: L.steps.map((x) => x.amount) };
    const stitchAmt = !R && L.stitchRupees === 1 ? `ROUND(${s}/${v.stitchPer},0)` : `ROUND(${s}*${v.stitchRupees}/${v.stitchPer},0)`;
    let ladderF = `${v.amount[v.amount.length - 1]}+${blk(`${s}-${v.from[v.from.length - 1]}`, v.topRupees, v.topPer, L.topRupees)}`;
    for (let i = v.from.length - 2; i >= 0; i--) ladderF = `IF(${s}<${v.from[i + 1]},${v.amount[i]}+${blk(`${s}-${v.from[i]}`, v.topRupees, v.topPer, L.topRupees)},${ladderF})`;
    ladderF = `IF(${s}<${v.from[0]},${v.minimum},${ladderF})`;
    // M-14 Fixed (and Fixed/Stitch blank on older shifts): the old M-14 rule, ₹400 + ₹1 per 1,000 above 3L (owner, 6 Dec 2026).
    if (like === 14) {
      const base = R ? R.flat.base[14] : sp.flat.machines[14].base, thr = R ? R.flat.threshold[14] : sp.flat.machines[14].threshold;
      const rup = R ? R.flat.rupees : sp.flat.rupees, per = R ? R.flat.per : sp.flat.per;
      const fixed = `ROUND((${base}+IF(${s}<=${thr},0,${blk(`${s}-${thr}`, rup, per, sp.flat.rupees)}))/${n},0)`;
      // M-14 Stitch (owner, 6 Dec 2026): up to the limit the minimum, above it ₹ per full block + ₹ per full block above the limit
      const sMin = R ? R.m14.stitchMinimum : L.stitchMinimum, sAbove = R ? R.m14.stitchAbove : L.stitchAbove, sAR = R ? R.m14.stitchAboveRupees : L.stitchAboveRupees;
      const st14 = `IF(${s}<=${sAbove},${sMin},${blk(s, v.stitchRupees, v.stitchPer, L.stitchRupees)}+${blk(`${s}-${sAbove}`, sAR, v.stitchPer, L.stitchAboveRupees)})`;
      return `IF(NOT(ISNUMBER(${s})),"",IF(${m}="Stitch",ROUND((${st14})/${n},0),${fixed}))`; // M-14 Stitch: any number of operators
    }
    return `IF(NOT(ISNUMBER(${s})),"",IF(${m}="Stitch",IF(${cnt}>1,"",ROUND((${stitchAmt})/${n},0)),IF(${m}="Fixed",ROUND((${ladderF})/${n},0),"")))`;
  }

  // ---------------------------------------------------------------------------
  // Firm 2 (SA PRODUCTION) — see DEFAULT_SA above.
  // ---------------------------------------------------------------------------
  /**
   * Basic salary of a Firm 2 shift (owner, 5 Dec 2026): 1 operator → soloMulti / soloSequence (₹650 / ₹733);
   * 2 or more operators (BANDH counted) → multi / sequence (₹600 / ₹733), then shared like the rest of the pay.
   */
  function saBasic(sa, seq, n) {
    const s = seq === "Sequence" ? "Sequence" : "Multi";
    return (n || 1) <= 1 ? (s === "Sequence" ? sa.soloSequence : sa.soloMulti) : (s === "Sequence" ? sa.sequence : sa.multi);
  }
  /** Pallu + Fixed amount before sharing: { amount, base, step (-1 below the first), stepExtra, above, top }. n = operators (default 1). */
  function saFixed(stitch, sa, seq, n) {
    const base = saBasic(sa, seq, n);
    let i = -1;
    sa.steps.forEach((st, k) => { if (stitch >= st.from) i = k; });
    if (i < 0) return { amount: base, base, step: -1, stepExtra: 0, above: 0, top: 0 };
    const st = sa.steps[i], stepExtra = seq === "Sequence" ? st.sequence : st.multi, above = stitch - st.from;
    const top = blocks(above, sa.topRupees, sa.topPer);
    return { amount: base + stepExtra + top, base, step: i, stepExtra, above, top };
  }
  const money2 = (x) => fmt(Math.round(x * 100) / 100);

  /** Bonus for one Firm 2 shift (each listed operator is credited this amount). */
  function calcSA(row, rates) {
    const sa = normalizeRates(rates || DEFAULT_RATES).sa;
    const stitch = row.stitch;
    const n = shareCount(row.ops);
    const base = { soloFix: false, topUp: 0 };
    const none = (status, explain) => ({ ...base, bonus: null, perOperator: null, split: false, status, explain });
    if (stitch === null || stitch === undefined || stitch === "") return none("present", "No stitches entered — operator marked present, no bonus.");
    if (!isNumber(stitch)) return none("off", "Machine off (x) — operator marked present, no bonus.");
    const who = n === 1 ? "1 operator" : `${n} operators`;
    // salaryAmt = the basic salary inside `amount` (before sharing): Pallu + Fixed and C Pallu + Fixed have it;
    // Pallu + Stitch and C Pallu + Stitch are bonus only, no basic.
    const share = (amount, what, salaryAmt = 0) => {
      const bonus = xRound(amount / n);
      const salaryPart = Math.max(0, Math.min(bonus, xRound(salaryAmt / n)));
      const explain = n === 1
        ? `${what} = ₹${money2(amount)}${bonus !== amount ? `, rounded ₹${fmt(bonus)}` : ""}.`
        : `${what} = ₹${money2(amount)}, shared by ${n} = ₹${fmt(bonus)} each${Math.abs(amount / n - bonus) > 1e-9 ? " (rounded)" : ""}.`;
      return { ...base, bonus, perOperator: bonus, split: n > 1, salaryPart, status: "ok", explain };
    };
    const pallu = normPallu(row.pallu);
    if (!pallu) return none("nomode", "Choose Pallu or C Pallu to calculate the bonus.");
    if (pallu === "C") {
      // Owner, 8 Dec 2026: C + Stitch = ₹2 per 1,000 (bonus); C + Fixed = salary only (no bonus).
      const cm = normMode(row.mode);
      if (!cm) return none("nomode", "C Pallu: choose Fixed or Stitch to calculate the pay.");
      if (cm === "Stitch") return share(sa.cRupees * stitch / sa.cPer, `C Pallu Stitch: ${fmt(stitch)} stitches × ₹${fmt(sa.cRupees)} per ${fmt(sa.cPer)}`);
      // Owner, 9 Dec 2026: one C Pallu salary (₹466) for Multi, Sequence or blank; same for any number of operators, shared.
      return share(sa.cFixed, `C Pallu Fixed: salary ₹${fmt(sa.cFixed)} for the shift, no bonus`, sa.cFixed);
    }
    const mode = normMode(row.mode);
    if (!mode) return none("nomode", "Choose Fixed or Stitch to calculate the bonus.");
    if (mode === "Stitch") {
      // Owner, 5 Dec 2026 (later the same day): Pallu + Stitch has NO basic (Multi ₹1, Sequence ₹1.5 per 1,000).
      // Owner, 6 Dec 2026: + the range bonus of the Fixed step table (Multi / Sequence extra at the step).
      // (7 Dec 2026 a ₹1 per 1,000 extra above the step start was added; owner, 8 Dec 2026: removed again — stitch money + range bonus only.)
      // Shared by the operators, rounded. No low-P/S basic here: that rule is for C Pallu only (owner, 7 Dec 2026).
      const sq = normSeq(row.seq) || "Multi", rup = sq === "Sequence" ? sa.stitchRupees : sa.stitchMultiRupees;
      let i = -1;
      sa.steps.forEach((st, k) => { if (stitch >= st.from) i = k; });
      const range = i < 0 ? 0 : sq === "Sequence" ? sa.steps[i].sequence : sa.steps[i].multi;
      const money = (rup * stitch) / sa.stitchPer;
      const what = range
        ? `Pallu Stitch ${sq}: ${fmt(stitch)} stitches × ₹${fmt(rup)} per ${fmt(sa.stitchPer)} (₹${money2(money)}) + range bonus ₹${fmt(range)} (from ${fmt(sa.steps[i].from)})`
        : `Pallu Stitch ${sq}: ${fmt(stitch)} stitches × ₹${fmt(rup)} per ${fmt(sa.stitchPer)}, no range bonus below ${fmt(sa.steps[0].from)}`;
      return share(range + money, what);
    }
    const seq = normSeq(row.seq);
    if (!seq) return none("nomode", "Choose Multi or Sequence to calculate the bonus.");
    const f = saFixed(stitch, sa, seq, n);
    const what = f.step < 0
      ? `Pallu Fixed ${seq}: basic (${who}) ₹${fmt(f.base)} (${fmt(stitch)} stitches, below ${fmt(sa.steps[0].from)})`
      : `Pallu Fixed ${seq}: basic (${who}) ₹${fmt(f.base)} + ₹${fmt(f.stepExtra)} from ${fmt(sa.steps[f.step].from)}${f.top ? ` + ₹${fmt(f.top)} (${fmt(f.above)} above, ₹${fmt(sa.topRupees)} per ${fmt(sa.topPer)})` : ""}`;
    return share(f.amount, what, f.base);
  }

  /** Firm 2 rate lines for the entry form: [{ label, amount, on }] for Pallu + Fixed (Multi or Sequence). */
  function saLadder(rates, stitch, seq, n) {
    const sa = normalizeRates(rates || DEFAULT_RATES).sa, s = seq === "Sequence" ? "Sequence" : "Multi";
    const has = typeof stitch === "number" && isFinite(stitch);
    const f = has ? saFixed(stitch, sa, s, n) : null;
    const baseAmt = saBasic(sa, s, n);
    return [{ label: `Below ${fmt(sa.steps[0].from)}`, amount: `₹${fmt(baseAmt)}`, on: !!f && f.step === -1 }]
      .concat(sa.steps.map((st, i) => {
        const next = sa.steps[i + 1];
        const extra = s === "Sequence" ? st.sequence : st.multi;
        return { label: next ? `${fmt(st.from)} – ${fmt(next.from - 1)}` : `${fmt(st.from)} and above`, amount: `₹${fmt(baseAmt + extra)} + ₹${fmt(sa.topRupees)}/${fmt(sa.topPer)} above`, on: !!f && f.step === i };
      }));
  }

  /** Firm 2 sheet layout: Day G Stitch, H Pallu/C, I Fixed/Stitch, J Multi/Sequence, K–N operators; Night X, Y, Z, AA, AB–AE. */
  const SA_COLS = { Day: ["G", "H", "I", "J", "K", "N", "D"], Night: ["X", "Y", "Z", "AA", "AB", "AE", "U"] };

  /**
   * Excel formula for a Firm 2 Bonus cell. `refs` (optional) gives Master Sheet cells instead of numbers:
   * { cRupees, cPer, stitchRupees, stitchPer, topRupees, topPer, multi, sequence, soloMulti, soloSequence, from: [...], multiExtra: [...], sequenceExtra: [...] }
   */
  function excelFormulaSA(r, shift, rates, refs) {
    const [S, P, M, Q, A, Z, PS] = SA_COLS[shift === "Night" ? "Night" : "Day"];
    const s = S + r, p = P + r, m = M + r, q = Q + r, ps = PS + r;
    const n = `MAX(1,COUNTA(${A}${r}:${Z}${r}))`; // every name, BANDH included (owner, 5 Dec 2026)
    const sa = normalizeRates(rates || DEFAULT_RATES).sa;
    const v = refs || {
      cRupees: sa.cRupees, cPer: sa.cPer, cFixed: sa.cFixed, stitchRupees: sa.stitchRupees, stitchMultiRupees: sa.stitchMultiRupees, stitchPer: sa.stitchPer, topRupees: sa.topRupees, topPer: sa.topPer,
      multi: sa.multi, sequence: sa.sequence, soloMulti: sa.soloMulti, soloSequence: sa.soloSequence, from: sa.steps.map((x) => x.from), multiExtra: sa.steps.map((x) => x.multi), sequenceExtra: sa.steps.map((x) => x.sequence),
    };
    const blk = (x) => (!refs && sa.topRupees === 1 ? `INT((${x})/${v.topPer})` : `INT(ROUND(INT((${x})/${v.topPer})*${v.topRupees},2))`);
    const steps = (extra) => {
      let f = `${extra[extra.length - 1]}+${blk(`${s}-${v.from[v.from.length - 1]}`)}`;
      for (let i = v.from.length - 2; i >= 0; i--) f = `IF(${s}<${v.from[i + 1]},${extra[i]}+${blk(`${s}-${v.from[i]}`)},${f})`;
      return `IF(${s}<${v.from[0]},0,${f})`;
    };
    // Basic salary: 1 operator → solo basic, 2 or more → shared basic (owner, 5 Dec 2026).
    const mb = `IF(${n}=1,${v.soloMulti},${v.multi})`, sb = `IF(${n}=1,${v.soloSequence},${v.sequence})`;
    const fixed = `IF(${q}="Sequence",ROUND((${sb}+${steps(v.sequenceExtra)})/${n},0),IF(${q}="Multi",ROUND((${mb}+${steps(v.multiExtra)})/${n},0),""))`;
    // C Pallu (owner, 8 / 9 Dec 2026): Stitch = ₹ per stitches; Fixed = one salary (₹466, Multi and Sequence alike), shared; no low-P/S rule.
    const cPallu = `IF(${m}="Stitch",ROUND(${v.cRupees}*${s}/${v.cPer}/${n},0),IF(${m}="Fixed",ROUND(${v.cFixed}/${n},0),""))`;
    // Pallu + Stitch: + the Fixed step extra only (owner, 6 Dec 2026; the 7 Dec ₹1/1,000 extra removed 8 Dec 2026); 0 below the first step.
    const rng = (extra) => ladder(s, [0, ...v.from], [0, ...extra]);
    const stRange = `IF(${q}="Sequence",${rng(v.sequenceExtra)},${rng(v.multiExtra)})`;
    return `IF(NOT(ISNUMBER(${s})),"",IF(${p}="C",${cPallu},IF(${p}="Pallu",IF(${m}="Stitch",ROUND((${stRange}+IF(${q}="Sequence",${v.stitchRupees},${v.stitchMultiRupees})*${s}/${v.stitchPer})/${n},0),IF(${m}="Fixed",${fixed},"")),"")))`;
  }

  const MAX_OPS = 4; // operators per shift (Operator 1 ... Operator 4), every machine (owner, 28 Nov 2026)
  const api = {
    MAX_OPS, realOps, shareCount, FIX_WAGE, DEFAULT_RATES, DEFAULT_SPECIAL, normalizeRates, normalizeSpecial, ladderRates, tiersOf, calcBonus, calcSpecial, perText, perStitchAmount, fixTopText, fixTopUp, sharedTopUp,
    normMode, tierFor, excelFormula, excelFormulaSpecial, specialLadder, TIERS, MACHINES, BASE_MACHINES, MAX_MACHINES, setMachines, likeOf, runsIn, STD_MACHINES, FLAT_MACHINES, FLAT_RULE_MACHINES, LADDER_MACHINES, kindOf, hasMode, paysDayRate,
    FIRM, IS_SA: SA, DEFAULT_SA, normalizeSA, normPallu, normSeq, calcSA, saBasic, saFixed, saLadder, excelFormulaSA, SA_COLS,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Engine = api;
})(typeof window !== "undefined" ? window : globalThis);
