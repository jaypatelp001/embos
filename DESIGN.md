---
name: EmbOS
description: Embroidery-unit production, bonus and salary, set like a printed railway timetable.
world: "Railway Timetable"
colors:
  ground: "#dcebe4"
  sheet: "#eef6f2"
  ink: "#0f1a16"
  ink-2: "#33383f"
  muted: "#555c65"
  faint: "#8d949c"
  rule: "#b9d1c5"
  rule-strong: "#a3abb4"
  head: "#cfe3d9"
  rail: "#1d3e8a"
  rail-deep: "#15306c"
  rail-text: "#e4eaf7"
  rail-muted: "#aebde3"
  red: "#c8262e"
  red-ink: "#a51d24"
  red-soft: "#fbe7e8"
  amber: "#e7a415"
  amber-ink: "#6b4a05"
  amber-soft: "#fcf1d6"
  fixed: "#1d3e8a"
  fixed-soft: "#e4eaf6"
  stitch: "#a51d24"
  stitch-soft: "#fbe7e8"
  danger: "#b3261e"
  m1: "#c8262e"
  m2: "#1d3e8a"
  m3: "#0f7a5c"
  m4: "#9a5b12"
  m5: "#6b3fa0"
  m6: "#0a6f86"
  m7: "#a3305f"
  m8: "#3d6b2b"
  m9: "#4a5058"
typography:
  display:
    fontFamily: "Archivo, Arial Narrow, Roboto Condensed, sans-serif-condensed, system-ui, sans-serif"
    fontSize: "72px"
    fontWeight: 800
    lineHeight: 1
    letterSpacing: "-0.01em"
    fontVariation: "\"wdth\" 68"
  headline:
    fontFamily: "Archivo, Arial Narrow, Roboto Condensed, sans-serif-condensed, system-ui, sans-serif"
    fontSize: "40px"
    fontWeight: 800
    lineHeight: 1
    letterSpacing: "-0.01em"
    fontVariation: "\"wdth\" 68"
  figure:
    fontFamily: "Archivo, Arial Narrow, Roboto Condensed, sans-serif-condensed, system-ui, sans-serif"
    fontSize: "clamp(30px, 2.2vw + 12px, 46px)"
    fontWeight: 800
    lineHeight: 1.05
    letterSpacing: "-0.01em"
    fontVariation: "\"wdth\" 68"
    fontFeature: "\"tnum\", \"lnum\""
  title:
    fontFamily: "Archivo, Arial Narrow, Roboto Condensed, sans-serif-condensed, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 800
    letterSpacing: "0.04em"
    fontVariation: "\"wdth\" 78"
  body:
    fontFamily: "Archivo, Arial Narrow, Roboto Condensed, sans-serif-condensed, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.5
    fontFeature: "\"tnum\", \"lnum\""
  table:
    fontFamily: "Archivo, Arial Narrow, Roboto Condensed, sans-serif-condensed, system-ui, sans-serif"
    fontSize: "13.5px"
    fontWeight: 400
    fontVariation: "\"wdth\" 78"
    fontFeature: "\"tnum\", \"lnum\""
  label:
    fontFamily: "Archivo, Arial Narrow, Roboto Condensed, sans-serif-condensed, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 700
rounded:
  none: "0px"
  input: "2px"
spacing:
  xs: "8px"
  sm: "12px"
  md: "16px"
  lg: "24px"
  xl: "36px"
components:
  button:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    height: "40px"
    padding: "0 16px"
  button-hover:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.sheet}"
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.sheet}"
    rounded: "{rounded.none}"
    height: "40px"
    padding: "0 16px"
  button-primary-hover:
    backgroundColor: "{colors.rail}"
    textColor: "{colors.sheet}"
  button-danger:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.danger}"
    rounded: "{rounded.none}"
    height: "40px"
  input:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.ink}"
    rounded: "{rounded.input}"
    height: "40px"
    padding: "0 11px"
  input-big:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.ink}"
    typography: "{typography.figure}"
    rounded: "{rounded.input}"
    height: "56px"
  segment-selected:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.sheet}"
    rounded: "{rounded.none}"
    height: "38px"
    padding: "0 16px"
  nav-link:
    backgroundColor: "{colors.rail}"
    textColor: "{colors.rail-text}"
    padding: "12px 20px"
  nav-link-active:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.rail}"
  live-row:
    backgroundColor: "{colors.amber-soft}"
    textColor: "{colors.amber-ink}"
  mode-tag-fixed:
    backgroundColor: "{colors.fixed-soft}"
    textColor: "{colors.fixed}"
  mode-tag-stitch:
    backgroundColor: "{colors.stitch-soft}"
    textColor: "{colors.stitch}"
  toast:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.sheet}"
    padding: "11px 18px"
---

# Design System: EmbOS

## Overview

**Creative North Star: "The Railway Timetable"**

The month's production is set like the Indian Railways printed timetable. Each machine is a route with its own colour and number band, each shift is a run, and every figure sits in strict condensed column rhythm. A railway-blue rail holds the left edge; everything to its right is mint ground and pale-mint sheet (owner chose blue and mint, 22 Nov 2026; print stays white), ruled in 1px hairlines, with heavy condensed numerals carrying the weight of the page.

The system is dense, flat and square. Depth comes from rules, not shadows: a 3px-plus-1px double rule closes each page head, ink rules close every table header and panel head, and hairlines divide everything else. Colour is functional and rationed: route colours identify machines, route red marks headings and totals, amber marks what is live or selected, and the Fixed/Stitch modes each own one ink.

It refuses the SaaS kit it replaced: floating rounded cards, soft card shadows, and a navy sidebar with pill navigation.

**Key Characteristics:**
- One route colour per machine (M-1 to M-9), worn as a solid band wherever a machine is named.
- Archivo on its width axis: condensed for figures and headlines, narrow for tables, tabs and controls.
- Square corners everywhere; 2px only on text inputs.
- 1px hairline rules build every table, strip and panel; no card shadows.
- Amber is the single "now" signal: the live just-saved row, the active tab rule, focus.

## Colors

Mint and ink, one railway blue, one route red, one amber signal, and nine full-strength route colours.

### Primary
- **Railway Blue** (rail): the shell rail, the Fixed mode, the primary-button hover, and quick links. It owns the left edge of every screen.
- **Rail Deep** (rail-deep): nav hover and the month input on the rail.
- **Rail Text / Rail Muted** (rail-text, rail-muted): nav labels and secondary text on the rail.

### Secondary
- **Route Red** (red): form-group legends, the headline KPI figure (total bonus), Sunday dates, the active nav icon, sort-hover, the text caret.
- **Red Ink** (red-ink): computed money in tables (bonus column, totals, salary pay), and the Stitch mode colour (stitch).
- **Red Soft** (red-soft): error-summary and Stitch-tag background.

### Tertiary
- **Signal Amber** (amber): live and selected. Just-saved rows, the active nav tab's bottom rule, the selected range-ladder row, input focus underline, the toast top rule, text selection. The keyboard focus outline is ink (white on the rail), not amber, so it stays above 3:1.
- **Amber Ink / Amber Soft** (amber-ink, amber-soft): text and fill of anything amber-lit.

### Machine Routes
- **M-1 Route Red** (m1), **M-2 Railway Blue** (m2), **M-3 Signal Green** (m3), **M-4 Ochre Brown** (m4), **M-5 Violet** (m5), **M-6 Teal** (m6), **M-7 Plum** (m7), **M-8 Moss** (m8), **M-9 Slate** (m9). Each carries white text at 5.3:1 or better. They are applied by setting a local `--route` custom property on the element (machine columns, sheet tabs, Day/Night bands, bonus bars, recent-entry tags, machine segment buttons); components read `var(--route)` and never hard-code a machine colour.

### Neutral
- **Mint** (ground): the page ground, hover fill for rows and controls, the empty bar track, disabled inputs.
- **Sheet White** (sheet): panels, tables, inputs.
- **Ink** (ink): body text, structural rules (3px page-head rule, panel-head and table-head closing rules), primary buttons, the night band.
- **Ink 2** (ink-2): field labels, table sub-heads.
- **Muted** (muted): secondary text, ledes, stat captions (6.8:1 on white).
- **Faint** (faint): placeholders, optional markers, zero values only (3.1:1 on white; not for content text).
- **Hairline** (rule) and **Strong Hairline** (rule-strong): cell and panel dividers; input borders.
- **Table Head** (head): sticky table heads and footers.
- **Danger** (danger): destructive buttons, invalid fields, the error toast.

### Named Rules
**The One Route Rule.** A machine's colour appears only where that machine is named, and it is always passed in as `--route`. No machine colour is used decoratively or for anything that is not that machine.

**The Amber Means Now Rule.** Amber marks the single live or selected thing: the row just saved (it stays lit), the active tab, the focused field's underline. It is never decoration and never a second accent.

**The Mode Ink Rule.** Fixed is always railway blue, Stitch is always red ink, in segment buttons, the bonus head, and mode tags.

## Typography

**Display Font:** Archivo variable (with Arial Narrow, Roboto Condensed, sans-serif-condensed)
**Body Font:** Archivo variable, same family
**Label/Mono Font:** none; tabular lining numerals on the body do the column work

**Character:** One grotesque driven on its width axis. Condensed 800 numerals read like timetable figures; the narrow cut lets tables, tabs and controls hold more columns; normal width keeps body copy calm. Archivo is self-hosted in `fonts/` (latin and latin-ext woff2, wdth 62 to 125, wght 400 to 800, SIL OFL), so the app renders the same offline.

### Hierarchy
- **Display** (800, 72px, line-height 1, wdth 68): the live bonus figure on New entry (58px at 820px and below).
- **Headline** (800, 40px, line-height 1, wdth 68): page titles over the double rule (34px at 820px and below). The drawer title uses the same cut at 30px.
- **Figure** (800, clamp 30 to 46px, wdth 68): KPI values; sheet stats and drawer sums use the same cut at 26 to 28px.
- **Title** (800, 14px, uppercase, 0.04em, wdth 78): panel heads. Form-group legends use 13px, 0.06em, route red.
- **Body** (400, 15px, line-height 1.5, tabular lining numerals): running text, ledes capped at 70ch.
- **Table** (13.5px, wdth 78): every data table; heads 800 at 12 to 14px, cell figures right-aligned. The Dashboard operator table is the exception: 15 to 18px figures for reading at a glance.
- **Label** (700, 13px): field labels and KPI labels in ink-2.

### Named Rules
**The Width Axis Rule.** Width encodes role: wdth 68 for figures and headlines, wdth 78 for tables, tabs, segments, nav and machine labels, normal width for body and form text. Never fake condensing with letter-spacing or a second family.

**The Column Rhythm Rule.** All numerals are tabular and lining (`tnum`, `lnum` on the body), and numeric cells are right-aligned, so figures line up down every column.

## Layout

A two-column shell: a 232px sticky railway-blue rail and a fluid main column (26px top, 36px sides). Pages open with a head that holds the headline, a lede and the primary action, closed by the double rule. Panels sit on the mint ground as pale-mint sheets; grids use 16px gutters inside forms and 20 to 24px between panels.

- **Entry:** form plus a 380px sticky side column (live bonus, range ladder, recent entries).
- **Dashboard:** a filter panel (head line with FILTER, a plain-words summary of what is on as amber chips with ×, and Clear all filters; body: operator search and From–to dates with Whole month / 1–15 / 16–end quick links, then Machine as a full-width route-colour button row, then Shift and Fixed/Stitch button rows; 48px inputs, 46px buttons; the panel takes a 4px amber top rule while any filter is on). Then the operator table comes first, because it is the data the owner reads most (3 Dec 2026): sticky Operator and Main machine route chip (most days there) on the left, Total bonus (with a 4px red share bar against the top earner, behind a 2px ink rule) and Days sticky on the right (owner, 3 Dec 2026), and between them one box per machine holding the bonus at 17px over "N days", tinted in its route colour at a strength that grows with the bonus (7% to 37%, square-root scale) so each person's main machine stands out; empty boxes are blank; the table fills the screen height with sticky head and an ink-filled total footer. Below it, the four-cell ruled KPI strip (15px labels, figures up to 56px, total bonus cell on red-soft), then the full-width Bonus by machine panel (bars two-up on wide screens, route-colour label block, amount and shift count beside the bar at 18px). On phones the filter folds behind a Show filters button (its summary chips stay visible).
- **Salary:** the same KPI strip, ink tabs (Operators / Supervisors / Designers, 48px, 16px), then the pay table read left to right as the sum it is: Sr., name, Total payable (20px condensed red on the mint total column, ink head and footer), Salary, Bonus, Extra pay and Reason, then a 2px ink rule and the day counts behind the pay (Days present, Salary / day, 1-op Fix days, Paid holidays, Paid leave). Zeros show as a faint dash; inputs are 38px; the long rules note folds into a "How is this salary worked out?" link (open by default for supervisors and designers, where it tells you what to type).
- **Thread cards:** ink tabs (48px), then a three-step form beside a sticky paper preview. Step numbers are 36px ink squares that turn signal green with a white tick when the step is done (design found; party and pieces typed). Fields are 48px at 16px. Messages (found, not found, warnings, import result) are tinted boxes with a 1px border and a 3px inset top rule in their colour, never a side stripe. The Designs list is 16px with 13px row padding; the selected design row is amber-soft and bold; the editor slides in from the right.
- **Lot update (third section, 13 Dec 2026):** the panel turns deep petrol (#0f4c5c; was indigo-plum) and the section rail lights its tile (see Section rail). Lot register: a four-cell ruled status strip that is also the status filter, a filter bar, then a ruled table with lots of one PO grouped (date, party, PO shown once). Month summary is one ruled report sheet, no card boxes: month stepper in a 1px ink box; a figure strip (3px ink top rule, 1px ink bottom, hairline dividers) with the pieces sent in route red and the change from last month (green up, red-ink down); a day-by-day timetable with every date of the month as an ink column on a 2px ink baseline, Sundays in red, the best day in route red, a dashed daily average; own machines (ST, SA) against outside khatas as one split rule (ink and head tint); then khata, company and party tables with 8px exact-share tracks.
- **Machine sheets:** a ruled tab strip of route tabs over a 3px ink rule, a ruled stat strip, then the scrolling Excel-like sheet with sticky heads and footer.

Responsive behaviour:
- **1180px and below:** the entry form stacks over its side column, KPIs go two-up.
- **820px and below:** the rail becomes a top bar with a four-cell nav grid and an inline month field; main padding drops to the 16px gutter; on Dashboard the KPIs come before the filters; field rows collapse to one column (four-field rows to two); machine segments wrap five across; bars go single-column.

## Elevation & Depth

Flat. Depth is made by rules and tone, not shadow: the 3px ink plus 1px ink double rule under page heads, 1px ink rules closing panel and table heads, hairlines between cells and strip items, and the head tint on sticky table heads and footers. Inset box-shadows are used only as rules (route top-rules on tabs and machine segments, amber hairlines on live rows, amber focus underline), never as lift.

### Shadow Vocabulary
- **Drawer** (`box-shadow: -12px 0 32px rgba(18,20,23,.22)`, with a 3px ink left border): the operator drawer only, over a rgba(18,20,23,.45) backdrop.
- **Toast** (`box-shadow: 0 8px 24px rgba(18,20,23,.3)`, with a 3px amber top rule): transient save and error messages.

### Named Rules
**The Ruled Not Lifted Rule.** Panels, cards, KPIs and tables never cast shadows. Only overlays that sit above the page (drawer, toast) may.

## Motion

Motion answers a change and never loops. Expo-out curves (cubic-bezier(.16,1,.3,1)).
- **Opening screen (splash):** on railway blue, the embroidery hoop draws itself, an amber running stitch and a white needle sew "EmbOS" left to right, the 14 machine route threads run in along the bottom, then the screen lifts away (about 1.7s; never longer than 6s if the app fails). Reduced motion shows it still and removes it at once. Markup inline at the top of index.html; app.js calls window.hideSplash() at the end of boot.
- **Page entrance:** the shown page fades and rises 8px over 320ms.
- **KPI figures:** rise 10px and fade in, staggered 40ms per cell.
- **Bonus bars:** grow from the left to their share over 700ms, staggered 35ms per machine, again on every filter change.
- **Nav:** the amber active rule scales in from the left; icons nudge on hover.
- **Thread cards:** when a design or blouse is picked, each needle row of the preview threads in: text fades in from an amber-soft cell, row by row (45ms stagger), not on every key typed in Party. Step ticks pop in; messages drop in 4px; the design editor slides in 14px.
- **Brand mark:** its amber thread runs in once on load. The sync dot pulses only while saving or connecting.
- `prefers-reduced-motion: reduce` switches every animation and transition off.

## Shapes

Square. Every panel, button, segment, tab, pill, tag and bar is 0 radius; text inputs alone take a 2px corner. Borders are 1px hairlines (rule) for division and 1px ink for structure; 3px ink marks the page-head and tab-strip baselines. Icons are inline SVG at 18px, 1.8 stroke, square caps and mitred joins, matching the hard-cornered geometry.

## Components

### Buttons
Ruled and blunt.
- **Shape:** square (0), 40px tall, 1px ink border, 700 weight.
- **Default:** white sheet with ink text; hover inverts to ink fill with white text.
- **Primary:** ink fill, white text; hover turns railway blue.
- **Danger:** danger text and border; hover fills danger.
- **Text links on the rail and quick-date links:** underlined with a 35% tint underline that goes solid on hover.
- **Focus:** 2px amber outline, 2px offset (white on the rail, inset).

### Segmented controls
- **Style:** a 1px ink box divided by hairlines, 38px tall, narrow 700 labels.
- **Selected:** ink fill, white text; Fixed selects to railway blue, Stitch to red ink.
- **Machine picker:** nine equal cells, each with a 4px route-colour top rule; selected fills with its route colour.

### Cards / Panels
- **Corner Style:** square (0).
- **Background:** sheet white with a 1px hairline border.
- **Head:** 12px 16px, uppercase narrow title, closed by a 1px ink rule.
- **Shadow Strategy:** none (see Elevation & Depth).

### Inputs / Fields
- **Style:** 40px, 1px strong-hairline border, 2px radius, white; hover darkens the border to ink-2.
- **Focus:** ink border plus an inset 2px amber underline; no glow.
- **Invalid:** danger border plus inset 2px danger underline. **Disabled:** mint fill, muted text.
- **Big figure input:** 56px tall, 30px condensed 800 (stitch count).

### Navigation
- **Rail:** railway-blue column with a barely-there 24px ruled grid; brand name 27px at wdth 72; nav links 52px tall, 17px at wdth 82, each icon in a 34px square (7% white, 14% on hover with a 2px nudge); hover goes rail-deep. The foot holds two ruled groups: "This month" (44px month field, 17px) and backup, each action a full-width row with an 18px icon that turns amber on hover; Clear this month is soft red.
- **Active:** a mint tab on the rail with railway-blue 800 text, the icon square filled route red, and a 3px amber bottom rule that grows in from the left.
- **Mobile (820px and below):** the rail becomes a top bar; nav is a five-cell grid with icon over label; foot actions become wrapping tinted chips.

### KPI strip
Ruled, not boxed: a 3px ink rule above and a 1px ink rule below, cells divided by hairlines, condensed figure values; total bonus in route red. Two-up at 1180px and below.

### Machine route bands (signature)
Every machine M-1 to M-9 carries its route colour as a solid band: Dashboard machine column heads (white text), machine-sheet tabs (4px route top rule, solid route fill when selected), the sheet's Day band (solid route) and Night band (ink with a 4px route underline), bonus-by-machine bars drawn to exact share, and the recent-entry machine tags.

### Live row
The row just saved stays lit: amber-soft fill with amber hairlines top and bottom, in both the machine sheet and the recent list, until the next save. The range ladder's selected band uses the same treatment with a full amber inset outline.

### Tags and pills
- **Mode tags:** uppercase 11.5px 800, Fixed on fixed-soft in railway blue, Stitch on stitch-soft in red ink.
- **Pills:** 22px, 1px currentColor border, uppercase, square.

## Do's and Don'ts

### Do:
- **Do** pass machine colour through `--route` (`style="--route:var(--mN)"`) and let components read it.
- **Do** close page heads with the 3px plus 1px ink double rule and panel or table heads with a 1px ink rule.
- **Do** set figures in Archivo 800 at wdth 68 and tables, tabs and controls at wdth 78, with tabular lining numerals.
- **Do** keep the just-saved row amber-lit until the next save.
- **Do** keep corners square, with 2px only on text inputs.
- **Do** keep every machine route colour at 4.5:1 or better against white text.

### Don't:
- **Don't** use floating rounded cards, soft card shadows, or pill navigation.
- **Don't** add shadows to panels, KPIs or tables; only the drawer and toast cast shadows.
- **Don't** use a machine route colour for anything other than that machine.
- **Don't** use amber as a decorative accent; it means live, selected or focused.
- **Don't** use faint (#8d949c) or rule-strong for content text; they are for placeholders, zeros and rules.

## Section rail (13 Dec 2026)
- Replaces the 2-button section switch. Far left, 84 px, ink navy `#0c1322`. One tile per section (icon over a short label); a new section is one more tile, nothing else moves.
- The open section's tile sits on a block in the section colour (Production railway blue `#1d3e8a`, Lot update deep petrol `#0f4c5c`) with a 3 px amber edge. The block slides between tiles (transform, .42s, `cubic-bezier(.16,1,.3,1)`).
- Backup is the bottom tile and opens a small menu beside the rail (Download, Restore, Excel backup, last backup). An amber dot on the tile means no backup was downloaded yet.
- The panel beside the rail shows only the open section: "EmbOS" kicker, the section name as the title, its pages, and the save status line at the bottom.
- Page actions live on the page: Import / Download lot Excel sit in the Lot register header.
- Keys: Alt+1, Alt+2 … open the sections in rail order.
- Phone (≤ 820 px): the rail is a fixed bottom tab bar (sections + Backup) within thumb reach; the lit block slides sideways with an amber top edge.

## Top bar shell (13 Dec 2026, replaces the left section panel)
- Owner: no section panel on the left. Shell = slim rail (76 px, sections + Backup) + a 2-row top bar over the page; the page gets the full width.
- Row 1: a 12 px square in the section colour + the section name (condensed 800, 24 px). Right side: firm menu (ST / SA badge), month picker, Import Excel month, save status. All controls 40 px, white with a 1px rule, ink on hover.
- Row 2: page tabs (18 px icon + label). Open tab: ink text, icon in the section colour, 3 px rule in the section colour under it. Counts as small head-tint chips (Waiting count amber). Lot update shows a "Thread cards" group after a hairline divider.
- A 3 px rule in the section colour runs along the top of the bar; it changes colour with the section.
- No kicker above the section name (banned).
- ≤ 1100 px: save status hidden, "This month" label hidden. Phone: name + controls wrap into two lines, the tabs scroll sideways, the rail is the bottom tab bar.

## Logo (15 Dec 2026, the owner's logo)
- The owner supplied the logo: a navy calligraphic "E" with a gold needle and gold thread loop above "EmbOS" ("Emb" navy, "OS" gold) and "EMBROIDERY OPERATING SYSTEM" between gold rules, embroidered on linen.
- Colours taken from it: navy `#111d35`, gold thread `#d0983a`, linen `#ebe2da` / `#ece4db`.
- Files: `img/embos-logo.jpg` (full logo, 1600×900), `img/embos-mark.jpg` (the E + needle monogram, 160 px, for the rail), `img/favicon-64.png` (tab icon), `img/apple-touch-icon.png` (180 px, phone home screen). The monogram files are crops of the owner's image with feathered edges on linen.
- Opening screen: linen ground; the full logo opens outward from the needle's eye (clip-path circle) while settling from a 3% zoom; a gold line runs underneath; the screen lifts away. Soft radial mask so the image melts into the ground.

## Jobwork section (19 Dec 2026)
- Third rail tile, section colour ledger green `#1e5b3a` (margin is money kept: green reads as gain; a red or maroon section would read as loss). Pages in the top bar: Bills · Month sheet · Workers to pay (keys 1–3, N new line, / search, ← → month).
- One ruled ledger, no card boxes: a ruled filter bar; the figure strip (3px ink top, 1px ink bottom, hairline cells, condensed 800 figures, margin cell on green-soft with the figure in section green; still-to-pay on red-soft in red ink); ruled tables with sticky head and foot, date shown once per day.
- **Signature, the split rule:** every sale drawn to exact share as what was paid out (one ink tint per kind of cost: job, cut, stone, saroski, fitting, darkest first) plus the margin in section green. Under the strip at 10px, per company and party row at 6px (hidden under 1320px). Workers to pay uses it as paid (green) against still to pay (red-soft).
- Companies are neutral ruled codes (1px ink box, ST / SI / SA / MC / VF); machine route colours never mark a company.
- Bill line dialog: ruled fieldsets with route-red uppercase legends (Bill · Pieces and rate · Paid out), and a receipt line always in view above the buttons: Sale − Paid out = Margin in condensed figures.

## Start page (20 Dec 2026)
- Shown when the app opens (after the splash, on the same linen #ece4db so the splash lifts straight onto it) and from the rail logo; a firm switch skips it.
- Greeting by time of day ("Good morning / afternoon / evening") over the long date; no kicker. Three tall panels in the section colours (Production #1d3e8a, Lot update #0f4c5c, Jobwork #1e5b3a), white text, square, no shadows: icon in a 52px tile with a gold underline, key number in a ruled box, a large faint outline icon behind, the section name in condensed 800, one line of what it holds, two live figures (shifts and stitches this month; lots waiting and on program; still to pay and bill lines), and "Open …".
- Signature: a gold running stitch (#d0983a dashes, the logo's thread) sews across all three panels at the height of the icon tiles.
- One moment at app start: panels rise in turn (120 / 220 / 320ms), the stitch sews left to right, and the picked panel's colour floods out from the press (clip-path circle, 560ms) before the section shows. From the rail logo it opens and closes at once; reduced motion turns all of it off.
- Keys: 1 / 2 / 3 open, arrows move, Enter opens, Esc closes when opened from the rail. Hover or focus widens a panel (flex-grow). Phone: panels stack and the page scrolls; key hints hidden.
- Owner mockup (20 Dec 2026) replaced the look: "EmbOS" wordmark between thin rules in the head; panels get 8px corners, a gentle top-left light and darker foot gradient, a soft drop shadow, two faint concentric arcs at the right, a 60px line icon (Jobwork: briefcase) with a 52px gold bar under it, wide-cut 800 names aligned at one height, the two figures split by a vertical rule, and a gold underline on "Open …". The gold stitch line was removed.
- Owner, 20 Dec 2026: no figures on the start page. Each panel shows its pages as stops on a route line (Dashboard · Sheets · Salary · Rates; Register · Waiting · Delivery · Cards; Bills · Month · To pay): hollow stops on a thin white rule, the first stop gold; on hover or focus the rule fills gold and the stops light up in turn.
- Owner, 20 Dec 2026 (like Claude's home): the small logo and "EmbOS" (21px) sit in the top-left corner, the close button top-right; the greeting is centred above the panels with the date under it, and the key hint is centred below.

## Jobwork after 25 Dec 2026 (sale and purchase only)
- Owner: Jobwork shows sale and purchase only. Margin, the split rule and Workers to pay are gone (the split-rule and margin notes in "Jobwork section" above no longer apply). Pages: Sheet · Bills · Year (keys 1–3).
- **Year dashboard** (owner: "dashboard like, Linear insights, matching the theme"). Filter bar (company segment, ‹ FY › year select, Month select "Whole year" or one month), a title line "All companies FY 2026–27", then the ruled figure strip (Sale on green-soft in section green, Purchase, Pieces billed, Bill lines; lakh/crore short form under each).
- Below: ruled panels (sheet fill, 1px hairline box, 14px uppercase narrow head closed by a 1px ink rule, no shadows, square). Row 1: **Sale and purchase by month** chart (12 columns Apr–Mar, paired bars: sale ledger green, purchase ink k1; 4 hairline ticks in ₹ L / Cr with an ink baseline; empty months faint) beside **Purchase by kind** (ranked rows, ink tint per kind darkest first, 6px share track on mint). Row 2: **Companies** (all five, click to filter) beside **Parties** (ranked table, 4px sale track under each name, top 12 then Show all, sticky ink-ruled foot).
- Amber marks the chosen month column (amber-soft fill, 3px amber under the label, other months dim to 38%) and the chosen company row. Under 1100px panels stack; strip two-up; phone chart 220px.
- Owner, 25 Dec 2026: page renamed **Dashboard**. Filter bar adds Party, Jobworker and Work selects; active filters show as amber tags in the title line ("All companies [MANSI] FY 2026–27"). With Jobworker or Work on, Purchase is only that work and Sale is captioned "of the bills with this work". A **Jobworkers** panel (ranked, ink k1 track) stacks under Companies. Every list row (company, kind, jobworker, party) is a toggle filter: amber-soft fill and a 2px amber under-rule when chosen.
- Owner, 25 Dec 2026 (later): Purchase by kind panel removed; the chart is "Sale by month" (one green bar per month). Choosing a party opens a **Ledger** panel under the figure strip: one block per firm (2px ink rule, sticky firm head with the ruled company code), bill lines oldest first, a green-soft firm total, and an ink grand total pinned at the bottom.

## Rounded look and full screen (27 Dec 2026, owner)

This replaces the "square corners" rules above. The last section of `css/styles.css` holds it.

- **Corners:** `--r-s` 6px (tags, small boxes), `--r` 10px (buttons, inputs, segments), `--r-m` 12px (panels, tables), `--r-l` 16px (windows). Status marks and counts are pills. Machine sheet cells stay square.
- **Text on screen:** 13, 15, 17, 20, 24, 28, 36, 48 px only. Phone bottom bar labels are 11px. Printed pages (`.tk .tc .pc- .p- .pu-`) keep their own sizes.
- **Page head:** 28px title, no rule under it. 24px on short screens.
- **Focus:** ink border with a 3px amber ring.
- **Full-screen tables:** add class `fill` to a `.page`. Its parts keep their height, the table takes the rest, and only the table scrolls (from 821px wide and 520px high).
- **Short screens (800px high or less):** smaller head, 44px rows, no key hints.
- **Class names:** do not style a bare common word such as `.pick`; the start page once covered New entry that way. Use `div.pick` or an id.

## Navigation in the top bar (27 Dec 2026, owner)

Replaces "Section rail" and "Top bar shell" above.

- **Computer:** two rows, no left menu. Row 1 (dark #0c1322): logo (start page, with Search), four sections, Backup. No search here; Ctrl+K also opens it. The open section is filled with its colour and an amber edge. Row 2 (light): pages of the open section; at the right firm, month and import (Production only) and save status.
- **Why:** row 1 was half empty, so the sections fit without extra height. All sections stay visible and one click away; a menu button would need two.
- **Smaller windows:** up to 1290px the save status hides unless there is a problem; up to 1100px Production page icons hide; up to 1000px the firm shows only its badge and import only its icon.
- **Phone (820px or less):** the same buttons are the bottom bar.
- The markup keeps the names `rail`, `#sectSwitch`, `#railFind`, `#railBackup`, because the scripts use them.

## Start page and Search (27 Dec 2026, owner)

Replaces "Start page (20 Dec 2026)" above.

- **Start page:** beige ground, greeting, one white search box (68px, ink border), example words from the browser's own data, then four section cards. A card opens its section; the page buttons in it open that page. No route line, no numbers on cards.
- **Search window:** box on top, tabs by kind, list left (up to 390px), answer right. The best match is answered at once, so nothing must be opened to read it. On a phone the answer covers the list, with "Back to results".
- **Kinds and colours (`.fk-*`):** Design amber-brown, Party blue, Party challan petrol, Bill and Job challan green, Khata / jobworker violet, Thread colour pink, Note grey, Statement plum. The name is always written, colour is never the only sign.
- **Answer order:** kind and name, main button, piece flow (Came in, Waiting, On program, Delivered, Billed), then tables. Links inside open another answer; Back returns.
- **Words:** say "Bills", "Lots", "Came in". Do not use "bill line" or join facts with dots.

## Borders (27 Dec 2026, owner)

- **Bold, 2px `--edge` (#55776a):** inputs, buttons, segments, tables, panels, window heads.
- **Bold, 2px ink:** total rows.
- **2px `--rule-strong`:** where a new lot starts, steps of a form, tiles in one strip.
- **Thin, 1px:** rows and columns inside a table. Keep them thin, or the bold lines stop meaning anything.

## Calmer text, white tables (27 Dec 2026, owner)

- The owner was shown three new themes and chose to keep this one. Do not change the palette without asking.
- **Weights:** 700 for key figures, names and buttons, 650 for labels. 800 only in print and machine sheet cells.
- **Width:** titles wdth 92, tables and tabs 86, big figures 80.
- **Case:** headings and labels in normal case. Capitals only for data (party names, designs).
- **Tables are white,** panels around them pale mint, page mint.

## Folder tabs and lock screen (27 Dec 2026, owner)

- Row 2 of the top bar is a strip in the section colour. The open section joins it from above, the open page is a mint tab with an amber top edge that joins the page. Other tabs are white text on the strip.
- Lock screen: plum card, amber lock tile, four boxes, number pad. Checked by itself after the 4th digit. A wrong password shakes the boxes and says so in words. It is a screen lock only; data is not encrypted.

## Statements dashboard (27 Dec 2026, owner: "easy to understand, highlight text")

- **One sum, left to right:** Opening + Deposit − Withdraw = Balance. The balance is the only 48px figure on the page.
- **Three meanings, three colours:** green `--in` is money in, red `--out` is money out, plum is the balance. Signs (+ − =) and words always stand beside the colour.
- **Company is a tile with its balance,** not a code button. A company with no statement says so in the tile and gets no empty table row.
- The latest month has an amber row. Money from / Money to carry their total in the heading and list ten names, then "n more names".
- The Sheet uses the same colours: green Deposit side, red Withdraw side, plum balance.

## Upaad more than the pay (27 Dec 2026, owner)

- Extra upaad is worked out from the shifts and upaad of the earlier months, never stored. Correcting a shift, a day rate or an upaad corrects every later month (`carryInto` and `settle` in store.js).
- Amber means money moved from another month ("₹10,000 extra from June"). Red means more than the pay ("₹10,000 goes to July"). The month is always named.
- Giving more than the pay left asks once, with the extra amount and the month it will be cut from.

## Outstanding (27 Dec 2026, owner)

- **Keep it this simple.** The first version had a matching box, a window, tabs and a sum; the owner could not follow it. Do not bring those back.
- One list: party, "3 of 5 bills not paid", amount. A click opens its bills in place. Unpaid bills first, paid ones below in grey. Quiet colours (28 Dec 2026, owner): ink on white and cream, only the word Paid is green. One button per bill: Mark paid, or Undo.
- The app marks a bill paid by itself only when party, bill number and amount all agree with a deposit. If a deposit only names open bills ("4*10"), a green line says so and the user decides.
- Data in the statement store: `pays`, `hand`, `skip`, `old` (see `empty` in statement.js). `outstanding()` works everything out; Jobwork data is never changed.

## Search (28 Dec 2026, owner) replaces the 27 Dec search window

- One table, four columns: Party, Design, Lot position, Company and bill no. Do not add tabs, panels or other kinds of results back.
- The position is a coloured word: amber Waiting, blue On program (khata under it), green Delivered, amber-green Part delivered, grey closed.
- A lot without a typed delivery takes its bill from Jobwork by party and design, oldest lot first (`build` in search.js). This is only for showing; Lot update is not changed.

## Cream background (28 Dec 2026, owner) replaces mint

- Page `--ground` #f5f0e9 (same as the start page; made lighter the same day), panels `--sheet` #fcfaf7, table heads and totals `--head` #ece3d8, lines `--rule` #e0d7cb / `--rule-strong` #ab9c8b, bold borders `--edge` #75685a. Where older notes here say mint, read cream.
- Green stays only where it means something: money in, delivered, saved.
- Printed pages (`#printArea`, `.tk`, `.tc`) keep the old values, set at the end of styles.css.

## Soft top bar (29 Dec 2026, owner: "too much contrast and brightness") replaces the dark bar

- Row 1 `--bar` #e9e0d4, text `--bar-ink` #4b4239. Row 2 `--strip`: 14% of the section colour in cream. Text and icons on it `--sect-ink`. All at least 6:1.
- Open section and open page: 3px top line in the section colour. No amber edges, no dark or full-colour blocks in the bar.
- Pale amber (#f3dfae) only for the search icon and the Waiting count.
