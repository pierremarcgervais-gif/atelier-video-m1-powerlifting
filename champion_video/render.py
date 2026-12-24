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

import av
import cv2
import numpy as np

from .media import decoder, read_json
from .motion import safe_pose, drawing_pose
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
        row = drawing_pose(pose,state,f)
        for side,c in [(0,COLORS[1]),(7,ORANGE)]:
            body=row[side:side+7]
            path(im,[body[2],body[1],body[0],*body[3:]],c)
            for q in body:
                if q:
                    cv2.circle(im,xy(q),6,YELLOW if len(q)==2 else c,-1,cv2.LINE_AA)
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


def _export_frames(path, pts, first, last):
    """Match the proxy's PTS, even when its nominal FPS drifts from the clock."""
    index = first
    # Proxy timestamps are rounded to microseconds by media.encode.
    tolerance = 1e-6
    for seek in ((True, False) if first else (False,)):
        try:
            with av.open(str(path), options={"protocol_whitelist": "file"}) as src:
                stream = src.streams.video[0]
                stream.thread_count = 3
                if seek:
                    tick = round(pts[index]/stream.time_base)
                    src.seek(tick, stream=stream, backward=True, any_frame=False)
                for number, frame in enumerate(src.decode(stream)):
                    if not seek and number < index:
                        continue
                    stamp = frame.time
                    if seek and stamp is not None and stamp < pts[index]-tolerance:
                        continue
                    if stamp is None or abs(stamp-pts[index]) > tolerance:
                        # A seek may have jumped past the requested frame. Reopen
                        # and decode sequentially, resuming at the first missing PTS.
                        break
                    yield index, frame.to_ndarray(format="bgr24")
                    if index == last:
                        return
                    index += 1
        except av.error.FFmpegError as exc:
            if not seek:
                raise ValueError("Lecture de l’image impossible.") from exc
    raise ValueError("Image manquante dans la copie de lecture.")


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
        self.pose=None
        if options["pose"]:
            self.pose=safe_pose(read_json(folder/"pose.json"),self.info,self.state["lift"])
            if not self.pose and self.state.get("poseEdits"):
                self.pose={"lift":self.state["lift"],"rows":{},"step":1}
        self.src=_export_frames(folder/"video.mp4",self.pts,self.frame(start),self.frame(end))
        self.current=-1
        self.width,self.height=self.info["w"],self.info["h"]

    def frame(self,t):
        return max(0,bisect_right(self.pts,t+self.offset)-1)

    def paint(self, canvas, t, index, header, crop, annotated, english):
        col = COLORS[index]
        k = self.frame(t)
        if t+self.offset < self.pts[0]-.03 or t+self.offset > self.pts[-1]+.03:
            if header:
                caption(canvas, "Outside clip" if english else "Hors plage", 16, 36, col)
            return
        while self.current < k:
            self.current, self.image = next(self.src)
        seg = (self.segments[self.index] if self.single and self.segments else
               next((s for s in self.segments if s["start"] <= k <= s["top"]+.5*self.info["fps"]), None))
        im = self.image
        if annotated and not self.caption:
            im = im.copy()
            overlay(im, k, self.state, seg, col, self.pose, self.trail)
        x, y, width, height = crop
        h, w = canvas.shape[:2]
        src = im[y:y+height, x:x+width]
        canvas[header:] = cv2.resize(src, (w, h-header), interpolation=cv2.INTER_AREA)
        if not header:
            return
        name = (self.caption or "ABC"[index])+"   "+self.state["lift"].upper()
        if self.meta["weight"]:
            name += f"  {self.meta['weight']:g} {self.meta['unit']}"
        if seg:
            name += f"   R{self.segments.index(seg)+1}"
            if seg["status"] in {"short", "partial"}:
                name += " ?"
        caption(canvas, name if w >= 345 else name.split()[0]+(f"  R{self.index+1}" if seg else ""), 12, 35, col)
        if w >= 480 or 220 <= w < 345:
            caption(canvas, f"{self.pts[k]:.3f} s", w-142, 35, (228,227,225))


SIZES = {"reel": (1080,1920), "square": (1080,1080),
         "portrait": (1080,1350), "wide": (1920,1080)}
FPS = 30


def source_crop(width, height, out_width, out_height, position):
    """Use only the excess on the relevant axis, in source pixels."""
    scale = min(width/out_width, height/out_height)
    cw = max(1, min(width, round(out_width*scale)))
    ch = max(1, min(height, round(out_height*scale)))
    cx = round((width-cw)*position/100)
    cy = round((height-ch)*position/100)
    return cx, cy, cw, ch


def layout(views, fmt, framing, header):
    """Return the encoded canvas and one destination rectangle per view."""
    count = len(views)
    gap = 4
    space = gap*(count-1)
    ratios = [v.width/v.height for v in views]
    if fmt in SIZES:
        width, height = SIZES[fmt]
        if framing == "stack":
            cells = []
            available = (height-space)//count
            for i, ratio in enumerate(ratios):
                h = min(available-header, max(1, int(width/ratio)))
                w = min(width, max(1, round(h*ratio)))
                top = (available-h-header)//2 + i*(available+gap)
                cells.append(((width-w)//2, top, w, h+header))
            return width, height, cells
        if framing == "crop":
            return width, height, [(0,0,width,height)]
        h = min(height-header, int((width-space)/sum(ratios)))
        widths = [max(1, int(h*r)) for r in ratios]
    else:
        # Preserve the original output dimensions for existing native clips.
        h = min(1280, int(1908/sum(ratios)))//2*2
        widths = [round(h*r/2)*2 for r in ratios]
        width, height = sum(widths)+space, h+header
    check(h > 0 and min(widths) > 0)
    x = (width-sum(widths)-space)//2
    y = (height-h-header)//2
    cells = []
    for w in widths:
        cells.append((x,y,w,h+header))
        x += w+gap
    return width, height, cells


class Composition:
    """One shared framing and timing path for the local preview and final file."""
    def __init__(self, server, key, data, preview=False):
        fmt = data.get("format","native")
        framing = data.get("framing","fit")
        self.position = data.get("position",50)
        specs = data["views"]
        check(fmt in (*SIZES, "native", "compact"))
        check(isinstance(specs,list) and 1 <= len(specs) <= 3)
        check(specs[0]["id"] == key and specs[0]["offset"] == 0)
        check(framing == "fit" or (fmt in SIZES and framing == ("crop" if len(specs)==1 else "stack")))
        check(type(self.position) is int and 0 <= self.position <= 100)
        check(all(type(data.get(k,True)) is bool for k in ("header","annotations")))
        check(type(data["rate"]) in (int,float) and data["rate"] in (.1,.25,.5,.75,1,1.5))
        self.format = fmt
        self.header = 54 if data.get("header",True) else 0
        self.annotated = data.get("annotations",True)
        self.english = data.get("language") == "en"
        self.start, end, self.rate = data["start"], data["end"], data["rate"]
        check(0 <= self.start < end <= server.info(key)[0]["pts"][-1]+.001)
        self.count = max(1, math.ceil((end-self.start)*FPS/self.rate))
        self.index = 0
        if preview:
            self.index = data.get("previewIndex",0)
            check(type(self.index) is int and 0 <= self.index < self.count)
        begin = self.time(self.index)
        options = dict(data, pose=data["pose"] and self.annotated)
        self.views = [Clip(server,s,begin,begin if preview else end,options) for s in specs]
        self.width, self.height, self.cells = layout(self.views,fmt,framing,self.header)
        self.axis = None
        self.crops = []
        for view, (_,_,w,h) in zip(self.views, self.cells):
            crop = (0,0,view.width,view.height)
            if framing == "crop":
                crop = source_crop(view.width,view.height,w,h-self.header,self.position)
                if crop[2] < view.width:
                    self.axis = "x"
                elif crop[3] < view.height:
                    self.axis = "y"
            self.crops.append(crop)
        self.output = (self.width,self.height)
        if fmt == "compact":
            factor = 720/max(self.output)
            self.output = tuple(max(2, int(d*factor/2)*2) for d in self.output)

    def time(self, index):
        return self.start + index*self.rate/FPS

    def paint(self, index):
        image = np.full((self.height,self.width,3),[24,19,15],dtype=np.uint8)
        for i,(v,box,crop) in enumerate(zip(self.views,self.cells,self.crops)):
            x,y,w,h = box
            v.paint(image[y:y+h,x:x+w],self.time(index),i,self.header,crop,self.annotated,self.english)
        if self.format == "compact":
            return cv2.resize(image,self.output,interpolation=cv2.INTER_AREA)
        return image

    def close(self):
        for view in self.views:
            view.src.close()


def preview(server,key,data):
    """Return one frame from the MP4 timeline, without storing an export or metadata."""
    import base64
    comp = Composition(server,key,data,preview=True)
    try:
        image = comp.paint(comp.index)
        if max(comp.output) > 720:
            scale = 720/max(comp.output)
            image = cv2.resize(image,None,fx=scale,fy=scale,interpolation=cv2.INTER_AREA)
        ok, encoded = cv2.imencode(".jpg",image,[cv2.IMWRITE_JPEG_QUALITY,92])
        check(ok)
        return dict(jpeg=base64.b64encode(encoded).decode("ascii"), size=comp.output,
                    count=comp.count, axis=comp.axis, time=comp.time(comp.index))
    finally:
        comp.close()


def render(server,key,data,progress):
    comp = Composition(server,key,data)
    width,height = comp.output
    folder = server.cache/"exports"
    folder.mkdir(exist_ok=True,parents=True)
    name = "atelier-"+secrets.token_hex(10)+".mp4"
    target = folder/name
    tmp = target.with_suffix(".partial.mp4")
    quality = "27" if comp.format == "compact" else "18"
    cmd = [decoder(),"-nostdin","-loglevel","error","-y","-f","rawvideo","-vcodec","rawvideo",
           "-pix_fmt","bgr24","-s",f"{width}x{height}","-r",str(FPS),"-i","pipe:0",
           "-an","-map_metadata","-1","-c:v","libx264","-pix_fmt","yuv420p","-preset","veryfast","-crf",quality,
           "-threads","5","-movflags","+faststart",str(tmp)]
    try:
        with subprocess.Popen(cmd,stdin=subprocess.PIPE,creationflags=getattr(subprocess,"CREATE_NO_WINDOW",0)) as proc:
            for k in range(comp.count):
                proc.stdin.write(memoryview(comp.paint(k)))
                progress(round(99*k/comp.count))
            proc.stdin.close()
            if proc.wait():
                raise RuntimeError("Échec de l’export MP4.")
        os.replace(tmp,target)
    finally:
        tmp.unlink(missing_ok=True)
        comp.close()
    return dict(file=name,duration=comp.count/FPS)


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
