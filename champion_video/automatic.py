# SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
# SPDX-License-Identifier: GPL-3.0-only
"""Estimate the moving near-side plate without using the number of declared reps."""
from __future__ import annotations

import math
import threading
import av
import cv2
import numpy as np

# Select a track with the original excursion detector. Refine only the
# winning trace, once, so timing cannot feed back into target selection.
from .motion import candidate_track as track, candidate_segments as segment, refine
from .bench_timing import refine_presses
from .media import read_json, save_json

automatic_lifts = ("bench", "squat", "deadlift")
ALGORITHM = "sbd-1.6"
_guard = threading.Lock()
_active = {}


def cached(folder, info, lift):
    result = read_json(folder/"auto.json", {})
    # Keep previous proposals used in existing reviews and sensor calibration.
    if result.get("sha") != info["sha"] or result.get("lift") != lift:
        return None
    version = result.get("algorithm")
    if version == ALGORITHM:
        return result
    if version in ("sbd-1.1", "sbd-1.5") and lift == "bench" and result.get("segments"):
        # Reuse the original coordinates in memory. Leave the cache and
        # saved analyses intact. A manual review still takes precedence.
        return _time_bench(result, info)
    if version == "sbd-1.5":
        return result
    if version in ("sbd-1.3","sbd-1.4") and lift!="bench":
        return result
    # Archived reference proposals predate the profile search. Recompute
    # transient 1.2 proposals, which do not store independent ring sightings.
    if version=="sbd-1.1" and result.get("segments"):
        from .profile_search import at_lower_edge
        if lift!="deadlift" or not at_lower_edge(result,info):
            return result
    return None


def analyze(folder, info, lift, progress):
    with _guard:
        lock = _active.setdefault(folder, threading.Lock())
    with lock:
        prior = cached(folder, info, lift)
        if prior is not None:
            return prior
        data = run(folder/"video.mp4", info, lift, progress)
        if not data or len(data["segments"])>80:
            data=dict(points=[],anchors=[],segments=[])
        result=dict(sha=info["sha"],lift=lift,algorithm=ALGORITHM,**data)
        save_json(folder/"auto.json", result)
        if result["segments"]:
            save_json(folder/"detected.json", {"sha":info["sha"],"algorithm":ALGORITHM,"lift":lift})
        return result


def luma(path,step=1):
    """The proxy is 8-bit YUV420p. Read the luma plane without RGB conversion."""
    with av.open(str(path),options={"protocol_whitelist":"file"}) as src:
        stream=src.streams.video[0]
        stream.thread_type="FRAME"
        stream.thread_count=3
        for i,frame in enumerate(src.decode(stream)):
            if i%step:
                continue
            if frame.format.name in ("yuv420p","yuvj420p"):
                y=frame.planes[0]
                a=np.frombuffer(y,dtype=np.uint8,count=y.line_size*frame.height)
                yield i,a.reshape(frame.height,y.line_size)[:,:frame.width]
            else:
                yield i,frame.to_ndarray(format="gray")


def guided(path,info,lift,group,progress):
    """Use the plate sightings to recenter a short-term translation tracker.
    Never interpolate the bar through a long unseen portion of the recording.
    """
    n=info["frames"]
    ts=np.array(info["pts"])
    hits=np.array(group,dtype=float)
    rad=float(np.median(hits[:,3]))
    # Suppress isolated changes of rack/plate, while retaining fast turnarounds.
    keep=[]
    for f,x,y,r in group:
        nearby=[(u,v) for i,u,v,_ in group if 0<abs(ts[i]-ts[f])<=.68 and
                abs(x-u)<rad*.52 and abs(y-v)<rad*(.22+4.3*abs(ts[i]-ts[f]))]
        if nearby:
            keep.append((f,x,y))
    if len(keep)<3:
        return None
    idx=np.array([k[0] for k in keep])
    detected=set(idx)
    gx,gy=[np.interp(ts,ts[idx],[k[j] for k in keep]) for j in (1,2)]
    # An observable patch and a fresh local match are required on each frame.
    gap=np.minimum(np.abs(ts-ts[idx[np.searchsorted(idx,np.arange(n)).clip(max=len(idx)-1)]]),
                   np.abs(ts-ts[idx[(np.searchsorted(idx,np.arange(n))-1).clip(min=0)]]))
    patch=int(np.clip(rad*.30,18,58))
    scale=.5 if rad>65 else 1.
    half=max(9,round(patch*scale))
    # A straight line between ring sightings cuts across the bottom of a
    # press or a long stop at the top. Follow the actual image through that
    # turn, but require a close match at both real sightings before using it.
    bridge=lift=="bench" and len(idx)>=12
    out=[None]*n
    prev=None
    last_ring=None
    pending=None
    wait_for_ring=False
    restart=n
    for i,gray in luma(path):
        if i%18==0:progress(100*i//n)
        if i>=n:break
        if pending is not None and prev is None:
            out[pending:i]=[None]*(i-pending)
            pending=None
            last_ring=None
            wait_for_ring=True
        if wait_for_ring:
            if i not in detected:
                continue
            wait_for_ring=False
        if gap[i]>.55 and not (bridge and last_ring is not None and gap[i]<=.67):
            prev=None
            continue
        # Never restart a lost bench track on a stale extrapolated
        # position during reracking. Look for a fresh ring in this frame.
        if bridge and prev is None and i>idx[-1]:
            near=[(u,v) for u,v,r in circles(gray) if abs(r-rad)<.13*rad
                  and math.hypot(u-gx[i],v-gy[i])<.95*rad]
            if len(near)!=1:
                continue
            gx[i],gy[i]=near[0]
            restart=min(restart,i)
        if scale!=1:
            gray=cv2.resize(gray,None,fx=scale,fy=scale,interpolation=cv2.INTER_AREA)
        h,w=gray.shape
        if prev is None:
            last_ring=None
            x,y=gx[i]*scale,gy[i]*scale
            dx=dy=0.
            score=.59
        else:
            u,v=round(x),round(y)
            search=int(np.clip(rad*scale*4*(ts[i]-ts[i-1]),6,28))
            x0=max(0,round(u+dx)-half-search)
            y0=max(0,round(v+dy)-half-search)
            x1=round(u+dx)+half+search+1
            y1=round(v+dy)+half+search+1
            crop=gray[y0:y1,x0:x1]
            if min(crop.shape)<2*half+1:
                prev=None
                continue
            scores=cv2.matchTemplate(crop,prev,cv2.TM_CCOEFF_NORMED)
            _,score,_,(ix,iy)=cv2.minMaxLoc(scores)
            mx,my=refine(scores,ix,iy)
            nx,ny=x0+mx+half,y0+my+half
            dx=.75*(nx-u)+.25*dx
            dy=.75*(ny-v)+.25*dy
            x+=nx-u
            y+=ny-v
            deviation=math.hypot(x/scale-gx[i],y/scale-gy[i])
            if bridge and (deviation>rad*.65 or gap[i]>.55) and pending is None:
                if last_ring is not None and i not in detected and score>=.84:
                    pending=i
                elif gap[i]>.55:
                    prev=None
                    continue
            if pending is not None:
                if (score<.78 or deviation>1.40*rad or abs(x/scale-gx[i])>.62*rad
                        or ts[i]-ts[last_ring]>1.36 or ts[i]-ts[i-1]>.12
                        or (i in detected and deviation>.31*rad)):
                    prev=None
                    continue
            elif score<.49 or deviation>rad*.65:
                prev=None
                continue
        u,v=round(x),round(y)
        if min(u,v,w-u-1,h-v-1)<half:
            prev=None
            continue
        prev=gray[v-half:v+half+1,u-half:u+half+1].copy()
        if prev.std()<4:
            prev=None
            continue
        out[i]=[x/scale,y/scale,min(1.,score)]
        # Drift is bounded over time. Apply a smooth correction only at actual detections.
        if i in detected:
            if bridge:
                pending=None
                last_ring=i if math.hypot(x/scale-gx[i],y/scale-gy[i])<=rad*.31 else None
            x+=.20*(gx[i]*scale-x)
            y+=.20*(gy[i]*scale-y)
    if pending is not None:
        out[pending:]=[None]*(n-pending)
    good=[i for i in idx if out[i] and math.hypot(out[i][0]-gx[i],out[i][1]-gy[i])<rad*.36]
    if len(good)<3:
        return None
    for j,guide in enumerate((gx,gy)):
        residual=np.array([guide[i]-out[i][j] for i in good])
        residual=np.array([np.median(residual[max(0,k-1):k+2]) for k in range(len(good))])
        offset=np.interp(ts,ts[good],residual)
        for i,p in enumerate(out):
            if p:
                p[j]=round(float(p[j]+(offset[i] if i<restart else 0)),2)
                p[2]=round(float(p[2]),3)
                if not 0<=p[j]<(info["w"] if j==0 else info["h"]):
                    out[i]=None
    rows=segment(out,info,lift)
    if not rows:
        return None
    anchor=choose_anchor(group,info)
    return dict(points=out,segments=rows,anchors=[anchor])


def circles(gray):
    h, w = gray.shape
    ratio = min(1., 512/max(h, w))
    thumb = cv2.resize(gray, None, fx=ratio, fy=ratio, interpolation=cv2.INTER_AREA)
    blur = cv2.GaussianBlur(thumb, (5, 5), 1.15)
    width = min(blur.shape)
    found = cv2.HoughCircles(blur, cv2.HOUGH_GRADIENT_ALT, 1.5, width*.16,
                             param1=96, param2=.73, minRadius=max(9, round(width*.073)),
                             maxRadius=round(width*.45))
    out = []
    if found is None:
        return out
    for x, y, rad in found[0]/ratio:
        if min(x, w-x, y, h-y) < .27*rad:
            continue
        if any(math.hypot(x-a, y-b) < r*.48 for a,b,r in out):
            continue
        out.append((round(float(x)), round(float(y)), round(float(rad))))
    return out[:7]


class SceneMotion:
    """Reject repeated whole-frame bobs that look like bar travel.

    Measure two textured strips away from the lifter. Both strips must
    move by the same signed amount on several sampled frames.
    """
    def __init__(self):
        self.last = None
        self.up = self.down = self.pairs = 0

    def add(self, gray):
        thumb = cv2.resize(gray, (120, 160), interpolation=cv2.INTER_AREA)
        prev, self.last = self.last, thumb
        if prev is None:
            return
        self.pairs += 1
        changes = []
        for x in (2, 96):
            ref = prev[30:130, x+2:x+20]
            if ref.std() < 6:
                return
            region = thumb[:, x:x+22]
            matches = cv2.matchTemplate(region, ref, cv2.TM_CCOEFF_NORMED)
            _, peak, _, (_, y) = cv2.minMaxLoc(matches)
            if peak < .88 or abs(y-30) < 4 or peak < matches[30,2]+.08:
                return
            changes.append(y-30)
        if abs(changes[0]-changes[1]) <= 2:
            if changes[0] > 0:
                self.down += 1
            else:
                self.up+=1

    @property
    def repeated(self):
        return min(self.up,self.down) >= 2 and self.up + self.down >= .30*self.pairs


def scan(path, info, progress=lambda n: None, scene=None):
    n = info['frames']
    step = max(1,round(info['fps']/5),math.ceil(n/500))
    hits = []
    for i, gray in luma(path, step):
        if scene is not None:
            scene.add(gray)
        for x,y,r in circles(gray):
            hits.append((i,x,y,r))
        progress(round(i/n*44))
    return hits


def candidates(hits, info, lift):
    """Group concentric rings into recurring tracks, preferring motion over fixed racks."""
    if len(hits)<3:
        return []
    pts = info["pts"]
    target = {"squat":1.1, "bench":.58, "deadlift":1.0}[lift]
    a = np.array(hits,dtype=float)
    frames_,xs,ys,rs = a.T
    width = min(info["w"],info["h"])
    groups = []
    for f,x,y,r in hits:
        if any(abs(r-q[0])<q[0]*.14 and abs(x-q[1])<q[0]*.45 for q in groups):
            continue
        subset = a[(abs(xs-x)<r*.93) & (rs>r*.62) & (rs<r*1.40)]
        if len(subset)<3:
            continue
        # Several different circles can occupy the same column. Keep one per sample.
        subset = sorted(subset,key=lambda t: abs(t[1]-x)/r+abs(t[3]-r)*1.4/r,reverse=True)
        group = sorted({int(item[0]):tuple(map(int,item)) for item in subset}.values())
        if len(group)<3:
            continue
        ar = np.array(group)
        lo,hi = np.percentile(ar[:,2],[5,95])
        span = hi-lo
        amp = span/(2*r)
        if span < max(.043*info["h"],r*.39) or amp>target*3.5:
            continue
        pair = np.diff(ar,axis=0)
        times = np.diff([pts[i] for i in ar[:,0]])
        moves = (np.abs(pair[:,2]) > max(.035*r,4)) & (times<.82) & (np.abs(pair[:,2])<r*(times*7+.25))
        moves &= np.abs(pair[:,1]) < .32*r+.7*np.abs(pair[:,2])
        if not moves.any():
            continue
        score = (moves.sum()**.75 * len(group)**.25 * (r/width)**1.25
                 / (1+.65*abs(math.log(amp/target))))
        groups.append((r,x,score,group))
    return sorted(groups,key=lambda q:-q[2])


def choose_anchor(group, info, phase=.50):
    a = np.array(group)
    mid_x, mid_y, mid_r = np.median(a[:,1:],axis=0)
    lo,hi = np.percentile(a[:,2],[6,94])
    centre = .5*(lo+hi)
    mid_t = group[0][0]+phase*(group[-1][0]-group[0][0])
    def cost(row):
        f,x,y,r = row
        return (abs(y-centre)/(hi-lo)+abs(r-mid_r)/mid_r*.6+
                abs(x-mid_x)/mid_r*.45 + abs(f-mid_t)/info["frames"]*.58)
    f,x,y,r = min(group,key=cost)
    return dict(frame=f,x=x,y=y,r=int(np.clip(round(mid_r*.25),16,48)))


def support(result,group,info):
    if not result or not result["segments"]:
        return 0.
    points=result["points"]
    same=sum(1 for i,x,y,r in group if points[i] and math.hypot(x-points[i][0],y-points[i][1])<.44*r)
    # A symmetric sleeve can jump to its reflection and back between two sightings.
    # Even excellent sampled agreement must not hide these local discontinuities.
    valid=[i for i,p in enumerate(points) if p is not None]
    breaks=0
    for i,j in zip(valid,valid[1:]):
        dt=info["pts"][j]-info["pts"][i]
        if dt<.15 and math.dist(points[i][:2],points[j][:2])>max(.042,2*dt)*info["h"]:
            breaks+=1
    return (same/len(group))*max(.05,1-.32*breaks)


def _turnaround(path,info,points,left,right,radius,span):
    """Find a bottom obscured in the first pass. Never fill a gap in a velocity trace."""
    from .motion import frames, follow
    pts=info["pts"]
    if not (3<=right-left<=40 and .09<=pts[right]-pts[left]<=.55):
        return None
    if any(not 0<pts[j]-pts[j-1]<=.12 for j in range(left+1,right+1)):
        return None
    def walk(images):
        x,y=points[images[0][0]][:2]
        return dict(follow(images,dict(x=x,y=y),radius,info["fps"]))
    try:
        images=list(frames(path,left,right))
        if len(images)!=right-left+1:
            return None
        forward,back=walk(images),walk(images[::-1])
    except (ValueError,cv2.error):
        return None
    observed=[]
    for j,gray in images:
        a,b=forward.get(j),back.get(j)
        if (not a or not b or min(a[2],b[2])<.77
                or math.dist(a[:2],b[:2])>min(.70*radius,.08*span)):
            return None
        if left<j<right:
            rims=[r for x,y,r in circles(gray) if 3.25*radius<=r<=4.75*radius
                  and max(math.hypot(x-c[0],y-c[1]) for c in (a,b))<=.24*r]
            if len(rims)==1:
                observed.append(j)
    f=max(forward,key=lambda i:forward[i][1])
    b=max(back,key=lambda i:back[i][1])
    if (abs(pts[f]-pts[b])>.085 or not left<f<right or len(observed)<2
            or min(abs(pts[f]-pts[j]) for j in observed)>.07):
        return None
    # Timing cue only. Both passes saw a low point and the same upward
    # turn, but their absolute centres are not precise enough for speed.
    for track in (forward,back):
        if (track[f][1]-track[right][1]<.12*span
                or sum(max(0,track[j+1][1]-track[j][1]) for j in range(f,right))>.08*span):
            return None
    return f


def bench_turns(path,info,result):
    """Revisit a short proposal beginning immediately after lost tracking."""
    if not result or not result.get("points") or not result.get("anchors"):
        return result
    rows,points=result["segments"],result["points"]
    ends=[(points[r["push"]][1],points[r["top"]][1]) for r in rows
          if r["status"]=="review" and points[r["push"]] and points[r["top"]]]
    if len(ends)<5 or not any(r["status"]=="short" for r in rows):
        return result
    low,high=np.median(ends,axis=0)
    span=low-high
    if span<.08*info["h"]:
        return result
    revised=rows.copy()
    for index,row in enumerate(rows):
        right=row["push"]
        if not index or row["status"]!="short" or right<2 or points[right-1]:
            continue
        left=right-1
        while left>row["start"] and not points[left]:
            left-=1
        top=points[row["top"]]
        if (not points[left] or not points[right] or not top or left<=row["start"]
                or abs(top[1]-high)>.16*span or abs(points[left][1]-low)>.16*span
                or points[left][1]-top[1]<.82*span):
            continue
        bottom=_turnaround(path,info,points,left,right,result["anchors"][0]["r"],span)
        if bottom is not None:
            revised[index]=dict(row,bottom=bottom,push=bottom,status="review")
    return dict(result,segments=revised)


def _time_bench(result, info):
    if not result or not result.get("points") or not result.get("segments"):
        return result
    rows = refine_presses(result["points"], info, result["segments"])
    return dict(result, segments=rows)


def run(path, info, lift, progress=lambda n:None, hits=None):
    if lift not in ("squat","bench","deadlift"):
        raise ValueError("Indique d’abord le mouvement de la série.")
    if hits is None:
        scene = SceneMotion()
        hits = scan(path,info,progress,scene)
        if scene.repeated:
            progress(99)
            return None
    from .profile_search import recover
    primary = _primary(path, info, lift, lambda n: progress(44+int((n-44)*.5)), hits)
    result = recover(path,info,lift,hits,primary,lambda n:progress(72+int(n*.27)))
    if lift=="bench":
        from .profile_search import bench_track
        result=bench_track(path,info,hits,result)
        result=_time_bench(bench_turns(path,info,result), info)
    progress(99)
    return result


def _primary(path,info,lift,progress,hits):
    groups = candidates(hits,info,lift)
    if not groups:
        return None
    group = groups[0][3]
    anchor = choose_anchor(group,info)
    try:
        result = track(path,info,[anchor],lift,lambda n:progress(44+round(n*.40)))
    except ValueError:
        result = None
    quality=support(result,group,info)
    if quality<.76:
        alternate_anchor=choose_anchor(group,info,.34 if anchor["frame"]>.45*info["frames"] else .67)
        if alternate_anchor["frame"]!=anchor["frame"]:
            try:
                other=track(path,info,[alternate_anchor],lift,lambda n:progress(84+round(n*.09)))
                alternate=support(other,group,info)
                if alternate>quality:
                    result,quality=other,alternate
            except ValueError:
                pass
    if quality<.76:
        other=guided(path,info,lift,group,lambda n:progress(93+round(n*.06)))
        alternate=support(other,group,info)
        if alternate>quality:
            result,quality=other,alternate
    if quality<.46:
        return None
    progress(99)
    return result
