# SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
# SPDX-License-Identifier: GPL-3.0-only
"""Retrospective single-athlete deadlift baseline, recomputed from other dates."""
from __future__ import annotations

from collections import defaultdict
import math
from statistics import median

from .library import sensor_name
from .media import read_json
from .notebook import load_state


def paired_rows(meta, state, info):
    """Use a unique or explicitly selected set only. Times are real frame PTS."""
    chosen = state.get("sensor")
    candidates = [s for s in meta["sensors"] if not chosen or s["id"] == chosen]
    rows = [r for r in state["segments"] if r["status"] in ("review", "complete")]
    if (state["lift"] != "deadlift" or chosen == "none" or len(candidates) != 1 or
            not state["points"] or len(rows) != len(candidates[0]["values"])):
        return
    pts = info["pts"]
    for r, value in zip(rows, candidates[0]["values"], strict=True):
        rom, duration = value["rom"], value["duration"]
        if not rom or not 150 <= rom <= 1000 or not duration or duration <= 0:
            continue
        lo, hi = r["push"], r["top"]
        path = state["points"][lo:hi+1]
        up = pts[hi] - pts[lo]
        if not .4 <= up <= 5 or abs(duration-up) > min(.75, up*.5):
            continue
        if any(not q or q[2] < .62 for q in path) or path[0][1]-path[-1][1] < .08*info["h"]:
            continue
        for i, (a, b) in enumerate(zip(path, path[1:]), lo):
            dt = pts[i+1]-pts[i]
            if dt > .12 or math.dist(a[:2], b[:2]) > info["h"]*max(.045, 2.4*dt):
                break
        else:
            yield rom, duration-up


def aggregate(target, examples):
    """No weight by session size. Avoid pooling a different stance or variation."""
    if target["lift"] != "deadlift" or not target["date"] or not target["exercise"]:
        return None
    sessions = defaultdict(list)
    for meta, state, info in examples:
        date = meta["date"]
        if (not date or date == target["date"] or meta["lift"] != "deadlift" or
                sensor_name(meta["exercise"]) != sensor_name(target["exercise"])):
            continue
        for row in paired_rows(meta, state, info):
            sessions[date].append(row)
    if len(sessions) < 3:
        return None
    centre = median(median(r for r, _ in rows) for rows in sessions.values())
    days = {}
    for date, rows in sessions.items():
        clean = [(r, dt) for r, dt in rows if abs(r/centre-1) <= .1]
        if clean and len(clean)*2 > len(rows):
            days[date] = (median(r for r, _ in clean), median(dt for _, dt in clean), len(clean))
    n = sum(x[2] for x in days.values())
    if len(days) < 3 or n < 6 or len(days)*2 <= len(sessions):
        return None
    offsets = [x[1] for x in days.values()]
    shift = median(offsets)
    if abs(shift) > .65 or median(abs(t-shift) for t in offsets) > .15:
        return None
    return dict(rom=median(x[0] for x in days.values()), shift=shift, n=n, days=len(days),
                dates=sorted(days), exercise=target["exercise"])


def library_profile(target, items, paths, private, cache):
    """Read valid saved reviews first, then proposals. Never change an analysis."""
    def examples():
        for k, meta in items.items():
            if (meta["lift"] != "deadlift" or not meta["sensors"] or not meta["date"]
                    or meta["date"] == target["date"] or not meta["ready"]
                    or sensor_name(meta["exercise"]) != sensor_name(target["exercise"])):
                continue
            try:
                info = read_json(cache/k/"video.json")
                # Skip stale sources instead of recalculating a proxy here.
                if info and info["mtime"] == paths[k].stat().st_mtime_ns:
                    state = load_state(meta, info, private, cache)
                    yield meta, state, info
            except (OSError, ValueError, KeyError, TypeError, IndexError):
                continue

    return aggregate(target, examples())
