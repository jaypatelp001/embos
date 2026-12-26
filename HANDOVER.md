# EmbOS demo: guide for testers

This demo covers machines **M-1 to M-14** (M-10 … M-14 added 28 Nov 2026, Excel rules, bonus only): production entry → machine sheets → Dashboard → Salary → Excel export.

## Open it

**Online (easiest):** https://stitchsync-jade.vercel.app. It works in any browser, on a computer or a phone.

**Or on a computer, without internet:**

1. Copy the whole `stictsync` folder to the computer. Keep all the files together.
2. Double-click **`start.bat`** (this needs Python). It opens http://localhost:8765 in the browser.
   Without Python, double-click **`index.html`** to open it in Chrome or Edge.
3. The first time it opens, it loads the real **June 2026** data (540 shifts). It works without internet.

Entries are saved **in that browser on that computer**. Another computer or browser starts fresh with the June sample. "Clear this month" deletes that month's entries.

## The rules in the app

| What | Rule |
|---|---|
| **Stitch mode** | ₹1 for every full 1,000 stitches, plus a range extra: 4,00,000 → +₹100 · 5,00,000 → +₹200 · 5,50,000 → +₹300 · 6,00,000 → +₹400 · 6,50,000+ → +₹500. With 2+ operators it is divided by the operators, rounded (30 Nov 2026). |
| **Fix mode, 1 operator** | ₹650 day wage + range bonus: below 4,00,000 → ₹650 · 4,00,000 → ₹750 · 5,00,000 → ₹850 · 5,50,000 → ₹950 · 6,00,000 → ₹1,050 · 6,50,000 → ₹1,150 · 7,00,000+ → ₹1,250, **plus a top-up of ₹1 per 1,000 above the range start** (e.g. 4,42,300 → ₹792). This replaces that day's base pay. |
| **Fix mode, 2–4 operators** | Below 4,00,000 → ₹600 · 4,00,000 → ₹700 · 5,00,000 → ₹800 · 5,50,000 → ₹900 · 6,00,000 → ₹1,000 · 6,50,000+ → ₹1,100, plus the top-up (₹1 per 1,000 above the range start), then shared equally, rounded to the rupee (7L counts from 6.5L). Normal base pay for the day. |
| **Machine off (x) / no stitches** | Operator counted present, no bonus. |
| **Salary** | Base pay + bonus. Base pay = **day rate** (₹650 per day) × (days present − 1-operator Fix days) (owner, 26 Nov 2026; it used to be ₹19,500 a month). The ₹650 Fix day wages are in the bonus. The day rate can be changed for everyone or for one operator; paise are allowed. Old monthly amounts are turned into day rates once (÷ 30). |
| **Entering and correcting shifts** | Everything happens on **Machine sheets** (28 Nov 2026). Click a row's Day or Night half to type straight into the sheet (Enter = save, Esc = cancel), or click **New entry** for the full form with the bonus ladder. |
| **Wrong date / machine / shift** | Open the entry (click it on the machine sheet), click **Move to another date**, choose the right date (any month), machine and shift, then **Move entry**. Nothing is retyped. If the target already has an entry the app warns first and only replaces it after you confirm. Unsaved changes must be saved before moving. |
| **Paid leave** | **1 day a month paid** at the day rate (owner, 2 Dec 2026), if they worked at least 1 day that month: **no absence → 1 extra day paid**; **1 absent day → that day paid** (full month); **2+ absent days → no leave pay**. With N days set: absent N or less → N days paid, else 0. Absent = days in month − days present − paid holidays. Unused leave is not carried over. The number of days (0 = off) is set on Staff & Rates next to the day rate. Not added with "Full month" (already paid). Salary page and Excel: Paid Leave column; Excel E2 holds the days a month. |
| **Paid holidays** | Festival days marked on the Holidays page (calendar). Operators get their day rate for each holiday they did **not** work, if they worked at least 1 day that month; working on a holiday is a normal day, not double. Supervisors and designers: the holidays are added to the days worked (if more than 0), up to the days in the month, so type only the days they came. Machine sheets show the festival name on that date. Excel: a Holidays sheet, Paid Holidays columns on the Salary sheets. |
| **Extra pay** | Money the owner gives one person for good work, typed on the Salary page (any tab) with an optional reason. Added to that person's total for that month only. Not part of the bonus, so machine sheets and Dashboard - Operator do not change. In the Excel export: Extra Pay + reason columns on the three Salary sheets. |
| **BANDH** | Means "machine closed". It stays on the machine sheets but never gets a salary. |
| **Days present** | Dates worked on any machine. Day and Night on the same date count as 1 day. |

## Things to try (with the expected result)

The June sample is full (every machine, every day and night), so try new entries in **July**: pick a July date and the app switches to July by itself.

| # | Do this | You should see |
|---|---|---|
| 1 | M-1, 2 Jul, Day, 4,60,053, Fix, one operator | ₹810 (₹650 + ₹100 + ₹60 top-up) |
| 2 | M-1, 2 Jul, Night, 5,20,432, Fix, two operators | ₹410 each ((800 + 20) ÷ 2) |
| 3 | M-2, 2 Jul, Day, 6,80,000, Fix, three operators | ₹377 each ((₹1,100 + ₹30) ÷ 3, rounded) |
| 3b | M-2, 2 Jul, Night, 6,80,000, Fix, **four operators** | ₹275 each (₹1,100 ÷ 4) |
| 3c | M-4, 3 Jul, Day, 4,22,019, Stitch, four operators | ₹522 each (Stitch is not shared) |
| 4 | M-3, 2 Jul, Day, 3,89,000, Fix, one operator | ₹650 (day wage only) |
| 4b | Same, but with two operators | ₹300 each (₹600 ÷ 2) |
| 4c | M-3, 3 Jul, Day, 7,20,000, Fix, one operator | ₹1,250 (₹650 + ₹600) |
| 5 | M-3, 2 Jul, Night, 4,22,019, Stitch, two operators | ₹522 each (₹100 + ₹422) |
| 6 | Tick "Machine off (x)" | No bonus, operator still counted present |
| 7 | Type 5,20,432.5 or letters as stitches | Save is blocked with a message |
| 8 | Type 52,04,320 (an extra digit) | Asks "very high … Save anyway?" |
| 9 | Pick the same operator twice | Save is blocked |
| 10 | Same operator on two machines in the same shift | Saves, with a warning |
| 11 | "+ Add new operator…" in the operator list | The new name is added and can be used |
| 12 | Machine sheets → click a saved row → change it → Save | Dashboard and Salary change with it |
| 13 | Open a saved slot → Delete entry | The amounts disappear from Dashboard and Salary |
| 14 | Salary page | TUNA: 29 days present, all 29 are 1-operator Fix days → base pay ₹0, bonus ₹29,800, total ₹29,800. BANDH is not listed. |
| 15 | Salary → type a different base salary for one operator | Only that operator changes; × resets it |
| 16 | Export to Excel | The file has M-1…M-14, Dashboard - Operator, Salary - Designer, Salary - Operator, Master Sheet and Salary - Supervisor. Change a stitch, a rate on the Master Sheet or a salary in Excel and everything recalculates. |
| 17 | Staff & Rates → Applies from July → Fix day wage 700 → Save rates | July bonuses use ₹700 (5,20,432 alone → ₹920 = 700 + 200 + 20). June stays the same (₹870). |
| 18 | Salary → Supervisors → DHIRU days worked 28 (June) | ₹25,500 × 28 ÷ 30 = ₹23,800. Typing 45 is refused. |
| 19 | Staff & Rates → add a designer with a salary | They appear on Salary → Designers and in the export. |
| 21 | Staff & Rates → Applies from July → Stitch mode pays ₹2 per 500 → Save rates | July Stitch 4,22,019 → ₹100 + 844 × ₹2 = ₹1,788. June stays ₹522. Rupees 0, stitches 0 or text are refused with a message. |
| 22 | Machine sheets → New entry → Fixed, 4,42,300, 1 operator | ₹650 + ₹100 + ₹42 top-up = ₹792. Two operators at 5,20,432 → (800 + 20) ÷ 2 = ₹410 each. |
| 23 | Staff & Rates → Applies from July → Fix top-up ₹0 → Save rates | July 4,42,300 alone → ₹750 (top-up off). June stays ₹792. |
| 24 | Dashboard → DEVA row | Machine days M-2 27, M-5 30, M-6 1, but TOTAL Days **30** (each date once). Same in the exported Excel (Days Worked). |
| 20 | Machine sheets → pick M-3 → Export PDF → Save as PDF | The whole M-3 sheet for the month (Day and Night, all columns, totals) on one A4 landscape page, same colours as the screen. The Salary page has no PDF buttons any more. |

June 2026 sample totals to compare against:
- Bonus (including ₹650 Fix day wages and the Fix top-up): **₹4,92,909**
- M-10 … M-14 bonus (credited, as the Excel Dashboard): M-10 ₹23,191 · M-11 ₹25,314 · M-12 ₹26,642 · M-13 ₹24,751 · M-14 ₹28,668 = **₹1,28,566**
- Salary payable: **₹6,32,525** = ₹5,03,959 on M-1 … M-9 (base pay ₹11,050 + bonus ₹4,92,909) + ₹1,28,566 bonus on M-10 … M-14; 22 operators. PRAMOD works only on M-13/M-14: bonus only, ₹26,650. Base pay = ₹1,300 for worked days + ₹9,750 for 15 paid leave days (1 per absent operator). Almost every June Fix shift had one operator, so nearly all days are paid as ₹650 + bonus.

## Import Excel (29 Nov 2026)

Machine sheets → **Import Excel** → choose the monthly ST PRODUCTION file → check the preview → Import (Undo right
after if needed). Tested with the real June file (840 shifts, salary ₹6,32,525 — same as the June sample) and the
real November file (616 shifts on 1–7 and 13–27 Nov, operator salary ₹4,71,021). `node tests/import.test.js`.

## Owner's decisions (applied)

- **M-10 … M-14 (28 Nov):** Excel rules kept exactly (M-10 ladder, M-11 … M-14 base + ₹1 per 1,000 above 2L/3L), bonus only — no allowance, no day rate for those days. M-10 Stitch is for 1 operator only (strict). Up to 4 operators. Half day = note only. Holidays/leave only for operators with a date on M-1 … M-9. Rates editable by month. Details: `M10_TO_M14_PRODUCTION_LOGIC.md` section 13.

- **Fix with 1 operator (22 Nov):** ₹650 day wage + range bonus (new 7,00,000 range → ₹1,250), in place of that day's base pay. With 2 or more operators the old amount is shared, as in the original Excel sheet.
- **Absent days:** base pay is cut. Base pay = ₹19,500 ÷ days in the month × days present. A "Full month" switch is still on the Salary page if it is ever needed.
- **BANDH** = machine closed. It is not on the salary.
- **Stitch mode** pays below 4,00,000 too (₹1 per 1,000). From 4,00,000 it adds the range extra, the same as the Excel sheet.

## Not in this demo yet

- Machines **M-10 to M-14**. Operators who only work there, such as PRAMOD, show ₹0.
- Supervisor and designer salaries, attendance, and company and bills.
- A shared database. Each browser keeps its own data for now.

## Online version (Cloudflare) — extra things to try

| # | Do this | Expect |
|---|---|---|
| 25 | Open the app on two devices, save a shift on one | It appears on the other within ~15 s; sidebar says *Online · all changes saved* |
| 26 | Turn the internet off, save a shift, turn it on | Sidebar shows *Offline · 1 change waiting*, then *all changes saved*; the other device gets it |
| 27 | Both devices edit the same shift without refreshing, save both | The second one shows the first one's version with a message |
| 28 | Sidebar → Download backup, change something, Restore backup | Everything goes back to the backup, on every device |
| 29 | Open the address with an email that is not allowed | Cloudflare refuses the sign-in |
