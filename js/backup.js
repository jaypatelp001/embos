/**
 * EmbOS — what a backup file holds and how it is read back (owner, 29 Dec 2026: one file for both firms).
 * Pure functions: nothing here reads the browser's storage or changes data. The buttons are in app.js.
 *
 *   { app: "EmbOS", format: 2, exportedAt, firm, data, firms: { f1, f2 }, cards, lots, jobwork, statement }
 *   firms — the Production data of each firm (ST = f1, SA = f2); a firm that was never used is left out.
 *   firm + data — the firm that was open, written as in format 1, so an older EmbOS can still read the file.
 * Files of format 1 have only firm + data: they restore that one firm and leave the other as it is.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Backup = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const KEYS = { f1: "stitchsync.v1", f2: "embos.firm2.v1" }; // where each firm's data is saved (store.js KEY)
  const FIRMS = ["f1", "f2"];
  const isObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);

  /** The Production data of one firm, as the backup file keeps it. */
  const pick = (s) => ({ operators: s.operators, salary: s.salary ?? null, rateHistory: s.rateHistory, staff: s.staff, attendance: s.attendance,
    extraPay: s.extraPay, holidays: s.holidays, advances: s.advances, machines: s.machines || [], entries: s.entries });

  /** firm = the open one, state = its data, other = the other firm's saved state or null; shared = { cards, lots, jobwork, statement }. */
  function make(firm, state, other, shared, now) {
    const firms = {};
    for (const f of FIRMS) { const s = f === firm ? state : other; if (s && Array.isArray(s.entries) && Array.isArray(s.operators)) firms[f] = pick(s); }
    return { app: "EmbOS", format: 2, firm, exportedAt: (now || new Date()).toISOString(), data: pick(state), firms, ...shared };
  }

  /** "" when a firm's data is whole, else what is wrong. */
  function problem(d) {
    if (!isObj(d) || !Array.isArray(d.entries) || !Array.isArray(d.operators)) return "That file is not an EmbOS backup.";
    const slots = new Set();
    for (const e of d.entries) {
      if (!e || !Number.isInteger(e.machine) || !/^\d{4}-\d{2}-\d{2}$/.test(String(e.date)) || !["Day", "Night"].includes(e.shift) || !Array.isArray(e.ops)) return "The backup file is damaged (an entry is not complete). Nothing was changed.";
      const k = `${e.machine}|${e.date}|${e.shift}`;
      if (slots.has(k)) return "The backup file is damaged (the same shift appears twice). Nothing was changed.";
      slots.add(k);
    }
    return "";
  }

  /** Read a file. → { ok, firms: { f1?, f2? }, exportedAt } or { ok: false, error }. Every firm in it is checked before anything is used. */
  function read(b) {
    const no = { ok: false, error: "That file is not an EmbOS backup." };
    if (!isObj(b) || !["EmbOS", "StitchSync"].includes(b.app)) return no;
    const firms = {};
    if (isObj(b.firms)) { for (const f of FIRMS) if (b.firms[f]) firms[f] = b.firms[f]; }
    else if (b.data) firms[b.firm === "f2" ? "f2" : "f1"] = b.data; // backups made before firms existed are Firm 1 (ST)
    if (!Object.keys(firms).length) return no;
    for (const f of Object.keys(firms)) { const error = problem(firms[f]); if (error) return { ok: false, error }; }
    return { ok: true, firms, exportedAt: b.exportedAt || "" };
  }

  /** Put a firm's backup data into its state (month and year on screen stay). uid() makes ids for records without one. */
  function fill(state, d, uid) {
    state.entries = d.entries.map((e) => ({ ...e, id: e.id || uid() }));
    state.operators = d.operators.slice();
    if (d.salary) state.salary = d.salary; else delete state.salary;
    state.rateHistory = Array.isArray(d.rateHistory) ? d.rateHistory : [];
    if (d.staff) state.staff = d.staff; else delete state.staff;
    state.machines = Array.isArray(d.machines) ? d.machines : []; // added machines (owner, 2 Jan 2027); older files have none
    for (const k of ["attendance", "extraPay", "holidays"]) state[k] = isObj(d[k]) ? d[k] : {};
    state.advances = (Array.isArray(d.advances) ? d.advances : []).filter((a) => a && a.op && /^\d{4}-\d{2}-\d{2}$/.test(String(a.date)) && a.amount > 0).map((a) => ({ ...a, id: a.id || uid() }));
    return state;
  }

  return { KEYS, FIRMS, make, read, fill, problem };
});
