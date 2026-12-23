# SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
# SPDX-License-Identifier: GPL-3.0-only
"""Explicit in-app import. Never replace originals or infer a training week."""
from datetime import date
import os
from pathlib import Path
import re
import shutil
from urllib.parse import unquote
import uuid

from .library import inbox, FORMATS
from .media import fingerprint, frame_times, save_json
from .notebook import load_state, save_state, check, Conflict, LOCK


def receive(server, source, raw_name, size):
    name = unquote(raw_name)
    if (not name or len(name) > 160 or re.search(r'[/\\<>:"|?*\x00-\x1f]', name) or
            name[0] in " ." or Path(name).is_reserved() or Path(name).suffix.lower() not in FORMATS):
        raise ValueError("Nom ou type de fichier refusé.")
    target = inbox(server.root)
    target.mkdir(parents=True, exist_ok=True)
    check(target.resolve().is_relative_to(server.root.resolve()))
    if not 1024 <= size <= 8*1024**3 or shutil.disk_usage(target).free < size*1.5 + 300_000_000:
        raise ValueError("Taille de fichier ou espace disque insuffisant.")
    draft = server.cache / (uuid.uuid4().hex+".upload")
    draft.parent.mkdir(exist_ok=True, parents=True)
    try:
        with draft.open("xb") as out:
            left = size
            while left > 0:
                block = source.read(min(left, 1024*1024))
                if not block:
                    raise ValueError("Import interrompu.")
                out.write(block)
                left -= len(block)
        key = fingerprint(draft)
        with server.lock:
            if key in server.paths:
                return dict(id=key, existing=True)
            if (target/name).exists():
                raise Conflict("Ce nom existe déjà avec un autre contenu. Renomme la nouvelle vidéo.")
            try:
                frame_times(draft)
            except Exception as exc:
                raise ValueError("Aucune piste vidéo lisible dans ce fichier.") from exc
            # On Windows rename fails if the destination appeared during the import.
            if os.name == "nt":
                os.rename(draft, target/name)
            else:
                os.link(draft, target/name)
            server.refresh()
            return dict(id=key)
    finally:
        draft.unlink(missing_ok=True)


def describe(server, key, data):
    with server.lock, LOCK:
        info, meta = server.info(key)
        s = load_state(meta, info, server.private, server.cache)
        if s["rev"] != data["rev"]:
            raise Conflict("Série modifiée ailleurs. Recharge la page.")
        edit = {k:data[k] for k in ("date","exercise","unit","weight","lift","rpe","reps")}
        if edit["date"]:
            date.fromisoformat(edit["date"])
        check(edit["lift"] in ("squat","bench","deadlift","other") and edit["unit"] in ("kg","lb"))
        check(edit["reps"] is None or type(edit["reps"]) is int and 1 <= edit["reps"] <= 80)
        check(edit["weight"] is None or 0 < edit["weight"] <= 1500)
        check(edit["rpe"] is None or 0 < edit["rpe"] <= 10)
        check(len(edit["exercise"]) <= 80)
        # Display and filter independently of RepOne's original exercise name.
        occasion = data.get("occasion", meta.get("occasion", ""))
        variant = data.get("variant", meta.get("variant", ""))
        check(occasion in ("", "training", "meet"))
        check(isinstance(variant, str) and len(variant) <= 80 and not re.search(r"[\x00-\x1f]", variant))
        edit.update(occasion=occasion, variant=variant.strip())
        edit["exercise"] = edit["exercise"].lower().strip() or edit["lift"]
        if s["lift"] != edit["lift"]:
            for segment in s["segments"]:
                segment.pop("assess", None)
                segment.pop("events", None)
        s["lift"] = edit["lift"]
        if any(edit[k]!=meta[k] for k in ("date","exercise","weight","unit","reps","lift")):
            s["sensor"] = None
        s["rev"] = save_state(s, meta, info, server.private)["rev"]
        save_json(server.private/"series"/(key+".json"), edit)
        server.refresh()
        return dict(meta=server.with_profile(server.items[key]),state=s)
