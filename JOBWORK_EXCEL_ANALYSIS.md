# Jobwork workbooks 2026-27: how they work

Analysis of the owner's five Jobwork Excel books (received 15 Dec 2026), written so the section can be built in EmbOS without reopening the files.

| File | Company | Sheets |
|---|---|---|
| `ST Jobwork 2026-27.xlsx` | **ST** = Shiv Trends | one per month, APRIL-26 … NOV-26 (8) |
| `SI Jobwork 2026-27.xlsx` | **SI** = Shiv Impex | one per month, APRIL-26 … NOV-26 (8) |
| `SA Jobwork 2026-27.xlsx` | **SA** = Shiv Art | one per month, APRIL-26 … NOV-26 (8) |
| `MC Jobwork 26-27.xlsx` | **MC** = Maa Chehar | one per month, April-26 … NOV-26 (8) |
| `VF Jobwork 2026-27.xlsx` | **VF** = Veer Fashion | two sheets only: `April-26 TO SEP-26` and `OCT-26 TO NOV-26` |

These are the same five companies as the Lot update register (`js/lots.js` `COMPANIES`). No defined names, no data validation, no comments, no hidden sheets, no links to other files. Every formula is a plain cell copy, a multiply, or a column `SUM`.

---

## 1. What a jobwork book is

Each row is **one delivery (bill line) of one design of one lot**, sent back to the party after the work is done. The row records:

1. **What the company charges the party** for the work: the `PARTY SELLER` block (the sale).
2. **What the company pays others** for the same pieces: one or more cost blocks to the right (Saroski / Fitting / Job work / Stitching-Cut work / Stone).

So a book is a per-lot **sale-and-cost ledger** for one company. The difference between the sale and the costs is the company's margin on that delivery. The sheet never computes this margin; it only lists both sides.

Two kinds of companies:

| Kind | Companies | Embroidery done by | Cost blocks in the book |
|---|---|---|---|
| **Own machines** | ST, SI, SA | the company's own machines (the cost of that is in EmbOS Production: salary, bonus) | **SAROSKI** (stone / diamond setting, paid to MANSI etc.) and, in April only, **FITTING** (cut work / stitching, paid to CHIRAG) |
| **Outsourced** | MC, VF | an outside **jobworker** (the lot's *khata*: GOPAL, NAVNIT, KHODAL, MUKESH, Montu, Raju Anil …) | **JOB WORK** (embroidery by the jobworker), **STICHING / CUT WORK** (NITIN, KALPESH, KIRIT …), **STONE** (saroski: MANSI …) |

---

## 2. Sheet layout

- **Row 1**: one merged title per block, for example `PARTY SELLER MAY-26`, `SAROSKI MAY-26`.
- **Row 2**: the column names.
- **Row 3 onward**: one row per bill line, in date order (mostly).
- **One empty column** separates the blocks.
- **Totals row**: a `SUM` row under the data exists only in some sheets (ST APRIL/MAY, SI APRIL/MAY, SA APRIL/MAY, MC April/May/June/July, VF first sheet). Later months have **no totals row**. In MC June and July the totals row sums only the Amount columns.
- Formatting rows go far below the data in MC (e.g. April-26 has 290 rows, data ends at row 38). Ignore empty rows.

### 2.1 Own-machine companies: ST and SI

**ST, MAY-26 onward (27 columns)**

| Block | Columns |
|---|---|
| PARTY SELLER (A–M) | A Party Name · B D.NO · C Product Name · **D SAROSKI** `=W` · **E S.C.NO** `=X` · F D. Date · G Bill No. · H E.B.No · I Plain · J Short · K Work · L Rate · **M Amount `=K*L`** |
| SAROSKI (O–Z) | **O D.NO `=B`** · **P Party Name `=A`** · **Q D. Date `=F`** · **R P-B.NO `=G`** · **S Party XL B.no `=H`** · **T Plain `=I`** · **U Short `=J`** · **V Work `=K`** · W Diamond *(typed: worker name)* · X BILL NO *(typed: worker's bill no)* · Y Rate *(typed)* · **Z Amount `=V*Y`** |

**SI, all months, and ST APRIL-26 (25 or 36 columns)**: the same, except the SAROSKI block has no `Party XL B.no`:

| Block | Columns |
|---|---|
| PARTY SELLER (A–M) | A Party Name · B D.NO · C Product Name · **D SAROSKI `=V`** · **E S.C.NO `=W`** · F D. Date · G Bill No. · H E.B.No · I Plain · J Short · K Work · L Rate · **M Amount `=L*K`** (ST April: `=K*L`) |
| SAROSKI (O–Y) | **O D.NO `=B`** · **P Party Name `=A`** · **Q D. Date `=F`** · **R P-B.NO `=G`** · **S Plain `=I`** · **T Short `=J`** · **U Work `=K`** · V DAIMOND *(typed)* · W BILL NO *(typed)* · X Rate *(typed)* · **Y Amount `=X*U`** |
| FITTING (AA–AJ, **APRIL-26 only**) | **AA D.NO `=O`** · **AB Party Name `=P`** · **AC D. Date `=Q`** · **AD Plain `=S`** · **AE SHORT `=T`** · **AF WORK `=U`** · **AG P-B.NO `=R`** · AH CUTWORK/STEACHING *(typed)* · AI Rate *(typed)* · **AJ Amount `=AI*AF`** |

The arrows run **backwards** for SAROSKI → PARTY SELLER: the worker name and the worker's bill no are typed in the SAROSKI block and copied left into `SAROSKI` / `S.C.NO`. Everything else is typed on the left and copied right.

### 2.2 Own-machine company: SA

| Block | Columns |
|---|---|
| PARTY SELLER (A–K, no SAROSKI/S.C.NO columns) | A Party Name · B D.NO · C Product Name · D D. Date · E Bill No. · F E.B.No · G Plain · H Short · I Work · J Rate · **K Amount `=J*I`** |
| FITTING (M–V, **APRIL-26 only**) | **M D.NO `=B`** · **N Party Name `=A`** · **O D. Date `=D`** · **P Plain `=G`** · **Q SHORT `=H`** · **R WORK `=I`** · **S P-B.NO `=E`** (last row `=F`) · T CUTWORK/STEACHING *(typed)* · U Rate *(typed)* · **V Amount `=R*U`** |
| SAROSKI (X–AH in April; N–X from JULY-26) | **D.NO `=B`** · **Party Name `=A`** · **D. Date `=D`** · **P-B.NO `=E`** · **Plain / Short / Work** copies · DAIMOND *(typed)* · BILL NO *(typed)* · Rate *(typed)* · **Amount `=Rate*Work`** |

SA MAY-26 and JUNE-26 have **only the PARTY SELLER block** (no saroski that month). SA SEP-26 adds an `E.B.No` copy (`=F`) in the saroski block (25 columns).

### 2.3 Outsourced companies: MC and VF (46–47 columns)

MC from May-26 and both VF sheets (MC April-26 is the same without `E.B.No`, so every column after F shifts left by one):

| Block | Columns |
|---|---|
| PARTY SELLER (A–M) | A Party Name · B Design No · C Product Name · **D Jobwork `=O`** · **E JOB C.NO `=S`** · F D. Date · G E.B.No *(VF: G Bill No.)* · H Bill No. *(VF: H Excel B.No)* · I Plain · J Short · K Work · L Rate · **M Amount `=K*L`** (OCT/NOV: `=L*K`) |
| JOB WORK (O–X) | O Jobwork *(typed: jobworker = lot khata)* · **P Design No `=B`** · **Q Party Name `=A`** · **R D. Date `=F`** · S C. No *(typed: jobworker's challan no)* · **T Plain `=I`** · **U Short `=J`** · **V Work `=K`** · W Rate *(typed)* · **X Amount `=V*W`** |
| STICHING / CUT WORK (Z–AI) | Z Cutwork Name *(typed: NITIN, KALPESH …)* · **AA Jobwork `=O`** · **AB Design No `=P`** · **AC Party Name `=A`** · **AD D. Date `=F`** · **AE Plain `=T`** · **AF Short `=U`** *(VF: "Dmg")* · **AG Work `=V`** · AH Rate *(typed)* · **AI Amount `=AG*AH`** |
| STONE (AL–AU; AK–AT in some months) | AL SAROSKI *(typed: MANSI, or `-` for none)* · **AM Design No `=AB`** · **AN Party Name `=A`** · **AO D. Date `=AD`** · AP C. No *(typed: stone challan no)* · **AQ Plain `=AE`** · **AR Short `=AF`** · **AS Work `=AG`** · AT Rate *(typed; 0 = no stone)* · **AU Amount `=AS*AT`** |

The piece counts chain left to right: Party seller → Job work → Stitching → Stone, so a fix on the left flows to every cost block.

---

## 3. Every formula, in one list

| Formula | Where | Meaning |
|---|---|---|
| `Amount = Work × Rate` | every block | the only calculation. Plain and Short pieces are **not** charged and **not** paid. |
| `=SUM(col3:colN)` | totals row (some months) | month totals of Plain, Short, Work, Amount per block |
| copy `=B`, `=A`, `=F`, `=G`, `=H`, `=I`, `=J`, `=K` | cost blocks | design, party, date, bill nos and pieces copied from the sale |
| copy back `=W` / `=X` (ST/SI), `=O` / `=S` (MC/VF) | sale block D, E | worker name and challan no shown on the sale side |
| `Rate = a + b` typed as a formula | e.g. MC July `L5 = 350+725`, ST SEP `L12 = 600+1195`, VF `L52 = 600+1215`, MC SEP job rate `W58 = 391+18`, stone `AS15 = 675+300` | a rate built from two parts. **Meaning not written in the sheet** (see Q2) |
| one-off overrides | MC SEP `T49 = I49-1`, `U68 = J68+1`, `V49 = K49+1`; MC OCT `U64 = J64+1` | the cost side counted one piece differently from the sale side. Some cost rows hold a typed number instead of the copy formula. |

No `IF`, no lookups, no rounding, no percentages, no GST. Amounts are whole rupees, except cut work at ₹10.5 a piece (MC: 53 × 10.5 = 556.5).

---

## 4. What each column means

| Column | Meaning | Values seen |
|---|---|---|
| Party Name | the party (customer) the bill goes to. A suffix like `(ST)`, `(SI)`, `(MC)`, `(VF)`, `(SA)` means **the lot came in under that other company** (Lot update "Lot in company") but this company did the work and bills it | `Lacchu Fashion (MC)`, `Romshay Fabrics (ST)`, `Rachit Fashion(ST)` |
| D.NO / Design No | design number (same as the lot's D. No. and the Thread card design) | numbers, sometimes stored as text (`'3028'`) |
| Product Name | what was worked | `SAREE (JOB)` (most), `SAREE`, `Saree (Ready)`, `DUPATTA`, `DUPATTA (EXTRA)`, `TOP DUPATTA`, `Dupatta (Ready)`, `All Over`, `All Over (TP)`, `BLOUSE`, `BLOUSE (TP)`. ST writes `SAREE(JOB)` with no space |
| D. Date | delivery date of this bill line | a date in the sheet's month (rarely an earlier one) |
| Bill No. | the company's **bill number**, one running series for the whole year per company | ST 1 → 291, SI 1 → 236, SA 1 → 157, MC 3 → 392, VF 1 → 68 |
| E.B.No / Excel B.No / Party XL B.no | a **second bill series ending in "-A"** (`2-A`, `10-A`, `37-A`, VF `8-A/26-27`). When it is filled the Bill No. is usually empty | see Q3 |
| Plain | pieces sent back **without** work (not charged) | 0–5 typical |
| Short | pieces **short / damaged** (VF calls the cost-side column "Dmg") | 0–10 typical |
| Work | pieces **worked and billed** | 1–132 |
| Rate | ₹ per worked piece | sale 285–2,480; job work 180–1,125; cut work 10.5 / 15 / 30 / 50; saroski 480–1,100 |
| SAROSKI / DAIMOND / Diamond | stone-setting worker | MANSI (almost all), MANSI F STUDIO, SHAILESH, DHARM, Akshay Stone, JAIPAL, HARESH, SAI HAND |
| S.C.NO / BILL NO (saroski) | the saroski worker's bill/challan number; many lines share one | ST 1 → 145, SI 4 → 142 |
| P-B.NO | "party bill no" = the sale Bill No. copied | |
| Jobwork | outside embroidery jobworker = the lot's **khata** in Lot update | GOPAL, NAVNIT, KHODAL, MUKESH, Montu, Raju Anil, SURESH, NIVYESH, Mukalal, VIRENDRA, Akshar, RAJU KAPO, BHAVIN BHAI |
| JOB C.NO / C. No | jobworker's challan number for this lot | numbers, `88/89`, `-` |
| Cutwork Name | stitching / cut-work worker | NITIN, KALPESH, KIRIT, Jaypal, CHIRAG |
| CUTWORK/STEACHING (Fitting) | same, April fitting block | CHIRAG |

**Pieces rule:** for a full delivery, Plain + Short + Work = the lot's pieces. A lot is often delivered in **several bill lines** (part deliveries on different days). Cross-check with the Lot update file (Oct + Nov):

| Book | Rows | Found in lot register (same party + D.No) | Plain+Short+Work = lot pcs | Lot company = this book | Khata = jobworker |
|---|---|---|---|---|---|
| MC | 136 | 53 | 29 | 43 | 36 |
| VF | 16 | 8 | 3 | 7 | 4 |
| ST | 45 | 21 | 4 | 11 | – |
| SI | 45 | 6 | 2 | 1 | – |
| SA | 46 | 12 | 1 | 7 | – |

So the link is real (same party, design, company, khata), but one lot maps to **one or more** bill lines and the pieces add up across lines, not per line. Many bill lines belong to lots from earlier months that are not in the imported register.

---

## 5. Habits and irregularities to handle

1. **Text inside names carries status**: `Jaypal paid`, `Kalpesh pa`, `CUT KALPESH`, `MANSI (Cloth)`, `Rom. Cloth`, `MANSI F`. The worker's name and a payment or extra note are mixed in one cell.
2. **Spelling and case vary**: `Gopal` / `GOPAL`, `Khodal` / `KHODAL`, `Nitin` / `NITIN`, `Indian Embroidery` / `Indian Embrodery` / `INDIAN EMBRODARY`, `Rachit Fashion Private Limited` / `Rachit Fashion Pvt Ltd (ST)` / `Rachit Fashion(ST)`. Fold them the way `lots.js` folds company and khata names.
3. **"None" is written many ways**: empty, `0`, `-`, `X`. Stone rate 0 with SAROSKI `-` means no stone on that design.
4. **Typed numbers replace formulas** in some cost cells. MC SEP job work 5,102 pieces against 4,201 on the sale side: some cost rows were typed separately.
5. **Rates typed as sums** (`=350+725`, `=600+1195`); see Q2.
6. **Totals rows missing** in most later months, and some totals cover only Amount.
7. **Titles copied wrong**: ST and SI `OCT-26` sheets say `PARTY SELLER SEP-26` / `SAROSKI SEP-26` in row 1.
8. **Yellow highlight** (`FFFFFF00`) on single cells in MC and VF (Stitching block "Design No" or "Work", Job work "Rate" or "Amount"). It is not consistent; probably a manual "checked" or "doubt" mark (see Q5).
9. **Mixed number types**: design numbers stored as text in some sheets and numbers in others; challan numbers like `88/89`, `'-'`.
10. **VF keeps several months in one sheet**; use the D. Date for the month, not the sheet name.
11. **The FITTING block exists only in APRIL-26** (ST, SI, SA), and SI/ST April fitting rates are blank, so fitting amounts are 0 there.

---

## 6. Month totals (for checking an import)

Sum of the **Work** and **Amount** columns per block, as Excel shows them.

| Book | Month | Sale work · amount | Cost blocks |
|---|---|---|---|
| ST | APR | 1,705 · ₹29,56,670 | Saroski ₹8,89,705 |
| ST | MAY | 1,259 · ₹18,22,370 | Saroski ₹4,43,025 |
| ST | JUN | 2,272 · ₹33,05,770 | Saroski ₹0 |
| ST | JUL | 1,519 · ₹26,51,715 | Saroski ₹6,36,380 |
| ST | AUG | 2,916 · ₹54,56,490 | Saroski ₹17,56,155 |
| ST | SEP | 2,146 · ₹39,67,830 | Saroski ₹11,20,260 |
| ST | OCT | 1,678 · ₹31,91,060 | Saroski ₹12,55,835 |
| ST | NOV | 616 · ₹10,75,300 | Saroski ₹2,82,300 |
| SI | APR | 1,855 · ₹29,18,330 | Saroski ₹7,88,660 |
| SI | MAY | 618 · ₹8,65,630 | Saroski ₹2,42,135 |
| SI | JUN | 537 · ₹9,09,212 | Saroski ₹0 |
| SI | JUL | 3,196 · ₹43,11,118 | Saroski ₹11,90,345 |
| SI | AUG | 2,234 · ₹38,35,720 | Saroski ₹11,89,515 |
| SI | SEP | 1,953 · ₹36,14,745 | Saroski ₹11,46,565 |
| SI | OCT | 2,099 · ₹40,48,390 | Saroski ₹13,78,555 |
| SI | NOV | 444 · ₹8,73,860 | Saroski ₹3,02,345 |
| SA | APR | 1,147 · ₹24,47,805 | Fitting ₹17,205 · Saroski ₹0 |
| SA | MAY | 371 · ₹8,14,510 | none |
| SA | JUN | 493 · ₹8,51,425 | none |
| SA | JUL | 1,417 · ₹27,16,844 | Saroski ₹1,64,125 |
| SA | AUG | 1,638 · ₹31,64,540 | Saroski ₹9,53,060 |
| SA | SEP | 1,133 · ₹23,67,340 | Saroski ₹4,03,530 |
| SA | OCT | 1,596 · ₹33,63,210 | Saroski ₹14,44,615 |
| SA | NOV | 847 · ₹14,88,645 | Saroski ₹4,02,060 |
| MC | APR | 1,852 · ₹17,54,240 | Job ₹11,54,873 · Cut ₹42,596 · Stone ₹1,79,915 |
| MC | MAY | 2,532 · ₹23,04,700 | Job ₹13,80,823 · Cut ₹59,498 · Stone ₹2,68,850 |
| MC | JUN | 3,606 · ₹21,03,258 | Job ₹12,34,417 · Cut ₹96,180 · Stone ₹1,52,060 |
| MC | JUL | 1,168 · ₹17,95,000 | Job ₹10,01,774 · Cut ₹31,368 · Stone ₹4,05,915 |
| MC | AUG | 1,922 · ₹31,78,430 | Job ₹16,93,129 · Cut ₹60,714 · Stone ₹8,64,415 |
| MC | SEP | 4,201 · ₹64,36,285 | Job ₹35,55,806 (5,102 pcs) · Cut ₹1,40,988 · Stone ₹17,62,160 |
| MC | OCT | 4,951 · ₹70,84,680 | Job ₹39,76,223 · Cut ₹1,64,096 · Stone ₹19,51,660 |
| MC | NOV | 2,322 · ₹23,89,600 | Job ₹14,47,215 · Cut ₹49,852 · Stone ₹2,43,450 |
| VF | APR–SEP | 2,669 · ₹44,04,370 | Job ₹25,14,888 · Cut ₹86,385 · Stone ₹10,61,035 |
| VF | OCT–NOV | 879 · ₹14,52,280 | Job ₹7,85,535 · Cut ₹33,810 · Stone ₹3,86,708 |

Bill line counts: ST 311, SI 251, SA 176, MC 440, VF 75 (1,253 in all).

---

## 7. How to build it in EmbOS

### 7.1 Data model (one shared list, like Lot update)

One **bill line** = one row of a book:

```
{ id, company: "ST"|"SI"|"SA"|"MC"|"VF",
  date, party, partyFrom: "ST"|… (the "(ST)" suffix, else ""), dno, product,
  billNo, ebNo,                       // the two bill series
  plain, short, work, rate,           // sale; amount = work × rate
  costs: [                            // 0..n cost lines, each amount = work × rate
    { kind: "saroski"|"fitting"|"job"|"cutwork"|"stone",
      worker, challan, work, rate, note } ],
  lotId? }                            // link to the Lot update lot when found
```

- The **cost work defaults to the sale work** (the Excel copy formulas) but can be changed per cost line (the Excel overrides).
- **Rate parts**: store `rate` as the total; optionally keep `rateParts: [350, 725]` so the "a + b" habit survives (see Q2).
- **Status words** in names (`paid`, `Cloth`) go to their own fields (`paid: true`, `note`), not the name.

### 7.2 Calculations

- Sale amount = work × rate. Cost amount = cost work × cost rate.
- **Margin** per line = sale − all costs. This is new: the Excel never shows it, but it is what the owner wants from these books.
- Month and company totals: sale, each cost kind, margin; work / plain / short pieces.
- Per-worker totals (MANSI, NITIN, GOPAL …) = what is owed to each worker in the month, from the cost lines. With challan / bill numbers this becomes a payable list per worker.
- Per-party totals = what each party is billed in the month (by Bill No. and by "-A" bill).

### 7.3 Pages (inside Lot update, or its own section)

1. **Bill register**: one row per bill line, the sale columns; filter by company, month, party, design; the costs shown in a fold-out under the row.
2. **New bill line**: party, design, product, date, bill no (next number suggested per company), pieces, rate; the cost lines prefilled from the company kind (ST/SI/SA → Saroski; MC/VF → Job work + Cut work + Stone) with the work copied, worker names suggested from earlier lines.
3. **From a lot**: in Lot update, a "Bill this lot" action prefills party, design, company and khata (= jobworker for MC/VF), and keeps Plain + Short + Work equal to the lot's pieces across its bill lines.
4. **Month sheet per company**: the same blocks as the Excel (Party seller | cost blocks), with totals that never go missing, plus a margin column.
5. **Worker sheet**: per worker and month, every line, pieces, rate, amount, challan numbers, paid or not.
6. **Import**: read the five books (all months), map columns by **header name** (the layouts differ by company and month), fold names, keep typed overrides, and check against the totals in section 6.
7. **Excel export**: one sheet per month per company in the same block layout, with live formulas, so the owner's books keep working.

---

## 8. Questions for the owner

1. **Margin**: should the app show the margin (sale − job work − cut work − stone − saroski) per line, per party and per month? For ST/SI/SA, should the embroidery cost from Production be included?
2. **Rate as a sum**: what are the two parts in `350 + 725`, `600 + 1195`, `391 + 18`, `675 + 300`? For example 350 = stone or extra, and 725 = embroidery? Should the app keep both parts?
3. **E.B.No / Excel B.No ("10-A")**: what is this second bill series? Is it a bill without GST, or an estimate? Does it have its own running number per company?
4. **Plain and Short**: Plain = returned without work, Short = short or damaged, and neither is charged or paid. Correct? Should Short be recorded against the jobworker (deduction)?
5. **Yellow cells** in MC and VF: what do they mean (checked, paid, doubt)?
6. **"paid" in names** (`Jaypal paid`, `Kalpesh pa`): should the app track paid / unpaid per worker bill?
7. **Party suffix "(ST)"**: is this always the company the lot came in under (Lot update "Lot in company")?
8. **Fitting block** (April only): is fitting still done? Where is it recorded after April?
9. **GST**: none of the books has GST. Is GST added on the printed bill elsewhere, or not needed here?
10. **Which months to import**: all of April–November, or only from a chosen month?

---

## 9. Built (19 Dec 2026): decisions taken

The owner said "figure it out like an expert", so the questions in section 8 were answered like this:

1. **Margin**: shown per line, party, company and month (sale − all costs). ST/SI/SA margin is before the machine cost (Production keeps salary and bonus).
2. **Rate as a sum**: the total is the rate; the parts are kept and shown ("350 + 725").
3. **E.B.No**: kept as its own field next to Bill No.; the next Bill No. is suggested per company and financial year.
4. **Plain and Short**: stored, never charged, never paid.
5. **Yellow cells**: not imported.
6. **Paid**: every cost line has paid / not paid; "paid" / "pa" in a worker name marks it paid on import. Workers to pay shows paid and still to pay.
7. **"(ST)" suffix**: stored as "lot came in under".
8. **Fitting**: a cost kind any company can use.
9. **GST**: not added.
10. **Months**: every month sheet of a book is imported; a book read again replaces its own lines.

Amounts typed by hand in the Excel (10% discounts, lump sums with no rate: MC Jun, MC Sep, SI Jun) are kept as typed, so every month's money equals the Excel. Files: `js/jobwork.js` (logic + import), `js/jobwork-ui.js` (pages), `tests/jobwork.test.js`.

Not built yet: Excel export of the month sheets, and "Bill this lot" from a Lot update delivery.

## 10. Sheet view (built 22 Dec 2026)

Owner: "just like the original Jobwork books, a sheet view like Machine sheets". The **Sheet** tab (first page of Jobwork) shows one company's month exactly in the book's block layout of section 2 (MC / VF: Party seller, Job work, Stitching / cut work, Stone; ST / SI / SA: Party seller, Saroski, plus Fitting when used), with the same column names and a totals row that never goes missing. Copy-formula cells are grey and read-only; typed cells are edited one at a time (Excel keys). Cost pieces follow the sale pieces unless typed differently (the Excel overrides). Rows keep the book order (import order). Month totals checked against section 6.

## 11. Sale and purchase only (25 Dec 2026)

Owner: "job work goal is to see how much sales and purchase, that's it, just like the original sheet". Changed:

- Margin removed everywhere (section 9 decision 1 is withdrawn). `Jobwork.margin` and `totals().margin` are gone.
- "Paid out" is called **Purchase**.
- **Workers to pay** removed completely (`Jobwork.workers`, `Jobwork.setPaid`, the page, its nav count). Section 9 decision 6 is withdrawn: no paid / not paid on screen. The `paid` flag read from "pa" / "paid" after a worker name is still stored (so old data and the import stay the same) but never shown.
- **Month sheet** page replaced by **Year** (`Jobwork.yearSheet(d, co, fy, month)`, `Jobwork.years(d)`): one financial year, all months or one, by month, company and party.
- Cut work and Stone stay (they are purchase in the MC and VF books).
- 25 Dec 2026 (later): Year page renamed **Dashboard**; filters Party, Jobworker, Work (`Jobwork.yearSheet(d, co, fy, month, { party, kind, worker })`, `Jobwork.yearChoices`), plus a ranked Jobworkers list (`yearSheet().workers`). Jobworker / Work filters count only that purchase; the sale is of the bills that had it.

## 12. Rate in Lot update (25 Dec 2026)

Owner asked for the Jobwork rate in Lot update. Checked on the real files (1,253 bill lines, 1,048 lots):

- The rate belongs to **party + design**: 92% of party + design pairs have one rate (95% with the company too); by design alone only 61%.
- Party names differ between the books ("ROMSHAY" / "ROMSHAY FABRICS", "LACCHU" / "LACCHU FASHION"). Exact names match only 49 lots. `Jobwork.rateIndex(d)(party, dno, company)` matches equal names, then one name starting with the other, then the same first word, each only when it points to one party; "PVT LTD" is ignored. Result: **711 of 1,048 lots** get a rate (100 of them have more than one rate used; the latest bill is shown, the company that did the work first).
- Recent lots (Oct to Dec) match less, because they are not billed yet; a repeat design still shows its last rate.
- Lot update shows Rate and Amount (PCS × rate) read only; the rate is changed in Jobwork.
- Later the same day: the owner confirmed the Jobwork party names are the original ones. `PARTY_MATCH` in `js/jobwork.js` links each Lot update spelling to its Jobwork name (lookup only; Lot update names and saved lots are unchanged). 790 of 1,048 lots get a rate. Still no rate: RK HOUSE, RK, R V FASHION, MAA CHEHAR (not in Jobwork), and designs never billed to that party.

