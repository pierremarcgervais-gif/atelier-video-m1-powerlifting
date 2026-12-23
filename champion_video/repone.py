# SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
# SPDX-License-Identifier: GPL-3.0-only
"""Read compatible RepOne CSV locally, without editing the source file or the project weeks."""
from __future__ import annotations
import csv
from datetime import date
from io import StringIO
import hashlib
import re
from .media import read_json, replace_text, save_json
from .library import matches, repone_index, number

AVG="Concentric Avg Velocity (m/s)"
PEAK="Concentric Peak Velocity (m/s)"
COLUMNS=("Exercise","Set","Rep","Workout Start Time","Weight","Metric","Set RPE",AVG,
         PEAK,"Concentric Range of Motion (mm)","Concentric Duration of rep (sec)")


def normalize(raw):
    if not 0<len(raw)<=8*1024*1024:
        raise ValueError("Sélectionne un CSV de 8 Mo ou moins.")
    stream=StringIO(raw.decode("utf-8-sig"),newline="")
    header=stream.readline()
    sep=";" if header.count(";")>header.count(",") else ","
    stream.seek(0)
    parser=csv.DictReader(stream,delimiter=sep)
    columns=parser.fieldnames or []
    if not set(COLUMNS[:6]+(AVG,PEAK)).issubset(columns) or len(columns)!=len(set(columns)):
        raise ValueError("Vérifie le CSV RepOne. Utilise l’export par répétition avec les en-têtes anglais.")
    out=StringIO(newline="")
    writer=csv.DictWriter(out,fieldnames=COLUMNS,lineterminator="\n")
    writer.writeheader()
    dates=set()
    count=0
    for row in parser:
        cells={k:(row.get(k) or "").strip() for k in COLUMNS}
        if not any(cells.values()):
            continue
        day=cells["Workout Start Time"][:10]
        try:
            date.fromisoformat(day)
        except ValueError:
            raise ValueError(f"Date RepOne invalide à la ligne {parser.line_num}.")
        if (None in row or not cells["Exercise"] or not cells["Set"] or not cells["Rep"].isdigit()
                or not 1<=int(cells["Rep"])<=1000 or (number(cells["Weight"]) or 0)<0
                or cells["Metric"].lower()[:2] not in ("lb","kg")):
            raise ValueError(f"Série RepOne incomplète à la ligne {parser.line_num}.")
        for field in COLUMNS[7:]:
            if cells[field] and number(cells[field]) is None:
                raise ValueError(f"Mesure non numérique à la ligne {parser.line_num}.")
        if number(cells[AVG]) is None and number(cells[PEAK]) is None:
            continue
        writer.writerow(cells)
        dates.add(day)
        count+=1
    if not dates:
        raise ValueError("Aucune vitesse lisible dans cet export.")
    return out.getvalue(),sorted(dates),count


def ingest(server,raw):
    try:
        text,dates,count=normalize(raw)
    except (UnicodeDecodeError,csv.Error):
        raise ValueError("Export illisible. Utilise un CSV RepOne en UTF-8.")
    key=hashlib.sha256(text.encode()).hexdigest()
    folder=server.private/"repone"
    with server.lock:
        target=folder/(key+".csv")
        if not target.exists():
            replace_text(target,text)
        index=read_json(folder/"dates.json",{})
        index.update({day:key for day in dates})
        save_json(folder/"dates.json",index)
        server.refresh()
        found=sum(m.get("sensorWeek")=="CSV local" and m["date"] in dates for m in server.items.values())
        return dict(days=len(dates),count=count,found=found)


def supplement(private,items):
    # Use one export per date. Native series and explicit existing choices win.
    dates=read_json(private/"repone"/"dates.json",{})
    if not dates:
        return
    cache={}
    for m in items.values():
        key=dates.get(m["date"])
        if m["sensors"] or not key or not re.fullmatch("[a-f0-9]{64}",key):
            continue
        if key not in cache:
            cache[key]=repone_index(private/"repone"/(key+".csv"))
        rows=matches(m,cache[key])
        if rows:
            m.update(sensors=rows,sensorWeek="CSV local")
