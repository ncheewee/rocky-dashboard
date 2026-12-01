#!/usr/bin/env python3
"""Build the UI data contract src/data/dashboard.json from the pipeline output.

Inputs (in $ROCKY_DATA_DIR, default ./data-raw; never committed):
  dashboard_data.json  from scripts/build_dashboard_data.py
  sessions.json        charging sessions from MNL receipts (receipt handling: see README "Refresh data")
Output:
  src/data/dashboard.json   (committed; the only data the UI reads; schema = src/data/types.ts)

Usage:
  python3 scripts/build_ui_data.py [--today YYYY-MM-DD] [--updated "24 Nov 2026"] [--check]
--today   last data day shown (Monday refresh: the Sunday before). Default: the value already in the JSON.
--updated the "updated" stamp. Default: today's date (SGT) when the data changed, else unchanged.
--check   print which keys would change and exit without writing.

Ported from the Grok Bot canvas generator (page_constants.py): same values, emitted as JSON instead of TS.
"""
import json, sys, os, datetime as dt
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
D = Path(os.environ.get("ROCKY_DATA_DIR") or ROOT / "data-raw")
OUT = ROOT / "src" / "data" / "dashboard.json"
SCHEMA_VERSION = 1
START = "2026-11-11"          # dashboard start date (first day shown)
DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]


def g(x):  # 7.0 -> "7", 6.82 -> "6.82"
    return f"{x:g}" if isinstance(x, (int, float)) else str(x)


def day(iso):  # "Wed 11 Nov"
    d = dt.date.fromisoformat(iso[:10]); return f"{DOW[d.weekday()]} {d.day} {MON[d.month-1]}"


def hm(iso): return iso[11:16]


def thin_soc(ser, G=10):
    """5-min SOC series -> UI points: keep state changes, both sides of gaps > 10 min, and one point per 15 min."""
    out, lk = [], None
    for i, (m, s, st) in enumerate(ser):
        p = ser[i-1] if i else None; n = ser[i+1] if i + 1 < len(ser) else None
        if not p or not n or st != p[2] or st != n[2] or m - p[0] > G or n[0] - m > G or m - lk >= 15:
            out.append(f"{m},{s},{st}"); lk = m
    return out


def build(data, sessions, today, updated):
    x = data["xpeng"]; k = x["kpis"]; C = {}
    start = START
    dto = dt.date.fromisoformat(k["data_to"][:10])
    C["UPDATED"] = updated
    C["READINGS_TO"] = f"{dto.day} {MON[dto.month-1]}"
    C["TODAY"] = today
    C["START_DATE"] = START
    C["DELIVERY"] = data["assumptions"]["delivery"]
    C["WARRANTY_Y8"] = "2034-11-10"    # XPENG SG manual: SOH >= 70% at 8 yr / 160,000 km
    C["WARRANTY_END"] = "2036-11-10"   # SOH >= 62% at 10 yr / 200,000 km (extended 2-yr battery warranty)
    C["WEEKLY"] = [{"label": w["week"], "km": w["km"], "kwh": w["kwh"], "kwhEst": w["kwh_est"], "cost": w["cost"], "costEst": w["cost_est"], "pending": w["pending"]} for w in data["weekly"]]
    C["MONTHLY"] = [{"label": m["month"], "short": m["short"], "km": m["km"], "kwh": m["kwh"], "kwhEst": m["kwh_est"], "cost": m["cost"], "costEst": m["cost_est"], "pending": m["pending"]} for m in data["monthly"]]

    # kWh USED driving per day (XPENG pack energy while moving; not kWh charged) — None when the day has no XPENG data
    xdaily = {r["date"]: r for r in (data.get("xpeng") or {}).get("daily", []) if r.get("has_data")}

    def dl(r):
        d = dt.date.fromisoformat(r["date"])
        xr = xdaily.get(r["date"])
        used = round(xr["kwh_driving"], 2) if xr and xr.get("kwh_driving") is not None else None
        return {"date": r["date"], "label": f"{DOW[d.weekday()]} {d.day}", "short": str(d.day), "km": r["km"], "src": r["km_source"], "kwh": r["kwh"], "kwhEst": r["kwh_est"], "cost": r["cost"], "costEst": r["cost_est"], "pending": r["pending"], "kwhUsed": used}
    C["DAILY"] = [dl(r) for r in data["daily"] if r["date"] <= today]
    sx = data["soh_xpeng"]
    # health basis: rated pack (71.2 kWh) = 100%; pctNew = vs first measured capacity
    C["SOH_RATED_KWH"] = sx["rated_kwh"]
    C["SOH"] = [{"date": p["date"], "rel": p["soh_rated_pct"], "pctNew": p["soh_rel_pct"], "kwh": p["kwh_per_100pct"], "lo": p["soh_rated_lo"], "hi": p["soh_rated_hi"]} for p in sx["points"]]
    C["SOC_RAW"] = ";".join(thin_soc(x["soc_series"]))
    C["SOC_DAYS"] = k["days"]
    # charges: export charge + receipts (sessions starting from 2 h before to the charge end), newest last
    rows = []
    ov = {o["start"]: o for o in x.get("charge_receipt_overlay", [])}
    for c in x["charges"]:
        if c["start"][:10] < start: continue
        cs, ce = dt.datetime.fromisoformat(c["start"]), dt.datetime.fromisoformat(c["end"])
        ss = [s for s in sessions if s.get("kwh") and cs - dt.timedelta(hours=2) <= dt.datetime.fromisoformat(s["start"]) <= ce]
        kwh = round(sum(s["kwh"] for s in ss), 2); sgd = round(sum(s.get("amount_sgd") or 0 for s in ss), 2)
        prof = [p[1] for p in c["profile_15min_kw"]]
        o = ov.get(c["start"])
        row = {"date": c["start"][:10], "label": day(c["start"]), "tag": c["type"], "live": False, "socFrom": c["soc_start"], "socTo": c["soc_end"]}
        if o and o.get("final_soc_pending"):
            unplug = o["unplug"]; plugged = round((dt.datetime.fromisoformat(unplug) - cs).total_seconds() / 3600, 1)
            st = [["Billed", f"{kwh:.2f} kWh"], ["Cost", f"S${sgd:.2f}"], ["Plugged in", f"{g(plugged)} h"], ["Unplugged", hm(unplug)], ["Peak / avg", f"{g(c['peak_kw'])} / {g(round(o['kwh_billed'] / ((dt.datetime.fromisoformat(unplug) - cs).total_seconds() / 3600), 2))} kW"], ["Pack max (to 23:59)", f"{g(c['pack_temp_max_c'])} °C"]]
            row.update({"time": f"{hm(c['start'])}–{hm(unplug)}", "socNote": f"at {hm(o['export_end'])}", "coverage": o["coverage"], "finalPending": True})
        else:
            st = [["Billed", f"{kwh:.2f} kWh"], ["Cost", f"S${sgd:.2f}"], ["Into pack", f"{g(c['kwh_into_pack'])} kWh"], ["Efficiency", f"{g(c['efficiency_pct'])}%"], ["Peak / avg", f"{g(c['peak_kw'])} / {g(c['avg_kw'])} kW"], ["Charging", f"{g(c['duration_h'])} h"], ["Pack max", f"{g(c['pack_temp_max_c'])} °C"], ["Per 100%", f"{g(c['implied_capacity_kwh'])} kWh"]]
            row.update({"time": f"{hm(c['start'])}–{hm(c['end'])}", "socNote": ""})
        sites = sorted({s["site"] for s in ss if s.get("site")})   # development name only (parse_mnl_receipt.py)
        if sites: row["site"] = " / ".join(sites)
        row.update({"profile": prof, "stats": st})
        rows.append(row)
    C["CHARGES"] = rows
    C["SPEED"] = [{"band": b["bin_kmh"], "time": b["time_pct"], "km": b["km_pct"], "eff": b["kwh_per_100km"]} for b in x["speed_bins"]]
    C["DRIVE_MIN"] = {d: v for d, v in x["drive_min_by_date_hour"].items() if start <= d <= today}
    tr = lambda t: {"when": f"{day(t['start'])} · {hm(t['start'])}", "km": t["km"], "min": t["duration_min"], "eff": t["kwh_per_100km"], "max": t["max_kmh"], "avg": t["moving_avg_kmh"]}
    C["TRIPS_LONGEST"] = [tr(t) for t in x["trips_longest"]]
    C["TRIPS_RECENT"] = [tr(t) for t in x["trips_recent"]]
    ins = list(x["insights"])
    tc0 = x["tyres_cold"][-1]; tv0 = [tc0["fl"], tc0["fr"], tc0["rl"], tc0["rr"]]; h0 = x["tyres_hot_latest"]; hv0 = [h0["fl"], h0["fr"], h0["rl"], h0["rr"]]
    td0 = dt.date.fromisoformat(tc0["t"][:10])
    cold0 = f"{tv0[0]:.2f}" if len(set(tv0)) == 1 else f"{min(tv0):.2f}–{max(tv0):.2f}"
    ins = [f"Tyres {k['tyre_kpa_delivery'] / 100:.2f} bar at handover; now {cold0} bar cold ({td0.day} {MON[td0.month-1]}) vs the {g(x['tyre_placard_bar'])} bar cold placard, {min(hv0):.2f}–{max(hv0):.2f} when warm."
           if t.startswith("Tyres went from") else t for t in ins]
    C["INSIGHTS"] = ins
    # KPI tiles
    pts = sx["points"]; last = pts[-1]
    rec = [s for s in sessions if s.get("amount_sgd") and s["start"][:10] >= start]
    pend = [s for s in sessions if s.get("pending") and s["start"][:10] >= start]
    spent = sum(s["amount_sgd"] for s in rec) + sum(s.get("amount_estimate_sgd") or 0 for s in pend)
    kwh_all = sum(s["kwh"] for s in rec)
    spent_note = f"{kwh_all:.2f} kWh · {len(rec)} receipts" if not pend else f"S${sum(s['amount_sgd'] for s in rec):.2f} + S${sum(s.get('amount_estimate_sgd') or 0 for s in pend):.2f} pending"
    T = [
        ("route", "#2F80ED", f'{g(k["km_since_start"])} km', None, "Driven since 11 Nov", f'odometer · {round(k["km_per_day"])} km a day'),
        ("bolt", "#00A3B4", f'{g(k["kwh_per_100km_driving"])}', "kWh/100 km", "Efficiency", f'measured · {g(k["kwh_per_100km_incl_parked_awake"])} incl. parked'),
        ("range", "#27AE60", f'{g(k["real_full_range_km"])} km', None, "Real full range", "vs 520 km WLTP"),
        ("coin", "#F2994A", f'S${k["sgd_per_100km_est"]:.2f}', None, "Per 100 km", "est. at S$0.58 per kWh"),
        ("gauge", "#6C5CE7", f'{g(k["odometer_km"])} km', None, "Odometer", f'at {C["READINGS_TO"]}'),
        ("regen", "#16A085", f'{round(k["regen_share_pct"])}%', None, "Regen share", f'{g(k["regen_kwh"])} kWh recovered'),
        ("battery", "#9B51E0", f'{g(last["soh_rated_pct"])}%', None, "Battery health", f'{g(last["kwh_per_100pct"])} kWh · {g(last["soh_rel_pct"])}% of new'),
        ("plug", "#EB5757", f"S${spent:.2f}", None, "Spent charging", spent_note),
    ]
    C["TILES"] = [dict({"icon": i, "color": c, "value": v}, **({"unit": u} if u else {}), label=l, note=n) for i, c, v, u, l, n in T]
    tc = x["tyres_cold"][-1]; tv = [tc["fl"], tc["fr"], tc["rl"], tc["rr"]]
    tval = f"{tv[0]:.2f} bar" if len(set(tv)) == 1 else f"{min(tv):.2f}–{max(tv):.2f} bar"
    td = dt.date.fromisoformat(tc["t"][:10]); gt = k["gear_time_pct"]; dr = k["doors_opened"]
    S = [("Top speed", f'{g(k["top_speed_kmh"])} km/h', f'{day(k["top_speed_at"])} {hm(k["top_speed_at"])}'),
         ("Peak power", f'{g(k["max_drive_kw"])} kW', f'{g(k["max_regen_kw"])} kW regen · {g(k["max_motor_torque_nm"])} Nm'),
         ("0–50 km/h", f'{k["best_0_50_s"]} s', "best run"),
         ("Harsh events", f'{k["harsh_accel"]} / {k["harsh_brake"]}', f'accel / brake in {g(k["km_since_start"])} km'),
         ("Tyres", tval, f"cold {td.day} {MON[td.month-1]} · placard {g(x['tyre_placard_bar'])} cold"),
         ("Battery temp", f'{g(k["pack_temp_min_c"])}–{g(k["pack_temp_max_c"])} °C', f'cell spread {g(k["pack_temp_spread_max_c"])} °C'),
         ("Sleep drain", f'{k["phantom_soc_pct_per_day"]:.2f}%', f'SOC a day · {g(k["asleep_hours"])} h asleep'),
         ("Charge efficiency", f'{round(k["ac_charge_efficiency_pct"])}%', "wall to pack"),
         ("Trips", f'{k["trips"]}', f'{g(k["drive_hours"])} h · {g(k["avg_trip_km"])} km avg'),
         ("Gear time", f'D {g(gt["D"])}%', f'P {g(gt["P"])}% · R {g(gt["R"])}%'),
         ("Night wake-ups", f'{k["night_wakes_00_06"]}', f'00:00–06:00 · {k["short_wakes"]} short wakes'),
         ("Doors opened", f'{dr["driver"]}', f'driver · passenger {dr["front_passenger"]} · rear {dr["rear_left"]} / {dr["rear_right"]}')]
    C["STATS"] = [{"label": a, "value": b, "note": c} for a, b, c in S]
    C["DRIVES"] = x["drives"]
    C["EFF_DAY"] = x["eff_by_date"]
    eb = x["eff_bins"]; C["EFF_BINS"] = {"avg": eb["avg"], "greenBelow": eb["green_below"], "redFrom": eb["red_from"]}
    C["RESTS"] = [[r["date"][5:], r["start"], int(r["min"]), r["kwh"], r["sgd"], r["avg_kw"]] for r in x["rests"]]
    rs = x["rest_summary"]; C["REST_SUM"] = {"rests": rs["rests"], "hours": rs["hours"], "kwh": rs["kwh"], "sgd": rs["sgd"], "avgKw": rs["avg_kw"]}
    C["TYRE_COLD"] = [[t["t"], t["fl"], t["fr"], t["rl"], t["rr"]] for t in x["tyres_cold"]]
    h = x["tyres_hot_latest"]; hv = [h["fl"], h["fr"], h["rl"], h["rr"]]
    C["TYRE_HOT"] = {"date": h["date"], "lo": min(hv), "hi": max(hv)}
    ds = x["driving_style"]; trips = ds["trips"]
    C["STYLE_TRIPS"] = [[int(t["pedal_p95"]), t["brake_p99"], (int(t["km"]) if float(t["km"]).is_integer() else t["km"]), t["harsh"]] for t in trips]
    C["STYLE_PEAK"] = [[int(t["pedal_max"]), t["start"][5:16].replace("T", " ")] for t in trips]
    cc = ds["cluster_check"]
    C["STYLE"] = {"heavyPct": ds["heavy_pedal_pct"], "pedalP95": ds["pedal_p95"], "harshPer100": ds["harsh_per_100km"], "harshAcc": ds["harsh_accel"], "harshBrk": ds["harsh_brake"], "latG": ds["lat_g_p98_est"], "latGMax": ds["lat_g_max_est"], "brakePct": ds["brake_pct_moving"], "brakeP99": ds["brake_p99_ms2"], "silhouette": cc["silhouette"], "distinct": bool(cc["distinct"])}
    C["WEEKS"], C["TRENDS"] = weeks(data, sessions, today, C)
    return C


def wlabel(a, b):  # "11–15 Nov" / "30 Nov – 6 Dec"
    a, b = dt.date.fromisoformat(a), dt.date.fromisoformat(b)
    return f"{a.day}–{b.day} {MON[b.month-1]}" if a.month == b.month else f"{a.day} {MON[a.month-1]} – {b.day} {MON[b.month-1]}"


def weeks(data, sessions, today, C):
    """Mon–Sun weeks from START to TODAY for the "Last week" / "Overall" views. A week is partial when it has fewer
    than 7 days of XPENG data (e.g. 11–15 Nov: the dashboard starts on a Wednesday); partial weeks are shown but are
    never a week-on-week baseline or a best/worst week."""
    x = data["xpeng"]; k = x["kpis"]
    xw = {w["start"]: w for w in x.get("weeks", [])}
    xd = {r["date"]: r for r in x.get("daily", [])}
    ui_days = {r["date"]: r for r in data["daily"] if START <= r["date"] <= today}
    buckets = {w["monday"]: w for w in data["weekly"]}
    trips = [t for t in x.get("trips", []) if START <= t["date"] <= today]
    ac_eff = (k.get("ac_charge_efficiency_pct") or 88) / 100; PRICE = 0.58
    soh = data["soh_xpeng"]["points"]
    cold = x["tyres_cold"]; rests = x["rests"]
    rd = lambda v, n=1: None if v is None else round(v, n)
    out = []
    m0 = dt.date.fromisoformat(START); m0 -= dt.timedelta(days=m0.weekday())
    end_all = dt.date.fromisoformat(today)
    while m0 <= end_all:
        ws, we = m0.isoformat(), (m0 + dt.timedelta(days=6)).isoformat()
        days = [d for d in (ui_days.get((m0 + dt.timedelta(days=i)).isoformat()) for i in range(7)) if d]
        xdays = [xd[d["date"]] for d in days if d["date"] in xd and xd[d["date"]].get("has_data")]
        f0 = days[0]["date"] if days else ws; f1 = days[-1]["date"] if days else we
        xw_ = xw.get(ws, {})
        tw = [t for t in trips if ws <= t["date"] <= we]
        km = None if any(d["km"] is None for d in days) else sum(d["km"] for d in days)
        kmi = xw_.get("km_int") or 0
        net = xw_.get("kwh_net"); prk = xw_.get("kwh_parked") or 0
        kwh100 = net / kmi * 100 if net is not None and kmi else None
        kwh100a = (net + prk) / kmi * 100 if net is not None and kmi else None
        ss = [s_ for s_ in sessions if ws <= s_["start"][:10] <= we and s_["start"][:10] >= START and (s_.get("kwh") or s_.get("amount_sgd") or s_.get("pending"))]
        spend = sum(s_.get("amount_sgd") or s_.get("amount_estimate_sgd") or 0 for s_ in ss)
        sp = [p_ for p_ in soh if ws <= p_["date"] <= we]
        tc = [t for t in cold if ws <= t["t"][:10] <= we]
        sd = sum((t["soc_start"] - t["soc_end"]) for t in tw if t.get("soc_start") is not None and t.get("soc_end") is not None)
        tkm = sum(t["km"] for t in tw)
        odo = max([xd[d["date"]]["odo_eod"] for d in days if d["date"] in xd and xd[d["date"]].get("odo_eod")] or [None], key=lambda v: v or 0)
        ha, hb = xw_.get("harsh_accel", 0), xw_.get("harsh_brake", 0)
        top = max(tw, key=lambda t: t["max_kmh"] or 0) if tw else None
        b = buckets.get(ws, {})
        tr = lambda t: {"when": f"{day(t['start'])} · {hm(t['start'])}", "km": t["km"], "min": t["duration_min"], "eff": t["kwh_per_100km"], "max": t["max_kmh"], "avg": t["moving_avg_kmh"]}
        wr = [r for r in rests if ws <= r["date"] <= we]
        w = {"start": ws, "end": we, "from": f0, "to": f1, "label": wlabel(f0, f1), "partial": len(xdays) < 7,
             "days": len(xdays), "km": km, "kmInt": rd(kmi), "drives": len(tw), "driveH": xw_.get("drive_h"),
             "kwh100": rd(kwh100), "kwh100All": rd(kwh100a), "sgd100": rd(kwh100a / ac_eff * PRICE, 2) if kwh100a else None,
             "regenPct": rd(xw_["kwh_regen"] / xw_["kwh_out"] * 100, 0) if xw_.get("kwh_out") else None, "regenKwh": xw_.get("kwh_regen"),
             "harshAcc": ha, "harshBrk": hb, "harsh100": rd((ha + hb) / kmi * 100) if kmi else None,
             "style": {"heavyPct": xw_.get("heavy_pedal_pct"), "pedalP95": xw_.get("pedal_p95"), "latG": xw_.get("lat_g_p98_est"), "latGMax": xw_.get("lat_g_max_est"),
                       "brakePct": xw_.get("brake_pct_moving"), "brakeP99": xw_.get("brake_p99_ms2")},
             "topKmh": top["max_kmh"] if top else None, "topAt": day(top["start"]) if top else None,   # trip day (the exact instant is in STATS for the overall top)
             "charges": len(ss), "kwhBilled": rd(sum(s_.get("kwh") or s_.get("kwh_estimate") or 0 for s_ in ss), 2), "spend": rd(spend, 2),
             "pending": any(s_.get("pending") for s_ in ss), "sites": sorted({s_["site"] for s_ in ss if s_.get("site")}),
             "kwh": b.get("kwh", 0.0), "kwhEst": b.get("kwh_est", 0.0), "cost": b.get("cost", 0.0), "costEst": b.get("cost_est", 0.0),
             "soh": ({"date": sp[-1]["date"], "rel": sp[-1]["soh_rated_pct"], "pctNew": sp[-1]["soh_rel_pct"], "kwh": sp[-1]["kwh_per_100pct"]} if sp else None),
             # real full-charge range this week: km / SOC used (only with >= 20 SOC points used, like the overall tile)
             "rangeKm": round(tkm / sd * 100) if sd >= 20 else None, "odo": odo,
             "tyre": ([tc[-1]["t"], tc[-1]["fl"], tc[-1]["fr"], tc[-1]["rl"], tc[-1]["rr"]] if tc else None),
             "speed": [{"band": b_["bin_kmh"], "time": b_["time_pct"], "km": b_["km_pct"], "kmAbs": b_["km"], "eff": b_["kwh_per_100km"]} for b_ in xw_.get("speed_bins", [])],
             "trips": [tr(t) for t in sorted(tw, key=lambda t: -t["km"])[:10]],
             "rests": {"rests": len(wr), "hours": rd(sum(r["min"] for r in wr) / 60), "kwh": rd(sum(r["kwh"] for r in wr), 2),
                       "sgd": rd(sum(r["kwh"] for r in wr) * PRICE, 2), "avgKw": rd(sum(r["kwh"] for r in wr) / (sum(r["min"] for r in wr) / 60), 2) if wr else None}}
        # week highlights (label / value / note)
        n = []
        if tw:
            lt = max(tw, key=lambda t: t["km"]); n.append({"label": "Longest drive", "value": f"{g(lt['km'])} km", "note": f"{day(lt['start'])} · {g(lt['kwh_per_100km'])} kWh/100 km"})
        if top: n.append({"label": "Top speed", "value": f"{g(top['max_kmh'])} km/h", "note": w["topAt"]})
        kd = [d for d in days if d["km"] is not None]
        if kd:
            bd = max(kd, key=lambda d: d["km"]); n.append({"label": "Busiest day", "value": f"{g(bd['km'])} km", "note": day(bd["date"])})
        cw = [c for c in C["CHARGES"] if ws <= c["date"] <= we]
        if ss:
            n.append({"label": "Charging", "value": f"{len(ss)} session{'s' if len(ss) > 1 else ''}",
                      "note": " · ".join([f"{w['kwhBilled']:g} kWh"] + [f"{c['socFrom']}→{c['socTo']}%" for c in cw] + w["sites"])})
        else:
            n.append({"label": "Charging", "value": "none", "note": "no session this week"})
        if tc:
            v = [tc[-1][q] for q in ("fl", "fr", "rl", "rr")]
            n.append({"label": "Tyres (cold)", "value": f"{min(v):.2f}–{max(v):.2f} bar" if min(v) != max(v) else f"{v[0]:.2f} bar", "note": day(tc[-1]["t"])})
        if wr: n.append({"label": "Aircon rests", "value": f"{w['rests']['hours']:g} h", "note": f"{len(wr)} rests · {w['rests']['kwh']:g} kWh"})
        w["notes"] = n
        out.append(w)
        m0 += dt.timedelta(days=7)
    # overall trends
    full = [w for w in out if not w["partial"] and w["kwh100"] is not None]
    T = []
    if full:
        b_, w_ = min(full, key=lambda w: w["kwh100"]), max(full, key=lambda w: w["kwh100"])
        T.append({"label": "Best week", "value": f"{b_['kwh100']:g} kWh/100 km", "note": f"{b_['label']} · {g(b_['km'])} km"})
        if len(full) > 1: T.append({"label": "Worst week", "value": f"{w_['kwh100']:g} kWh/100 km", "note": f"{w_['label']} · {g(w_['km'])} km"})
        bk = max(full, key=lambda w: w["km"] or 0); T.append({"label": "Most driven", "value": f"{g(bk['km'])} km", "note": f"{bk['label']} · {bk['drives']} drives"})
    sb = [s_ for s_ in x["speed_bins"] if s_["kwh_per_100km"] and s_["km_pct"] >= 5]   # >= 5% of the km: no 100+ km/h artefact
    if sb:
        e = min(sb, key=lambda s_: s_["kwh_per_100km"])
        T.append({"label": "Most efficient speed", "value": f"{e['bin_kmh'].replace('-', '–')} km/h", "note": f"{e['kwh_per_100km']:g} kWh/100 km · {e['km_pct']:g}% of km"})
    ch = sorted([s_ for s_ in sessions if s_["start"][:10] >= START and (s_.get("kwh") or s_.get("pending"))], key=lambda s_: s_["start"])
    big = [s_ for s_ in ch if (s_.get("kwh") or s_.get("kwh_estimate") or 0) >= 20]
    if len(big) >= 2:
        t_ = [dt.datetime.fromisoformat(s_["start"]) for s_ in big]
        gap = sum((t_[i + 1] - t_[i]).total_seconds() for i in range(len(t_) - 1)) / (len(t_) - 1) / 86400
        hrs = sorted(t.hour + t.minute / 60 for t in t_); mid = (hrs[(len(hrs) - 1) // 2] + hrs[len(hrs) // 2]) / 2
        sites = sorted({s_.get("site") for s_ in ch if s_.get("site")})
        T.append({"label": "Charging habit", "value": f"every {gap:.1f} days", "note": " · ".join([f"{len(big)} overnight charges", f"plug-in ~{int(mid):02d}:{int(mid % 1 * 60):02d}"] + sites)})
    if len(cold) >= 2:
        av = lambda t: sum(t[q] for q in ("fl", "fr", "rl", "rr")) / 4
        a, z = cold[0], cold[-1]; dd = (dt.date.fromisoformat(z["t"][:10]) - dt.date.fromisoformat(a["t"][:10])).days
        T.append({"label": "Tyre drift (cold)", "value": f"{av(a):.2f} → {av(z):.2f} bar", "note": f"{av(z) - av(a):+.2f} bar in {dd} days · 4-wheel average"})
    if len(soh) >= 2:
        T.append({"label": "Battery health", "value": f"{soh[0]['soh_rated_pct']:g}% → {soh[-1]['soh_rated_pct']:g}%", "note": f"{len(soh)} full-charge readings · ±1.5 pt each"})
    return out, T


def main():
    a = sys.argv[1:]
    opt = lambda key, d=None: a[a.index(key) + 1] if key in a else d
    old = json.load(open(OUT)) if OUT.exists() else {}
    today = opt("--today", old.get("TODAY"))
    if not today: sys.exit("--today YYYY-MM-DD is required on the first run")
    data = json.load(open(D / "dashboard_data.json")); sessions = json.load(open(D / "sessions.json"))
    last_receipt = max(
        (s["start"][:10] for s in sessions if s.get("kwh") or s.get("amount_sgd") or s.get("kwh_estimate") or s.get("amount_estimate_sgd")),
        default=today,
    )
    today = max(today, last_receipt)  # combo kWh/S$ follow receipts even after the XPENG export
    C = build(data, sessions, today, old.get("UPDATED", ""))
    changed = [key for key in C if key != "UPDATED" and C[key] != old.get(key)]
    now = dt.datetime.now(dt.timezone(dt.timedelta(hours=8))).date()
    C["UPDATED"] = opt("--updated") or (f"{now.day} {MON[now.month-1]} {now.year}" if changed or not old else old["UPDATED"])
    out = {"schemaVersion": SCHEMA_VERSION, **C}
    for key in out:
        print(f"{key}: {'CHANGED' if out[key] != old.get(key) else 'same'}")
    if "--check" in a: return
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n")
    print(f"wrote {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
