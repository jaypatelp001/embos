# EmbOS — test report (M-1 to M-9)

Date: 21 Nov 2026, updated 22 Nov 2026 · Rule tested: owner's bonus rule (no Fix bonus below 4,00,000, paise dropped; **Stitch mode now uses the Excel range extra**)

**Result: 629 / 629 checks pass**, plus the June checks (540 / 540 rows, 225 / 225 dashboard cells, and all 40 June Stitch rows equal the Excel sheet's own values) and a test of the real form in the browser.

> **22 Nov 2026 change — Stitch mode:** range extra + ₹1 per 1,000 stitches, the same as the Excel sheet
> (below 4,00,000 +₹0 · 4,00,000 +₹100 · 5,00,000 +₹200 · 5,50,000 +₹300 · 6,00,000 +₹400 · 6,50,000+ +₹500).
> Still not shared. Fix mode is unchanged. June 2026 bonus: ₹4,46,402 → **₹4,56,402**; salary payable ₹7,52,552 → **₹7,62,552**.
> Sections 9 and the browser rows in 10–12 were run before this change; their Stitch amounts are the old ones.

> **22 Nov 2026 change — up to 4 operators per shift.** The form has Operator 1–4. Each machine sheet block now has
> 14 columns: Day A–N (Operators I–L, Bonus M, Notes N), Night P–AC (Operators X–AA, Bonus AB, Notes AC).
> The Excel Bonus formula counts 4 boxes (COUNTA(I:L) / COUNTA(X:AA)); the Dashboard COUNTIF/SUMIF and _DaysHelper formulas
> read the new columns. Fix is shared by up to 4 (₹1,100 ÷ 4 = ₹275); Stitch is still not shared. See section 13.
> Also fixed: D.No typed in the form was not being saved (it is now).

> **22 Nov 2026 change — Fix with 1 operator.** One operator alone on a Fix shift gets ₹650 day wage + range bonus
> (650 / 750 / 850 / 950 / 1,050 / 1,150 / 1,250 from 0 / 4L / 5L / 5.5L / 6L / 6.5L / 7L), and that date's share of the base
> salary is not paid. With 2–4 operators the old amount is shared, as in the original sheet (e.g. BHABULI + PRAKASH, 5,20,432 → ₹800 ÷ 2).
> New "1-Operator Fix Days" column on the Salary sheet, fed by a hidden "_FixHelper" sheet. See section 14.
> June 2026: bonus ₹4,86,502, base pay ₹1,300, salary payable **₹4,87,802** (TUNA ₹29,800).
> **The numbers in sections 6–12 below were recorded before this change;** current values are in `tests/all-cases.last-run.txt`.
One bug was found in the Excel export and fixed (see "Found and fixed").

Every case was checked three ways:
1. **App**: the amount the app shows and saves.
2. **Excel**: the formula written into the exported file, recalculated the way Excel does it, on a Day row and a Night row.
3. **Whole month**: machine sheet, dashboard, filters, edit, delete, and the exported workbook recalculated cell by cell.

---

## The rule

| Mode | Bonus | Shared? |
|---|---|---|
| **Stitch** | Range extra (₹0 below 4,00,000, then ₹100/200/300/400/500) + ₹1 for every full 1,000 stitches | No. Every operator gets the full amount |
| **Fix, 1 operator** | ₹650 day wage + range bonus (replaces that day's base pay) | — |
| **Fix, 2–4 operators** | Fixed amount for the stitch range. **No bonus below 4,00,000** | Yes. Amount ÷ operators, **paise dropped** |
| **Machine off (x) / no stitches** | No bonus, operator counted present | — |

## 1. Stitch mode: every range with 1, 2, 3 and 4 operators (24 cases, all pass)

Stitch is not shared, so every operator gets the same amount whether there are 1, 2, 3 or 4.

| Stitches | Each operator |
|---|---|
| 3,50,500 | ₹350 |
| 4,22,019 | ₹522 |
| 5,20,432 | ₹720 |
| 5,75,999 | ₹875 |
| 6,25,000 | ₹1,025 |
| 7,10,999 | ₹1,210 |

## 2. Fix mode: every range with 1, 2, 3 and 4 operators (24 cases, all pass)

| Stitches | 1 operator (₹650 + bonus) | Shared amount | 2 (each) | 3 (each) | 4 (each) |
|---|---|---|---|---|---|
| 3,50,500 | ₹650 | no bonus | ₹0 | ₹0 | ₹0 |
| 4,22,019 | ₹750 | ₹700 | ₹350 | ₹233 | ₹175 |
| 5,20,432 | ₹850 | ₹800 | ₹400 | ₹266 | ₹200 |
| 5,75,999 | ₹950 | ₹900 | ₹450 | ₹300 | ₹225 |
| 6,25,000 | ₹1,050 | ₹1,000 | ₹500 | ₹333 | ₹250 |
| 6,80,000 | ₹1,150 | ₹1,100 | ₹550 | ₹366 | ₹275 |
| 7,10,999 | ₹1,250 | ₹1,100 | ₹550 | ₹366 | ₹275 |

## 3. Fix mode: range edges, 1 and 2 operators (30 cases, all pass)

| Stitches | 1 operator | 2 operators (each) |
|---|---|---|
| 0 / 10,000 / 3,99,999 | ₹650 | ₹0 |
| 4,00,000 / 4,99,999 | ₹750 | ₹350 |
| 5,00,000 / 5,49,999 | ₹850 | ₹400 |
| 5,50,000 / 5,99,999 | ₹950 | ₹450 |
| 6,00,000 / 6,49,999 | ₹1,050 | ₹500 |
| 6,50,000 / 6,99,999 | ₹1,150 | ₹550 |
| 7,00,000 / 12,00,000 | ₹1,250 | ₹550 |

## 4. Stitch mode: range and thousands edges (15 cases, all pass)

| Stitches | Bonus | | Stitches | Bonus |
|---|---|---|---|---|
| 0 / 999 | ₹0 | | 5,50,000 | ₹850 |
| 1,000 / 1,999 | ₹1 | | 5,99,999 | ₹899 |
| 3,99,999 | ₹399 | | 6,00,000 | ₹1,000 |
| 4,00,000 | ₹500 | | 6,49,999 | ₹1,049 |
| 4,99,999 | ₹599 | | 6,50,000 | ₹1,150 |
| 5,00,000 | ₹700 | | 12,00,000 | ₹1,700 |
| 5,49,999 | ₹749 | | | |

The part left after the last full 1,000 is dropped: 1,999 stitches → ₹1.

## 5. Special rows (all pass)

| Case | Result |
|---|---|
| Machine off (x), with Fix, Stitch or no mode | Present, no bonus |
| No stitches entered | Present, no bonus |
| Stitches entered but Fix/Stitch not chosen | No bonus. The form asks "Choose Fixed or Stitch." |
| No operator | The form blocks the save: "Enter at least Operator 1." |
| Mode written as "fixed" or "STITCH" | Works the same |
| Empty operator boxes | Not counted when sharing a Fix amount |

## 6. Real June examples (all pass)

| Row | Bonus |
|---|---|
| TUNA, Fix, 4,60,053 | ₹700 |
| KALU, Stitch, 4,22,019 | ₹522 (same as Excel) |
| DEVA (your test entry), Fix, 5,20,432 | ₹800 |
| Fix 3,89,000, 2 operators | ₹0 (below 4,00,000) |
| Stitch 3,89,000 | ₹389 (below 4,00,000: ₹1 per 1,000, no range extra) |

## 7. Whole month with several operators (all pass)

Made-up month, February 2030:

| Machine | Date | Shift | Stitches | Mode | Operators | Each gets |
|---|---|---|---|---|---|---|
| M-1 | 1 | Day | 4,60,053 | Fix | RAMU | ₹700 |
| M-1 | 1 | Night | 5,20,432 | Fix | RAMU, SHYAM | ₹400 |
| M-2 | 1 | Day | 4,22,019 | Stitch | SHYAM, MOHAN | ₹522 |
| M-2 | 2 | Day | 6,80,000 | Fix | RAMU, SHYAM, MOHAN | ₹366 |
| M-3 | 2 | Night | 3,50,500 | Stitch | MOHAN, RAMU, SHYAM | ₹350 |
| M-9 | 28 | Day | x | — | RAMU | present |
| M-9 | 28 | Night | blank | — | MOHAN | present |
| M-1 | 1 **March** | Day | 5,00,000 | Fix | RAMU | must not count in Feb |

| Operator | Shifts | Days present | Bonus |
|---|---|---|---|
| RAMU | 5 | 3 | ₹1,816 |
| SHYAM | 4 | 2 | ₹1,638 |
| MOHAN | 4 | 3 | ₹1,238 |
| **Total** | | | **₹4,692** |

The per-machine split, the M-1 sheet totals (Day ₹700, Night ₹400), the 28 rows for February and the March row being left out were all checked.

**Filters:**

| Filter | Total |
|---|---|
| RAMU | ₹1,816 |
| M-2 | ₹2,142 |
| Night | ₹1,850 |
| Stitch | ₹2,094 |
| Fix | ₹2,598 |
| 2 Feb only | ₹2,148 |
| SHYAM on M-2 | ₹888 |

Stitch plus Fix equals the total.

**Edit, delete and clash:**
- Changing M-1, 1 Feb, Day to 6,10,000 → RAMU +₹300, and no duplicate row is created.
- Deleting M-2, 1 Feb, Day → SHYAM and MOHAN each −₹522.
- Booking the same operator on two machines in the same shift shows a warning.

## 8. Exported Excel recalculated cell by cell (all pass)

| Data | Bonus cells | Dashboard formula cells | Mismatches |
|---|---|---|---|
| Feb 2030 test month | 504 | 60 | 0 |
| June 2026 real data | 540 | 500 | 0 |

## 9. Real form in the browser (all pass)

Seven entries were typed through the New entry form. Your data was backed up first and restored afterwards. These were run before the Fix change, and the live bonus for the new rule was checked again afterwards:

| Entry | Live bonus |
|---|---|
| Fix 3,89,000, 2 ops | ₹0, "below 4,00,000: no Fix bonus" |
| Fix 5,20,432, 3 ops | ₹266 each, "paise dropped" |
| Stitch 3,89,000 | ₹389 |

The Fix range guide on screen now reads "Below 4,00,000 → No bonus".

---

## 10. Salary - Operator (all pass)

Base salary ₹19,500, test month February 2030 (28 days):

| Operator | Days present | Base pay | Bonus | Total payable |
|---|---|---|---|---|
| RAMU | 3 (Day + Night on 1 Feb = 1 day) | ₹19,500 | ₹1,816 | ₹21,316 |
| SHYAM | 2 | ₹19,500 | ₹1,638 | ₹21,138 |
| MOHAN | 3 (blank-stitch day counts) | ₹19,500 | ₹1,238 | ₹20,738 |
| GOPAL (no shifts) | 0 | ₹0 | ₹0 | ₹0 |
| **Total** | | ₹58,500 | ₹4,692 | **₹63,192** |

**Other salary checks:**
- **Own base salary:** SHYAM at ₹22,000 → ₹23,638. Everyone else stays at ₹19,500.
- **By days present:**
  - RAMU 3 of 28 days → ₹2,089 + ₹1,816 = ₹3,905.
  - Present all 28 days → exactly ₹19,500.
- **Two machines on the same date** still count as 1 day.
- **Salary bonus** equals the Dashboard bonus for every operator.

**In the browser (June 2026):**

| Setting | Total payable |
|---|---|
| Full month | ₹8,75,402 (base ₹4,29,000 + bonus ₹4,46,402, 22 operators) |
| By days present | ₹7,57,752 |
| TUNA's base set to ₹21,000 | TUNA ₹49,350 |
| Base salary set to ₹20,000 | ₹8,86,402 |

Reset and search also worked. The page fits a phone screen.

**Exported Excel:**
- "Salary - Operator" and the hidden "_DaysHelper" sheet were recalculated cell by cell and match the app.
- That held for June in both base-pay settings and for the test month (103 + 750 cells for June).
- The written .xlsx file was opened again. The helper sheet is hidden and the formulas are in place.

---

## 11. Final full run in the browser, as a new user (all pass)

The test started from an empty browser. Your data was backed up first and restored afterwards.

| Step | Result |
|---|---|
| First open | June 2026 sample loads (540 shifts). The Excel library loads from the demo folder, so no internet is needed. |
| Pick a July date | The app switches to July 2026 by itself. |
| Stitch 5,20,432.5 / "abc" / −5,000 / empty | Blocked with a clear message. Nothing saved. |
| 52,04,320 (extra digit) | Asks "very high … Save anyway?". Cancel → not saved. |
| 5,20,432 Fix, TUNA + new operator "test ravi" | ₹400 each. The new operator was added as TEST RAVI. |
| After saving | The form moved to the next day. Dashboard ₹800, Salary ₹39,800 (2 × ₹19,500 + ₹400). |
| Edit from the machine sheet → Stitch mode | ₹520 each. Dashboard ₹1,040, Salary ₹40,040. |
| Delete the entry | Dashboard and Salary back to ₹0. |
| TUNA on M-1 and M-2, same shift | Saved with the warning "TUNA is also on M-1 this shift". On Salary, TUNA counts 1 day present. |
| Machine off, VIJAY | No bonus. Shown as x on the sheet and counted as a day present. |
| Dashboard filter, VIJAY | ₹422 |
| Export to Excel (real button) | EmbOS_July-2026.xlsx with all 12 sheets. _DaysHelper is hidden. Formulas and values are correct. |
| Clear month, then Load sample | July emptied, June restored. Salary ₹8,75,402. |
| All four pages | No errors. |

**Fixed during this run:**
- Decimal stitches are no longer accepted.
- A very high stitch count now asks for confirmation.
- The Excel library is now stored in the demo folder, so export works offline.
- The file links now carry a version tag, so a browser never mixes old and new files.

---

## 12. Owner's salary decisions (applied, all pass)

| Decision | Check | Result |
|---|---|---|
| Base pay is cut for absent days | The default is now "By days present". RAMU 3 of 28 days → ₹2,089 + ₹1,816 | ₹3,905 |
| BANDH = machine closed | BANDH has no salary row, even with shifts. Other salaries are unchanged. BANDH still shows on the machine sheet. | pass |
| Stitch mode, no 4,00,000 limit | Stitch 3,89,000 → ₹389 | pass (unchanged) |

New June 2026 salary: base ₹3,06,150 + bonus ₹4,46,402 = **₹7,52,552** for 21 operators.
Example: TUNA, 29 of 30 days → ₹18,850 + ₹28,350 = ₹47,200.

---

## Found and fixed

**Exported Excel paid a bonus for a machine-off row.** If someone typed `x` in the Stitch cell of the downloaded Excel file:
- with **Fixed** chosen, the formula paid **₹1,100**;
- with **Stitch** chosen, it showed **#VALUE!**.

The app itself was never affected, because it clears the mode when the machine is off. The Excel formula now gives no bonus whenever the Stitch cell is not a number, the same as the app.

## Owner's answers (applied)

| Question | Answer | What the app does now |
|---|---|---|
| Fix shared by 3, ₹1 over or under | Ignore paise | Drops the paise: ₹800 ÷ 3 = ₹266 each, never more than the range amount |
| Fix with very few stitches | Below 4,00,000 = no bonus | Fix below 4,00,000 gives ₹0 (Stitch mode is unchanged) |
| Operator pay | Base salary ₹19,500 + bonus | Will be used on the salary sheets |

Effect on June 2026 (M-1 to M-9): the total bonus goes from ₹4,53,605 to **₹4,46,402**.
- 12 Fix shifts were below 4,00,000 and lose ₹7,200 in total.
- One 3-operator shift (₹800) now pays ₹266 each instead of ₹267, a ₹3 difference.

June has no Stitch shift with 2 or 3 operators, so those cases were tested with made-up rows only.

## How to run the tests again

```
node tests/all-cases.test.js
node tests/engine.test.js
node tests/dashboard.test.js
```

The full output of the last run is saved in `tests/all-cases.last-run.txt`.

---

## 13. Four operators on one shift (22 Nov 2026, all pass)

Made-up month, March 2030:

| Machine | Date | Shift | Stitches | Mode | Operators | Each gets |
|---|---|---|---|---|---|---|
| M-1 | 3 | Day | 7,10,999 | Fix | A, B, C, D | ₹275 (₹1,100 ÷ 4) |
| M-1 | 3 | Night | 4,22,019 | Stitch | A, B, C, D | ₹522 (not shared) |
| M-2 | 4 | Day | 5,20,432 | Fix | A, B, C, D | ₹200 (₹800 ÷ 4) |
| M-3 | 4 | Night | 6,00,000 | Fix | B, C, D, E | ₹250 (₹1,000 ÷ 4) |

| Operator | Shifts | Days present | Bonus |
|---|---|---|---|
| A | 3 | 2 | ₹997 |
| B, C, D | 4 | 2 | ₹1,247 each |
| E (only ever in the Operator 4 box) | 1 | 1 | ₹250 |
| **Total** | | | **₹4,988** |

Also checked: filter by an Operator-4 name, the clash warning for Operator 4, salary for D (₹19,500 + ₹1,247),
an operator only in box 4 (counts as 1), boxes 1 and 4 filled (shared by 2), and 4 operators typed straight into the exported Excel (Day and Night rows).

**Exported Excel:** headers L2 "Operator 4", M2 "Bonus", P1 "NIGHT", AA2 "Operator 4", AB2 "Bonus", AC2 "Notes"; sheet range A1:AC.
Recalculated cell by cell: 558 Bonus, 100 Dashboard, 155 _DaysHelper and 23 Salary formula cells, 0 mismatches.
The June 2026 export (540 Bonus, 500 Dashboard, 720 _DaysHelper cells) also still matches.

**In the browser:** an entry was saved through the form on M-4, 5 Jul 2026, Day (7,10,999, Fix, TUNA / KALU / DEVA / OM, D.No 3059):
- Live bonus: "shared by 4 operators = ₹275 each". A name picked in one box is greyed out in the other three.
- Saved with all 4 operators and D.No 3059. The machine sheet shows 14 columns per block, with Operator 4 and ₹275.
- Export button: EmbOS_July-2026.xlsx, 12 sheets, range A1:AC33, row 7 = 7,10,999 · Fixed · TUNA · KALU · DEVA · OM · 275.
- Phone width: the operator boxes show 2 per row, with no sideways scrolling.
Your saved data was backed up first and restored afterwards.

---

## 14. Fix with 1 operator: ₹650 day wage replaces that day's base (22 Nov 2026, all pass)

Made-up month, April 2030 (30 days), base ₹19,500 (₹650 a day):

| Date | Machine | Shift | Stitches | Mode | Operators | Each gets |
|---|---|---|---|---|---|---|
| 1 | M-1 | Day | 5,20,432 | Fix | RAVI alone | ₹850 |
| 1 | M-1 | Night | 3,80,000 | Fix | RAVI alone | ₹650 |
| 2 | M-2 | Day | 7,10,999 | Fix | RAVI alone | ₹1,250 |
| 3 | M-3 | Day | 5,20,432 | Fix | RAVI, SONU | ₹400 |
| 4 | M-4 | Day | 4,22,019 | Stitch | RAVI | ₹522 |
| 5 | M-5 | Day | x | — | RAVI | present |
| 6 | M-6 | Day | 6,00,000 | Fix | TARA alone | ₹1,050 |
| 6 | M-6 | Night | 4,50,000 | Stitch | TARA | ₹550 |

| Operator | Days present | 1-op Fix days | Base pay | Bonus | Total |
|---|---|---|---|---|---|
| RAVI | 5 | 2 (1 and 2 Apr; two Fix shifts on 1 Apr count once) | ₹19,500 × 3 ÷ 30 = ₹1,950 | ₹3,672 | ₹5,622 |
| SONU | 1 | 0 (shared Fix) | ₹650 | ₹400 | ₹1,050 |
| TARA | 1 | 1 | ₹0 | ₹1,600 | ₹1,600 |

Also checked:
- Machine off (x) alone on Fix is not a Fix day.
- Full-month setting: RAVI's base pay = 19,500 × (30 − 2) ÷ 30 = ₹18,200.
- RAVI's own base of ₹21,000: base pay = ₹2,100.
- Alone on Fix below 4,00,000 every day: base pay ₹0, bonus 30 × ₹650 = ₹19,500.
- Excel typed by hand: 1 operator → ₹1,250, 2 operators → ₹550, no operator counts as 1.

**Exported Excel:** the Salary sheet has a new "1-Operator Fix Days" column (E). Base Pay = `ROUND(F*(D−E)/C,0)` (by days present) or `ROUND(F*(C−E)/C,0)` (full month).
The hidden "_FixHelper" sheet marks each 1-operator Fix date. Recalculated cell by cell for this month, the full-month setting, Feb 2030, the 4-operator month and June 2026: 0 mismatches.

**In the browser:**
- The live bonus showed ₹850 for 1 operator and ₹400 each for 2 (5,20,432), ₹1,250 for 7,20,000 alone, and ₹650 for 3,89,000 alone.
- The Fix range guide shows a "1 operator" and a "2+ (shared)" column.
- The Salary page has a "1-op Fix days" column. June: TUNA 29 days, 29 Fix days, ₹29,800; total ₹4,87,802.
- The export has 13 sheets (_DaysHelper and _FixHelper hidden).
- No console errors, and no sideways scrolling at phone width.

---

## 15–16. Staff & Rates, supervisors and designers (22 Nov 2026, all pass)

**Owner's choices:**
- Days worked is typed as one number per person per month.
- Supervisors and designers are both paid monthly salary × days worked ÷ **days in the month**.
- Bonus rates are editable and apply from a chosen month.
- PDFs: both a monthly report and salary slips.

**Rates by month:**
- A change saved from March leaves February's bonus untouched. March and every later month use it.
- March figures with the changed rates: Fix 1-operator 5,00,000 = ₹700 + ₹200; 2 operators at 5,20,432 = ₹900 ÷ 2; Stitch 4,22,019 = ₹150 + ₹422.
- A set saved for February itself changes February (+₹250 in the test month). Removing it restores the original total.
- Range edges can move. With the first range from 3,80,000, a Fix shift of 3,89,000 alone pays ₹750.

**Supervisors and designers (from the Master Sheet):**
- All 9 supervisors and 4 designers are imported. SACHIN = 3,750 × 4 = ₹15,000.
- February has 28 days:
  - DHIRU 28 days = ₹25,500
  - SUDIP 20 days = ₹16,071
  - REKHABEN 13.5 days = ₹2,025
  - designer AJAY 14 days = ₹9,375
- Days are stored per month. Add, rename-safe duplicate check, salary change and remove all work.
- The payroll total = operators + supervisors + designers.

**Excel:**
- The export has the original workbook's sheet order.
- The Master Sheet has operators/supervisors/designers in A/B, D/E and G/H, plus the bonus-rate table in J–N.
- Every Bonus cell reads that table. Changing the wage in the exported file recalculates the bonus: M-1, 1 Feb, Day → ₹900.
- Salary - Supervisor and Salary - Designer look up the Master Sheet and use days in month.
- Recalculated cell by cell (Feb, June, 4-operator month, 1-operator Fix month, changed rates, staff month): 0 mismatches.

**In the browser:**
- Saving July wage ₹700 changed July only: a 5,20,432 Fix shift alone pays ₹900 in July and ₹850 in June, and the June total is unchanged.
- Supervisor days: DHIRU 28 → ₹23,800, and 45 is refused.
- Designer days: AJAY 30 → ₹18,750.
- The real Export button produced 16 sheets, 2 of them hidden.
- PDF report and 23 salary slips render.
- No sideways scroll on any page at 390px, and no console errors. Your data was backed up and restored.

---

## 17. Stitch "₹ per stitches" editable (22 Nov 2026, all pass)

- Default stays ₹1 per 1,000 (June 2026 total still ₹4,86,502).
- ₹2 per 500: 4,22,019 → ₹1,788; 3,50,500 → ₹1,402; 499 → ₹0; 500 → ₹2.
- ₹1.5 per 1,000: 4,21,999 → ₹731 (paise dropped). ₹1.15 per 1,000: 4,22,019 → ₹585.
- ₹0: only the range extra. ₹0.01 per 1 stitch and ₹3 per 2,000 also checked.
- Still not shared between operators; Fix mode not affected.
- Applies from a chosen month; earlier months unchanged; removing the set restores them; salary bonus follows.
- Excel: Master Sheet K3 (₹) and L3 (stitches); every Bonus cell reads them; changing K3/L3 in Excel recalculates (₹2/500 → back to ₹1/1,000 gives ₹522). Exports with ₹2/500 and ₹1.5/1,000 recalculated cell by cell: 0 mismatches.
- In the browser: saving ₹2 per 500 from July showed ₹1,788 for July and ₹522 for June; the hint, ladder and saved list show the new rate; 0, blank, text, 1.555 rupees and 0 or 12.5 stitches were refused; no sideways scroll at 390px; no console errors. Your data was backed up and restored.

---

## 18. Fix top-up above the range start (22 Nov 2026, all pass)

Owner: add the June sheet's "₹1 per 1,000 above the range start" back to Fix, for 1 and 2+ operators, as an editable setting.

- 4,42,300 alone → ₹792 (650 + 100 + 42). 4,99,504 alone → ₹849. 5,00,000 alone → ₹850 (top-up starts again).
- 5,20,432 with 2 → (800 + 20) ÷ 2 = ₹410; with 3 → ₹273. Below 4L: no top-up (₹650 alone, ₹0 shared). 7,10,999 alone → ₹1,260.
- Stitch mode unaffected. Top-up ₹0 = old amounts (₹750, ₹400). ₹2 per 500 and ₹1.5 per 1,000 checked.
- By month: off from March leaves February; off for February lowers the Feb total by ₹110 and salary follows.
- Excel: Master Sheet M2 (₹) and N2 (stitches); changing them in Excel recalculates (₹0 → 750 / 400; back to ₹1/1,000 → 810 / 410). Exports recalculated cell by cell: 0 mismatches.
- All earlier Fix expectations updated by exactly the top-up; engine test reference includes it (540/540 June rows).
- June 2026 bonus total: ₹4,86,502 → **₹4,92,909** (+₹6,407).
- Browser: 4,42,300 alone showed ₹792 with the explanation; top-up ₹0 from July → ₹750 in July, June still ₹792; −1, 0 and text refused; no sideways scroll at 390px; no console errors; your data restored.

---

## 19. Machine sheet PDF; Salary PDFs removed (22 Nov 2026)

Owner: remove the PDF report and salary slips from Salary; add **Export PDF** next to Export to Excel on Machine sheets for the selected machine — the whole sheet, no summary, same format and colours.

- Salary page now has only Export to Excel; the report/slip code and styles are removed.
- Machine sheets: Export PDF prints the selected machine exactly as shown (Day and Night blocks, all 14 columns each, totals row), without the stats strip and without the amber "selected row" highlight.
- A4 landscape, 8 mm margins, scaled to the page width. June 2026: all nine machines fit on one page (width ≤ 1,036 of 1,060 px, height ≤ 593 of 733 px).
- File name when saving: `EmbOS_M-<n>_<Month>-<Year>`; the page title, body and print area return to normal after printing.
- Colours checked: route band (M-3 green), bonus column tint, Fixed/Stitch tags as on screen. No console errors; no sideways scroll at 390px. All test suites still pass (610, 540, 225).

---

## 20. Dashboard TOTAL Days counts each date once (22 Nov 2026, all pass)

Checked the June workbook first: its Dashboard "Days Worked" = M-1 Days + … + M-14 Days (B6+D6+…+AB6), so a date on two machines counted twice (DEVA 58, PRAMOD 60 in a 30-day month). Owner chose to count each date once.

- Machine Days columns unchanged (shifts, as in the sheet; 225/225 still match).
- TOTAL Days = different dates: DEVA 58 shifts → 30, VIJAY 39 → 30, BHABULI 36 → 28. Nobody above 30 in June. Equals Salary days present.
- The separate "Present days" column is removed (same number). Sorting by TOTAL Days works; with a machine filter it counts dates on that machine (RAMU M-1 Day + Night on 1 Feb → 1).
- Excel: Days Worked = SUM of the operator's _DaysHelper column (BANDH added to the helper); DEVA 30, BANDH 8; all Dashboard and Salary formulas recalculated cell by cell: 0 mismatches.
- Browser: DEVA 30, VIJAY 30, BHABULI 28; footer 479 days; real Export button gives DEVA Days Worked 30 with the helper formula; no console errors.

---

## 21. Online database: Cloudflare Pages + D1, sync between devices (23 Nov 2026)

Owner: one online copy of the data that every device sees, backed up; build and test locally first.

**Automatic: `tests/api.test.js` — 83 / 83 pass (run twice on a clean test database).** Simulated devices,
each with its own browser storage, against the local Cloudflare server:
1. First device uploads the data it already had (3 entries + settings).
2. New devices get the same entries, operators, rates and staff; bonuses equal.
3. A change (stitches, notes) reaches the other devices; bonus recalculated there.
4. Two people edit the same shift: first save wins, second sees it with a message, can redo the change.
5. Two people fill the same empty shift: one entry only; the second is told.
6. Deletes reach other devices (quick check and full reload).
7. Edit vs delete: the delete stays, the editor is told; the emptied shift can be filled again.
8. Settings: rates conflict handled; staff on one device + days worked on another both kept; new operator travels.
9. No internet: changes wait (also after closing and reopening offline) and are sent when back online.
10. Restore a backup over everything: server and all devices end up with exactly the backup.
11. 540 June shifts uploaded in about 2.3 s; a new device gets all 540; June bonus ₹4,92,909 on it.
12. Bad data refused and not resent forever.
13. Without the online database (static host / never connected) the app stays in "this browser only" mode.
14. API: >10 changes per request refused, bad input refused, deleted entries listed for other devices.
15. Sign-in: no setup → closed (503); no token → 401; valid Cloudflare Access token → allowed with the email;
    cookie works; wrong audience, expired, other signer, edited email, wrong issuer → 401; test header ignored online.

**In the browser (two "devices": localhost:8788 and 127.0.0.1:8788):**
- Empty start → "Online · all changes saved", default settings written, June sample link hidden online.
- Restore backup with 540 June shifts → on the server in ~2 s; device 2 showed ₹4,92,909.
- Edited M-1 1 Jun Day on device 1 (4,60,053 → 6,00,000) through the normal form → device 2 showed it with the new ₹1,050 bonus, no reload.
- Real clash: device 2 offline edits M-2 5 Jun Night, device 1 saves the same shift, device 2 reconnects → device 2 shows device 1's 5,44,444 and the message.
- Download backup: 540 entries, 25 operators, all settings, 149 KB; "Backup downloaded today".
- Restore: changed shift returned to the backup value on the server and on device 2; damaged and non-backup files refused, nothing changed.
- Old mode (python server / Vercel): "Saved in this browser only"; a fresh browser still starts with the June sample.
- Phone width: sidebar status and backup links fit, no sideways scroll, no console errors.
- Built `dist/` serves only the app and the API (tests and package.json not exposed), with noindex / no-framing headers.
- All earlier tests still pass: 629, 540, 225.
