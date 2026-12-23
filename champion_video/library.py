# SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
# SPDX-License-Identifier: GPL-3.0-only
"""Read only the project video shelves, recent drop box and the matching week's sensor data."""
from __future__ import annotations

import csv
import hashlib
import json
import math
from pathlib import Path
import re

from . import CACHE, ROOT, PRIVATE
from .media import fingerprint, read_json

FORMATS = {".mp4", ".mov", ".m4v", ".webm", ".mkv"}
LIFTS = {"low bar squat": "squat", "comp bench": "bench", "sumo deadlift": "deadlift"}

# Exact synonyms seen in filenames and exports. Pauses, tempo, stance and
# equipment are intentionally not interchangeable. Keep the original label.
SENSOR_ALIASES = {
    "conv beltless deadlift": "beltless conv deadlift",
    "beltless conv dl": "beltless conv deadlift",
    "close grip bench press": "close grip bench",
    "tng bench press": "touch and go bench press",
    "low bar quat": "low bar squat",
    "ssb squar": "ssb squat",
}


def sensor_name(name):
    label = " ".join(name.lower().split())
    return SENSOR_ALIASES.get(label, label)


def number(value):
    try:
        x = float(value.replace(",", "."))
        return x if math.isfinite(x) else None
    except (ValueError, AttributeError):
        return None


def metadata(name):
    if name == "Simulation - squat - 2 reps":
        return dict(date=None,exercise="simulation",lift="squat",competition=False,unit="kg",
                    weight=None,reps=2,rpe=None,simulation=True)
    text = name.lower().replace("_", " ")
    date = re.match(r"(\d{4}-\d\d-\d\d)", text)
    body = text[10:].strip(" -") if date else text
    load = re.search(r"\b(\d+(?:[.,]\d+)?)\s*(lbs?|kgs?)\b", body)
    reps = re.search(r"(\d+)\s*reps?", body)
    effort = re.search(r"rpe\s*([0-9.,]+)", body)
    rpe = number(effort[1]) if effort else None
    if rpe and 50 <= rpe <= 99 and rpe % 10 == 5:
        rpe /= 10
    exercise = " ".join((body[:load.start()] if load else body).split()).strip(" -")
    if re.search(r"\bsqu(?:at|ar)\b|\bquat\b", exercise):
        lift = "squat"
    elif re.search(r"bench|spoto|tng|larsen|block press|pin press", exercise):
        lift = "bench"
    elif re.search(r"deadlift|\bdl\b", exercise):
        lift = "deadlift"
    else:
        lift = "other"
    weight = number(load[1]) if load else None
    unit = load[2][:2] if load else "lb"
    return dict(date=date[1] if date else None, exercise=exercise or name, lift=lift,
                competition=exercise in LIFTS, unit=unit, weight=weight,
                reps=int(reps[1]) if reps else None, rpe=rpe if rpe and rpe <= 10 else None)


def repone_index(path: Path):
    if not path.is_file():
        return {}
    grouped = {}
    with path.open(encoding="utf-8-sig", newline="", errors="replace") as f:
        for row in csv.DictReader(f):
            tm = row.get("Workout Start Time", "")
            if not tm or not (row.get("Rep") or "").isdigit():
                continue
            name = (row.get("Exercise") or "").lower().strip()
            key = (tm[:10], sensor_name(name),
                   number(row.get("Weight")), (row.get("Metric") or "")[:2].lower())
            sets = grouped.setdefault(key, {})
            identity = (tm, row.get("Set"), name)
            item = sets.setdefault(identity, dict(number=row.get("Set"), time=tm,
                                                    rpe=row.get("Set RPE"), values=[]))
            val = dict(rep=int(row["Rep"]))
            for field, col in (("avg", "Avg Velocity (m/s)"), ("rom", "Range of Motion (mm)"),
                               ("peak", "Peak Velocity (m/s)"), ("duration", "Duration of rep (sec)")):
                val[field] = number(row.get("Concentric "+col))
            item["values"].append(val)
    for sets in grouped.values():
        for item in sets.values():
            item["values"].sort(key=lambda x: x["rep"])
            item["id"] = hashlib.sha256(json.dumps(item, sort_keys=True).encode()).hexdigest()[:16]
    return grouped


def matches(meta, sensor):
    weight = meta["weight"]
    if not weight:
        return []
    def candidates(w):
        key = (meta["date"], sensor_name(meta["exercise"]), w, meta["unit"])
        return [s for s in sensor.get(key, {}).values() if meta["reps"] and
                [p["rep"] for p in s["values"]] == list(range(1, meta["reps"]+1))]
    if weight > 1500:
        # The existing file intake may remove the decimal point. Require a sensor match.
        meta["weight"] = None
        if candidates(weight/10):
            meta["weight"] = weight/10
            meta["decimalVerified"] = True
        else:
            return []
    return candidates(meta["weight"])


def project_mode(root):
    return (root/"weekly").is_dir() and (root/"data/config/training_periods.json").is_file()


def inbox(root):
    return root / ("A_DEPOSER_ICI" if project_mode(root) else "videos")


def catalog(root=ROOT, cache=CACHE, private=PRIVATE):
    paths, groups = {}, {}
    periods = read_json(root / "data/config/training_periods.json", {})
    windows = {w.get("folder",w["id"].replace("_program_w", "-W")): w
               for b in periods.get("blocks", []) for w in b["training_weeks"]}
    shelves = [(week / "videos", week) for week in sorted((root/"weekly").glob("20??-W??"), reverse=True)
               if re.fullmatch(r"20\d\d-W\d\d", week.name)]
    shelves.append((inbox(root), None))
    # Exports are cumulative. Retain just one snapshot per date, never
    # concatenate sets from multiple copies or replace a partial session.
    later = {}
    for shelf, week in shelves:
        if not shelf.is_dir() or not shelf.resolve().is_relative_to(root.resolve()):
            continue
        source = week / "data/repone_export.csv" if week else shelf / "repone_export.csv"
        sensors = repone_index(source) if week or not project_mode(root) else {}
        by_date = {}
        if week:
            for key, sets in sensors.items():
                by_date.setdefault(key[0], {})[key] = sets
        inspection = read_json(week / "notes/video_inspection.json", {}) if week else {}
        observations = {r.get("file"):r for r in inspection.get("videos", [])}
        for path in sorted(shelf.iterdir()):
            if (path.suffix.lower() not in FORMATS or not path.is_file() or path.is_symlink()
                    or path.name.startswith(".") or path.stat().st_size < 1024
                    or not path.resolve().is_relative_to(shelf.resolve())):
                continue
            key = fingerprint(path)
            if key in paths:
                continue
            paths[key] = path
            item = metadata(path.stem)
            override = read_json(private/"series"/(key+".json"), {})
            if override:
                item.update(override)
                item["competition"] = LIFTS.get(item["exercise"]) == item["lift"]
            window = windows.get(week.name) if week else None
            if window and item["date"] and not window["start_date"] <= item["date"] <= window["end_date"]:
                item["dateWarning"] = item["date"]
                item["date"] = None
            row = observations.get(path.relative_to(root).as_posix(), {})
            date = item["date"]
            sensor_week = week.name if week else ""
            source_index = sensors
            if week and date not in by_date and date in later:
                sensor_week, source_index = later[date]
            item.update(id=key, file=path.name, week=week.name if week else "",
                        projectPath=path.relative_to(root).as_posix(),
                        ready=(cache/key/"video.json").exists() and (cache/key/"video.mp4").exists(),
                        suggested=(cache/key/"suggestion.json").exists() or (cache/key/"detected.json").exists(),
                        fact=row.get("visible_facts") if row.get("status") == "visually_inspected" else None,
                        analysed=(private/"tracked"/(key+".json")).exists(),
                        factSha=row.get("sha256"), sensors=matches(item, source_index), sensorWeek=sensor_week)
            groups[key] = item
        for date, index in by_date.items():
            later[date] = (week.name, index)
    return paths, dict(sorted(groups.items(), key=lambda pair: pair[1]["date"] or "", reverse=True))
