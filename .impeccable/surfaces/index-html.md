---
version: 1
slug: "index-html"
primary_target: "index.html"
related_targets: []
---

# StitchSync app shell (all four pages)

Scope: index.html — Dashboard, New entry, Machine sheets, Salary. Mode: Operate.
Audience: the unit owner, on a phone and a desk screen about equally; checks bonus and pay, enters or corrects shifts.
Task: read the month's numbers at a glance, enter a shift with its live bonus, check a machine sheet, check salary, export to Excel.
Constraints: keep every ID, behaviour, rule and number; plain HTML/CSS/JS; works offline (self-host the face); Indian number format.

## Direction contract

THESIS: The month's production reads like the Indian Railways printed timetable: each machine a route with its own colour and number band, each shift a run, every figure in strict condensed column rhythm. Refuses the SaaS kit (floating rounded cards, soft shadows, navy sidebar with pill nav) the app had.

OWN-WORLD: Railway blue #1d3e8a rail owns the nav edge; route red #c8262e for headings, totals and the active route rule; cool newsprint ground #f3f5f6, ink #121417; amber #e7a415 for the active marker and live (just saved) rows; nine machine route colours at full strength. Archivo variable, width axis: condensed (wdth 70–82) for figures, tables and headings, normal width for body and controls. 1px hairline rules build every table and panel; square corners (2px max on inputs); no shadows except menus.

STORY: The owner sees June's total bonus, stitches and shifts first, then who earned what on which machine; filters narrow it; a click opens an operator's shifts. Entry shows the bonus live; sheets look like the Excel; Salary totals pay.

FIRST VIEWPORT: Blue rail left (brand, Dashboard/New entry/Machine sheets/Salary, month picker at the foot). Main: title "Dashboard" in condensed 800 over a 3px ink rule, period line, Export button right. One ruled filter strip of six fields. A ruled KPI strip: total bonus (red), stitches, Fixed/Stitch shifts, operators — large condensed numerals, no card boxes. Below: operator × machine table whose machine headers are colour route bands.

FORM: Railway Timetable, own list position 7 of 7. seed:1b0a920f244a7868. Raises: one route colour per machine (from Tabbed Manual); bars drawn to exact share (Dance Notation); one committed shell ground (Transit Map); hairline-only grid (Design Annual); saved row stays lit (Split-flap).

SIGNATURE: machine route bands — every machine M-1…M-9 carries its own route colour as a solid header band (Dashboard columns, machine-sheet tabs and Day/Night band, bonus-by-machine bars).

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
