# SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
# SPDX-License-Identifier: GPL-3.0-only
"""Local prospective review. No current-session readings enter a forecast."""
from __future__ import annotations

import hashlib
import json
import math
import re
from datetime import date, datetime
from pathlib import Path
from statistics import median

from .library import project_mode, sensor_name
from .media import read_json, save_json
from .notebook import LOCK, Conflict, load_state, save_state

LIFTS = ("deadlift", "squat", "bench")
FIELDS = ("date", "lift", "exercise", "weight", "unit", "reps")
ENGINE = "forecast-2"


def engine_files():
    root=Path(__file__).resolve().parent
    return {f:hashlib.sha256((root/f).read_bytes()).hexdigest() for f in (
            "validation.py","calibration.py","web/model.js","web/precision.js","web/metrics.js","web/benchmarks.js")}


def now():
    return datetime.now().astimezone().isoformat(timespec="seconds")


def require(ok, message):
    if not ok:
        raise Conflict(message)


def digest(data):
    return hashlib.sha256(json.dumps(data, allow_nan=False, sort_keys=True,
                                     separators=(",", ":")).encode()).hexdigest()


def protocol(server):
    return read_json(server.private/"validation"/"protocol.json")


def records(server):
    return [read_json(p) for p in sorted((server.private/"validation"/"attempts").glob("*.json"))]


def arm(server):
    with server.lock, LOCK:
        saved = protocol(server)
        if saved:
            return saved
        known = {}
        for key, meta in server.items.items():
            info = read_json(server.cache/key/"video.json", {})
            known[key] = info.get("sha")
        config = dict(started=now(), cutoff=date.today().isoformat(), known=known,
                      engine=ENGINE, files=engine_files(), unit="m/s", design="prior-days-and-manual-scale")
        save_json(server.private/"validation"/"protocol.json", config)
        return config


def path_for(server, sha):
    if not re.fullmatch("[0-9a-f]{64}", sha):
        raise ValueError("Empreinte de vidéo invalide.")
    return server.private/"validation"/"attempts"/(sha+".json")


def status(server, meta, cfg, info=None):
    if not cfg or meta.get("simulation") or meta["id"] in cfg["known"]:
        return None
    if info is None:
        info = read_json(server.cache/meta["id"]/"video.json", {})
    sha = info.get("sha")
    if sha:
        row = read_json(path_for(server,sha))
        if row:
            return row["phase"]
    if ((sha and sha in cfg["known"].values()) or
            meta["lift"] not in LIFTS or not meta.get("date") or meta["date"]<=cfg["cutoff"]):
        return None
    return "blind"


def display(server, meta, cfg=None, info=None):
    if cfg is None:
        cfg=protocol(server)
    stage=status(server,meta,cfg,info)
    if stage in ("blind", "sealed"):
        return dict(meta, trial=stage, sensors=[], paired=False, profile=None, fact=None)
    return dict(meta,trial=stage)


def clean_segment(state,info,seg):
    i,j=seg["push"],seg["top"]
    pts=info["pts"][i:j+1]
    p=state["points"][i:j+1]
    if len(pts)<3 or len(p)!=len(pts) or not .2<=pts[-1]-pts[0]<=8:
        return None
    if any(not q or q[2]<.62 for q in p):
        return None
    for k,(a,b) in enumerate(zip(p,p[1:])):
        dt=pts[k+1]-pts[k]
        if not 0<dt<=.12 or math.dist(a[:2],b[:2])>max(.045,2.4*dt)*info["h"]:
            return None
    if p[0][1]-p[-1][1]<max(10,.025*info["h"]):
        return None
    return pts,p


def slope(pts,p,taper=False):
    peak=0.
    for i,t in enumerate(pts):
        left=i
        while left>0 and t-pts[left-1]<=.068:
            left-=1
        w=x=y=xx=xy=0.
        count=0
        for k in range(left,len(pts)):
            dt=pts[k]-t
            if dt>.068:
                break
            weight=1-abs(dt)/.068 if taper else 1
            h=-p[k][1]
            w+=weight
            x+=weight*dt
            y+=weight*h
            xx+=weight*dt*dt
            xy+=weight*dt*h
            count+=1
        if count>=3 and w*xx-x*x>1e-12:
            peak=max(peak,(w*xy-x*y)/(w*xx-x*x))
    return peak or None


def rows_of(state):
    return [r for r in state["segments"] if r["status"] in ("review","complete")]


def central_time(pts,p):
    def crossing(fraction):
        level=p[0][1]-fraction*(p[0][1]-p[-1][1])
        for i in range(1,len(p)):
            a,b=p[i-1][1],p[i][1]
            if a>level>=b:
                return pts[i-1]+(pts[i]-pts[i-1])*(a-level)/(a-b)
        return None
    a,b=crossing(.15),crossing(.90)
    return b-a if a is not None and b is not None and b-a>.2 else None


def day_profile(target,examples):
    from .calibration import aggregate
    examples=list(examples)
    base=aggregate(target,examples)
    if not base or target["exercise"].lower().strip() not in ("sumo deadlift","sumo dl","deadlift sumo"):
        return base
    days={}
    for meta,state,info in examples:
        if (meta.get("date") not in base["dates"] or target["date"]==meta["date"]
                or meta["lift"]!="deadlift" or state["lift"]!="deadlift"
                or sensor_name(meta["exercise"])!=sensor_name(target["exercise"])):
            continue
        choices=[s for s in meta["sensors"] if not state.get("sensor") or s["id"]==state["sensor"]]
        rows=rows_of(state)
        if len(choices)!=1 or len(rows)!=len(choices[0]["values"]):
            continue
        for r,q in zip(rows,choices[0]["values"]):
            segment=clean_segment(state,info,r)
            if not segment or not q.get("rom") or not q.get("duration"):
                continue
            pts,p=segment
            up=pts[-1]-pts[0]
            if (not .4<=up<=5 or p[0][1]-p[-1][1]<.08*info["h"] or
                    abs(q["rom"]/base["rom"]-1)>.1 or abs(q["duration"]-up)>min(.75,.5*up)):
                continue
            span=central_time(pts,p)
            if span and 1<q["duration"]/span<5:
                days.setdefault(meta["date"],[]).append(q["duration"]/span)
    ratios=[median(day) for day in days.values()]
    if len(ratios)>=3 and sum(map(len,days.values()))>=6:
        ratio=median(ratios)
        if median(abs(x-ratio) for x in ratios)<=.4:
            return dict(base,centralRatio=ratio,centralDays=sorted(days))
    return base


def profile(server,meta,cfg=None):
    # Private Champion library only. In prospective mode the eligible dates
    # close on activation. Ordinary retrospective review excludes the whole day.
    if not project_mode(server.root) or meta["lift"]!="deadlift" or not meta.get("date"):
        return None
    examples=[]
    with server.lock:
        cohort=cfg["known"].items() if cfg else [(key,None) for key in server.items]
        for key,sha in cohort:
            item=server.items.get(key)
            if (not item or item["lift"]!="deadlift" or not item["sensors"] or not item["date"]
                    or not item["ready"] or item["date"]==meta["date"]
                    or sensor_name(item["exercise"])!=sensor_name(meta["exercise"])):
                continue
            if cfg and (not sha or not item["date"]<=cfg["cutoff"]<meta["date"]):
                continue
            if not cfg and status(server,item,protocol(server)) in ("blind","sealed"):
                continue
            try:
                info,_=server.info(key)
                if not cfg or info["sha"]==sha:
                    examples.append((item,load_state(item,info,server.private,server.cache),info))
            except (Conflict,ValueError,OSError,KeyError):
                continue
    return day_profile(meta,examples)


def estimate_time(history,pts,p):
    total=pts[-1]-pts[0]+history["shift"]
    span=central_time(pts,p)
    if span and history.get("centralRatio"):
        centre=span*history["centralRatio"]
        if abs(centre/total-1)<=.30:
            return (total+centre)/2
    return total


def forecast(state,info,history=None):
    metric=state.get("scale")
    scale=metric["mm"]/1000/math.dist(*metric["pts"]) if metric else None
    output=[]
    for i,seg in enumerate(rows_of(state)):
        row=dict(rep=i+1,avg=None,peak=None,method=None,start=info["pts"][seg["push"]],
                 end=info["pts"][seg["top"]],reason="Suivi incomplet ou incertain")
        output.append(row)
        segment=clean_segment(state,info,seg)
        if not segment:
            continue
        pts,p=segment
        up=pts[-1]-pts[0]
        height=p[0][1]-p[-1][1]
        peak=slope(pts,p)
        row.update(pixels=height,seconds=up,rawPeak=peak,reason="Échelle de distance absente")
        if scale:
            row.update(avg=height*scale/up,peak=peak*scale if peak else None,method="scale",reason=None)
            if (history and state["lift"]=="deadlift" and .4<=up<=5 and height>=info["h"]*.08
                    and abs(history["shift"])<=up*.5 and abs(height*scale*1000/history["rom"]-1)<=.15):
                row.update(avg=height*scale/estimate_time(history,pts,p),method="calibratedPrior")
        elif history and state["lift"]=="deadlift":
            row["reason"]="Durée ou amplitude hors profil"
            if .4<=up<=5 and height>=info["h"]*.08 and abs(history["shift"])<=.5*up:
                row.update(avg=history["rom"]/1000/estimate_time(history,pts,p),method="prior",reason=None)
    heights=[r["pixels"] for r in output if r.get("pixels")]
    for r in output:
        if r["method"]=="calibratedPrior" and abs(r["pixels"]/median(heights)-1)>.15:
            r.update(avg=r["pixels"]*scale/r["seconds"],method="scale")
        if r["method"]=="prior" and abs(r["pixels"]/median(heights)-1)>.15:
            r.update(avg=None,method=None,reason="Amplitude atypique")
    return output

def describe_trial(server,meta,info,state,cfg):
    return dict(sha=info["sha"],key=meta["id"],rev=state["rev"],labels={k:meta[k] for k in FIELDS},
                segments=[{k:r[k] for k in ("start","bottom","push","top","status")} for r in state["segments"]],
                scale=state.get("scale"),protocol=cfg["started"],engine=ENGINE,files=engine_files())


def pack_trace(state,info):
    # Preserve just the concentric paths. A later edit never changes the paired replay.
    return [dict(t=info["pts"][r["push"]:r["top"]+1],p=state["points"][r["push"]:r["top"]+1])
            for r in rows_of(state)]


def preview(server,meta,info,state,cfg):
    require(state["lift"]==meta["lift"],"Vérifie le mouvement avant de figer la série.")
    history=profile(server,meta,cfg)
    data=describe_trial(server,meta,info,state,cfg)
    data.update(forecasts=forecast(state,info,history),history=history,
                geometry=dict(h=info["h"],fps=info["fps"]),source=digest(state["points"]))
    return dict(data,token=digest(data))


def act(server,key,data):
    with server.lock, LOCK:
        cfg=protocol(server)
        info,meta=server.info(key)
        stage=status(server,meta,cfg,info)
        require(stage in ("blind","sealed"),"Cette vidéo est déjà traitée ou hors du protocole.")
        state=load_state(meta,info,server.private,server.cache)
        require(info["sha"]==data["sha"] and state["rev"]==data["rev"],
                "Le tracé a changé. Rouvre la série avant de continuer.")
        target=path_for(server,info["sha"])
        cmd=data["cmd"]
        if cmd=="skip":
            row=read_json(target) or describe_trial(server,meta,info,state,cfg)
            row.update(phase="skipped",excluded=now(),reason="Revue libre demandée")
            save_json(target,row)
            return dict(phase="skipped")
        if stage=="blind":
            row=preview(server,meta,info,state,cfg)
            if cmd=="inspect":
                return dict(row,phase="blind")
            require(cmd=="seal" and row["token"]==data.get("token"),
                    "La prévision a changé. Revois-la avant de confirmer.")
            require(meta["date"]<=date.today().isoformat(),"La date de la séance est dans le futur.")
            require(meta["weight"] and meta["reps"] and len(row["forecasts"])==meta["reps"],
                    "Vérifie la charge, le nombre de répétitions et les passages incomplets.")
            require(any(r["avg"] is not None for r in row["forecasts"]),
                    "Calibre une distance et vérifie la trajectoire avant de figer.")
            row.update(phase="sealed",sealed=now(),trace=pack_trace(state,info))
            save_json(target,row)
        row=read_json(target)
        require(row and row["phase"]=="sealed","Cette série est déjà traitée.")
        candidates=meta["sensors"]
        same=(row["labels"]=={k:meta[k] for k in FIELDS})
        if cmd in ("inspect","seal"):
            return dict(phase="sealed",forecasts=row["forecasts"],sealed=row["sealed"],labels=row["labels"],
                        same=same,changed=state["rev"]!=row["rev"],history=row.get("history"),
                        choices=[dict(id=s["id"],number=s["number"],time=s["time"]) for s in candidates] if same else [])
        require(cmd=="reveal" and same,"Les données de la série ont changé depuis la prévision.")
        chosen=next((s for s in candidates if s["id"]==data["choice"]),None)
        require(chosen and [v["rep"] for v in chosen["values"]]==list(range(1,len(row["forecasts"])+1)),
                "Identifie la série RepOne par son numéro, puis réessaie.")
        require(any((q["avg"] or 0)>0 or (q["peak"] or 0)>0 for q in chosen["values"]),
                "Cet export ne contient aucune vitesse exploitable.")
        require(not any(r.get("reading",{}).get("id")==chosen["id"] and r["labels"]["date"]==meta["date"]
                        for r in records(server)),"Ce relevé est déjà utilisé pour une autre vidéo de cette séance.")
        row.update(phase="paired",paired=now(),reading=chosen,week=meta.get("sensorWeek"))
        save_json(target,row)
        state["sensor"]=chosen["id"]
        save_state(state,meta,info,server.private)
        meta["paired"]=True
        return dict(phase="paired")


def summary(server):
    cfg=protocol(server)
    return dict(active=bool(cfg),cutoff=cfg["cutoff"] if cfg else None,
                existing=len(cfg["known"]) if cfg else 0,
                results=[{k:v for k,v in row.items() if k not in ("segments","source") and (k!="trace" or row["phase"]=="paired")}
                         for row in records(server)])
