# Plan: add new machines without changing code

Written 26 Dec 2026. Status: **steps 1 to 5 are built (2 Jan 2027, v=2027-01-02b); step 7, a new firm, is not.** Covers Shiv Trend (ST) and Shiv Arts (SA).

## 0. Decision (2 Jan 2027)

Machines are added in two ways:

1. **In ST or SA:** a new machine uses the formulas of its own firm only. ST: Range table, Steps, Base + above limit, Base + minimum. SA: Pallu / Multi.
2. **In a new firm added later:** every machine can use any formula of any firm.

What this changes in the plan:

- `rules.js` is one list of formulas. Each firm has a list of the formulas it may use: ST its four, SA its one, a new firm all.
- No formula may ask "which firm is this" (`IS_SA`). That check is used today in the engine, store, app, import and export.
- Adding a new firm on screen is step 7, after the machine steps: name, short name, its own saved data, staff, rates and holidays, and a place in the firm switch and in the backup. `js/firm.js` and `js/backup.js` have only f1 and f2 written in.
- Still open for a new firm with both kinds of machine: how the daily salary, paid holidays and paid leave are paid. ST pays a day rate; SA has the basic salary inside the shift pay.

## 0b. How it was built (2 Jan 2027), where it differs from the plan below

- No `rules.js`. An added machine has `like`, the built-in machine whose formula it uses (`Engine.likeOf`). The formulas were not moved, so old pay could not change.
- `state.machines = [{ no, name, like, from, to, rates: [{ from, rates }] }]`. `rates: null` = same amounts as the others; else a full rate set of its own, by month.
- `Engine.MACHINES` = built in + added (`Engine.setMachines`, called by `Store.ensureShape`). `Store.machinesIn(state, y, m)` = the machines to show in a month.
- Excel: own amounts are written inside the Bonus formulas of that sheet. A "New machines" sheet lists the added machines.
- Screens are in `js/machines-ui.js`. Tests: `node tests/machines.test.js`.
- For a new firm (step 7): `like` must be able to name a machine of another firm, and the `IS_SA` checks must become a question about the machine.

## 1. Goal

1. The owner adds M-15 (ST) or M-6 (SA) on screen, picks a formula, types the numbers, and it works everywhere.
2. No pay already calculated changes by one rupee.
3. A really new formula needs code once. After that it is one more choice in the list.

## 2. How it is today

| Part | Today | Problem for a new machine |
|---|---|---|
| Machine list | Fixed in `js/engine.js` (`MACHINES`) | Needs a code change |
| Which formula | Decided by machine number (`kindOf`); M-14 has its own checks (`=== 14`) in the engine, app, store, import and export | Every new machine would add more such checks |
| Rates | By month (`rateHistory`). M-1 to M-9 share one table; M-10, M-14 and the M-11 to M-13 rows have fixed places | No place for M-15's numbers. The rate cleaner drops anything it does not know |
| Rates page | Boxes for M-10 and M-14 are written by hand in `index.html` | No boxes for a new machine |
| Excel export | Master Sheet has fixed cells for M-10 to M-14 | No cells for a new machine |
| Excel import | Reads only machines on the list | **An `M-15` sheet is skipped with no warning** |
| Dashboard, salary | Skip entries of a machine not on the list | **Such shifts would be unpaid with no warning** |
| Backup | Saves a fixed list of parts | The machine list must be added, or a restore loses it |
| Colours | `--m1` to `--m14` | M-15 has no colour |

Already fine: dashboard and Excel columns grow with the list, and the online code accepts machine numbers 1 to 99.

## 3. Main idea

Split three things that are mixed today:

- **Formula** (how to calculate): in code, tested, has a name.
- **Machine** (M-15, which formula, from which month): data, edited on screen.
- **Numbers** (₹400, 2,00,000 ...): data, by month.

    shift -> machine -> its formula and numbers for that month -> bonus

### Formulas to choose from

| Name on screen | Used now by | Fixed / Stitch | Day wage | Numbers |
|---|---|---|---|---|
| Range table | M-1 to M-9 | Yes | Yes | wage, 7 ranges, ₹ per 1,000 |
| Steps | M-10 | Yes, Stitch for 1 operator only | No | minimum, steps, ₹ per 1,000 |
| Base + above limit | M-11, M-12, M-13 | No | No | base, limit, ₹ per 1,000 |
| Base (Fixed) + minimum (Stitch) | M-14 | Yes | No | base, limit, Stitch minimum, Stitch limit |
| Pallu / Multi | SA M-1 to M-5 | Yes, with Pallu and Multi / Sequence | SA rules | SA rate table |

Checked examples from the app, 2 operators:

| Machine | Stitches | Each gets |
|---|---|---|
| M-3 Fixed | 5,20,000 | ₹410 |
| M-10 Fixed | 5,20,000 | ₹285 |
| M-12 | 3,20,000 | ₹310 |
| M-14 Fixed | 3,20,000 | ₹210 |
| M-14 Stitch | 3,20,000 | ₹170 |

### Why no box to type your own formula

One typing mistake would pay everybody wrong for a month, and the same formula must also work in the Excel file.
Picking a tested formula and typing only numbers is safe.

## 4. Data

One new part in each firm's saved data. ST and SA stay separate.

```js
state.machines = [
  { no: 15, name: "", from: "2027-01", to: null,
    history: [
      { from: "2027-01", rule: "base", rates: { base: 450, limit: 200000, rupees: 1, per: 1000 } },
      { from: "2027-04", rule: "base", rates: { base: 500, limit: 200000, rupees: 1, per: 1000 } }
    ] },
  { no: 16, name: "", from: "2027-02", to: null,
    history: [ { from: "2027-02", rule: "range", shareWith: "firm" } ] }
]
```

- `history`: formula **and** numbers from a month until the next row. A rate change or formula change never touches older months.
- `shareWith: "firm"`: uses the M-1 to M-9 table (ST) or the SA table, so one edit changes them all.
- `to`: last month of a stopped machine.
- M-1 to M-14 (ST) and M-1 to M-5 (SA) stay built in and are **not** copied into this list. Their rates stay in
  `rateHistory`. So existing data needs no conversion, which is the main protection for goal 2.

### Rules

1. A machine number is used once and never reused.
2. A machine with shifts cannot be deleted, only stopped from a month. Its old months still show and pay.
3. Changing numbers for a month that already has shifts shows old and new total bonus before saving.
4. A shift whose machine is unknown shows a red warning on the Dashboard and Salary. Never skipped silently.
5. A shift dated before the machine's start month is refused with a clear message.

## 5. Screens (Staff & Rates page)

**Machines** list: number, formula, "same rates as M-1 to M-9" or "own rates", from month, running / stopped. Buttons: Add machine, Change, Stop.

**Add machine**, one window:

1. Number (next free one filled in) and optional name.
2. Start month.
3. Works like: a machine to copy (M-12 fills "Base + above limit" and its numbers).
4. Numbers, ready to edit.
5. **Check before saving:** type stitches, Fixed / Stitch and operators; the bonus and its working show at once. Compare with the owner's figure.
6. Save. The machine appears in New entry, Machine sheets, Dashboard filter, Salary and Excel.

Colours after M-14 reuse a fixed set of 14; the machine number is always printed, so colour is never the only sign.

## 6. Code changes

| File | Change |
|---|---|
| `js/rules.js` (new) | The five formulas. Each has: calculate, explain, rate lines, Excel formula, clean numbers, Fixed / Stitch yes or no, day wage yes or no |
| `js/engine.js` | `calcBonus` asks for the machine's formula instead of checking its number. All `=== 14` checks go |
| `js/store.js` | `machinesIn(state, y, m)`, `setupFor(state, machine, y, m)`, add / change / stop machine, `ensureShape` adds an empty list |
| `js/app.js`, `index.html` | Machine lists come from `machinesIn` for the open month and refresh after a change. New Machines list and window |
| `js/export.js` | New sheet "New machines" with their numbers; bonus formulas read from it. Master Sheet cells do not move |
| `js/import.js` | Reads sheets of added machines. An unknown `M-xx` sheet stops with "Add M-15 first" |
| Backup / restore | `machines` included. Older backups without it still restore |
| `js/sync.js`, online code | `machines` added to the synced parts and allowed on the server (for later, when the online database is used) |

Excel limit: a cell formula can hold 8,192 characters. By calculation the longest hidden formula (one-operator Fixed days)
fits about 39 Range-table machines. The app will stop at 30 machines per firm.

## 7. Order of work

Each step is tested, pushed to Git and can be uploaded alone.

| Step | What | Owner sees |
|---|---|---|
| 1. Safety | Warnings for unknown machine sheets in import and unknown machines in pay | Warnings only |
| 2. Split formulas | Move the formulas to `rules.js`, remove the number checks | Nothing; every figure the same |
| 3. Machine data | `state.machines`, month rules, backup and restore | Nothing |
| 4. Screens | Machines list, Add / Change / Stop, check before saving | New section |
| 5. Excel | Export and import for added machines | M-15 sheet in the file |
| 6. New formulas | Only when a real machine needs one | One more choice |
| 7. New firm | Add a firm on screen; its machines can use every formula | Add firm |

Step 2 has the most risk because it touches all pay. It changes nothing on screen, so any different figure is a bug.

## 8. Tests

1. All present tests pass with **no expected value changed** (`npm test`, over 90,000 checks).
2. Before step 2, save every bonus and salary figure of June 2026 for ST and the SA test month. Compare after each step.
3. M-15 copied from each formula pays exactly what the machine it was copied from pays.
4. For each formula, the app's figure equals the Excel formula's figure (`tests/xl-eval.js`).
5. Rates changed from April: March stays the same.
6. Stopped machine: old months still pay, new months do not offer it.
7. Backup, clear, restore: same totals. An old backup restores too.
8. Export then import: same shifts, same totals.
9. ST machines never appear in SA, and the other way round.

## 9. When a machine has a new formula

Owner gives:

1. The rule in words or the Excel formula.
2. Fixed / Stitch used or not. Day wage paid or bonus only.
3. How 2 or more operators share, and the rounding.
4. Five worked examples: a low count, a count exactly on a limit, one above it, one with 2 operators, one with BANDH.

The formula is added to `rules.js`, the five examples become tests, and it appears in the "Works like" list.

## 10. Risks

| Risk | Protection |
|---|---|
| Old pay changes | Old machines keep their data and place; saved figures compared after each step |
| Wrong numbers typed | Check before saving; old and new totals shown |
| Older app version opens new data | Backup format number goes up; the app refuses a backup newer than itself |
| Two PCs with different machine lists | Same limit as all data today (each browser has its own) until the online database is used |

## 11. Questions for the owner

| # | Question | If no answer |
|---|---|---|
| 1 | Does a new ST machine pay the day wage or bonus only? | Follows the chosen formula |
| 2 | Can an SA machine use an ST formula? | **Answered 2 Jan 2027: no.** ST and SA use their own formulas; a new firm can use all |
| 3 | New Range-table or SA machine: same rates as the others, or its own? | Same rates |
| 4 | Is a machine name needed next to M-15? | Optional box |
| 5 | Is a new machine coming soon? Which firm, from which month, which formula? | Build without it |

Not included: the hidden M-10 to M-14 allowance (question 6 in `OWNER_QUESTIONS.md`), still waiting for the owner.
