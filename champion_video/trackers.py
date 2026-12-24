# SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
# SPDX-License-Identifier: GPL-3.0-only
"""Local tracker profiles and explicit per-film associations, separate from RepOne."""
from __future__ import annotations

import math
import re
from . import validation
from .media import read_json, save_json
from .notebook import LOCK, Conflict, load_state, matched_sensor, check

NAMES = {"none": "", "repone": "RepOne", "vitruve": "Vitruve", "gymaware": "GymAware",
         "stance": "STANCE", "flex": "FLEX", "enode": "Enode", "other": "VBT"}
EXTERNAL = set(NAMES) - {"none", "repone"}


def selected(server):
    # Standalone installations start with video. Never alter existing RepOne choices.
    config = read_json(server.private / "tracker.json", {})
    name = config.get("source")
    if name in NAMES:
        return name
    from .library import project_mode
    use_repone = (project_mode(server.root) or (server.private / "repone/dates.json").exists()
                  or any(m.get("sensors") for m in server.items.values()))
    return "repone" if use_repone else "none"


def configure(server, data):
    with server.lock, LOCK:
        name = data["source"]
        check(name in NAMES)
        if data.get("previous") != selected(server):
            raise Conflict("sourceChanged")
        save_json(server.private / "tracker.json", {"source": name})
        return {"source": name}


def path_for(server, key, source):
    check(source in EXTERNAL and re.fullmatch(r"[a-f0-9]{24}", key))
    return server.private / "trackers" / source / (key + ".json")


def boundaries(state):
    return [[r["push"], r["top"]] for r in state["segments"] if r["status"] in ("complete", "review")]


def identity(meta, info):
    return [info["sha"], meta.get("lift"), meta.get("date"), meta.get("weight"), meta.get("unit"),
            meta.get("exercise"), meta.get("variant"), meta.get("reps")]


def available(server, meta, info, source):
    if source not in EXTERNAL or not info or meta.get("trial") in ("sealed", "blind"):
        return None
    item = read_json(path_for(server, meta["id"], source), None)
    if not item:
        return None
    if item.get("identity") != identity(meta, info):
        return dict(rev=item["rev"], stale=True)
    return {k: item[k] for k in ("rev", "values", "markers", "method")}


def present(server, meta, source, info=None):
    if source == "repone":
        return dict(meta, tracker=source)
    return dict(meta, tracker=source, sensors=[], paired=False, sensorWeek=None, profile=None,
                external=available(server, meta, info, source))


def checked_values(rows):
    check(isinstance(rows, list) and 1 <= len(rows) <= 80)
    result = []
    for i, row in enumerate(rows, 1):
        check(isinstance(row, dict))
        value = {"rep": i}
        for k in ("avg", "peak"):
            v = row.get(k)
            if v is not None:
                check(type(v) in (int, float) and math.isfinite(v) and 0 < v <= 10)
                v = round(v, 6)
                check(v > 0)
            value[k] = v
        check(value["avg"] or value["peak"])
        if value["avg"] and value["peak"]:
            check(value["peak"] >= value["avg"])
        result.append(value)
    return result


def associate(server, key, data):
    with server.lock, LOCK:
        source = selected(server)
        info, meta = server.info(key)
        if source != data["source"] or source not in EXTERNAL:
            raise Conflict("sourceChanged")
        visible = validation.display(server, meta, info=info)
        if visible.get("trial") in ("blind", "sealed"):
            raise Conflict("hiddenTrial")
        state = load_state(meta, info, server.private, server.cache)
        markers = boundaries(state)
        if (state["rev"] != data["rev"] or data.get("identity") != identity(meta, info)
                or data["markers"] != markers or state["lift"] != meta["lift"]):
            raise Conflict("filmChanged")
        path = path_for(server, key, source)
        prior = read_json(path, {})
        if data.get("linkRev") != prior.get("rev"):
            raise Conflict("filmChanged")
        rows = checked_values(data["values"])
        if len(rows) != len(markers) or (meta.get("reps") and meta["reps"] != len(rows)):
            raise Conflict("wrongCount")
        check(data["method"] in ("table", "manual"))
        save_json(path, dict(identity=identity(meta, info), rev=prior.get("rev", 0)+1, markers=markers,
                             values=rows, method=data["method"]))
        return available(server, visible, info, source)


def for_rep(server, meta, info, state, index):
    source = selected(server)
    if source == "repone":
        return matched_sensor(state, meta, index)
    if source == "none" or state["lift"] != meta["lift"]:
        return None, None
    link = available(server, meta, info, source)
    if not link or link.get("markers") != boundaries(state):
        return None, None
    valid = [i for i, r in enumerate(state["segments"]) if r["status"] in ("complete", "review")]
    if index not in valid or len(valid) != len(link["values"]):
        return None, None
    return dict(link, source=source, label=NAMES[source], number=None), link["values"][valid.index(index)]
