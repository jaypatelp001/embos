# Cloudflare data storage plan — TO DO LATER

**Status:** not started. Owner decision (5 Dec 2026): **finish the whole software first**, then design
how all data is stored on Cloudflare (structure, tables, sync, backup). This file is the reminder and
the starting checklist. Do not build it before the software is complete.

## Decision update (9 Dec 2026)

- Software is about **80% complete**. Database and sync are built **only after the whole software is complete**.
- Chosen direction: **Cloudflare D1, free plan** to start. If needed later, upgrade the same account to the
  Workers Paid plan (about $5 a month): no data migration, same database and address.
- VPS was considered and not chosen: it needs regular security updates, monitoring and backups by hand.
- Store only what people type (no calculated totals, no Excel files). Totals are worked out by the app;
  Excel is made only on export.
- Add to the tables list: **advances / upaad** per firm (`state.advances`: id, op, date, amount, note).
- Sign-in must be ON before real use (salary data). Weekly backup download stays the owner's habit.
- **Website address:** moving the app to Cloudflare Pages changes the address (`stitchsync.pages.dev`).
  Advice given: buy an own domain (e.g. `shivtrend.in`, about ₹500–1,000 a year, owner pays) and point it to
  Cloudflare, so the address never changes again. Other option: keep the site on Vercel and only the database on Cloudflare.
- **Moving the owner's existing data (must do):** the owner already uses the app for production; all data is in that
  PC's browser (`localStorage`), tied to the current address (`stitchsync-jade.vercel.app`). A new address opens empty.
  Steps:
  1. On the owner's PC, at the current address: **Download backup** for ST, switch firm, **Download backup** for SA.
  2. Open the new site connected to the database.
  3. New button **Upload to online database** (to build): sends the backup file (both firms + thread cards + upaad) into D1.
  4. App compares totals old vs new (shifts per month, bonus total, salary total, upaad total); they must match.
  5. Then every device sees the same data.
- Until then: owner downloads a backup every week (ST and SA). Clearing browser data or a broken PC = data lost.

## Where data lives today

| Data | Stored in | Key | On Cloudflare D1 now? |
|---|---|---|---|
| ST Production (f1): shifts, operators, salary, rates by month, staff, holidays | Browser `localStorage` | `stitchsync.v1` | Partly: the old D1 (`stitchsync-db`, `migrations/0001_init.sql`) has `entries` + `settings`, **one firm only, no firm column** |
| SA Production (f2): same parts, SA rates (Multi / Sequence, 1-operator basic, steps) | Browser `localStorage` | `embos.firm2.v1` | **No** |
| Thread cards (one list for both firms): designs, needles, blouse, counts, card field list (`layout`) | Browser `localStorage` | `embos.cards.v1` | **No** |
| Lot update (one list for all 5 companies): lots, program dates, deliveries, notes | Browser `localStorage` | `embos.lots.v1` | **No** |
| Jobwork (one list for all 5 companies): bill lines, purchase lines, rates, import history | Browser `localStorage` | `embos.jobwork.v1` | **No** |
| Cloud snapshot cache | Browser `localStorage` | `stitchsync.cloud.snapshot` | — |

Live today: Vercel (`stitchsync-jade.vercel.app`, browser storage only). Cloudflare Pages
(`stitchsync.pages.dev` + D1) is behind and not updated.

## Questions to answer when we design it

1. **Sections:** keep Production (per firm) and Thread cards (shared) as separate parts of the database.
2. **Firms:** add a `firm` column (f1 / f2) to every Production table, or one database per firm?
3. **Tables to plan:**
   - entries (shifts), per firm
   - operators, staff (supervisors, designers), per firm
   - rates by month (ST rates, M-10–M-14 special, SA rates), per firm
   - salary settings, extra pay, paid leave, holidays, per firm
   - thread designs (needle rows, blouse, qty), shared
   - card field layout, shared
   - audit / change log: who changed what, when
4. **Sync:** keep today's "changes since seq N" model? Conflicts when two devices edit the same shift.
5. **Sign-in and roles:** owner vs supervisor (Cloudflare Access is OFF now: `OPEN_ACCESS = "1"`).
6. **Moving data in:** import each browser's `localStorage` (both firms + cards) into D1 once, check the totals match.
7. **Backups:** D1 time travel + the app's backup download / Excel backup (all months).
8. **Excel export / import** must keep working from the cloud data.
9. **Limits:** check current Cloudflare free-plan numbers (D1 size, reads and writes per day).

## When we start

- Read `CLOUD_SETUP.md` (current Pages + D1 setup) and `migrations/0001_init.sql`.
- Write the design first (tables, keys, sync, migration), get owner approval, then build.

## Update (25 Dec 2026): moving the client's data

Questions from the owner side, answered:

- **One PC has all the data** (owner confirmed). So the move needs no merge: two backup files carry everything.
- **What moves (5 stores):** ST Production (`stitchsync.v1`), SA Production (`embos.firm2.v1`), Thread cards (`embos.cards.v1`),
  Lot update (`embos.lots.v1`), Jobwork (`embos.jobwork.v1`). One backup file = that firm's Production + the three shared
  lists, so the ST file and the SA file together hold everything. Not moved: screen settings (`embos.firm`,
  `embos.lastSect`, `embos.sheetView`), the old cloud cache (`stitchsync.cloud.snapshot`), totals (worked out again).
- **Excel books:** the rows read from the Lot update Excel and the Jobwork books are inside the data, so they move.
  The .xlsx files themselves are not kept by the app. If the owner wants the originals online: Cloudflare R2 file
  archive (free up to 10 GB). Excel out: Lot Excel download and Production export exist; **Jobwork Excel export is not built**.
- **Free plan is enough** for one factory (approx.: D1 500 MB per database, 5 million rows read and 100,000 written a
  day, 100,000 requests a day, Access free up to 50 users). EmbOS needs about 3–5 MB a year. Time travel on free is
  about 7 days, so the weekly backup download stays. Check current Cloudflare numbers when building.
- **Address changes** (`stitchsync-jade.vercel.app` → `stitchsync.pages.dev`). Recommended: an own domain pointed to
  Cloudflare so it never changes again. On switch day the old Vercel address shows "moved" with a link.
- **Upload to online database is not built yet.** Download backup already works on Vercel, so nothing changes there.
  Steps on switch day: freeze typing → Download backup ST and SA on the client's PC → open the new site, sign in →
  Upload to online database (both files) → totals check (shifts and bonus per month, salary, upaad, lots, Jobwork
  sale and purchase) → use only the new address; keep Vercel read-only a few weeks.
- **To build then:** D1 tables for all 5 stores (firm column for Production), save / load for every section, the upload
  button with the totals check, sign-in. Until then: weekly backup (ST and SA) kept outside the PC, same browser, no incognito.

