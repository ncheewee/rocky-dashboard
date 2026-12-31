# Changelog

Newest first. One line per change: `- [agent] what changed (PR #/commit)`. Agents: `mechanic`, `grok`, `human`.

## 2026-12-31
- [mechanic] data: add EV Charge By MNL receipt 2026-12-31

## 2026-12-28
- [mechanic] data: refresh through 2026-12-27

## 2026-12-21
- [mechanic] data: refresh through 2026-12-20

## 2026-12-14
- [mechanic] data: refresh through 2026-12-13

## 2026-12-07
- [mechanic] data: refresh through 2026-12-06

## 2026-12-05
- [grok] PWA: web manifest, 192/512 icons, and a service worker so Chrome on Pixel can install Rocky to the home screen.
- [grok] Window 2: Efficiency / Distance / Duration spelled out on the heatmap title row (short labels below 1400 px). Heatmap Month/Max weekend purple is darker. Phone unchanged besides the same weekend colour.
- [grok] Window 2: Efficiency / Distance / Duration chips sit on the heatmap title row, right, smaller. November lines up with Efficiency by speed. Phone unchanged.
- [grok] Window 2: Efficiency / Distance / Duration chips sit under the heatmap title (not the shared strip). Daily distance title matches heatmap / efficiency size; November and December are the same size and colour; no rule on the calendar card; months split the card evenly. Phone unchanged besides the chips staying on the heatmap.
- [grok] Window 2: Efficiency / Distance / Duration chips sit in the shared strip (green / blue / orange, distinct from Week / Month / Max). Efficiency bars line up with heatmap days; better/avg/higher legend fills the gap. Daily distance: November title matches the other titles in blue; no purple weekends; km ramp 0 → 120+ (darker = more). Phone calendar drops purple weekends.
- [grok] Window 2 left card: shared period + Week/Month/Max on one strip; heatmap and Efficiency by speed equal columns with a vertical rule and titles on the same row. Phone unchanged.
- [grok] Window 2: heatmap and Efficiency by speed share one Week/Month/Max, side by side on the left 60%; Daily distance is the right 40% with months stacked. Phone unchanged.
- [grok] Window 1 chips sit above the tiles with a gap; tile numbers and WoW follow the paged Week/Month window. Daily distance: purple weekends, blue km bins. Heatmap and Efficiency by speed: Week/Month/Max with ‹ › and slide (heatmap Month/Max are day cells). Phone: calendar colours and heatmap/efficiency chips.
- [grok] v2 desktop Window 1: four stacked charts (Distance & Energy, Charging spend, Charge & Discharge, harsh-only driving style) on the left 65%; 2×4 tiles on the right; one Week/Month/Max top-right with period-on-period deltas. Window 3: battery health in the driving-style slot. Phone unchanged. v1 freeze: tag `v1` + `docs/v1/` screenshots.
- [grok] Month weekends: purple type on dark, no tiles. Charge & Discharge Week/Max axis matches Charging spend. Phone unchanged.

## 2026-12-04
- [grok] Month weekends: light-grey tiles behind x-axis dates only (plot unshaded). Phone unchanged.
- [grok] Month views: no day verticals; weekend columns invert light/dark (dark type on light tiles). Phone unchanged.
- [grok] Window 1 Month: all four charts share the Charge & Discharge x-axis (weekend columns, DOW + date, 13 px dates). Phone unchanged.
- [grok] Chart ‹ › sit on the selected Week/Month (and Battery health Month/Year) chip: green when that direction can page, grey when it cannot. Phone unchanged.
- [grok] Week/Month charts: ‹ › arrows (right greyed on the latest window) and a slide when paging. Battery health chips Month / Year / Max; Month and Year use calendar x-axis ranges. Phone unchanged.

## 2026-12-03
- [grok] Charts: pan by dragging the plot (arrows dropped); Month is a calendar 30/31-day axis even when incomplete; Distance & Energy hover chip restored. Phone unchanged.
- [grok] Desktop: Week / Month / Max chips; Week/Month charts pan on the x-axis; tile sparks only on Month (last 4 weeks) and Max; heatmap 23:00 row inset; charging kW | maplet side by side on every desktop height. Phone unchanged.

## 2026-12-02
- [grok] Desktop: tile and stats labels stay the same on week / month / max; heatmap Duration chip, 23:00 row visible, no desktop heatmap/calendar legends; 100+ speed band on last month; Window 3 cards capped and driving style left/right like 1440. Phone unchanged.
- [grok] Desktop: 4×2 tiles with WoW beside the value and Last week / Last month / Max to the right; health chip off the line; calendar km bottom-right; speed / rest / stats period chips; Top 10 Trips; Window 3 and 5 use the 1440 composition on 1080. Phone unchanged.
- [grok] Window 1: efficiency overlays Distance & Energy on the right axis; Charge & Discharge / Battery health titles; health chips Last month / Last 1 year / Max; spend legend dropped; tile WoW stays on one line.
- [grok] Desktop windows keep one composition across Mac/PC/monitors: centred 1920×1000 stage, 4×2 tiles under 1400 px, compact chrome on short screens, charging map always under the kW curve. Phone unchanged.

## 2026-11-30
- [mechanic] Screen 1 top row: Distance & Energy = daily km + kWh used clusters with efficiency line; Charging spend = S$ charged per day; both Last week / Last month / Max (DAILY[].kwhUsed added)
- [mechanic] Screen 3: two charging cards side by side (latest first); driving style tiles show last week + WoW
- [mechanic] Efficiency & Cost: tight kWh/100 km axis (line band above the S$ bars); screen-3 charging card ~55% width
- [mechanic] Desktop screens 2 and 4 = the live layout before PR #14 (heatmap | calendar / speed; rests | trips); repeats removed, last-week trips/rests/charges cards dropped
- [mechanic] Desktop screens 2 and 4 restored to the earlier single-page layout (owner: change only 1, 3, 5)
- [mechanic] Desktop screens per review: Distance & Energy (D/W/M), new Efficiency & Cost (line + bars, LW/LM/Max), battery health (3 mo / 10 y, Y max 108%), battery charge (LW/LM/Max); tyres 40% | charging / driving style; weekly-only and week-only duplicate charts removed
- [mechanic] Single page instead of chips: last-week sections first (WoW deltas + weekly sparklines in tiles), then weekly trends, stats last week vs overall, insights
- [mechanic] Scope chips Last week / Overall replace the per-panel range pills; WoW deltas, weekly sparklines, per-week charts, partial 11–15 Nov week, insights card; WEEKS/TRENDS in dashboard.json
- [mechanic] data: refresh through 2026-11-29 (XPENG export 23–29 Nov: km, drives, SOC, tyres, SOH)
- [mechanic] data: refresh through 2026-11-29 (no new XPENG export: portal needs sign-in; receipts unchanged)

## 2026-11-27
- [grok] Desktop charging: kW curve above the maplet; map has town and major-road labels, still cropped, no pin. Phone unchanged.
- [grok] Desktop charging maplet: crop to fill (no stretch); simple light neighbourhood map. Phone unchanged.
- [grok] Combo chart kWh/S$ follow MNL receipts (billed, not pack-ingested), including days after the XPENG export; km stays dashed until the next export.
- [grok] Desktop: tile hover shows next-level figures; Spent splits chart nights vs receipts after the XPENG export. Window-3 map is the same height as the kW curve. Phone unchanged.
- [mechanic] data: add EV Charge By MNL receipt 2026-11-26

## 2026-11-26
- [grok] Charging cards: MNL receipt site name on every card; desktop also has a neighbourhood map (no pin).

## 2026-11-25
- [mechanic] Data: optional `CHARGES[].site` (charging development name only, e.g. "Nuovo") from MNL receipts via new `scripts/parse_mnl_receipt.py`; `check_data.mjs` rejects address-like values. Schema stays 1.
- [grok] Desktop: drop the distance/cost hover chip; heatmap has no selected-drive line under the week label and no numbers on the blocks (hover still shows the detail).
- [grok] Desktop: hover details on distance, battery-health, driving-style and heatmap points; health defaults to First 3 months; style tiles shortened; calendar km heavier than the date; kWh/100 km on each speed and trip row.
- [grok] Desktop: drop battery-health legend and keep the 104.9% chip inside the plot; driving style is 60% scatter / 40% 2×2 tiles with short axes only; efficiency-by-speed is one row per band (label in the bar, share figures right of kWh).
- [grok] Desktop legends: combo filters above the km/kWh/S$ legend; charge legend 2-col on the heading (off the line); health legend two lines, right-justified; driving-style tiles in a row under the scatter. Heatmap chips on the title row; calendar km at the top of each cell; speed-band label glued to its bar with space between bands.

## 2026-11-24
- [grok] Desktop chrome: window-1 chips on the title row, daily cost labels horizontal, charge/health legends stacked inside the plot, driving-style tiles overlay the scatter; calendar km inset; all six speed bands visible; charging kW axis + centred stats; tyre sparklines with date axis; trips colour/range legend. Phone unchanged.
- [grok] Desktop fit: x-axes visible on the four window-1 charts; heatmap/calendar/rest/trips/insights clip to the window (no inner up/down scroll); all segments framed; charging cards stretch; tyre legend centred, placard line dropped; rest filters Latest 10 / Longest 10 with numbers on one row.
- [grok] Desktop only: five snap windows (header + 4 equal charts · heatmap/calendar/speed · charges+tyres · rest+trips · Other Highlights + insights). Phone layout unchanged.
- [mechanic] Docs: the GitHub Pages site is the single dashboard (canvas Page retired); Monday refresh updates only this repo.
- [mechanic] Repo made public; GitHub Pages deploy workflow (`pages.yml`), Vite base `/rocky-dashboard/`.
  Live at https://ncheewee.github.io/rocky-dashboard/. Docs: public-repo rules, Monday refresh updates repo + canvas Page.

## 2026-11-23
- [mechanic] Initial port of the Grok Bot Page "Rocky · L03 Dashboard" to a standalone Vite + React + TS app.
  Data moved to `src/data/dashboard.json` (schema 1, data through 22 Nov 2026), pipeline in `scripts/`,
  system/toggle light-dark theme, CI (typecheck, build, data check), AGENTS.md / DESIGN.md.
