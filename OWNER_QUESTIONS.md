# Questions for the owner — pay rules (from the QA test and Excel check, 28 Nov 2026)

> ## STATUS — 5 of 6 ANSWERED (owner, 29 Nov 2026, Gujarati list)
> Answers: **1-B, 2-B, 3-B, 4-B, 5-B**. Also answered: Firm-2 → **A (same owner)**, Excel upload → **A (current ST PRODUCTION file)**.
> **Built 30 Nov 2026 (user approved):** answers 1-B, 2-B, 3-B (Fixed 2+ operators: ₹600 below 4L, top-up from 6.5L above 7L, rounded) — the June Excel's 2-operator Fixed shifts now match exactly. Also new (user, 30 Nov 2026): **Stitch with 2+ operators is divided by the operators, rounded** (the Excel gave each the full amount).
> **Not built yet:** answers 4-B (₹650 once per date) and 5-B (no leave in the joining month).
> **Still waiting: question 6 (hidden M-10 … M-14 allowance)** — not answered, nothing changed for it.

---

## Message to send (copy and paste)

**Questions about bonus and salary rules**

While testing the software we found 6 points where we need your decision. For each one, please reply with the letter (A or B).

**1. Fixed, 2 or more operators, below 4 lakh stitches (M-1 to M-9)**
Your Excel paid ₹600 shared (₹300 each for 2 people). The software now pays nothing.
Example: 3,50,000 stitches, 2 operators → Excel ₹300 each, software ₹0.
- A) Pay nothing (keep as now)
- B) Pay ₹600 shared, like the Excel

**2. Fixed, 2 or more operators, above 7 lakh stitches (M-1 to M-9)**
When the new 7 lakh step was added, the extra ₹1 per 1,000 stitches started counting again from 7 lakh, so shared shifts get a little less than in Excel.
Example: 7,20,000 stitches, 2 operators → Excel ₹585 each, software ₹560 each.
- A) Keep as now (₹560)
- B) Count the extra from 6.5 lakh like the Excel (₹585)

**3. Rounding when the bonus is shared**
M-1 to M-9 drop the paise (₹363.50 → ₹363). M-10 to M-14 round to the nearest rupee (₹363.50 → ₹364), like the Excel.
- A) Keep as now (different per machine)
- B) Round to the nearest rupee on all machines

**4. Same person works Day and Night alone on Fixed, the same date**
Each shift pays the ₹650 day wage, so that date pays ₹1,300 + bonus. If both shifts are shared with someone, that date pays the ₹650 day rate only once.
- A) Keep as now (two shifts alone = two day wages)
- B) Pay the ₹650 day wage only once per date

**5. Paid leave for someone who joins in the middle of the month**
The 1 paid leave day is counted from the 1st of the month, so a person who joins on the 20th still gets the paid leave day.
- A) Keep as now
- B) No paid leave in the month they join

**6. Hidden "allowance" for machines M-10 to M-14 (daily pay for these machines?)**
Your Excel has a hidden column in "Salary - Operator" that works out ₹12,000 a month (₹15,000 on M-12) for M-10 to M-14 — about **₹400 per shift** (₹500 on M-12), shared if 2–3 people work the shift. M-10 counts only Stitch-mode shifts. But this amount is **never added** to "Total Salary Payable", so nobody gets it.
Example June: OM's allowance is ₹20,800, but his payable shows only his bonus (₹44,773). All operators together: ₹1,08,400 never paid (₹1,14,400 minus ₹6,000 the sheet gave to "BANDH").
- A) Don't pay it (keep as now — same as the Excel pays)
- B) Pay it as a "machine allowance" on top of bonus (please confirm ₹12,000 / ₹15,000 a month and the M-10 Stitch-only rule)

---

**Already decided (not a question):** BANDH means the machine is closed. It is never paid, but it is counted when a bonus is divided: A + BANDH → A gets half (owner, 5 Dec 2026; replaces the 28 Nov rule).

## Answers

| # | Question | Now (A) | Change (B) | Answer |
|---|---|---|---|---|
| 1 | Fixed, 2+ operators, below 4L (M-1 … M-9) | ₹0 | ₹600 shared | **B — ₹600 shared** (owner, 29 Nov 2026) |
| 2 | Fixed, 2+ operators, above 7L (M-1 … M-9) | top-up from 7L (₹560) | top-up from 6.5L (₹585) | **B — top-up from 6.5L (₹585)** (owner, 29 Nov 2026) |
| 3 | Rounding of shared bonus | M-1 … M-9 drop paise, M-10 … M-14 round | round everywhere | **B — round to the nearest rupee on all machines** (owner, 29 Nov 2026) |
| 4 | Day + Night alone on Fix, same date | ₹650 wage twice | ₹650 once per date | **B — ₹650 once per date** (owner, 29 Nov 2026) |
| 5 | Paid leave in the joining month | given | not given | **B — not given in the joining month** (owner, 29 Nov 2026) |
| 6 | Hidden M-10 … M-14 allowance (₹400 a shift, ₹500 on M-12; Excel computes, never pays) | not paid | paid on top of bonus | ⏸ pending (earlier answer 28 Nov: "don't pay, as Excel" — asked again to be sure) |

**Where each change goes (for the developer):** 1 → `ranges[0].shared` default in `js/engine.js` (and the Rates page) ·
2 → Fix top-up start for 2+ operators in `calcBonus` / `excelFormula` · 3 → `xInt(pool / n)` in `calcBonus` and `INT(…/n)` in
`excelFormula` · 4 → `fixDates` / Fix wage in `Store.salary` · 5 → needs a "joined on" date per operator (Staff & Rates) used in `Store.salary` · 6 → new allowance in `Store.salary`
(12,000 or 15,000 ÷ days in month × the operator's share of each M-10 Stitch / M-11 … M-14 shift, BANDH excluded; editable
in `rates.special`), a column on the Salary page and in "Salary - Operator" export; see M10_TO_M14_PRODUCTION_LOGIC.md §8.4.

## Other owner answers (29 Nov 2026)

| Question | Answer |
|---|---|
| Firm-2: same owner or a different client? | **A — same owner for both firms** |
| Excel upload: which file? | **A — the current monthly ST PRODUCTION file** (already built: Import Excel) |

## Open questions (8 Dec 2026)

| # | Question | Now in the app | Choices |
|---|---|---|---|
| 7 | ~~New 4,50,000 range (Shiv Trend and Shiv Arts)~~ | **Closed 8 Dec 2026:** owner confirmed the old ranges are right; the 4,50,000 range was removed. | — |
| 8 | ~~Shiv Arts C Pallu, P/S Stitch below 40,000~~ | **Closed 8 Dec 2026:** the 40,000 rule is removed. C + Stitch = ₹2 per 1,000 (bonus); C + Fixed = only the Multi / Sequence basic (no bonus). | — |

**Where to change (for the developer):** 8 → `floor()` in `calcSA` and the C Pallu `MAX(...)` in `excelFormulaSA`.
