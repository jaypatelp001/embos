# Pending tasks

## Lot update: mark double entries (noted 26 Dec 2026, do later)

**Need:** show when a lot looks entered twice, so the same work is not programmed or delivered twice.

**Confirm with the owner first:** which "same number" counts. Party challan number alone is not enough,
because one challan often has several designs.

Counts from `LOT UPDATE 2026-27.xlsx` (1,048 lots):

| Match | Sets | Lots |
|---|---|---|
| Same party + challan | 145 | 527 (mostly normal) |
| Same party + challan + design | 15 | 31 |
| Same party + challan + design + pieces | 5 | 11 |

Example: ABHAR, challan 854, design 3097, 76 pcs, entered three times on 5 Aug.

**Proposed change:**
- A small "Double?" mark on those rows in the Lot register and Waiting, with the other entry's date on hover.
- A warning on New lot before saving. It does not block saving.

**Status:** not built.

## New firm (noted 2 Jan 2027)

**Status: ON HOLD (2 Jan 2027).** The user discusses it with the owner first. Do not start before they say so.

**Two types, from one "Add firm" window (name, short code, "own machines? Yes / No"):**

1. **Only billing**, like Maa Chehar and Veer Fashion: Lot update, Jobwork, Statements, Outstanding, Search. Build this first.
2. **With its own machines**, like ST and SA: type 1 plus its own Production. Its machines can use every formula of ST and SA. Plan: `MACHINE_PLAN.md`, step 7.

**Questions for the owner:**

1. Is a new firm coming soon? Its name and type?
2. Jobwork purchase side: like ST (saroski) or like Maa Chehar (jobworker, cut work, stone)?
3. Type 2 only: with both ST-type and SA-type machines, how are the daily salary, paid holidays and paid leave paid?

**Where the company names are fixed in the code today:** `js/lots.js` (COMPANIES, COMPANY_ALIAS), `js/jobwork.js` (COS, CO_NAME, OWN, DEFAULT_KINDS, LOT_CO, splitParty, coFromFile; an unknown code is read as ST), `js/jobwork-ui.js` (sheet columns by company), `js/statement.js` (COS, CO_NAME, the company read from a file; rows of an unknown code are dropped). Production firms: `js/firm.js`, `js/backup.js` (f1, f2) and every `IS_SA` check.
