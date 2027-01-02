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

## New firm with every formula (noted 2 Jan 2027)

**Need:** add a firm on screen; its machines can use the formulas of ST and of SA. Adding machines inside ST and SA is built (v=2027-01-02b).

**Ask the owner first:** in a firm with both kinds of machine, how are the daily salary, paid holidays and paid leave paid?

**Plan:** `MACHINE_PLAN.md`, step 7.

**Status:** not built.
