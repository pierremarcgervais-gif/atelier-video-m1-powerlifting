# SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
# SPDX-License-Identifier: GPL-3.0-only
"""Independent private video annotations. No path is accepted from a client."""
from __future__ import annotations

from datetime import datetime
from html import escape, unescape
import json
import hashlib
import math
import re
import threading

from . import PRIVATE, CACHE
from .media import read_json, save_json, replace_text
from .automatic import cached
from .motion import segment

CATEGORIES = ("Observation", "Sensation", "Hypothèse", "Question au coach", "Commentaire")
STATUS = ("review", "complete", "partial", "short", "skip")
PHASES = ("start", "bottom", "push", "top")
MARKS = dict(angle=3, line=2, vertical=1, horizontal=1, depth=2, elbow=2, shoulder=2, trunk=2)
VOTES = ("visible", "risk", "hidden", "unknown")
LOCK = threading.RLock()


class Conflict(Exception):
    pass


def check(ok):
    if not ok:
        raise ValueError("Données invalides. Vérifie les images et les repères.")


def validate(state, info, meta):
    def frame(i):
        return type(i) is int and 0 <= i < info["frames"]

    def point(p):
        return (len(p) >= 2 and all(type(v) in (int, float) and math.isfinite(v)
                                    for v in p[:2]) and 0 <= p[0] <= info["w"] and 0 <= p[1] <= info["h"])

    check(type(state["rev"]) is int and state["sha"] == info["sha"])
    check(state["lift"] in ("squat", "bench", "deadlift", "other"))
    check(len(state["segments"]) <= 80 and len(state["marks"]) <= 1000)
    check(all(a["push"] < b["push"] for a,b in zip(state["segments"],state["segments"][1:])))
    for seg in state["segments"]:
        seq = [seg[k] for k in PHASES]
        check(all(frame(i) for i in seq) and seq == sorted(seq) and seg["push"] < seg["top"])
        check(seg["status"] in STATUS)
        for key, event in seg.get("events", {}).items():
            check(key in {"squat","start","rack","still","press","locked","down"} and frame(event))
        for key, vote in seg.get("assess", {}).items():
            check(re.fullmatch("[a-zA-Z0-9_-]{1,32}", key) and vote["value"] in VOTES and frame(vote["frame"]))
    pairs = state.get("anglePairs", [])
    check(isinstance(pairs, list) and len(pairs) <= 80)
    for pair in pairs:
        check(isinstance(pair, dict) and set(pair) == {"sha", "left", "right", "a", "b"})
        check(isinstance(pair["sha"], str) and re.fullmatch("[a-f0-9]{64}", pair["sha"]) and pair["sha"] != state["sha"])
        check(frame(pair["left"]) and frame(pair["a"]))
        check(all(type(pair[k]) is int and 0 <= pair[k] < 10000000 for k in ("right", "b")))
    attempts = state.get("attemptLog", [])
    check(isinstance(attempts, list) and len(attempts) <= 80)
    seen = set()
    for attempt in attempts:
        check(isinstance(attempt, dict) and set(attempt) == {"frame", "kind"})
        check(frame(attempt["frame"]) and attempt["frame"] not in seen)
        check(attempt["kind"] in ("noted", "ignore"))
        seen.add(attempt["frame"])
    for mark in state["marks"]:
        check(frame(mark["frame"]) and len(mark["pts"]) == MARKS[mark["type"]] and all(map(point, mark["pts"])))
    edits = state.get("poseEdits", {})
    check(isinstance(edits, dict) and len(edits) <= min(info["frames"],5000))
    for number, row in edits.items():
        check(isinstance(number,str) and re.fullmatch("0|[1-9][0-9]{0,8}",number) and frame(int(number)))
        check(isinstance(row,dict) and len(row)<=14)
        for joint, xy in row.items():
            check(joint in {str(i) for i in range(14)} and (xy is None or
                  (isinstance(xy,list) and len(xy)==2 and point(xy))))
    scale = state.get("scale")
    if scale:
        check(10 <= scale["mm"] <= 5000 and frame(scale["frame"]) and len(scale["pts"]) == 2
              and all(map(point, scale["pts"])) and math.dist(*scale["pts"]) >= 12)
    check(state.get("sensor") in [None, "none"]+[s["id"] for s in meta["sensors"]])
    pts = state.get("points", [])
    check(len(pts) in (0, info["frames"]))
    check(all(p is None or (len(p) == 3 and point(p) and 0 <= p[2] <= 1.001) for p in pts))
    # Display-only cap matches cannot be used as measurement points.
    cues=state.get("cuePoints",{})
    check(isinstance(cues,dict) and len(cues)<=info["frames"])
    for key,xy in cues.items():
        check(isinstance(key,str) and re.fullmatch("0|[1-9][0-9]{0,8}",key)
              and frame(int(key)) and isinstance(xy,list) and len(xy)==2 and point(xy))
    check(len(state["anchors"]) <= 32)
    for a in state["anchors"]:
        check(frame(a["frame"]) and point([a["x"], a["y"]]))


def load_state(meta, info, private=PRIVATE, cache=CACHE):
    state = read_json(private / "analyses" / (info["sha"]+".json"))
    if state is None:
        proposal = read_json(cache/meta["id"]/"suggestion.json", {})
        if proposal.get("sha") != info["sha"]:
            proposal = cached(cache/meta["id"], info, meta["lift"]) or {}
        elif proposal.get("points") and meta["lift"] == "bench" and not any(
                r.get("edited") or r.get("assess") or r.get("events") for r in proposal.get("segments", [])):
            # Re-evaluate the initial suggestions only. A saved review takes precedence.
            proposal["segments"] = segment(proposal["points"], info, "bench")
        state = dict(rev=0, sha=info["sha"], lift=meta["lift"], scale=None,
                     marks=[], anchors=proposal.get("anchors", []), sensor=None,
                     automatic=bool(proposal.get("algorithm")), autoTarget=proposal.get("target","plate"),
                     cuePoints=proposal.get("cuePoints",{}),
                     points=proposal.get("points", []), segments=proposal.get("segments", []))
    if state.get("sensor") and state["sensor"] not in [s["id"] for s in meta["sensors"]]:
        state["sensor"] = "none"
    validate(state, info, meta)
    return state


def save_state(state, meta, info, private=PRIVATE):
    validate(state, info, meta)
    with LOCK:
        path = private / "analyses" / (info["sha"]+".json")
        previous = read_json(path, {})
        if state["rev"] != previous.get("rev", 0):
            raise Conflict("La série a été modifiée dans une autre fenêtre. Recharge avant de poursuivre.")
        if previous:
            save_json(path.with_suffix(".previous.json"), previous)
        state = dict(state, rev=state["rev"]+1, source=meta["projectPath"])
        save_json(path, state)
        return dict(rev=state["rev"])


def _entry(raw):
    head, _, body = raw.partition("\n")
    item = json.loads(head[8:-4])
    item["text"] = unescape("\n".join(line[2:] for line in body.splitlines() if line.startswith("> ")))
    item["version"] = hashlib.sha256(raw.encode("utf8")).hexdigest()
    return item


def notes(private=PRIVATE, trashed=False):
    results = []
    folder = private/("corbeille" if trashed else "carnet")
    with LOCK:
        for path in sorted(folder.glob("*/*.md"), reverse=True):
            raw = path.read_text(encoding="utf-8")
            if raw.startswith("<!-- m1 "):
                results.append(_entry(raw))
    return sorted(results, key=lambda n: n["created"], reverse=True)


def _note_file(private, folder, sha, key):
    check(re.fullmatch("[a-f0-9]{64}",sha) and re.fullmatch("[a-f0-9]{32}",key))
    path = private/folder/sha/(key+".md")
    check(path.resolve() == private.resolve()/folder/sha/(key+".md") and not path.is_symlink())
    return path


def _quoted(text):
    return ["> "+escape(line,quote=False).replace("[","&#91;") for line in text.split("\n")]


def _header(summary):
    header = json.dumps(summary, ensure_ascii=False).replace("--",r"\u002d\u002d").replace("<",r"\u003c")
    return f"<!-- m1 {header} -->"


def change_note(private, data):
    """Keep the recording context and reject stale or ambiguous note edits."""
    action, key, sha = data["action"], data["id"], data["sha"]
    check(action in ("edit","trash","restore"))
    with LOCK:
        active = _note_file(private,"carnet",sha,key)
        trash = _note_file(private,"corbeille",sha,key)
        source, other = (trash,active) if action=="restore" else (active,trash)
        if not source.is_file() or other.exists():
            raise Conflict("noteChanged")
        raw = source.read_text("utf8")
        check(raw.startswith("<!-- m1 "))
        item = _entry(raw)
        if item["version"] != data.get("version") or (item["id"],item["sha"])!=(key,sha):
            raise Conflict("noteChanged")
        if action=="edit":
            text = data["text"].strip().replace("\r","")
            check(0 < len(text) <= 4000 and data["kind"] in CATEGORIES)
            lines = raw.splitlines()
            indices = [i for i,line in enumerate(lines) if line.startswith("> ")]
            if not indices or indices!=list(range(indices[0],indices[-1]+1)) or not lines[1].startswith("# "+item["kind"]+" · "):
                raise Conflict("noteChanged")
            lines[1] = "# "+data["kind"]+lines[1][len(item["kind"])+2:]
            record = json.loads(lines[0][8:-4])
            record.update(kind=data["kind"], modified=datetime.now().astimezone().isoformat(timespec="microseconds"))
            lines[0] = _header(record)
            lines[indices[0]:indices[-1]+1] = _quoted(text)
            replace_text(source,"\n".join(lines)+"\n")
        else:
            other.parent.mkdir(parents=True,exist_ok=True)
            source.rename(other)
        try:
            notebook_index(private)
        except Exception:
            if action=="edit":
                replace_text(source,raw)
            else:
                other.rename(source)
            raise
        return dict(notes=notes(private),trash=notes(private,True))


def notebook_index(private):
    rows = notes(private)
    lines = ["# Carnet technique vidéo", "",
             "Index généré à partir des notes Markdown individuelles. Les observations personnelles "
             "et questions ne valent ni prescription ni confirmation du coach.", ""]
    for lift, title in [("squat","Squat"),("bench","Bench press"),("deadlift","Deadlift"),("other","Autres mouvements")]:
        group = [n for n in rows if n["lift"] == lift]
        if not group:
            continue
        lines += ["## "+title, ""]
        for n in group:
            label = f"R{n['rep']}" if n["rep"] else "Série"
            link = f"carnet/{n['sha']}/{n['id']}.md"
            lines += [f"### [{n['date'] or 'Date à vérifier'} · {n['kind']} · {label} · {n['time']:.3f} s]({link})",
                      "", n["week"] or "Hors classement", ""]
            lines.extend("> "+escape(line, quote=False).replace("[","&#91;") for line in n["text"].split("\n"))
            lines.append("")
    replace_text(private/"Carnet.md", "\n".join(lines)+"\n")



def matched_sensor(state, meta, index):
    if state["lift"] != meta["lift"] or state.get("sensor") == "none":
        return None, None
    candidates = meta["sensors"]
    selected = next((c for c in candidates if c["id"] == state.get("sensor")), None)
    if state.get("sensor") is None and len(candidates) == 1:
        selected = candidates[0]
    normal = [i for i, v in enumerate(state["segments"]) if v["status"] in ("review", "complete")]
    if selected and index in normal and len(normal) == len(selected["values"]):
        return selected, selected["values"][normal.index(index)]
    return None, None


def angles_at(state, frame):
    result = []
    for mark in state["marks"]:
        if mark["frame"] != frame or mark["type"] != "angle":
            continue
        a, b, c = mark["pts"]
        ab, bc, ac = math.dist(a, b), math.dist(b, c), math.dist(a, c)
        if ab and bc:
            cosine = (ab*ab + bc*bc - ac*ac) / (2*ab*bc)
            result.append(round(math.degrees(math.acos(max(-1, min(1, cosine)))), 1))
    return result


def add_note(data, meta, info, private=PRIVATE, cache=CACHE, source_server=None):
    # One Markdown file per observation. Stable request IDs make retries idempotent.
    note_id = data["id"]
    check(re.fullmatch(r"[0-9a-f]{32}", note_id))
    text = data["text"].strip().replace("\r", "")
    check(0 < len(text) <= 4000 and data["kind"] in CATEGORIES)
    frame = data["frame"]
    check(type(frame) is int and 0 <= frame < info["frames"])
    with LOCK:
        state = load_state(meta, info, private, cache)
        if state["rev"] != data["rev"]:
            raise Conflict("La série a changé. Vérifie la répétition avant de noter.")
        rep = data.get("rep")
        check(rep is None or (type(rep) is int and 1 <= rep <= len(state["segments"])))
        now = datetime.now().astimezone().isoformat(timespec="seconds")
        seconds = info["pts"][frame]
        summary = dict(id=note_id, created=now, video=meta["id"], sha=info["sha"], rev=state["rev"],
                       week=meta["week"], source=meta["projectPath"], date=meta["date"],
                       lift=state["lift"], kind=data["kind"], frame=frame, time=seconds, rep=rep)
        if rep and source_server is not None:
            from .trackers import for_rep
            selected, row = for_rep(source_server, meta, info, state, rep-1)
        else:
            selected, row = matched_sensor(state, meta, rep-1) if rep else (None, None)
        if selected and selected.get("label"):
            summary["tracker"] = selected["label"]
        summary.update(exercise=meta.get("exercise"), weight=meta.get("weight"), unit=meta.get("unit"),
                       rpe=meta.get("rpe"), angles=angles_at(state, frame),
                       avg=row.get("avg") if row else None,
                       number=selected["number"] if selected else None)
        path = _note_file(private,"carnet",info["sha"],note_id)
        if _note_file(private,"corbeille",info["sha"],note_id).exists():
            raise Conflict("noteChanged")
        if path.exists():
            old = next(n for n in notes(private) if n["id"] == note_id and n["sha"] == info["sha"])
            if (old["text"], old["frame"], old["kind"], old["rep"]) != (text, frame, data["kind"], rep):
                raise Conflict("Cet identifiant existe déjà.")
            notebook_index(private)
            return old
        label = f"R{rep}" if rep else "Série"
        lines = [_header(summary), f"# {data['kind']} · {meta['date'] or 'Date à vérifier'} · {label}", "",
                 f"- Vidéo `{meta['projectPath'].replace(chr(96), '')}`",
                 f"- Image {frame+1} à {seconds:.3f} s · {meta['week'] or 'Dépôt non classé'}",
                 f"- Empreinte SHA-256 `{info['sha']}` · révision {state['rev']}",
                 f"- Saisie de l’athlète le {now} · aucune consigne validée ni question transmise", ""]
        if summary["rpe"] is not None:
            lines += [f"RPE {summary['rpe']}", ""]
        if summary["angles"]:
            lines += ["Angles tracés sur cette image · "+" · ".join(f"{deg:g}°" for deg in summary["angles"]), ""]
        lines.extend(_quoted(text))
        if rep:
            seg = state["segments"][rep-1]
            lines += ["", "## Repères de lecture", "",
                      " · ".join(f"{name} {info['pts'][seg[k]]:.3f} s" for name,k in
                                 zip(["Départ","Bas","Montée","Fin observée"], PHASES))]
            if row:
                if row["avg"] is not None:
                    how = "choix de l’athlète" if state.get("sensor") else "correspondance unique"
                    title = selected.get("label") or f"RepOne · série {escape(str(selected['number']))} · {how}"
                    lines += ["", f"{title} · "
                              f"moyenne concentrique {row['avg']:.2f} m/s"]
        replace_text(path, "\n".join(lines)+"\n")
        notebook_index(private)
        return _entry(path.read_text("utf8"))
