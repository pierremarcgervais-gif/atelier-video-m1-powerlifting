# SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
# SPDX-License-Identifier: GPL-3.0-only
"""Verified, local-only snapshots. Restore only missing, recognized data files."""
from __future__ import annotations
from datetime import datetime
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
from zipfile import ZipFile, ZIP_DEFLATED, BadZipFile

from .notebook import LOCK, Conflict, notebook_index

FILE=re.compile(r"(?:opening\.json|strength\.json|(?:tracked|series|archive)/[a-f0-9]{24}\.json|"
                r"analyses/[a-f0-9]{64}(?:\.previous)?\.json|"
                r"(?:carnet|corbeille)/[a-f0-9]{64}/[a-f0-9]{32}\.md|"
                r"tracker\.json|trackers/(?:vitruve|gymaware|stance|flex|enode|other)/[a-f0-9]{24}\.json|"
                r"ipf/[a-f0-9]{64}\.json|"
                r"validation/(?:protocol|attempts/[a-f0-9]{64})\.json|"
                r"repone/(?:dates\.json|[a-f0-9]{64}\.csv))")
NAME=re.compile(r"atelier-prive-\d{8}-\d{6}-[a-f0-9]{16}\.zip")


def folder(private):
    dest=private/"sauvegardes"
    if dest.resolve().parent!=private.resolve() or dest.is_symlink():
        raise Conflict("Vérifie le dossier des sauvegardes.")
    return dest


def checked(private,name):
    if not FILE.fullmatch(name):
        raise ValueError("Fichier inattendu dans la sauvegarde.")
    dest=private/name
    if dest.resolve()!=private.resolve()/name or dest.is_symlink():
        raise Conflict("Un chemin de données a changé.")
    return dest


def snapshot(private):
    with LOCK:
        root=folder(private)
        root.mkdir(parents=True,exist_ok=True)
        temp=root/(secrets.token_hex(16)+".tmp")
        manifest={}
        try:
            with ZipFile(temp,"x",ZIP_DEFLATED) as z:
                for path in sorted(private.rglob("*")):
                    name=path.relative_to(private).as_posix()
                    if not FILE.fullmatch(name) or not path.is_file():
                        continue
                    content=checked(private,name).read_bytes()
                    z.writestr(name,content)
                    manifest[name]=hashlib.sha256(content).hexdigest()
                if not manifest:
                    raise Conflict("Aucune donnée à sauvegarder pour le moment.")
                z.writestr("manifest.json",json.dumps(manifest,sort_keys=True))
            when=datetime.now().strftime("%Y%m%d-%H%M%S")
            ident=hashlib.sha256(temp.read_bytes()).hexdigest()[:16]
            path=root/f"atelier-prive-{when}-{ident}.zip"
            if not path.exists():
                os.rename(temp,path)
            return inspect(private,path.name)
        finally:
            temp.unlink(missing_ok=True)


def inspect(private,name,restore=False):
    with LOCK:
        if not NAME.fullmatch(name):
            raise ValueError("Sauvegarde inconnue.")
        file=folder(private)/name
        if file.is_symlink() or not file.is_file():
            raise Conflict("La copie locale est introuvable.")
        if hashlib.sha256(file.read_bytes()).hexdigest()[:16]!=name[-20:-4]:
            raise Conflict("L’empreinte de la copie a changé. Aucune restauration.")
        missing=[]
        different=[]
        try:
            with ZipFile(file) as z:
                names=z.namelist()
                manifest=json.loads(z.read("manifest.json"))
                if (not manifest or set(names)!=set(manifest)|{"manifest.json"} or len(names)!=1+len(manifest)
                        or sum(m.file_size for m in z.infolist())>512*1024*1024):
                    raise ValueError("Contenu inattendu dans la copie.")
                for item,digest in manifest.items():
                    dest=checked(private,item)
                    content=z.read(item)
                    if hashlib.sha256(content).hexdigest()!=digest:
                        raise Conflict("Fichier altéré. Aucune restauration.")
                    if item.startswith(("carnet/","corbeille/")):
                        opposite = "corbeille/" if item.startswith("carnet/") else "carnet/"
                        other = opposite+item.split("/",1)[1]
                        if other in manifest or checked(private,other).exists():
                            different.append(item)
                            continue
                    if not dest.exists():
                        missing.append(item)
                    elif not dest.is_file() or dest.read_bytes()!=content:
                        different.append(item)
                if restore:
                    if different:
                        raise Conflict("Des données actuelles diffèrent. Elles restent intactes.")
                    for item in missing:
                        dest=checked(private,item)
                        dest.parent.mkdir(parents=True,exist_ok=True)
                        with dest.open("xb") as out:
                            out.write(z.read(item))
                    if any(s.startswith("carnet/") for s in missing):
                        notebook_index(private)
        except BadZipFile as exc:
            raise Conflict("Cette archive est illisible.") from exc
        return dict(file=name,total=len(manifest),missing=len(missing),different=len(different),
                    restored=len(missing) if restore else 0)


def manage(server,data):
    with server.lock:
        action=data["cmd"]
        if action=="list":
            return dict(files=sorted((p.name for p in folder(server.private).glob("*.zip")
                                      if NAME.fullmatch(p.name) and not p.is_symlink()),reverse=True))
        if action=="create":
            return snapshot(server.private)
        if action in ("check","restore"):
            result=inspect(server.private,data["name"],action=="restore")
            if result["restored"]:
                server.refresh()
            return result
        raise ValueError("Opération de sauvegarde inconnue.")
