# EmbOS change log

Every change, newest first, in plain words. One line per change.
Each entry says the date, the version (the `v=` tag in index.html) and whether it is live.

## 2 Jan 2027

- v=2027-01-02d · not live — A new delivery in Lot update makes its bill line in Jobwork by itself (owner), for all 5 companies, outside khatas too: company, party as Jobwork writes it, design, date, product, bill number, pieces, rate. Each part delivery has its own line. Changing the delivery or the lot changes the line (only what was changed; purchase details and corrections typed in Jobwork stay); deleting it deletes the line, and asks first when the line has purchase details or a paid bill. Deliveries saved before this version are left alone.
- v=2027-01-02d · not live — No double bills: when Jobwork already has the bill (same company, party, design and number), the delivery is joined to that line and nothing is added. Importing a Jobwork book joins it the same way. Search counts such pieces once.
- v=2027-01-02d · not live — Jobwork Sheet marks "Bill no. missing" and "Rate missing" on those lines, with a line above the sheet that goes to the next one. A bill number typed in Jobwork comes back to the delivery. A lot with no company cannot go; "Add to Jobwork" in the delivery window sends it later.

- v=2027-01-02c · live — A machine with its own amounts can have more or fewer bonus steps (owner): "+ Add step" under the table and × on a line. 1 to 12 steps; a new step goes on by the same jump as the lines above it. Works for the M-1 to M-9 type, the M-10 type and SA. The other machines keep their steps.

- v=2027-01-02b · live — New machines can be added on screen, in ST and in SA (owner). Staff & Rates → Machines → Add machine, or "+ Add machine" beside the machine tabs: number, name, start month, which machine it is like, same pay or its own amounts, and a pay check before saving. ST machines use the ST formulas, SA machines the SA formula. The machine is then in New entry, Machine sheets, Dashboard, Salary, Upaad, Excel and backup. Its pay can change from a month on (older months stay), and it can be stopped and started again. A machine with shifts cannot be deleted.
- v=2027-01-02b · live — Shifts of a machine the software does not know are no longer left out silently: Dashboard and Salary show a red line, and the Excel import says which machine sheets will not come in, both with an Add button. Replacing a month from an Excel that has no sheet of an added machine keeps that machine's shifts.
- v=2027-01-02b · live — Pay of all existing machines is the same as before: every bonus, salary and Excel cell of four test months compared with the old version.

- v=2027-01-02a · live — The Thread card part of a lot has a Note box (owner). What is typed there prints in the NOTE box of the card, in Preview and Print. It starts with the design's note from Thread cards, if there is one. It is only for this print: it is not saved, and the lot's own note still does not print on the card.

## 30 Dec 2026

- v=2026-12-30d · live — SA Dashboard: the machine boxes show salary + bonus, not only bonus (owner). Hold the mouse on a box to see the two parts. At the right: Basic, Total bonus and a new Total. The bottom row and the machine bars are salary + bonus too. Paid holidays and paid leave belong to no machine, so they are only on the Salary page. Display only: no pay changes, and ST is as before.

- v=2026-12-30c · live — The top bar has a search box instead of the search icon (owner), the same as on the start page: type a party, design, challan or bill number and the results open. The phone keeps its Search button in the bottom bar.

- v=2026-12-30b · live — The printed Matching card is exactly half of A4 (owner). Every card is the same size, 198 × 136.5 mm, with 6 mm free on all four sides of the half sheet; before, the height changed from design to design and the space was uneven.

- v=2026-12-30a · live — Upaad has its own tab in Production, next to Staff & Rates (owner). The Upaad button on the Dashboard is gone, and the start page lists Upaad too. The page itself works as before.

## 29 Dec 2026

- v=2026-12-29e · live — Jobwork shows Paid, Part paid or Pending beside each bill number, in the Sheet and in a party's ledger (owner). It is read from Outstanding every time, so a deposit that fits, Mark paid and Undo show at once. Nothing is typed or saved in Jobwork, and no payment amounts are shown.
- v=2026-12-29e · live — Outstanding opens quickly with many deposits: matching 150 deposits took 13 seconds, now 0.2.

- v=2026-12-29d · live — One backup file holds both firms (owner). Download backup saves Production of ST and SA together with lots, jobwork, statements, outstanding and thread cards, whichever firm is open; before, it had only the open firm. Restore brings everything back at once and says what is in the file first. Older one-firm files still work and leave the other firm as it is. A damaged file changes nothing. The Excel backup is still Production of the open firm, and its name says so.

- v=2026-12-29c · live — Soft top bar (owner: too much contrast and brightness). The first row is a deeper cream instead of dark blue, the second row a pale tint of the section colour, with text and icons in the section colour. The open tab has a thin line in the section colour, no bright yellow edge. Search icon and counts are pale. Same on the phone bar and the Backup menu.

- v=2026-12-29b · live — Design dashboard has more room (owner: it looked cluttered). The list fills the window down to the bottom, text is bigger with more space between lines and designs, and there are four wide columns. The Front, Sleeve and Allover columns, nearly always empty, are gone from the mixed list: an Allover Blouse design writes them with their names in its own lines. With the filter Allover Blouse they are columns as before. New design and Load MAIN.xlsx are beside the title.

- v=2026-12-29a · live — New lot has a Rate column (owner). Old design of the party: the rate fills by itself, from the last Jobwork bill or an earlier lot, the newest one. New design: the box is empty and says "New: type the rate"; that rate is remembered for the next lot. A typed rate is never written over; emptying the box brings the known rate back. The lot window has a Rate box too. The register, Waiting and Delivery use the typed rate; a rate that came from Jobwork keeps following Jobwork.

## 28 Dec 2026

- v=2026-12-28p · live — Outstanding shows the unpaid bill numbers on each party line, without opening it (owner).

- v=2026-12-28o · live — Outstanding opens without a password (owner). Statements Dashboard and Sheet stay locked. The line "₹… came on … for bill …" is a bank amount, so it shows only after the Statements password.

- v=2026-12-28n · live — Outstanding is no longer inside Statements (owner): it opens only from the top bar. Statements has Dashboard and Sheet. On the phone, where the bar has no place for it, it stays as a tab in Statements.

- v=2026-12-28m · live — The cream background is lighter everywhere, start page included (owner). Panels, total rows and lines are a little lighter with it.

- v=2026-12-28l · live — Outstanding uses quiet colours that suit the cream background (owner): black text on white and cream, thin borders, no plum, red or green blocks. Only the word Paid is green.

- v=2026-12-28k · live — Top bar order (owner): Lot update, Jobwork, Production, Statements, Outstanding, then the search icon.

- v=2026-12-28j · live — Outstanding is in the top bar, next to the search icon (owner): one click from any section. It asks for the Statements password as before. It also stays as a page inside Statements; on the phone it is only there.

- v=2026-12-28i · live — Background of every section is the cream of the start page (owner; it was mint). Panels are pale cream, lines and borders warm brown. Tables stay white, section colours stay the same, printed pages are unchanged.

- v=2026-12-28h · live — Search icon in the top bar, right after Statements (owner). It opens the same search as Ctrl+K. The phone keeps Search in its bottom bar.

- v=2026-12-28g · live — Search suggests while typing: party names ("lacch" shows LACCHU FASHION) and design numbers ("lacch 28" shows its designs starting with 28). Names spelled differently are found too: laachu, lachu, lacchufashion, fashion lacchu. A line says so when the name is only similar. Numbers are never guessed.

- v=2026-12-28f · live — Search made simple (owner). One list, one row for each lot: party, design number, lot position (Waiting, On program with the khata, Part delivered, Delivered, returned) and, when delivered, the company and bill number. Search by party, design, party challan or bill number. When a lot has no delivery typed in Lot update, its bill is found in Jobwork by party and design. A click opens the lot. Removed from search: tabs, answer panel, jobworkers, job challans, thread colours, notes, statements and the "check this" lists.

- v=2026-12-28e · live — Jobwork dashboard: the Purchase column is removed from the Parties table (owner). It was only shown there; the data, the Purchase total on top and the Sheet are unchanged.

- v=2026-12-28d · live — A design has a Note (last step of the design editor). It is saved with the design and prints in the NOTE box of every card of that design, also from Lot update. In Matching card it fills the Note box, where it can be changed for one card only. Copying a design copies it; loading MAIN.xlsx again keeps it.

- v=2026-12-28c · live — Matching card has a Note box again (owner). What is typed there prints in the NOTE box of the card; left empty, the box prints empty for hand writing. Nothing fills it by itself, and choosing another design or New card clears it. Cards printed from Lot update have an empty NOTE box (28d: unless the design has a note).

- v=2026-12-28b · live — Jobwork dates are DDMMYY everywhere: type 281226 (or 28, 2812, 28-12-26) and it shows as 28-12-26. Same in the Sheet cell, the bill window (it had the browser's month-first date box) and the party ledger.

- v=2026-12-28a · live — Sections are in the owner's order: Lot update, Jobwork, Production, Statements. Same order in the top bar, the phone bar and on the start page. The keys follow it: Alt+1 Lot update, Alt+2 Jobwork, Alt+3 Production, Alt+4 Statements.

## 27 Dec 2026

- v=2026-12-27k · live — Outstanding made simple (owner: "too complex"). One list: party, how many bills are not paid, and the amount. Click a party to see its bills, each with one button, Mark paid (or Undo). A bill is marked paid by itself when a deposit has the same party, bill number and amount. Removed: the deposit box, the choose-bills window, Billed / Received / Less, Paid tab and search.
- v=2026-12-27j · never live, replaced by 27k — New page Outstanding in Statements (key 3): bills not paid yet, by party, with number, date, age and amount. Billed − Received − Less = Outstanding, for all companies or one. Bills come from Jobwork; you choose which bills each deposit paid (the app suggests them, and one button matches those that fit exactly). Paid less: the rest is still to come, or the bill is closed as a discount. Also: add an old bill, mark a bill paid by hand, set a deposit aside as not a bill payment. Importing a statement again keeps the choices. Jobwork itself is not changed.
- v=2026-12-27i · live — Upaad can be more than the pay (it was refused before). The app asks first; the extra is cut from next month, and on until it is paid back. Pay 20,000 and upaad 30,000: pay is 0 and 10,000 goes to next month. Shown on the Upaad cards, the Give window, Salary, the Upaad slip and the Excel Advances sheet (new columns From Last Month and To Next Month). Net pay never goes below 0.
- v=2026-12-27h · live — Statements dashboard redesigned. Each company is a tile with its balance. The totals read as one sum: Opening + Deposit − Withdraw = Balance. Green is money in, red is money out, plum is the balance. The Companies table shows only when two or more companies have a statement. Money from and Money to show their total. The Sheet page uses the same colours.
- v=2026-12-27g · live — Page tabs are folder tabs on a strip in the section colour; the open page joins the page below. Statements has a lock screen with 4 boxes and a number pad; it opens by itself after the 4th digit.

- v=2026-12-27f · live — Owner keeps the current theme (none of the three looks in design/reference.html). It is polished instead: text one step less bold and a little wider, headings no longer in capitals, every table white, and the line under page titles is plain text. Colours and printed pages unchanged.
- v=2026-12-27e · repo — Added design/reference.html: three looks (Ink, Cobalt, Madder) on four screens for the owner to choose from. The app is not changed. `design` and `.impeccable` are never uploaded.
- v=2026-12-27e · live — Bold borders where they help: input boxes, buttons, tables, panels, windows, total rows, and a clear line where a new lot starts. Normal rows keep thin lines. Printed pages unchanged.
- v=2026-12-27d · live — Search box removed from the top bar. Search is on the start page (press the logo) and Ctrl+K. Phone keeps Search in the bottom bar.
- v=2026-12-27c · live — Search redesigned: matches on the left by kind (each with its own colour and name), the answer on the right at once. The answer starts with Came in, Waiting, On program, Delivered, Billed pieces. Tabs show one kind only. Plain words, no "bill line".
- v=2026-12-27c · live — Start page redesigned: big search box in the middle, ready to type, then the four sections with their pages as buttons (one click to any page). Keys on it are now Alt+1 to 4, because digits go into the search.
- v=2026-12-27c · live — Top bar shows a search box in place of the Find button.
- v=2026-12-27b · live — Left menu removed. Production, Lot update, Jobwork, Statements, Find and Backup are in the top bar, so every page uses the full width. Firm, month and import moved to the second row, next to the Production pages. Phone keeps the bottom bar. Alt+1 to 4 and Ctrl+K work as before.
- v=2026-12-27a · live — New look on every page: rounded corners, 8 text sizes (13 to 48 px, was 33), more even spacing, shorter page heads.
- v=2026-12-27a · live — Lot update fills the screen: counts, search and filters in one short bar, one scroll bar, better columns. A laptop (1366 x 680) shows 8 full lots, was 2. "No thread card" is now a small thread icon (hover shows the words). New lot uses the full width.
- v=2026-12-27a · live — Dashboard, Jobwork and Statements filters take less height.
- v=2026-12-27a · live — Fixed: New entry opened with a blank cover over it (start page style had the same name, since the start page was added).
- v=2026-12-27a · live — Fixed: Staff & Rates, the total column covered the 2+ operators boxes on a laptop.
- Printed thread card, machine sheet PDF and Upaad slip are unchanged.

## 26 Dec 2026

- v=2026-12-26u · repo — Commit email set to the Vercel account's, because Vercel blocked the upload (see GIT.md).
- v=2026-12-26u · live — New two-tone icons (Phosphor, free MIT licence) on the start page, left rail, page tabs and section tile.
- v=2026-12-26t · repo — Added MACHINE_QUESTIONS.md: owner questions to answer before building new machines.
- v=2026-12-26t · repo — Added MACHINE_PLAN.md: plan for adding new machines on screen (ST and SA). Not built.
- v=2026-12-26t · repo — Added GIT.md: repo link, steps after a change.
- v=2026-12-26t · repo — Project put under git, private GitHub repo `embos`. Every change is committed and pushed from now.
- v=2026-12-26t · live — Statements asks for a password to open (again after leaving the section or reloading); Find hides statement lines while locked. Screen lock only: data and backup files are not encrypted.

- v=2026-12-26s · live — New section: Statements (start page card, left rail, Alt+4). Dashboard (balance, deposit and withdraw by company, month and name) and Sheet like the Excel (Deposit | Withdraw, opening carried over). Type entries or import a statement Excel saved without its password. In Find and in Backup. 19 `v=` tags now.

- v=2026-12-26r · live — Delivery window: a saved delivery can be changed (pencil button); party challan, D. No. and PCS can be changed there. Lot pieces can no longer be set below the pieces already delivered (lot window too).

- v=2026-12-26q · live — Delivery window: Product box (SAREE (JOB), DUPATTA, DUPATTA (EXTRA) and the other Jobwork names; a new one can be typed). Pre-filled from the design's last delivery or Jobwork bill; shown in the delivery history.

- v=2026-12-26p · live — Delivery window: company shown at the top; a line says when the pre-filled Rate comes from another company's bill.

- v=2026-12-26o · live — Delivery window: optional Rate box (filled with the last Jobwork rate; empty for a new design). The typed rate shows in Lot update Rate and Amount for that lot, and in the delivery history. It is not written into Jobwork.

- v=2026-12-26n · live — New lot, Lot details: the five boxes line up (Party challan number sat lower because its label took two lines).

- v=2026-12-26m · live — Jobwork: Dashboard is now the first page (opens first, key 1), Sheet second (key 2).

- v=2026-12-26l · live — Jobwork Dashboard: Companies panel removed; Parties table is full width. Company buttons at the top still filter.

- v=2026-12-26k · live — Find box redesigned: compact rounded box that grows with its results, search icon, Esc key button, "Try" chips with real words from the data, icons on each result.

- v=2026-12-26j · live — Find button on the left rail is highlighted (amber tile).

- v=2026-12-26i · live — New: Find (Ctrl+K, or the magnifier on the left rail). One search over Lot update, Jobwork and Thread cards: design number ("2887 LIGHT" shows under 2887), party, party challan, bill / E.B. number, khata, jobworker, job challan, thread colour, notes. Design and party pages, links to the lot window, bill line window, party ledger and design card, and a "Check these" list. Read only. See SEARCH_PLAN.md.

- v=2026-12-26h · live — Lot update Rate: party RATANRAJ now reads RATNARAJ CREATION's bills, and RK reads R.K.TEXTILE's (lookup only, no names changed). 4 more lots get a rate on the Downloads files (790 → 794 of 1,048).
- v=2026-12-26g · live — Jobwork Dashboard: Jobworkers list removed (the Jobworker filter in the top bar stays). With a party picked, the Parties table takes the full width.
- v=2026-12-26f · live — Jobwork Dashboard party ledger: "‹ Back" button (and Esc) goes back to all parties, at the place you picked the party. Picking a party in the Parties list now jumps up to its ledger.
- v=2026-12-26e · live — Jobwork Dashboard: with a party picked, the Companies list is hidden (the party ledger already shows each firm). Clear the party and it comes back.
- v=2026-12-26d · live — Lot window: Save with an empty Khata now clears the program date and keeps the lot waiting, so the other changes (D. No. …) save. Before, the Program button filled today's date and Save stopped with a khata message shown at the bottom of the window.
- v=2026-12-26c · live — Print card a little smaller so it stays in the top half of A4: print text .52 → .48 of a row, thread names and column heads .95em → .9em (4+ columns .85 → .8), card fitted to 134 mm (was 138.5) and short cards filled to 132 mm (was 136). Checked all 153 MAIN.xlsx designs × 4 blouse modes: tallest 134 mm.
- v=2026-12-26b · live — Thread card NOTE box always prints empty (for writing by hand). Cause of the auto-filled note: the design editor's Note box and the Lot update dialog's Note box both had id `edNote`; once a lot was opened, saving a design copied that lot's note (e.g. "No khata in the Excel") into the design. Removed: the Note step in the design editor, the NOTE input in Matching card, the stored design note (old ones are dropped on load).
- v=2026-12-26a · live — Jobwork: Bills page removed (nav, panel, its search / company / month filters, key hint). Jobwork now has Sheet (key 1) and Dashboard (key 2); the line count moved to Sheet. Old #jobs/bills links open the Sheet. Kept: New bill line, Import, the bill line dialog (opens from Dashboard ledger rows), all data and logic in jobwork.js.

## 25 Dec 2026 · today in short (all live at v=2026-12-25n)

- Print card: blouse box only when a blouse thread is printed; bigger needle-table text; short cards fill half A4 (bigger NOTE box).
- Jobwork: sale and purchase only (margin, Workers to pay, paid ticks removed; "Paid out" = Purchase). Cut work and Stone kept.
- Jobwork Dashboard (was Month sheet, then Year): year + month, company, Party, Jobworker and Work filters; Companies, Jobworkers and Parties lists (click to filter); party Ledger per firm. No charts, no bars, no Bill lines figure, no Purchase by kind.
- Jobwork Bills: separate Pieces and Rate columns. Jobwork Sheet: month by month (the year-first try was undone).
- Lot update: Rate and Amount columns from the Jobwork books (party + design), Lot update names linked to the Jobwork names for the lookup only.
- Lot update and Jobwork tables: bigger, highlighted column names.
- Started this change log. Party name list sent to the owner (names that differ between Lot update and Jobwork).
- Decided, no code: moving to Cloudflare later is safe with the two backup files; details in CLOUD_DATA_PLAN.md (25 Dec 2026).

## 25 Dec 2026 · v=2026-12-25n · live

- Table column names easier to read in Lot update (Lot register, Waiting, Delivery, Month sheet, New lot lines, delivery history, thread card table) and Jobwork (Bills, Dashboard, ledger): bigger (15px) white bold text on a solid head in the section colour (Lot update petrol, Jobwork green). Print keeps a light grey head.

## 25 Dec 2026 · v=2026-12-25m · live

- Jobwork Dashboard: no charts or bars (owner: "no visualization"). The "Sale by month" chart and the small share bars under companies, jobworkers and parties are removed; figures and tables stay. Pick a month with the Month box.

## 25 Dec 2026 · v=2026-12-25l · live

- Jobwork Sheet: back to **month by month** like before (owner: the old way is right). ‹ month › stepper, month box, and a list of months that have rows; opens on the latest month. The year-first filter (v=2026-12-25d) is removed from the Sheet. The Dashboard keeps its year filter.

## 25 Dec 2026 · v=2026-12-25k · live

- Jobwork: **Bill lines** figure removed (Bills page and Dashboard). Dashboard strip = Sale, Purchase, Pieces billed.
- Jobwork Bills: "Pieces × rate" split into two columns, **Pieces** (plain / short under it) and **Rate** (rate parts like 350 + 1830 under it).

## 25 Dec 2026 · v=2026-12-25j · live

- Jobwork Dashboard: choose a party (Party box or click a party row) and a **Ledger** shows what each firm (ST, SI, SA, MC, VF) sold to that party: Date, Bill No., E.B.No, D. No., Product, Work, Plain, Short, Rate, Amount, oldest first, a total per firm and a total for all firms. Click a line to open the bill. Follows the year and month filter.
- Jobwork Dashboard: **Purchase by kind** panel removed. The month chart now shows **sale only** ("Sale by month").

## 25 Dec 2026 · v=2026-12-25i · live

- Lot update Rate: Jobwork party names are the original ones. A fixed list links each Lot update spelling to its Jobwork name (ABHAR → AABHAR VASTRAM, LACCHU → LACCHU FASHION, GOROJI → SHREE GORAJI FASHIONS, MAHADEV → MAHADEV LIFESTYLE, PARVATI → PARVATI FABRICS …), used only to find the rate. Lot update names are not changed. Real files: 790 of 1,048 lots now get a rate (was 711).

## 25 Dec 2026 · v=2026-12-25h · live

- Lot update: new **Rate** and **Amount** columns in Lot register, Waiting and Delivery. Rate comes from the Jobwork books: that party's last bill of the same design (the company that did the work first). Amount = PCS × rate. Hover a rate to see the bill; "2 rates" means the design was billed at more than one rate. "—" = no Jobwork bill yet, or the party name is not clear. Register total and the Waiting line show the amount too.

## 25 Dec 2026 · v=2026-12-25g · live

- Print card: always fills the top half of A4. Cards with few needles (1 to 7) keep their needle rows the same and the NOTE box grows to the bottom (1 needle: NOTE about 72 mm). Long cards unchanged.

## 25 Dec 2026 · v=2026-12-25f · live

- Jobwork: the **Year** page is renamed **Dashboard** (tab, title, start page).
- Jobwork Dashboard: new filters **Party**, **Jobworker** and **Work** (Job work, Cut work, Stone, Saroski, Fitting), next to company, year and month. "Clear filters" resets all.
  - Party = only that party's bills.
  - Jobworker / Work = purchase of only that work or that person; sale = the bills that had that work.
- Jobwork Dashboard: new **Jobworkers** panel (who got the purchase, biggest first, top 10 + Show all). Click any row in Companies, Purchase by kind, Jobworkers or Parties to filter by it; click again to undo.

## 25 Dec 2026 · v=2026-12-25e · live

- Jobwork Year page redesigned as a dashboard: figure strip (Sale, Purchase, Pieces billed, Bill lines), a 12-month chart of sale and purchase (click a month to filter, click again for the whole year), Purchase by kind with share bars, Companies list (click to filter), and a ranked Parties table (top 12, "Show all"). Works on phone.

## 25 Dec 2026 · v=2026-12-25d · live

- Jobwork Sheet: filter by **financial year first** (‹ FY 2026–27 ›), then a Month box under it: "Whole year" or one month (Apr–Mar, with the row count). Opens on the whole year, month by month. Add row works after a month is chosen.

- Jobwork: shows only sale and purchase, like the books. "Paid out" is now called **Purchase** everywhere.
- Jobwork: **Margin** removed everywhere (Bills, Year page, Sheet line, bill dialog, saved message). The coloured sale split bar is gone too.
- Jobwork: **Workers to pay** page removed completely. Paid ticks are gone from the bill dialog. ("pa" after a worker name in the Excel is still kept in the data, never shown.)
- Jobwork: **Month sheet** page is now **Year**: one financial year (Apr–Mar), Month box "Whole year" or one month, company buttons. Shows sale, purchase and each kind (Job work, Cut work, Stone, Saroski, Fitting), then tables by month, by company and by party. Old #jobs/month links open Year. Keys 1–3 for the pages.
- Jobwork: Cut work and Stone kept as they were (owner).

## 25 Dec 2026 · v=2026-12-25b · live

- Print card: bigger text in the needle table. Column names (Pallu ---- SKT, C, blouse columns) bigger and bold; thread names bigger. Very long names on 12–18 needle cards make the rows a little lower so the card still fits half A4.

- Print card: the blouse name box at top right (Patta Blouse / Back Blouse / Allover Blouse) shows only when a blouse thread is printed. No blouse thread = no box; the head fields take the space. Allover cards never show it.

## 23 Dec 2026 · v=2026-12-23j · live

- Thread cards, design editor: each blouse mode shows only its own columns. No more "(not printed)" or "(other)" columns.
  - Patta Blouse: Pallu / SKT, C Pallu, Patta Blouse.
  - Back Blouse: Pallu / SKT, C Pallu, Back Blouse.
  - Allover: Pallu / SKT.
  - Allover Blouse: Pallu / SKT, C Pallu, Front Blouse, Back Blouse, Sleeve 1, Sleeve 2, Allover.
  - Threads typed in another mode stay saved, hidden; they show again when that mode is picked.

## 22 Dec 2026 · v=2026-12-22e to v=2026-12-23h · live

- Thread cards, counts: X allowed in any count box (C-PALLU, BLOUSE, PALLU, SKT) = not worked; left off the print card.
- Thread cards: Design dashboard no longer flags "No Patta / Back Blouse threads".
- Thread cards: a design saves with only Pallu / SKT threads (no blouse thread needed). Allover still needs a Pallu / SKT thread.
- Jobwork Sheet: bigger text and rows (easier to read).
- Jobwork: new **Sheet** tab (first page). Shows a company's month like the original Jobwork Excel book: same blocks, same columns, totals row. Grey cells are formulas (read-only); typed cells edit one at a time with Excel keys. Details: JOBWORK_EXCEL_ANALYSIS.md section 10.
- Print card: the lot note (e.g. DARK COL) is no longer printed in the NOTE box; the box stays empty for hand writing.
- Print card: shows only thread columns that have a thread, in every mode. Smaller thread text; counts strip fits on one line.

## 19–20 Dec 2026 · up to v=2026-12-20m · live

- Upaad PDF slip per employee: machines worked (shifts and money per machine), the month's pay, upaad taken and pay left. Works per firm. No signatures; no "PDF of all" button.
- Start page: pick Production, Lot update or Jobwork when the app opens. EmbOS logo top-left. Rail logo opens it again.
- Jobwork: its own section on the left rail. Bills, Month sheet, Workers to pay, import of the 5 Jobwork Excel books (money matches the Excel). Decisions: JOBWORK_EXCEL_ANALYSIS.md section 9.
- Thread cards, design editor: wider when a design has more than 4 columns.
- Thread cards: "B" count renamed **BLOUSE**; takes a number (1, 1.5) or a word up to 12 letters (ALLOVER). Only BLOUSE takes words.
- Thread cards: new blouse type **Allover Blouse** with columns Front Blouse, Back Blouse, Sleeve 1, Sleeve 2, Allover.
- Thread cards: note text no longer turns amber after Save.
- Print card: count numbers black on white (no black box).
- Lot update, Waiting, Program: "Change party name" button. Changes the party name on the printed card only; saved data stays the same.
- Print card: Khata name field removed.

## Before 19 Dec 2026

- Not tracked here. See HANDOVER.md, QA_REPORT.md and TEST_REPORT.md.
