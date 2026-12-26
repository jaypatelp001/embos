# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

The owner of an embroidery (textile) unit. They check production and pay: how much each machine stitched, which operator earned what bonus, and what each operator is owed at month end. They also enter or correct shifts themselves.

## Product Purpose

EmbOS replaces the owner's "ST PRODUCTION" Excel workbook for machines M-1 to M-9. One shift entry (machine, date, Day/Night, stitches, Fixed or Stitch mode, up to 4 operators) fills the machine sheet, the operator dashboard and the operator salary automatically, and the month exports back to Excel with live formulas. Success means the owner trusts the numbers without opening the workbook.

## Positioning

It speaks the shop's own language and layout: the same machine sheets (Day block, Night block, the same columns), the same Fixed/Stitch bonus rules the owner confirmed, and an Excel export that recalculates like the original. It is a tool built around one factory's real pay rules, not a generic HR or ERP product.

## Operating Context

- Used on a phone (entries near the machines) and on a computer (checking the Dashboard and Salary, exporting) about equally.
- One month at a time; June 2026 real data ships as a sample.
- Data lives in the browser (localStorage) for now; the demo is hosted on Vercel and handed to the client for testing.
- Terms: M-1 … M-9, Day/Night shift, Stitch, Running Stitch, P/S Stitch, P/F, S/F, Frames, D.No, Fixed (Fix) / Stitch mode, BANDH (machine closed), x (machine off), base salary, bonus.

## Capabilities and Constraints

- Pages: Dashboard, New entry, Machine sheets, Salary. Excel export (M-1…M-9, Dashboard - Operator, Salary - Operator, hidden helper sheets).
- Bonus rules: Stitch = range extra + ₹1 per 1,000, not shared. Fix with 1 operator = ₹650 day wage + range bonus (replaces that day's base pay); Fix with 2–4 operators = old amount shared, paise dropped.
- Salary: base ₹19,500 (editable per operator) cut for absence and for 1-operator Fix days, plus bonus.
- Plain HTML/CSS/JS, no build step; must work offline (SheetJS vendored). Indian number format (₹, lakh grouping).
- Not yet: M-10 to M-14, supervisor and designer salaries, shared database, company and bills.

## Brand Commitments

Name: EmbOS. No company logo or brand colors; the look is a free choice (owner, 22 Nov 2026).

## Evidence on Hand

Real June 2026 production data from `6. ST PRODUCTION JUNE-26.xlsx` (540 shifts, `js/seed-june-2026.js`). No testimonials, customers or other claims exist; do not invent any.

## Product Principles

- The numbers must be right and visibly explained: every amount can show how it was calculated.
- Match the Excel the owner already knows; change the layout only when it clearly helps.
- Fast to read at a glance on a phone and on a desk screen.
- Plain words, Indian formats, no jargon.
