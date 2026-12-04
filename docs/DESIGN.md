# Design spec

This repo and https://ncheewee.github.io/rocky-dashboard/ are the reference for the look. Keep changes consistent with what is there.

## Hard rules

1. **Mobile-first at 412 px** (CSS px). Phones/tablets (< 1024 px) = single column. Desktop = ≥ 1024 px.
2. **Type:** nothing under 13 px. Chart axis labels 14 px. Section headings 24/30 px, weight 600, letter-spacing −0.25 px.
   Body 13 px, line-height 1.385. System font stack.
3. **No prose.** Labels, numbers, short chips and legends only. No explanatory paragraphs, no in-page title.
4. **Light + dark, both high-contrast.** Colours come from `useGrokTheme()` tokens (`theme.text.*`, `theme.bg.*`,
   `theme.border.*`, `theme.dataviz.*`). Hard-coded hex is fine only for the semantic palettes below.
5. **No inner vertical scroll.** Desktop windows clip to the viewport (`overflow: hidden`); nothing inside a window
   scrolls up/down. Charging sessions may swipe left/right. Pill rows `flex-wrap`. Grids use `minmax(0, 1fr)`.
   Check `scrollWidth` equals the viewport (desktop shows 1910 at 1920 because of the stable scrollbar gutter).
6. **Tiles / cards:** 2 px border in the accent colour on all four sides + accent `14` (8%) tint. No left-edge-only accents. Desktop: 4×2, WoW beside the value, period pills to the right of the grid.
7. **Never invent data.** Estimates are labelled (`est.`, `≈`, dashed bars). Missing data shows `–` or a dashed pill.
8. **No GPS pin, no street / unit / postal.** Receipt development name and an approximate neighbourhood map (no marker) are allowed.
9. Data starts 11 Nov 2026 (`START_DATE`). Monday refresh shows XPENG through the Sunday before; a later MNL receipt extends the daily chart (`TODAY`) to that session’s start date. Combo kWh / S$ are billed (receipt); km after the export is missing (dashed).

## Layout

Frame: body padding 16 px (< 600 px) or 24 px 32 px; `#root` max 72rem centred (desktop overrides to full width).
Sections are 64 px apart (mobile), heading → body 16 px.

**Mobile order:** tiles (2 per row) · Distance, energy and cost · Driving Heatmap · Charge & Discharge ·
Charging sessions (swipe cards) · Battery health · Daily distance · Resting with aircon · Tyre pressure ·
Driving style · Efficiency by speed · Top 10 Trips · Driving and car stats · Insights.

**Desktop (≥ 1024 px):** five full-viewport windows that snap (`scroll-snap-type: y mandatory`, `scroll-snap-stop: always`). The reader cannot rest between windows. Phone layout is unchanged. Every segment uses the same 1 px framed card as the window-1 charts.
The composition lives on a centred stage (`min(100%, 1920px)` × `min(100dvh, 1000px)`) so Mac, PC and large monitors keep the same density. Desktop tiles are always 4×2; Week / Month / Max pills sit in a column to the right of the grid. The eight tile labels and the stats card set stay the same on Week / Month / Max (only values, notes and deltas change; Max has no period-on-period delta). Period-on-period deltas (WoW / month-on-month) sit next to the big number and only appear for week and month. Sparklines: none on Week; Month = last 4 weekly points; Max = all weekly points (partial weeks hollow). Below 1200 px wide: one charging card with a neighbour peeking, driving-style tiles in a row under the scatter, tyre sparklines hidden. At 1200 px and up (1440, 1080, and 1080-at-scale share this composition): two charging cards capped at 1440 density; driving-style scatter 60% / 2×2 tiles 40%; tyre car capped so 1080 matches 1440 density, sparklines under the corner numbers. Short viewports (≤ 860 px / ≤ 760 px) shrink heading, gap and card padding via CSS variables (never under 13 px). Words do not letter-break.
- Window 1: “Updated as of” top left, light/dark toggle top right; 8 tiles in two rows of four (WoW next to the value; Week / Month / Max to the right of the boxes); four equal framed charts filling the rest (Distance & Energy · Charging spend | Battery health · Charge & Discharge). Chart SVG height is the leftover flex space so x-axes stay visible. Filter chips sit top-right of the heading. Week / Month on Distance & Energy, Charging spend and Charge & Discharge show that grain on the x-axis; ‹ › sit on the selected Week/Month chip (green when that direction can page, grey when it cannot) and drag/swipe page the plot with a slide. Max is the full series with no pan. On Month, all four Window 1 charts share the Charge & Discharge x-axis: no day verticals; weekend columns invert light/dark (dark type on light tiles in dark theme, light type on dark tiles in light theme) through the plot and the date band; DOW letter over the date, month name at the left; date type 13 px so 1440 is not cramped. Daily cost labels stay horizontal above the dot. Hovering a Distance & Energy day, a battery-health reading or a driving-style point shows a short detail chip. Charge & Discharge legend is on the heading row (not over the line); desktop Y ticks 0 / 50 / 100. Battery health has no legend; chips Month / Year / Max (Month = calendar month, Year = calendar year, Max = 10-year warranty window); ‹ › sit on the selected Month/Year chip (green when that direction can page, grey when it cannot); the current-health chip stays fully inside the plot and off the line. Driving style: scatter left 60% with short axis labels only (m/s² and % ticks); four figures in a 2×2 on the right 40%, inset from the card edges, short labels so all three lines stay visible. Daily kWh/S$ are MNL receipt billed (wall), not pack-ingested; a receipt after the XPENG export still gets a kWh bar and S$ point (km dashed). The Spent tile is the same billed total.
- Window 2: heatmap left 40% (fits the pane, no up/down scroll, week swipe is left/right); Efficiency / Distance / Duration chips sit on the heading row so the hour axis can grow. Hour rows fill the leftover height with a bottom inset so the 23:00 row sits fully inside the rounded pane and row height does not jump between chips. Desktop heatmap has no colour-legend row. Hovering a drive block shows a short detail chip; desktop has no selected-drive line under the week label and no numbers on the blocks. Right 60% split into Daily distance (top) and Efficiency by speed (bottom). Daily-distance day number is muted at the top-left of the cell; km sits at the bottom-right with the same inset. Desktop calendar has no km-bin legend. Speed bands (desktop): Week / Month / Max chips; all six bands including 100+ on every period; one row per range — label inside the bar, kWh/100 km on each row, then % of km / % of min to the right.
- Window 3: tyres 40% left, full height (legend centred under the car; no placard line; per-corner cold-bar sparkline under the numbers, with a date x-axis; car size capped so 1080 matches 1440) · charging sessions + driving style 60% right. Charging: two cards at 1200 px and up (latest first, swipe/arrows for older), each card capped at 1440 width so 1080 does not stretch; kW axis on the right of the profile; map **beside** the kW curve (curve | maplet), cropped not stretched, town and major-road labels, no pin; map stays on all desktop heights including short viewports. Driving style: scatter left 60% / 2×2 tiles right 40% at 1200 px and up (same as Mac 1440).
- Window 4: Resting with aircon | Top 10 Trips, equal columns, no inner scroll. Resting: Week / Month / Max chips with the five numbers on top; Latest 10 / Longest 10 list below. Trips chips: Recent / Distance / Time / Efficient; kWh/100 km sits after each row’s efficiency number (no heading colour legend).
- Window 5: Driving and car stats (Week / Month / Max chips; auto-fill cards like 1440 so 1080 stays one screen) then Insights filling the rest. Insights always use the max-period TRENDS / INSIGHTS.

## Charts and semantics

- **Charge & Discharge:** Y 0–108%. Legend Charging / Driving / Parked (awake) / Asleep (no data, faint dotted).
  Week / Max weekends stay purple-tinted (`#6C3FA0` light ink / `#C9A7F5` dark) with day verticals. Month weekends invert light/dark (dark type on light tiles in dark theme) with no day verticals. Desktop: legend on the heading row, Y ticks 0 / 50 / 100. Week / Month x-axis matches the selected grain; ‹ › on the selected chip (green enabled, grey disabled) and drag page the plot with a slide. Max is the full series with no pan. Month x-axis is inverted weekend tiles with a DOW letter over a 13 px date (same on Distance & Energy, Charging spend and Battery health).
- **One page, no page-wide selector** (panel-local chips only). Desktop tiles: selected period’s value + period-on-period delta for week and month only (green better / red worse for kWh/100 km, S$/100 km, harsh per 100 km; grey for km, drives, drive time, spend, health in pts). Sparklines only on Month (last 4 weekly points) and Max (all weekly points; partial weeks hollow). Week has no sparkline. Max has no delta.
  Desktop screens (stage 1920×1000, fluid down to 1024): 1 4×2 tiles + [Distance & Energy | Charging spend] (both Week/Month/Max; ‹ › on the selected Week/Month chip) / [Battery health (Month/Year/Max; ‹ › on the selected Month/Year chip) | Charge & Discharge (Week/Month/Max; ‹ › on the selected Week/Month chip)];
  2 heatmap | [daily distance / efficiency by speed with Week/Month/Max];
  3 tyres (40%, full height) | [charging sessions (two cards side by side, width-capped to 1440, latest first, swipe/arrows for older; kW curve | maplet; stats in 4 columns) / driving style scatter | 2×2]; 4 resting (period chips + latest/longest 10) | Top 10 Trips (Recent/Distance/Time/Efficient); 5 stats (Week/Month/Max, same card set, 1440 auto-fill cards) + insights (always max). Each panel appears once.
  Phone: the same order stacked.
  Partial weeks (<7 days of data) are faded/hollow and never a WoW baseline or best/worst.
- **Driving style tiles:** last full week + WoW vs the previous full week (heavy accel pt, lower good; harsh /100 km, lower good; cornering g, lower good; braking share, grey), overall in the note.
- **Distance & Energy:** per-day clusters of km (left axis) and kWh used driving (XPENG `kwhUsed` bars, not kWh charged); kWh/100 km overlays the bars on the right axis (tight range, min/max ± max(0.4, 12% of span), snapped to 0.5/1/2). No avg line, no bar totals in the legend. Daily bars; weekly clusters only on Max when a day would be narrower than 16 px. Week shows 7 days and pans across weeks (‹ › on the Week chip, and drag, with a slide). Month is a calendar month (30/31 days) even when data does not fill it — empty days stay on the axis, with the same inverted-weekend DOW + date x-axis as Charge & Discharge (13 px dates). Max is the full series with no pan. Desktop hover shows date, km, kWh used and kWh/100 km. Arrows on the selected chip are green when that direction can page and grey when it cannot (right grey on the latest window).
- **Charging spend:** actual S$ charged (receipts) as bars on the day the charge started; days without a charge stay on the axis at zero; pending receipts dashed. No legend when there is only billed spend. Same Week / Month pan as Distance & Energy (calendar month on Month, including empty days, same DOW + date x-axis; ‹ › on the selected chip and slide). Max has no pan.
- **Battery health:** measured capacity ÷ rated 71.2 kWh = 100%. Uncertainty band ±1.5 pt. No legend.
  Warranty: 70% at 8 yr / 160,000 km, 62% at 10 yr / 200,000 km (extended); red zone below 62%. Y max 108%. Chips: Month / Year / Max. Month is a calendar month (30/31 days) with the same inverted-weekend DOW + date x-axis as Charge & Discharge; Year is the calendar year (Jan–Dec); Max is delivery → 10-year warranty. ‹ › sit on the selected Month/Year chip (green when that direction can page, grey when it cannot; right grey on the latest window). The current-health chip stays fully inside the plot and is placed off the line. Hover a reading for date, kWh, % of new and the ±1 pt band.
- **Driving Heatmap:** one Mon–Sun week, swipe or ‹ ›; drives as blocks at exact times; Efficiency / Distance / Duration. Desktop hover on a block shows time, km, minutes and kWh/100 km; no selected-drive line under the week label; blocks have no in-chip numbers; no desktop colour legend. Hour 23 sits fully inside the rounded pane (bottom inset). Phone keeps the line, the in-block numbers, and the colour chips.
- **Tyres (cold, bar):** green ≥ 2.6 · amber 2.5–2.59 · red < 2.5. Desktop: colour legend centred under the car, no placard line; sparkline of cold-bar history under each corner’s numbers, with a date x-axis. Phone still shows placard 2.6 cold. Keep `src/assets/car-topdown-3x.png`.
- **Charging sessions:** power profile 0–8 kW. Site chip (receipt development name) on the heading row. Desktop: kW ticks on the right of the profile; approximate neighbourhood map (no pin) **beside** the curve (curve | maplet), crop to fill; town and major-road labels, not street-level detail; map stays on every desktop height. Phone: site name under the date, no map.
- **Trips chips:** Recent / Distance / Time / Efficient; coloured efficiency number; desktop writes kWh/100 km after each number. Phone still has the “Coloured chip” footnote.
- **Efficiency colours (kWh/100 km):** green better than average, amber around average, red higher; grey < 1 km.

## Theme tokens

Defined in `src/kit.tsx` (`grokPaletteLight` / `grokPaletteDark`), the source of truth for colours:
light bg `#fcfcfc`, text `#141414`; dark bg `#070707`, text `#fcfcfc`; secondary/tertiary text = primary at 60%/40%. Read the file; don't copy values elsewhere.

### Deliberate colour choices

These look like oversights but are intentional:
active pill = page background + primary text + default border (not a filled dark pill); heatmap weekday date chips =
page background with primary text (weekends stay `#6C3FA0`); the heatmap separator under the totals is invisible;
the "0" calendar legend swatch uses `bg.subtle`. Change these deliberately, not by accident.

## Verify before a UI PR

`npm run build && npm run preview` (http://localhost:4173/rocky-dashboard/), then check:

- Phone 412×915 (light + dark, full page): single scrolling column, no `.rk-win`.
- Desktop light + dark, five snap windows, no inner vertical scroll, min font ≥ 13 px, no letter-broken labels: **1024×768** (compact 4×2 tiles), **1440×900**, **1920×1080** (canonical), **2560×1440** (stage centred, same density as 1920).

Wheel/trackpad lands on a window, not between them. Phone layout stays a single column.
