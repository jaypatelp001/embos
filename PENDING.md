# Pending tasks

## Jobwork: Paid / Pending mark (noted 28 Dec 2026, planned for 29 Dec 2026)

**Need:** when a bill is paid, show it in Jobwork too. Today the status shows only in Outstanding.

**Proposed change:**
- A small Paid / Pending mark next to each bill number in Jobwork (Sheet and party ledger).
- It is read from Outstanding (`Statement.outstanding`), never typed or stored in Jobwork. The bill's data does not change.

**Know first:** Jobwork has no password, so everyone using the app sees which bills are paid. Payment details were
removed from Jobwork on 25 Dec 2026 at the owner's request, so show only the mark, no payment amounts.

**Status:** not built.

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

## New machines added on screen, ST and SA (noted 26 Dec 2026)

**Waiting for:** owner answers in `MACHINE_QUESTIONS.md`. Build planned 2 to 3 days later, after the answers.

**Plan:** `MACHINE_PLAN.md`, starting with step 1 (safety warnings).

**Status:** not built.
