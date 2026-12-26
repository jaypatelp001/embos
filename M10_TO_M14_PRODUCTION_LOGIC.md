# M-10 to M-14 — production logic (exact reference)

**Source:** `C:\Users\jay\Desktop\6. ST PRODUCTION JUNE-26.xlsx` (June 2026, real data)
**Analysed:** 28 Nov 2026, cell by cell, formulas and saved values both read
**Purpose:** the single reference for building machine sheets M-10 … M-14 in EmbOS

> ## ✅ STATUS — ANSWERED (28 Nov 2026)
> The owner answered all 10 questions in **section 13** (plus one follow-up, 13.9b). Implementation follows those answers.
> Questions answered: **10 of 10**.

Nothing in this document is a guess. Every rule below was read from the formula text, and every number was
checked by recalculating it from the inputs and comparing with the value Excel saved in the file.
Things the workbook does **not** decide are listed as open questions in section 13 — they are not filled in.

---

## 0. Verification summary

| Check | Cells | Result |
|---|---|---|
| Bonus formula of every row (Day + Night), M-10 … M-14 | 310 bonus cells (31 rows × 2 halves × 5 sheets) | **310 / 310 identical** to Excel, including the 6 cells that show `#VALUE!` |
| Formula consistency down each column | every formula cell in rows 3–33 | one pattern per column, **no hand-typed overrides** of a bonus or date formula (one date cell overwritten by text, see 11.1) |
| Dashboard - Operator, Days + Bonus columns for M-10 … M-14 | 125 operator × machine cells | **125 / 125 identical** |
| Salary - Operator hidden column F `_Allowance` | 25 operators | **25 / 25 identical** |
| Who reads `_Allowance` (F) or `_Bonus` (G) | whole workbook | **nobody** — both are calculated but never used in pay (section 8.4) |

Method: two reads of the workbook (formulas, and Excel's saved results), a Python re-implementation of each formula
with Excel's rules (ROUND = half away from zero, INT = round down, text compared with a number is "greater",
COUNTA counts any non-empty cell, `=` comparisons ignore upper/lower case), then a cell-by-cell comparison.
Data validations were read from the raw sheet XML (openpyxl drops the newer `x14` validations).

---

## 1. Quick reference

| Machine | Pay modes | Bonus for one shift (before sharing) | Shared between operators? | Rounding |
|---|---|---|---|---|
| **M-10** | **Fixed** or **Stitch** (dropdown) | **Stitch:** stitches ÷ 1,000, rounded. **Fixed:** ₹400 minimum, then a 6-step ladder (section 4) | Stitch: **no**, every operator gets the full amount. Fixed: **yes**, ÷ number of operators | ROUND to the rupee |
| **M-11** | none (no Fixed/Stitch column) | ₹400 + ₹1 for every full 1,000 stitches **above 2,00,000** | **yes**, ÷ number of operators | ROUND to the rupee |
| **M-12** | none | **₹500** + ₹1 for every full 1,000 above **2,00,000** | **yes** | ROUND |
| **M-13** | none | ₹400 + ₹1 for every full 1,000 above **2,00,000** (same as M-11) | **yes** | ROUND |
| **M-14** | none | ₹400 + ₹1 for every full 1,000 above **3,00,000** | **yes** | ROUND |

Blank Stitch → no bonus (cell blank). Text in Stitch (e.g. `x`) → Excel shows `#VALUE!`, which every total treats as ₹0.

**How this differs from M-1 … M-9 (original Excel):** M-1 … M-9 use a ₹600 Fixed base with 4L/5L/5.5L/6L/6.5L
steps and a Stitch range extra of ₹100–₹500 + INT(stitch ÷ 1,000). None of that applies to M-10 … M-14 — each of these
five machines has its own rule. Details in section 6.

---

## 2. Sheet layout

### 2.1 Columns

Two blocks side by side on every sheet: **Day** on the left, **Night** on the right, one empty spacer column between.

**M-10 — 13 columns per shift (same letters as M-1 … M-9)**

| Field | Day | Night | Kind |
|---|---|---|---|
| Date | A | O | formula (section 3) |
| P/F | B | P | typed, number format `0` |
| S/F | C | Q | typed, `0` |
| P/S Stitch | D | R | typed, `#,##0;(#,##0);-` |
| Running Stitch | E | S | typed, `#,##0;(#,##0);-` |
| D.No (design no.) | F | T | typed, `0` |
| **Stitch** | **G** | **U** | typed, `#,##0` — drives the bonus |
| **Fixed/Stitch** | **H** | **V** | typed, dropdown `Fixed,Stitch` |
| Operator 1 | I | W | typed, dropdown of Master Sheet names |
| Operator 2 | J | X | typed, dropdown |
| Operator 3 | K | Y | typed, dropdown |
| **Bonus** | **L** | **Z** | formula, `#,##0;(#,##0);-` (zero shows "-") |
| Notes | M | AA | typed, free text |
| (spacer) | N | — | empty |

**M-11, M-12, M-13, M-14 — 12 columns per shift (no Fixed/Stitch column; everything after Stitch moves one column left)**

| Field | Day | Night |
|---|---|---|
| Date | A | N |
| P/F | B | O |
| S/F | C | P |
| P/S Stitch | D | Q |
| Running Stitch | E | R |
| D.No | F | S |
| **Stitch** | **G** | **T** |
| Operator 1 | H | U |
| Operator 2 | I | V |
| Operator 3 | J | W |
| **Bonus** | **K** | **X** |
| Notes | L | Y |
| (spacer) | M | — |

- **Maximum 3 operators per shift** on all five sheets (the app already allows 4 on M-1 … M-9 by owner decision).
- Row 1: title, merged — M-10 `A1:M1` "DAY M-10", `O1:AA1` "NIGHT M-10"; M-11 … M-14 `A1:L1` "DAY M-1x", `N1:Y1` "NIGHT M-1x".
- Row 2: column headings (texts exactly as in the tables above).
- Rows 3–33: one row per day of the month (31 rows; rows past the month's last day have a blank date).
- No total row on the machine sheets.

### 2.2 Protection and what can be typed

All five sheets are **protected** (`sheet="1"`; formatting, sort and filter are not allowed).

- **Unlocked (typable) cells**, rows 3–33: every input column above **plus** the Night date column and the spacer
  column (M-10: N, O; M-11 … M-14: M, N). The Day date (A) and the Bonus columns are **locked**.
- Because the Night date (O / N) is unlocked, it can be typed over — this happened once (11.1).

### 2.3 Dropdowns (data validation)

| Sheet | Cells | Rule |
|---|---|---|
| M-10 | `H3:H33`, `V3:V33` | list `Fixed,Stitch` (no error title / message set) |
| M-10 | `I3:K33`, `W3:Y33` | list `'Master Sheet'!$A$2:$A$200`, error "Invalid operator — Pick an operator from the Master Sheet list" |
| M-11 | `H10:H33`, `I3:J33`, `U10:U33`, `V3:W33` | same operator list — **Operator 1 is NOT validated on rows 3–9 (`H3:H9`, `U3:U9`)** |
| M-12, M-13, M-14 | `H3:J33`, `U3:W33` | same operator list |

- The operator list accepts any name in Master Sheet column A, **including `BANDH`** (row 22).
- Stitch, P/F, S/F, P/S, Running, D.No and Notes have **no validation** — any text or number can be typed.
- No conditional formatting, no comments, no hidden rows/columns on these five sheets.

### 2.4 Other sheet settings (for completeness)

| | M-10 | M-11 | M-12 | M-13 | M-14 |
|---|---|---|---|---|---|
| Frozen panes at | A3 | E16 | D15 | H15 | E18 |
| Leftover filter range (hidden defined name `_FilterDatabase`) | `A2:W2` | `A2:U2` | `A2:U2` | `A2:U2` | `A2:U2` |

Column widths (characters): Date 16.6, P/F 9.1, P/S 17.6, D.No 12.0, Stitch 17.6, Fixed/Stitch or Operator 1 16.6,
Bonus 14.9, Notes 24.1, spacer 2.1. Small differences: M-12's Day D.No (F) uses the General number format, the others `0`.
None of these affect any calculation.

---

## 3. Dates (all five sheets, same as M-1 … M-9)

| Cell | Formula |
|---|---|
| Day date, row 3 | `=DATE('Salary - Operator'!$D$3,'Salary - Operator'!$B$3,1)` — 1st of the month from the Salary sheet's Year (D3) and Month (B3) |
| Day date, rows 4–33 | `=IF(A{r-1}="","",IF(A{r-1}+1>EOMONTH('Salary - Operator'!$D$3&"-"&'Salary - Operator'!$B$3&"-1",0),"",A{r-1}+1))` — previous date + 1, blank after the month's last day |
| Night date, every row | `=A{r}` (M-10 `O{r}`, M-11 … M-14 `N{r}`) — same date as the Day block |

- Format `d-mmm-yy` (e.g. 1-Jun-26).
- June has 30 days, so row 33 is blank on every sheet. A 31-day month uses row 33; February uses rows 3–30 or 3–31.
- The month is set **only** on `Salary - Operator` (B3 month 1–12, D3 4-digit year). One workbook = one month.
- No bonus formula uses the date. Dates matter only for the per-day attendance in `_DaysHelper` (which uses the
  **row**, not the date value — see 8.3).

---

## 4. M-10 — Fixed / Stitch machine

### 4.1 Exact formula (Day row r; Night is identical with U, V, W, X, Y)

```
L{r} = IF(G="", "",
        IF(H="Stitch", ROUND(G/1000, 0),
         IF(H="Fixed",
            ROUND( ( IF(G<400000, 400,
                     IF(G<450000, 400+INT((G-400000)/1000),
                     IF(G<500000, 400+100+INT((G-450000)/1000),
                     IF(G<550000, 400+150+INT((G-500000)/1000),
                     IF(G<600000, 400+250+INT((G-550000)/1000),
                                  400+350+INT((G-600000)/1000)))))) )
                   / MAX(1, COUNTA(I,J,K)), 0),
         "")))
```

### 4.2 Stitch mode

- Bonus = **stitches ÷ 1,000, ROUNDED** to the nearest rupee (not rounded down).
  153,499 → ₹153 · 153,500 → ₹154 · 226,485 → ₹226 · 324,764 → ₹325.
- **No range extra, no minimum, no maximum.** 1,00,000 → ₹100.
- **Not divided** between operators: with 2 operators each is credited the full amount (the Dashboard credits the
  bonus cell to every operator named on the row). *(Never happened in June — M-10 always had 1 operator.)*

### 4.3 Fixed mode — the ladder

Amount for the shift, then ÷ number of operators, then ROUND:

| Stitches | Amount (1 operator) | Range shown as ₹ |
|---|---|---|
| below 4,00,000 | **400** (flat minimum) | 400 |
| 4,00,000 – 4,49,999 | 400 + INT((S − 4,00,000) ÷ 1,000) | 400 – 449 |
| 4,50,000 – 4,99,999 | **500** + INT((S − 4,50,000) ÷ 1,000) | 500 – 549 |
| 5,00,000 – 5,49,999 | **550** + INT((S − 5,00,000) ÷ 1,000) | 550 – 599 |
| 5,50,000 – 5,99,999 | **650** + INT((S − 5,50,000) ÷ 1,000) | 650 – 699 |
| 6,00,000 and above | **750** + INT((S − 6,00,000) ÷ 1,000) | 750 and up, no cap |

Boundaries (recalculated, 1 operator): 3,99,999 → 400 · 4,00,000 → 400 · 4,00,999 → 400 · 4,49,999 → 449 ·
**4,50,000 → 500** · 4,99,999 → 549 · 5,00,000 → 550 · 5,49,999 → 599 · **5,50,000 → 650** · 5,99,999 → 699 ·
**6,00,000 → 750** · 6,50,000 → 800 · 7,00,000 → 850.

The ladder has three jumps of ₹51 (at 4.5L, 5.5L, 6L) and one jump of ₹1 (at 5L) — this is how the formula is written.

Sharing: 2 operators at 4,27,870 → 427 ÷ 2 = 213.5 → **₹214 each**. 3 operators at 4,00,000 → 400 ÷ 3 = 133.33 → ₹133 each.
**No operator entered** → divides by 1 (`MAX(1, …)`) → full amount shown, credited to nobody.

### 4.4 Other cases

| Situation | Result |
|---|---|
| Stitch blank | blank (no bonus), even if operators or mode are filled |
| Stitch filled, Fixed/Stitch blank (or any other text) | blank (no bonus) |
| Stitch is text (e.g. `x`) with Fixed or Stitch | `#VALUE!` (counted as ₹0 everywhere) |
| No "1-operator Fix day wage" rule, no top-up | the M-1 … M-9 owner changes (₹650 wage, top-up) are **not** in M-10 |

### 4.5 How M-10 was used in June

- **Day = Fixed, MAHENDRA** (29 shifts; the other Day shift was Stitch mode with KALU) and **Night = Stitch** (OM 27,
  RAJESH R 2, SAROJ 1). Every shift had exactly 1 operator. So the mode is chosen per shift, not per machine.
- Fixed stitches 1,53,085 – 4,50,119 (so only the first three ladder steps occurred); Stitch 2,26,485 – 4,09,964.
- 60 / 60 halves filled; bonus cells total **₹23,191**.

---

## 5. M-11, M-12, M-13, M-14 — single-rule machines

### 5.1 Exact formulas (Day row r; Night is identical with T, U, V, W)

| Sheet | `K{r}` |
|---|---|
| M-11 | `=IF(G="","",ROUND((400+IF(G<=200000,0,INT((G-200000)/1000)))/MAX(1,COUNTA(H,I,J)),0))` |
| M-12 | `=IF(G="","",ROUND((500+IF(G<=200000,0,INT((G-200000)/1000)))/MAX(1,COUNTA(H,I,J)),0))` |
| M-13 | `=IF(G="","",ROUND((400+IF(G<=200000,0,INT((G-200000)/1000)))/MAX(1,COUNTA(H,I,J)),0))` |
| M-14 | `=IF(G="","",ROUND((400+IF(G<=300000,0,INT((G-300000)/1000)))/MAX(1,COUNTA(H,I,J)),0))` |

### 5.2 In words

```
amount = BASE + (stitches above THRESHOLD, in full thousands)     — nothing extra at or below the threshold
bonus  = ROUND(amount ÷ number of operators)                      — operators = non-empty Operator 1-3 boxes, at least 1
```

| Machine | BASE | THRESHOLD | 1 operator examples (recalculated) |
|---|---|---|---|
| M-11 | 400 | 2,00,000 | 1,99,999 → 400 · 2,00,000 → 400 · 2,00,999 → 400 · 2,01,000 → 401 · 2,50,000 → 450 · 3,00,482 → 500 |
| M-12 | **500** | 2,00,000 | 2,00,000 → 500 · 2,01,000 → 501 · 2,50,000 → 550 |
| M-13 | 400 | 2,00,000 | same as M-11 |
| M-14 | 400 | **3,00,000** | 2,99,999 → 400 · 3,00,000 → 400 · 3,01,000 → 401 · 3,50,000 → 450 · 4,12,049 → 512 |

- **No upper cap, no other steps.** "Exactly the threshold" pays the base only (`<=`).
- There is **no Fixed/Stitch choice** — every shift uses the rule above.
- Sharing examples: M-12, 2 operators, 1,74,764 → 500 ÷ 2 = **₹250 each**. M-12, 3 operators, 2,03,475 → 503 ÷ 3 = 167.67 → **₹168 each**.
  M-13, 3 operators, 1,52,589 → 400 ÷ 3 = 133.33 → **₹133 each**. M-14, 2 operators, 1,33,084 → 400 ÷ 2 = **₹200 each**.
- No operator → divides by 1 → full amount shown, credited to nobody.

### 5.3 Other cases (all four sheets)

| Situation | Result |
|---|---|
| Stitch blank | blank (no bonus), even with operators (this is how `BANDH` rows were usually entered) |
| Stitch is text (`x`) | `#VALUE!` — Excel treats text as "greater than" 2,00,000, so it tries `INT(("x"−200000)/1000)` and fails. Counted as ₹0 |
| `BANDH` typed as an operator | **counted as an operator** by COUNTA — it would reduce the others' share if stitches were entered (did not happen in June: every BANDH row had blank or `x` stitches) |

### 5.4 How they were used in June

| Machine | Main operators | Operators per shift | Stitch range | Not-working halves | Bonus cells total |
|---|---|---|---|---|---|
| M-11 | Day MAHENDRA (29), Night OM (25) | always 1 | 71,348 – 3,32,095 | 3 (BANDH / `bandh`) | ₹25,314 |
| M-12 | team of BASANT, RUPESH, RAJA, BICHI, MANOJ | 1 (13), **2 (27)**, **3 (20)** | 85,558 – 3,82,809 | 8 (BANDH) | ₹12,839 (₹26,642 credited — each operator gets the per-head amount) |
| M-13 | Day RAJU, Night PRAMOD | 1 (58), 2 (1), 3 (1) | 1,00,357 – 2,41,898 | 1 (BANDH) | ₹24,285 (₹24,751 credited) |
| M-14 | Day RAJU, Night PRAMOD | 1 (58), 2 (1), 3 (1) | 1,33,084 – 4,38,385 | 1 (BANDH) | ₹28,202 (₹28,668 credited) |

---

## 6. Side-by-side: all fourteen machines (original Excel)

| | M-1 … M-9 | M-10 | M-11 | M-12 | M-13 | M-14 |
|---|---|---|---|---|---|---|
| Fixed/Stitch column | yes | yes | no | no | no | no |
| Stitch mode | range extra 0/100/200/300/400/500 at 4L/5L/5.5L/6L/6.5L + INT(S/1000), full to each | **ROUND(S/1000)**, no extra, full to each | — | — | — | — |
| Fixed / only mode, base | 600 | 400 | 400 | **500** | 400 | 400 |
| Fixed / only mode, extra | +100…+500 at 4L…6.5L, + INT((S − step start)/1000) | ladder of section 4.3 | +INT((S−2L)/1000) above 2L | same, above 2L | same, above 2L | same, above **3L** |
| Below the first step | ₹600 shared (original) | ₹400 shared | ₹400 shared | ₹500 shared | ₹400 shared | ₹400 shared |
| Shared between operators | Fixed yes, Stitch no | Fixed yes, Stitch no | yes | yes | yes | yes |
| Rounding | ROUND (Fixed), INT (Stitch) | ROUND both | ROUND | ROUND | ROUND | ROUND |
| Operators per shift | 3 (app: 4) | 3 | 3 | 3 | 3 | 3 |

**EmbOS today (owner decisions of 21–28 Nov 2026) changed M-1 … M-9 only:** ₹650 day wage for a 1-operator
Fix shift (replacing that day's base pay), 7L step, Fix top-up of ₹1 per 1,000, editable rates, 4 operators, base
day-rate salary, paid holidays and paid leave. **None of these were decided for M-10 … M-14** — see section 13.

---

## 7. The production workflow these sheets reflect

1. Each machine has a Day and a Night block for every date of the month.
2. The supervisor types: design no., P/F or S/F frames, P/S stitch and running stitch (records only), the **Stitch** count
   (the only number that drives pay), for M-10 the pay mode, and up to 3 operator names from the dropdown.
3. The bonus cell works the shift's bonus out per operator.
4. The Dashboard adds, for every operator, the number of shifts and the bonus on each machine (section 8.1).
5. `Salary - Operator` shows Days Worked (distinct dates on any machine) and Total Salary Payable (= Dashboard bonus total).

Real-life patterns visible in the June data (important for the software):

- **One person runs two machines at the same time.** M-10 and M-11 are run together (MAHENDRA by day, OM by night —
  57 shifts on both machines at once). M-13 and M-14 are run together (RAJU by day, PRAMOD by night — 58 shifts). The
  operator is credited the bonus of **both** machines for the same shift. This is normal, not an error.
- **M-12 is run by a team** of 2–3 people who share the bonus.
- On 17 Jun Day, BASANT, RAJA and MANOJ appear on **M-12, M-13 and M-14 at once** (M-12 ₹500 ÷ 3 = ₹167 each; M-13 and M-14 ₹400 ÷ 3 = ₹133 each — ₹433 each for that shift).
- **Machine closed** is written as operator `BANDH` with blank Stitch or `x` (also once as lowercase `bandh`).
- Fields P/F, S/F, P/S Stitch and Running Stitch were **never filled** on M-10 … M-14 in June; D.No was filled only 3 times (M-12).

---

## 8. What other sheets do with M-10 … M-14

### 8.1 Dashboard - Operator

Columns: M-10 **T** (Days) / **U** (Bonus) · M-11 **V/W** · M-12 **X/Y** · M-13 **Z/AA** · M-14 **AB/AC**. Row 6 onward = one operator (names from Master Sheet column A).

- **Days** (e.g. M-11, row 6):
  `=IF($A6="","",COUNTIF('M-11'!H$3:H$33,$A6)+COUNTIF('M-11'!I$3:I$33,$A6)+COUNTIF('M-11'!J$3:J$33,$A6)+COUNTIF('M-11'!U$3:U$33,$A6)+COUNTIF('M-11'!V$3:V$33,$A6)+COUNTIF('M-11'!W$3:W$33,$A6))`
  = number of **shift appearances** on that machine (Day and Night each count; BANDH rows count too). M-10 uses I:K / W:Y.
- **Bonus** (array formula, e.g. M-11):
  `=IF($A6="","",SUMPRODUCT((('M-11'!H$3:H$33=$A6)+('M-11'!I$3:I$33=$A6)+('M-11'!J$3:J$33=$A6))*IFERROR('M-11'!K$3:K$33+0,0))+SUMPRODUCT((('M-11'!U$3:U$33=$A6)+('M-11'!V$3:V$33=$A6)+('M-11'!W$3:W$33=$A6))*IFERROR('M-11'!X$3:X$33+0,0)))`
  = the bonus cell of every row where the operator is named, added up. `#VALUE!` and blanks count as 0.
  M-10 uses I:K→L and W:Y→Z.
- **TOTAL Days Worked (AE)** `=B+D+…+AB` — adds the shift counts of all 14 machines. So an operator on M-10 **and** M-11
  in the same shift counts 2 here. *(EmbOS's TOTAL Days counts each date once, by owner decision 22 Nov 2026.)*
- **TOTAL SALARY (AF)** `=C+E+…+AC` — the bonus of all 14 machines.
- `E2` ("Total Days:") is broken in the file: `='Salary - Operator'!#REF!`.

June credits from M-10 … M-14 (all verified): OM ₹9,616 (M-10) + ₹10,199 (M-11) · MAHENDRA ₹12,180 + ₹13,910 ·
PRAMOD ₹12,328 (M-13) + ₹14,322 (M-14) · RAJU ₹12,024 + ₹13,947 · RUPESH ₹7,864 (M-12) · BICHI ₹5,782 · BASANT ₹4,975 + 133 + 133 ·
RAJA ₹4,468 + 133 + 133 · MANOJ ₹3,553 + 133 + 133 · KALU ₹360 + ₹400 · SAROJ ₹377 + ₹405 · RAJESH R ₹658 + ₹400 · BANDH ₹0.
Totals by machine: M-10 ₹23,191 · M-11 ₹25,314 · M-12 ₹26,642 · M-13 ₹24,751 · M-14 ₹28,668 = **₹1,28,566**.

### 8.2 Salary - Operator, column D "Days Worked"

`=IF($B6="","",SUMPRODUCT((_DaysHelper!$B$1:$AY$1=$B6)*_DaysHelper!$B$2:$AY$32))` — the number of **dates** on which the
operator appears on any of the 14 machines (8.3). A date on two machines counts once.

### 8.3 _DaysHelper (hidden)

One column per Master Sheet name (B…AY = names 1–50), one row per machine-sheet row (row 2 = sheet row 3 … row 32 = sheet row 33):
`=IF(B$1="","",IF((COUNTIF('M-1'!I3:K3,B$1)+COUNTIF('M-1'!W3:Y3,B$1)+ … +COUNTIF('M-10'!I3:K3,B$1)+COUNTIF('M-10'!W3:Y3,B$1)+COUNTIF('M-11'!H3:J3,B$1)+COUNTIF('M-11'!U3:W3,B$1)+ … +COUNTIF('M-14'!U3:W3,B$1))>0,1,0))`
→ 1 if the name is on any machine (Day or Night) in that row. M-10 uses I:K / W:Y, M-11 … M-14 use H:J / U:W.

### 8.4 Salary - Operator, hidden column F `_Allowance` — calculated but NOT paid

Column F is hidden (width 0). Its formula (same for every row) gives each operator a share of a **monthly amount per machine**:

```
F = 12000/days_in_month × Σ over M-10 shifts in STITCH mode   (operator's appearances on the shift ÷ operators on the shift)
  + 12000/days_in_month × Σ over all M-11 shifts               (same share)
  + 15000/days_in_month × Σ over all M-12 shifts
  + 12000/days_in_month × Σ over all M-13 shifts
  + 12000/days_in_month × Σ over all M-14 shifts
```
(operators on the shift = non-empty Operator 1-3 boxes, at least 1; **M-10 Fixed shifts and M-1 … M-9 give no allowance**.)

June values (verified): PRAMOD 23,600 · RAJU 22,800 · OM 20,800 · MAHENDRA 11,600 · RUPESH 7,750 · BICHI 5,666.67 ·
BASANT 5,100 · RAJA 4,600 · MANOJ 3,683.33 · RAJESH R 1,200 · KALU 800 · SAROJ 800 · BANDH 6,000 (BANDH is counted like a person).
Example: OM — 27 M-10 Stitch shifts + 25 M-11 shifts, alone each time → 12,000 ÷ 30 × 52 = **₹20,800**.

**No cell in the workbook uses column F.** Total Salary Payable (E) is `='Dashboard - Operator'!AF{row}` — the bonus only.
So in the original Excel the allowance is **not paid**. Whether it should be is open question 13.1.

Column G `_Bonus` (also unused) adds, per operator, each machine's bonus cell **divided again by the number of operators** —
for shared shifts this is lower than the Dashboard figure, and it is not used anywhere.

### 8.5 Master Sheet

Only the operator names (column A, 25 names including `BANDH`) are used by M-10 … M-14 (dropdowns, Dashboard rows,
_DaysHelper columns). Column B "Fixed Salary" is **empty for every operator**. There is no rate table for M-10 … M-14
anywhere — all their numbers (400, 500, 2,00,000, 3,00,000, the M-10 ladder, 12,000 / 15,000) are typed inside the formulas.

---

## 9. Worked examples from the June data (all equal to Excel's value)

| Sheet | Shift | Stitch | Mode | Operators | Working | Bonus each |
|---|---|---|---|---|---|---|
| M-10 | 1 Jun Night | 2,26,485 | Stitch | OM | ROUND(226.485) | **226** |
| M-10 | 2 Jun Night | 3,24,764 | Stitch | OM | ROUND(324.764) | **325** |
| M-10 | 1 Jun Day | 1,53,085 | Fixed | MAHENDRA | below 4L → 400 | **400** |
| M-10 | 6 Jun Day | 4,16,273 | Fixed | MAHENDRA | 400 + INT(16.273) | **416** |
| M-10 | 7 Jun Day | 4,40,163 | Fixed | MAHENDRA | 400 + 40 | **440** |
| M-10 | 15 Jun Day | 4,50,119 | Fixed | MAHENDRA | 500 + INT(0.119) | **500** |
| M-11 | 1 Jun Day | 71,348 | — | MAHENDRA | ≤ 2L → 400 (note "1/2 DAY" has no effect) | **400** |
| M-11 | 3 Jun Day | 3,00,482 | — | MAHENDRA | 400 + INT(100.482) | **500** |
| M-11 | 12 Jun Day | 3,03,369 | — | MAHENDRA | 400 + 103 | **503** |
| M-11 | 15 Jun Night | x | — | bandh | text → error | **#VALUE!** (₹0) |
| M-12 | 2 Jun Day | 1,74,764 | — | BASANT, BICHI | 500 ÷ 2 | **250** |
| M-12 | 1 Jun Day | 2,03,475 | — | BASANT, RAJA, BICHI | (500 + 3) ÷ 3 = 167.67 | **168** |
| M-12 | 7 Jun Day | 2,26,558 | — | BASANT, RAJA, MANOJ | (500 + 26) ÷ 3 = 175.33 | **175** |
| M-13 | 1 Jun Day | 1,00,357 | — | RAJU, PRAMOD | 400 ÷ 2 | **200** |
| M-13 | 17 Jun Day | 1,52,589 | — | BASANT, RAJA, MANOJ | 400 ÷ 3 = 133.33 | **133** |
| M-13 | 4 Jun Night | 2,26,152 | — | PRAMOD | 400 + 26 | **426** |
| M-14 | 1 Jun Night | 2,59,499 | — | PRAMOD | ≤ 3L → 400 | **400** |
| M-14 | 7 Jun Day | 4,12,049 | — | RAJU | 400 + INT(112.049) | **512** |
| M-14 | 8 Jun Day | 4,28,697 | — | RAJU | 400 + 128 | **528** |

---

## 10. Edge-case table for the software (Excel behaviour, verified)

| Case | M-10 Stitch | M-10 Fixed | M-11 … M-14 |
|---|---|---|---|
| Stitch blank | blank | blank | blank |
| Stitch = text (`x`) | #VALUE! (₹0) | #VALUE! (₹0) | #VALUE! (₹0) |
| Mode blank | blank | blank | (no mode) |
| 0 operators | full amount, nobody credited | full amount, nobody credited | full amount, nobody credited |
| 2 operators | each full amount | amount ÷ 2, rounded | amount ÷ 2, rounded |
| 3 operators | each full amount | amount ÷ 3, rounded | amount ÷ 3, rounded |
| BANDH in an operator box | counted as an operator | counted | counted |
| Name in lowercase (`bandh`) | matched case-insensitively by the Dashboard and _DaysHelper | same | same |
| Same operator in two boxes of one shift | credited twice by the Dashboard | credited twice | credited twice |
| Exactly at a step / threshold | — | 4,50,000 → 500, 5,50,000 → 650, 6,00,000 → 750 | exactly 2,00,000 (M-14: 3,00,000) → base only |

---

## 11. Exceptions and data-quality findings in the June file

| # | Where | What | Effect |
|---|---|---|---|
| 11.1 | `M-14!N5` | The Night date formula (`=A5`, 3 Jun) was **typed over with the text `s`** | Night date shows "s"; no pay effect (nothing reads Night dates) |
| 11.2 | M-11 `H3:H9`, `U3:U9` | Operator 1 on the first 7 rows has **no dropdown validation** | any text accepted there |
| 11.3 | M-11 X17, M-12 X4, X7, K8, X11, M-13 X16, M-14 X16 | `x` typed in Stitch on BANDH rows → `#VALUE!` in the bonus cell | ₹0 (totals use IFERROR) |
| 11.4 | M-11 15 Jun Night | operator typed as lowercase `bandh` | still matched to BANDH |
| 11.5 | M-12 6 Jun Day, 25/28/29 Jun Day | `BANDH` placed in **Operator 2 or 3** with Operator 1 empty | no bonus (Stitch blank or x); still counted as a BANDH "day" |
| 11.6 | M-10 1 Jun Night Notes | a **number** (−174) in Notes | none |
| 11.7 | Notes | "1/2 DAY" (M-11 1 Jun Day), "pograam change" (M-12 13 Jun Night), "100024 PRAMOD" / "124114 PRAMOD" (M-13 / M-14 1 Jun Day, look like counter readings), "machine bagdu hatu." (M-14 29 Jun Night = "machine was broken"; bonus still ₹400) | none — Notes are never used in a calculation; **"1/2 DAY" did not halve the bonus** |
| 11.8 | `Dashboard - Operator!E2` | `#REF!` | label only |
| 11.9 | `_Allowance` | BANDH gets ₹6,000 (treated as a person); column unused | none in Excel |

---

## 12. Implementation notes for EmbOS

Facts from the analysis that the software must respect (decisions are in section 13):

1. **Machines become rule-driven.** Store a bonus rule per machine instead of one global rule:
   - `M-10`: `{ modes: ["Fixed","Stitch"], stitch: "round(S/1000), each operator full", fixed: ladder 4.3, shared, ROUND }`
   - `M-11`, `M-13`: `{ base: 400, threshold: 200000, shared, ROUND }`
   - `M-12`: `{ base: 500, threshold: 200000 }` · `M-14`: `{ base: 400, threshold: 300000 }`
   Keep the numbers editable (they are hard-coded in Excel only because Excel had no settings screen) — and keep
   "rates by month" history like M-1 … M-9.
2. **No Fixed/Stitch field on M-11 … M-14** — hide it in the entry form and the sheet for those machines; validation must
   not require it there.
3. **Operators per shift: 3** in the original for these machines (the app allows 4 for M-1 … M-9).
4. **The same operator on two machines in the same shift is normal** (M-10+M-11, M-13+M-14, sometimes M-12+M-13+M-14).
   The current "operator is also on M-x this shift" note should not read like an error for these pairs.
5. **Days present** in EmbOS already counts each date once across machines — correct for these operators too.
   The Dashboard per-machine "Days" column counts shift appearances (as in Excel).
6. **Machine off**: the app's `x` = machine off, no bonus (owner rule) — Excel gives `#VALUE!`/₹0, same pay result.
7. **BANDH** must stay excluded from salary and from operator counts for sharing (the app already treats BANDH as a
   marker, not a person — keep that for M-10 … M-14; Excel counts it, but in June it never changed a payment).
8. **Rounding helpers**: ROUND (half up) for all five machines, including M-10 Stitch — not INT.
9. **Excel export**: M-10 sheet = 13 columns per shift like M-1 … M-9 (the app uses 14 with Operator 4); M-11 … M-14 = 12 columns
   without Fixed/Stitch; Dashboard M-10 … M-14 columns T…AC; _DaysHelper ranges per section 8.3.
10. **Import of the June file**: 300 halves (5 × 60) are present for M-10 … M-14; 13 are not-working (BANDH/x/blank).
    After import the June bonus total for these machines is ₹1,28,566 (credited), using the original Excel rules.
11. Operators whose June bonus in EmbOS is missing because they work on M-10 … M-14 — PRAMOD and RAJU (all of it),
    OM, MAHENDRA, RUPESH, BICHI, BASANT, RAJA, MANOJ, KALU, SAROJ, RAJESH R (part of it) — will change once these machines are added.

---

## 13. Owner decisions — ✅ ANSWERED 28 Nov 2026

All ten were answered by the owner on 28 Nov 2026. EmbOS follows these answers, not the Excel, where they differ.

| # | Question | Choices offered | Answer |
|---|---|---|---|
| 1 | **Allowance (8.4).** Excel works out a monthly allowance (₹12,000 a month; ₹15,000 for M-12; on M-10 only Stitch shifts), shared per shift — e.g. OM ₹20,800 in June — but **never adds it to the salary**. What should EmbOS do? | (a) Don't pay it, as Excel · (b) Pay it **instead of** the ₹650/day base pay on M-10 … M-14 days · (c) Pay it **on top** of base pay and bonus | **(a) Don't pay it**, as Excel. (owner, 28 Nov 2026) |
| 2 | **Base salary.** EmbOS pays every operator ₹650 per day present + bonus (M-1 … M-9). Do days worked on M-10 … M-14 also count for that day-rate base pay? | (a) Yes, same day rate · (b) No base pay there (bonus only, + allowance if chosen in Q1) | **(b) No.** Keep M-10 … M-14 salary and bonus exactly as Excel: bonus only, no ₹650 day rate for days worked there. (owner, 28 Nov 2026) |
| 3 | **M-10 Fixed rule.** Excel: ₹400 minimum ladder (4L→400, 4.5L→500, 5L→550, 5.5L→650, 6L→750, +₹1 per 1,000), shared. M-1 … M-9 now use the ₹650 one-operator Fix wage + top-up. Which for M-10 Fixed? | (a) Keep the Excel ladder · (b) Use the M-1 … M-9 rules | **(a) Keep the Excel ladder.** (owner, 28 Nov 2026) |
| 4 | **Two machines at once.** One person runs M-10 + M-11 (MAHENDRA / OM) and M-13 + M-14 (RAJU / PRAMOD) in the same shift; Excel pays both machines' bonuses. Keep that? | (a) Yes, pay both (app won't flag it) · (b) Pay only the higher of the two | **(a) Yes, pay both**; the app does not flag it. (owner, 28 Nov 2026) |
| 5 | **M-10 Stitch with 2+ operators.** Excel gives each operator the full ROUND(stitches ÷ 1,000) (never happened in June). Confirm? | (a) Each gets the full amount · (b) Share it like Fixed | **STRICT: Stitch mode is for one operator only.** With 2+ operators M-10 must be Fixed, and the Fixed amount is split between them. The app refuses a Stitch shift with more than 1 operator. (owner, 28 Nov 2026) |
| 6 | **Half day.** The note "1/2 DAY" did not change pay in Excel. Support a half-day shift? | (a) No, notes only · (b) Yes, half-day option halves base pay / bonus (owner to say which) | **(a) No, notes only.** (owner, 28 Nov 2026) |
| 7 | **Operator 4.** Allow 4 operators on M-10 … M-14 like M-1 … M-9, or keep 3? | (a) 4 like M-1 … M-9 · (b) Keep 3 | **(a) 4 operators**, like M-1 … M-9. (owner, 28 Nov 2026) |
| 8 | **M-10 ladder jumps.** ₹449 → ₹500 at 4,50,000, but ₹549 → ₹550 at 5,00,000. Is the ladder intended as written? | (a) Yes, exactly as Excel · (b) Owner gives corrected steps | **(a) Yes, exactly as Excel.** (owner, 28 Nov 2026) |
| 9 | **Paid holidays / paid leave** (built for operators via base salary): apply to M-10 … M-14 operators too? | (a) Yes, same as everyone · (b) No | **(a) Yes, same as everyone** — follow-up 13.9b: only for operators who worked **at least 1 day on M-1 … M-9** that month (they are the ones with a day rate). Operators only on M-10 … M-14 get bonus only. (owner, 28 Nov 2026) |
| 10 | **Editable rates.** Put M-10 … M-14 amounts (₹400/₹500 base, 2L/3L thresholds, M-10 ladder) on Staff & Rates with "applies from month" history, like M-1 … M-9? | (a) Yes, editable · (b) Fixed in the software | **(a) Yes, editable**, with "applies from month" history. (owner, 28 Nov 2026) |

**What this means in EmbOS (summary):**

- M-10 … M-14 pay **bonus only** (Excel rules, numbers editable on Staff & Rates by month). No allowance. No ₹650 day rate for days worked there.
- The ₹650 day rate, paid festival holidays and the paid leave day count **only days on M-1 … M-9**, and go only to operators with at least 1 day on M-1 … M-9 that month. A date worked on M-10 … M-14 is still "present" (not absent) for the leave count.
- M-10 Stitch: one operator only (hard rule). M-10 Fixed with 2+ operators: amount ÷ operators, rounded.
- Up to 4 operators on every machine. Half day = note only.
- One operator on two of M-10 … M-14 in the same shift is normal: no warning, both bonuses paid.
