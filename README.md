# EmbOS — demo

Production entry → machine sheet → operator dashboard for embroidery machines **M-1 to M-14**,
built with plain HTML, CSS and JavaScript. It reproduces the bonus formulas of the
"ST PRODUCTION" Excel workbook, with the bonus rule confirmed by the owner (see below).

## Open it

- **Online:** https://stitchsync-jade.vercel.app (Vercel project `stitchsync`; not indexed by search engines)
- **Locally:** double-click `start.bat` (needs Python), then it opens http://localhost:8765
- Or double-click `index.html` to open it straight in Chrome/Edge.

The first time it opens, it loads the real **June 2026** data from your workbook
(840 shift rows: 540 on M-1 … M-9 and 300 on M-10 … M-14). Your entries are saved in this browser.
Everything works offline (the SheetJS Excel library is in `js/vendor`). For testers, see `HANDOVER.md`.

### Update the online version

After changing files, run in this folder:

```
vercel deploy --prod
```

When you change a JS or CSS file, also raise the `?v=` tag on its line in `index.html` so browsers load the new file.
Tests, notes and `start.bat` are not uploaded (see `.vercelignore`).

## Online database (all devices see the same data)

Served by **Cloudflare Pages** with the `/api` functions, the app saves everything in an online database
(**Cloudflare D1**) and every signed-in device sees the same data; it keeps a copy in the browser so it
starts fast and keeps working offline (changes are sent when the internet is back). Two people changing the
same shift never overwrite each other silently: the first save wins and the other gets a message.
Sidebar: online status, **Download backup** and **Restore backup** (one `.json` file with everything).

Opened anywhere else (Vercel, `start.bat`, the file itself) it works as before: data in this browser only.

Local test: `npm install`, `npm run db:local`, `npm run dev` → http://localhost:8788.
Going live step by step: **CLOUD_SETUP.md**.

## Changes, 22 Dec 2026 (all live on Vercel, v=2026-12-23h)

**Thread cards: matching / print card**
- **Only filled thread columns print**, in every blouse mode (Patta, Back, Allover, Allover Blouse). A column with no thread on any needle is left off; NO and Pallu ---- SKT always stay. Example: Allover Blouse with only Back Blouse and Sleeve 1 typed prints `NO | Pallu ---- SKT | Back Blouse | Sleeve 1`. (`js/cards-ui.js` `cardHTML`: one needle table for all modes.)
- **Smaller thread text** so the card keeps its shape (`.78em`, `.7em` with 4+ thread columns); head values `1em`.
- **Counts strip** (C-PALLU / BLOUSE / PALLU / SKT) always on one line inside the card; on short cards its text is capped (`min(1em, 3.6mm)`) so a word like BOTH SIDE is never cut.
- **Lot note no longer printed** in the card NOTE box (e.g. "DARK COL" from the lot Excel): the box stays empty for writing by hand. The design's own card note and a note typed on the Matching card still print. (`js/lots.js` `cardVals`.)
- **A design saves with only Pallu ---- SKT** in Patta, Back and Allover Blouse (before, a thread in the blouse column was required). Allover still needs a Pallu ---- SKT thread. The design list no longer flags "No Patta / Back / Allover Blouse threads". (`js/cards.js` `saveDesign`, `checks`.)
- **X in a count box** (C-PALLU, BLOUSE, PALLU, SKT) = not worked: saved as `X` and left off the print card; all four X = no counts strip. Decimals (1.5) and whole numbers as before; C-PALLU, PALLU, SKT still refuse words. Same in the Lot update "Add thread card" form. (`Cards.qtyVal`, `Cards.legend`.)
- Every card size checked: 81–137 mm high, fits the half A4 page (≤ 138.5 mm).

**Jobwork: new Sheet page** (first tab, `#jobs/sheet`; Bills, Month sheet, Workers to pay are now tabs 2–4)
- One company (ST, SI, SA, MC, VF) and one month at a time, laid out **like the Jobwork Excel books**: MC / VF = PARTY SELLER | JOB WORK | STICHING / CUT WORK | STONE; ST / SI / SA = PARTY SELLER | SAROSKI (+ FITTING in months that have it). Block titles `PARTY SELLER NOV-26`, each book's own column names, rows in the book's order, a Total row (Plain, Short, Work, Amount per block).
- **Grey cells** = the Excel copy formulas (Design No, Party Name, Date in the cost blocks; Jobwork / SAROSKI and their challan no. on the seller side): read-only, changed where they are typed.
- **Typing like Machine sheets**: cell cursor; type, Enter, F2 or double-click edits; Enter saves and goes down, Tab right, Esc cancels, arrows move, Delete clears, Ctrl+V pastes into a cell, Insert / Add row, Delete row, Open row (full form).
- Cost pieces follow the sale pieces (like the Excel copies) unless typed differently; a cost block is made by its first typed cell and removed when emptied. Dates: `5` (day of the sheet month), `5-11`, `05-11-26`. Rates as parts (`350+725`) still work.
- Bigger sheet text for reading: 17 px cells, 42 px rows, 16 / 14.5 px headers.
- Checked against the real books: totals equal the Excel for MC Nov (sale ₹23,89,600; job ₹14,47,215; cut ₹49,852; stone ₹2,43,450), ST Nov (₹10,75,300; saroski ₹2,82,300), SA Apr (₹24,47,805; fitting ₹17,205), SI Jul (₹43,11,118; saroski ₹11,90,345).
- Logic in `js/jobwork.js` (`sheetLines`, `sheetKinds`, `addRow`, `parseDay`, `cellText`, `setCell`), page in `js/jobwork-ui.js` (`renderSheet`), styles `.xl.jx` in `css/styles.css`.

**Tests** (`npm test`): all pass. New: jobwork section D (22 checks, sheet editing); thread cards: X counts (7), Pallu-only designs (3). Old tests changed only where the owner changed a rule.

## Pages

| Page | What it does |
|---|---|
| **Machine sheets: type in the sheet** (28 Nov 2026) | Click the Day or Night half of any row: its cells become boxes (P/F, S/F, P/S, Running, D.No, Stitch, Fixed/Stitch, Operators 1–4, Notes) with the bonus worked out live. Enter or Save changes saves, Esc or Cancel throws the typing away, Delete removes the shift, Open in form gives the full form. Same checks as the form (stitch, mode, operators, duplicates, very high stitch, new operator names). |
| **New entry** (button on Machine sheets; the separate page is gone, old #entry links open it) | Pick machine, date, shift; type stitches, choose Fixed or Stitch, add 1–4 operators. The bonus is shown live with the calculation. Picking a slot that already has data opens it for editing. After saving, the form moves to the next day with the same operators. |
| **Machine sheets** | **Export PDF** (next to Export to Excel) prints the selected machine's whole sheet for the month (Day and Night, every column and the totals) in the same layout and colours, on one A4 landscape page; choose "Save as PDF" in the print window. The file name is `EmbOS_M-<n>_<Month>-<Year>`. One tab per machine, same layout as the Excel sheet (DAY block A–N, NIGHT block P–AC, 14 columns each with Operator 1–4). Click a row to edit it. |
| **Dashboard** | Operator × machine table (Days and Bonus, like "Dashboard - Operator"). Machine Days count shifts, as in the sheet; the **TOTAL Days** column counts each date once (a date on two machines, or Day and Night, is 1 day; owner 22 Nov 2026), so it never goes above the days in the month and equals the salary's days present. In the Excel export the TOTAL Days Worked cell reads the hidden _DaysHelper sheet. Totals, bonus by machine, filters (operator, machine, shift, Fixed/Stitch, date range). Click a name to see every shift. |
| **Salary** | Three tabs: **Operators** (base salary + bonus, base pay by days present), **Supervisors** and **Designers** (type days worked once a month; salary = monthly salary × days worked ÷ days in the month). Totals for everyone at the top. |
| **Staff & Rates** | One page for every setting: **bonus rates** (stitch ranges, Stitch extras, Stitch "₹ per stitches" (default ₹1 per 1,000), Fix day wage, Fix 1-operator bonus, Fix shared amounts) saved **from a chosen month** so older months keep their rates; **operators** (common and own base salary, add, remove); **supervisors** and **designers** (name and monthly salary, add, remove). Every change updates the sheets, Dashboard, Salary, export and machine PDFs at once. |
| **Export to Excel** | Downloads `EmbOS_<Month>-<Year>.xlsx` with the original workbook's sheets in the same order: M-1…M-14, Dashboard - Operator, Salary - Designer, Salary - Operator, Master Sheet, Salary - Supervisor (+ hidden _DaysHelper and _FixHelper). Every Bonus cell reads the month's rate table on the Master Sheet, and the salary sheets look up salaries there, so changing a rate or a salary in Excel recalculates everything. |

## Bonus rules (M-1 … M-9) — owner's rule

**Stitch** — a range extra plus ₹1 for every full 1,000 stitches (same as the Excel sheet). **2+ operators: divided by the operators, rounded** (owner, 30 Nov 2026: "anything produced is divided by the number of operators"; 5,20,000 with 2 → ₹720 ÷ 2 = ₹360 each).

| Stitches | Bonus |
|---|---|
| below 4,00,000 | ₹1 per 1,000 |
| 4,00,000 – 4,99,999 | ₹100 + ₹1 per 1,000 |
| 5,00,000 – 5,49,999 | ₹200 + ₹1 per 1,000 |
| 5,50,000 – 5,99,999 | ₹300 + ₹1 per 1,000 |
| 6,00,000 – 6,49,999 | ₹400 + ₹1 per 1,000 |
| 6,50,000 and above | ₹500 + ₹1 per 1,000 |

Example: 4,22,019 stitches → ₹100 + ₹422 = ₹522 (two operators → ₹522 each).

Both numbers in "₹1 per 1,000" can be changed on **Staff & Rates → Stitch mode pays ₹ __ per __ stitches**
(rupees may have paise, e.g. ₹1.5; the result drops the paise). Like the other rates, the change applies from the chosen month.
In the Excel export the two numbers are on the Master Sheet (K3 = ₹, L3 = stitches) and every Bonus cell reads them.

**Fixed** — depends on how many operators are on the shift (owner, 22 Nov 2026):

- **1 operator:** ₹650 day wage + range bonus (₹100 … ₹600). This replaces that day's share of the base salary.
- **2 to 4 operators:** the ₹600 base + range extra, as in the Excel sheet — **₹600 below 4L too** (3,35,015 with 2 → ₹300 each) — plus the top-up counted from the start of that amount's range (7L counts from 6.5L), shared equally and **rounded to the rupee** (₹820 ÷ 3 = ₹273). Owner answers 1-B, 2-B, 3-B, built 30 Nov 2026. Normal base pay for the day.
- **Top-up (both, as in the June sheet):** + ₹1 for every full 1,000 stitches above the start of the range (none below 4,00,000).
  With 2 or more operators it is added before sharing. Editable on Staff & Rates ("Fix top-up ₹ __ per __ above range start"; ₹0 turns it off);
  in the Excel export it is on the Master Sheet (M2 = ₹, N2 = stitches).

| Stitches | 1 operator (₹650 + range bonus) | 2–4 operators (amount shared) |
|---|---|---|
| below 4,00,000 | ₹650 | no bonus |
| 4,00,000 – 4,99,999 | ₹750 | ₹700 |
| 5,00,000 – 5,49,999 | ₹850 | ₹800 |
| 5,50,000 – 5,99,999 | ₹950 | ₹900 |
| 6,00,000 – 6,49,999 | ₹1,050 | ₹1,000 |
| 6,50,000 – 6,99,999 | ₹1,150 | ₹1,100 |
| 7,00,000 and above | ₹1,250 | ₹1,100 |

The table shows the amounts at the start of each range, before the top-up.

Examples: 4,42,300 alone → ₹650 + ₹100 + ₹42 top-up = ₹792. 5,20,432 alone → ₹650 + ₹200 + ₹20 = ₹870. With two operators → (₹800 + ₹20) ÷ 2 = ₹410 each.

**Machine off (x)** or no stitches — operator counted present, no bonus.

> Stitch mode is the same as the old Excel sheet. Fix mode replaces the Excel formula, which used a ₹600 base,
> added ₹1 per 1,000 above the range start (kept here as the top-up) and rounded shares.
> With the June data the M-1…M-9 bonus total (including the ₹650 Fix day wages and the top-up) is ₹4,92,909.

## Import Excel (a whole month at once)

**Import Excel** (Machine sheets page, or **Import Excel month** in the side bar) reads the monthly ST PRODUCTION
Excel file and adds every filled Day / Night half of M-1 … M-14 as a shift. Bonus, Dashboard and salary are then
worked out by the app with the current rules — the Bonus column of the Excel is not used.

1. Choose the file. The app finds the month (from "Salary - Operator", Month and Year) and shows a preview: shifts per
   machine, days, new workers, holiday notes, supervisor/designer days worked, and two lists:
   **Please check** (imported, but something looks wrong) and **Fixed automatically**.
2. If the month already has shifts in the app, choose **Add only new shifts** (nothing in the app changes) or
   **Replace the whole month with this file**.
3. Click **Import**. Right after, **Undo this import** puts everything back.

Rules: columns are found by their header names in row 2, so the original file and an EmbOS export both work. Row 3 =
day 1 (the date typed in the row is only checked). Names are written in capitals and moved up to Operator 1; BANDH with
no stitch becomes machine off (x); text in Stitch becomes machine off; rows with only a note (for example
"HOLIDAY DIWALI") are not shifts — mark paid holidays on the Holidays page. Importing the same file twice adds nothing.

## Excel backup (all months)

**Excel backup (all months)** in the side bar downloads one file, `EmbOS Excel backup <date>.zip`. Unzip it to get a
folder for each year with the full Excel report of every month that has shifts, for example `20266-06 June.xlsx`
(the same report as Export to Excel: all machine sheets, Dashboard, salary sheets, Master Sheet). It is for keeping and
reading; to move data between computers use **Download backup** / **Restore backup** (the .json file).

## Bonus rules M-10 … M-14 — Excel rules (owner, 28 Nov 2026)

Bonus only on these five machines: no ₹650 day rate, no allowance. Every amount is editable on Staff & Rates by month.

| Machine | Rule (amount for the shift, then ÷ operators, rounded to the rupee) |
|---|---|
| M-10 Fixed | ₹400 below 4,00,000; at the step start 4L ₹400 · 4.5L ₹500 · 5L ₹550 · 5.5L ₹650 · 6L ₹750, + ₹1 per full 1,000 above the step start |
| M-10 Stitch | stitches ÷ 1,000, rounded. **1 operator only** — 2 or more must use Fixed (the app refuses it) |
| M-11, M-13 | ₹400 + ₹1 per full 1,000 above 2,00,000 |
| M-12 | ₹500 + ₹1 per full 1,000 above 2,00,000 |
| M-14 | ₹400 + ₹1 per full 1,000 above 3,00,000 |

M-11 … M-14 have no Fixed/Stitch choice. Up to 4 operators on every machine. One person on two of M-10 … M-14 in the
same shift is normal: both bonuses are paid and no note is shown. Full analysis and the owner's answers:
`M10_TO_M14_PRODUCTION_LOGIC.md`. With the June data these five machines credit ₹1,28,566 — the same as the Excel Dashboard.

## Salary (operators)

- **Days present** = dates the operator worked on M-1…M-9 (Day and Night on one date = 1 day; a machine-off or blank-stitch shift still counts as present). Dates only on M-10…M-14 earn bonus only (shown as "+N"); operators with no date on M-1…M-9 get no paid holidays or paid leave. A date on any machine is not an absence.
- **1-operator Fix days** = dates on which the operator worked a Fix shift alone. That shift pays ₹650 + range bonus, which replaces the day's base pay.
- **Base pay** (owner's rule) — *By days present*: base ÷ days in the month × (days present − 1-operator Fix days), rounded to the rupee. Optional *Full month*: base ÷ days in the month × (days in the month − 1-operator Fix days).
- **BANDH** means "machine closed". It stays on the machine sheets and has no salary row. **BANDH is counted when a bonus is divided** (owner, 5 Dec 2026; replaces the 28 Nov rule): A + BANDH divides by 2, A gets half and BANDH's half is paid to nobody. A Fix shift with A + BANDH is a shared Fix (no ₹650 day wage). Same in the app and in the Excel formulas.
- **Bonus** = the operator's TOTAL bonus on the Dashboard (this includes the ₹650 Fix day wages).
- **Total payable** = base pay + bonus.

## Two firms: ST and SA (owner, 30 Nov 2026)

The sidebar has a **Firm** switch: **ST** (ST Production, 14 machines, the rules above) and **SA** (SA Production,
5 machines). Same screens and buttons; each firm has its own machines, rules, operators, rates, salary and saved data.
Switching saves the choice in the browser and reloads the page (`js/firm.js` → `window.EMBOS_FIRM`).

- Data: ST keeps `stitchsync.v1`; SA uses `embos.firm2.v1`. Backups say which firm they are from; a backup can only be
  restored into its own firm. SA is **saved in this browser only** for now: the online database (Cloudflare) holds ST data.
- SA bonus (Excel `11.SA PRODUCTION NOV26`, every bonus cell checked, see `FIRM2_SA_PRODUCTION_ANALYSIS.md`), shared by the
  operators (BANDH not counted) and rounded to the rupee:
  - **C Pallu**: ₹2 per 1,000 stitches (Fixed / Stitch and Multi / Sequence not used)
  - **Pallu + Stitch**: ₹1.50 per 1,000 stitches
  - **Pallu + Fixed + Multi**: ₹600 / **+ Sequence**: ₹733, plus the step extra from 4L / 5L / 5.5L / 6L / 6.5L
    (Multi 100/200/300/400/500, Sequence 150/300/400/500/600) and ₹1 per full 1,000 above the step start (nothing below 4L)
  - **Low P/S Stitch** (owner, 1 Dec 2026, not in the Excel): P/S Stitch below 40,000 → the shift pays at least the
    basic salary (Multi ₹600 / Sequence ₹733, blank = Multi), shared by the operators. Limit editable, 0 = off.
  - All editable by month on Staff & Rates (the SA section).
- SA entry form and sheet have **Pallu / C Pallu** and **Multi / Sequence**; saving asks for Pallu or C Pallu, Fixed or
  Stitch for Pallu, and Multi or Sequence for Pallu + Fixed. No "also on M-x" notes (SA crews run several machines).
- SA salary: day rate × days present (any machine) + bonus. Day rate = the Excel "Additional Salary" ÷ 30, default ₹0
  (bonus only, as in the November Excel); paid holidays and paid leave (1 day, same rule as ST) are paid at the operator's basic salary a day: Multi ₹600 or Sequence ₹733, whichever they worked more shifts on that month (tie = Multi; owner, 2 Dec 2026). No supervisors/designers by default.
- Excel export / import / backup use the SA layout (Day A–P, Night R–AG); files are named `EmbOS_SA_…`.

## Tests

```
node tests/firm2.test.js        # Firm 2 (SA): real Excel, 30,000 random shifts, export formulas, import round trip
node tests/all-cases.test.js
node tests/engine.test.js
node tests/dashboard.test.js
```

- All cases: Stitch and Fix in every range with 1, 2, 3 and 4 operators, range edges, machine off, a full month with several operators, filters, edit, delete, clash, and the exported Excel recalculated cell by cell. Results are in `TEST_REPORT.md`.

- Engine: all 540 June rows checked against an independent copy of the owner's rule, plus 20 hand-checked examples and the export formula.
- Dashboard: days per operator per machine match the Excel dashboard (225 cells); bonus per cell equals the operator's row bonuses; operator and machine filters total correctly.

## Files

```
index.html            page structure
css/styles.css        design (Railway Timetable look; see DESIGN.md)
fonts/                Archivo font (SIL OFL), stored locally so the app works offline
js/engine.js          bonus formulas (port of the Excel formula)
js/store.js           saving entries, machine sheet and dashboard calculations
js/export.js          Excel export
js/app.js             screens and interactions
js/seed-june-2026.js  June 2026 sample data from the workbook
tests/                checks against the Excel values
```
