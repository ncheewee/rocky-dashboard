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
6. **Tiles / cards:** 2 px border in the accent colour on all four sides + accent `14` (8%) tint. No left-edge-only accents. Desktop Window 1: 2×4 on the right, WoW beside the value, one Week/Month/Max in the window bar. Phone: 2 per row.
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
The composition lives on a centred stage (`min(100%, 1920px)` × `min(100dvh, 1000px)`) so Mac, PC and large monitors keep the same density. Desktop Window 1 tiles are 2×4 on the right; one Week / Month / Max selector sits in the window bar (top right) and drives the four stacked charts plus the tile values and period-on-period deltas for the paged window (‹ › and chart drag). A gap separates the chips from the tile boxes; the bar does not shrink under 40 px on short viewports. The eight tile labels and the stats card set stay the same on Week / Month / Max (only values, notes and deltas change; Max has no period-on-period delta). Period-on-period deltas (WoW / month-on-month) sit next to the big number and only appear for week and month. Sparklines: none on Week; Month = weekly points that overlap the paged month; Max = all weekly points (partial weeks hollow). Below 1200 px wide: one charging card with a neighbour peeking, tyre sparklines hidden. At 1200 px and up (1440, 1080, and 1080-at-scale share this composition): two charging cards capped at 1440 density; tyre car capped so 1080 matches 1440 density, sparklines under the corner numbers. Short viewports (≤ 860 px / ≤ 760 px) shrink heading, gap and card padding via CSS variables (never under 13 px). Words do not letter-break.
- Window 1: “Updated as of” top left, light/dark toggle top right; one Week / Month / Max chip row (‹ › on the selected Week/Month chip: green when that direction can page, grey when it cannot) in the window bar, with clearance above the tiles. Left 65%: four equal framed charts stacked (Distance & Energy · Charging spend · Charge & Discharge · Driving style harsh-only). Shared gutters so the plots line up; x-axis (Week `Mon 23` / Month purple-weekend DOW + 13 px date) only on the bottom chart. Right 35%: 8 tiles in two columns of four (WoW next to the value; numbers follow the paged week/month). Chart SVG height is the leftover flex space. Drag/swipe pages the stacked plots together with a slide. Max is the full series with no pan. Driving style on this window is harsh trips only (orange `#F2994A` = 1 harsh, red `#E0453A` = 2+; no-harsh trips hidden); Y is braking m/s² on the same day axis. Daily cost labels stay horizontal above the bar. Hovering a Distance & Energy day or a harsh point shows a short detail chip. Charge & Discharge legend is on the heading row (not over the line); desktop Y ticks 0 / 50 / 100. Daily kWh/S$ are MNL receipt billed (wall), not pack-ingested; a receipt after the XPENG export still gets a kWh bar and S$ point (km dashed). The Spent tile is the same billed total.
- Window 2: left 60% is one framed card. Shared strip at the top: period (`23–29 Nov` / `Nov 2026` / `11 Nov–now`) on the left, Week / Month / Max (‹ › on the selected Week/Month chip) on the right — the period applies to both panels. Below, two equal columns split by a 1 px vertical rule; titles sit on the same row (`Driving Heatmap` | `Efficiency by speed` + `kWh/100 km`). Heatmap keeps Efficiency / Distance / Duration chips under its title. Week is the hour×day grid with left/right swipe. Month is a Mon–Sun calendar of day cells coloured by the mode. Max is one row of day cells per week. Weekend date numbers are purple (`#C9A7F5` dark / `#6C3FA0` light); Distance day cells use the same blue km bins as Daily distance. Desktop heatmap has no colour-legend row. Hovering a drive block or a Month/Max day shows a short detail chip; desktop Week blocks have no in-chip numbers. Right 40%: Daily distance, two months stacked top/bottom (November above December until a second data month exists). Daily-distance day number is muted at the top-left of the cell; km sits at the bottom-right with the same inset. Weekend day numbers and S/S headers are purple; km fill is a blue ramp (grey for 0 / unknown). Desktop calendar has no km-bin legend. Speed bands share the heatmap’s Week / Month / Max; all six bands including 100+ on every period; compact rows — label inside the bar, value on the right, `% km · % min` under each bar, kWh/100 km on the heading.
- Window 3: tyres 40% left, full height (legend centred under the car; no placard line; per-corner cold-bar sparkline under the numbers, with a date x-axis; car size capped so 1080 matches 1440) · charging sessions + battery health 60% right. Charging: two cards at 1200 px and up (latest first, swipe/arrows for older), each card capped at 1440 width so 1080 does not stretch; kW axis on the right of the profile; map **beside** the kW curve (curve | maplet), cropped not stretched, town and major-road labels, no pin; map stays on all desktop heights including short viewports. Battery health (Month / Year / Max; ‹ › on the selected Month/Year chip) fills the slot that held the driving-style scatter. The full pedal-vs-brake scatter stays on the phone column.
- Window 4: Resting with aircon | Top 10 Trips, equal columns, no inner scroll. Resting: Week / Month / Max chips with the five numbers on top; Latest 10 / Longest 10 list below. Trips chips: Recent / Distance / Time / Efficient; kWh/100 km sits after each row’s efficiency number (no heading colour legend).
- Window 5: Driving and car stats (Week / Month / Max chips; auto-fill cards like 1440 so 1080 stays one screen) then Insights filling the rest. Insights always use the max-period TRENDS / INSIGHTS.

## Charts and semantics

- **Charge & Discharge:** Y 0–108%. Legend Charging / Driving / Parked (awake) / Asleep (no data, faint dotted).
  Week / Max x-axis matches Charging spend (`Mon 23` on Week). Month weekends are purple type (`#C9A7F5` dark / `#6C3FA0` light) with no tiles and no day verticals. Desktop: legend on the heading row, Y ticks 0 / 50 / 100. Week / Month x-axis matches the selected grain; ‹ › on the selected chip (green enabled, grey disabled) and drag page the plot with a slide. Max is the full series with no pan. Month x-axis is a DOW letter over a 13 px date, weekend dates in purple (same on Distance & Energy, Charging spend and Battery health).
- **One page.** Desktop Window 1 has a single Week / Month / Max selector (window bar, top right) for the four stacked charts and the tiles. Other windows keep panel-local chips. Desktop tiles: selected period’s value + period-on-period delta for week and month only (green better / red worse for kWh/100 km, S$/100 km, harsh per 100 km; grey for km, drives, drive time, spend, health in pts). Sparklines only on Month (last 4 weekly points) and Max (all weekly points; partial weeks hollow). Week has no sparkline. Max has no delta.
  Desktop screens (stage 1920×1000, fluid down to 1024): 1 left 65% four stacked charts [Distance & Energy / Charging spend / Charge & Discharge / Driving style harsh-only] (shared Week/Month/Max; ‹ › on the selected Week/Month chip) | right 35% 2×4 tiles;
  2 left 60% heatmap | efficiency (equal columns, vertical rule, shared period + Week/Month/Max) | right 40% daily distance months stacked (purple weekends, blue km);
  3 tyres (40%, full height) | [charging sessions (two cards side by side, width-capped to 1440, latest first, swipe/arrows for older; kW curve | maplet; stats in 4 columns) / battery health (Month/Year/Max; ‹ › on the selected Month/Year chip)]; 4 resting (period chips + latest/longest 10) | Top 10 Trips (Recent/Distance/Time/Efficient); 5 stats (Week/Month/Max, same card set, 1440 auto-fill cards) + insights (always max). Each panel appears once on desktop except driving style (harsh time chart on Window 1; full scatter on phone only).
  Phone: the same order stacked (tiles, Distance & Energy, Charging spend, Battery health, Charge & Discharge, … Driving style scatter).
  Partial weeks (<7 days of data) are faded/hollow and never a WoW baseline or best/worst.
- **Driving style (desktop Window 1):** time chart of harsh trips only (orange `#F2994A` = 1 harsh, red `#E0453A` = 2+; no-harsh trips hidden). Y is braking m/s². Same Week / Month / Max as the three charts above; the shared x-axis lives on this bottom chart.
- **Driving style (phone):** pedal-vs-brake scatter plus 2×2 tiles. Tiles: last full week + WoW vs the previous full week (heavy accel pt, lower good; harsh /100 km, lower good; cornering g, lower good; braking share, grey), overall in the note.
- **Distance & Energy:** per-day clusters of km (left axis) and kWh used driving (XPENG `kwhUsed` bars, not kWh charged); kWh/100 km overlays the bars on the right axis (tight range, min/max ± max(0.4, 12% of span), snapped to 0.5/1/2). No avg line, no bar totals in the legend. Daily bars; weekly clusters only on Max when a day would be narrower than 16 px. Week shows 7 days and pans across weeks (‹ › on the Week chip, and drag, with a slide). Month is a calendar month (30/31 days) even when data does not fill it — empty days stay on the axis, with the same purple-weekend DOW + date x-axis as Charge & Discharge (13 px dates). Max is the full series with no pan. Desktop hover shows date, km, kWh used and kWh/100 km. Arrows on the selected chip are green when that direction can page and grey when it cannot (right grey on the latest window).
- **Charging spend:** actual S$ charged (receipts) as bars on the day the charge started; days without a charge stay on the axis at zero; pending receipts dashed. No legend when there is only billed spend. Same Week / Month pan as Distance & Energy (calendar month on Month, including empty days, same DOW + date x-axis; ‹ › on the selected chip and slide). Max has no pan.
- **Battery health:** measured capacity ÷ rated 71.2 kWh = 100%. Uncertainty band ±1.5 pt. No legend.
  Warranty: 70% at 8 yr / 160,000 km, 62% at 10 yr / 200,000 km (extended); red zone below 62%. Y max 108%. Chips: Month / Year / Max. Month is a calendar month (30/31 days) with the same purple-weekend DOW + date x-axis as Charge & Discharge; Year is the calendar year (Jan–Dec); Max is delivery → 10-year warranty. ‹ › sit on the selected Month/Year chip (green when that direction can page, grey when it cannot; right grey on the latest window). The current-health chip stays fully inside the plot and is placed off the line. Hover a reading for date, kWh, % of new and the ±1 pt band.
- **Driving Heatmap:** Week / Month / Max chips with ‹ › (green enabled, grey disabled) and a slide. Week is one Mon–Sun hour grid, swipe or ‹ ›; drives as blocks at exact times; Efficiency / Distance / Duration. Month is a calendar of day cells coloured by the selected mode; Max is week rows of day cells. Weekend date type is purple; Distance day cells use the blue km bins. Desktop hover on a block or day shows time, km, minutes and kWh/100 km; no selected-drive line under the week label; Week blocks have no in-chip numbers; no desktop colour legend. Hour 23 sits fully inside the rounded pane (bottom inset). Phone keeps the line, the in-block numbers, the colour chips, and the same Week / Month / Max chips.
- **Daily distance:** purple = weekends (S/S headers and day numbers, `#C9A7F5` dark / `#6C3FA0` light). km fill is a blue ramp (light `#E8ECEF` / `#D6E9FB` / `#8BC2FA` / `#2F80ED` / `#1860C8` / `#0B3D8C`; dark `#2A3036` / `#1A3A5C` / `#1E5A8A` / `#2F80ED` / `#4A9BFF` / `#9CCBFF`). 0 and unknown stay grey. Phone legend lists the blue bins.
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
