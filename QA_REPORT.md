# EmbOS — QA test report

**Date:** 28 Nov 2026 · **Version tested:** local build `?v=2026-11-28e` (not yet uploaded) · **Tester:** Claude (automated + browser)

## Result in one line

**All pay rules for all 14 machines work exactly as written: 56,761 automated checks, 0 wrong** (plus 91 sync-server checks). No software bugs found.
6 pay rules need the owner's confirmation (section 4) and a few practical risks are listed in section 5.

---

## 1. What was tested and how

| # | Area | How | Checks | Result |
|---|---|---|---|---|
| 1 | Bonus rules, every machine M-1 … M-14 | An **independent checker** re-written from the rules (not using the app's code) compared with the app at every stitch step ±1, with 1, 2, 3 and 4 operators, Fixed and Stitch, machine off (x) and blank | 21,024 | ✅ all pass |
| 2 | Random shifts | 30,000 random shifts on random machines, operators and modes | 33,000 | ✅ all pass |
| 3 | Excel formulas | The same shifts through the exported Excel bonus formula (Day row and Night row) | included above | ✅ all pass |
| 4 | What can / cannot be saved | Every rule (stitch, mode, operators, duplicates, 4 operators, M-10 Stitch 1-operator rule) on all 14 machines | 141 | ✅ all pass |
| 5 | Salary | **40 random months** (mixed machines, holidays, paid leave 0/1/2, own day rates, Full-month basis, extra pay) recalculated from the raw shifts and compared with the Salary page numbers | 440 | ✅ all pass |
| 6 | Move entry, clash notes, rates by month, supervisors/designers | Targeted cases | 20 | ✅ all pass |
| 7 | Excel workbook | 5 random months: every formula in the workbook recalculated cell by cell and compared with the app | 5 workbooks | ✅ all pass |
| 8 | Earlier test suites | Hand-written cases (854), June real data vs Excel Dashboard (225 + 125 + 350 cells), engine (540 rows + 31 examples) | 2,125 | ✅ all pass |
| 9 | Sync server (Cloudflare code, run locally) | Save, edit, delete, conflicts, 840 June shifts upload, settings | 91 | ⚠️ 90 pass, 1 expected fail (see 5.4) |
| 10 | Browser | Every page opened, every machine tab, entry form on M-1 / M-10 / M-12 / M-14, typing in the sheet, previous-month panel, rates page, phone width, real Excel file built | manual | ✅ no errors |

**Is the checker itself trustworthy?** Five bugs were planted on purpose in a copy of the code (wrong M-14 limit, wrong rounding,
day rate paid for M-10 … M-14 days, M-10 Stitch allowed with 2 operators, clash note between M-13/M-14). **The checker caught all five.**

Run it any time: `node tests/qa-rules.test.js` (about 3 seconds).

---

## 2. Rules confirmed working (per machine)

| Machine | Rule tested | Example (1 operator unless stated) |
|---|---|---|
| M-1 … M-9 Stitch | range extra (0/100/200/300/400/500 from 4L/5L/5.5L/6L/6.5L) + ₹1 per 1,000; full amount to every operator | 4,22,019 → ₹522 each |
| M-1 … M-9 Fixed, 1 operator | ₹650 day wage + range bonus + ₹1 per 1,000 above range start; replaces that day's day rate | 5,20,432 → ₹870 |
| M-1 … M-9 Fixed, 2+ | shared amount (700 … 1,100) + top-up, ÷ operators, paise dropped | 5,20,432 ÷ 3 → ₹273 |
| M-10 Fixed | ₹400 below 4L; 400/500/550/650/750 at 4L/4.5L/5L/5.5L/6L + ₹1 per 1,000; ÷ operators, rounded | 4,27,870 ÷ 2 → ₹214 |
| M-10 Stitch | stitches ÷ 1,000 rounded; **refused with 2+ operators** | 1,53,500 → ₹154 |
| M-11 / M-13 | ₹400 + ₹1 per 1,000 above 2L | 2,50,000 → ₹450 |
| M-12 | ₹500 + ₹1 per 1,000 above 2L | 2,03,475 ÷ 3 → ₹168 |
| M-14 | ₹400 + ₹1 per 1,000 above 3L | 4,12,049 ÷ 4 → ₹128 |
| Salary | day rate only for dates on M-1 … M-9; M-10 … M-14 bonus only; holidays/leave only with ≥1 date on M-1 … M-9 | PRAMOD (only M-13/14) → bonus only ₹26,650 |
| Two machines one shift | two of M-10 … M-14 → both paid, no note; with M-1 … M-9 → note shown | — |

June 2026 real data: app = Excel Dashboard for every operator on M-10 … M-14 (₹1,28,566). June operator salary total ₹6,32,525.

---

## 3. Bugs found

**None in the rules or calculations.** Two test files had old expectations (June sample grew from 540 to 840 shifts) — updated.

---

## 4. Pay rules the owner should confirm (work as built, but may not be what is wanted)

Sent to the owner as A/B questions in `OWNER_QUESTIONS.md` (status: waiting for answers).

| # | What the software does now | Example | Question for the owner |
|---|---|---|---|
| 4.1 | M-1 … M-9 Fixed with **2+ operators below 4 lakh pays ₹0** (Excel paid ₹600 shared) | 3,50,000, 2 operators: Excel ₹300 each → app ₹0 | Keep ₹0, or pay ₹600 shared like Excel? |
| 4.2 | M-1 … M-9 Fixed **2+ operators above 7 lakh pay less than Excel** (top-up restarts at 7L) | 7,20,000, 2 operators: Excel ₹585 each → app ₹560 | Count the top-up from 6.5L for 2+ operators? |
| 4.3 | **Rounding differs**: M-1 … M-9 drop paise, M-10 … M-14 round | 363.5 → ₹363 on M-1, ₹364 on M-10 | One rule for all? |
| 4.4 | **Day + Night alone on Fix the same date pays ₹650 wage twice**; two shared shifts the same date pay the day rate once | alone both shifts ₹1,300 · shared both ₹650 | Is a double shift two day wages? |
| 4.5 | ~~BANDH typed next to a worker halved the worker's share~~ **Fixed 28 Nov (owner: BANDH is a note, machine closed, never a person):** BANDH is ignored when sharing, in the app and in the Excel formulas | M-11 2,50,000 with A + BANDH → A gets ₹450 | — |
| 4.6 | **Paid leave for someone who joins mid-month** (absent days counted from the 1st) | joins 20th → still gets the leave day | Pay leave only after joining? |

---

## 5. Risks and things not covered

| # | Item | Impact | Suggestion |
|---|---|---|---|
| 5.1 | **Two websites with different data** — Vercel (browser-only, data in each browser) and Cloudflare (shared, ~5 days behind) | staff may type in different places | choose one as the real site |
| 5.2 | **Owner's saved June data has no M-10 … M-14 shifts** (only the June sample has them) | June salary short by ₹1,28,566 until entered | enter them, or load them once |
| 5.3 | ~~Excel file is 5.5 MB~~ **Fixed 28 Nov:** files are now saved compressed, about 1.2 MB a month | — | — |
| 5.4 | Sync test "signed-in name" fails because sign-in is switched off in the local settings (`OPEN_ACCESS=1`) | edits are recorded as "anyone" | depends on the Firm-2 / sign-in decision |
| 5.5 | Browser-only mode: clearing the browser deletes the data | data loss | use "Download backup" weekly |
| 5.6 | Not tested: printing the PDF (print dialog), opening the file in real Microsoft Excel (no Excel/LibreOffice on this PC — formulas checked with our Excel-rule evaluator instead), Safari/iPhone, the live Cloudflare sign-in | — | check once after upload |

---

## 6. Ready for upload?

**Yes for the calculations.** Before uploading: decide 4.1 and 4.2 (they change real pay on shared shifts), and choose which website is the real one (5.1).
