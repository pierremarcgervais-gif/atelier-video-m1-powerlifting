# SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
# SPDX-License-Identifier: GPL-3.0-only
"""Separate from the prospective RepOne protocol. One frozen IPF prediction per film."""
from datetime import datetime, timezone
import secrets

from .media import read_json, save_json
from .notebook import LOCK, check, load_state, Conflict

KEYS = {"squat": [*range(5), "support", "signals"],
        "bench": [*range(7), "drive", "assist", "signals"],
        "deadlift": list(range(5))}


def now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def accept(study, form):
    check(isinstance(form, dict) and set(form) == {"id", "count", "independent", "labels"})
    check(form["id"] == study["id"] and form["independent"] is True)
    check(type(form["count"]) is int and 0 <= form["count"] <= 1000)
    rows = form["labels"]
    check(isinstance(rows, list) and len(rows) == len(study["rows"]))
    for votes, row in zip(rows, study["rows"]):
        check(isinstance(votes, dict) and votes.keys() == row["codes"].keys())
        check(all(value in ("ok", "fault", "hidden") for value in votes.values()))
    if study.get("labels") is not None:
        raise Conflict("Cette revue est déjà enregistrée.")
    return dict(study, count=form["count"], independent=True, labels=rows, reviewed=now())


def act(server, meta, info, data):
    sha = info["sha"]
    check(data.get("sha") == sha and meta.get("trial") not in ("blind", "sealed"))
    path = server.private / "ipf" / (sha + ".json")
    with LOCK:
        study = read_json(path)
        if data.get("action") == "read":
            return {"study": study}
        if data.get("action") == "freeze":
            if study is not None:
                raise Conflict("Les prédictions de cette vidéo sont déjà figées.")
            state = load_state(meta, info, server.private, server.cache)
            lift = state["lift"]
            check(lift in KEYS and state["rev"] == data.get("rev"))
            reps = [r for r in state["segments"] if r["status"] in ("complete", "review")]
            codes = {lift + str(k) for k in KEYS[lift]}
            rows = data.get("rows")
            check(isinstance(rows, list) and rows and len(rows) == len(reps))
            for row, rep in zip(rows, reps):
                check(isinstance(row, dict) and set(row) == {"frame", "codes"})
                check(type(row["frame"]) is int and row["frame"] == rep["push"])
                check(isinstance(row["codes"], dict) and row["codes"].keys() == codes)
                check(all(value in ("red", "check", "clear", "neutral") for value in row["codes"].values()))
            study = dict(id=secrets.token_hex(12), lift=lift, model="IPF-9.0", frozen=now(),
                         context=meta.get("occasion") if meta.get("occasion") in ("training", "meet") else "other",
                         rows=rows, labels=None)
        elif data.get("action") == "answer":
            check(study is not None)
            study = accept(study, data.get("form"))
        else:
            raise ValueError("Action inconnue.")
        path.parent.mkdir(exist_ok=True, parents=True)
        save_json(path, study)
        return {"study": study}
