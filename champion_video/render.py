# SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
# SPDX-License-Identifier: GPL-3.0-only
"""Silent local comparison export from the selected time window and offsets."""
from bisect import bisect_right
import math
import os
from zipfile import ZipFile
from .validation import display
import secrets
import subprocess

import cv2
import numpy as np

from .media import decoder, read_json
from .motion import frames
from .notebook import check, load_state, Conflict, matched_sensor


COLORS = [(101,247,196), (255,214,116), (120,179,255)]
ORANGE = (85,160,255)
YELLOW = (104,222,255)


def xy(q):
    return round(q[0]), round(q[1])


def path(image, points, color, width=4):
    run = []
    for pt in [*points,None]:
        if pt is not None:
            run.append(xy(pt))
        else:
            if len(run)>1:
                arr=np.array(run,dtype=np.int32)
                cv2.polylines(image,[arr],False,(12,16,18),width+2,cv2.LINE_AA)
                cv2.polylines(image,[arr],False,color,width,cv2.LINE_AA)
            run=[]


def caption(canvas, text, x, y, color):
    cv2.putText(canvas, text, (x,y), cv2.FONT_HERSHEY_SIMPLEX, .68, color, 2, cv2.LINE_AA)


def overlay(im, f, state, seg, color, pose, trail):
    h,w=im.shape[:2]
    points=state["points"]
    if points and trail:
        if seg:
            path(im,points[seg["start"]:seg["push"]+1],ORANGE,3)
            path(im,points[seg["push"]:seg["top"]+1],color)
        else:
            path(im,points[max(0,f-75):f+1],color)
        if points[f]:
            cv2.circle(im,xy(points[f]),16,(14,17,24),7,cv2.LINE_AA)
            cv2.circle(im,xy(points[f]),16,color,4,cv2.LINE_AA)
    if pose:
        radius = pose["step"]//2
        for j in sorted(range(f-radius,f+radius+1), key=lambda k:abs(k-f)):
            row=pose["rows"].get(str(j))
            if row:
                for side,c in [(0,COLORS[1]),(7,ORANGE)]:
                    body=row[side:side+7]
                    path(im,[body[2],body[1],body[0],*body[3:]],c)
                    for q in body:
                        if q: cv2.circle(im,xy(q),6,c,-1,cv2.LINE_AA)
                break
    for mark in state["marks"]:
        if mark["frame"]!=f:
            continue
        pts=mark["pts"]
        x,y=xy(pts[0])
        if mark["type"] in {"depth","elbow","horizontal"}:
            path(im,[(0,y),(w,y)],YELLOW,2)
        elif mark["type"] in {"shoulder","vertical"}:
            path(im,[(x,0),(x,h)],YELLOW,2)
        path(im,pts,YELLOW)
        for q in pts: cv2.circle(im,xy(q),6,YELLOW,-1,cv2.LINE_AA)


class Clip:
    def __init__(self, server, spec, start, end, options):
        key = spec["id"]
        self.info,self.meta=server.info(key)
        self.state=load_state(self.meta,self.info,server.private,server.cache)
        if spec["rev"]!=self.state["rev"]:
            raise Conflict("Les annotations ont changé. Recharge la série.")
        self.offset=float(spec["offset"])
        check(math.isfinite(self.offset))
        self.pts=self.info["pts"]
        self.index=spec["index"]
        self.segments=self.state["segments"]
        check(0 <= self.index < max(1,len(self.segments)))
        self.single=options["single"]
        self.trail=options["trail"]
        self.caption=options.get("caption") if options.get("caption") in ("A", "B") else None
        folder=server.cache/key
        self.pose=read_json(folder/"pose.json") if options["pose"] else None
        if self.pose and self.pose.get("sha")!=self.info["sha"]:
            self.pose=None
        self.src=frames(folder/"video.mp4",self.frame(start),self.frame(end),gray=False)
        self.current=-1
        self.width,self.height=self.info["w"],self.info["h"]

    def frame(self,t):
        return max(0,bisect_right(self.pts,t+self.offset)-1)

    def paint(self, canvas, t, index, x, w, h):
        col=COLORS[index]
        k=self.frame(t)
        if t+self.offset < self.pts[0]-.03 or t+self.offset>self.pts[-1]+.03:
            caption(canvas,"Hors plage", x+16,36,col)
            return
        while self.current < k:
            self.current,self.image=next(self.src)
        seg=(self.segments[self.index] if self.single and self.segments else
             next((s for s in self.segments if s["start"]<=k<=s["top"]+.5*self.info["fps"]),None))
        im=self.image.copy()
        if not self.caption:
            overlay(im,k,self.state,seg,col,self.pose,self.trail)
        canvas[54:54+h,x:x+w]=cv2.resize(im,(w,h),interpolation=cv2.INTER_AREA)
        name=(self.caption or "ABC"[index])+"   "+self.state["lift"].upper()
        if self.meta["weight"]:
            name+=f"  {self.meta['weight']:g} {self.meta['unit']}"
        if seg:
            name+=f"   R{self.segments.index(seg)+1}"
            if seg["status"] in {"short","partial"}:
                name+=" ?"
        caption(canvas,name if w>=345 else name.split()[0]+(f"  R{self.index+1}" if seg else ""),x+12,35,col)
        if w >= 480 or 220 <= w < 345:
            caption(canvas,f"{self.pts[k]:.3f} s",x+w-142,35,(228,227,225))


def render(server,key,data,progress):
    layout = data.get("format", "native")
    sizes = {"reel": (1080,1920), "square": (1080,1080),
             "portrait": (1080,1350), "wide": (1920,1080), "compact": (720,720)}
    check(layout in sizes or layout == "native")
    start,end,rate=data["start"],data["end"],data["rate"]
    check(0 <= start < end <= server.info(key)[0]["pts"][-1]+.001)
    check(rate in (.1,.25,.5,.75,1,1.5) and 1 <= len(data["views"]) <= 3)
    check(data["views"][0]["id"]==key and data["views"][0]["offset"]==0)
    views=[Clip(server,spec,start,end,data) for spec in data["views"]]
    height=min(1280,int(1908/sum(v.width/v.height for v in views)))//2*2
    widths=[round(height*v.width/v.height/2)*2 for v in views]
    width=sum(widths)+4*(len(views)-1)
    fps=30
    count=max(1,math.ceil((end-start)*fps/rate))
    folder=server.cache/"exports"
    folder.mkdir(exist_ok=True,parents=True)
    name="atelier-"+secrets.token_hex(10)+".mp4"
    target=folder/name
    tmp=target.with_suffix(".partial.mp4")
    cmd=[decoder(),"-nostdin","-loglevel","error","-y","-f","rawvideo","-vcodec","rawvideo",
         "-pix_fmt","bgr24","-s",f"{width}x{height+54}","-r",str(fps),"-i","pipe:0",
         "-an","-c:v","libx264","-pix_fmt","yuv420p","-preset","veryfast","-crf","18",
         "-threads","5","-movflags","+faststart",str(tmp)]
    if layout in sizes:
        w, h = sizes[layout]
        filters = f"scale={w}:{h}:force_original_aspect_ratio=decrease:force_divisible_by=2"
        if layout != "compact":
            filters += f",pad={w}:{h}:(ow-iw)/2:(oh-ih)/2:color=0x0f1318"
        else:
            cmd[cmd.index("-crf")+1] = "27"
        cmd[-1:-1] = ["-vf", filters + ",setsar=1"]
    try:
        with subprocess.Popen(cmd,stdin=subprocess.PIPE,creationflags=getattr(subprocess,"CREATE_NO_WINDOW",0)) as proc:
            for k in range(count):
                image=np.full((height+54,width,3),[24,19,15],dtype=np.uint8)
                x=0
                for i,v in enumerate(views):
                    v.paint(image,start+k*rate/fps,i,x,widths[i],height)
                    x+=widths[i]+4
                proc.stdin.write(memoryview(image))
                progress(round(99*k/count))
            proc.stdin.close()
            if proc.wait():
                raise RuntimeError("Échec de l’export MP4.")
        os.replace(tmp,target)
    finally:
        tmp.unlink(missing_ok=True)
        for v in views:
            v.src.close()
    return dict(file=name,duration=count/fps)


def coach_package(server, key, data, progress):
    views = data["views"]
    question = data["question"].strip()
    check(len(views) == 2 and views[0]["id"] == key and 0 < len(question) <= 1000)
    seen, clips = set(), []
    lines = ["Question au coach", "", question, "", "Deux extraits silencieux à vitesse réelle.", ""]
    for label, spec in zip("AB", views):
        info, meta = server.info(spec["id"])
        state = load_state(meta, info, server.private, server.cache)
        if state["rev"] != spec["rev"]:
            raise Conflict("Les repères ont changé. Recharge les séries.")
        index = spec["index"]
        check(type(index) is int and 0 <= index < len(state["segments"]))
        check((info["sha"], index) not in seen)
        seen.add((info["sha"], index))
        seg = state["segments"][index]
        check(seg["status"] in ("review", "complete"))
        pts = info["pts"]
        lo, hi = pts[seg["start"]], pts[seg["top"]]
        others = [r for i, r in enumerate(state["segments"]) if i != index]
        start = max([0., lo-.55] + [pts[r["top"]] for r in others if r["top"] <= seg["start"]])
        end = min([pts[-1], hi+.7] + [pts[r["start"]] for r in others if r["start"] >= seg["top"]])
        check(start < end)
        clips.append((label, dict(spec, offset=0), start, end))
        from .trackers import for_rep
        selection, row = for_rep(server, display(server,meta), info, state, index)
        context = [label, meta.get("date") or "", state["lift"], f"R{index+1}"]
        if meta.get("weight"):
            context.append(f"{meta['weight']:g} {meta['unit']}")
        if meta.get("rpe") is not None:
            context.append(f"RPE {meta['rpe']}")
        if row and row.get("avg") is not None:
            context.append(f"{selection.get('label', 'RepOne')} {row['avg']:.2f} m/s")
        lines.append(" · ".join(x for x in context if x))
    folder = server.cache/"exports"
    folder.mkdir(exist_ok=True, parents=True)
    target = folder/("atelier-"+secrets.token_hex(10)+".zip")
    tmp = target.with_suffix(".partial.zip")
    try:
        with ZipFile(tmp, "w") as archive:
            archive.writestr("Question.txt", "\r\n".join(lines).encode("utf-8-sig"))
            for i, (label, spec, start, end) in enumerate(clips):
                opts = dict(views=[spec], start=start, end=end, single=True, trail=False,
                            pose=False, rate=1, caption=label)
                result = render(server, spec["id"], opts, lambda pct: progress((100*i+pct)//2))
                path = folder/result["file"]
                try:
                    archive.write(path, label+".mp4")
                finally:
                    path.unlink(missing_ok=True)
        os.replace(tmp, target)
    finally:
        tmp.unlink(missing_ok=True)
    return dict(file=target.name)
