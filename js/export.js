/*
 * Excel export — rebuilds the workbook in the same layout as "ST PRODUCTION":
 *  - M-1 … M-14: DAY block (A–N) and NIGHT block (P–AC), 4 operator columns each, dates in rows 3+,
 *    Bonus cells carry the machine's bonus formula (plus the calculated value). M-10 … M-14 use the Excel
 *    rules (owner, 28 Nov 2026); on M-11 … M-14 the Fixed/Stitch column is not used.
 *  - Dashboard - Operator: Days/Bonus per machine with live COUNTIF/SUMIF formulas.
 *  - Salary - Designer, Salary - Operator, Salary - Supervisor: pay with live formulas.
 *  - Master Sheet: operators, supervisors, designers with their salaries, plus the month's bonus-rate
 *    table. Every Bonus cell and salary formula reads its amounts from here, so editing a rate or a
 *    salary in Excel recalculates the whole workbook.
 */
(function (root) {
  "use strict";
  const { Engine, Store } = root;
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

  const serial = (iso) => {
    const [y, m, d] = iso.split("-").map(Number);
    return (Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 86400000;
  };

  function cellVal(v) {
    if (v === null || v === undefined || v === "") return null;
    if (typeof v === "number") return { t: "n", v };
    return { t: "s", v: String(v) };
  }

  const SA = Engine.IS_SA; // Firm 2 (SA PRODUCTION): same layout as its Excel, with Pallu / C Pallu and Multi / Sequence
  // Column headings and the entry field in each column (Date first, Bonus and Notes last).
  const HEAD = SA
    ? ["Date", "P/F", "S/F", "P/S Stitch", "Running Stitch", "D.No", "Stitch", "Pallu / C Pallu", "Fixed / Stitch", "Multi / Sequence", "Operator 1", "Operator 2", "Operator 3", "Operator 4", "Bonus", "Notes"]
    : ["Date", "P/F", "S/F", "P/S Stitch", "Running Stitch", "D.No", "Stitch", "Fixed/Stitch", "Operator 1", "Operator 2", "Operator 3", "Operator 4", "Bonus", "Notes"];
  const FIELDS = SA
    ? ["pf", "sf", "ps", "run", "dno", "stitch", "pallu", "mode", "seq", "op1", "op2", "op3", "op4"]
    : ["pf", "sf", "ps", "run", "dno", "stitch", "mode", "op1", "op2", "op3", "op4"];
  const NIGHT = HEAD.length + 1; // one empty column between the Day and Night blocks
  const letter = (c) => { let x = ""; c++; while (c) { const r = (c - 1) % 26; x = String.fromCharCode(65 + r) + x; c = Math.floor((c - 1) / 26); } return x; };
  const OP1 = HEAD.indexOf("Operator 1"), BONUS_I = HEAD.indexOf("Bonus"), NOTES_I = HEAD.indexOf("Notes");
  // Operator and Bonus columns of each block (used by the Dashboard and _DaysHelper formulas).
  const DAY_OPS = [0, 1, 2, 3].map((i) => letter(OP1 + i)), DAY_BONUS = letter(BONUS_I);
  const NIGHT_OPS = [0, 1, 2, 3].map((i) => letter(NIGHT + OP1 + i)), NIGHT_BONUS = letter(NIGHT + BONUS_I);

  // Master Sheet layout: people in A/B (operators), D/E (supervisors), G/H (designers);
  // bonus rates in J–N (wage in K2; Fix top-up ₹ M2 per N2 stitches above the range start;
// Stitch ₹ in K3 per L3 stitches; the ranges from row 5 down, one row each — 7 by default).
  const MS = "'Master Sheet'!";
  const RATE_ROW1 = 5;
  const rateCol = (c, rows) => Array.from({ length: rows }, (_, i) => `${MS}$${c}$${RATE_ROW1 + i}`);
  const rateRefs = (rows) => ({ from: rateCol("J", rows), stitchExtra: rateCol("K", rows), solo: rateCol("M", rows), shared: rateCol("N", rows), rupees: `${MS}$K$3`, per: `${MS}$L$3`, topRupees: `${MS}$M$2`, topPer: `${MS}$N$2` });

  // M-10 … M-14 rates on the Master Sheet, columns P–R: M-10 in rows 2–4 and the steps from row 7;
  // M-11 … M-13 (and M-14 Fixed, owner 6 Dec 2026) two rows below the last step. M-14 Stitch rate in columns T–V, row 2.
  const SP_STEP1 = 7;
  function specialLayout(nSteps, nSteps14) {
    const flatHead = SP_STEP1 + nSteps + 1, flatRow1 = flatHead + 2;
    const R = (c, r) => `${MS}$${c}$${r}`;
    const base = {}, threshold = {}, rows = {};
    Engine.FLAT_RULE_MACHINES.forEach((k, i) => { rows[k] = flatRow1 + i; base[k] = R("Q", flatRow1 + i); threshold[k] = R("R", flatRow1 + i); });
    return {
      flatHead, flatRow1, rows,
      refs: {
        m10: {
          stitchRupees: R("Q", 2), stitchPer: R("R", 2), minimum: R("Q", 3), topRupees: R("Q", 4), topPer: R("R", 4),
          from: Array.from({ length: nSteps }, (_, i) => R("P", SP_STEP1 + i)), amount: Array.from({ length: nSteps }, (_, i) => R("Q", SP_STEP1 + i)),
        },
        m14: {
          stitchRupees: R("U", 2), stitchPer: R("V", 2), // M-14 Fixed reads the flat rows (owner, 6 Dec 2026)
          stitchMinimum: R("U", 3), stitchAbove: R("V", 3), stitchAboveRupees: R("U", 4),
          minimum: 0, topRupees: 1, topPer: 1000, from: [0], amount: [0],
        },
        flat: { rupees: R("Q", flatHead), per: R("R", flatHead), base, threshold },
      },
    };
  }
  /** Bonus formula for any machine, reading every amount from the Master Sheet. */
  // Firm 2 rates on the Master Sheet, columns J–L (see masterSheet).
  const SA_STEP1 = 10;
  function saRefs(nSteps) {
    const R = (c, r) => `${MS}$${c}$${r}`;
    return {
      cRupees: R("K", 2), cPer: R("L", 2), cFixed: R("K", 8), stitchRupees: R("K", 3), stitchPer: R("L", 3), stitchMultiRupees: R("K", 5), topRupees: R("K", 4), topPer: R("L", 4),
      multi: R("K", 6), sequence: R("K", 7), soloMulti: R("L", 6), soloSequence: R("L", 7), 
      from: Array.from({ length: nSteps }, (_, i) => R("J", SA_STEP1 + i)),
      multiExtra: Array.from({ length: nSteps }, (_, i) => R("K", SA_STEP1 + i)),
      sequenceExtra: Array.from({ length: nSteps }, (_, i) => R("L", SA_STEP1 + i)),
    };
  }
  /** own = an added machine with its own numbers: they are written inside the formula, not read from the Master Sheet. */
  function bonusFormula(machine, r, shift, rates, own) {
    if (own) return SA ? Engine.excelFormulaSA(r, shift, rates) : Engine.kindOf(machine) === "std" ? Engine.excelFormula(r, shift, rates) : Engine.excelFormulaSpecial(machine, r, shift, rates);
    if (SA) return Engine.excelFormulaSA(r, shift, rates, saRefs(rates.sa.steps.length));
    if (Engine.kindOf(machine) === "std") return Engine.excelFormula(r, shift, rates, rateRefs(rates.ranges.length));
    return Engine.excelFormulaSpecial(machine, r, shift, rates, { special: specialLayout(rates.special.m10.steps.length, rates.special.m14.steps.length).refs });
  }

  function masterSheet(state, y, m) {
    const ws = {};
    const set = Store.salarySettings(state);
    const ops = Store.salary(state, y, m).rows.map((r) => r.operator);
    const rates = Store.ratesFor(state, y, m);
    const s = (v) => ({ t: "s", v });
    const n = (v) => ({ t: "n", v });
    ws.A1 = s("Operator Name"); ws.B1 = s("Day Rate (₹ per day)");
    ws.D1 = s("Supervisor Name"); ws.E1 = s("Fixed Salary");
    ws.G1 = s("Designer Name"); ws.H1 = s("Fixed Salary");
    ops.forEach((o, i) => { ws["A" + (i + 2)] = s(o); ws["B" + (i + 2)] = n(Number.isFinite(set.perOp[o]) ? set.perOp[o] : set.base); });
    state.staff.supervisors.forEach((p, i) => { ws["D" + (i + 2)] = s(p.name); ws["E" + (i + 2)] = n(p.salary); });
    state.staff.designers.forEach((p, i) => { ws["G" + (i + 2)] = s(p.name); ws["H" + (i + 2)] = n(p.salary); });
    if (SA) {
      const sa = rates.sa;
      ws.J1 = s(`SA bonus rates for ${MONTHS[m - 1]} ${y} (shared by the operators, rounded)`);
      ws.J2 = s("C Pallu + Stitch: ₹ (K2) per stitches (L2)"); ws.K2 = n(sa.cRupees); ws.L2 = n(sa.cPer);
      ws.J3 = s("Pallu + Stitch + Sequence: range bonus (Sequence extra) + ₹ (K3) per stitches (L3), no basic"); ws.K3 = n(sa.stitchRupees); ws.L3 = n(sa.stitchPer);
      ws.J5 = s("Pallu + Stitch + Multi (or blank): range bonus (Multi extra) + ₹ (K5) per stitches (L3), no basic"); ws.K5 = n(sa.stitchMultiRupees);
      ws.J4 = s("Pallu + Fixed above the step start: ₹ (K4) per stitches (L4)"); ws.K4 = n(sa.topRupees); ws.L4 = n(sa.topPer);
      ws.J6 = s("Multi basic ₹: 2 or more operators (K6, shared) / 1 operator (L6)"); ws.K6 = n(sa.multi); ws.L6 = n(sa.soloMulti);
      ws.J7 = s("Sequence basic ₹: 2 or more operators (K7, shared) / 1 operator (L7)"); ws.K7 = n(sa.sequence); ws.L7 = n(sa.soloSequence);
      ws.J8 = s("C Pallu + Fixed salary ₹ (K8) for the shift, Multi and Sequence alike (shared, no bonus)"); ws.K8 = n(sa.cFixed);
      ws.J9 = s("Step from (stitches)"); ws.K9 = s("Multi extra ₹"); ws.L9 = s("Sequence extra ₹");
      sa.steps.forEach((st, i) => { const row = SA_STEP1 + i; ws["J" + row] = n(st.from); ws["K" + row] = n(st.multi); ws["L" + row] = n(st.sequence); });
      const lastSA = Math.max(ops.length, state.staff.supervisors.length, state.staff.designers.length) + 1;
      ws["!ref"] = `A1:L${Math.max(lastSA, SA_STEP1 + sa.steps.length - 1)}`;
      ws["!cols"] = [18, 12, 3, 18, 12, 3, 18, 12, 3, 40, 14, 16].map((w) => ({ wch: w }));
      return { ws, ends: { ops: Math.max(2, ops.length + 1), sup: Math.max(2, state.staff.supervisors.length + 1), des: Math.max(2, state.staff.designers.length + 1) } };
    }
    ws.J1 = s(`Bonus rates for ${MONTHS[m - 1]} ${y}`);
    ws.J2 = s("Fix day wage (1 operator)"); ws.K2 = n(rates.fixWage);
    ws.L2 = s("Fix top-up: ₹ (M2) per stitches (N2) above range start"); ws.M2 = n(rates.fixTopRupees); ws.N2 = n(rates.fixTopPer);
    ws.J3 = s("Stitch mode: ₹ (K3) per stitches (L3)"); ws.K3 = n(rates.stitchRupees); ws.L3 = n(rates.stitchPer);
    ["Stitches from", "Stitch mode extra", "Fix 1 operator bonus", "Fix 1 operator total", "Fix 2+ operators (shared)"].forEach((h, i) => (ws[String.fromCharCode(74 + i) + "4"] = s(h)));
    rates.ranges.forEach((r, i) => {
      const row = RATE_ROW1 + i;
      ws["J" + row] = n(r.from); ws["K" + row] = n(r.stitchExtra); ws["L" + row] = n(r.fixBonus);
      ws["M" + row] = { t: "n", v: rates.fixWage + r.fixBonus, f: `$K$2+L${row}` };
      ws["N" + row] = n(r.shared);
    });
    // M-10 … M-14 (bonus only; owner, 28 Nov 2026)
    const sp = rates.special, lay = specialLayout(sp.m10.steps.length, sp.m14.steps.length);
    ws.P1 = s(`M-10 to M-14 bonus rates for ${MONTHS[m - 1]} ${y} (bonus only, no day rate)`);
    ws.P2 = s("M-10 Stitch, 1 operator only: ₹ (Q2) per stitches (R2), rounded"); ws.Q2 = n(sp.m10.stitchRupees); ws.R2 = n(sp.m10.stitchPer);
    ws.P3 = s("M-10 Fixed below the first step: ₹ (Q3)"); ws.Q3 = n(sp.m10.minimum);
    ws.P4 = s("M-10 Fixed above the step start: ₹ (Q4) per stitches (R4)"); ws.Q4 = n(sp.m10.topRupees); ws.R4 = n(sp.m10.topPer);
    ws.P6 = s("M-10 Fixed step from (stitches)"); ws.Q6 = s("Amount at the step start (₹, shared, rounded)");
    sp.m10.steps.forEach((st, i) => { ws["P" + (SP_STEP1 + i)] = n(st.from); ws["Q" + (SP_STEP1 + i)] = n(st.amount); });
    // M-14 Stitch rate (owner, 5 Dec 2026), columns T–V. M-14 Fixed is in the M-11 to M-13 rows below (owner, 6 Dec 2026).
    ws.T1 = s("M-14 bonus rates (Stitch; Fixed is in the M-11 to M-14 rows)");
    ws.T2 = s("M-14 Stitch (shared, rounded): ₹ (U2) per full stitches (V2)"); ws.U2 = n(sp.m14.stitchRupees); ws.V2 = n(sp.m14.stitchPer);
    ws.T3 = s("M-14 Stitch up to stitches (V3) pays ₹ (U3)"); ws.U3 = n(sp.m14.stitchMinimum); ws.V3 = n(sp.m14.stitchAbove);
    ws.T4 = s("M-14 Stitch above V3: extra ₹ (U4) per full stitches (V2) above V3"); ws.U4 = n(sp.m14.stitchAboveRupees);
    ws["P" + lay.flatHead] = s(`M-11 to M-13 and M-14 Fixed above the limit: ₹ (Q${lay.flatHead}) per stitches (R${lay.flatHead})`);
    ws["Q" + lay.flatHead] = n(sp.flat.rupees); ws["R" + lay.flatHead] = n(sp.flat.per);
    ws["P" + (lay.flatHead + 1)] = s("Machine"); ws["Q" + (lay.flatHead + 1)] = s("Base amount (₹ a shift, shared, rounded)"); ws["R" + (lay.flatHead + 1)] = s("Extra above (stitches)");
    Engine.FLAT_RULE_MACHINES.forEach((k) => { const r = lay.rows[k]; ws["P" + r] = s(k === 14 ? "M-14 Fixed" : `M-${k}`); ws["Q" + r] = n(sp.flat.machines[k].base); ws["R" + r] = n(sp.flat.machines[k].threshold); });
    const last = Math.max(ops.length, state.staff.supervisors.length, state.staff.designers.length) + 1;
    ws["!ref"] = `A1:V${Math.max(last, RATE_ROW1 + rates.ranges.length - 1, lay.flatRow1 + Engine.FLAT_RULE_MACHINES.length - 1)}`;
    ws["!cols"] = [18, 12, 3, 18, 12, 3, 18, 12, 3, 22, 16, 18, 18, 22, 3, 34, 16, 14, 3, 34, 16, 14].map((w) => ({ wch: w }));
    return { ws, ends: { ops: Math.max(2, ops.length + 1), sup: Math.max(2, state.staff.supervisors.length + 1), des: Math.max(2, state.staff.designers.length + 1) } };
  }

  /** "Salary - Supervisor" / "Salary - Designer": monthly salary × days worked ÷ days in month. */
  function staffSheet(state, group, y, m, ends) {
    const ws = {};
    const { rows, daysInMonth: dim } = Store.staffSalary(state, group, y, m);
    const sup = group === "supervisors";
    const title = sup ? "SALARY - SUPERVISOR" : "SALARY - DESIGNER";
    ws.A1 = { t: "s", v: title };
    ws.A3 = { t: "s", v: "Month" }; ws.B3 = { t: "n", v: m }; ws.C3 = { t: "s", v: "Year" }; ws.D3 = { t: "n", v: y };
    ws.E3 = { t: "s", v: "Total Days in Month" }; ws.F3 = { t: "n", v: dim };
    ws.G3 = { t: "s", v: "Paid Holidays" }; ws.H3 = { t: "n", v: Store.holidaysIn(state, y, m).length }; // added to days worked (if > 0)
    const head = sup
      ? ["Sr. No.", "Supervisor Name", "Base Salary", "Per Day Salary (Base ÷ days in month)", "Days Worked", "Total Days in Month", "Actual Salary", "Extra Pay", "Total Payable", "Reason for Extra Pay"]
      : ["Sr. No.", "Designer Name", "Total Days in Month", "Days Worked", "Monthly Base Salary", "Pro-Rated Salary", "Extra Pay", "Total Payable", "Reason for Extra Pay"];
    const [exCol, totCol, noteCol] = sup ? ["H", "I", "J"] : ["G", "H", "I"];
    head.forEach((h, i) => (ws[String.fromCharCode(65 + i) + "5"] = { t: "s", v: h }));
    const look = sup ? `${MS}$D$2:$E$${ends.sup}` : `${MS}$G$2:$H$${ends.des}`;
    rows.forEach((r, i) => {
      const row = 6 + i;
      ws["A" + row] = { t: "n", v: i + 1 };
      ws["B" + row] = { t: "s", v: r.name };
      const days = r.daysWorked === null ? null : { t: "n", v: r.daysWorked };
      const pay = r.daysWorked === null ? { t: "s", v: "" } : { t: "n", v: r.pay };
      if (sup) {
        ws["C" + row] = { t: "n", v: r.salary, f: `IFERROR(VLOOKUP(B${row},${look},2,FALSE),0)` };
        ws["D" + row] = { t: "n", v: Math.round((r.salary / dim) * 100) / 100, f: `ROUND(C${row}/F${row},2)` };
        if (days) ws["E" + row] = days;
        ws["F" + row] = { t: "n", v: dim, f: "$F$3" };
        ws["G" + row] = { ...pay, f: `IF(E${row}="","",ROUND(C${row}*IF(E${row}>0,MIN(F${row},E${row}+$H$3),0)/F${row},0))` };
      } else {
        ws["C" + row] = { t: "n", v: dim, f: "$F$3" };
        if (days) ws["D" + row] = days;
        ws["E" + row] = { t: "n", v: r.salary, f: `IFERROR(VLOOKUP(B${row},${look},2,FALSE),0)` };
        ws["F" + row] = { ...pay, f: `IF(D${row}="","",ROUND(E${row}*IF(D${row}>0,MIN(C${row},D${row}+$H$3),0)/C${row},0))` };
      }
      const pc = sup ? "G" : "F";
      ws[exCol + row] = { t: "n", v: r.extra };
      ws[totCol + row] = { t: "n", v: r.total, f: `IF(${pc}${row}="",0,${pc}${row})+${exCol}${row}` };
      const exNote = [(r.extraFull && r.extra !== r.extraFull ? `Extra ₹${r.extraFull} a month × ${r.extraDays}/${r.daysInMonth} days` : ""), r.extraNote || ""].filter(Boolean).join(" · ");
      if (exNote) ws[noteCol + row] = { t: "s", v: exNote };
    });
    const last = 5 + rows.length, tot = last + 1, payCol = sup ? "G" : "F";
    ws["B" + tot] = { t: "s", v: "TOTAL" };
    for (const [c, key] of [[payCol, "pay"], [exCol, "extra"], [totCol, "total"]]) {
      ws[c + tot] = { t: "n", v: rows.reduce((s, r) => s + r[key], 0), f: rows.length ? `SUM(${c}6:${c}${last})` : "0" };
    }
    ws["!ref"] = `A1:${noteCol}${tot}`;
    ws["!cols"] = (sup ? [6, 20, 12, 18, 12, 12, 14, 11, 14, 26] : [6, 20, 12, 12, 14, 14, 11, 14, 26]).map((w) => ({ wch: w }));
    return ws;
  }

  function machineSheet(state, machine, y, m) {
    const XLSX = root.XLSX;
    const ws = {};
    const put = (addr, cell) => { if (cell) ws[addr] = cell; };
    const col = (c) => XLSX.utils.encode_col(c);

    put("A1", { t: "s", v: `DAY M-${machine}` });
    put(col(NIGHT) + "1", { t: "s", v: `NIGHT M-${machine}` });
    const head = Engine.hasMode(machine) ? HEAD : HEAD.map((h) => (h === "Fixed/Stitch" ? "Fixed/Stitch (not used)" : h));
    head.forEach((h, i) => {
      put(col(i) + "2", { t: "s", v: h });
      put(col(NIGHT + i) + "2", { t: "s", v: h });
    });

    const { rows } = Store.machineSheet(state, machine, y, m);
    const rates = Store.ratesFor(state, y, m, machine), own = !!Store.ownRates(state, machine, Store.ym(y, m));
    rows.forEach((row, idx) => {
      const r = idx + 3;
      for (const [shift, base] of [["Day", 0], ["Night", NIGHT]]) {
        put(col(base) + r, { t: "n", v: serial(row.date), z: "d-mmm-yy" });
        const half = row[shift];
        const e = half ? half.entry : null;
        if (e) {
          const val = (f) => f === "mode" ? (Engine.hasMode(machine) ? Engine.normMode(e.mode) || null : null)
            : f === "pallu" ? Engine.normPallu(e.pallu) || null : f === "seq" ? Engine.normSeq(e.seq) || null
            : /^op\d$/.test(f) ? e.ops[Number(f.slice(2)) - 1] : e[f];
          FIELDS.forEach((f, i) => put(col(base + 1 + i) + r, cellVal(val(f))));
          put(col(base + NOTES_I) + r, cellVal(e.notes));
        }
        const b = half && half.calc.bonus != null ? half.calc.bonus : "";
        const f = bonusFormula(machine, r, shift, rates, own);
        ws[col(base + BONUS_I) + r] = b === "" ? { t: "s", v: "", f } : { t: "n", v: b, f };
      }
    });

    const last = rows.length + 2;
    const end = col(NIGHT + HEAD.length - 1); // AC
    ws["!ref"] = `A1:${end}${last}`;
    ws["!merges"] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: HEAD.length - 1 } }, { s: { r: 0, c: NIGHT }, e: { r: 0, c: NIGHT + HEAD.length - 1 } }];
    const widths = SA ? [10, 6, 6, 11, 13, 7, 11, 10, 11, 11, 13, 13, 13, 13, 9, 22] : [10, 6, 6, 11, 13, 7, 11, 11, 13, 13, 13, 13, 9, 22];
    ws["!cols"] = [...widths, 3, ...widths].map((w) => ({ wch: w }));
    return ws;
  }

  /** Columns of _DaysHelper: the Salary - Operator rows (same order), then markers such as BANDH. */
  function helperNames(state, y, m) {
    const sal = Store.salary(state, y, m).rows.map((r) => r.operator);
    const extra = Store.dashboard(state, y, m, {}).rows.map((r) => r.operator).filter((o) => !sal.includes(o));
    return sal.concat(extra);
  }

  function dashboardSheet(state, y, m) {
    const XLSX = root.XLSX;
    const ws = {};
    const col = (c) => XLSX.utils.encode_col(c);
    const machines = Store.machinesIn(state, y, m);
    const { rows } = Store.dashboard(state, y, m, {});
    const lastRow = Store.daysInMonth(y, m) + 2;
    const helper = helperNames(state, y, m);

    ws.A1 = { t: "s", v: "MONTHLY DASHBOARD" };
    ws.A2 = { t: "s", v: "Period:" };
    ws.B2 = { t: "s", v: `${MONTHS[m - 1]} ${y}` };
    ws.A4 = { t: "s", v: "Operator" };
    const merges = [XLSX.utils.decode_range("A4:A5")];
    machines.forEach((k, i) => {
      const c = 1 + i * 2;
      ws[col(c) + "4"] = { t: "s", v: `M-${k}` };
      ws[col(c) + "5"] = { t: "s", v: "Days" };
      ws[col(c + 1) + "5"] = { t: "s", v: "Bonus" };
      merges.push({ s: { r: 3, c }, e: { r: 3, c: c + 1 } });
    });
    const tc = 1 + machines.length * 2; // TOTAL columns
    ws[col(tc) + "4"] = { t: "s", v: "TOTAL" };
    ws[col(tc) + "5"] = { t: "s", v: "Days Worked" };
    ws[col(tc + 1) + "5"] = { t: "s", v: "Bonus" };
    merges.push({ s: { r: 3, c: tc }, e: { r: 3, c: tc + 1 } });

    rows.forEach((op, i) => {
      const r = 6 + i;
      ws["A" + r] = { t: "s", v: op.operator };
      const dayCells = [], bonCells = [];
      machines.forEach((k, j) => {
        const c = 1 + j * 2;
        const sh = `'M-${k}'!`;
        const rng = (a) => `${sh}$${a}$3:$${a}$${lastRow}`;
        ws[col(c) + r] = { t: "n", v: op.per[k].days, f: `COUNTIF(${sh}$${DAY_OPS[0]}$3:$${DAY_OPS[3]}$${lastRow},$A${r})+COUNTIF(${sh}$${NIGHT_OPS[0]}$3:$${NIGHT_OPS[3]}$${lastRow},$A${r})` };
        ws[col(c + 1) + r] = {
          t: "n", v: op.per[k].bonus,
          f: DAY_OPS.map((a) => `SUMIF(${rng(a)},$A${r},${rng(DAY_BONUS)})`).concat(NIGHT_OPS.map((a) => `SUMIF(${rng(a)},$A${r},${rng(NIGHT_BONUS)})`)).join("+"),
        };
        dayCells.push(col(c) + r);
        bonCells.push(col(c + 1) + r);
      });
      // Days Worked = different dates (a date on two machines, or Day + Night, counts once) — owner 22 Nov 2026.
      const hc = col(1 + helper.indexOf(op.operator));
      ws[col(tc) + r] = { t: "n", v: op.presentDays, f: `SUM('_DaysHelper'!${hc}3:${hc}${lastRow})` };
      ws[col(tc + 1) + r] = { t: "n", v: op.bonus, f: bonCells.join("+") };
    });

    const end = 5 + rows.length;
    ws["!ref"] = `A1:${col(tc + 1)}${Math.max(end, 5)}`;
    ws["!merges"] = merges;
    ws["!cols"] = [{ wch: 16 }, ...machines.flatMap(() => [{ wch: 6 }, { wch: 8 }]), { wch: 11 }, { wch: 10 }];
    ws["!autofilter"] = { ref: `A5:${col(tc + 1)}${Math.max(end, 5)}` };
    return ws;
  }

  /**
   * Hidden "_DaysHelper": one column per operator, one row per date (rows 3+ like the machine sheets).
   * A cell is 1 when the operator is on any machine that date (Day or Night), else 0.
   */
  function daysHelperSheet(state, y, m, machines = Store.machinesIn(state, y, m)) {
    const XLSX = root.XLSX;
    const col = (c) => XLSX.utils.encode_col(c);
    const ws = {};
    const rows = helperNames(state, y, m).map((operator) => ({ operator }));
    const n = Store.daysInMonth(y, m);
    ws.A1 = { t: "s", v: "Row" };
    rows.forEach((op, i) => {
      const c = col(1 + i);
      ws[c + "1"] = { t: "s", v: op.operator };
      for (let r = 3; r <= n + 2; r++) {
        const parts = machines.flatMap((k) => [`COUNTIF('M-${k}'!$${DAY_OPS[0]}${r}:$${DAY_OPS[3]}${r},${c}$1)`, `COUNTIF('M-${k}'!$${NIGHT_OPS[0]}${r}:$${NIGHT_OPS[3]}${r},${c}$1)`]);
        const present = state.entries.some((e) => machines.includes(e.machine) && e.date === Store.isoDate(y, m, r - 2) && e.ops.includes(op.operator));
        ws[c + r] = { t: "n", v: present ? 1 : 0, f: `IF((${parts.join("+")})>0,1,0)` };
      }
    });
    for (let r = 3; r <= n + 2; r++) ws["A" + r] = { t: "n", v: r - 2 };
    ws["!ref"] = `A1:${col(Math.max(1, rows.length))}${n + 2}`;
    return ws;
  }

  /**
   * Hidden "_RateDaysHelper": like _DaysHelper but only the day rate machines (M-1 … M-9 and added ones like them) — the dates that earn the day rate
   * (M-10 … M-14 pay bonus only, owner 28 Nov 2026).
   */
  const rateMachines = (state, y, m) => Store.machinesIn(state, y, m).filter(Engine.paysDayRate);
  function rateDaysHelperSheet(state, y, m) {
    return daysHelperSheet(state, y, m, rateMachines(state, y, m));
  }

  /**
   * Hidden "_FixHelper": same shape as _DaysHelper. A cell is 1 when, on that date, the operator worked a Fix shift
   * alone (1 operator, stitches entered). That shift pays ₹650 + range bonus instead of the day's base pay.
   */
  function fixHelperSheet(state, y, m) {
    const XLSX = root.XLSX;
    const col = (c) => XLSX.utils.encode_col(c);
    const ws = {};
    const { rows } = Store.salary(state, y, m);
    const n = Store.daysInMonth(y, m), std = rateMachines(state, y, m);
    const blocks = [["G", "H", "I", "L"], ["V", "W", "X", "AA"]]; // Stitch, Fixed/Stitch, first and last operator column
    ws.A1 = { t: "s", v: "Row" };
    rows.forEach((op, i) => {
      const c = col(1 + i);
      ws[c + "1"] = { t: "s", v: op.operator };
      for (let r = 3; r <= n + 2; r++) {
        if (SA) { ws[c + r] = { t: "n", v: 0 }; continue; } // Firm 2 has no 1-operator Fix day wage
        const parts = std.flatMap((k) => blocks.map(([S, M, A, Z]) =>
          `('M-${k}'!$${M}${r}="Fixed")*ISNUMBER('M-${k}'!$${S}${r})*(COUNTA('M-${k}'!$${A}${r}:$${Z}${r})=1)*COUNTIF('M-${k}'!$${A}${r}:$${Z}${r},${c}$1)`));
        const iso = Store.isoDate(y, m, r - 2);
        const solo = state.entries.some((e) => std.includes(e.machine) && e.date === iso && e.ops.includes(op.operator) && Store.bonus(state, e).soloFix);
        ws[c + r] = { t: "n", v: solo ? 1 : 0, f: `IF((${parts.join("+")})>0,1,0)` };
      }
    });
    for (let r = 3; r <= n + 2; r++) ws["A" + r] = { t: "n", v: r - 2 };
    ws["!ref"] = `A1:${col(Math.max(1, rows.length))}${n + 2}`;
    return ws;
  }

  /**
   * "Advances": upaad given this month (owner, 9 Dec 2026). Top: one row per operator (total payable from the
   * Salary - Operator sheet, advance = SUMIF of the list below, extra from last month, net pay, extra to next month).
   * Below: every advance.
   */
  function advancesSheet(state, y, m) {
    const ws = {};
    const WD = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    const sum = Store.advanceSummary(state, y, m);
    const people = sum.rows.filter((r) => r.advance > 0 || r.carry > 0).sort((a, b) => a.op.localeCompare(b.op));
    const list = Store.advancesIn(state, y, m);
    ws.A1 = { t: "s", v: "ADVANCES (UPAAD)" };
    ws.A2 = { t: "s", v: "Period:" }; ws.B2 = { t: "s", v: `${MONTHS[m - 1]} ${y}` };
    ws.D2 = { t: "s", v: "Cut from this month's pay. What the pay does not cover is cut from next month. 60% or more taken is marked." };
    ws.A4 = { t: "s", v: "Operator" }; ws.B4 = { t: "s", v: "Total Payable" }; ws.C4 = { t: "s", v: "Advance" }; ws.D4 = { t: "s", v: "From Last Month" }; ws.E4 = { t: "s", v: "Net Pay" }; ws.F4 = { t: "s", v: "To Next Month" }; ws.G4 = { t: "s", v: "% Taken" }; ws.H4 = { t: "s", v: "60% Reached" };
    const top = 5, pr = Math.max(people.length, 1);
    const lHead = top + pr + 3, lFirst = lHead + 1, lLast = lHead + Math.max(list.length, 1);
    people.forEach((r, i) => {
      const row = top + i;
      ws["A" + row] = { t: "s", v: r.op };
      ws["B" + row] = { t: "n", v: r.earned };
      ws["C" + row] = { t: "n", f: `SUMIF($B$${lFirst}:$B$${lLast},A${row},$D$${lFirst}:$D$${lLast})`, v: r.advance };
      ws["D" + row] = { t: "n", v: r.carry };
      ws["E" + row] = { t: "n", f: `MAX(0,B${row}-C${row}-D${row})`, v: r.net };
      ws["F" + row] = { t: "n", f: `MAX(0,C${row}+D${row}-B${row})`, v: r.next };
      ws["G" + row] = { t: "n", f: `IF(B${row}>0,(C${row}+D${row})/B${row},1)`, v: r.pct, z: "0%" };
      ws["H" + row] = { t: "s", f: `IF(G${row}>=0.6,"YES","")`, v: r.warn ? "YES" : "" };
    });
    if (!people.length) ws["A" + top] = { t: "s", v: "No advance this month." };
    const tr = top + pr;
    ws["A" + tr] = { t: "s", v: "Total" };
    if (people.length) for (const [c, k] of [["B", "earned"], ["C", "advance"], ["D", "carry"], ["E", "net"], ["F", "next"]]) ws[c + tr] = { t: "n", f: `SUM(${c}${top}:${c}${tr - 1})`, v: people.reduce((s, r) => s + r[k], 0) };
    ws["A" + lHead] = { t: "s", v: "Date" }; ws["B" + lHead] = { t: "s", v: "Operator" }; ws["C" + lHead] = { t: "s", v: "Day" }; ws["D" + lHead] = { t: "s", v: "Amount" }; ws["E" + lHead] = { t: "s", v: "Note" };
    list.forEach((a, i) => {
      const r = lFirst + i, d = Number(a.date.slice(8));
      ws["A" + r] = { t: "s", v: `${String(d).padStart(2, "0")}-${String(m).padStart(2, "0")}-${y}` };
      ws["B" + r] = { t: "s", v: a.op };
      ws["C" + r] = { t: "s", v: WD[new Date(a.date + "T00:00:00").getDay()] };
      ws["D" + r] = { t: "n", v: a.amount };
      ws["E" + r] = { t: "s", v: a.note || "" };
    });
    if (!list.length) ws["A" + lFirst] = { t: "s", v: "No advance this month." };
    ws["!ref"] = `A1:H${lLast}`;
    ws["!cols"] = [{ wch: 14 }, { wch: 16 }, { wch: 12 }, { wch: 16 }, { wch: 30 }, { wch: 14 }, { wch: 10 }, { wch: 12 }];
    return ws;
  }

  /** "Holidays": the paid holidays of the month (owner, 26 Nov 2026). */
  function holidaysSheet(state, y, m) {
    const ws = {};
    const list = Store.holidaysIn(state, y, m);
    const WD = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    ws.A1 = { t: "s", v: "PAID HOLIDAYS" };
    ws.A2 = { t: "s", v: "Period:" }; ws.B2 = { t: "s", v: `${MONTHS[m - 1]} ${y}` };
    ws.A4 = { t: "s", v: "Date" }; ws.B4 = { t: "s", v: "Day" }; ws.C4 = { t: "s", v: "Festival" };
    list.forEach((h, i) => {
      const r = 5 + i, d = Number(h.date.slice(8));
      ws["A" + r] = { t: "s", v: `${String(d).padStart(2, "0")}-${String(m).padStart(2, "0")}-${y}` };
      ws["B" + r] = { t: "s", v: WD[new Date(h.date + "T00:00:00").getDay()] };
      ws["C" + r] = { t: "s", v: h.name };
    });
    if (!list.length) ws.A5 = { t: "s", v: "No paid holidays this month." };
    const tot = 5 + Math.max(list.length, 1) + 1;
    ws["A" + tot] = { t: "s", v: "Total" }; ws["B" + tot] = { t: "n", v: list.length };
    ws["!ref"] = `A1:C${tot}`;
    ws["!cols"] = [{ wch: 12 }, { wch: 12 }, { wch: 28 }];
    return ws;
  }

  /**
   * Hidden "_HolidayHelper": column A = 1 on a paid holiday (rows 3+ = dates, like _DaysHelper). Each operator
   * column (same letters as _DaysHelper) is 1 when that date is a holiday the operator did not work.
   */
  function holidayHelperSheet(state, y, m) {
    const XLSX = root.XLSX;
    const col = (c) => XLSX.utils.encode_col(c);
    const ws = {};
    const { rows } = Store.salary(state, y, m);
    const n = Store.daysInMonth(y, m);
    const hol = new Set(Store.holidaysIn(state, y, m).map((h) => h.date));
    const worked = Store.workedDates(state, y, m);
    ws.A1 = { t: "s", v: "Paid holiday (1 = yes)" };
    for (let r = 3; r <= n + 2; r++) ws["A" + r] = { t: "n", v: hol.has(Store.isoDate(y, m, r - 2)) ? 1 : 0 };
    rows.forEach((op, i) => {
      const c = col(1 + i);
      const mine = worked.get(op.operator) || new Set();
      ws[c + "1"] = { t: "s", v: op.operator };
      for (let r = 3; r <= n + 2; r++) {
        const iso = Store.isoDate(y, m, r - 2);
        ws[c + r] = { t: "n", v: hol.has(iso) && !mine.has(iso) ? 1 : 0, f: `IF($A${r}=1,1-'_DaysHelper'!${c}${r},0)` };
      }
    });
    ws["!ref"] = `A1:${col(Math.max(1, rows.length))}${n + 2}`;
    return ws;
  }

  /** "Salary - Operator": day rate × days + bonus for every operator. */
  function salarySheet(state, y, m, ends) {
    const XLSX = root.XLSX;
    const col = (c) => XLSX.utils.encode_col(c);
    const ws = {};
    const { rows, settings, daysInMonth } = Store.salary(state, y, m);
    const n = daysInMonth;
    const dashRows = Store.dashboard(state, y, m, {}).rows.length;
    const dEnd = 5 + Math.max(1, dashRows);
    const bonusCol = col(2 + Store.machinesIn(state, y, m).length * 2); // Dashboard TOTAL Bonus column
    const perDay = settings.basis === "perDay";

    ws.A1 = { t: "s", v: "SALARY - OPERATOR" };
    ws.A2 = { t: "s", v: "Period:" };
    ws.B2 = { t: "s", v: `${MONTHS[m - 1]} ${y}` };
    ws.A3 = { t: "s", v: "Base pay:" };
    ws.B3 = SA ? { t: "s", v: "Day rate × days present + holiday / leave rate (Multi or Sequence basic salary) × (paid holidays + paid leave)" } : { t: "s", v: perDay ? "By days present: day rate × (days present − 1-operator Fix days + paid holidays + paid leave)" : "Full month: day rate × (days in month − 1-operator Fix days)" };
    ws.A4 = SA ? { t: "s", v: "SA: Days present = dates worked on any machine (Day and Night on the same date = 1 day). Day rate = the Excel 'Additional Salary' ÷ 30. Bonus = all machine bonuses. Paid holidays (Holidays sheet) and paid leave are paid at the holiday / leave rate: the Multi or Sequence 1-operator basic salary (Master Sheet L6 / L7), whichever the operator worked more shifts on this month (tie = Multi; see Notes). Paid leave: E2 days when absent E2 days or less (no absence = E2 extra days), absent more = none." } : { t: "s", v: "Days present = dates on M-1 to M-9. M-10 to M-14 pay bonus only (no day rate); operators with no date on M-1 to M-9 get no paid holidays or paid leave. A 1-operator Fix day pays ₹650 + range bonus (in the Bonus column) instead of that day's rate. Paid holidays (see the Holidays sheet) are paid at the day rate for holidays not worked on any machine. Paid leave: up to E2 absent days a month are paid at the day rate (absent = days in month − dates worked on any machine − paid holidays)." };
    ws.D2 = { t: "s", v: "Paid leave days a month:" };
    ws.E2 = { t: "n", v: perDay ? settings.paidLeave : 0 }; // paid if absent this many days or less, else 0 (owner, 2 Dec 2026); change it here and the sheet recalculates
    const head = ["Sr. No.", "Employee Name", "Total Days in Month", SA ? "Days Present" : `Days Present (${["M-1 to M-9", ...rateMachines(state, y, m).filter((k) => !Engine.BASE_MACHINES.includes(k)).map((k) => `M-${k}`)].join(", ")})`, "1-Operator Fix Days", "Paid Holidays", "Paid Leave", SA ? "Holiday / Leave Rate (₹ per day)" : "Day Rate (₹ per day)", "Base Pay", "Bonus", "Extra Pay", "Total Salary Payable", "Notes"];
    head.forEach((h, i) => (ws[col(i) + "5"] = { t: "s", v: h }));

    rows.forEach((r, i) => {
      const row = 6 + i, hc = col(1 + i);
      ws["A" + row] = { t: "n", v: i + 1 };
      ws["B" + row] = { t: "s", v: r.operator };
      ws["C" + row] = { t: "n", v: n };
      ws["D" + row] = { t: "n", v: r.daysPresent, f: `SUM('_RateDaysHelper'!${hc}3:${hc}${n + 2})` };
      ws["E" + row] = { t: "n", v: r.fixDays, f: `SUM('_FixHelper'!${hc}3:${hc}${n + 2})` };
      ws["F" + row] = { t: "n", v: r.paidHolidays, f: `IF(D${row}>0,SUM('_HolidayHelper'!${hc}3:${hc}${n + 2}),0)` };
      ws["G" + row] = perDay ? { t: "n", v: r.paidLeave, f: `IF(D${row}>0,IF(MAX(0,C${row}-SUM('_DaysHelper'!${hc}3:${hc}${n + 2})-F${row})<=$E$2,$E$2,0),0)` } : { t: "n", v: 0 };
      const dayRate = ends ? `IFERROR(VLOOKUP(B${row},${MS}$A$2:$B$${ends.ops},2,FALSE),${Store.salarySettings(state).base})` : null;
      if (SA) {
        // SA: H = Multi / Sequence basic salary from the Master Sheet; the day rate (usually ₹0) is looked up inside I.
        ws["H" + row] = { t: "n", v: r.leaveRate, f: `${MS}$L$${r.leaveKind === "Sequence" ? 7 : 6}` }; // 1-operator basic
        ws["I" + row] = { t: "n", v: r.basePay, f: `IF(D${row}>0,ROUND(${dayRate || r.base}*(D${row}-E${row})+H${row}*(F${row}+G${row}),0),0)` };
      } else ws["H" + row] = dayRate ? { t: "n", v: r.base, f: dayRate } : { t: "n", v: r.base };
      if (!SA) ws["I" + row] = { t: "n", v: r.basePay, f: perDay ? `IF(D${row}>0,ROUND(H${row}*(D${row}-E${row}+F${row}+G${row}),0),0)` : `IF(D${row}>0,ROUND(H${row}*(C${row}-E${row}),0),0)` };
      ws["J" + row] = { t: "n", v: r.bonus, f: `SUMIF('Dashboard - Operator'!$A$6:$A$${dEnd},B${row},'Dashboard - Operator'!$${bonusCol}$6:$${bonusCol}$${dEnd})` };
      ws["K" + row] = { t: "n", v: r.extra };
      ws["L" + row] = { t: "n", v: r.total, f: `I${row}+J${row}+K${row}` };
      const note = [SA && r.daysPresent ? `${r.leaveKind} rate` : "", (r.extraFull && r.extra !== r.extraFull ? `Extra ₹${r.extraFull} a month × ${r.extraDays}/${r.daysInMonth} days` : ""), r.extraNote || ""].filter(Boolean).join(" · ");
      if (note) ws["M" + row] = { t: "s", v: note };
    });
    const last = 5 + rows.length, tot = last + 1;
    ws["B" + tot] = { t: "s", v: "TOTAL" };
    for (const [c, key] of [["F", "paidHolidays"], ["G", "paidLeave"], ["I", "basePay"], ["J", "bonus"], ["K", "extra"], ["L", "total"]]) {
      ws[c + tot] = { t: "n", v: rows.reduce((s, r) => s + r[key], 0), f: rows.length ? `SUM(${c}6:${c}${last})` : "0" };
    }
    ws["!ref"] = `A1:M${tot}`;
    ws["!cols"] = [6, 18, 10, 10, 11, 10, 10, 11, 11, 10, 10, 14, 26].map((w) => ({ wch: w }));
    ws["!autofilter"] = { ref: `A5:M${Math.max(last, 5)}` };
    return ws;
  }

  /** "New machines": the machines added on screen and how they are paid this month. null when there are none. */
  function newMachinesSheet(state, y, m) {
    const list = Store.machinesIn(state, y, m).map((k) => Store.findMachine(state, k)).filter(Boolean);
    if (!list.length) return null;
    const ws = {}, s = (v) => ({ t: "s", v });
    ws.A1 = s("NEW MACHINES"); ws.A2 = s("Period:"); ws.B2 = s(`${MONTHS[m - 1]} ${y}`);
    ["Machine", "Name", "Works like", "Pay", "Starts", "Stopped after"].forEach((h, i) => (ws[String.fromCharCode(65 + i) + "4"] = s(h)));
    list.forEach((x, i) => {
      const own = !!Store.ownRates(state, x.no, Store.ym(y, m));
      [`M-${x.no}`, x.name || "", `M-${x.like}`, own ? "Its own amounts (inside the Bonus formulas of its sheet)" : `Same as M-${x.like} (Master Sheet)`, Store.monthText(x.from), x.to ? Store.monthText(x.to) : ""]
        .forEach((v, c) => (ws[String.fromCharCode(65 + c) + (5 + i)] = s(v)));
    });
    ws["!ref"] = `A1:F${4 + list.length}`;
    ws["!cols"] = [10, 22, 12, 52, 18, 18].map((w) => ({ wch: w }));
    return ws;
  }

  /** The whole month workbook (all machine sheets, Dashboard, salary sheets, Master Sheet, helpers). */
  function buildWorkbook(state, y, m) {
    const XLSX = root.XLSX;
    if (!XLSX) throw new Error("The Excel library did not load. Check the internet connection and reload the page.");
    const wb = XLSX.utils.book_new();
    for (const k of Store.machinesIn(state, y, m)) XLSX.utils.book_append_sheet(wb, machineSheet(state, k, y, m), `M-${k}`);
    const master = masterSheet(state, y, m);
    // Same order as the original workbook
    XLSX.utils.book_append_sheet(wb, dashboardSheet(state, y, m), "Dashboard - Operator");
    XLSX.utils.book_append_sheet(wb, staffSheet(state, "designers", y, m, master.ends), "Salary - Designer");
    XLSX.utils.book_append_sheet(wb, salarySheet(state, y, m, master.ends), "Salary - Operator");
    XLSX.utils.book_append_sheet(wb, master.ws, "Master Sheet");
    XLSX.utils.book_append_sheet(wb, staffSheet(state, "supervisors", y, m, master.ends), "Salary - Supervisor");
    XLSX.utils.book_append_sheet(wb, daysHelperSheet(state, y, m), "_DaysHelper");
    XLSX.utils.book_append_sheet(wb, rateDaysHelperSheet(state, y, m), "_RateDaysHelper");
    XLSX.utils.book_append_sheet(wb, holidaysSheet(state, y, m), "Holidays");
    XLSX.utils.book_append_sheet(wb, advancesSheet(state, y, m), "Advances");
    XLSX.utils.book_append_sheet(wb, fixHelperSheet(state, y, m), "_FixHelper");
    XLSX.utils.book_append_sheet(wb, holidayHelperSheet(state, y, m), "_HolidayHelper");
    const news = newMachinesSheet(state, y, m);
    if (news) XLSX.utils.book_append_sheet(wb, news, "New machines");
    wb.Workbook = { Sheets: wb.SheetNames.map((nm) => ({ name: nm, Hidden: nm.startsWith("_") ? 1 : 0 })) };
    return wb;
  }

  function exportWorkbook(state, y, m) {
    const wb = buildWorkbook(state, y, m);
    const name = SA ? `EmbOS_SA_${MONTHS[m - 1]}-${y}.xlsx` : `EmbOS_${MONTHS[m - 1]}-${y}.xlsx`;
    root.XLSX.writeFile(wb, name, { compression: true });
    return name;
  }

  /** Months that have at least one shift, oldest first: ["2026-06", …]. */
  function backupMonths(state) {
    const set = new Set();
    for (const e of state.entries || []) if (Engine.MACHINES.includes(e.machine) && /^\d{4}-\d{2}-\d{2}$/.test(e.date || "")) set.add(e.date.slice(0, 7));
    return [...set].sort();
  }
  /** File name inside the backup: "2026/2026-06 June.xlsx". */
  const backupPath = (key) => { const [y, m] = key.split("-").map(Number); return `${y}/${key} ${MONTHS[m - 1]}.xlsx`; };

  /**
   * Excel backup (owner, 28 Nov 2026): one .zip with a folder per year and the full Excel report for every month
   * that has shifts. onProgress(done, total, "June 2026") is called after each month.
   * Returns { bytes (Uint8Array of the .zip), months: ["2026-06", …], files: ["2026/2026-06 June.xlsx", …] }.
   */
  async function buildExcelBackup(state, onProgress) {
    const XLSX = root.XLSX;
    if (!XLSX || !XLSX.CFB) throw new Error("The Excel library did not load. Check the internet connection and reload the page.");
    const months = backupMonths(state);
    if (!months.length) throw new Error("There are no shifts yet, so there is nothing to back up.");
    const CFB = XLSX.CFB, zip = CFB.utils.cfb_new({ root: SA ? "EmbOS SA" : "EmbOS" });
    const files = [];
    for (let i = 0; i < months.length; i++) {
      const [y, m] = months[i].split("-").map(Number);
      const bytes = XLSX.write(buildWorkbook(state, y, m), { type: "array", bookType: "xlsx", compression: true });
      const path = backupPath(months[i]);
      CFB.utils.cfb_add(zip, "/" + path, new Uint8Array(bytes));
      files.push(path);
      if (onProgress) onProgress(i + 1, months.length, `${MONTHS[m - 1]} ${y}`);
      await new Promise((r) => setTimeout(r, 0)); // let the page show the progress
    }
    CFB.utils.cfb_del(zip, "/\u0001Sh33tJ5"); // the library's placeholder entry, not one of our files
    const out = CFB.write(zip, { fileType: "zip", type: "array", compression: false }); // .xlsx files are already compressed
    return { bytes: out instanceof Uint8Array ? out : new Uint8Array(out), months, files };
  }

  root.Exporter = { exportWorkbook, buildWorkbook, buildExcelBackup, backupMonths, backupPath, machineSheet, dashboardSheet, salarySheet, daysHelperSheet, rateDaysHelperSheet, fixHelperSheet, holidayHelperSheet, holidaysSheet, advancesSheet, masterSheet, staffSheet };
})(window);
