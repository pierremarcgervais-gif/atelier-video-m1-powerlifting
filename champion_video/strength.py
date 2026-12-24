# SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
# SPDX-License-Identifier: GPL-3.0-only
"""Local training history. Never query unopened videos, run detection or join on weight alone."""
from math import dist
import re

from . import validation
from .media import read_json, save_json, signature, _locks
from .notebook import LOCK, check, Conflict, load_state, matched_sensor
import threading

LIFTS = ("squat", "bench", "deadlift")
FIELDS = ("id", "date", "lift", "exercise", "variant", "occasion", "weight", "unit", "reps", "rpe")


def settings(server, data=None):
    path = server.private / "strength.json"
    with LOCK:
        current = read_json(path, {"rev": 0, "unit": "kg", "goals": {}})
        if data is None:
            return current
        if data["rev"] != current["rev"]:
            raise Conflict("Profil modifié ailleurs. Rouvre Performance.")
        check(data["unit"] in ("kg", "lb"))
        clean = dict(rev=current["rev"] + 1, unit=data["unit"], goals={})
        for lift in LIFTS:
            goal = data["goals"][lift]
            for k in ("best", "target"):
                value = goal.get(k)
                check(value is None or type(value) in (int, float) and 0 < value <= 2000)
            clean["goals"][lift] = {k: goal.get(k) for k in ("best", "target")}
        save_json(path, clean)
        return clean


def video_means(info, state, segments):
    """Only confirmed segments with an uninterrupted, manually calibrated path."""
    scale = state.get("scale")
    if not scale or not state.get("points") or not segments:
        return
    ratio = scale["mm"] / 1000 / dist(*scale["pts"])
    means = []
    for seg in segments:
        if seg["status"] != "complete":
            return
        a, b = seg["push"], seg["top"]
        pts, path = info["pts"], state["points"]
        if b <= a or not path[a]:
            return
        for i in range(a+1, b+1):
            dt = pts[i] - pts[i-1]
            if (not path[i] or not 0 < dt <= .12 or
                    dist(path[i][:2], path[i-1][:2]) > info["h"] * max(.045, 2.4*dt)):
                return
        value = ratio * (path[a][1] - path[b][1]) / (pts[b]-pts[a])
        if not .02 < value < 3:
            return
        means.append(round(value, 5))
    return means


def record(server, meta, info):
    row = {k: meta.get(k) for k in FIELDS}
    if not info or not meta.get("reps"):
        return row
    state = load_state(meta, info, server.private, server.cache)
    if state["lift"] != meta["lift"]:
        return row
    segments = [r for r in state["segments"] if r["status"] in ("review", "complete")]
    if not segments or len(segments) != meta.get("reps"):
        return row
    selected = matched_sensor(state, meta, state["segments"].index(segments[0]))[0]
    if selected:
        means = [r.get("avg") for r in selected["values"]]
        if all(type(x) in (int, float) and .02 < x < 3 for x in means):
            row.update(sensor=selected["id"], repone=means)
    from . import trackers
    for device in sorted(trackers.EXTERNAL):
        link = trackers.available(server, meta, info, device)
        if link and link.get("markers") == trackers.boundaries(state):
            values = [item.get("avg") for item in link["values"]]
            if len(values) == len(segments) and all(type(v) in (int, float) and .02 < v < 3 for v in values):
                row[device] = values
    video = video_means(info, state, segments)
    if video:
        row["video"] = video
    return row


def ready_info(server, key):
    info = read_json(server.cache / key / "video.json")
    if (info and re.fullmatch("[0-9a-f]{64}", info.get("sha", "")) and
            info.get("mtime") == server.paths[key].stat().st_mtime_ns):
        return info


def history(server):
    cfg = validation.protocol(server)
    rows, storage, hidden, errors = [], [], 0, 0
    with server.lock:
        keys = set(server.items)
        for key, meta in server.items.items():
            if meta.get("simulation"):
                continue
            try:
                info = ready_info(server, key)
                if validation.display(server, meta, cfg, info).get("trial") in ("blind", "sealed"):
                    hidden += 1
                    continue
                if info and meta["ready"]:
                    storage.append(dict(id=key, size=info["bytes"], sha=info["sha"]))
                if meta["lift"] in LIFTS:
                    rows.append(record(server, meta, info))
            except (ValueError, IndexError, TypeError, KeyError, OSError):
                errors += 1
        # Only data explicitly retained by the user before the source went offline.
        for path in (server.private / "archive").glob("*.json"):
            if path.stem in keys or not re.fullmatch("[a-f0-9]{24}", path.stem):
                continue
            try:
                row = read_json(path)
                if (row["id"] == path.stem and row.get("lift") in LIFTS
                        and (not cfg or row.get("date") and row["date"] <= cfg["cutoff"]
                             or row.get("sha") in cfg["known"].values())):
                    rows.append(dict(row, offline=True))
            except (ValueError, KeyError, TypeError, OSError):
                errors += 1
    from . import trackers
    device = trackers.selected(server)
    for row in rows:
        for source in trackers.EXTERNAL | {"repone"}:
            if source != device:
                row.pop(source, None)
        if device != "repone":
            row.pop("sensor", None)
    return dict(rows=rows, tracker=device, storage=storage, hidden=hidden, errors=errors, profile=settings(server))


def archive(server, data, progress):
    """Snapshot metrics, then release the generated player copy only. No source path from client."""
    items = data["items"]
    check(isinstance(items, list) and 1 <= len(items) <= 500)
    released = skipped = 0
    for i, spec in enumerate(items):
        key = spec["id"]
        check(re.fullmatch("[0-9a-f]{24}", key))
        try:
            with _locks.setdefault(key, threading.Lock()), server.lock, LOCK:
                source, meta = server.get_item(key)
                info = ready_info(server, key)
                folder = server.cache / key
                proxy = folder / "video.mp4"
                check(info and not meta.get("simulation") and meta.get("ready"))
                check(validation.display(server, meta, info=info).get("trial") not in ("blind", "sealed"))
                check(folder.resolve() == server.cache.resolve() / key and not proxy.is_symlink())
                check(proxy.resolve() == folder.resolve() / "video.mp4" and proxy.is_file())
                check(not proxy.samefile(source) and source.is_file())
                check(info["sha"] == spec["sha"] and info["bytes"] == spec["size"] == proxy.stat().st_size)
                check(signature(source) == info["sha"])
                row = record(server, meta, info)
                save_json(server.private / "archive" / (key + ".json"), dict(row, sha=info["sha"]))
                proxy.unlink()
                meta["ready"] = False
                released += info["bytes"]
        except (ValueError, KeyError, TypeError, OSError, Conflict):
            skipped += 1
        progress(100*(i+1)/len(items))
    return dict(released=released, skipped=skipped)
