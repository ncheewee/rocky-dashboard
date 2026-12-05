import { Page, Section, Image, useState, useEffect, useRef, useCallback, useGrokTheme } from "./kit";
import type { ReactNode } from "react";
import type { DashboardData, Day, Week, Note, Tile, Stat, SpeedBin, Trip, SohPoint } from "./data/types";
import raw from "./data/dashboard.json";
import carPng from "./assets/car-topdown-3x.png";

// ---- Data: src/data/dashboard.json, written by scripts/build_ui_data.py (never edit it by hand; see AGENTS.md) ----
// km = odometer km per day (XPENG export). kwh/cost = receipted; kwhEst/costEst = pending estimate (no receipt yet).
const DATA = raw as unknown as DashboardData;
const {
  UPDATED, READINGS_TO, START_DATE, TODAY, DELIVERY, WARRANTY_END, WARRANTY_Y8,
  SOH_RATED_KWH, SOH, SOC_RAW, TRIPS_LONGEST, TRIPS_RECENT, INSIGHTS, TILES, STATS, EFF_BINS, TYRE_HOT,
} = DATA;
const { DAILY, CHARGES, SPEED, DRIVE_MIN, DRIVES, EFF_DAY, RESTS, REST_SUM, TYRE_COLD, STYLE_TRIPS, STYLE_PEAK, STYLE } = DATA;
const WEEKS: Week[] = DATA.WEEKS ?? [];
const TRENDS: Note[] = DATA.TRENDS ?? [];
// partial weeks (fewer than 7 days of data) are shown but never a baseline
const FULL_WEEKS = WEEKS.filter((w) => !w.partial);
const LAST_WK: Week | undefined = FULL_WEEKS[FULL_WEEKS.length - 1] ?? WEEKS[WEEKS.length - 1];
const PREV_WK: Week | undefined = LAST_WK ? [...FULL_WEEKS].reverse().find((w) => w.start < LAST_WK.start) : undefined;


// lo/hi: displayed SOC is whole %, so +-1 pt on the SOC gained (soh_lo / soh_hi)
// [minutes since 11 Nov 00:00, SOC %, state c=charging d=driving p=parked awake]; gaps > 30 min = asleep
// minutes moving per date x hour (SGT), from xpeng.drive_min_by_date_hour



const ACCENTS = ["#2F80ED", "#27AE60", "#F2994A", "#9B51E0", "#EB5757", "#00A3B4", "#D4A20B", "#6C5CE7"];
const FS = 14;

// Desktop layout switch (23 Nov): set by App from the frame size each render; phones (< 1024 px) keep the original single-column layout untouched
// NARROW = laptop/small-desktop width (4×2 tiles, one charging card). SHORT = short viewport (tighter chrome).
let DESK = false;
let NARROW = false;
let SHORT = false;
const vpSize = (): { w: number; h: number } => typeof window === "undefined" ? { w: 0, h: 0 } : { w: window.innerWidth, h: window.innerHeight };
function useViewport(): { w: number; h: number } {
  const [s, setS] = useState(vpSize);
  useEffect(() => {
    const f = () => setS(vpSize());
    window.addEventListener("resize", f);
    return () => window.removeEventListener("resize", f);
  }, []);
  return s;
}

function isDarkTheme(theme: { bg: { base: string } }): boolean {
  const k = (theme as unknown as { kind?: string }).kind;
  if (k) return k === "dark";
  const m = /^#([0-9a-f]{6})$/i.exec(String(theme.bg.base).trim());
  if (m && m[1]) {
    const n = parseInt(m[1], 16);
    return 0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255) < 128;
  }
  return false;
}

function utc(d: string): number {
  return Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)));
}
function niceCeil(v: number): number {
  if (!(v > 0)) return 10;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  const steps = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
  const m = steps.find((s) => n <= s) ?? 10;
  return m * p;
}
function effColor(v: number | null): { bg: string; ink: string } {
  if (v === null) return { bg: "#B8BEC4", ink: "#1F2933" };
  if (v <= 10) return { bg: "#2E9E4F", ink: "#FFFFFF" };
  if (v <= 12) return { bg: "#9ED36A", ink: "#1F2933" };
  if (v <= 14) return { bg: "#F2C94C", ink: "#1F2933" };
  if (v <= 16) return { bg: "#F2994A", ink: "#1F2933" };
  return { bg: "#E0453A", ink: "#FFFFFF" };
}

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [s, setS] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const r = el.getBoundingClientRect();
      setS({ w: Math.floor(r.width), h: Math.floor(r.height) });
    };
    update();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", update);
      return () => window.removeEventListener("resize", update);
    }
    const ro = new ResizeObserver(() => update());
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, w: s.w, h: s.h };
}

function Icon({ name }: { name: string }) {
  const s = { fill: "none", stroke: "#FFFFFF", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
      {name === "route" && (
        <g>
          <path d="M5 17c0-4 10-3 10-7.5S7 6 7 3" {...s} />
          <circle cx="7" cy="3" r="1.6" fill="#FFFFFF" />
          <circle cx="5" cy="17" r="1.6" fill="#FFFFFF" />
        </g>
      )}
      {name === "coin" && (
        <g>
          <circle cx="10" cy="10" r="7" {...s} />
          <path d="M12.5 7.5c-.5-1-1.5-1.3-2.5-1.3-1.4 0-2.4.8-2.4 1.9 0 2.6 5 1.4 5 4 0 1.1-1 1.9-2.6 1.9-1.1 0-2.1-.4-2.6-1.3M10 5v1.2M10 13.8V15" {...s} strokeWidth={1.6} />
        </g>
      )}
      {name === "gauge" && (
        <g>
          <path d="M3.5 14.5a6.5 6.5 0 1 1 13 0" {...s} />
          <path d="M10 14.5l3.2-4.6" {...s} />
          <circle cx="10" cy="14.5" r="1.5" fill="#FFFFFF" />
        </g>
      )}
      {name === "bolt" && <polygon points="11.5,2 4,11.2 9.2,11.2 8.2,18 16,8.6 10.8,8.6" fill="#FFFFFF" />}
      {name === "battery" && (
        <g>
          <rect x="2.5" y="6" width="13" height="8" rx="2" {...s} />
          <rect x="16" y="8.5" width="2" height="3" rx="0.8" fill="#FFFFFF" />
          <rect x="4.5" y="8" width="9" height="4" rx="1" fill="#FFFFFF" />
        </g>
      )}
      {name === "range" && (
        <g>
          <circle cx="10" cy="10" r="7" {...s} />
          <circle cx="10" cy="10" r="3" fill="#FFFFFF" />
        </g>
      )}
      {name === "regen" && (
        <g>
          <path d="M15.5 8A6 6 0 0 0 4.6 7" {...s} />
          <path d="M4.5 12a6 6 0 0 0 10.9 1" {...s} />
          <path d="M4 3.5V7h3.5M16 16.5V13h-3.5" {...s} />
        </g>
      )}
      {name === "clock" && (
        <g>
          <circle cx="10" cy="10" r="7" {...s} />
          <path d="M10 6v4l3 2" {...s} />
        </g>
      )}
      {name === "alert" && (
        <g>
          <path d="M10 3l8 14H2z" {...s} />
          <path d="M10 8.5v3.5" {...s} />
          <circle cx="10" cy="14.6" r="1.1" fill="#FFFFFF" />
        </g>
      )}
      {name === "plug" && (
        <g>
          <path d="M7 3v4M13 3v4M5 7h10v3a5 5 0 0 1-10 0zM10 15v3" {...s} />
        </g>
      )}
    </svg>
  );
}

type Pt = { x: number; y: number };
function smoothSegs(p: Pt[]): [Pt, Pt, Pt, Pt][] {
  const n = p.length;
  if (n < 2) return [];
  const dx: number[] = [], m: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const a = p[i]!, b = p[i + 1]!;
    const d = b.x - a.x || 1e-6;
    dx.push(d);
    m.push((b.y - a.y) / d);
  }
  const t: number[] = [m[0]!];
  for (let i = 1; i < n - 1; i++) {
    const m0 = m[i - 1]!, m1 = m[i]!, d0 = dx[i - 1]!, d1 = dx[i]!;
    t.push(m0 * m1 <= 0 ? 0 : (3 * (d0 + d1)) / ((2 * d1 + d0) / m0 + (d1 + 2 * d0) / m1));
  }
  t.push(m[n - 2]!);
  const segs: [Pt, Pt, Pt, Pt][] = [];
  for (let i = 0; i < n - 1; i++) {
    const a = p[i]!, b = p[i + 1]!, h = dx[i]! / 3;
    segs.push([a, { x: a.x + h, y: a.y + t[i]! * h }, { x: b.x - h, y: b.y - t[i + 1]! * h }, b]);
  }
  return segs;
}
function segsD(segs: [Pt, Pt, Pt, Pt][]): string {
  return segs.map(([, a, b, e]) => ` C${a.x},${a.y} ${b.x},${b.y} ${e.x},${e.y}`).join("");
}
function smoothPath(p: Pt[]): string {
  const f = p[0];
  return f ? `M${f.x},${f.y}${segsD(smoothSegs(p))}` : "";
}

function utcDow(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}
function tileDetail(t: (typeof TILES)[number]): string[] {
  const nights = DAILY.filter((d) => d.kwh > 0);
  const withKm = nights.filter((d) => d.km != null);
  const receiptOnly = nights.filter((d) => d.km == null);
  const chartKwh = nights.reduce((a, d) => a + d.kwh, 0);
  const kmAll = DAILY.reduce((a, d) => a + (d.km ?? 0), 0);
  const drivenCost = DAILY.filter((d) => d.km != null).reduce((a, d) => a + d.cost, 0);
  const mon = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  switch (t.label) {
    case "Driven since 11 Nov": {
      const kms = DAILY.map((d) => d.km ?? 0);
      const max = Math.max(0, ...kms);
      const maxD = DAILY.find((d) => d.km === max);
      let wd = 0, we = 0, wn = 0, en = 0;
      DAILY.forEach((d) => {
        const km = d.km ?? 0, dow = utcDow(d.date);
        if (dow === 0 || dow === 6) { we += km; en += 1; } else { wd += km; wn += 1; }
      });
      const lines = [`${DAILY.length} days · every day`, `longest ${max} km · ${maxD?.label ?? ""}`];
      if (wn && en) lines.push(`weekdays ${Math.round(wd / wn)} · weekends ${Math.round(we / en)}`);
      return lines;
    }
    case "Efficiency": {
      const ranked = SPEED.filter((s) => s.eff != null && s.km >= 5) as { band: string; eff: number }[];
      const best = ranked.reduce((a, s) => (s.eff < a.eff ? s : a), ranked[0]);
      const crawl = SPEED.find((s) => s.band.startsWith("0"));
      const parked = (t.note.match(/([\d.]+) incl/) || [])[1];
      const lines = [`driving ${t.value} · parked-in ${parked ?? "–"}`];
      if (best) lines.push(`best ${best.band} · ${best.eff} kWh/100 km`);
      if (crawl?.eff != null) lines.push(`< 20 km/h · ${crawl.eff}`);
      return lines;
    }
    case "Real full range": {
      const pack = SOH[SOH.length - 1]?.kwh;
      const km = Number(String(t.value).replace(/[^\d.]/g, ""));
      const lines: string[] = [];
      if (pack) lines.push(`${pack} kWh pack at ${EFF_BINS.avg} kWh/100 km`);
      if (km) lines.push(`WLTP 520 km · ${km > 520 ? "+" : ""}${Math.round(km - 520)} km`);
      return lines;
    }
    case "Per 100 km": {
      const billed = kmAll > 0 ? (drivenCost / kmAll) * 100 : 0;
      return [`est. ${EFF_BINS.avg} kWh × S$0.58`, `on chart S$${billed.toFixed(2)} / 100 km`, `S$${drivenCost.toFixed(2)} / ${kmAll} km to ${READINGS_TO}`];
    }
    case "Odometer": {
      const odo = Number(String(t.value).replace(/[^\d.]/g, ""));
      const start = odo - kmAll;
      const m = mon[Number(START_DATE.slice(5, 7)) - 1] ?? "";
      return [`at ${READINGS_TO}`, `${kmAll} km since ${Number(START_DATE.slice(8, 10))} ${m}`, start > 0 ? `at delivery ${start} km` : ""].filter(Boolean);
    }
    case "Regen share": {
      const rec = (t.note.match(/([\d.]+) kWh/) || [])[1];
      const per = kmAll > 0 && rec ? ((Number(rec) / kmAll) * 100).toFixed(1) : "";
      return [t.note, per ? `${per} kWh/100 km back` : "of drive energy"];
    }
    case "Battery health": {
      const p = SOH[SOH.length - 1];
      if (!p) return t.note ? [t.note] : [];
      return [`${p.kwh} kWh vs ${SOH_RATED_KWH} kWh rated`, `${p.pctNew}% of new · ${p.lo}–${p.hi}%`, "warranty 70% / 62% · 8 / 10 yr"];
    }
    case "Spent charging": {
      const totK = Number((t.note.match(/([\d.]+) kWh/) || [])[1] || 0);
      const rec = (t.note.match(/(\d+) receipts/) || [])[1];
      const withKmCost = withKm.reduce((a, d) => a + d.cost, 0);
      const onlyCost = receiptOnly.reduce((a, d) => a + d.cost, 0);
      const onlyK = receiptOnly.reduce((a, d) => a + d.kwh, 0);
      const lines = [`${rec ?? "–"} receipts · ${totK || chartKwh} kWh billed`, `${withKm.length} nights with km · S$${withKmCost.toFixed(2)}`];
      if (receiptOnly.length) lines.push(`${receiptOnly.length} after XPENG · S$${onlyCost.toFixed(2)} · ${onlyK} kWh`);
      return lines;
    }
    default:
      return t.note ? [t.note] : [];
  }
}

// ---- Last week tiles: the week's value + week-on-week change vs the previous full week ----
type Tone = "good" | "bad" | "flat";
type TileV = Tile & { delta?: { text: string; tone: Tone }; spark?: { v: number | null; partial: boolean }[]; detail?: string[] };
function wow(cur: number | null | undefined, prev: number | null | undefined, better: "lower" | "higher" | "none", unit: "pct" | "pt" = "pct"): TileV["delta"] {
  if (cur == null || prev == null || (unit === "pct" && prev === 0)) return undefined;
  const d = unit === "pct" ? ((cur - prev) / Math.abs(prev)) * 100 : cur - prev;
  const r = Math.round(Math.abs(d) * (unit === "pt" ? 10 : 1)) / (unit === "pt" ? 10 : 1);
  const text = r === 0 ? "±0" + (unit === "pct" ? "%" : " pt") : `${d > 0 ? "▲" : "▼"}${r}${unit === "pct" ? "%" : " pt"}`;
  const tone: Tone = r === 0 || better === "none" ? "flat" : (d < 0) === (better === "lower") ? "good" : "bad";
  return { text, tone };
}
const n1 = (v: number | null | undefined, unit = "") => (v == null ? "–" : `${v}${unit}`);
const r1 = (v: number) => Math.round(v * 10) / 10;
const isoDay = (t: number) => new Date(t).toISOString().slice(0, 10);
type Rng = "week" | "month" | "max";
const RNG_OPTS: { value: Rng; label: string }[] = [{ value: "week", label: "Week" }, { value: "month", label: "Month" }, { value: "max", label: "Max" }];
function rngDates(r: Rng): [string, string] {
  if (r === "week" && LAST_WK) return [LAST_WK.from, LAST_WK.to];
  if (r === "month") { const f = isoDay(utc(TODAY) - 29 * 86400000); return [f < START_DATE ? START_DATE : f, TODAY]; }
  return [START_DATE, TODAY];
}
function calMonth(anchor: string, delta: number): [string, string] {
  const start = new Date(Date.UTC(Number(anchor.slice(0, 4)), Number(anchor.slice(5, 7)) - 1 + delta, 1));
  const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0));
  return [isoDay(start.getTime()), isoDay(end.getTime())];
}
function calYear(anchor: string, delta: number): [string, string] {
  const y = Number(anchor.slice(0, 4)) + delta;
  return [`${y}-01-01`, `${y}-12-31`];
}
function shiftDates(r: Rng, shift: number): [string, string] {
  if (r === "max") return [START_DATE, TODAY];
  if (r === "week") {
    if (!WEEKS.length) return rngDates("week");
    const i = Math.max(0, WEEKS.length - 1 - Math.max(0, shift));
    const w = WEEKS[i];
    return w ? [w.from, w.to] : rngDates("week");
  }
  return calMonth(TODAY, -Math.max(0, shift));
}
function maxShift(r: Rng): number {
  if (r === "max") return 0;
  if (r === "week") return Math.max(0, WEEKS.length - 1);
  const months = (d: string) => Number(d.slice(0, 4)) * 12 + Number(d.slice(5, 7));
  return Math.max(0, months(TODAY) - months(START_DATE));
}
const DAY_MAP = new Map(DATA.DAILY.map((d) => [d.date, d]));
function eachDate(from: string, to: string): string[] {
  const out: string[] = [];
  for (let t = utc(from); t <= utc(to); t += 86400000) out.push(isoDay(t));
  return out;
}
function dayTitle(date: string): string {
  const dt = new Date(utc(date));
  const D3 = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${D3[dt.getUTCDay()] ?? ""} ${dt.getUTCDate()} ${M[dt.getUTCMonth()] ?? ""}`;
}
function axisLabel(date: string, i: number, rng: Rng, narrow: boolean): string {
  const dt = new Date(utc(date));
  const D3 = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const md = `${dt.getUTCDate()} ${M[dt.getUTCMonth()] ?? ""}`;
  return rng === "week" ? `${(D3[dt.getUTCDay()] ?? "").slice(0, narrow ? 1 : 3)} ${dt.getUTCDate()}` : (i === 0 || dt.getUTCDate() === 1 ? md : `${dt.getUTCDate()}`);
}
const DOW1 = ["S", "M", "T", "W", "T", "F", "S"];
const MN3 = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function periodCaption(rng: Rng, from: string, to: string): string {
  const a = new Date(utc(from)), b = new Date(utc(to));
  if (rng === "month") return `${MN3[a.getUTCMonth()]} ${from.slice(0, 4)}`;
  if (rng === "max") return `${a.getUTCDate()} ${MN3[a.getUTCMonth()]}–now`;
  return a.getUTCMonth() === b.getUTCMonth()
    ? `${a.getUTCDate()}–${b.getUTCDate()} ${MN3[b.getUTCMonth()]}`
    : `${a.getUTCDate()} ${MN3[a.getUTCMonth()]} – ${b.getUTCDate()} ${MN3[b.getUTCMonth()]}`;
}
const MONTH_AXIS_B = 38;
function dayBand(from: string, to: string, L: number, pw: number) {
  const days = eachDate(from, to);
  const n = Math.max(1, days.length);
  const bw = pw / n;
  return {
    days, n, bw,
    x0: (i: number) => L + i * bw,
    cx: (i: number) => L + (i + 0.5) * bw,
    xAt: (date: string, frac = 0.5) => {
      const i = days.indexOf(date);
      return i < 0 ? L : L + (i + frac) * bw;
    },
    xTime: (t: number) => {
      const d = isoDay(t);
      const i = days.indexOf(d);
      if (i < 0) return t < utc(from) ? L : L + pw;
      return L + (i + Math.min(1, Math.max(0, (t - utc(d)) / 86400000))) * bw;
    },
  };
}
function MonthAxis({ from, to, L, pw, T, ph }: { from: string; to: string; L: number; pw: number; T: number; ph: number }) {
  const theme = useGrokTheme();
  const weInk = isDarkTheme(theme) ? "#C9A7F5" : "#6C3FA0";
  const { days, n, bw, cx } = dayBand(from, to, L, pw);
  const every = bw < 20 ? Math.max(1, Math.ceil(20 / bw)) : 1;
  const monthLabel = MN3[Number(from.slice(5, 7)) - 1] ?? "";
  return (
    <>
      {days.map((date, i) => {
        const dt = new Date(utc(date));
        const wd = dt.getUTCDay();
        const we = wd === 0 || wd === 6;
        const show = i === n - 1 || (i % every === 0 && n - 1 - i >= every);
        return (
          <g key={date}>
            {show && <text x={cx(i)} y={T + ph + 15} textAnchor="middle" fontSize={13} fill={we ? weInk : theme.text.tertiary}>{DOW1[wd]}</text>}
            {show && <text x={cx(i)} y={T + ph + 29} textAnchor="middle" fontSize={13} fontWeight={600} fill={we ? weInk : theme.text.secondary}>{dt.getUTCDate()}</text>}
          </g>
        );
      })}
      <text x={Math.max(4, L - 8)} y={T + ph + 29} textAnchor="end" fontSize={13} fill={theme.text.tertiary}>{monthLabel}</text>
    </>
  );
}
function useChartRange() {
  const [rng, setRng] = useState<Rng>("week");
  const [shift, setShift] = useState(0);
  const cap = maxShift(rng);
  useEffect(() => { setShift(0); }, [rng]);
  const s = Math.min(Math.max(0, shift), cap);
  const [from, to] = shiftDates(rng, s);
  const go = useCallback((dir: -1 | 1) => setShift((x) => Math.min(maxShift(rng), Math.max(0, x - dir))), [rng]);
  return { rng, setRng, shift: s, cap, from, to, go, pageable: rng !== "max" };
}
type ChartRange = ReturnType<typeof useChartRange>;
const STACK_L = 48, STACK_R = 46;
const SLIDE_MS = 250;
function useChartSlide(enabled: boolean, go: (dir: -1 | 1) => void, canLeft: boolean, canRight: boolean, box: { current: HTMLDivElement | null }) {
  const [dx, setDx] = useState(0);
  const [anim, setAnim] = useState(false);
  const busy = useRef(false);
  const dragOn = useRef(false);
  const timer = useRef(0);
  const drag = useRef<{ id: number; x0: number; y0: number; t0: number; mode: "none" | "pending" | "drag" }>({ id: -1, x0: 0, y0: 0, t0: 0, mode: "none" });
  const width = () => box.current?.clientWidth ?? 0;
  const commit = useCallback((dir: -1 | 1) => {
    if (busy.current) return;
    const w = width();
    if ((dir < 0 && !canLeft) || (dir > 0 && !canRight)) {
      setAnim(true);
      setDx(0);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setAnim(false), SLIDE_MS);
      return;
    }
    if (!enabled || w <= 0) { go(dir); return; }
    busy.current = true;
    setAnim(true);
    setDx(dir > 0 ? -w : w);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      go(dir);
      setAnim(false);
      setDx(0);
      busy.current = false;
    }, SLIDE_MS);
  }, [enabled, go, canLeft, canRight]);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const onPointerDown = (e: { pointerId: number; clientX: number; clientY: number; pointerType: string; button: number }) => {
    if (!enabled || busy.current || (e.pointerType === "mouse" && e.button !== 0)) return;
    drag.current = { id: e.pointerId, x0: e.clientX, y0: e.clientY, t0: Date.now(), mode: "pending" };
  };
  const onPointerMove = (e: { pointerId: number; clientX: number; clientY: number; currentTarget: HTMLDivElement }) => {
    const s = drag.current;
    if (!enabled || busy.current || s.id !== e.pointerId || s.mode === "none") return;
    const ddx = e.clientX - s.x0, ddy = e.clientY - s.y0;
    if (s.mode === "pending") {
      if (Math.abs(ddx) > 8 && Math.abs(ddx) > Math.abs(ddy)) {
        s.mode = "drag";
        dragOn.current = true;
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      } else if (Math.abs(ddy) > 8) s.mode = "none";
      return;
    }
    const edge = (ddx > 0 && !canLeft) || (ddx < 0 && !canRight);
    setAnim(false);
    setDx(edge ? ddx * 0.25 : ddx);
  };
  const onPointerUp = (e: { pointerId: number; clientX: number }) => {
    const s = drag.current;
    if (!enabled || s.id !== e.pointerId) return;
    const was = s.mode === "drag";
    drag.current = { ...s, id: -1, mode: "none" };
    dragOn.current = false;
    if (!was || busy.current) return;
    const ddx = e.clientX - s.x0;
    const w = width();
    const fast = Math.abs(ddx) / Math.max(1, Date.now() - s.t0) > 0.5 && Math.abs(ddx) > 30;
    if (Math.abs(ddx) > w * 0.22 || fast) commit(ddx < 0 ? 1 : -1);
    else { setAnim(true); setDx(0); window.clearTimeout(timer.current); timer.current = window.setTimeout(() => setAnim(false), SLIDE_MS); }
  };
  useEffect(() => {
    const el = box.current;
    if (!el || !enabled) return;
    let acc = 0;
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      e.preventDefault();
      acc += e.deltaX;
      if (Math.abs(acc) < 50) return;
      const dir: -1 | 1 = acc > 0 ? 1 : -1;
      acc = 0;
      commit(dir);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [enabled, commit, box]);
  const ease = `transform ${SLIDE_MS}ms cubic-bezier(0.22, 0.8, 0.3, 1)`;
  return {
    commit,
    dx,
    dragOn,
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel: onPointerUp,
    boxStyle: enabled ? { overflow: "hidden" as const, touchAction: DESK ? "pan-x" as "pan-x" : "pan-y" as "pan-y", userSelect: "none" as "none", cursor: "grab" as const } : { overflow: "hidden" as const },
    trackStyle: { display: "flex", height: "100%", width: "300%", transform: `translate3d(calc(-33.3333% + ${dx}px),0,0)`, transition: anim ? ease : "none", willChange: "transform" } as const,
    paneStyle: { width: "33.3333%", height: "100%", flex: "none", minWidth: 0, minHeight: 0, position: "relative" as const, overflow: "hidden" as const },
  };
}
function SlideTrack({ pageable, slide, older, current, newer, children }: {
  pageable: boolean;
  slide: ReturnType<typeof useChartSlide>;
  older: [string, string] | null;
  current: [string, string];
  newer: [string, string] | null;
  children: (from: string, to: string, live: boolean) => ReactNode;
}) {
  if (!pageable) return <>{children(current[0], current[1], true)}</>;
  return (
    <div style={slide.trackStyle}>
      <div style={slide.paneStyle}>{older ? children(older[0], older[1], false) : null}</div>
      <div style={slide.paneStyle}>{children(current[0], current[1], true)}</div>
      <div style={slide.paneStyle}>{newer ? children(newer[0], newer[1], false) : null}</div>
    </div>
  );
}

function periodAt(r: Rng, shift = 0): PeriodN {
  const [from0, to0] = shiftDates(r, shift);
  const from = from0 < START_DATE ? START_DATE : from0;
  const to = to0 > TODAY ? TODAY : to0;
  if (r === "week") {
    const wk = WEEKS[WEEKS.length - 1 - Math.max(0, shift)];
    return wk ? fromWeek(wk) : aggregateRange(from, to, "");
  }
  if (r === "max") {
    return aggregateRange(START_DATE, TODAY, `${Number(START_DATE.slice(8, 10))} ${MN3[Number(START_DATE.slice(5, 7)) - 1]}–now`);
  }
  return aggregateRange(from, to, `${MN3[Number(from0.slice(5, 7)) - 1] ?? ""} ${from0.slice(0, 4)}`);
}
function prevAt(r: Rng, shift = 0): PeriodN | null {
  if (r === "max") return null;
  if (r === "week") {
    const i = WEEKS.length - 1 - Math.max(0, shift);
    for (let j = i - 1; j >= 0; j--) {
      const wk = WEEKS[j];
      if (wk && !wk.partial) return fromWeek(wk);
    }
    return null;
  }
  if (shift + 1 > maxShift(r)) return null;
  return periodAt(r, shift + 1);
}
function restDate(mmdd: string): string { return `2026-${mmdd}`; }
type PeriodN = {
  from: string; to: string; label: string; days: number;
  km: number | null; kmInt: number; drives: number; driveH: number | null;
  kwh100: number | null; kwh100All: number | null; sgd100: number | null;
  harshAcc: number; harshBrk: number; harsh100: number | null;
  spend: number; charges: number; kwhBilled: number; sites: string[];
  soh: SohPoint | null; regenPct: number | null; regenKwh: number | null;
  rangeKm: number | null; odo: number | null; topKmh: number | null; topAt: string | null;
  tyre: Week["tyre"];
  speed: SpeedBin[];
  rests: { rests: number; hours: number; kwh: number; sgd: number; avgKw: number | null };
};
function fromWeek(w: Week): PeriodN {
  return {
    from: w.from, to: w.to, label: w.label, days: w.days,
    km: w.km, kmInt: w.kmInt, drives: w.drives, driveH: w.driveH,
    kwh100: w.kwh100, kwh100All: w.kwh100All, sgd100: w.sgd100,
    harshAcc: w.harshAcc, harshBrk: w.harshBrk, harsh100: w.harsh100,
    spend: w.spend, charges: w.charges, kwhBilled: w.kwhBilled, sites: w.sites,
    soh: w.soh ? { ...w.soh, lo: w.soh.rel, hi: w.soh.rel } : null,
    regenPct: w.regenPct, regenKwh: w.regenKwh, rangeKm: w.rangeKm, odo: w.odo,
    topKmh: w.topKmh, topAt: w.topAt, tyre: w.tyre, speed: w.speed, rests: w.rests,
  };
}
const SPEED_BANDS = ["0-20", "20-40", "40-60", "60-80", "80-100", "100+"] as const;
function mergeSpeed(wks: Week[]): SpeedBin[] {
  const hours = wks.reduce((a, w) => a + (w.driveH ?? 0), 0);
  const totKm = wks.reduce((a, w) => a + (w.kmInt || 0), 0);
  return SPEED_BANDS.map((band) => {
    let kmAbs = 0, timeH = 0, effKm = 0, effW = 0;
    for (const w of wks) {
      const s = w.speed.find((b) => b.band === band);
      if (!s) continue;
      const k = s.kmAbs ?? 0;
      kmAbs += k;
      timeH += ((s.time || 0) / 100) * (w.driveH ?? 0);
      if (s.eff != null && k > 0) { effKm += k; effW += s.eff * k; }
    }
    const overall = SPEED.find((b) => b.band === band);
    // week-level 100+ often has too little km to compute eff; keep the band and use overall when the period actually has km
    const eff = effKm > 0 ? r1(effW / effKm) : (kmAbs >= 1 ? overall?.eff ?? null : null);
    return {
      band,
      km: totKm > 0 ? r1((kmAbs / totKm) * 100) : 0,
      time: hours > 0 ? r1((timeH / hours) * 100) : 0,
      kmAbs: r1(kmAbs),
      eff,
    };
  });
}
function aggregateRange(from: string, to: string, label: string): PeriodN {
  const days = DAILY.filter((d) => d.date >= from && d.date <= to);
  const wks = WEEKS.filter((w) => w.to >= from && w.from <= to);
  const kmInt = Math.round(days.reduce((a, d) => a + (d.km ?? 0), 0));
  const used = days.reduce((a, d) => a + (d.kwhUsed ?? 0), 0);
  const cost = days.reduce((a, d) => a + d.cost + d.costEst, 0);
  const kwhBilled = r1(days.reduce((a, d) => a + d.kwh + d.kwhEst, 0));
  const nDays = Math.max(1, Math.round((utc(to) - utc(from)) / 86400000) + 1);
  const drives = DRIVES.filter((d) => d[0] >= from && d[0] <= to);
  const driveMin = drives.reduce((a, d) => a + d[4], 0);
  const harshAcc = wks.reduce((a, w) => a + w.harshAcc, 0);
  const harshBrk = wks.reduce((a, w) => a + w.harshBrk, 0);
  const regenKwh = wks.reduce((a, w) => a + (w.regenKwh ?? 0), 0);
  const regenDr = wks.reduce((a, w) => a + (w.kwh100 != null && w.kmInt ? (w.kwh100 / 100) * w.kmInt : 0), 0);
  const soh = [...SOH].reverse().find((p) => p.date >= from && p.date <= to) ?? null;
  const sites = [...new Set(wks.flatMap((w) => w.sites))];
  const restRows = RESTS.filter((r) => { const d = restDate(r[0]); return d >= from && d <= to; });
  const restKwh = r1(restRows.reduce((a, r) => a + r[3], 0));
  const restMin = restRows.reduce((a, r) => a + r[2], 0);
  const restSgd = r1(restRows.reduce((a, r) => a + r[4], 0));
  const restH = r1(restMin / 60);
  const tyre = [...wks].reverse().find((w) => w.tyre)?.tyre ?? null;
  const top = [...wks].sort((a, b) => (b.topKmh ?? 0) - (a.topKmh ?? 0))[0];
  return {
    from, to, label, days: nDays,
    km: kmInt || null, kmInt, drives: drives.length, driveH: driveMin ? r1(driveMin / 60) : null,
    kwh100: kmInt >= 1 && used > 0 ? r1((used / kmInt) * 100) : null,
    kwh100All: null,
    sgd100: kmInt >= 1 ? Math.round((cost / kmInt) * 10000) / 100 : null,
    harshAcc, harshBrk, harsh100: kmInt >= 1 ? r1(((harshAcc + harshBrk) / kmInt) * 100) : null,
    spend: r1(cost), charges: days.filter((d) => d.cost + d.costEst > 0).length, kwhBilled, sites,
    soh, regenPct: regenDr > 0 ? Math.round((regenKwh / regenDr) * 100) : null, regenKwh: regenKwh ? r1(regenKwh) : null,
    rangeKm: soh && EFF_BINS.avg ? Math.round((soh.kwh / EFF_BINS.avg) * 100) : null,
    odo: [...wks].reverse().find((wk) => wk.odo != null)?.odo ?? null,
    topKmh: top?.topKmh ?? null, topAt: top?.topAt ?? null, tyre,
    speed: wks.length ? mergeSpeed(wks) : SPEED,
    rests: { rests: restRows.length, hours: restH, kwh: restKwh, sgd: restSgd, avgKw: restH > 0 ? r1(restKwh / restH) : null },
  };
}
function periodOf(r: Rng): PeriodN { return periodAt(r, 0); }
function speedFor(r: Rng, shift = 0): SpeedBin[] {
  const src = r === "max" ? SPEED : periodAt(r, shift).speed;
  return SPEED_BANDS.map((band) => {
    const s = src.find((b) => b.band === band);
    const overall = SPEED.find((b) => b.band === band);
    if (!s) return overall ?? { band, time: 0, km: 0, kmAbs: 0, eff: null };
    const hasKm = (s.kmAbs ?? 0) >= 1 || s.km > 0;
    return { ...s, band, eff: s.eff != null ? s.eff : (hasKm ? overall?.eff ?? null : null) };
  });
}
function periodTiles(r: Rng, sparkSrc?: Week[], shift = 0): TileV[] {
  const w = periodAt(r, shift), p = prevAt(r, shift);
  const vs = p ? `vs ${p.label}` : "";
  const delta = (cur: number | null | undefined, prev: number | null | undefined, better: "lower" | "higher" | "none", unit: "pct" | "pt" = "pct") => wow(cur, prev, better, unit);
  const [from, to] = shiftDates(r, shift);
  const sparkWeeks = sparkSrc ?? (r === "week" ? [] : r === "month" ? WEEKS.filter((wk) => wk.to >= from && wk.from <= to) : WEEKS);
  const spark = (f: (w: Week) => number | null | undefined) => sparkWeeks.length > 1 ? sparkWeeks.map((wk) => ({ v: f(wk) ?? null, partial: wk.partial })) : undefined;
  return [
    { icon: "route", color: "#2F80ED", value: `${n1(w.km)} km`, label: "Driven", note: `${w.label} · ${w.km == null ? "–" : Math.round(w.km / w.days)} km a day`, delta: delta(w.km, p?.km, "none"), spark: spark((wk) => wk.km), detail: [`${w.label}`, p ? `${p.km} km ${vs}` : ""] },
    { icon: "bolt", color: "#00A3B4", value: n1(w.kwh100), unit: "kWh/100 km", label: "Efficiency", note: w.kwh100All != null ? `measured · ${n1(w.kwh100All)} incl. parked` : "measured driving", delta: delta(w.kwh100, p?.kwh100, "lower"), spark: spark((wk) => wk.kwh100), detail: [`driving ${n1(w.kwh100)}`, p ? `${n1(p.kwh100)} ${vs}` : ""] },
    { icon: "coin", color: "#F2994A", value: w.sgd100 == null ? "–" : `S$${w.sgd100.toFixed(2)}`, label: "Per 100 km", note: "est. at S$0.58 per kWh", delta: delta(w.sgd100, p?.sgd100, "lower"), spark: spark((wk) => wk.sgd100), detail: [p?.sgd100 != null ? `S$${p.sgd100.toFixed(2)} ${vs}` : ""].filter(Boolean) },
    { icon: "range", color: "#27AE60", value: `${w.drives}`, label: "Drives", note: `${w.kmInt ? Math.round((w.kmInt / Math.max(1, w.drives)) * 10) / 10 : "–"} km avg`, delta: delta(w.drives, p?.drives, "none"), spark: spark((wk) => wk.drives), detail: [`${w.drives} drives`, p ? `${p.drives} ${vs}` : ""] },
    { icon: "clock", color: "#6C5CE7", value: `${n1(w.driveH)} h`, label: "Drive time", note: "behind the wheel", delta: delta(w.driveH, p?.driveH, "none"), spark: spark((wk) => wk.driveH), detail: [`${n1(w.driveH)} h`, p ? `${n1(p.driveH)} h ${vs}` : ""] },
    { icon: "alert", color: "#E0453A", value: n1(w.harsh100), unit: "/100 km", label: "Harsh events", note: `${w.harshAcc} accel · ${w.harshBrk} brake`, delta: delta(w.harsh100, p?.harsh100, "lower"), spark: spark((wk) => wk.harsh100), detail: [`${w.harshAcc + w.harshBrk} in ${w.kmInt} km`, p ? `${n1(p.harsh100)} /100 km ${vs}` : ""] },
    { icon: "battery", color: "#9B51E0", value: w.soh ? `${w.soh.rel}%` : "–", label: "Battery health", note: w.soh ? `${w.soh.kwh} kWh · ±1.5 pt` : "no full charge", delta: delta(w.soh?.rel, p?.soh?.rel, "none", "pt"), spark: spark((wk) => wk.soh?.rel), detail: w.soh ? [`${w.soh.kwh} kWh vs ${SOH_RATED_KWH} kWh rated`, `${w.soh.pctNew}% of new · ±1.5 pt`] : [] },
    { icon: "plug", color: "#EB5757", value: `S$${w.spend.toFixed(2)}`, label: "Spent charging", note: `${w.kwhBilled} kWh · ${w.charges} session${w.charges === 1 ? "" : "s"}`, delta: delta(w.spend, p?.spend, "none"), spark: spark((wk) => wk.spend), detail: [w.sites.join(" · "), p ? `S$${p.spend.toFixed(2)} ${vs}` : ""].filter(Boolean) },
  ];
}
function weekTiles(): TileV[] { return periodTiles("week", WEEKS); }
// ---- Overall tiles: the overall value + a weekly sparkline (partial weeks drawn hollow) ----
function allTiles(): TileV[] {
  const ser = (f: (w: Week) => number | null | undefined) => WEEKS.map((w) => ({ v: f(w) ?? null, partial: w.partial }));
  const by: Partial<Record<string, (w: Week) => number | null | undefined>> = {
    Driven: (w) => w.km, Efficiency: (w) => w.kwh100, "Real full range": (w) => w.rangeKm, "Per 100 km": (w) => w.sgd100,
    Odometer: (w) => w.odo, "Regen share": (w) => w.regenPct, "Battery health": (w) => w.soh?.rel, "Spent charging": (w) => w.spend,
  };
  return TILES.map((t) => { const f = by[t.label.startsWith("Driven") ? "Driven" : t.label]; return f && WEEKS.length > 1 ? { ...t, spark: ser(f) } : t; });
}
function toneColor(tone: Tone, dark: boolean, tertiary: string): string {
  return tone === "good" ? (dark ? "#5DD47A" : "#1E7E34") : tone === "bad" ? (dark ? "#FF7A6E" : "#C62828") : tertiary;
}
function Delta({ d }: { d?: TileV["delta"] }) {
  const theme = useGrokTheme();
  if (!d) return null;
  return <span style={{ fontSize: 13, fontWeight: 700, lineHeight: "16px", color: toneColor(d.tone, isDarkTheme(theme), theme.text.tertiary), whiteSpace: "nowrap" }}>{d.text}</span>;
}
function Spark({ pts, color }: { pts: { v: number | null; partial: boolean }[]; color: string }) {
  const { ref, w } = useWidth();
  const theme = useGrokTheme();
  const vals = pts.map((p) => p.v).filter((v): v is number => v != null);
  const H = 22, P = 4;
  const lo = Math.min(...vals), hi = Math.max(...vals);
  const n = pts.length;
  const x = (i: number) => P + (n <= 1 ? 0 : (i / (n - 1)) * Math.max(1, w - 2 * P));
  const y = (v: number) => (hi === lo ? H / 2 : H - P - ((v - lo) / (hi - lo)) * (H - 2 * P));
  const seg = pts.map((p, i) => (p.v == null ? null : { x: x(i), y: y(p.v), partial: p.partial })).filter((q): q is { x: number; y: number; partial: boolean } => q !== null);
  return (
    <div ref={ref} style={{ width: "100%", height: H, minWidth: 0 }}>
      {w > 0 && vals.length > 0 && (
        <svg width={w} height={H} style={{ display: "block", overflow: "visible" }} aria-hidden="true">
          {seg.length > 1 && <polyline points={seg.map((q) => `${q.x},${q.y}`).join(" ")} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />}
          {seg.map((q, i) => <circle key={i} cx={q.x} cy={q.y} r={i === seg.length - 1 ? 3.5 : 2.5} fill={q.partial ? theme.bg.base : color} stroke={color} strokeWidth={q.partial ? 1.5 : 0} />)}
        </svg>
      )}
    </div>
  );
}

function Tiles({ rng: rngIn, shift = 0, stacked = false }: { rng?: Rng; shift?: number; stacked?: boolean } = {}) {
  const theme = useGrokTheme();
  const { ref, w } = useWidth();
  const [own, setOwn] = useState<Rng>("week");
  const rng = rngIn ?? own;
  const cols = stacked ? 2 : DESK ? 4 : w > 0 && w < 600 ? 2 : 4;
  const spark = DESK && !SHORT;
  const big = stacked && !NARROW;
  const [tip, setTip] = useState<number | null>(null);
  const tiles: TileV[] = DESK ? periodTiles(rng, undefined, shift) : (LAST_WK ? weekTiles() : allTiles());
  const grid = (
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridTemplateRows: stacked ? "repeat(4, minmax(0, 1fr))" : undefined, gap: DESK ? 10 : 12, flex: DESK ? 1 : undefined, minWidth: 0, minHeight: stacked ? 0 : undefined }}>
        {tiles.map((t, i) => DESK ? (
          <div key={t.label} onPointerEnter={() => setTip(i)} onPointerLeave={() => setTip(null)} style={{ position: "relative", background: t.color + "14", border: `2px solid ${t.color}`, borderRadius: 12, padding: stacked ? (NARROW ? "8px 10px 8px" : "12px 14px 10px") : SHORT ? "8px 10px 8px" : "10px 12px 10px", display: "flex", flexDirection: "column", gap: stacked ? 6 : 4, minWidth: 0, minHeight: 0, overflow: "hidden", boxSizing: "border-box" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0, flexWrap: stacked ? "wrap" : "nowrap" }}>
              <div style={{ width: big ? 28 : 24, height: big ? 28 : 24, borderRadius: 7, background: t.color, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                <Icon name={t.icon} />
              </div>
              <span style={{ fontSize: big ? 32 : 22, fontWeight: 700, lineHeight: big ? "36px" : "26px", color: theme.text.primary, letterSpacing: "-0.01em", whiteSpace: "nowrap" }}>{t.value}</span>
              {t.unit && <span style={{ fontSize: stacked ? 14 : 13, fontWeight: 600, color: theme.text.secondary, whiteSpace: "nowrap" }}>{t.unit}</span>}
              <span style={{ flexShrink: 0 }}><Delta d={t.delta} /></span>
            </div>
            <span style={{ fontSize: 13, color: theme.text.tertiary, lineHeight: "16px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", minWidth: 0 }}><span style={{ fontWeight: 600, color: theme.text.secondary }}>{t.label}</span>{` · ${t.note}`}</span>
            {spark && t.spark && <div style={{ marginTop: "auto" }}><Spark pts={t.spark} color={t.color} /></div>}
            {tip === i && (
              <div role="tooltip" style={{ position: "absolute", top: "100%", [(stacked ? i % 2 === 1 : i % 4 >= 2) ? "right" : "left"]: 0, marginTop: 6, zIndex: 9, minWidth: "100%", background: theme.bg.elevated, color: theme.text.primary, border: `1px solid ${theme.border.default}`, borderRadius: 8, padding: "6px 10px", fontSize: 13, lineHeight: "18px", whiteSpace: "nowrap", boxShadow: isDarkTheme(theme) ? "0 8px 24px rgba(0,0,0,0.55)" : "0 8px 24px rgba(20,20,20,0.16)" }}>
                {(t.detail ?? tileDetail(t)).filter(Boolean).map((ln, k) => (
                  <div key={k} style={{ fontWeight: k === 0 ? 700 : 400, color: k === 0 ? theme.text.primary : theme.text.secondary }}>{ln}</div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div key={t.label} style={{ background: t.color + "14", border: `2px solid ${t.color}`, borderRadius: DESK ? 12 : 16, padding: DESK ? "7px 10px 8px" : "13px 12px 15px", display: "flex", flexDirection: "column", gap: DESK ? 2 : 6, minWidth: 0, boxSizing: "border-box" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
              <div style={{ width: DESK ? 24 : 32, height: DESK ? 24 : 32, borderRadius: DESK ? 7 : 10, background: t.color, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                <Icon name={t.icon} />
              </div>
              <span style={{ fontSize: DESK ? 13 : 14, fontWeight: 600, color: theme.text.secondary, lineHeight: DESK ? "16px" : "18px" }}>{t.label}</span>
            </div>
            <div style={{ display: "flex", alignItems: "baseline", gap: 6, flexWrap: "wrap" }}>
              <span style={{ fontSize: DESK ? 22 : 28, fontWeight: 700, lineHeight: DESK ? "26px" : "32px", color: theme.text.primary, letterSpacing: "-0.01em" }}>{t.value}</span>
              {t.unit && <span style={{ fontSize: 14, fontWeight: 600, color: theme.text.secondary }}>{t.unit}</span>}
              <Delta d={t.delta} />
            </div>
            <span style={{ fontSize: 13, color: theme.text.tertiary, lineHeight: DESK ? "16px" : "17px" }}>{t.note}</span>
            {t.spark && <Spark pts={t.spark} color={t.color} />}
          </div>
        ))}
      </div>
  );
  return (
    <div ref={ref} style={{ minWidth: 0, flexShrink: DESK ? 0 : undefined, ...(stacked ? { flex: 1, minHeight: 0, display: "flex", flexDirection: "column" } : {}) }}>
      {DESK ? (
        stacked ? grid : (
        <div style={{ display: "flex", alignItems: "stretch", gap: 12, minWidth: 0 }}>
          {grid}
          <div style={{ flex: "none", display: "flex", flexDirection: "column", justifyContent: "center" }}>
            <Pills<Rng> options={RNG_OPTS} value={rng} onChange={setOwn} column />
          </div>
        </div>
        )
      ) : (
        <>
          {grid}
          <div style={{ fontSize: 13, color: theme.text.tertiary, marginTop: 10 }}>{`XPENG data to ${READINGS_TO} · updated ${UPDATED}`}</div>
        </>
      )}
    </div>
  );
}

function ChartLegend({ items, stack = false, cols, align = "start" }: { items: { kind: "bar" | "line" | "dash" | "dot" | "box" | "band"; color: string; label: string }[]; stack?: boolean; cols?: number; align?: "start" | "end" }) {
  const theme = useGrokTheme();
  const end = align === "end";
  return (
    <div style={cols ? { display: "grid", gridTemplateColumns: `repeat(${cols}, auto)`, gap: "4px 16px", justifyContent: end ? "end" : "start", justifyItems: end ? "end" : "start", fontSize: FS, color: theme.text.secondary } : { display: "flex", flexDirection: stack ? "column" : "row", flexWrap: stack ? "nowrap" : "wrap", gap: stack ? 4 : "6px 16px", alignItems: stack ? (end ? "flex-end" : "flex-start") : "center", fontSize: FS, color: theme.text.secondary }}>
      {items.map((it) => (
        <span key={it.label} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          {it.kind === "bar" && <span style={{ width: 12, height: 12, borderRadius: 3, background: it.color, display: "inline-block" }} />}
          {it.kind === "box" && <span style={{ width: 12, height: 12, borderRadius: 3, border: `1.5px dashed ${it.color}`, display: "inline-block", boxSizing: "border-box" }} />}
          {it.kind === "dot" && <span style={{ width: 10, height: 10, borderRadius: 5, background: it.color, display: "inline-block" }} />}
          {it.kind === "band" && <span style={{ width: 18, height: 10, borderRadius: 5, background: it.color + "4D", display: "inline-block" }} />}
          {it.kind === "line" && <span style={{ width: 18, height: 0, borderTop: `3px solid ${it.color}`, display: "inline-block" }} />}
          {it.kind === "dash" && <span style={{ width: 18, height: 0, borderTop: `2px dashed ${it.color}`, display: "inline-block" }} />}
          {it.label}
        </span>
      ))}
    </div>
  );
}

function HeadRow({ title, children, nowrap = false }: { title: string; children?: ReactNode; nowrap?: boolean }) {
  const theme = useGrokTheme();
  return (
    <div style={{ display: "flex", alignItems: "center", gap: nowrap ? 4 : 12, flexWrap: nowrap ? "nowrap" : "wrap", flex: "none", minWidth: 0, overflow: nowrap ? "hidden" : undefined }}>
      <h2 dir="auto" style={{ margin: 0, flex: "none", fontFamily: theme.font.family, fontSize: "var(--rk-h, 24px)", lineHeight: "var(--rk-hlh, 30px)", letterSpacing: "-0.25px", fontWeight: 600, color: theme.text.primary, whiteSpace: "nowrap" }}>{title}</h2>
      {children && <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", justifyContent: "flex-end", gap: nowrap ? 2 : 10, flexWrap: nowrap ? "nowrap" : "wrap", minWidth: 0, flex: nowrap ? "1 1 auto" : "none", overflow: nowrap ? "hidden" : undefined }}>{children}</div>}
    </div>
  );
}

function HoverTip({ x, y, boxW, boxH, lines }: { x: number; y: number; boxW: number; boxH: number; lines: string[] }) {
  const theme = useGrokTheme();
  if (!lines.length) return null;
  const estW = Math.min(boxW - 16, Math.max(80, ...lines.map((ln) => ln.length * 7.6 + 24)));
  const left = Math.max(estW / 2 + 6, Math.min(x, boxW - estW / 2 - 6));
  const below = y < 56;
  return (
    <div
      role="tooltip"
      style={{
        position: "absolute",
        left,
        top: Math.max(6, Math.min(y, boxH - 6)),
        transform: below ? "translate(-50%, 12px)" : "translate(-50%, calc(-100% - 10px))",
        pointerEvents: "none",
        zIndex: 8,
        background: theme.bg.elevated,
        color: theme.text.primary,
        border: `1px solid ${theme.border.default}`,
        borderRadius: 8,
        padding: "6px 10px",
        fontSize: 13,
        lineHeight: "18px",
        whiteSpace: "nowrap",
        boxShadow: isDarkTheme(theme) ? "0 8px 24px rgba(0,0,0,0.55)" : "0 8px 24px rgba(20,20,20,0.16)",
      }}
    >
      {lines.map((ln, i) => (
        <div key={i} style={{ fontWeight: i === 0 ? 700 : 400, color: i === 0 ? theme.text.primary : theme.text.secondary }}>{ln}</div>
      ))}
    </div>
  );
}

const MODE_OPTS: { value: "eff" | "km" | "min"; label: string }[] = [
  { value: "eff", label: "Efficiency" },
  { value: "km", label: "Distance" },
  { value: "min", label: "Duration" },
];
const MODE_SHORT: { value: "eff" | "km" | "min"; label: string }[] = [
  { value: "eff", label: "Eff" },
  { value: "km", label: "Dist" },
  { value: "min", label: "Time" },
];
const MODE_TONES: Record<"eff" | "km" | "min", { border: string; fill: string; ink: string }> = {
  eff: { border: "#2E9E4F", fill: "#2E9E4F", ink: "#FFFFFF" },
  km: { border: "#2F80ED", fill: "#2F80ED", ink: "#FFFFFF" },
  min: { border: "#F2994A", fill: "#F2994A", ink: "#1F2933" },
};
function Pills<T extends string>({ options, value, onChange, column = false, page, tight = false, mini = false, tones }: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  column?: boolean;
  page?: { canLeft: boolean; canRight: boolean; onShift: (dir: -1 | 1) => void };
  tight?: boolean;
  mini?: boolean;
  tones?: Partial<Record<T, { border: string; fill: string; ink: string }>>;
}) {
  const theme = useGrokTheme();
  const onC = isDarkTheme(theme) ? "#5DD47A" : "#1E7E34";
  const offC = theme.text.tertiary;
  return (
    <div role="group" style={{ display: "flex", flexDirection: column ? "column" : "row", flexWrap: column || tight || mini ? "nowrap" : "wrap", gap: mini ? 2 : tight ? 4 : 6, maxWidth: "100%", minWidth: 0, flex: "none" }}>
      {options.map((o) => {
        const on = o.value === value;
        const arrows = !!(on && page);
        const tone = tones?.[o.value];
        const shell = { fontSize: mini ? 13 : 14, fontWeight: 600, lineHeight: mini ? "16px" : "18px", padding: arrows ? "5px 8px" : mini ? "1px 5px" : tight ? "5px 8px" : "7px 14px", borderRadius: 999, border: `1px solid ${tone ? tone.border : theme.border.default}`, background: on ? (tone ? tone.fill : theme.bg.base) : "transparent", color: on ? (tone ? tone.ink : theme.text.primary) : (tone ? tone.border : theme.text.secondary), fontFamily: "inherit", display: "flex", alignItems: "center", gap: 2, flex: "none", whiteSpace: "nowrap" as const } as const;
        if (arrows && page) {
          const arrow = (dir: -1 | 1) => {
            const ok = dir < 0 ? page.canLeft : page.canRight;
            return (
              <button type="button" aria-label={dir < 0 ? "Older" : "Newer"} disabled={!ok} onClick={() => page.onShift(dir)} style={{ width: 20, height: 20, flex: "none", border: "none", background: "transparent", color: ok ? onC : offC, fontSize: 18, fontWeight: 700, lineHeight: "18px", cursor: ok ? "pointer" : "default", fontFamily: "inherit", padding: 0 }}>{dir < 0 ? "‹" : "›"}</button>
            );
          };
          return <div key={o.value} role="group" aria-label={o.label} style={shell}>{arrow(-1)}<span style={{ padding: "0 4px" }}>{o.label}</span>{arrow(1)}</div>;
        }
        return (
          <button key={o.value} type="button" onClick={() => onChange(o.value)} style={{ ...shell, cursor: "pointer" }}>{o.label}</button>
        );
      })}
    </div>
  );
}


function sohCap(view: "month" | "year" | "max"): number {
  if (view === "max") return 0;
  if (view === "month") {
    const months = (d: string) => Number(d.slice(0, 4)) * 12 + Number(d.slice(5, 7));
    return Math.max(0, months(TODAY) - months(DELIVERY));
  }
  return Math.max(0, Number(TODAY.slice(0, 4)) - Number(DELIVERY.slice(0, 4)));
}
function sohDates(view: "month" | "year" | "max", shift: number): [string, string] {
  if (view === "max") return [DELIVERY, WARRANTY_END];
  if (view === "month") return calMonth(TODAY, -shift);
  return calYear(TODAY, -shift);
}
function SohPlot({ view, from, to, w, H, live }: { view: "month" | "year" | "max"; from: string; to: string; w: number; H: number; live: boolean }) {
  const theme = useGrokTheme();
  const dv = theme.dataviz;
  const hc = dv.categorical[0];
  const risk = "#E0453A";
  const [tip, setTip] = useState<number | null>(null);
  const full = view === "max";
  const month = view === "month";
  const narrow = w < 560;
  const L = 48, R = DESK ? 14 : 18, T = DESK ? 6 : 22, B = DESK ? (month ? MONTH_AXIS_B : 32) : 38;
  const pw = Math.max(10, w - L - R), ph = H - T - B;
  const t0 = utc(DELIVERY), t1 = utc(WARRANTY_END), t8 = utc(WARRANTY_Y8);
  const D = 86400000;
  const xMin = utc(from), xMax = utc(to);
  const yMin = full ? 50 : 95, yMax = 108;
  const daysX = month ? dayBand(from, to, L, pw) : null;
  const x = (t: number) => daysX ? daysX.xTime(t) : L + ((t - xMin) / Math.max(1, xMax - xMin)) * pw;
  const y = (v: number) => T + ph - ((Math.max(yMin, Math.min(yMax, v)) - yMin) / (yMax - yMin)) * ph;
  const warr = (t: number) => (t <= t8 ? 100 - (30 * (t - t0)) / (t8 - t0) : 70 - (8 * (t - t8)) / (t1 - t8));
  const yTicks = (full ? [62, 70, 100, 50, 90, 80] : [100, 95, 105])
    .reduce<number[]>((a, v) => (a.every((u) => Math.abs(((u - v) / (yMax - yMin)) * ph) >= 16) ? [...a, v] : a), []);
  const MN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const vis = full ? SOH : SOH.filter((p) => p.date >= from && p.date <= to);
  const xTicksRaw = month
    ? []
    : full
    ? (narrow ? [2026, 2031, 2036] : [2026, 2028, 2030, 2032, 2034, 2036]).map((yr) => ({ t: utc(`${yr}-11-10`), label: narrow ? `${yr}` : `Nov ${yr}` }))
    : MN.map((label, m) => ({ t: Date.UTC(Number(from.slice(0, 4)), m, 1), label }));
  const xTicks = xTicksRaw.reduce<{ t: number; label: string }[]>((a, k) => {
    const prev = a[a.length - 1];
    return !prev || Math.abs(x(k.t) - x(prev.t)) >= 52 ? [...a, k] : a;
  }, []);
  const lastTick = xTicksRaw[xTicksRaw.length - 1];
  if (lastTick && xTicks[xTicks.length - 1]?.t !== lastTick.t) {
    while (xTicks.length > 1 && Math.abs(x(lastTick.t) - x(xTicks[xTicks.length - 1]!.t)) < 40) xTicks.pop();
    xTicks.push(lastTick);
  }
  const wa = Math.max(xMin, t0);
  const pts = vis.map((p) => ({ x: daysX ? daysX.xAt(p.date) : x(utc(p.date)), y: y(p.rel) }));
  const band = pts.length > 1 ? `M${vis.map((p, i) => `${pts[i]!.x},${y(p.rel + 1.5)}`).join(" L")} L${[...vis].reverse().map((p, i) => `${pts[vis.length - 1 - i]!.x},${y(p.rel - 1.5)}`).join(" L")} Z` : "";
  const li = vis.length - 1;
  const l = pts[li];
  const last = vis[li];
  const pill = last ? `${last.rel}%` : "";
  const pillW = pill.length * 8.4 + 18;
  const sub = last && !narrow ? `${last.pctNew}% of new` : "";
  const subW = sub ? sub.length * 7.2 : 0;
  const xEnd = daysX ? utc(to) + 86399999 : xMax;
  const wx0 = x(wa), wx1 = x(Math.min(xEnd, Math.max(xMin, t1))), wy0 = y(warr(wa)), wy1 = y(warr(Math.min(xEnd, Math.max(xMin, t1))));
  const w8 = full ? { x: x(t8), y: y(70) } : null;
  const wd = w8 ? `M${wx0},${wy0} L${w8.x},${w8.y} L${wx1},${wy1}` : `M${wx0},${wy0} L${wx1},${wy1}`;
  const gid = `${view}-${from}`;
  return (
    <>
      <svg width={w} height={H} style={{ display: "block" }} role="img" aria-label="Battery health against the warranty line">
        <defs>
          <linearGradient id={`sohRisk-${gid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={risk} stopOpacity={0.16} />
            <stop offset="100%" stopColor={risk} stopOpacity={0.02} />
          </linearGradient>
          <linearGradient id={`sohWarr-${gid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={dv.other} stopOpacity={0.14} />
            <stop offset="100%" stopColor={dv.other} stopOpacity={0} />
          </linearGradient>
        </defs>
        {month && <MonthAxis from={from} to={to} L={L} pw={pw} T={T} ph={ph} />}
        {full && <rect x={L} y={y(62)} width={w - R - L} height={y(yMin) - y(62)} fill={`url(#sohRisk-${gid})`} />}
        {full && <path d={`${wd} L${wx1},${y(62)} L${wx0},${y(62)} Z`} fill={`url(#sohWarr-${gid})`} />}
        {yTicks.map((v) => (
          <g key={v}>
            <line x1={L} x2={w - R} y1={y(v)} y2={y(v)} stroke={v === 62 ? risk : theme.border.subtle} strokeOpacity={v === 62 ? 0.5 : 1} strokeDasharray={v === 62 ? "2 4" : undefined} />
            <text x={L - 10} y={y(v) + 5} textAnchor="end" fontSize={FS} fill={v === 62 ? risk : theme.text.tertiary} fontWeight={v === 62 ? 700 : 400}>{`${v}%`}</text>
          </g>
        ))}
        {xTicks.map((k, i) => (
          <text key={k.t} x={x(k.t)} y={H - B + 26} textAnchor={i === 0 ? "start" : i === xTicks.length - 1 && full ? "end" : "middle"} fontSize={FS} fill={theme.text.tertiary}>{k.label}</text>
        ))}
        {!full && t0 > xMin + D && t0 <= xMax && <line x1={x(t0)} x2={x(t0)} y1={T} y2={T + ph} stroke={theme.border.default} strokeDasharray="2 4" />}
        <path d={wd} fill="none" stroke={dv.other} strokeWidth={2} strokeDasharray="7 6" strokeLinecap="round" />
        {w8 && <circle cx={w8.x} cy={w8.y} r={4} fill={dv.other} />}
        {w8 && <circle cx={wx1} cy={wy1} r={4} fill={dv.other} />}
        {w8 && <text x={w8.x - 10} y={w8.y + 16} textAnchor="end" fontSize={FS} fontWeight={600} fill={theme.text.secondary}>{narrow ? "70% by 2034" : "70% by Nov 2034"}</text>}
        {full && <text x={w - R} y={y(62) + 22} textAnchor="end" fontSize={FS} fontWeight={600} fill={theme.text.secondary}>{narrow ? "62% by 2036" : "62% by Nov 2036"}</text>}
        {band && <path d={band} fill={hc} fillOpacity={0.16} stroke="none" />}
        {pts.length > 1 && <path d={smoothPath(pts)} fill="none" stroke={hc} strokeWidth={2.5} strokeLinecap="round" />}
        {pts.map((p, i) => (
          <g key={i} onPointerEnter={() => { if (DESK && live) setTip(i); }} onPointerLeave={() => { if (DESK) setTip(null); }} style={{ cursor: DESK && live ? "pointer" : undefined }}>
            <circle cx={p.x} cy={p.y} r={12} fill={hc} fillOpacity={0} />
            <circle cx={p.x} cy={p.y} r={tip === i ? 6 : 4.5} fill={hc} fillOpacity={1} />
          </g>
        ))}
        {l && last && (() => {
          const chipH = 24, gap = 10;
          const fits = (x: number, y: number) => x >= L && x + pillW <= w - R && y >= T && y + chipH <= T + ph;
          const spots = [
            { x: l.x + 14, y: l.y - chipH - gap },
            { x: l.x + 14, y: l.y + gap },
            { x: l.x - 14 - pillW, y: l.y - chipH - gap },
            { x: l.x - 14 - pillW, y: l.y + gap },
            { x: Math.max(L, Math.min(l.x - pillW / 2, w - R - pillW)), y: T + 4 },
            { x: Math.max(L, Math.min(l.x - pillW / 2, w - R - pillW)), y: T + ph - chipH - 4 },
          ];
          const pos = spots.find((s) => fits(s.x, s.y)) ?? { x: Math.max(L, w - R - pillW), y: T + 4 };
          const chipX = pos.x, chipY = pos.y;
          const tx = chipX + pillW / 2;
          const ty = chipY + 17;
          const subRight = chipX + pillW + 8 + subW <= w - R;
          const subBelow = chipY + chipH + 16 <= T + ph;
          const showSub = !!sub && (subRight || subBelow);
          const subX = subRight ? chipX + pillW + 8 : tx;
          const subY = subRight ? ty : chipY + chipH + 14;
          return (
          <g>
            <rect x={chipX} y={chipY} width={pillW} height={chipH} rx={12} fill={hc} />
            <text x={tx} y={ty} textAnchor="middle" fontSize={14} fontWeight={700} fill="#FFFFFF">{pill}</text>
            {showSub && <text x={subX} y={subY} textAnchor={subRight ? "start" : "middle"} fontSize={13} fill={theme.text.secondary}>{sub}</text>}
          </g>
          );
        })()}
      </svg>
      {DESK && live && tip !== null && (() => {
        const p = vis[tip];
        const pt = pts[tip];
        if (!p || !pt) return null;
        const mon = MN[Number(p.date.slice(5, 7)) - 1] ?? "";
        return <HoverTip x={pt.x} y={pt.y} boxW={w} boxH={H} lines={[Number(p.date.slice(8, 10)) + " " + mon, p.rel + "% · " + p.kwh + " kWh", p.pctNew + "% of new · " + p.lo + "–" + p.hi + "%"]} />;
      })()}
    </>
  );
}
function SohPanel() {
  const [view, setView] = useState<"month" | "year" | "max">("month");
  const [shift, setShift] = useState(0);
  const cap = sohCap(view);
  useEffect(() => { setShift(0); }, [view]);
  const s = Math.min(Math.max(0, shift), cap);
  const go = useCallback((dir: -1 | 1) => setShift((x) => Math.min(sohCap(view), Math.max(0, x - dir))), [view]);
  const pageable = view !== "max";
  const [from, to] = sohDates(view, s);
  const { ref, w, h } = useWidth();
  const slide = useChartSlide(pageable, go, s < cap, s > 0, ref);
  const narrow = w < 560;
  const H = DESK ? Math.max(1, h) : narrow ? 280 : 330;
  const sohPills = (
    <Pills<"month" | "year" | "max">
      options={[{ value: "month", label: "Month" }, { value: "year", label: "Year" }, { value: "max", label: "Max" }]}
      value={view}
      onChange={(v: "month" | "year" | "max") => setView(v)}
      page={pageable ? { canLeft: s < cap, canRight: s > 0, onShift: slide.commit } : undefined}
    />
  );
  const older = pageable && s < cap ? sohDates(view, s + 1) : null;
  const newer = pageable && s > 0 ? sohDates(view, s - 1) : null;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: DESK ? 8 : 12, minWidth: 0, height: DESK ? "100%" : undefined, minHeight: DESK ? 0 : undefined }}>
      {DESK ? (
        <HeadRow title="Battery health">{sohPills}</HeadRow>
      ) : (
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center", justifyContent: "space-between", flex: "none" }}>
        {sohPills}
      </div>
      )}
      <div ref={ref} onPointerDown={slide.onPointerDown} onPointerMove={slide.onPointerMove} onPointerUp={slide.onPointerUp} onPointerCancel={slide.onPointerCancel} style={{ position: "relative", width: "100%", minWidth: 0, ...(DESK ? { flex: 1, minHeight: 0 } : { height: H, minHeight: H }), ...slide.boxStyle }}>
        {w > 0 && (!DESK || h > 0) && (
          <SlideTrack pageable={pageable} slide={slide} older={older} current={[from, to]} newer={newer}>
            {(f, t, live) => <SohPlot view={view} from={f} to={t} w={w} H={H} live={live} />}
          </SlideTrack>
        )}
      </div>
    </div>
  );
}

const UNKNOWN = { bg: "#B8BEC4", ink: "#1F2933" };
const BINS_L = [
  { label: "0", bg: "#E8ECEF", ink: "#1F2933" },
  { label: "1–29", bg: "#D6E9FB", ink: "#06294F" },
  { label: "30–59", bg: "#8BC2FA", ink: "#06294F" },
  { label: "60–89", bg: "#2F80ED", ink: "#FFFFFF" },
  { label: "90–119", bg: "#1860C8", ink: "#FFFFFF" },
  { label: "120+", bg: "#0B3D8C", ink: "#FFFFFF" },
];
const BINS_D = [
  { label: "0", bg: "#2A3036", ink: "#C5CDD4" },
  { label: "1–29", bg: "#4A9BFF", ink: "#06294F" },
  { label: "30–59", bg: "#2F80ED", ink: "#FFFFFF" },
  { label: "60–89", bg: "#1860C8", ink: "#FFFFFF" },
  { label: "90–119", bg: "#0F4AA8", ink: "#FFFFFF" },
  { label: "120+", bg: "#0B3D8C", ink: "#FFFFFF" },
];
function binOf(km: number): number {
  if (km <= 0) return 0;
  if (km < 30) return 1;
  if (km < 60) return 2;
  if (km < 90) return 3;
  if (km < 120) return 4;
  return 5;
}
function KmLegend() {
  const theme = useGrokTheme();
  const dark = isDarkTheme(theme);
  const BINS = dark ? BINS_D : BINS_L;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 13, color: theme.text.tertiary, whiteSpace: "nowrap", minWidth: 0 }}>
      <span>0</span>
      {BINS.slice(1).map((b) => (
        <span key={b.label} title={`${b.label} km`} style={{ width: 14, height: 14, borderRadius: 3, background: b.bg, display: "inline-block", flex: "none" }} />
      ))}
      <span>120+ km</span>
    </div>
  );
}

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
function calendarMonths(): { y: number; m: number }[] {
  const months: { y: number; m: number }[] = [];
  let yy = Number(START_DATE.slice(0, 4)), mm = Number(START_DATE.slice(5, 7));
  const ey = Number(TODAY.slice(0, 4)), em = Number(TODAY.slice(5, 7));
  while (yy < ey || (yy === ey && mm <= em)) {
    months.push({ y: yy, m: mm });
    mm += 1;
    if (mm > 12) { mm = 1; yy += 1; }
  }
  return months;
}
function stackedMonthPair(): { y: number; m: number }[] {
  const pair = [...calendarMonths()];
  const lastM = pair[pair.length - 1];
  if (pair.length < 2 && lastM) pair.push(lastM.m === 12 ? { y: lastM.y + 1, m: 1 } : { y: lastM.y, m: lastM.m + 1 });
  return pair.slice(-2);
}
function monthLabel(y: number, m: number) {
  return `${MONTH_NAMES[m - 1]} ${y}`;
}

function DistanceCalendar({ stack = false, hideFirstTitle = false }: { stack?: boolean; hideFirstTitle?: boolean } = {}) {
  const theme = useGrokTheme();
  const dark = isDarkTheme(theme);
  const BINS = dark ? BINS_D : BINS_L;
  const { ref, w } = useWidth();
  const wide = DESK || w >= 900;
  const sideBySide = wide && !stack;
  const byDate = new Map<string, Day>();
  DAILY.forEach((d) => byDate.set(d.date, d));
  const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
  const months = calendarMonths();
  const shown = wide ? stackedMonthPair() : [...months].reverse();
  const box = DESK ? "var(--rk-box, 14px)" : 14;
  return (
    <div ref={ref} style={{ display: "flex", flexDirection: "column", gap: DESK ? box : 14, minWidth: 0, height: DESK ? "100%" : undefined, minHeight: 0, flex: DESK ? 1 : undefined }}>
      <div style={sideBySide ? { display: "grid", gridTemplateColumns: DESK ? "repeat(2, minmax(0, 1fr))" : "repeat(2, minmax(0, 520px))", gap: DESK ? 20 : 48, minWidth: 0, flex: DESK ? 1 : undefined, minHeight: 0 } : { display: "flex", flexDirection: "column", gap: DESK ? box : 24, minWidth: 0, flex: DESK ? 1 : undefined, minHeight: 0 }}>
        {shown.map(({ y, m }, mi) => {
          const offset = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
          const dim = new Date(Date.UTC(y, m, 0)).getUTCDate();
          return (
            <div key={`${y}-${m}`} style={{ minWidth: 0, width: "100%", maxWidth: sideBySide ? undefined : (DESK ? undefined : 560), height: DESK && !stack ? "100%" : undefined, minHeight: 0, display: DESK ? "flex" : undefined, flexDirection: DESK ? "column" : undefined, overflow: DESK ? "hidden" : undefined, flex: DESK ? "1 1 0" : undefined }}>
              {!(hideFirstTitle && mi === 0) && (
              <div style={{ fontSize: DESK ? 14 : 15, fontWeight: 600, color: theme.text.primary, marginBottom: DESK ? 6 : 8, flex: "none" }}>{monthLabel(y, m)}</div>
              )}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gridTemplateRows: DESK ? "auto repeat(6, minmax(0, 1fr))" : undefined, gap: DESK ? 3 : 4, flex: DESK ? 1 : undefined, minHeight: 0 }}>
                {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
                  <div key={`h${i}`} style={{ fontSize: 13, color: theme.text.tertiary, fontWeight: 400, textAlign: "center", paddingBottom: DESK ? 0 : 2 }}>{d}</div>
                ))}
                {Array.from({ length: offset }, (_, i) => <div key={`b${i}`} />)}
                {Array.from({ length: dim }, (_, k) => {
                  const day = k + 1;
                  const key = `${y}-${pad(m)}-${pad(day)}`;
                  const outside = key < START_DATE || key > TODAY;
                  const d = byDate.get(key);
                  const km = d ? d.km : null;
                  const style = outside ? null : km === null ? UNKNOWN : BINS[binOf(km)];
                  return (
                    <div
                      key={key}
                      title={outside ? undefined : km === null ? `${day} ${MONTH_NAMES[m - 1]}: no data yet` : `${day} ${MONTH_NAMES[m - 1]}: ${Math.round(km)} km`}
                      style={{ aspectRatio: DESK ? undefined : "1 / 1", height: DESK ? "100%" : undefined, minHeight: 0, borderRadius: 8, background: style ? style.bg : "transparent", color: style ? style.ink : theme.text.tertiary, border: style ? "none" : `1px solid ${theme.border.subtle}`, display: "flex", flexDirection: "column", justifyContent: "space-between", alignItems: DESK ? undefined : undefined, padding: DESK ? "3px 4px" : "4px 5px", minWidth: 0, overflow: "hidden", boxSizing: "border-box" }}
                    >
                      <span style={{ fontSize: 13, lineHeight: "13px", fontWeight: 500, opacity: DESK ? 0.7 : 1, alignSelf: "flex-start", flex: "none" }}>{day}</span>
                      <span style={{ fontSize: DESK ? 13 : 15, lineHeight: DESK ? "13px" : "16px", fontWeight: 800, textAlign: "right", letterSpacing: DESK ? "-0.03em" : undefined, alignSelf: "flex-end", marginTop: "auto", flex: "none" }}>{outside ? "" : km === null ? "?" : Math.round(km)}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      {!DESK && (
      <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 14px", alignItems: "center", fontSize: 13, color: theme.text.secondary, flex: "none" }}>
        {[{ label: "? no data", bg: UNKNOWN.bg }, ...BINS.map((b) => ({ label: b.label, bg: b.bg }))].map((b) => (
          <span key={b.label} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <span style={{ width: 14, height: 14, borderRadius: 4, background: b.label === "0" ? theme.bg.subtle : b.bg, display: "inline-block" }} />
            {b.label}
          </span>
        ))}
        <span style={{ color: theme.text.tertiary }}>km/day</span>
      </div>
      )}
    </div>
  );
}

const SOC_ALL = SOC_RAW.split(";").map((s) => {
  const p = s.split(",");
  return { m: Number(p[0]), v: Number(p[1]), st: p[2] ?? "p" };
});
const STATE_COLORS: Record<string, string> = { c: "#27AE60", d: "#2F80ED", p: "#9AA3AD" };

function socSlice(from: string, to: string) {
  // SOC minutes count from START_DATE 00:00; re-base on `from` (one point before for continuity)
  const off = (utc(from) - utc(START_DATE)) / 60000;
  const days = Math.round((utc(to) - utc(from)) / 86400000) + 1, end = off + days * 1440;
  const i0 = Math.max(0, SOC_ALL.findIndex((p) => p.m >= off) - 1);
  return { days, pts: SOC_ALL.slice(i0).filter((p) => p.m <= end).map((p) => ({ ...p, m: Math.max(0, p.m - off) })) };
}
function SocPlot({ from, to, w, H, rng, stacked = false }: { from: string; to: string; w: number; H: number; rng: Rng; stacked?: boolean }) {
  const theme = useGrokTheme();
  const { days: sDays, pts: sPts } = socSlice(from, to);
  const month = rng === "month";
  const narrow = w < 560;
  const L = stacked ? STACK_L : 46, R = stacked ? STACK_R : 10, T = DESK ? 8 : 12, B = stacked ? 8 : month ? MONTH_AXIS_B : 30;
  const pw = Math.max(10, w - L - R), ph = H - T - B;
  const span = sDays * 1440;
  const x = (m: number) => L + (m / span) * pw;
  const y = (v: number) => T + ph - (v / 108) * ph;
  const slots = eachDate(from, to);
  const bw = pw / Math.max(1, slots.length);
  const every = Math.max(1, Math.ceil((narrow ? 26 : 40) / bw));
  return (
    <svg width={w} height={H} style={{ display: "block" }} role="img" aria-label="Battery charge over time">
      {month && !stacked && <MonthAxis from={from} to={to} L={L} pw={pw} T={T} ph={ph} />}
      {(DESK ? [0, 50, 100] : [0, 25, 50, 75, 100]).map((v) => (
        <g key={v}>
          <line x1={L} x2={w - R} y1={y(v)} y2={y(v)} stroke={theme.border.subtle} />
          <text x={L - 8} y={y(v) + 5} textAnchor="end" fontSize={FS} fill={theme.text.tertiary}>{`${v}%`}</text>
        </g>
      ))}
      {sPts.map((b, i) => {
        if (i === 0) return null;
        const a = sPts[i - 1];
        if (!a) return null;
        const asleep = b.m - a.m > 30;
        return (
          <line key={`s${i}`} x1={x(a.m)} y1={y(a.v)} x2={x(b.m)} y2={y(b.v)} stroke={STATE_COLORS[asleep ? "p" : b.st] ?? "#9AA3AD"} strokeOpacity={asleep ? 0.45 : 1} strokeWidth={asleep ? 1.5 : 3} strokeDasharray={asleep ? "2 5" : undefined} strokeLinecap={asleep ? "butt" : "round"} />
        );
      })}
      {!month && !stacked && slots.map((date, i) => (
        (i === 0 || (slots.length - 1 - i) % every === 0) ? (
          <text key={date} x={L + (i + 0.5) * bw} y={T + ph + 21} textAnchor="middle" fontSize={FS} fill={theme.text.tertiary}>{axisLabel(date, i, rng, narrow)}</text>
        ) : null
      ))}
    </svg>
  );
}
function SocChart({ range, stacked = false }: { range?: ChartRange; stacked?: boolean } = {}) {
  const own = useChartRange();
  const { rng, setRng, shift, cap, from: sFrom, to: sTo, go, pageable } = range ?? own;
  const { ref, w, h } = useWidth();
  const slide = useChartSlide(pageable, go, shift < cap, shift > 0, ref);
  const rngPills = <RangePills v={rng} set={setRng} shift={shift} cap={cap} onShift={slide.commit} />;
  const narrow = w < 560;
  const H = DESK ? Math.max(1, h) : narrow ? 262 : 312;
  const socLegend = [
    { kind: "line" as const, color: STATE_COLORS.c, label: "Charging" },
    { kind: "line" as const, color: STATE_COLORS.d, label: "Driving" },
    { kind: "line" as const, color: STATE_COLORS.p, label: "Parked (awake)" },
    { kind: "dash" as const, color: STATE_COLORS.p + "80", label: "Asleep (no data)" },
  ];
  const older = shift < cap ? shiftDates(rng, shift + 1) : null;
  const newer = shift > 0 ? shiftDates(rng, shift - 1) : null;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: DESK ? (stacked ? 4 : 8) : 12, minWidth: 0, height: DESK ? "100%" : undefined, minHeight: DESK ? 0 : undefined }}>
      {DESK ? (
        <HeadRow title="Charge & Discharge">
          {stacked ? <ChartLegend items={socLegend} cols={4} align="end" /> : (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 6 }}>
            {rngPills}
            <ChartLegend items={socLegend} cols={4} align="end" />
          </div>
          )}
        </HeadRow>
      ) : (
      <div style={{ display: "flex", flexDirection: "column", gap: 12, flex: "none" }}>
      {rngPills}
      <ChartLegend items={socLegend} />
      </div>
      )}
      <div ref={ref} onPointerDown={slide.onPointerDown} onPointerMove={slide.onPointerMove} onPointerUp={slide.onPointerUp} onPointerCancel={slide.onPointerCancel} style={{ position: "relative", width: "100%", minWidth: 0, ...(DESK ? { flex: 1, minHeight: 0 } : { height: H, minHeight: H }), ...slide.boxStyle }}>
        {w > 0 && (!DESK || h > 0) && (
          <SlideTrack pageable={pageable} slide={slide} older={older} current={[sFrom, sTo]} newer={newer}>
            {(f, t) => <SocPlot from={f} to={t} w={w} H={H} rng={rng} stacked={stacked} />}
          </SlideTrack>
        )}
      </div>
    </div>
  );
}

/** Neighbourhood tiles only — no pin, no street. Keys match Charge.site from the receipt. */
const SITE_TILES: Record<string, { src: string[]; cx: number; cy: number }> = {
  Nuovo: {
    src: [
      "https://tile.openstreetmap.org/13/6458/4064.png",
      "https://tile.openstreetmap.org/13/6459/4064.png",
      "https://tile.openstreetmap.org/13/6458/4065.png",
      "https://tile.openstreetmap.org/13/6459/4065.png",
    ],
    cx: 0.52,
    cy: 0.28,
  },
};

function SiteMap({ site }: { site?: string }) {
  const theme = useGrokTheme();
  const { ref, w, h } = useWidth();
  if (!site) return null;
  const tiles = SITE_TILES[site];
  const side = Math.max(w, h, 1);
  const blob = Math.round(Math.min(w, h) * 0.58);
  const show = w > 0 && h > 40;
  return (
    <div ref={ref} style={{ flex: DESK ? "1 1 38%" : "1 1 50%", maxWidth: DESK ? "46%" : undefined, width: DESK ? undefined : "100%", minWidth: DESK ? 100 : 0, minHeight: 0, alignSelf: "stretch", display: "flex", flexDirection: "column", gap: 2, pointerEvents: "none", overflow: "hidden" }}>
      {show && tiles && (
        <div aria-hidden="true" style={{ position: "relative", flex: 1, minHeight: 0, borderRadius: 8, overflow: "hidden", border: `1px solid ${theme.border.subtle}`, background: theme.bg.subtle }}>
          {w > 0 && h > 0 && (
            <>
              <div style={{ position: "absolute", left: w * tiles.cx - side * tiles.cx, top: h * tiles.cy - side * tiles.cy, width: side, height: side, display: "grid", gridTemplateColumns: "1fr 1fr" }}>
                {tiles.src.map((src) => <img key={src} src={src} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />)}
              </div>
              <div style={{ position: "absolute", left: `${tiles.cx * 100}%`, top: `${tiles.cy * 100}%`, width: blob, height: blob, transform: "translate(-50%,-50%)", borderRadius: "50%", background: "#27AE6033", border: "2px solid #27AE60", boxSizing: "border-box" }} />
            </>
          )}
        </div>
      )}
      {show && <div style={{ fontSize: 13, fontWeight: 700, color: theme.text.secondary, lineHeight: "18px", height: 18, flex: "none" }}>{site}<span style={{ fontWeight: 500, color: theme.text.tertiary }}>{` · OSM`}</span></div>}
    </div>
  );
}

function ChargeCards({ swipe = false, wide = false }: { swipe?: boolean; wide?: boolean } = {}) {
  const theme = useGrokTheme();
  const { ref, w } = useWidth();
  const N = CHARGES.length;
  // wide (desktop screen 3): two cards when the stage is wide enough; one peeking card on small desktops
  // two cards once the pane is ~1440-wide; 1080 CSS and 1080-at-scale use the same cap as 1440
  const W2 = DESK && wide && (typeof window !== "undefined" ? window.innerWidth >= 1200 : !NARROW);
  const VIS = W2 ? 2 : 1;
  const LIST = W2 ? [...CHARGES].reverse() : CHARGES;
  const maxIdx = Math.max(0, N - VIS);
  const [idx, setIdx] = useState(W2 ? 0 : Math.max(0, N - 1));
  const shown = (k: number) => k >= idx && k < idx + VIS;
  const [dx, setDx] = useState(0);
  const [anim, setAnim] = useState(false);
  const GAP = 8, MS = 250, CARD_MAX = 440;
  // deck = phone layout, or desktop window 3: card ~82% wide so neighbours peek in as a swipe hint
  const deck = swipe || !DESK;
  const cardW = Math.max(1, Math.round(W2 ? Math.min(CARD_MAX, (w - GAP) / 2) : w * 0.82));
  const side = W2 ? Math.max(0, (w - (cardW * VIS + GAP * (VIS - 1))) / 2) : (w - cardW) / 2;
  const movedC = useRef(false);
  const ease = `transform ${MS}ms cubic-bezier(0.22, 0.8, 0.3, 1)`;
  const drag = useRef<{ id: number; x0: number; y0: number; t0: number; mode: "none" | "pending" | "drag" }>({ id: -1, x0: 0, y0: 0, t0: 0, mode: "none" });
  useEffect(() => { setIdx(W2 ? 0 : Math.max(0, N - 1)); }, [W2, N]);
  const go = (to: number) => {
    setAnim(true);
    setIdx(Math.min(maxIdx, Math.max(0, to)));
    setDx(0);
    window.setTimeout(() => setAnim(false), MS);
  };
  const onDown = (e: { pointerId: number; clientX: number; clientY: number; pointerType: string; button: number }) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    drag.current = { id: e.pointerId, x0: e.clientX, y0: e.clientY, t0: Date.now(), mode: "pending" };
    movedC.current = false;
  };
  const onMove = (e: { pointerId: number; clientX: number; clientY: number; currentTarget: HTMLDivElement }) => {
    const s = drag.current;
    if (s.id !== e.pointerId || s.mode === "none") return;
    const ddx = e.clientX - s.x0, ddy = e.clientY - s.y0;
    if (s.mode === "pending") {
      if (Math.abs(ddx) > 8 && Math.abs(ddx) > Math.abs(ddy)) {
        s.mode = "drag";
        movedC.current = true;
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      } else if (Math.abs(ddy) > 8) { s.mode = "none"; return; } else return;
    }
    const edge = (ddx > 0 && idx === 0) || (ddx < 0 && idx === maxIdx);
    setAnim(false);
    setDx(edge ? ddx * 0.25 : ddx);
  };
  const onUp = (e: { pointerId: number; clientX: number }) => {
    const s = drag.current;
    if (s.id !== e.pointerId) return;
    const was = s.mode === "drag";
    drag.current = { ...s, id: -1, mode: "none" };
    if (!was) return;
    const ddx = e.clientX - s.x0;
    const fast = Math.abs(ddx) / Math.max(1, Date.now() - s.t0) > 0.5 && Math.abs(ddx) > 30;
    go(Math.abs(ddx) > cardW * 0.22 || fast ? idx + (ddx < 0 ? 1 : -1) : idx);
  };
  const arrow = (dir: -1 | 1) => {
    const dis = dir < 0 ? idx === 0 : idx === maxIdx;
    return (
      <button type="button" aria-label={dir < 0 ? "Previous session" : "Next session"} disabled={dis} onClick={() => go(idx + dir)} style={{ width: 44, height: 36, borderRadius: 999, border: `1px solid ${theme.border.default}`, background: "transparent", color: theme.text.primary, opacity: dis ? 0.3 : 1, fontSize: 22, fontWeight: 700, lineHeight: "20px", cursor: dis ? "default" : "pointer", fontFamily: "inherit", padding: 0 }}>{dir < 0 ? "‹" : "›"}</button>
    );
  };
  if (!N) return <div style={{ fontSize: 14, fontWeight: 600, color: theme.text.secondary, padding: "8px 0" }}>No charging sessions</div>;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10, minWidth: 0, maxWidth: deck && !DESK ? 560 : "none", height: DESK ? "100%" : undefined, minHeight: DESK ? 0 : undefined }}>
      {deck && <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flex: "none" }}>
        {arrow(-1)}
        <span style={{ fontSize: 14, fontWeight: 700, color: theme.text.secondary }}>{W2 ? `${idx + 1}–${Math.min(N, idx + VIS)} of ${N} · swipe` : swipe ? `${idx + 1}/${N} · swipe` : `${idx + 1}/${N}`}</span>
        {arrow(1)}
      </div>}
      <div ref={ref} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} style={{ overflow: "hidden", touchAction: DESK ? "pan-x" : "pan-y", userSelect: "none", WebkitUserSelect: "none", minWidth: 0, flex: DESK ? 1 : undefined, minHeight: 0 }}>
      {w > 0 && (
      <div style={W2 ? { width: cardW * VIS + GAP * (VIS - 1), maxWidth: "100%", height: "100%", margin: "0 auto", overflow: "hidden" } : { height: DESK ? "100%" : undefined, minWidth: 0 }}>
      <div style={deck ? { display: "flex", gap: GAP, alignItems: DESK ? "stretch" : "flex-start", height: DESK ? "100%" : undefined, transform: `translate3d(${(W2 ? 0 : side) - idx * (cardW + GAP) + dx}px,0,0)`, transition: anim ? ease : "none", willChange: "transform" } : { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))", gap: 12, alignItems: "start" }}>
      {LIST.map((ch, k) => {
        const max = 8;
        const cov = Math.min(1, Math.max(0.05, ch.coverage ?? 1));
        const pts = ch.profile.map((v, i) => `${(i / Math.max(1, ch.profile.length - 1)) * 100 * cov},${30 - (v / max) * 28}`).join(" ");
        const [tStart, tEnd] = ch.time.split("–");
        const hatch = `repeating-linear-gradient(135deg, rgba(130,140,150,0.4) 0 3px, transparent 3px 7px)`;
        const stats = ch.stats;
        return (
          <div key={ch.label} aria-hidden={deck && !shown(k) ? true : undefined} onClick={() => { if (deck && !shown(k) && !movedC.current) go(k); }} style={{ ...(deck ? { flex: `0 0 ${cardW}px`, width: cardW, height: DESK ? "100%" : undefined, opacity: shown(k) ? 1 : 0.5, transition: `opacity ${MS}ms`, cursor: shown(k) ? "default" : "pointer" } : { order: N - 1 - k }), borderRadius: 16, padding: deck ? 14 : 12, background: "#27AE60" + "14", border: "2px solid #27AE60", display: "flex", flexDirection: "column", gap: 10, minWidth: 0, minHeight: 0, boxSizing: "border-box" }}>
            <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
              <span style={{ fontSize: 15, fontWeight: 700, color: theme.text.primary }}>{`${ch.label} · ${ch.time}`}</span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6, flexWrap: "wrap", justifyContent: "flex-end" }}>
                {DESK && ch.site && <span style={{ fontSize: 13, fontWeight: 700, padding: "2px 8px", borderRadius: 999, border: `1px solid ${theme.border.default}`, color: theme.text.primary }}>{ch.site}</span>}
                <span style={{ fontSize: 13, fontWeight: 700, padding: "2px 8px", borderRadius: 999, background: ch.live ? "#F2994A" : "#2E9E4F", color: ch.live ? "#1F2933" : "#FFFFFF" }}>{ch.tag}</span>
              </span>
            </div>
            {!DESK && ch.site && <div style={{ fontSize: 13, fontWeight: 700, color: theme.text.secondary, lineHeight: "16px" }}>{ch.site}</div>}
            <div>
              <div style={{ position: "relative", height: 14, borderRadius: 7, background: theme.border.subtle, overflow: "hidden" }}>
                <div style={{ position: "absolute", left: `${ch.socFrom}%`, width: `${ch.socTo - ch.socFrom}%`, top: 0, bottom: 0, background: "#27AE60", borderRadius: 7 }} />
                {ch.finalPending && <div style={{ position: "absolute", left: `${ch.socTo}%`, right: 0, top: 0, bottom: 0, background: hatch }} />}
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: "4px 8px", fontSize: 14, fontWeight: 700, color: theme.text.primary, marginTop: 4 }}>
                <span>{`${ch.socFrom}%`}</span>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6, flexWrap: "wrap", justifyContent: "flex-end" }}>
                  {`→ ${ch.socTo}%${ch.socNote ? ` ${ch.socNote}` : ""}`}
                  {ch.finalPending && <span style={{ fontSize: 13, fontWeight: 600, padding: "1px 8px", borderRadius: 999, border: `1px dashed ${theme.border.strong}`, color: theme.text.secondary }}>final % · next export</span>}
                </span>
              </div>
            </div>
            <div style={{ flex: DESK ? "1 1 0" : undefined, minHeight: DESK ? 80 : undefined, display: "flex", flexDirection: DESK ? "row" : "column", gap: 8, minWidth: 0, overflow: DESK ? "hidden" : undefined, alignItems: "stretch" }}>
              <div style={{ flex: DESK ? "1 1 58%" : undefined, minWidth: 0, minHeight: DESK ? 56 : undefined, display: "flex", gap: 8 }}>
              <div style={{ flex: 1, minWidth: 0, minHeight: 0, display: "flex", flexDirection: "column" }}>
              <svg width="100%" height={DESK ? "100%" : 44} viewBox="0 0 100 30" preserveAspectRatio="none" aria-label="Charging power profile" role="img" style={{ display: "block", flex: DESK ? 1 : undefined, minHeight: DESK ? 56 : 44 }}>
                {cov < 1 && <rect x={cov * 100} y={0} width={100 - cov * 100} height={30} fill={theme.border.subtle} fillOpacity={0.6} />}
                {cov < 1 && <line x1={cov * 100} x2={100} y1={29} y2={29} stroke={theme.border.strong} strokeWidth={1.5} strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />}
                <polyline points={`0,30 ${pts} ${cov * 100},30`} fill={"#27AE60" + "33"} stroke="none" />
                <polyline points={pts} fill="none" stroke="#27AE60" strokeWidth={2} vectorEffect="non-scaling-stroke" />
              </svg>
              <div style={{ position: "relative", height: 18, fontSize: 13, color: theme.text.tertiary, marginTop: 2 }}>
                <span style={{ position: "absolute", left: 0 }}>{tStart}</span>
                {cov < 1 && cov > 0.15 && cov < 0.6 && <span style={{ position: "absolute", left: `${cov * 100}%`, paddingLeft: 4, whiteSpace: "nowrap", borderLeft: `1px dashed ${theme.border.strong}` }}>23:59 export end</span>}
                <span style={{ position: "absolute", right: 0 }}>{`${tEnd ?? ""}${cov < 1 ? " unplug" : ""}`}</span>
              </div>
              </div>
              {DESK && shown(k) && (
                <div style={{ width: 28, flex: "none", display: "flex", flexDirection: "column", minHeight: 0 }}>
                  <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column", justifyContent: "space-between", alignItems: "flex-start", fontSize: 13, color: theme.text.tertiary, lineHeight: "13px" }}>
                    <span style={{ fontWeight: 600 }}>{`${max} kW`}</span>
                    <span>{max / 2}</span>
                    <span>0</span>
                  </div>
                  <div style={{ height: 20, flex: "none" }} />
                </div>
              )}
              </div>
              {DESK && <SiteMap site={ch.site} />}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: DESK ? "repeat(4, minmax(0, 1fr))" : "repeat(2, minmax(0, 1fr))", gap: "6px 12px", width: "100%", maxWidth: "100%", margin: DESK ? "0 auto" : undefined, boxSizing: "border-box", flex: "none" }}>
              {stats.map(([k, v]) => (
                <div key={k} style={{ minWidth: 0, overflow: "hidden" }}>
                  <div style={{ fontSize: 13, color: theme.text.tertiary, whiteSpace: "nowrap" }}>{k}</div>
                  <div style={{ fontSize: DESK && cardW < 480 ? 13 : 15, fontWeight: 700, color: theme.text.primary, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{v}</div>
                </div>
              ))}
            </div>
          </div>
        );
      })}
      </div>
      </div>
      )}
      </div>
    </div>
  );
}

// xpeng.drives: one block per drive [date, start min of day SGT, end min, km, min, kWh/100 km (null if < 1 km)]
// Minutes mode: green / amber / red around the average drive length: amber = 0.67x–1.5x average
const DRIVE_AVG = DRIVES.length ? DRIVES.reduce((a, r) => a + r[4], 0) / DRIVES.length : 0;
const AMBER_FROM = Math.max(2, Math.round(DRIVE_AVG * 0.67));
const RED_FROM = Math.max(AMBER_FROM + 1, Math.round(DRIVE_AVG * 1.5));
const TOD_BINS = [
  { min: 0, label: `< ${AMBER_FROM} shorter`, bg: "#2E9E4F", ink: "#FFFFFF", bgD: "#2FA75A", inkD: "#FFFFFF" },
  { min: AMBER_FROM, label: `${AMBER_FROM}–${RED_FROM - 1} around avg (${DRIVE_AVG.toFixed(0)})`, bg: "#F2B33D", ink: "#3D2B00", bgD: "#F2B33D", inkD: "#3D2B00" },
  { min: RED_FROM, label: `${RED_FROM}+ longer`, bg: "#E0453A", ink: "#FFFFFF", bgD: "#E5534B", inkD: "#FFFFFF" },
];
function todStyle(v: number, dark = false) {
  let s: { bg: string; ink: string } | null = null;
  TOD_BINS.forEach((b) => {
    if (v >= b.min) s = dark ? { bg: b.bgD, ink: b.inkD } : { bg: b.bg, ink: b.ink };
  });
  return s as { bg: string; ink: string } | null;
}

// xpeng.eff_by_date / eff_bins: net pack kWh/100 km while driving per day (XPENG 1 Hz); drive blocks use the same bins
const EFF_LEVELS = [
  { label: `< ${EFF_BINS.greenBelow} better`, bg: "#2E9E4F", ink: "#FFFFFF", bgD: "#2FA75A", inkD: "#FFFFFF" },
  { label: `${EFF_BINS.greenBelow}–${(EFF_BINS.redFrom - 0.1).toFixed(1)} around avg (${EFF_BINS.avg})`, bg: "#F2B33D", ink: "#3D2B00", bgD: "#F2B33D", inkD: "#3D2B00" },
  { label: `${EFF_BINS.redFrom}+ higher`, bg: "#E0453A", ink: "#FFFFFF", bgD: "#E5534B", inkD: "#FFFFFF" },
];
function effStyle(v: number, dark = false): { bg: string; ink: string } {
  const b = EFF_LEVELS[v < EFF_BINS.greenBelow ? 0 : v < EFF_BINS.redFrom ? 1 : 2];
  if (!b) return { bg: "#B8BEC4", ink: "#1F2933" };
  return dark ? { bg: b.bgD, ink: b.inkD } : { bg: b.bg, ink: b.ink };
}

// Distance mode: single blue scale by drive km around the average drive (0.67x–1.5x average = middle shade)
const KM_AVG = DRIVES.length ? DRIVES.reduce((a, r) => a + r[3], 0) / DRIVES.length : 0;
const KM_MID = Math.max(1, Math.round(KM_AVG * 0.67)), KM_HI = Math.max(KM_MID + 1, Math.round(KM_AVG * 1.5));
const KM_LEVELS = [
  { label: `< ${KM_MID} km`, bg: "#8BC2FA", ink: "#06294F", bgD: "#2F6DB8", inkD: "#FFFFFF" },
  { label: `${KM_MID}–${KM_HI - 1} around avg (${KM_AVG.toFixed(1)})`, bg: "#2F80ED", ink: "#FFFFFF", bgD: "#4A9BFF", inkD: "#06294F" },
  { label: `${KM_HI}+ km`, bg: "#1450B5", ink: "#FFFFFF", bgD: "#9CCBFF", inkD: "#06294F" },
];
function kmStyle(v: number, dark = false): { bg: string; ink: string } {
  const b = KM_LEVELS[v < KM_MID ? 0 : v < KM_HI ? 1 : 2];
  if (!b) return { bg: "#B8BEC4", ink: "#1F2933" };
  return dark ? { bg: b.bgD, ink: b.inkD } : { bg: b.bg, ink: b.ink };
}

function DriveHeatmap({ range, mode: modeIn, onMode }: { range?: ChartRange; mode?: "eff" | "km" | "min"; onMode?: (m: "eff" | "km" | "min") => void } = {}) {
  const theme = useGrokTheme();
  const { ref, w, h: panelH } = useWidth();
  const gridBox = useWidth();
  const dark = isDarkTheme(theme);
  const own = useChartRange();
  const { rng, setRng, shift, cap, from, to, go: pageGo, pageable } = range ?? own;
  const shared = !!range;
  const rngSlide = useChartSlide(DESK && rng === "month", pageGo, shift < cap, shift > 0, gridBox.ref);
  const labelW = 34;
  const all = Object.keys(DRIVE_MIN).sort();
  const DAY = 86400000;
  const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
  const monday = (d: string) => utc(d) - ((new Date(utc(d)).getUTCDay() + 6) % 7) * DAY;
  const firstMon = monday(all[0] ?? START_DATE);
  const nWeeks = Math.max(1, WEEKS.length || Math.round((monday(all[all.length - 1] ?? START_DATE) - firstMon) / (7 * DAY)) + 1);
  const [dx, setDx] = useState(0);
  const [anim, setAnim] = useState(false);
  const [ownMode, setOwnMode] = useState<"eff" | "km" | "min">("eff");
  const mode = modeIn ?? ownMode;
  const setMode = (m: "eff" | "km" | "min") => { if (onMode) onMode(m); else if (modeIn === undefined) setOwnMode(m); };
  // only the data cells slide: one pane = data column width + grid gap
  const slideW = Math.max(1, w - labelW - 3) + 3;
  const wi = Math.min(Math.max(0, nWeeks - 1 - shift), nWeeks - 1);
  const datesFor = (i: number) => {
    const wk = WEEKS[i];
    return wk ? eachDate(wk.from, wk.to) : Array.from({ length: 7 }, (_, k) => iso(firstMon + i * 7 * DAY + k * DAY));
  };
  let hMin = 23, hMax = 0;
  DRIVES.forEach((r) => { hMin = Math.min(hMin, Math.floor(r[1] / 60)); hMax = Math.max(hMax, Math.min(23, Math.ceil(r[2] / 60) - 1)); });
  const [sel, setSel] = useState<number | null>(null);
  const [tip, setTip] = useState<{ x: number; y: number; lines: string[] } | null>(null);
  const moved = useRef(false);
  if (hMax < hMin) { hMin = 6; hMax = 22; }
  const hours = Array.from({ length: hMax - hMin + 1 }, (_, i) => hMin + i);
  const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
  const mon = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const weekend = (d: string) => { const wd = new Date(utc(d)).getUTCDay(); return wd === 0 || wd === 6; };
  const tint = "#9B51E0";
  const hoursN = Math.max(1, hMax - hMin + 1);
  const DATE_H = DESK ? 22 : 26, TOT_H = DESK ? 20 : 24;
  const rowH = w >= 760 ? 30 : 26;
  const head = { fontSize: 13, color: theme.text.tertiary, textAlign: "center" as const };
  const weekLabel = (i: number) => {
    const m0 = firstMon + i * 7 * DAY;
    const s0 = new Date(m0), s6 = new Date(m0 + 6 * DAY);
    return s0.getUTCMonth() === s6.getUTCMonth()
      ? `${s0.getUTCDate()}–${s6.getUTCDate()} ${mon[s6.getUTCMonth()]}`
      : `${s0.getUTCDate()} ${mon[s0.getUTCMonth()]} – ${s6.getUTCDate()} ${mon[s6.getUTCMonth()]}`;
  };
  // ---- swipe between weeks: the track follows the finger, commits past 22% (or a flick), else snaps back ----
  const SLIDE_MS = 250;
  const busy = useRef(false);
  const drag = useRef<{ id: number; x0: number; y0: number; t0: number; mode: "pending" | "drag" | "none" }>({ id: -1, x0: 0, y0: 0, t0: 0, mode: "none" });
  const go = (dir: -1 | 1) => {
    if (busy.current || w <= 0) return;
    if ((dir > 0 && shift <= 0) || (dir < 0 && shift >= cap)) { setAnim(true); setDx(0); window.setTimeout(() => setAnim(false), SLIDE_MS); return; }
    busy.current = true;
    setAnim(true);
    setDx(dir > 0 ? -slideW : slideW);
    window.setTimeout(() => {
      setAnim(false);
      pageGo(dir);
      setDx(0);
      busy.current = false;
    }, SLIDE_MS);
  };
  const onDown = (e: { pointerId: number; clientX: number; clientY: number; pointerType: string; button: number }) => {
    if (rng !== "week" || busy.current || (e.pointerType === "mouse" && e.button !== 0)) return;
    drag.current = { id: e.pointerId, x0: e.clientX, y0: e.clientY, t0: Date.now(), mode: "pending" };
    moved.current = false;
  };
  const onMove = (e: { pointerId: number; clientX: number; clientY: number; currentTarget: HTMLDivElement }) => {
    const s = drag.current;
    if (s.id !== e.pointerId || s.mode === "none") return;
    const ddx = e.clientX - s.x0, ddy = e.clientY - s.y0;
    if (s.mode === "pending") {
      if (Math.abs(ddx) > 8 && Math.abs(ddx) > Math.abs(ddy)) {
        s.mode = "drag";
        moved.current = true;
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      } else if (Math.abs(ddy) > 8) { s.mode = "none"; return; } else return;
    }
    const edge = (ddx > 0 && shift >= cap) || (ddx < 0 && shift <= 0);
    setAnim(false);
    setDx(edge ? ddx * 0.25 : ddx);
  };
  const onUp = (e: { pointerId: number; clientX: number }) => {
    const s = drag.current;
    if (s.id !== e.pointerId) return;
    const wasDrag = s.mode === "drag";
    drag.current = { ...s, id: -1, mode: "none" };
    if (!wasDrag) return;
    const ddx = e.clientX - s.x0;
    const fast = Math.abs(ddx) / Math.max(1, Date.now() - s.t0) > 0.5 && Math.abs(ddx) > 30;
    if (Math.abs(ddx) > w * 0.22 || fast) go(ddx < 0 ? 1 : -1);
    else { setAnim(true); setDx(0); window.setTimeout(() => setAnim(false), SLIDE_MS); }
  };
  // label shows the week that is more than half on screen
  const shown = dx < -slideW / 2 ? Math.min(nWeeks - 1, wi + 1) : dx > slideW / 2 ? Math.max(0, wi - 1) : wi;
  const ease = `transform ${SLIDE_MS}ms cubic-bezier(0.22, 0.8, 0.3, 1)`;
  const has = (d: string) => DRIVE_MIN[d] !== undefined;
  const shownDates = datesFor(shown);
  const grid7 = { display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: 3 } as const;
  const hourGrid = { display: "grid", gridTemplateRows: `repeat(${hoursN}, minmax(0, 1fr))`, gap: 3, minHeight: 0 } as const;
  const step = rowH + 3, colHPhone = hoursN * step - 3, ppm = step / 60, MINH = 10, spanMin = hoursN * 60;
  const hm = (m: number) => `${pad(Math.floor(m / 60))}:${pad(Math.floor(m % 60))}`;
  const blockStyle = (r: (typeof DRIVES)[number]) => mode === "eff" ? (r[5] === null ? { bg: dark ? "#4A5058" : "#C9CED4", ink: theme.text.primary } : effStyle(r[5], dark)) : mode === "km" ? kmStyle(r[3], dark) : todStyle(r[4], dark) ?? { bg: theme.bg.subtle, ink: theme.text.primary };
  const focusDates = rng === "week" ? shownDates : rng === "month" ? eachDate(from, to) : eachDate(START_DATE, TODAY);
  const inView = DRIVES.map((r, i) => (focusDates.includes(r[0]) ? i : -1)).filter((i) => i >= 0);
  const cur = sel !== null && inView.includes(sel) ? sel : inView[inView.length - 1] ?? null;
  const curR = cur === null ? undefined : DRIVES[cur];
  const curText = (r: (typeof DRIVES)[number]) => [`${DOW3[new Date(utc(r[0])).getUTCDay()] ?? ""} ${Number(r[0].slice(8, 10))} ${mon[Number(r[0].slice(5, 7)) - 1] ?? ""} · ${hm(r[1])}–${hm(r[2])}`, `${r[3]} km · ${r[4]} min · ${r[5] === null ? "< 1 km" : `${r[5].toFixed(1)} kWh/100 km`}`];
  const cells = (dates: string[]) => dates.map((d) => (
    <div key={d} style={{ position: "relative", height: DESK ? "100%" : colHPhone, minWidth: 0, minHeight: 0, ...(DESK ? hourGrid : {}) }}>
      {hours.map((h, k) => <div key={h} style={DESK ? { minHeight: 0, borderRadius: 6, background: weekend(d) ? tint + "12" : theme.bg.subtle } : { position: "absolute", left: 0, right: 0, top: k * step, height: rowH, borderRadius: 6, background: weekend(d) ? tint + "12" : theme.bg.subtle }} />)}
      {DRIVES.map((r, i) => {
        if (r[0] !== d) return null;
        const top = DESK ? `${((r[1] - hMin * 60) / spanMin) * 100}%` : (r[1] - hMin * 60) * ppm;
        const hgt = DESK ? `${Math.max(2.4, ((r[2] - r[1]) / spanMin) * 100)}%` : Math.max(MINH, (r[2] - r[1]) * ppm);
        const s = blockStyle(r), on = i === cur;
        const label = mode === "eff" ? (r[5] === null ? "" : r[5].toFixed(1)) : mode === "km" ? r[3].toFixed(1) : `${r[4]}`;
        const hgtPx = DESK ? 20 : (typeof hgt === "number" ? hgt : 20);
        return (
          <div key={i} role="button" aria-label={curText(r).join(" · ")} title={DESK ? undefined : curText(r).join(" · ")} onClick={() => { if (!moved.current) setSel(i); }}
            onPointerEnter={(e) => { if (e.pointerType === "mouse") { setSel(i); if (DESK && ref.current) { const b = ref.current.getBoundingClientRect(); setTip({ x: e.clientX - b.left, y: e.clientY - b.top, lines: curText(r) }); } } }}
            onPointerMove={(e) => { if (DESK && e.pointerType === "mouse" && ref.current) { const b = ref.current.getBoundingClientRect(); setTip({ x: e.clientX - b.left, y: e.clientY - b.top, lines: curText(r) }); } }}
            onPointerLeave={() => { if (DESK) setTip(null); }}
            style={{ position: "absolute", left: 1, right: 1, top, height: hgt, borderRadius: 5, background: s.bg, color: s.ink, fontSize: 13, fontWeight: 700, lineHeight: "14px", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden", boxShadow: on ? `0 0 0 2px ${theme.text.primary}` : `0 0 0 1px ${theme.bg.base}`, zIndex: on ? 2 : 1, cursor: "pointer" }}>{!DESK && hgtPx >= 17 ? label : ""}</div>
        );
      })}
    </div>
  ));
  const total = (d: string) => {
    if (!has(d)) return "–";
    if (mode === "eff") { const e = EFF_DAY[d]; return e === null || e === undefined ? "–" : e.toFixed(1); }
    const ds = DRIVES.filter((r) => r[0] === d);
    return mode === "km" ? ds.reduce((a, r) => a + r[3], 0).toFixed(0) : `${ds.reduce((a, r) => a + r[4], 0)}`;
  };
  const sep = (x: number) => <div style={{ height: 2, borderRadius: 1, background: theme.bg.base, opacity: 0.7, margin: "3px 0", marginRight: x, flex: "none" }} />;
  const modeOpts = DESK && NARROW ? [{ value: "eff" as const, label: "Eff" }, { value: "km" as const, label: "Dist" }, { value: "min" as const, label: "Time" }] : MODE_OPTS;
  const heatPills = <Pills<"eff" | "km" | "min"> options={modeOpts} value={mode} onChange={(m: "eff" | "km" | "min") => setMode(m)} tight={DESK} tones={MODE_TONES} />;
  const rngPills = <RangePills v={rng} set={setRng} shift={shift} cap={cap} onShift={rng === "week" ? go : rngSlide.commit} />;
  const periodLabel = rng === "week"
    ? weekLabel(shown)
    : rng === "month"
      ? `${MN3[Number(from.slice(5, 7)) - 1]} ${from.slice(0, 4)}`
      : `${Number(START_DATE.slice(8, 10))} ${MN3[Number(START_DATE.slice(5, 7)) - 1]}–now`;
  const weInk = dark ? "#9B51E0" : "#4E2378";
  const dayFill = (d: string): { bg: string; ink: string } | null => {
    if (!has(d)) return null;
    if (mode === "eff") {
      const e = EFF_DAY[d];
      return e == null ? { bg: dark ? "#4A5058" : "#C9CED4", ink: theme.text.primary } : effStyle(e, dark);
    }
    if (mode === "km") {
      const km = DRIVES.filter((r) => r[0] === d).reduce((a, r) => a + r[3], 0);
      return (dark ? BINS_D : BINS_L)[binOf(km)] ?? { bg: "#B8BEC4", ink: "#1F2933" };
    }
    const mins = DRIVES.filter((r) => r[0] === d).reduce((a, r) => a + r[4], 0);
    return todStyle(mins, dark) ?? { bg: theme.bg.subtle, ink: theme.text.primary };
  };
  const dayLines = (d: string) => {
    const title = `${DOW3[new Date(utc(d)).getUTCDay()] ?? ""} ${Number(d.slice(8, 10))} ${mon[Number(d.slice(5, 7)) - 1] ?? ""}`;
    const ds = DRIVES.filter((r) => r[0] === d);
    if (!ds.length) return [title, "no drive"];
    const km = ds.reduce((a, r) => a + r[3], 0);
    const mins = ds.reduce((a, r) => a + r[4], 0);
    const e = EFF_DAY[d];
    return [title, `${Math.round(km * 10) / 10} km · ${mins} min · ${e == null ? "< 1 km" : `${e.toFixed(1)} kWh/100 km`}`];
  };
  const showDayTip = (e: { pointerType: string; clientX: number; clientY: number }, d: string) => {
    if (e.pointerType !== "mouse" || !DESK || !ref.current) return;
    const b = ref.current.getBoundingClientRect();
    setTip({ x: e.clientX - b.left, y: e.clientY - b.top, lines: dayLines(d) });
  };
  const dayCell = (d: string) => {
    const outside = d < START_DATE || d > TODAY;
    const s = outside ? null : dayFill(d);
    const we = weekend(d);
    const lines = dayLines(d);
    return (
      <div
        key={d}
        title={!DESK && !outside ? lines.join(" · ") : undefined}
        onClick={() => {
          const last = DRIVES.reduce((acc, r, i) => (r[0] === d ? i : acc), -1);
          if (last >= 0) setSel(last);
        }}
        onPointerEnter={(e) => { if (!outside) showDayTip(e, d); }}
        onPointerMove={(e) => { if (!outside) showDayTip(e, d); }}
        onPointerLeave={() => { if (DESK) setTip(null); }}
        style={{ minWidth: 0, minHeight: DESK ? 0 : 44, height: DESK ? "100%" : undefined, borderRadius: 8, background: s ? s.bg : "transparent", color: s ? s.ink : theme.text.tertiary, border: s ? "none" : `1px ${has(d) ? "solid" : "dashed"} ${we && !outside ? weInk : theme.border.subtle}`, display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "3px 4px", boxSizing: "border-box", overflow: "hidden", cursor: has(d) ? "pointer" : "default" }}
      >
        <span style={{ fontSize: 13, lineHeight: "13px", fontWeight: we ? 700 : 500, color: we && !outside ? weInk : undefined, opacity: we || !DESK ? 1 : 0.62, alignSelf: "flex-start", flex: "none" }}>{Number(d.slice(8, 10))}</span>
        <span style={{ fontSize: 13, lineHeight: "13px", fontWeight: 800, textAlign: "right", alignSelf: "flex-end", marginTop: "auto", flex: "none" }}>{outside || !has(d) ? "" : total(d)}</span>
      </div>
    );
  };
  const dowHead = (prefix: string) => ["M", "T", "W", "T", "F", "S", "S"].map((lab, i) => (
    <div key={`${prefix}${i}`} style={{ ...head, fontWeight: i >= 5 ? 700 : 600, color: i >= 5 ? weInk : theme.text.tertiary }}>{lab}</div>
  ));
  const monthGrid = (a: string, b: string) => {
    const offset = (new Date(utc(a)).getUTCDay() + 6) % 7;
    const dates = eachDate(a, b);
    const rows = Math.max(5, Math.ceil((offset + dates.length) / 7));
    return (
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gridTemplateRows: DESK ? `auto repeat(${rows}, minmax(0, 1fr))` : undefined, gap: 3, height: DESK ? "100%" : undefined, minHeight: 0 }}>
        {dowHead("mh")}
        {Array.from({ length: offset }, (_, i) => <div key={`mb${i}`} />)}
        {dates.map((d) => dayCell(d))}
      </div>
    );
  };
  const maxGrid = (
    <div style={{ display: "flex", flexDirection: "column", gap: 6, height: DESK ? "100%" : undefined, minHeight: 0 }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: 3, flex: "none" }}>{dowHead("xh")}</div>
      {WEEKS.map((wk) => {
        const padN = (new Date(utc(wk.from)).getUTCDay() + 6) % 7;
        const ds = eachDate(wk.from, wk.to);
        return (
          <div key={wk.from} style={{ flex: 1, minHeight: DESK ? 0 : 52, display: "flex", flexDirection: "column", gap: 3 }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: theme.text.secondary, flex: "none" }}>{wk.label}</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: 3, flex: 1, minHeight: 0 }}>
              {Array.from({ length: padN }, (_, i) => <div key={`xp${wk.from}${i}`} />)}
              {ds.map((d) => dayCell(d))}
            </div>
          </div>
        );
      })}
    </div>
  );
  const olderM = rng === "month" && shift < cap ? shiftDates(rng, shift + 1) : null;
  const newerM = rng === "month" && shift > 0 ? shiftDates(rng, shift - 1) : null;
  const weekGrid = (
      <div ref={rng === "week" ? gridBox.ref : undefined} style={{ flex: DESK ? 1 : undefined, minHeight: DESK ? 0 : undefined, overflow: "hidden", display: DESK ? "flex" : undefined, flexDirection: DESK ? "column" : undefined }}>
      {w > 0 && (
        <div onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} style={{ display: "grid", gridTemplateColumns: `${labelW}px minmax(0, 1fr)`, gridTemplateRows: "auto minmax(0, 1fr)", columnGap: 3, rowGap: 3, touchAction: DESK ? "pan-x" : "pan-y", userSelect: "none", WebkitUserSelect: "none", width: w, height: DESK ? "100%" : undefined, minHeight: 0 }}>
          <div />
          <div style={grid7}>{["M", "T", "W", "T", "F", "S", "S"].map((d, i) => <div key={`w${i}`} style={{ ...head, fontWeight: 600 }}>{d}</div>)}</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 3, minHeight: 0, height: DESK ? "100%" : undefined }}>
            <div style={{ height: DATE_H, flex: "none" }} />
            <div style={{ ...head, height: TOT_H, lineHeight: `${TOT_H}px`, textAlign: "right", paddingRight: 4, fontWeight: 700, color: theme.text.secondary, flex: "none" }}>{mode === "eff" ? "day" : mode === "min" ? "min" : mode}</div>
            {sep(-3)}
            <div style={{ flex: DESK ? 1 : undefined, minHeight: DESK ? 0 : undefined, display: DESK ? "flex" : undefined, flexDirection: DESK ? "column" : undefined, paddingBottom: DESK ? 12 : 0 }}>
              <div style={DESK ? { ...hourGrid, flex: 1 } : { position: "relative", height: colHPhone }}>
                {hours.map((h, k) => <div key={`h${h}`} style={DESK ? { ...head, display: "flex", alignItems: "flex-start", justifyContent: "flex-end", paddingRight: 4, lineHeight: "14px" } : { ...head, position: "absolute", right: 4, top: k * step, lineHeight: "14px" }}>{pad(h)}</div>)}
              </div>
            </div>
          </div>
          <div style={{ position: "relative", overflow: "hidden", minWidth: 0, minHeight: 0, height: DESK ? "100%" : undefined }}>
            <div style={{ position: "relative", transform: `translate3d(${dx}px,0,0)`, transition: anim ? ease : "none", willChange: "transform", height: DESK ? "100%" : undefined }}>
              {[wi - 1, wi, wi + 1].filter((i) => i >= 0 && i < nWeeks).map((wkI) => {
                const ds = datesFor(wkI);
                return (
                  <div key={wkI} aria-hidden={wkI !== wi ? true : undefined} style={wkI === wi ? { display: "flex", flexDirection: "column", gap: 3, height: DESK ? "100%" : undefined, minHeight: 0 } : { position: "absolute", top: 0, left: wkI < wi ? -slideW : slideW, width: slideW - 3, display: "flex", flexDirection: "column", gap: 3, height: DESK ? "100%" : undefined }}>
                    <div style={{ ...grid7, flex: "none" }}>
                      {ds.map((d) => (
                        <div key={`d${d}`} style={{ ...head, fontSize: 14, fontWeight: 800, color: weekend(d) ? "#FFFFFF" : theme.text.primary, background: weekend(d) ? "#6C3FA0" : theme.bg.base, opacity: has(d) ? 1 : 0.35, borderRadius: 6, height: DATE_H, lineHeight: `${DATE_H}px` }}>{Number(d.slice(8, 10))}</div>
                      ))}
                    </div>
                    <div style={{ ...grid7, flex: "none" }}>
                      {ds.map((d) => (
                        <div key={`t${d}`} style={{ ...head, fontWeight: 700, color: has(d) ? theme.text.primary : theme.text.tertiary, background: theme.bg.base, border: `1.5px ${has(d) ? "solid" : "dashed"} ${weekend(d) ? "#6C3FA0" : theme.border.strong}`, borderRadius: 999, height: TOT_H, lineHeight: `${TOT_H - 3}px`, boxSizing: "border-box", minWidth: 0 }}>{total(d)}</div>
                      ))}
                    </div>
                    {sep(0)}
                    <div style={{ flex: DESK ? 1 : undefined, minHeight: 0, display: DESK ? "flex" : undefined, flexDirection: "column", paddingBottom: DESK ? 12 : 0 }}>
                      <div style={{ ...grid7, flex: DESK ? 1 : undefined, minHeight: 0, height: DESK ? "100%" : undefined }}>{cells(ds)}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
      </div>
  );
  return (
    <div ref={ref} style={{ display: "flex", flexDirection: "column", gap: DESK ? 8 : 12, minWidth: 0, maxWidth: DESK ? "none" : 760, height: DESK ? "100%" : undefined, minHeight: 0, overflow: DESK ? "hidden" : undefined, position: "relative" }}>
      {DESK ? (
        shared ? null : (
          <HeadRow title="Driving Heatmap">
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10, justifyContent: "flex-end" }}>{heatPills}{rngPills}</div>
          </HeadRow>
        )
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8, flex: "none" }}>{heatPills}{rngPills}</div>
      )}
      {!(DESK && shared) && <div style={{ textAlign: "center", fontSize: DESK ? 15 : 16, fontWeight: 700, color: theme.text.primary, flex: "none" }}>{periodLabel}</div>}
      {!DESK && (
      <div aria-live="polite" style={{ minHeight: 40, display: "flex", flexWrap: "wrap", alignItems: "center", gap: "2px 10px", fontSize: 14, color: theme.text.secondary, flex: "none" }}>
        {curR && <span style={{ width: 14, height: 14, borderRadius: 4, background: blockStyle(curR).bg, display: "inline-block", flexShrink: 0 }} />}
        {curR && <span style={{ fontWeight: 800, color: theme.text.primary }}>{curText(curR)[0]}</span>}
        {curR && <span>{curText(curR)[1]}</span>}
      </div>
      )}
      {rng === "week" ? weekGrid : (
        <div
          ref={gridBox.ref}
          onPointerDown={rngSlide.onPointerDown}
          onPointerMove={rngSlide.onPointerMove}
          onPointerUp={rngSlide.onPointerUp}
          onPointerCancel={rngSlide.onPointerCancel}
          style={{ flex: DESK ? 1 : undefined, minHeight: DESK ? 0 : undefined, position: "relative", ...rngSlide.boxStyle }}
        >
          {rng === "month" ? (
            DESK && w > 0 ? (
              <SlideTrack pageable={pageable} slide={rngSlide} older={olderM} current={[from, to]} newer={newerM}>
                {(f, t) => monthGrid(f, t)}
              </SlideTrack>
            ) : monthGrid(from, to)
          ) : maxGrid}
        </div>
      )}
      {!DESK && (
      <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 14px", alignItems: "center", fontSize: 13, color: theme.text.secondary, flex: "none" }}>
        {(mode === "eff" ? EFF_LEVELS : mode === "km" ? KM_LEVELS : TOD_BINS).map((b) => (
          <span key={b.label} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <span style={{ width: 14, height: 14, borderRadius: 4, background: dark ? b.bgD : b.bg, display: "inline-block" }} />
            {b.label}
          </span>
        ))}
      </div>
      )}
      {DESK && tip && <HoverTip x={tip.x} y={tip.y} boxW={w} boxH={panelH || 400} lines={tip.lines} />}
    </div>
  );
}

function SpeedBands({ range, compact = false }: { range?: ChartRange; compact?: boolean } = {}) {
  const theme = useGrokTheme();
  const dark = isDarkTheme(theme);
  const own = useChartRange();
  const { rng, setRng, shift, cap, go: pageGo, pageable } = range ?? own;
  const shared = !!range;
  const { ref } = useWidth();
  const slide = useChartSlide(pageable, pageGo, shift < cap, shift > 0, ref);
  const rows = speedFor(rng, shift);
  const max = Math.max(1, ...rows.map((s) => s.eff ?? 0));
  const pills = <RangePills v={rng} set={setRng} shift={shift} cap={cap} onShift={slide.commit} />;
  const body = (
        <div ref={ref} onPointerDown={slide.onPointerDown} onPointerMove={slide.onPointerMove} onPointerUp={slide.onPointerUp} onPointerCancel={slide.onPointerCancel} style={{ display: "flex", flexDirection: "column", justifyContent: DESK ? "space-between" : undefined, gap: DESK ? (compact ? 6 : 8) : 12, minWidth: 0, flex: DESK ? 1 : undefined, minHeight: DESK ? 0 : undefined, ...slide.boxStyle }}>
        {rows.map((s) => {
          const col = effColor(s.eff);
          const pct = s.eff === null ? 0 : (s.eff / max) * 100;
          return DESK && compact ? (
            <div key={s.band} style={{ display: "flex", flexDirection: "column", justifyContent: "center", gap: 2, flex: "1 1 0", minHeight: 0, minWidth: 0 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flex: 1, minHeight: 24, minWidth: 0 }}>
                <div style={{ flex: 1, minWidth: 0, height: "100%", maxHeight: 36, borderRadius: 8, background: theme.bg.subtle, position: "relative", overflow: "hidden" }}>
                  {s.eff !== null && <div style={{ width: `${pct}%`, height: "100%", background: col.bg, borderRadius: 8 }} />}
                  <span style={{ position: "absolute", left: 10, top: 0, bottom: 0, display: "flex", alignItems: "center", fontSize: 13, fontWeight: 700, color: s.eff === null ? theme.text.secondary : col.ink, pointerEvents: "none", whiteSpace: "nowrap" }}>{`${s.band.replace("-", "–")} km/h`}</span>
                </div>
                <span style={{ flex: "none", fontSize: 15, fontWeight: 700, color: theme.text.primary, whiteSpace: "nowrap" }}>{s.eff === null ? "–" : s.eff}</span>
              </div>
              <span style={{ fontSize: 13, color: theme.text.tertiary, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{`${s.km}% km · ${s.time}% min`}</span>
            </div>
          ) : DESK ? (
            <div key={s.band} style={{ display: "flex", alignItems: "center", gap: 10, flex: "1 1 0", minHeight: 28, minWidth: 0 }}>
              <div style={{ flex: 1, minWidth: 0, height: "100%", maxHeight: 40, borderRadius: 8, background: theme.bg.subtle, position: "relative", overflow: "hidden" }}>
                {s.eff !== null && <div style={{ width: `${pct}%`, height: "100%", background: col.bg, borderRadius: 8 }} />}
                <span style={{ position: "absolute", left: 10, top: 0, bottom: 0, display: "flex", alignItems: "center", fontSize: 13, fontWeight: 700, color: s.eff === null ? theme.text.secondary : col.ink, pointerEvents: "none", whiteSpace: "nowrap" }}>{`${s.band.replace("-", "–")} km/h`}</span>
              </div>
              <span style={{ flex: "none", whiteSpace: "nowrap", display: "flex", alignItems: "baseline", gap: 5 }}>
                <span style={{ fontSize: 15, fontWeight: 700, color: theme.text.primary }}>{s.eff === null ? "–" : s.eff}</span>
                <span style={{ fontSize: 13, color: theme.text.tertiary }}>kWh/100 km</span>
              </span>
              <span style={{ minWidth: 132, fontSize: 13, color: theme.text.tertiary, flex: "none", whiteSpace: "nowrap" }}>{`${s.km}% km · ${s.time}% min`}</span>
            </div>
          ) : (
            <div key={s.band} style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", fontSize: 14 }}>
                <span style={{ fontWeight: 700, color: theme.text.primary }}>{`${s.band.replace("-", "–")} km/h`}</span>
                <span style={{ color: theme.text.tertiary, fontSize: 13 }}>{`${s.km}% of km · ${s.time}% of time`}</span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <div style={{ flex: 1, height: 22, borderRadius: 6, background: theme.bg.subtle, overflow: "hidden", minWidth: 0 }}>
                  {s.eff !== null && <div style={{ width: `${pct}%`, height: "100%", background: col.bg, borderRadius: 6 }} />}
                </div>
                <span style={{ width: 52, textAlign: "right", fontSize: 15, fontWeight: 700, color: theme.text.primary, flexShrink: 0 }}>{s.eff === null ? "–" : s.eff}</span>
              </div>
            </div>
          );
        })}
        {!DESK && <div style={{ fontSize: 13, color: theme.text.tertiary }}>kWh/100 km</div>}
        </div>
  );
  if (DESK) {
    const legend = compact && shared ? (
      <div style={{ flex: "none", display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px 14px", minHeight: 28, fontSize: 13, color: theme.text.tertiary }}>
        {EFF_LEVELS.map((b, i) => (
          <span key={b.label} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <span style={{ width: 14, height: 14, borderRadius: 4, background: dark ? b.bgD : b.bg, display: "inline-block" }} />
            {i === 0 ? "better" : i === 1 ? "avg" : "higher"}
          </span>
        ))}
      </div>
    ) : null;
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 8, minWidth: 0, height: "100%", minHeight: 0, overflow: "hidden" }}>
        {!shared && <HeadRow title="Efficiency by speed">{pills}</HeadRow>}
        {legend}
        {body}
      </div>
    );
  }
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, minWidth: 0 }}>
      {pills}
      {body}
    </div>
  );
}

const MON3: Record<string, number> = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };
function tripAt(t: Trip): number {
  const m = t.when.match(/(\d{1,2}) ([A-Za-z]{3}) · (\d{2}):(\d{2})/);
  if (!m) return 0;
  return Date.UTC(2026, MON3[m[2] ?? ""] ?? 0, Number(m[1]), Number(m[3]), Number(m[4]));
}
function allTrips(): Trip[] {
  const m = new Map<string, Trip>();
  for (const t of [...TRIPS_RECENT, ...TRIPS_LONGEST, ...WEEKS.flatMap((w) => w.trips)]) m.set(t.when, t);
  return [...m.values()];
}
function TripList() {
  const theme = useGrokTheme();
  const [mode, setMode] = useState<"recent" | "distance" | "time" | "efficient">("recent");
  const trips = (() => {
    const all = allTrips();
    if (mode === "distance") return [...all].sort((a, b) => b.km - a.km || tripAt(b) - tripAt(a)).slice(0, 10);
    if (mode === "time") return [...all].sort((a, b) => b.min - a.min || tripAt(b) - tripAt(a)).slice(0, 10);
    if (mode === "efficient") return [...all].sort((a, b) => a.eff - b.eff || b.km - a.km).slice(0, 10);
    return [...all].sort((a, b) => tripAt(b) - tripAt(a)).slice(0, 10);
  })();
  const pills = (
        <Pills<"recent" | "distance" | "time" | "efficient">
          options={[{ value: "recent", label: "Recent" }, { value: "distance", label: "Distance" }, { value: "time", label: "Time" }, { value: "efficient", label: "Efficient" }]}
          value={mode}
          onChange={setMode}
        />
  );
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: DESK ? 8 : 12, minWidth: 0, height: DESK ? "100%" : undefined, minHeight: DESK ? 0 : undefined, overflow: DESK ? "hidden" : undefined }}>
      {DESK ? (
        <HeadRow title="Top 10 Trips">{pills}</HeadRow>
      ) : (
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, flex: "none" }}>
        {pills}
      </div>
      )}
      <div style={{ display: "flex", flexDirection: "column", flex: DESK ? 1 : undefined, minHeight: 0, overflow: DESK ? "hidden" : undefined }}>
        {trips.map((t, i) => {
          const col = effColor(t.eff);
          return (
            <div key={`${t.when}${i}`} style={{ display: "flex", alignItems: "center", gap: DESK ? 8 : 12, padding: DESK ? "5px 0" : "10px 0", borderTop: i === 0 ? "none" : `1px solid ${theme.border.subtle}`, minWidth: 0, flex: DESK ? "1 1 0" : undefined, minHeight: DESK ? 0 : undefined }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 600, color: theme.text.primary, lineHeight: DESK ? "18px" : undefined }}>{t.when}</div>
                <div style={{ fontSize: 13, color: theme.text.tertiary, marginTop: DESK ? 0 : 2, lineHeight: DESK ? "16px" : undefined }}>{`${Math.round(t.min)} min · avg ${Math.round(t.avg)} · max ${Math.round(t.max)} km/h`}</div>
              </div>
              <div style={{ fontSize: DESK ? 15 : 17, fontWeight: 700, color: theme.text.primary, flexShrink: 0 }}>{`${t.km} km`}</div>
              <div style={{ flexShrink: 0, minWidth: DESK ? 0 : 52, textAlign: "center", padding: DESK ? "2px 7px" : "4px 8px", borderRadius: 8, background: col.bg, color: col.ink, fontSize: 14, fontWeight: 700 }}>{t.eff}</div>
              {DESK && <span style={{ fontSize: 13, color: theme.text.tertiary, flexShrink: 0, whiteSpace: "nowrap" }}>kWh/100 km</span>}
            </div>
          );
        })}
      </div>
      {!DESK && <div style={{ fontSize: 13, color: theme.text.tertiary, flex: "none" }}>Coloured chip: kWh/100 km</div>}
    </div>
  );
}

function weekStats(w: Week): Stat[] {
  const t = w.tyre;
  const tv = t ? [t[1], t[2], t[3], t[4]] : [];
  return [
    { label: "Top speed", value: `${n1(w.topKmh)} km/h`, note: w.topAt ?? "" },
    { label: "Harsh events", value: `${w.harshAcc} / ${w.harshBrk}`, note: `accel / brake in ${w.kmInt} km` },
    { label: "Trips", value: `${w.drives}`, note: `${n1(w.driveH)} h · ${w.drives ? Math.round((w.kmInt / w.drives) * 10) / 10 : "–"} km avg` },
    { label: "Regen share", value: `${n1(w.regenPct)}%`, note: `${n1(w.regenKwh)} kWh recovered` },
    { label: "Real full range", value: w.rangeKm == null ? "–" : `${w.rangeKm} km`, note: "vs 520 km WLTP" },
    { label: "Tyres", value: tv.length ? (Math.min(...tv) === Math.max(...tv) ? `${tv[0]!.toFixed(2)} bar` : `${Math.min(...tv).toFixed(2)}–${Math.max(...tv).toFixed(2)} bar`) : "–", note: t ? `cold ${Number(t[0].slice(8, 10))} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(t[0].slice(5, 7)) - 1]}` : "" },
    { label: "Charging", value: `${w.charges}`, note: `${w.kwhBilled} kWh${w.sites.length ? " · " + w.sites.join(" · ") : ""}` },
    { label: "Odometer", value: `${n1(w.odo)} km`, note: `end of ${w.label}` },
  ];
}
function periodStats(r: Rng): Stat[] {
  const st = (l: string) => STATS.find((x) => x.label === l);
  const rest = ["Peak power", "0–50 km/h", "Battery temp", "Sleep drain", "Charge efficiency", "Gear time", "Night wake-ups", "Doors opened"]
    .map((l) => st(l)).filter((x): x is Stat => !!x);
  const p = periodOf(r);
  return [
    { label: "Top speed", value: `${n1(p.topKmh)} km/h`, note: p.topAt ?? p.label },
    { label: "Harsh accel / brake", value: `${p.harshAcc} / ${p.harshBrk}`, note: `in ${p.kmInt} km` },
    { label: "Trips", value: `${p.drives}`, note: `${n1(p.driveH)} h · ${p.drives ? r1(p.kmInt / p.drives) : "–"} km avg` },
    { label: "Regen share", value: `${n1(p.regenPct)}%`, note: `${n1(p.regenKwh)} kWh recovered` },
    { label: "Real full range", value: p.rangeKm == null ? "–" : `${p.rangeKm} km`, note: "vs 520 km WLTP" },
    { label: "Charges", value: `${p.charges}`, note: `${p.kwhBilled} kWh${p.sites.length ? " · " + p.sites.join(" · ") : ""}` },
    ...rest,
  ];
}
function StatTiles() {
  const theme = useGrokTheme();
  const [rng, setRng] = useState<Rng>("week");
  const items = DESK ? periodStats(rng) : null;
  const w = LAST_WK;
  const st = (l: string) => STATS.find((x) => x.label === l);
  const tl = (l: string) => TILES.find((x) => x.label === l);
  const kwhAll = Math.round(WEEKS.reduce((a, x) => a + x.kwhBilled, 0));
  const ws = w ? weekStats(w) : [];
  const wv = (l: string) => ws.find((x) => x.label === l)?.value ?? "–";
  const pairs: { label: string; wk: string; all: string }[] = w ? [
    { label: "Top speed", wk: wv("Top speed"), all: st("Top speed")?.value ?? "–" },
    { label: "Harsh accel / brake", wk: wv("Harsh events"), all: st("Harsh events")?.value ?? "–" },
    { label: "Trips", wk: wv("Trips"), all: st("Trips")?.value ?? "–" },
    { label: "Regen share", wk: wv("Regen share"), all: tl("Regen share")?.value ?? "–" },
    { label: "Real full range", wk: wv("Real full range"), all: tl("Real full range")?.value ?? "–" },
    { label: "Charges", wk: `${w.charges} · ${Math.round(w.kwhBilled)} kWh`, all: `${DATA.CHARGES.length} · ${kwhAll} kWh` },
  ] : [];
  const covered = new Set(["Top speed", "Harsh events", "Trips", "Tyres"]);
  const rest = STATS.filter((x) => !covered.has(x.label));
  const head = { fontSize: 13, fontWeight: 600, color: theme.text.tertiary } as const;
  if (DESK && items) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 8, minWidth: 0 }}>
        <HeadRow title="Driving and car stats"><RangePills v={rng} set={setRng} /></HeadRow>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 160px), 1fr))", gap: 8 }}>
          {items.map((s, i) => {
            const color = s.flag ? "#F2994A" : ACCENTS[i % ACCENTS.length] ?? "#2F80ED";
            return (
              <div key={s.label} style={{ borderRadius: 14, padding: "8px 10px 9px", background: color + "14", border: `2px solid ${color}`, display: "flex", flexDirection: "column", gap: 3, minWidth: 0, boxSizing: "border-box" }}>
                <span style={{ fontSize: 13, fontWeight: 600, color: theme.text.secondary }}>{s.label}</span>
                <span style={{ fontSize: 18, fontWeight: 700, color: theme.text.primary, lineHeight: "22px" }}>{s.value}</span>
                <span style={{ fontSize: 13, color: theme.text.tertiary, lineHeight: "17px" }}>{s.note}</span>
                {s.flag && <span style={{ alignSelf: "flex-start", marginTop: 4, fontSize: 13, fontWeight: 700, padding: "2px 8px", borderRadius: 999, background: "#F2994A", color: "#1F2933" }}>{s.flag}</span>}
              </div>
            );
          })}
        </div>
      </div>
    );
  }
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: DESK ? 8 : 10, minWidth: 0 }}>
      {pairs.length > 0 && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 160px), 1fr))", gap: 10 }}>
          {pairs.map((p, i) => {
            const color = ACCENTS[i % ACCENTS.length] ?? "#2F80ED";
            return (
              <div key={p.label} style={{ borderRadius: 14, padding: "10px 12px", background: color + "14", border: `2px solid ${color}`, display: "flex", flexDirection: "column", gap: 4, minWidth: 0, boxSizing: "border-box" }}>
                <span style={{ fontSize: 13, fontWeight: 600, color: theme.text.secondary }}>{p.label}</span>
                <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", gap: 8 }}>
                  <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
                    <span style={{ fontSize: 18, fontWeight: 700, color: theme.text.primary, lineHeight: "22px" }}>{p.wk}</span>
                    <span style={head}>{w!.label}</span>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
                    <span style={{ fontSize: 18, fontWeight: 700, color: theme.text.secondary, lineHeight: "22px" }}>{p.all}</span>
                    <span style={head}>overall</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 160px), 1fr))", gap: 10 }}>
        {rest.map((s, i) => {
          const color = s.flag ? "#F2994A" : ACCENTS[(i + pairs.length) % ACCENTS.length] ?? "#2F80ED";
          return (
            <div key={s.label} style={{ borderRadius: 14, padding: "10px 12px", background: color + "14", border: `2px solid ${color}`, display: "flex", flexDirection: "column", gap: 3, minWidth: 0, boxSizing: "border-box" }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: theme.text.secondary }}>{s.label}</span>
              <span style={{ fontSize: 20, fontWeight: 700, color: theme.text.primary, lineHeight: "24px" }}>{s.value}</span>
              <span style={{ fontSize: 13, color: theme.text.tertiary, lineHeight: "17px" }}>{s.note}</span>
              {s.flag && <span style={{ alignSelf: "flex-start", marginTop: 4, fontSize: 13, fontWeight: 700, padding: "2px 8px", borderRadius: 999, background: "#F2994A", color: "#1F2933" }}>{s.flag}</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// compact card: Last week = the week's highlights; Overall = trends (best/worst week, speed band, charging, tyres, health)
function NoteCard() {
  const items = TRENDS.map((n, i) => ({ label: n.label, value: n.value, note: n.note, color: ACCENTS[i % ACCENTS.length] ?? "#2F80ED" }));
  return items.length ? <MetricTiles items={items} cols={DESK ? 4 : undefined} /> : null;
}
function InsightsBlock() {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: DESK ? 10 : 14, minWidth: 0, height: DESK ? "100%" : undefined, minHeight: 0 }}>
      <div style={{ flex: "none" }}><NoteCard /></div>
      {<div style={{ flex: DESK ? 1 : undefined, minHeight: 0, overflowY: DESK ? "auto" : undefined, overflowX: "hidden" }}><InsightChips /></div>}
    </div>
  );
}
function InsightChips() {
  const theme = useGrokTheme();
  return (
    <div style={{ display: "grid", gridTemplateColumns: DESK ? "repeat(3, minmax(0, 1fr))" : "repeat(auto-fill, minmax(min(100%, 260px), 1fr))", gap: DESK ? 6 : 8, minHeight: 0, alignContent: "start" }}>
      {INSIGHTS.map((t, i) => {
        const color = ACCENTS[i % ACCENTS.length] ?? "#2F80ED";
        return (
          <div key={i} style={{ display: "flex", gap: DESK ? 8 : 10, alignItems: "flex-start", padding: DESK ? "7px 8px" : "10px 12px", borderRadius: 12, background: color + "12", minWidth: 0, minHeight: 0 }}>
            <span style={{ width: 10, height: 10, borderRadius: 5, background: color, flexShrink: 0, marginTop: 4 }} />
            <span style={{ fontSize: DESK ? 13 : 14, lineHeight: DESK ? "17px" : "20px", color: theme.text.primary }}>{t}</span>
          </div>
        );
      })}
    </div>
  );
}

// ---- Added 22 Nov: from xpeng.rests / rest_summary / tyres_daily_bar / driving_style / weekday_weekend ----
// [MM-DD, start SGT, minutes, kWh (pack V x I), S$ at 0.58, avg kW]; rule: >= 10 min parked & awake, median draw >= 0.45 kW (likely aircon)
// xpeng.tyres_cold, bar: [moved off SGT, FL, FR, RL, RR]; cold = per tyre the first fresh TPMS value after moving off following >= 3 h asleep
// xpeng.tyres_hot_latest: p90 while driving on the latest day (warm)
// L03 manual / B-pillar placard: 260 kPa cold, front & rear (no to half load); green >= 2.6 cold (placard), amber 2.5–2.59, red < 2.5
const TYRE_PLACARD = 2.6, TYRE_OK = 2.6, TYRE_RED = 2.5;
// per trip >= 2 km: [accelerator p95 %, hardest braking p99 m/s², km, harsh events in the trip]
const HARSH_COLORS = ["", "#F2994A", "#E0453A"];
// per trip, same order as STYLE_TRIPS: [peak pedal % (1 Hz max while moving), start "MM-DD HH:MM" SGT]
const styleT = (): [number, number, number, number, number, string][] => STYLE_TRIPS.map((t, i) => [t[0], t[1], t[2], t[3], STYLE_PEAK[i]?.[0] ?? 0, STYLE_PEAK[i]?.[1] ?? "01-01 00:00"]);
const STYLE_T = styleT();
const tripR = (km: number) => 3.5 + Math.min(1, Math.max(0, (km - 2) / 33)) * 3;
function peakIso(s: string): string {
  return `${TODAY.slice(0, 4)}-${s.slice(0, 2)}-${s.slice(3, 5)}`;
}
function peakUtc(s: string): number {
  return utc(peakIso(s)) + (Number(s.slice(6, 8)) * 60 + Number(s.slice(9, 11))) * 60000;
}

function MetricTiles({ items, cols }: { items: { label: string; value: string; note?: string; color: string; delta?: TileV["delta"] }[]; cols?: number }) {
  const theme = useGrokTheme();
  return (
    <div style={{ display: "grid", gridTemplateColumns: cols ? `repeat(${cols}, minmax(0, 1fr))` : "repeat(auto-fill, minmax(min(100%, 150px), 1fr))", gap: DESK ? 8 : 10 }}>
      {items.map((t) => (
        <div key={t.label} style={{ borderRadius: 14, padding: DESK ? "6px 8px" : "10px 12px", background: t.color + "14", border: `2px solid ${t.color}`, display: "flex", flexDirection: "column", gap: 2, minWidth: 0, boxSizing: "border-box" }}>
          <span style={{ fontSize: 13, fontWeight: 600, color: theme.text.secondary }}>{t.label}</span>
          <span style={{ display: "flex", alignItems: "baseline", gap: 6, flexWrap: "wrap" }}>
            <span style={{ fontSize: DESK ? 17 : 22, fontWeight: 700, color: theme.text.primary, lineHeight: DESK ? "21px" : "26px" }}>{t.value}</span>
            <Delta d={t.delta} />
          </span>
          {t.note && <span style={{ fontSize: 13, color: theme.text.tertiary, lineHeight: "16px" }}>{t.note}</span>}
        </div>
      ))}
    </div>
  );
}

const DOW3 = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
function RestPanel() {
  const theme = useGrokTheme();
  const dark = isDarkTheme(theme);
  const [rng, setRng] = useState<Rng>("week");
  const [mode, setMode] = useState<"latest" | "longest" | "all">("latest");
  const sum = rng === "max" ? REST_SUM : periodOf(rng).rests;
  const rows = DESK
    ? (mode === "longest"
      ? [...RESTS].sort((a, b) => b[2] - a[2] || b[0].localeCompare(a[0])).slice(0, 10)
      : [...RESTS].reverse().slice(0, 10))
    : [...RESTS].reverse().slice(0, mode === "all" ? RESTS.length : 8);
  const maxMin = Math.max(...RESTS.map((r) => r[2]));
  const bar = dark ? "#4FC3F7" : "#0288D1";
  const nums = [
    { label: "Rests", value: `${sum.rests}`, note: "≥ 10 min, likely aircon", color: "#00A3B4" },
    { label: "Time", value: `${sum.hours} h`, note: "parked & awake", color: "#2F80ED" },
    { label: "Energy", value: `${sum.kwh} kWh`, note: "from the pack", color: "#27AE60" },
    { label: "Cost", value: `S$${sum.sgd.toFixed(2)}`, note: "at S$0.58/kWh", color: "#EB5757" },
    { label: "Avg draw", value: `${sum.avgKw ?? "–"} kW`, note: "standby ≈ 0.2–0.3 kW", color: "#9B51E0" },
  ];
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: DESK ? 8 : 14, minWidth: 0, height: DESK ? "100%" : undefined, minHeight: DESK ? 0 : undefined, overflow: DESK ? "hidden" : undefined }}>
      <div style={{ flex: "none", display: "flex", flexDirection: "column", gap: DESK ? 8 : 10, minWidth: 0 }}>
        {DESK && <HeadRow title="Resting with aircon"><RangePills v={rng} set={setRng} /></HeadRow>}
        {!DESK && <RangePills v={rng} set={setRng} />}
        <MetricTiles cols={DESK ? 5 : undefined} items={nums} />
      </div>
      <div style={{ flex: "none", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, minWidth: 0, paddingTop: DESK ? 4 : 0, borderTop: DESK ? `1px solid ${theme.border.subtle}` : undefined }}>
        {DESK
          ? <Pills<"latest" | "longest"> options={[{ value: "latest", label: "Latest 10" }, { value: "longest", label: "Longest 10" }]} value={mode === "longest" ? "longest" : "latest"} onChange={(v: "latest" | "longest") => setMode(v)} />
          : <Pills<"latest" | "all"> options={[{ value: "latest", label: "Latest 8" }, { value: "all", label: `All ${RESTS.length}` }]} value={mode === "all" ? "all" : "latest"} onChange={(v: "latest" | "all") => setMode(v)} />}
      </div>
      <div style={{ display: "flex", flexDirection: "column", minWidth: 0, flex: DESK ? 1 : undefined, minHeight: 0, overflow: DESK ? "hidden" : undefined }}>
        {rows.map((r, i) => {
          const dow = DOW3[new Date(utc(`2026-${r[0]}`)).getUTCDay()] ?? "";
          return (
            <div key={`${r[0]}${r[1]}`} style={{ display: "flex", flexDirection: "column", gap: DESK ? 2 : 4, padding: DESK ? "4px 0" : "9px 0", borderTop: i === 0 ? "none" : `1px solid ${theme.border.subtle}`, minWidth: 0, flex: DESK ? "1 1 0" : undefined, minHeight: DESK ? 0 : undefined, justifyContent: DESK ? "center" : undefined }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8, flexWrap: DESK ? "nowrap" : "wrap" }}>
                <span style={{ fontSize: DESK ? 14 : 15, fontWeight: 700, color: theme.text.primary, whiteSpace: DESK ? "nowrap" : undefined }}>{`${dow} ${Number(r[0].slice(3))} Nov · ${r[1]}`}</span>
                <span style={{ fontSize: 13, color: theme.text.secondary, whiteSpace: DESK ? "nowrap" : undefined }}>{`${r[3].toFixed(2)} kWh · S$${r[4].toFixed(2)} · ${r[5]} kW`}</span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                <div style={{ flex: 1, height: DESK ? 8 : 10, borderRadius: 5, background: theme.bg.subtle, minWidth: 0 }}>
                  <div style={{ width: `${(r[2] / maxMin) * 100}%`, height: "100%", borderRadius: 5, background: bar }} />
                </div>
                <span style={{ fontSize: 14, fontWeight: 700, color: theme.text.primary, width: 56, textAlign: "right", flexShrink: 0 }}>{`${r[2]} min`}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function tyreState(v: number, dark: boolean): { warn: boolean; color: string } {
  if (v < TYRE_RED) return { warn: true, color: dark ? "#FF6B5E" : "#D93025" };
  if (v < TYRE_OK) return { warn: true, color: dark ? "#F5C542" : "#B7791F" };
  return { warn: false, color: dark ? "#4ADE80" : "#1E9E50" };
}
const TYRE_POS: { k: string; a: string; b: string; i: 1 | 2 | 3 | 4; left: boolean; row: 1 | 2; x: number; y: number }[] = [
  { k: "FL", a: "Front", b: "Left", i: 1, left: true, row: 1, x: 9, y: 50 },
  { k: "FR", a: "Front", b: "Right", i: 2, left: false, row: 1, x: 101, y: 50 },
  { k: "RL", a: "Rear", b: "Left", i: 3, left: true, row: 2, x: 9, y: 166 },
  { k: "RR", a: "Rear", b: "Right", i: 4, left: false, row: 2, x: 101, y: 166 },
];
function TyreSpark({ vals, color, start, end }: { vals: number[]; color: string; start: string; end: string }) {
  const theme = useGrokTheme();
  const W = 108, H = 46, L = 2, R = 2, T = 3, B = 16;
  const pw = W - L - R, ph = H - T - B;
  const vmin = Math.min(...vals, TYRE_RED);
  const vmax = Math.max(...vals, TYRE_OK);
  const pad = Math.max(0.06, (vmax - vmin) * 0.4);
  const lo = vmin - pad, hi = vmax + pad;
  const n = vals.length;
  const x = (i: number) => L + (n <= 1 ? pw / 2 : (i / (n - 1)) * pw);
  const y = (v: number) => T + ph - ((v - lo) / Math.max(0.01, hi - lo)) * ph;
  const d = vals.map((v, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const lab = (t: string) => `${Number(t.slice(8, 10))} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(t.slice(5, 7)) - 1] ?? ""}`;
  const yOk = y(TYRE_OK);
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ display: "block", flex: "none" }} aria-hidden>
      <line x1={L} x2={W - R} y1={yOk} y2={yOk} stroke={theme.border.default} strokeDasharray="3 3" />
      {d && <path d={d} fill="none" stroke={color} strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round" />}
      {vals.map((v, i) => <circle key={i} cx={x(i)} cy={y(v)} r={1.8} fill={color} />)}
      <text x={L} y={H - 2} fontSize={13} fill={theme.text.tertiary}>{lab(start)}</text>
      <text x={W - R} y={H - 2} textAnchor="end" fontSize={13} fill={theme.text.tertiary}>{lab(end)}</text>
    </svg>
  );
}
function TyrePanel() {
  const theme = useGrokTheme();
  const dark = isDarkTheme(theme);
  const first = TYRE_COLD[0], last = TYRE_COLD[TYRE_COLD.length - 1];
  const MONS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const when = (t: string) => `${Number(t.slice(8, 10))} ${MONS[Number(t.slice(5, 7)) - 1] ?? ""}`;
  const val = (r: typeof first, i: 1 | 2 | 3 | 4) => (r ? r[i] : 0);
  const ok = tyreState(9, dark).color, amber = tyreState(TYRE_OK - 0.05, dark).color, red = tyreState(0, dark).color;
  const { ref, w, h } = useWidth();
  // car image (870x1596, user's SVG rasterised 3x) at ~48% of the panel; wheel boxes in % of the image (SVG viewBox 290x532)
  const carWByW = DESK ? Math.min(NARROW ? 160 : 180, Math.round((w || 480) * (NARROW ? 0.26 : 0.32))) : Math.round((w || 360) * 0.48);
  const carHByW = Math.round(carWByW * 1596 / 870);
  const carHMax = DESK && h > 100 ? Math.max(180, h - 80) : carHByW;
  const carH = Math.min(carHByW, carHMax);
  const carW = Math.round(carH * 870 / 1596);
  const side = ((w || 360) - carW - 8) / 2;
  const numFs = Math.max(22, Math.min(34, Math.floor(side / 3.1)));
  const WHEEL: Record<string, { l: number; t: number }> = { FL: { l: 16.2, t: 15.8 }, FR: { l: 71.7, t: 15.8 }, RL: { l: 16.9, t: 67.7 }, RR: { l: 71.0, t: 67.7 } };
  const legend = (
      <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 14px", alignItems: "center", justifyContent: "center", fontSize: 13, color: theme.text.secondary, flex: "none" }}>
        {[{ c: ok, l: `≥ ${TYRE_OK} OK` }, { c: amber, l: `${TYRE_RED}–${(TYRE_OK - 0.01).toFixed(2)} top up` }, { c: red, l: `< ${TYRE_RED} low` }].map((x) => (
          <span key={x.l} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <span style={{ width: 10, height: 10, borderRadius: 5, background: x.c, display: "inline-block" }} />
            {x.l}
          </span>
        ))}
        {!DESK && <span style={{ color: theme.text.tertiary }}>{`placard ${TYRE_PLACARD} cold · warm ${TYRE_HOT.lo}–${TYRE_HOT.hi} (${when(TYRE_HOT.date)})`}</span>}
      </div>
  );
  return (
    <div ref={ref} style={{ display: "flex", flexDirection: "column", gap: 10, minWidth: 0, maxWidth: DESK ? "none" : 480, height: DESK ? "100%" : undefined, minHeight: DESK ? 0 : undefined, overflow: DESK ? "hidden" : undefined }}>
      <span style={{ fontSize: 13, color: theme.text.tertiary, flex: "none" }}>{last && first ? `Cold · ${when(last[0])} ${last[0].slice(11)} · change since ${when(first[0])}` : ""}</span>
      <div style={{ display: "grid", gridTemplateColumns: `minmax(0, 1fr) ${carW}px minmax(0, 1fr)`, gridTemplateRows: DESK ? "minmax(0, 1fr) minmax(0, 1fr) auto" : "1fr 1fr", columnGap: 4, alignItems: "stretch", flex: DESK ? 1 : undefined, minHeight: 0 }}>
        {TYRE_POS.map((t) => {
          const v = val(last, t.i), d = v - val(first, t.i);
          const st = tyreState(v, dark);
          const ink = st.warn ? st.color : theme.text.primary;
          return (
            <div key={t.k} style={{ gridColumn: t.left ? 1 : 3, gridRow: t.row, alignSelf: t.row === 1 ? "start" : "end", display: "flex", flexDirection: t.left ? "row-reverse" : "row", alignItems: "center", justifyContent: "flex-start", gap: DESK ? 8 : 0, textAlign: t.left ? "right" : "left", minWidth: 0, paddingTop: t.row === 1 ? Math.round(carH * 0.13) : 0, paddingBottom: t.row === 2 ? Math.round(carH * 0.17) : 0 }}>
              <div style={{ display: "flex", flexDirection: "column", alignItems: t.left ? "flex-end" : "flex-start", minWidth: 0, gap: 4 }}>
              <span style={{ fontSize: 13, lineHeight: "16px", color: st.warn ? st.color : theme.text.secondary, whiteSpace: "nowrap" }}>{st.warn ? `⚠ ${t.a}` : t.a}<br />{t.b}</span>
              <span style={{ marginTop: 4, color: ink, whiteSpace: "nowrap" }}>
                <span style={{ fontSize: numFs, fontWeight: 700, lineHeight: `${numFs + 4}px`, fontVariantNumeric: "tabular-nums" }}>{v.toFixed(2)}</span>
                <span style={{ fontSize: 14, marginLeft: 3, color: st.warn ? st.color : theme.text.secondary }}>bar</span>
              </span>
              <span style={{ fontSize: 15, fontWeight: 600, color: st.warn ? st.color : theme.text.secondary, fontVariantNumeric: "tabular-nums" }}>{`${d >= 0 ? "+" : "−"}${Math.abs(d).toFixed(2)}`}</span>
              {DESK && !NARROW && first && last && <TyreSpark vals={TYRE_COLD.map((r) => r[t.i])} color={st.color} start={first[0]} end={last[0]} />}
              </div>
            </div>
          );
        })}
        <div style={{ gridColumn: 2, gridRow: "1 / span 2", position: "relative", width: carW, height: carH, alignSelf: "center", lineHeight: 0 }}>
          <Image src={carPng} alt="Car from above, nose at the top, wheels coloured by cold tyre pressure" ratio="870/1596" width="100%" />
          {TYRE_POS.map((t) => {
            const c = tyreState(val(last, t.i), dark).color, p = WHEEL[t.k] ?? { l: 0, t: 0 };
            return <div key={t.k} aria-hidden style={{ position: "absolute", left: `${p.l}%`, top: `${p.t}%`, width: "12.1%", height: "14.7%", borderRadius: "27% / 12%", background: c, pointerEvents: "none" }} />;
          })}
        </div>
        {DESK && <div style={{ gridColumn: 2, gridRow: 3, display: "flex", justifyContent: "center", paddingTop: 8 }}>{legend}</div>}
      </div>
      {!DESK && legend}
    </div>
  );
}

// Driving style tiles: last full week's value + WoW vs the previous full week (partial weeks never a baseline); overall in the note
// heavy accel (pt) lower = good · harsh / 100 km lower = good · cornering g lower = good (smoother) · braking share of time = neutral (grey)
function styleTiles(desk: boolean): { label: string; value: string; note: string; color: string; delta?: TileV["delta"] }[] {
  const w = LAST_WK, p = PREV_WK;
  if (!w) return [
    { label: desk ? "Heavy accel" : "Heavy accelerator", value: `${STYLE.heavyPct}%`, note: `p95 ${STYLE.pedalP95}%`, color: "#F2994A" },
    { label: desk ? "Harsh" : "Harsh events", value: `${STYLE.harshPer100}`, note: `${STYLE.harshAcc} acc · ${STYLE.harshBrk} brk`, color: "#EB5757" },
    { label: "Cornering", value: `${STYLE.latG} g`, note: `max ${STYLE.latGMax} g`, color: "#9B51E0" },
    { label: "Braking", value: `${STYLE.brakePct}%`, note: `p99 ${STYLE.brakeP99} m/s²`, color: "#2F80ED" },
  ];
  const ws = w.style, ps = p?.style;
  return [
    { label: desk ? "Heavy accel" : "Heavy accelerator", value: n1(ws.heavyPct, "%"), delta: wow(ws.heavyPct, ps?.heavyPct, "lower", "pt"), note: `overall ${STYLE.heavyPct}%`, color: "#F2994A" },
    { label: desk ? "Harsh /100 km" : "Harsh events /100 km", value: n1(w.harsh100), delta: wow(w.harsh100, p?.harsh100, "lower"), note: `${w.harshAcc} acc · ${w.harshBrk} brk · overall ${STYLE.harshPer100}`, color: "#EB5757" },
    { label: "Cornering", value: n1(ws.latG, " g"), delta: wow(ws.latG, ps?.latG, "lower"), note: `max ${n1(ws.latGMax, " g")} · overall ${STYLE.latG} g`, color: "#9B51E0" },
    { label: "Braking", value: n1(ws.brakePct, "%"), delta: wow(ws.brakePct, ps?.brakePct, "none", "pt"), note: `of moving time · overall ${STYLE.brakePct}%`, color: "#2F80ED" },
  ];
}
function StylePanel() {
  const theme = useGrokTheme();
  const dark = isDarkTheme(theme);
  const { ref, w, h } = useWidth();
  const narrow = w < 560;
  const H = DESK ? Math.max(1, h) : narrow ? 240 : 280;
  const L = DESK ? 40 : 46, R = DESK ? 10 : 14, T = DESK ? 18 : 14, B = DESK ? 28 : 30;
  const pw = Math.max(10, w - L - R), ph = H - T - B;
  const x0 = 30, x1 = 56, y0 = 0.8, y1 = 2.4;
  const x = (v: number) => L + ((v - x0) / (x1 - x0)) * pw;
  const y = (v: number) => T + ph - ((v - y0) / (y1 - y0)) * ph;
  const dot = dark ? "#7FB2FF" : "#2F6FE0";
  const [sel, setSel] = useState(STYLE_TRIPS.length - 1);
  const [hover, setHover] = useState<number | null>(null);
  const st = STYLE_T[sel];
  const hv = hover !== null ? STYLE_T[hover] : undefined;
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const tripDay = (s: string) => `${DOW3[new Date(utc(`2026-${s.slice(0, 5)}`)).getUTCDay()] ?? ""} ${Number(s.slice(3, 5))} ${MON[Number(s.slice(0, 2)) - 1] ?? ""} ${s.slice(6)}`;
  const PEAK_MARK = 90;
  const tiles = DESK ? [
        ...styleTiles(true),
  ] : [
        ...styleTiles(false),
  ];
  const pillEl = (
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
        <span style={{ fontSize: 13, fontWeight: 700, padding: "2px 10px", borderRadius: 999, border: `1.5px solid ${theme.border.strong}`, color: theme.text.primary }}>One driving style</span>
        <span style={{ fontSize: 13, color: theme.text.tertiary }}>{`2-style split not distinct · silhouette ${STYLE.silhouette}`}</span>
      </div>
  );
  const legendEl = (
      <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 14px", alignItems: "center", fontSize: 13, color: theme.text.secondary }}>
        {[{ c: dot, l: `no harsh event · ${STYLE_TRIPS.filter((t) => t[3] === 0).length}` }, { c: HARSH_COLORS[1] ?? dot, l: `1 harsh · ${STYLE_TRIPS.filter((t) => t[3] === 1).length}` }, { c: HARSH_COLORS[2] ?? dot, l: `2+ harsh · ${STYLE_TRIPS.filter((t) => t[3] >= 2).length}` }].map((it) => (
          <span key={it.l} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <span style={{ width: 10, height: 10, borderRadius: 5, background: it.c, display: "inline-block" }} />
            {it.l}
          </span>
        ))}
        <span style={{ display: "inline-flex", alignItems: "center", gap: 5, color: theme.text.tertiary }}>
          <svg width={30} height={14} style={{ display: "block" }}><circle cx={5} cy={7} r={tripR(2)} fill={theme.text.tertiary} /><circle cx={21} cy={7} r={tripR(35)} fill={theme.text.tertiary} /></svg>
          size = trip km (2–35)
        </span>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 5, color: theme.text.tertiary }}>
          <svg width={12} height={10} style={{ display: "block" }}><path d="M1 9 L11 9 L6 1 Z" fill={theme.text.secondary} /></svg>
          {`peak pedal ≥ ${PEAK_MARK}% · ${STYLE_T.filter((t) => t[4] >= PEAK_MARK).length}`}
        </span>
      </div>
  );
  const detailEl = st && (
        <div aria-live="polite" style={{ minHeight: DESK ? 20 : 40, display: "flex", flexWrap: "wrap", alignItems: "center", gap: "2px 10px", fontSize: 14, color: theme.text.secondary }}>
          <span style={{ fontWeight: 800, color: theme.text.primary }}>{`${tripDay(st[5])} · ${st[2]} km`}</span>
          <span>{`pedal ${st[0]}% (top 5%) · peak ${st[4]}% · braking ${st[1]} m/s²${st[3] ? ` · ${st[3]} harsh` : ""}`}</span>
        </div>
      );
  const chartEl = (
      <div ref={ref} style={{ position: "relative", width: "100%", minWidth: 0, ...(DESK ? { flex: 1, minHeight: 0 } : { minHeight: H }) }}>
        {w > 0 && (!DESK || h > 0) && (
          <svg width={w} height={H} style={{ display: "block" }} role="img" aria-label="Each trip: accelerator use against hardest braking" onPointerLeave={() => { if (DESK) setHover(null); }}>
            {DESK && <text x={L - 8} y={12} textAnchor="end" fontSize={13} fill={theme.text.tertiary}>m/s²</text>}
            {[1.0, 1.5, 2.0].map((v) => (
              <g key={v}>
                <line x1={L} x2={w - R} y1={y(v)} y2={y(v)} stroke={theme.border.subtle} />
                <text x={L - 8} y={y(v) + 5} textAnchor="end" fontSize={FS} fill={theme.text.tertiary}>{v.toFixed(1)}</text>
              </g>
            ))}
            {(DESK ? [30, 40, 50, 55] : [30, 35, 40, 45, 50, 55]).map((v) => (
              <g key={v}>
                <line x1={x(v)} x2={x(v)} y1={T} y2={T + ph} stroke={theme.border.subtle} />
                <text x={x(v)} y={T + ph + 18} textAnchor="middle" fontSize={FS} fill={theme.text.tertiary}>{`${v}%`}</text>
              </g>
            ))}
            {STYLE_T.map((t, i) => ({ t, i })).sort((a, b) => a.t[3] - b.t[3]).map(({ t, i }) => {
              const cx = x(t[0]), cy = y(t[1]), r = tripR(t[2]), col = t[3] > 0 ? HARSH_COLORS[Math.min(2, t[3])] ?? dot : dot;
              return (
                <g key={i} onClick={() => setSel(i)} onPointerEnter={(e: { pointerType: string }) => { if (e.pointerType === "mouse") { setSel(i); if (DESK) setHover(i); } }} style={{ cursor: "pointer" }}>
                  {(i === sel || i === hover) && <circle cx={cx} cy={cy} r={r + 6} fill={col} fillOpacity={0.25} />}
                  <circle cx={cx} cy={cy} r={r} fill={col} fillOpacity={0.9} />
                  {t[4] >= PEAK_MARK && <path d={`M${cx - 4} ${cy - r - 3} L${cx + 4} ${cy - r - 3} L${cx} ${cy - r - 10} Z`} fill={theme.text.secondary} />}
                  <circle cx={cx} cy={cy} r={Math.max(12, r + 4)} fill={col} fillOpacity={0} />
                </g>
              );
            })}
          </svg>
        )}
        {DESK && hv && (
          <HoverTip
            x={x(hv[0])}
            y={y(hv[1])}
            boxW={w}
            boxH={H}
            lines={[
              `${tripDay(hv[5])} · ${hv[2]} km`,
              `pedal ${hv[0]}% · peak ${hv[4]}%`,
              `brake ${hv[1]} m/s²${hv[3] ? ` · ${hv[3]} harsh` : ""}`,
            ]}
          />
        )}
      </div>
  );
  if (DESK) {
    // 1200+ CSS (1440, 1080, 1080-at-scale) = scatter left / 2×2 right, matching Mac 1440
    const split = typeof window !== "undefined" ? window.innerWidth >= 1200 : !NARROW;
    const tile = (t: (typeof tiles)[number]) => (
      <div key={t.label} style={{ borderRadius: 12, padding: split ? "8px 10px" : "6px 8px", background: t.color + "14", border: `2px solid ${t.color}`, display: "flex", flexDirection: "column", justifyContent: "center", gap: 2, minWidth: 0, minHeight: 0, overflow: "hidden", boxSizing: "border-box" }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: theme.text.secondary, lineHeight: "16px", whiteSpace: "nowrap" }}>{t.label}</span>
        <span style={{ display: "flex", alignItems: "baseline", gap: 6, flexWrap: "nowrap" }}><span style={{ fontSize: 18, fontWeight: 700, color: theme.text.primary, lineHeight: "22px", whiteSpace: "nowrap" }}>{t.value}</span><Delta d={t.delta} /></span>
        <span style={{ fontSize: 13, color: theme.text.tertiary, lineHeight: "16px", overflow: "hidden" }}>{t.note}</span>
      </div>
    );
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 10, minWidth: 0, height: "100%", minHeight: 0, flex: 1 }}>
        <HeadRow title="Driving style" />
        <div style={{ flex: 1, minHeight: 0, minWidth: 0, display: "flex", flexDirection: split ? "row" : "column", gap: split ? 16 : 10, padding: "0 4px 4px 0", alignItems: "stretch" }}>
          <div style={{ flex: split ? "6 1 0" : "1 1 0", minWidth: 0, minHeight: 0, display: "flex", flexDirection: "column" }}>{chartEl}</div>
          <div style={{ flex: split ? "4 1 0" : "none", alignSelf: "stretch", display: "grid", gridTemplateColumns: split ? "minmax(0, 1fr) minmax(0, 1fr)" : "repeat(4, minmax(0, 1fr))", gridTemplateRows: split ? "minmax(0, 1fr) minmax(0, 1fr)" : "auto", alignItems: "stretch", justifyItems: "stretch", gap: split ? 12 : 8, minWidth: 0, minHeight: 0, padding: split ? "8px 8px 8px 4px" : 0, boxSizing: "border-box" }}>
            {tiles.map(tile)}
          </div>
        </div>
      </div>
    );
  }
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, minWidth: 0 }}>
      <MetricTiles items={tiles} />
      {pillEl}
      {legendEl}
      {detailEl}
      <span style={{ fontSize: 13, fontWeight: 600, color: theme.text.secondary }}>↑ Hardest braking (m/s², top 1% of trip)</span>
      {chartEl}
      <span style={{ fontSize: 13, fontWeight: 600, color: theme.text.secondary, textAlign: "right" }}>Accelerator pressed (% of pedal, top 5% of trip) →</span>
    </div>
  );
}


// ---- screen 1 top row: Week / Month / Max (panel chips) ----
// Distance & Energy: per-day clusters of km (left axis) and kWh USED driving (bars, XPENG, not kWh charged),
// efficiency line overlays the bars on the right axis (tight kWh/100 km range). Daily bars; weeks only if a day would be < 16 px wide.
type DRow = { date: string; label: string; km: number | null; used: number | null; eff: number | null; partial?: boolean };
function tightAxis(vals: number[]): [number, number] {
  if (!vals.length) return [0, 1];
  const lo0 = Math.min(...vals), hi0 = Math.max(...vals), pad = Math.max(0.4, (hi0 - lo0) * 0.12);
  const span = hi0 - lo0 + 2 * pad, st = span > 6 ? 2 : span > 2.5 ? 1 : 0.5;
  return [Math.floor((lo0 - pad) / st) * st, Math.ceil((hi0 + pad) / st) * st];
}
const fmt1 = (v: number) => (Math.round(v * 10) / 10).toString();
function RangePills({ v, set, shift = 0, cap = 0, onShift }: { v: Rng; set: (r: Rng) => void; shift?: number; cap?: number; onShift?: (dir: -1 | 1) => void }) {
  const page = onShift && v !== "max" ? { canLeft: shift < cap, canRight: shift > 0, onShift } : undefined;
  return <Pills<Rng> options={RNG_OPTS} value={v} onChange={(r: Rng) => set(r)} page={page} />;
}
function comboRows(from: string, to: string, rng: Rng, pw: number, narrow: boolean): DRow[] {
  const slots = eachDate(from, to);
  const weekly = rng === "max" && slots.length > 0 && pw / slots.length < 16;
  if (weekly) {
    return WEEKS.filter((wk) => wk.to >= from && wk.from <= to).map((wk) => {
      const ds = DATA.DAILY.filter((d) => d.date >= wk.start && d.date <= wk.end && d.date >= from && d.date <= to);
      const km = ds.reduce((a, d) => a + (d.km ?? 0), 0), used = ds.reduce((a, d) => a + (d.kwhUsed ?? 0), 0);
      return { date: wk.from, label: wk.label.replace(/ [A-Z][a-z]{2}$/, ""), km, used: Math.round(used * 10) / 10, eff: km >= 1 ? Math.round((used / km) * 1000) / 10 : null, partial: wk.partial };
    });
  }
  return slots.map((date, i) => {
    const d = DAY_MAP.get(date);
    const used = d?.kwhUsed ?? null;
    const km = d?.km ?? null;
    return { date, label: axisLabel(date, i, rng, narrow), km, used, eff: used != null && (km ?? 0) >= 1 ? Math.round((used / (km as number)) * 1000) / 10 : null };
  });
}
function ComboPlot({ from, to, rng, w, H, live, dragOn, stacked = false }: { from: string; to: string; rng: Rng; w: number; H: number; live: boolean; dragOn: { current: boolean }; stacked?: boolean }) {
  const theme = useGrokTheme();
  const c = theme.dataviz.categorical;
  const dark = isDarkTheme(theme);
  const effC = dark ? "#4FD1DC" : "#007C89";
  const [tip, setTip] = useState<{ x: number; y: number; lines: string[] } | null>(null);
  const narrow = w < 560;
  const month = rng === "month";
  const L = stacked ? STACK_L : 44, R = stacked ? STACK_R : 46, T = DESK ? (stacked ? 6 : 10) : 16, B = stacked ? 8 : month ? MONTH_AXIS_B : 30;
  const pw = Math.max(10, w - L - R);
  const rows = comboRows(from, to, rng, pw, narrow);
  const weekly = rng === "max" && rows.some((r) => r.partial) && eachDate(from, to).length > 0 && pw / Math.max(1, eachDate(from, to).length) < 16;
  const ph = H - T - B, base = T + ph;
  const [eMin, eMax] = tightAxis(rows.map((r) => r.eff).filter((v): v is number => v != null));
  const kmMax = niceCeil(Math.max(1, ...rows.map((r) => r.km ?? 0)) * 1.08);
  const kwhMax = niceCeil(Math.max(1, ...rows.map((r) => r.used ?? 0)) * 1.08);
  const bw = pw / Math.max(1, rows.length);
  const barW = Math.max(3, Math.min(bw * 0.34, 34));
  const cx = (i: number) => L + (i + 0.5) * bw;
  const yk = (v: number) => base - (v / kmMax) * ph, yu = (v: number) => base - (v / kwhMax) * ph;
  const ye = (v: number) => base - ((v - eMin) / Math.max(0.1, eMax - eMin)) * ph;
  const pts = rows.map((r, i) => (r.eff == null ? null : { x: cx(i), y: ye(r.eff), v: r.eff, partial: !!r.partial })).filter((q): q is { x: number; y: number; v: number; partial: boolean } => q !== null);
  const every = Math.max(1, Math.ceil((narrow ? 26 : 40) / bw));
  const onMove = (e: { clientX: number; currentTarget: SVGSVGElement; pointerType: string }) => {
    if (!live || !DESK || e.pointerType !== "mouse" || dragOn.current) { setTip(null); return; }
    const mx = e.clientX - e.currentTarget.getBoundingClientRect().left;
    if (mx < L || mx > w - R || !rows.length) { setTip(null); return; }
    const i = Math.max(0, Math.min(rows.length - 1, Math.floor((mx - L) / bw)));
    const r = rows[i];
    if (!r) { setTip(null); return; }
    const yBar = Math.min(r.km != null && r.km > 0 ? yk(r.km) : base, r.used != null && r.used > 0 ? yu(r.used) : base, r.eff != null ? ye(r.eff) : base);
    setTip({
      x: cx(i),
      y: yBar,
      lines: [
        weekly ? (r.partial ? `${r.label} (partial)` : r.label) : dayTitle(r.date),
        `${r.km != null ? `${r.km} km` : "–"} · ${r.used != null ? `${r.used} kWh used` : "–"}`,
        r.eff != null ? `${r.eff} kWh/100 km` : "–",
      ],
    });
  };
  return (
    <>
      <svg width={w} height={H} style={{ display: "block" }} role="img" aria-label="Distance, energy used and efficiency per day" onPointerMove={onMove} onPointerLeave={() => setTip(null)}>
        {month && !stacked && <MonthAxis from={from} to={to} L={L} pw={pw} T={T} ph={ph} />}
        {(H < 180 ? [0, 1] : [0, 0.5, 1]).map((f) => (
          <g key={`k${f}`}>
            <line x1={L} x2={w - R} y1={base - f * ph} y2={base - f * ph} stroke={theme.border.subtle} />
            <text x={L - 8} y={base - f * ph + (f === 0 && month && !stacked ? -3 : 5)} textAnchor="end" fontSize={FS} fill={c[0]}>{Math.round(kmMax * f)}</text>
          </g>
        ))}
        {(H < 180 ? [0, 1] : [0, 0.5, 1]).map((f) => {
          const v = eMin + (eMax - eMin) * f;
          return (
            <g key={`e${f}`}>
              <text x={w - R + 8} y={ye(v) + (f === 0 && month && !stacked ? -3 : 5)} textAnchor="start" fontSize={FS} fill={effC}>{fmt1(v)}</text>
            </g>
          );
        })}
        {rows.map((r, i) => {
          const kx = cx(i) - barW - 1, ux = cx(i) + 1;
          return (
            <g key={`${r.date}-${i}`} opacity={r.partial ? 0.35 : 1}>
              {r.km != null && r.km > 0 && <rect x={kx} y={yk(r.km)} width={barW} height={base - yk(r.km)} rx={3} fill={c[0]} />}
              {r.used != null && r.used > 0 && <rect x={ux} y={yu(r.used)} width={barW} height={base - yu(r.used)} rx={3} fill={c[1]} />}
              {!month && !stacked && (i === 0 || (rows.length - 1 - i) % every === 0) && <text x={cx(i)} y={base + 21} textAnchor="middle" fontSize={FS} fill={theme.text.tertiary}>{r.label}</text>}
            </g>
          );
        })}
        {pts.length > 1 && <polyline points={pts.map((q) => `${q.x},${q.y}`).join(" ")} fill="none" stroke={effC} strokeWidth={2.5} strokeLinejoin="round" />}
        {pts.map((q, i) => (
          <g key={`p${i}`}>
            <circle cx={q.x} cy={q.y} r={4.5} fill={q.partial ? theme.bg.base : effC} stroke={q.partial ? effC : theme.bg.base} strokeWidth={2} />
          </g>
        ))}
      </svg>
      {DESK && live && tip && <HoverTip x={tip.x} y={tip.y} boxW={w} boxH={H} lines={tip.lines} />}
    </>
  );
}
function ComboPanel({ range, stacked = false }: { range?: ChartRange; stacked?: boolean } = {}) {
  const theme = useGrokTheme();
  const c = theme.dataviz.categorical;
  const dark = isDarkTheme(theme);
  const effC = dark ? "#4FD1DC" : "#007C89";
  const own = useChartRange();
  const { rng, setRng, shift, cap, from, to, go, pageable } = range ?? own;
  const { ref, w, h } = useWidth();
  const slide = useChartSlide(pageable, go, shift < cap, shift > 0, ref);
  const narrow = w < 560;
  const L = stacked ? STACK_L : 44, R = stacked ? STACK_R : 46;
  const pw = Math.max(10, w - L - R);
  const rows = comboRows(from, to, rng, pw, narrow);
  const H = DESK ? Math.max(1, h) : narrow ? 300 : 340;
  const legend = [
    { kind: "bar" as const, color: c[0], label: "km" },
    { kind: "bar" as const, color: c[1], label: "kWh used" },
    { kind: "line" as const, color: effC, label: "kWh/100 km" },
    ...(rows.some((r) => r.partial) ? [{ kind: "bar" as const, color: c[0] + "59", label: "partial week" }] : []),
  ];
  const pills = <RangePills v={rng} set={setRng} shift={shift} cap={cap} onShift={slide.commit} />;
  const older = shift < cap ? shiftDates(rng, shift + 1) : null;
  const newer = shift > 0 ? shiftDates(rng, shift - 1) : null;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: DESK ? (stacked ? 4 : 8) : 12, minWidth: 0, height: DESK ? "100%" : undefined, minHeight: DESK ? 0 : undefined }}>
      {DESK ? (
        <HeadRow title="Distance & Energy">
          {stacked ? <ChartLegend items={legend} align="end" /> : <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 6 }}>{pills}<ChartLegend items={legend} /></div>}
        </HeadRow>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 12, flex: "none" }}>{pills}<ChartLegend items={legend} /></div>
      )}
      <div ref={ref} onPointerDown={slide.onPointerDown} onPointerMove={slide.onPointerMove} onPointerUp={slide.onPointerUp} onPointerCancel={slide.onPointerCancel} style={{ position: "relative", width: "100%", minWidth: 0, ...(DESK ? { flex: 1, minHeight: 0 } : { height: H, minHeight: H }), ...slide.boxStyle }}>
        {w > 0 && (!DESK || h > 0) && (
          <SlideTrack pageable={pageable} slide={slide} older={older} current={[from, to]} newer={newer}>
            {(f, t, live) => <ComboPlot from={f} to={t} rng={rng} w={w} H={H} live={live} dragOn={slide.dragOn} stacked={stacked} />}
          </SlideTrack>
        )}
      </div>
    </div>
  );
}

// Charging spend: actual S$ charged (receipt amounts) on the day the charge started; days without a charge stay on the axis at zero
function SpendPlot({ from, to, rng, w, H, stacked = false }: { from: string; to: string; rng: Rng; w: number; H: number; stacked?: boolean }) {
  const theme = useGrokTheme();
  const dark = isDarkTheme(theme);
  const costC = dark ? "#FFB066" : "#C25E00";
  const narrow = w < 560;
  const slots = eachDate(from, to);
  const rows = slots.map((date, i) => {
    const d = DAY_MAP.get(date);
    return { date, label: axisLabel(date, i, rng, narrow), v: d ? d.cost + d.costEst : 0, est: (d?.costEst ?? 0) > 0 };
  });
  const month = rng === "month";
  const L = stacked ? STACK_L : 52, R = stacked ? STACK_R : 12, T = stacked ? 10 : 24, B = stacked ? 8 : month ? MONTH_AXIS_B : 30;
  const pw = Math.max(10, w - L - R), ph = H - T - B, base = T + ph;
  const yMax = niceCeil(Math.max(10, ...rows.map((r) => r.v)) * 1.15);
  const bw = pw / Math.max(1, rows.length);
  const barW = Math.max(4, Math.min(bw * 0.6, 44));
  const cx = (i: number) => L + (i + 0.5) * bw;
  const y = (v: number) => base - (v / yMax) * ph;
  const every = Math.max(1, Math.ceil((narrow ? 26 : 40) / bw));
  return (
    <svg width={w} height={H} style={{ display: "block" }} role="img" aria-label="Charging spend per day">
      {month && !stacked && <MonthAxis from={from} to={to} L={L} pw={pw} T={T} ph={ph} />}
      {(H < 180 ? [0, 1] : [0, 0.5, 1]).map((f) => (
        <g key={f}>
          <line x1={L} x2={w - R} y1={base - f * ph} y2={base - f * ph} stroke={theme.border.subtle} />
          <text x={L - 8} y={base - f * ph + (f === 0 && month && !stacked ? -3 : 5)} textAnchor="end" fontSize={FS} fill={theme.text.tertiary}>{`S$${Math.round(yMax * f)}`}</text>
        </g>
      ))}
      {rows.map((r, i) => (
        <g key={`${r.date}-${i}`}>
          {r.v > 0 && (r.est
            ? <rect x={cx(i) - barW / 2} y={y(r.v)} width={barW} height={base - y(r.v)} rx={3} fill={costC + "33"} stroke={costC} strokeWidth={1.5} strokeDasharray="4 3" />
            : <rect x={cx(i) - barW / 2} y={y(r.v)} width={barW} height={base - y(r.v)} rx={3} fill={costC} />)}
          {r.v > 0 && <text x={cx(i)} y={y(r.v) - 6} textAnchor="middle" fontSize={13} fontWeight={700} fill={costC}>{`${r.est ? "≈" : ""}S$${r.v.toFixed(2)}`}</text>}
          {!month && !stacked && (i === 0 || (rows.length - 1 - i) % every === 0) && <text x={cx(i)} y={base + 21} textAnchor="middle" fontSize={FS} fill={theme.text.tertiary}>{r.label}</text>}
        </g>
      ))}
    </svg>
  );
}
function SpendChart({ range, stacked = false }: { range?: ChartRange; stacked?: boolean } = {}) {
  const theme = useGrokTheme();
  const dark = isDarkTheme(theme);
  const costC = dark ? "#FFB066" : "#C25E00";
  const own = useChartRange();
  const { rng, setRng, shift, cap, from, to, go, pageable } = range ?? own;
  const { ref, w, h } = useWidth();
  const slide = useChartSlide(pageable, go, shift < cap, shift > 0, ref);
  const narrow = w < 560;
  const slots = eachDate(from, to);
  const pending = slots.some((date) => (DAY_MAP.get(date)?.costEst ?? 0) > 0);
  const H = DESK ? Math.max(1, h) : narrow ? 240 : 280;
  const pills = <RangePills v={rng} set={setRng} shift={shift} cap={cap} onShift={slide.commit} />;
  const older = shift < cap ? shiftDates(rng, shift + 1) : null;
  const newer = shift > 0 ? shiftDates(rng, shift - 1) : null;
  const pendingLeg = pending ? <ChartLegend items={[{ kind: "box", color: costC, label: "pending receipt" }]} /> : null;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: DESK ? (stacked ? 4 : 8) : 12, minWidth: 0, height: DESK ? "100%" : undefined, minHeight: DESK ? 0 : undefined }}>
      {DESK ? (
        <HeadRow title="Charging spend">
          {stacked ? pendingLeg : <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 6 }}>{pills}{pendingLeg}</div>}
        </HeadRow>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 12, flex: "none" }}>{pills}{pendingLeg}</div>
      )}
      <div ref={ref} onPointerDown={slide.onPointerDown} onPointerMove={slide.onPointerMove} onPointerUp={slide.onPointerUp} onPointerCancel={slide.onPointerCancel} style={{ position: "relative", width: "100%", minWidth: 0, ...(DESK ? { flex: 1, minHeight: 0 } : { height: H, minHeight: H }), ...slide.boxStyle }}>
        {w > 0 && (!DESK || h > 0) && (
          <SlideTrack pageable={pageable} slide={slide} older={older} current={[from, to]} newer={newer}>
            {(f, t) => <SpendPlot from={f} to={t} rng={rng} w={w} H={H} stacked={stacked} />}
          </SlideTrack>
        )}
      </div>
    </div>
  );
}

function HarshPlot({ from, to, rng, w, H }: { from: string; to: string; rng: Rng; w: number; H: number }) {
  const theme = useGrokTheme();
  const month = rng === "month";
  const narrow = w < 560;
  const L = STACK_L, R = STACK_R, T = 8, B = month ? MONTH_AXIS_B : 30;
  const pw = Math.max(10, w - L - R), ph = H - T - B;
  const band = dayBand(from, to, L, pw);
  const pts = STYLE_T.filter((t) => t[3] > 0 && peakIso(t[5]) >= from && peakIso(t[5]) <= to);
  const yMax = niceCeil(Math.max(1.6, ...pts.map((t) => t[1])) * 1.08);
  const y = (v: number) => T + ph - (v / yMax) * ph;
  const every = Math.max(1, Math.ceil((narrow ? 26 : 40) / band.bw));
  const [tip, setTip] = useState<number | null>(null);
  const hv = tip != null ? pts[tip] : undefined;
  return (
    <>
      <svg width={w} height={H} style={{ display: "block" }} role="img" aria-label="Harsh events by trip" onPointerLeave={() => setTip(null)}>
        {month && <MonthAxis from={from} to={to} L={L} pw={pw} T={T} ph={ph} />}
        {(H < 140 ? [0, 1] : [0, 0.5, 1]).map((f) => (
          <g key={f}>
            <line x1={L} x2={w - R} y1={T + ph - f * ph} y2={T + ph - f * ph} stroke={theme.border.subtle} />
            <text x={L - 8} y={T + ph - f * ph + (f === 0 && month ? -3 : 5)} textAnchor="end" fontSize={FS} fill={theme.text.tertiary}>{fmt1(yMax * f)}</text>
          </g>
        ))}
        {pts.map((t, i) => {
          const cx = band.xTime(peakUtc(t[5])), cy = y(t[1]), r = tripR(t[2]), col = HARSH_COLORS[Math.min(2, t[3])] ?? "#E0453A";
          return (
            <g key={`${t[5]}-${i}`} onPointerEnter={() => setTip(i)} style={{ cursor: "pointer" }}>
              {tip === i && <circle cx={cx} cy={cy} r={r + 6} fill={col} fillOpacity={0.25} />}
              <circle cx={cx} cy={cy} r={r} fill={col} fillOpacity={0.9} />
            </g>
          );
        })}
        {!month && band.days.map((date, i) => (
          (i === 0 || (band.n - 1 - i) % every === 0) ? (
            <text key={date} x={band.cx(i)} y={T + ph + 21} textAnchor="middle" fontSize={FS} fill={theme.text.tertiary}>{axisLabel(date, i, rng, narrow)}</text>
          ) : null
        ))}
      </svg>
      {hv && (
        <HoverTip
          x={band.xTime(peakUtc(hv[5]))}
          y={y(hv[1])}
          boxW={w}
          boxH={H}
          lines={[
            `${peakIso(hv[5]).slice(8, 10)} ${MN3[Number(peakIso(hv[5]).slice(5, 7)) - 1] ?? ""} · ${hv[2]} km`,
            `${hv[3]} harsh · brake ${hv[1]} m/s²`,
            `pedal ${hv[0]}% · peak ${hv[4]}%`,
          ]}
        />
      )}
    </>
  );
}
function HarshPanel({ range }: { range: ChartRange }) {
  const { rng, from, to, go, pageable, shift, cap } = range;
  const { ref, w, h } = useWidth();
  const slide = useChartSlide(pageable, go, shift < cap, shift > 0, ref);
  const H = Math.max(1, h);
  const older = shift < cap ? shiftDates(rng, shift + 1) : null;
  const newer = shift > 0 ? shiftDates(rng, shift - 1) : null;
  const n1h = STYLE_T.filter((t) => t[3] === 1 && peakIso(t[5]) >= from && peakIso(t[5]) <= to).length;
  const n2h = STYLE_T.filter((t) => t[3] >= 2 && peakIso(t[5]) >= from && peakIso(t[5]) <= to).length;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0, height: "100%", minHeight: 0 }}>
      <HeadRow title="Driving style">
        <ChartLegend items={[{ kind: "dot", color: HARSH_COLORS[1] ?? "#F2994A", label: `1 harsh · ${n1h}` }, { kind: "dot", color: HARSH_COLORS[2] ?? "#E0453A", label: `2+ harsh · ${n2h}` }]} align="end" />
      </HeadRow>
      <div ref={ref} onPointerDown={slide.onPointerDown} onPointerMove={slide.onPointerMove} onPointerUp={slide.onPointerUp} onPointerCancel={slide.onPointerCancel} style={{ position: "relative", width: "100%", minWidth: 0, flex: 1, minHeight: 0, ...slide.boxStyle }}>
        {w > 0 && h > 0 && (
          <SlideTrack pageable={pageable} slide={slide} older={older} current={[from, to]} newer={newer}>
            {(f, t) => <HarshPlot from={f} to={t} rng={rng} w={w} H={H} />}
          </SlideTrack>
        )}
      </div>
    </div>
  );
}

function Screen2() {
  const theme = useGrokTheme();
  const range = useChartRange();
  const { rng, setRng, shift, cap, go, from, to } = range;
  const [mode, setMode] = useState<"eff" | "km" | "min">("eff");
  const framed = { minWidth: 0, minHeight: 0, overflow: "hidden" as const, border: `1px solid ${theme.border.default}`, borderRadius: 14, padding: "var(--rk-box, 14px) calc(var(--rk-box, 14px) + 4px)", boxSizing: "border-box" as const };
  const gap = "var(--rk-gap, 16px)";
  const strip = { display: "flex", alignItems: "center", gap: 10, minWidth: 0, minHeight: 36, paddingBottom: 8, borderBottom: `1px solid ${theme.border.default}` };
  const pills = <RangePills v={rng} set={setRng} shift={shift} cap={cap} onShift={go} />;
  const modePills = <Pills<"eff" | "km" | "min"> options={NARROW ? MODE_SHORT : MODE_OPTS} value={mode} onChange={setMode} mini tones={MODE_TONES} />;
  const unit = <span style={{ fontSize: 13, color: theme.text.tertiary, whiteSpace: "nowrap" }}>kWh/100 km</span>;
  const padL = { minWidth: 0, minHeight: 0, paddingRight: 12 };
  const padR = { minWidth: 0, minHeight: 0, paddingLeft: 12 };
  const first = stackedMonthPair()[0];
  const firstMonth = first ? monthLabel(first.y, first.m) : "";
  return (
    <DeskWin>
      <div style={{ flex: 1, minHeight: 0, display: "grid", gridTemplateColumns: "minmax(0, 3fr) minmax(0, 2fr)", gridTemplateRows: "auto auto minmax(0, 1fr)", columnGap: gap, rowGap: 8 }}>
        <div style={{ ...framed, display: "grid", gridTemplateColumns: "minmax(0, 1fr) 1px minmax(0, 1fr)", gridTemplateRows: "subgrid", gridRow: "1 / span 3", columnGap: 0 }}>
          <div style={{ ...strip, gridColumn: "1 / -1", gridRow: 1 }}>
            <span style={{ fontSize: 15, fontWeight: 700, color: theme.text.primary, whiteSpace: "nowrap" }}>{periodCaption(rng, from, to)}</span>
            <div style={{ marginLeft: "auto", display: "flex", minWidth: 0 }}>{pills}</div>
          </div>
          <div style={{ ...padL, paddingRight: 8, gridColumn: 1, gridRow: 2, overflow: "hidden" }}><HeadRow title="Driving Heatmap" nowrap>{modePills}</HeadRow></div>
          <div aria-hidden style={{ gridColumn: 2, gridRow: "2 / span 2", background: theme.border.default }} />
          <div style={{ ...padR, gridColumn: 3, gridRow: 2 }}><HeadRow title="Efficiency by speed">{unit}</HeadRow></div>
          <div style={{ ...padL, gridColumn: 1, gridRow: 3, display: "flex", flexDirection: "column", minHeight: 0 }}><DriveHeatmap range={range} mode={mode} onMode={setMode} /></div>
          <div style={{ ...padR, gridColumn: 3, gridRow: 3, display: "flex", flexDirection: "column", minHeight: 0 }}><SpeedBands range={range} compact /></div>
        </div>
        <div style={{ ...framed, display: "grid", gridTemplateRows: "subgrid", gridRow: "1 / span 3", columnGap: 0 }}>
          <div style={{ ...strip, borderBottomColor: "transparent", gridRow: 1 }}>
            <HeadRow title="Daily distance"><KmLegend /></HeadRow>
          </div>
          <div style={{ gridRow: 2, display: "flex", alignItems: "center", minWidth: 0, minHeight: "var(--rk-hlh, 30px)", fontSize: 14, fontWeight: 600, color: theme.text.primary }}>{firstMonth}</div>
          <div style={{ gridRow: 3, minWidth: 0, minHeight: 0, display: "flex", flexDirection: "column" }}><DistanceCalendar stack hideFirstTitle /></div>
        </div>
      </div>
    </DeskWin>
  );
}
function Screen1() {
  const theme = useGrokTheme();
  const range = useChartRange();
  const { rng, setRng, shift, cap, go } = range;
  const framed = { display: "flex", flexDirection: "column" as const, minWidth: 0, minHeight: 0, height: "100%", overflow: "hidden", border: `1px solid ${theme.border.default}`, borderRadius: 14, padding: "var(--rk-box, 14px) calc(var(--rk-box, 14px) + 4px)", boxSizing: "border-box" as const };
  const gap = "var(--rk-gap, 16px)";
  const pills = <RangePills v={rng} set={setRng} shift={shift} cap={cap} onShift={go} />;
  return (
    <DeskWin stamp extra={pills}>
      <div style={{ flex: 1, minHeight: 0, minWidth: 0, display: "flex", gap, alignItems: "stretch" }}>
        <div style={{ flex: "65 1 0", minWidth: 0, minHeight: 0, display: "flex", flexDirection: "column", gap }}>
          <div style={{ ...framed, flex: 1 }}><ComboPanel range={range} stacked /></div>
          <div style={{ ...framed, flex: 1 }}><SpendChart range={range} stacked /></div>
          <div style={{ ...framed, flex: 1 }}><SocChart range={range} stacked /></div>
          <div style={{ ...framed, flex: 1 }}><HarshPanel range={range} /></div>
        </div>
        <div style={{ flex: "35 1 0", minWidth: 0, minHeight: 0, display: "flex", flexDirection: "column" }}>
          <Tiles rng={rng} shift={shift} stacked />
        </div>
      </div>
    </DeskWin>
  );
}

// ---- scope switch: Last week (default) / Overall; everything below follows it ----
function DeskWin({ stamp, extra, children }: { stamp?: boolean; extra?: ReactNode; children?: ReactNode }) {
  const theme = useGrokTheme();
  return (
    <div className="rk-win">
      <div className="rk-stage">
        <div className="rk-bar" style={{ color: theme.text.tertiary, gap: 12 }}>
          <span>{stamp ? `Updated as of ${UPDATED} · XPENG data to ${READINGS_TO}` : ""}</span>
          {extra && <div style={{ marginLeft: "auto" }}>{extra}</div>}
        </div>
        <div className="rk-body">{children}</div>
      </div>
    </div>
  );
}
export default function Dashboard() {
  const theme = useGrokTheme();
  const vp = useViewport();
  DESK = vp.w >= 1024;
  NARROW = DESK && vp.w < 1400;
  SHORT = DESK && vp.h < 820;
  // one page; desktop = five snap windows on a 1920×1000 stage (see docs/DESIGN.md), phone = the same order stacked
  const S = {
    combo: <Section key="combo" heading="Distance & Energy"><ComboPanel /></Section>,
    eff: <Section key="eff" heading="Charging spend"><SpendChart /></Section>,
    soh: <Section key="soh" heading="Battery health"><SohPanel /></Section>,
    soc: <Section key="soc" heading="Charge & Discharge"><SocChart /></Section>,
    heat: <Section key="heat" heading="Driving Heatmap"><DriveHeatmap /></Section>,
    trips: <Section key="trips" heading="Top 10 Trips"><TripList /></Section>,
    rest: <Section key="rest" heading="Resting with aircon"><RestPanel /></Section>,
    tyre: <Section key="tyre" heading="Tyre pressure"><TyrePanel /></Section>,
    charges: <Section key="charges" heading="Charging sessions"><ChargeCards /></Section>,
    style: <Section key="style" heading="Driving style"><StylePanel /></Section>,
    cal: <Section key="cal" heading="Daily distance"><DistanceCalendar /></Section>,
    speed: <Section key="speed" heading="Efficiency by speed"><SpeedBands /></Section>,
    stats: <Section key="stats" heading="Driving and car stats"><StatTiles /></Section>,
    insights: <Section key="insights" heading="Insights"><InsightsBlock /></Section>,
  };
  if (!DESK) {
    return (
      <Page title="Rocky · L03 Dashboard" width="wide">
        <Tiles />
        {S.combo}
        {S.eff}
        {S.soh}
        {S.soc}
        {S.heat}
        {S.cal}
        {S.speed}
        {S.tyre}
        {S.charges}
        {S.style}
        {S.rest}
        {S.trips}
        {S.stats}
        {S.insights}
      </Page>
    );
  }
  const cell = { display: "flex", flexDirection: "column", minWidth: 0, minHeight: 0, height: "100%", overflow: "hidden" } as const;
  const framed = { ...cell, border: `1px solid ${theme.border.default}`, borderRadius: 14, padding: "var(--rk-box, 14px) calc(var(--rk-box, 14px) + 4px)", boxSizing: "border-box" as const };
  const fill = (heading: string, body: ReactNode) => <Section heading={heading} fill>{body}</Section>;
  const gap = "var(--rk-gap, 16px)";
  const cols = (c: string) => ({ flex: 1, minHeight: 0, display: "grid", gridTemplateColumns: c, gap }) as const;
  return (
    <Page title="Rocky · L03 Dashboard" width="full">
      <div className="rkd" style={{ width: "100%", minWidth: 0 }}>
        <Screen1 />
        <Screen2 />
        <DeskWin>
          <div style={{ ...cols("minmax(0, 2fr) minmax(0, 3fr)"), gridTemplateRows: "minmax(0, 4fr) minmax(0, 3fr)", gridTemplateAreas: '"t c" "t s"' }}>
            <div style={{ ...framed, gridArea: "t" }}>{fill("Tyre pressure", <TyrePanel />)}</div>
            <div style={{ ...framed, gridArea: "c" }}>{fill("Charging sessions", <ChargeCards swipe wide />)}</div>
            <div style={{ ...framed, gridArea: "s" }}><Section fill><SohPanel /></Section></div>
          </div>
        </DeskWin>
        <DeskWin>
          {/* screen 4 = as live on main (3d449e4) */}
          <div style={{ flex: 1, minHeight: 0, display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", gap }}>
            <div style={framed}><Section fill><RestPanel /></Section></div>
            <div style={framed}><Section fill><TripList /></Section></div>
          </div>
        </DeskWin>
        <DeskWin>
          <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column", gap }}>
            <div style={{ ...framed, height: "auto", flex: "none" }}><Section fill><StatTiles /></Section></div>
            <div style={framed}>{fill("Insights", <InsightsBlock />)}</div>
          </div>
        </DeskWin>
      </div>
    </Page>
  );
}
