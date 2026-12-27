# EmbOS Find: search plan (26 Dec 2026)

**Layout changed on 27 Dec 2026** (list left, answer right, also on the start page): see DESIGN.md. Section 4 below is the old layout.

**Status:** all three phases built in `v=2026-12-26i`. Owner answered question 2: yes, "2887 LIGHT" shows under 2887. Question 1 (what is typed first) is still open; it only changes the order of result groups.

One search box over Lot update, Jobwork and Thread cards. It only reads data: nothing new is saved and nothing is changed.

## 1. What the data says

Measured on the files in Downloads (LOT UPDATE 2026-27 and the five Jobwork books). The client's browser data can differ.

| Fact | Number | What it means for search |
|---|---|---|
| Lots / Jobwork bill lines | 1,048 / 1,253 | Small. Search can run on every keystroke, with no index or server. |
| Design numbers in Lot update / Jobwork / both | 313 / 271 / 200 | The design number is the best link between the two. |
| Designs used by 2 or more parties | 122 | A design result must be split by party. |
| Lots with a party challan number | 1,037 (550 different, 80 shared by parties) | Challan search is useful. Show the party with it. |
| Bill numbers repeated in 2 or more companies | 257 | A bill result must always show the company. |
| Jobworkers / job challan numbers | 34 / 198 | Both can be searched. |
| Lot status | 1,012 on program, 27 waiting, 9 closed | Status is a filter, not a search word. |

## 2. What can be searched, by value

**High value (phase 1)**

| Type this | You get |
|---|---|
| Design number, `2888` | One design page: lots and their status and khata, pieces in, pieces billed, rate per party, bills, jobworkers, thread card. |
| Party, `romshay` | Lots waiting and on machine, pieces in, sale and purchase, designs, latest bills. Uses the same name linking as the Rate column. |
| Party challan number, `785` | The lots of that challan, and the bills for those designs. |
| Bill number or E.B.No, `285` | The bill lines, grouped by company. |

**Medium value (phase 2)**

| Type this | You get |
|---|---|
| Khata or jobworker, `gopal` | Lots given to him, job bills, job challans, pieces and purchase. |
| Job challan number | The bill line and jobworker. |
| Thread colour or bobbin, `coffee` | Designs that use it. |
| Words in a note or product name | Matching lots and bill lines. |

**Low value, left out:** amounts, rates and dates typed as search words. They match too many rows. Date and company are filters. Production and salary data is not part of this module.

## 3. Checks worth showing (phase 3)

These are what make search more than a filter. By party and design number:

- Pieces billed are fewer than pieces received: 78 of 442 pairs. These may be still to deliver.
- Pieces billed are more than pieces received: 70 pairs. A lot may be missing, or a design number may be wrong.
- Equal: 294 pairs.
- Waiting in Lot update but already billed: 1.
- A lot whose design has no thread card.

These counts are a first estimate. The Jobwork books stop at November, and repeat lots of one design are added together, so each row needs a person to check it. Show them as "check this", never as "pending".

## 4. How it fits the UI

- **Open:** a magnifier button at the bottom of the left rail, above Backup, and **Ctrl+K** from anywhere. On a phone it is one more item in the bottom bar.
- **Box:** a large overlay with one input. It is not a fourth section, so you never lose your place.
- **Results:** grouped under Design, Party, Lots, Bills, Challan, Jobworker. Five rows per group, then "Show all". The best match is on top.
- **Keys:** arrows move, Enter opens, Esc closes.
- **Before typing:** the last 8 things you opened.
- **Design and party pages:** open inside the same overlay, with a Back button.
- **Clicking a result:** a lot opens the existing lot window; a bill line opens the existing bill line window; "Open ledger" goes to the Jobwork Dashboard with that party picked; a card opens in the Design dashboard.

How typing is read: exact design number first, then challan and bill numbers, then party names, then workers, then notes. Two words narrow the search, for example `romshay 2888`. Spaces, dots and "PVT LTD" are ignored in names.

## 5. Code

| File | Job |
|---|---|
| `js/search.js` (new) | Pure functions: read the query, rank matches, build the design and party summaries. |
| `js/search-ui.js` (new) | The overlay, keys and links. |
| `tests/search.test.js` (new) | Checks against the real files. |
| `js/jobwork.js` | Export the party name linking so search and the Rate column share it. |
| `js/lots-ui.js`, `js/jobwork-ui.js`, `js/cards-ui.js` | A small "open this one" function each. |
| `index.html`, `css/styles.css` | Rail button and overlay. |

## 6. Order of work

1. Search box, design, party, challan and bill results, with links to the existing windows.
2. Khata, jobworker, job challan, thread colour and notes.
3. The checks list.

## 7. Limits to tell the owner

- Search sees only the data in this browser. Books not imported are not found.
- Results use design numbers as typed. `2887 LIGHT` and `2887` are different unless we decide to join them.

## 8. Questions for the owner

1. When you search, what do you know first: the design number, the party challan number, or the bill number?
2. Should "2887 LIGHT" show under 2887?
3. Do you want the checks list in section 3?
