# Firm-2 — "SA PRODUCTION" workbook analysis (November 2026)

File checked: `11.SA PRODUCTION NOV26.xlsx` (30 Nov 2026). Every formula cell read and every bonus recalculated.
Nothing in EmbOS was changed for this analysis.

## 1. What is in the file

| Sheet | Visible | What it does |
|---|---|---|
| M-1 … M-5 | yes | 5 machines (Firm-1 has 14). Day block A–P, Night block R–AG, rows 3–33 = day 1–31 |
| Dashboard - Operator | yes | per operator: shifts and bonus per machine, days worked, total |
| Salary - Operator | yes | Days worked + Total salary payable (no supervisor / designer sheets) |
| Master Sheet | yes | Operator name + "Additional Salary" (all empty in Nov) |
| _DaysHelper | hidden | 1 / 0 per operator per date → days worked (**broken, see 4.1**) |

### Machine sheet columns (same on all 5 machines)

| Day | Night | Column | New vs Firm-1? |
|---|---|---|---|
| A | R | Date (formula, row 3 = 1st of month) | same |
| B, C | S, T | P/F, S/F | same |
| D, E, F | U, V, W | P/S Stitch, Running Stitch, D.No | same |
| G | X | Stitch | same |
| **H** | **Y** | **Pallu / C Pallu** — values `Pallu` or `C` | **NEW** |
| I | Z | Fixed / Stitch | same |
| **J** | **AA** | **Multi / Sequence** | **NEW** |
| K–N | AB–AE | Operator 1–4 | same (4 operators) |
| O | AF | Bonus (formula) | — |
| P | AG | Notes | same |

## 2. Bonus rule (one formula, identical in all 310 bonus cells)

`n` = number of names in Operator 1–4 (Excel COUNTA — **BANDH is counted**), minimum 1.
Every result is **rounded to the nearest rupee** (ROUND). Text in Stitch (e.g. `x`) → 0.

| Pallu / C | Fixed / Stitch | Multi / Sequence | Bonus for the shift (then ÷ n, rounded) |
|---|---|---|---|
| **C** (C Pallu) | anything (ignored) | anything (ignored) | **₹2 per 1,000 stitches** |
| **Pallu** | **Stitch** | anything (ignored) | **₹1.50 per 1,000 stitches** |
| **Pallu** | **Fixed** | **Multi** | **₹600** + Multi ladder |
| **Pallu** | **Fixed** | **Sequence** | **₹733** + Sequence ladder |
| Pallu | Fixed | blank | **₹0** |
| blank / other | — | — | **₹0** |

Fixed ladders (added to the base, plus ₹1 per 1,000 stitches above the step start):

| Stitches from | Multi extra | Multi total at step start | Sequence extra | Sequence total at step start |
|---|---|---|---|---|
| below 4,00,000 | 0 (no ₹1/1,000) | ₹600 | 0 (no ₹1/1,000) | ₹733 |
| 4,00,000 | 100 | ₹700 | 150 | ₹883 |
| 5,00,000 | 200 | ₹800 | 300 | ₹1,033 |
| 5,50,000 | 300 | ₹900 | 400 | ₹1,133 |
| 6,00,000 | 400 | ₹1,000 | 500 | ₹1,233 |
| 6,50,000 | 500 | ₹1,100 | 600 | ₹1,333 |

Examples (1 operator): Pallu Stitch 4,00,000 → ₹600 · C Pallu 3,23,991 → ₹648 (÷3 = ₹216 each) ·
Pallu Fixed Multi 5,20,074 → 800 + 20 = ₹820 · Pallu Fixed Sequence 5,20,074 → 1,033 + 20 = ₹1,053.

**Check:** all 270 shift rows in November recalculated with this rule = Excel bonus, **0 differences**.

## 3. Salary rule

- **Days Worked** = number of dates the operator appears on any machine (from `_DaysHelper`).
- **Total Salary Payable** = ROUND( Additional Salary ÷ **30** × Days Worked + all bonuses ).
  - "Additional Salary" = Master Sheet column B. **Empty for everyone in November**, so pay = **bonus only**.
  - Divides by a fixed 30, not by days in the month.
  - The formula also looks up a 4th Master Sheet column that does not exist (always 0) — dead code.
- No day rate (Firm-1 has ₹650/day), no paid holidays, no paid leave, no supervisors / designers.
- November totals: bonus ₹1,58,281 = total salary payable ₹1,58,281 (7 working operators).

## 4. Problems found in the Excel

1. **Days Worked is wrong for 6 of 7 operators.** The `_DaysHelper` formulas were dragged sideways, so each
   column looks at the wrong cells (ARUN looks at `K:N` ✓, SANJAY at `L:O`, RINKU at `M:P` …).

   | Operator | Excel Days Worked | Real days |
   |---|---|---|
   | ARUN | 21 | 21 ✓ |
   | SANJAY | 8 | **19** |
   | RAJESH | 0 | **22** |
   | TRILOCHAN | 0 | **22** |
   | KARTIK | 0 | **21** |
   | KABI | 0 | **21** |

   No money is lost **now** only because Additional Salary is empty. The moment a salary is typed there,
   these operators would be paid for 0 or too few days.
2. **BANDH is in the operator list** (Master Sheet) and COUNTA counts it when sharing. In November BANDH never
   shares a shift with a real operator, so no money changed — but the rule is wrong (BANDH = machine closed).
3. **Fixed with Multi/Sequence left blank pays ₹0** (no warning). Same for Pallu/C left blank.
4. **C Pallu ignores Fixed**: 2 shifts are `C + Fixed` and are paid ₹2/1,000 like Stitch. Intended?
5. **Multi ladder 5L step jumps only ₹1** (4,99,999 → ₹799, 5,00,000 → ₹800); the other steps jump ₹51.
   Same pattern as Firm-1's M-10. Sequence does not have this.
6. **Diwali 8–12 Nov**: note "HOLIDAY DIWALI" on every machine; not paid (there is no holiday rule).
7. Salary divides by a fixed 30 (wrong for 28/29/31-day months once Additional Salary is used).

## 5. November data facts

- 270 filled shift rows: 209 production shifts, 50 Diwali note rows, 11 BANDH-only rows.
- Working dates: 1–7 and 13–27 Nov (22 days).
- Combinations used: Pallu+Fixed+Multi 150 · C+Stitch 34 · Pallu+Stitch 23 · C+Fixed 2. **Sequence never used.**
- Operators per shift: 1 → 168, 2 → 18, 3 → 34. Stitches 68,092 – 6,17,368 (none ≥ 6.5L; 49 below 4L).
- Operators: ARUN, SANJAY, RAJESH, TRILOCHAN, KARTIK, KABI (+ RINKU, ANIL, KRISHANA, LALAN listed, no shifts).
- Notes: "pogramm change", "t.p", "MACHINE PROBLEM" — notes only, no effect on pay.

## 6. How Firm-2 differs from Firm-1 (ST PRODUCTION)

| | Firm-1 (ST) | Firm-2 (SA) |
|---|---|---|
| Machines | 14 (M-1…9 std, M-10 ladder, M-11…14 flat) | 5, all the same rule |
| Extra fields | — | Pallu / C Pallu, Multi / Sequence |
| Stitch mode | range extra + ₹1/1,000, **each operator full amount** | ₹1.50 (Pallu) or ₹2 (C) per 1,000, **shared** |
| Fixed | 1 op: ₹650 + range bonus; 2+: shared amount | ₹600 (Multi) / ₹733 (Sequence) + ladder, **shared** |
| Rounding | M-1…9 paise dropped, M-10…14 rounded | rounded everywhere |
| Base pay | ₹650 day rate (M-1…9), holidays, 1 paid leave | Additional Salary ÷ 30 × days (empty now) |
| Staff | supervisors, designers | none |

## 7. What EmbOS needs for Firm-2 (not built)

1. Firm switcher: each record labelled Firm-1 / Firm-2; operators, rates and data kept per firm.
2. Firm-2 machine list M-1…M-5 with the two new fields on the entry form, sheet and import.
3. Firm-2 bonus engine (table above) with editable rates by month, BANDH excluded from sharing.
4. Firm-2 salary: Additional Salary per operator ÷ days (30 or days in month — owner to decide) × real days + bonus.
5. Import / export for the SA layout (different columns from ST).

## 8. Questions for the owner

1. Additional Salary: is there a monthly salary for Firm-2 operators? Divide by 30 or by days in the month?
2. C Pallu + Fixed: pay ₹2/1,000 (as now) or use the Fixed ladder?
3. Fixed with Multi/Sequence blank: block saving (recommended) or pay ₹0?
4. Multi 5L step (₹800, +₹1 only): correct, or should it be ₹850?
5. Diwali / holidays and leave: any paid days for Firm-2?
6. Shared operators between firms? (Same owner — answered A.)
