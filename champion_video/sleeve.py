# SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
# SPDX-License-Identifier: GPL-3.0-only
"""Recover navigation cues when a full-sized plate cannot be tracked.

Optical flow locates upward motion. Repeated appearances at the extremes
and independent cap sightings are required before returning a proposal.
The short local matches belong to the player only, never to metrology.
"""
import math
import cv2
import numpy as np

def sample_motion(path,info,decode,progress=lambda n:None):
    # Fixed grid of local features with a coarse estimate of camera drift.
    stride=max(1,round(info["fps"]/14),math.ceil(info["frames"]/3000))
    h,w=info["h"],info["w"]
    scale=min(1.,300/max(h,w))
    H,W=round(h*scale),round(w*scale)
    margin=9
    grid=np.mgrid[margin:H-margin:9,margin:W-margin:9][::-1].reshape(2,-1).T.astype(np.float32)
    inner=(abs(grid[:,0]-W/2)<W*.38)&(abs(grid[:,1]-H*.50)<H*.466)
    if not len(grid):
        return np.array([]),np.array([]),np.array([])
    last=None
    embeddings=[]
    flows=[]
    for j,gray in decode(path,stride):
        if j>=info['frames']:break
        im=cv2.resize(gray,(W,H),interpolation=cv2.INTER_AREA)
        thumb=cv2.resize(im,(48,54),interpolation=cv2.INTER_AREA)
        embeddings.append(thumb)
        if last is not None:
            new,ok,err=cv2.calcOpticalFlowPyrLK(last,im,grid,None,winSize=(17,17),maxLevel=2,
                criteria=(cv2.TERM_CRITERIA_EPS|cv2.TERM_CRITERIA_COUNT,12,.04))
            valid=(ok.ravel()>0)&(err.ravel()<26)
            delta=new-grid
            border=delta[valid&~inner]
            shift=np.median(border,axis=0) if len(border)>10 else np.zeros(2)
            delta=delta-shift
            dx,dy=delta.T
            region=inner&valid&(abs(dx)<abs(dy)*1.38+1)&(abs(dy)<H*.21)
            v=dy[region]/H
            pos=np.sort(np.where(v>0,v,0))[::-1]
            neg=np.sort(np.where(v<0,-v,0))[::-1]
            cap=max(10,len(grid)//16)
            flows.append((pos[:cap].sum()/cap,neg[:cap].sum()/cap,float(np.linalg.norm(shift))/H))
        last=im
        if j%(stride*20)==0:progress(round(100*j/info['frames']))
    return np.arange(len(embeddings))*stride,np.array(embeddings),np.array(flows)


def bursts(frames,flow,info):
    # Upward flow is negative y. Separate complete changes of direction from jitter.
    dy=flow[:,1]-flow[:,0]
    pts=np.asarray(info['pts'])[frames]
    dt=np.diff(pts)
    speed=dy/np.maximum(dt,.01)
    smooth=np.convolve(speed,[.2,.6,.2],mode='same')
    noise=max(.024,min(.080,.13*np.percentile(abs(smooth),90)))
    pieces=[]
    start=None
    for j,z in enumerate(smooth):
        if z>noise:
            if start is None:
                start=j
            end=j+1
        if start is not None and (z < -noise or pts[j]-pts[end]>.29 or j+1==len(smooth)):
            amp=float(dy[start:end].sum())
            if amp>.023 and pts[end]-pts[start]>.15:
                pieces.append((start,end,amp))
            start=None
    merged=[]
    for s,e,amp in pieces:
        if merged:
            prev,stop,h=merged[-1]
            down=-dy[stop:s].sum()
            if down<.040 and pts[s]-pts[stop]<1.25:
                merged[-1]=(prev,e,amp+h-down)
                continue
        merged.append((s,e,amp))
    return merged


def bench_cycles(frames,thumbs,flow,info,bursts_,rows):
    """Confirm weak presses from recurring low and high positions in this clip.

    Optical flow measures all moving pixels. A tired or occluded arm can
    contribute less even when the bar returns to the usual height. A press
    must agree with *both* reference poses. Never count the unrack or turn a
    cadence gap alone into a rep.
    """
    good=[row for row in rows if row["status"]=="review"]
    if len(good)<5:
        return rows
    ix={int(f):n for n,f in enumerate(frames)}
    starts=[ix[r["push"]] for r in good]
    ends=[ix[r["top"]] for r in good]
    pts=np.asarray(info["pts"])[frames]
    image=thumbs[:,1:-2,3:-3].reshape(len(frames),-1).astype(np.float32)
    low=np.median(image[starts],axis=0)
    high=np.median(image[ends],axis=0)
    delta=high-low
    delta[np.abs(delta)<9]=0
    energy=float(delta@delta)
    if energy<10000:
        return rows
    phase=(image-low)@delta/energy
    if np.percentile(phase[starts],75)>.35 or np.percentile(phase[ends],25)<.65:
        return rows
    scale=np.percentile([v for _,_,v in bursts_],60)
    motion=flow[:,1]-flow[:,0]
    duration=np.median(pts[ends]-pts[starts])
    def confirmed(a,b,left):
        # Test each endpoint, not just their difference. A half press
        # followed by a rack hook must not pass on account of the hook.
        if not (left<a<b and phase[a]<=.30 and phase[b]>=.76 and phase[b]-phase[a]>=.63):
            return False
        if np.max(phase[left:a])<.70 or -np.minimum(0,motion[left:a]).sum()<.45*scale:
            return False
        d=image[b]-image[a]
        return float(d@delta) >= .48*math.sqrt(energy*float(d@d))
    def after_hold(left,right):
        # The whole-frame flow can cancel out when the legs move opposite
        # the bar. Search the repeated poses only after a quiet upper hold.
        # Require two descents and a single independently observed press.
        if pts[right]-pts[left]<max(3.,3*duration) or phase[right]>.35:
            return []
        ups=np.flatnonzero((phase[left:right-1]<.60)&(phase[left+1:right]>=.60))+left+1
        candidates=[]
        for mid in ups:
            lo=max(left,int(np.searchsorted(pts,pts[mid]-min(2.,1.6*duration))))
            hi=min(right,int(np.searchsorted(pts,pts[mid]+min(1.3,duration))))
            if lo>=mid or hi<=mid:
                continue
            start=lo+int(np.argmin(phase[lo:mid]))
            top=mid+int(np.argmax(phase[mid:hi]))
            if (phase[start]>.23 or phase[top]<.83 or pts[right]-pts[top]<.30
                    or not .25<=pts[top]-pts[start]<=min(3.,2*duration)
                    or not confirmed(start,top,left)):
                continue
            # No isolated phase spike, no cut, no second dip on the way up.
            travel=np.diff(phase[start:top+1])
            if (np.max(travel)>.43 or -np.minimum(travel,0).sum()>.20
                    or np.maximum(motion[start:top],0).sum()<.20*scale
                    or flow[start:top,1].sum()<.50*scale
                    or -np.minimum(0,motion[top:right]).sum()<.50*scale):
                continue
            down=max(left,int(np.searchsorted(pts,pts[start]-min(2.5,1.8*duration))))
            falling=np.flatnonzero(motion[down:start]<-.034*scale)
            if not len(falling):
                continue
            begin=down+int(falling[0])
            rest=max(left,int(np.searchsorted(pts,pts[begin]-1.2)))
            if (pts[begin]-pts[rest]<1 or pts[start]-pts[begin]<.24
                    or np.min(phase[rest:begin+1])<.55
                    or np.ptp(phase[rest:begin+1])>.22
                    or -np.minimum(0,motion[begin:start]).sum()<.42*scale):
                continue
            candidates.append(dict(start=int(frames[begin]),bottom=int(frames[start]),
                                   push=int(frames[start]),top=int(frames[top]),status="review"))
        return candidates

    out=[]
    for row in rows:
        a,b=ix[row["push"]],ix[row["top"]]
        left=ix[out[-1]["top"]] if out else 0
        if row["status"]=="short" and confirmed(a,b,left):
            row=dict(row,status="review")
        if out and len(rows)<80:
            # Only fill an interior gap. Require an upward burst plus
            # actual downward travel on each side of the recovered push.
            extra=[]
            for s,e,amp in bursts_:
                if not (left<s<e<a and .24*scale<=amp<.48*scale):
                    continue
                if pts[a]-pts[e]<.24 or pts[s]-pts[left]<.22:
                    continue
                lo=max(left+1,int(np.searchsorted(pts,pts[s]-min(.60,.7*duration))))
                start=lo+int(np.argmin(phase[lo:s+1]))
                if not (.18<=pts[e]-pts[start]<=min(6.,2.2*duration)):
                    continue
                if not confirmed(start,e,left) or phase[a]>.40:
                    continue
                if -np.minimum(0,motion[e:a]).sum()<.4*scale:
                    continue
                high_start=left+int(np.argmax(phase[left:start]))
                extra.append(dict(start=int(frames[high_start]),bottom=int(frames[start]),
                                  push=int(frames[start]),top=int(frames[e]),status="review"))
            if not extra:
                extra=after_hold(left,a)
            if len(extra)==1:
                out.extend(extra)
                row=dict(row,start=max(row["start"],extra[0]["top"]))
        out.append(row)
    return out if len(out)<=80 else rows


def cycles(frames,thumbs,flow,info,lift):
    """Recover intervals from repeated changes of direction, never from a target count."""
    if len(frames)<16 or len(flow)!=len(frames)-1:
        return []
    periods=bursts(frames,flow,info)
    raw=periods
    if len(periods)<3:
        return []
    pts=np.asarray(info["pts"])[frames]
    dt=np.diff(pts)
    if np.max(dt)>.19 or np.any(dt<=0):
        return []
    # Jitter, moving cameras and one-off crossings must not create a set.
    if np.percentile(flow[:,2]/dt,90)>.065:
        return []
    dy=flow[:,1]-flow[:,0]
    typical=np.percentile([p[2] for p in periods],60)
    if typical<(.044 if lift=="bench" else .085):
        return []
    periods=[p for p in periods if p[2]>=.48*typical and p[2]<1.85*typical]
    if len(periods)<3 or len(periods)>80:
        return []
    # Confirm that a low position and a high position actually recur.
    delta=np.stack([thumbs[s].astype(np.float32)-thumbs[e] for s,e,_ in periods])
    delta=delta[:,1:-2,3:-3].reshape(len(periods),-1)
    model=np.median(delta,axis=0)
    if np.mean(abs(model))<1.25:
        return []
    similarity=(delta@model)/np.maximum(1.,np.linalg.norm(delta,axis=1)*np.linalg.norm(model))
    if np.median(similarity)<.46:
        return []
    rows=[]
    for (s,e,amp),sim in zip(periods,similarity):
        if sim<.15 or not .18<=pts[e]-pts[s]<=8:
            continue
        # Only the upward portion is needed at the deadlift. Otherwise find
        # the preceding descent and reject isolated reracks and walkouts.
        left=int(np.searchsorted(pts,pts[s]-5.5))
        if rows:
            left=max(left,rows[-1][3])
        if left>=s:
            if lift!='deadlift':
                continue
            left=s
        descent=-np.minimum(0,dy[left:s]).sum()
        if (lift!="deadlift" or rows) and descent<.37*amp:
            continue
        if lift=="deadlift":
            start=max(left,int(np.searchsorted(pts,pts[s]-.45)))
        else:
            curve=np.cumsum(np.maximum(-dy[left:s][::-1],0))
            start=s-1-min(len(curve)-1,int(np.searchsorted(curve,.98*min(descent,amp*1.25))))
        # For navigation prefer the short plateau after a pull. Stop at
        # the next downward motion rather than following the return.
        top=e
        if lift=="deadlift":
            while (top<len(dy) and pts[top+1]-pts[e]<=.21
                   and dy[top]>-.030*amp and dy[top]/dt[top]>-.095):
                top+=1
        if rows and s<=rows[-1][3]:
            continue
        rows.append((start,s,s,top,amp))
    if len(rows)<3:
        return []
    detected=[dict(start=int(frames[start]),bottom=int(frames[b]),push=int(frames[s]),
                 top=int(frames[e]),status="short" if amp<.60*typical else "review")
            for start,b,s,e,amp in rows]
    return bench_cycles(frames,thumbs,flow,info,raw,detected) if lift=="bench" else detected


def upper_frames(row,info,bench):
    top=row["top"]
    frames=[top,max(row["push"],top-round(info["fps"]*.18))]
    if bench:
        # Slow reps often turn the cap toward the camera just after the
        # vertical rise ends. Sample again on the plateau, before descent.
        frames.extend([min(info["frames"]-1,top+round(info["fps"]*.10)),
                       max(row["push"],top-round(info["fps"]*.08))])
    return tuple(dict.fromkeys(frames))


def center_cap(gray,point,seed):
    """Require a compact circular face near the local template match."""
    x,y=map(round,point[:2])
    r=max(4,round(seed["r"]/1.55))
    pad=round(1.9*r)
    if min(x,y,gray.shape[1]-1-x,gray.shape[0]-1-y)<pad:
        return None
    patch=gray[y-pad:y+pad+1,x-pad:x+pad+1]
    # Correlate with a dark centre and a brighter rim. A drifting hand or
    # bracelet may have contrast but rarely supports a ring on several sides.
    rad=round(1.28*r)
    yy,xx=np.mgrid[-rad:rad+1,-rad:rad+1]
    rho=np.hypot(xx,yy)/r
    model=np.clip((rho-.78)*3,0,1).astype(np.float32)
    response=cv2.matchTemplate(patch.astype(np.float32),model,cv2.TM_CCOEFF_NORMED)
    margin=pad-rad
    distance=np.arange(-margin,margin+1,dtype=np.float32)**2
    score=response-.35*(distance[:,None]+distance)/r**2
    _,peak,_,(mx,my)=cv2.minMaxLoc(score)
    if peak<.26:
        return None
    cut=patch[my:my+2*rad+1,mx:mx+2*rad+1]
    core=cut[rho<.64]
    ring=cut[(rho>1.02)&(rho<1.26)]
    # A visible end face is fairly uniform. Reject shadows spanning the
    # wrist, and match the contrast on both sides of the proposed centre.
    if core.std()>13 or np.mean(ring>core.mean()+max(8,core.std()))<.54:
        return None
    from .motion import refine
    dx,dy=refine(score,mx,my)
    return [round(float(x+dx-margin),2),round(float(y+dy-margin),2)]


def locks(info,rows,evidence,bench=False):
    """Locate a recurring, mobile, small round feature near the upper position."""
    if not evidence:
        return []
    span=min(info['w'],info['h'])
    h=info['h']
    radius=.11*span
    low=[p for r in rows for p in evidence.get(r['push'],())]
    high=[]
    for index,r in enumerate(rows):
        for f in upper_frames(r,info,bench):
            for x,y,rad,score in evidence.get(f,[]):
                if score<.91 or rad<.006*span or rad>.025*span or min(x,info["w"]-x,y,h-y)<2*rad:
                    continue
                # Fixed bolts and rack lettering may look like a sleeve. Exclude
                # features seen in the same spot at the bottom on several reps.
                if sum(abs(x-a)<rad and abs(y-b)<rad for a,b,*_ in low)>=max(2,.16*len(rows)):
                    continue
                high.append((index,f,x,y,rad,score))
    if not high:
        return []
    sample=np.asarray(high)
    _,_,x,y,rad,q=sample.T
    weight=np.maximum(0,q-.88)**2
    best=None
    for j in np.argsort(-weight)[:120]:
        near=(abs(x-x[j])<radius)&(abs(y-y[j])<radius*.82)&(abs(rad-rad[j])<rad[j]*.55)
        nearby=np.flatnonzero(near)
        score=weight[nearby].sum()
        if best is None or score>best[0]:
            best=(score,nearby)
    subset=best[1]
    cx,cy,cr=np.median(sample[subset,2:5],axis=0)
    locked={}
    for j in subset:
        index,f,a,b,size,score=high[j]
        if abs(a-cx)>radius or abs(b-cy)>.85*radius or abs(size-cr)>.48*cr:
            continue
        if score<.96:
            continue
        if index not in locked or score>locked[index]['score']:
            locked[index]=dict(frame=f,x=a,y=b,r=round(1.55*size),score=score)
    if len(locked)<max(3,.25*len(rows)):
        return []
    return [locked[j] for j in sorted(locked)]


def follow_caps(path,info,seeds,decode,walk,progress,bench=False):
    """Draw only short local matches, never a continuous inferred bar path."""
    traces={}
    if not seeds:
        return traces
    # Each upper return can reacquire a missing cap independently. The small
    # luma buffer is released between anchors and never spans a whole clip.
    limit=max(1,min(round(info['fps']*.78),int(72_000_000/info['w']/info['h'])))
    pos=0
    batch=[]
    for j,gray in decode(path):
        if j>=info['frames'] or pos>=len(seeds):
            break
        seed=seeds[pos]
        f=seed['frame']
        if j<f-limit:
            continue
        batch.append((j,gray.copy()))
        next_mid=(f+seeds[pos+1]['frame'])//2 if pos+1<len(seeds) else info['frames']-1
        if j<min(next_mid,f+limit):
            continue
        mid=f-batch[0][0]
        if 0<=mid<len(batch):
            for seq in (reversed(batch[:mid+1]),batch[mid:]):
                for n,p in walk(seed,seq,info,min_match=.56):
                    if p[2]<.69:
                        break
                    xy=center_cap(batch[n-batch[0][0]][1],p,seed) if bench else p[:2]
                    if xy is not None:
                        traces[str(n)]=xy
        progress(int(100*j/info["frames"]))
        batch=[]
        pos+=1
    return traces


def observations(path,info,rows,decode,detector,progress,bench=False):
    """Look for round features near both ends of each observed movement."""
    ids=set()
    for row in rows:
        ids.add(row['push'])
        ids.update(upper_frames(row,info,bench))
    evidence={}
    patches={}
    for j,im in decode(path):
        if j not in ids:
            continue
        found=detector(im)
        evidence[j]=found
        for x,y,r,q in found:
            if min(x,info["w"]-x,y,info["h"]-y)<2*r:
                continue
            size=round(1.5*r)
            patch=im[y-size:y+size+1,x-size:x+size+1]
            patches[j,x,y]=cv2.resize(patch,(21,21),interpolation=cv2.INTER_AREA)
        progress(round(100*len(evidence)/len(ids)))
        if len(evidence)==len(ids):
            break
    return evidence,patches


def consistent(seeds,patches):
    """Reject an isolated match on a hand or on nearby hardware."""
    samples=[]
    usable=[]
    for seed in seeds:
        patch=patches.get((seed["frame"],seed["x"],seed["y"]))
        if patch is not None and patch.std()>7:
            usable.append(seed)
            samples.append((patch.astype(np.float32)-patch.mean())/patch.std())
    if len(samples)<3:
        return []
    a=np.stack(samples).reshape(len(samples),-1)
    template=np.median(a,axis=0)
    score=(a@template)/max(1.,np.linalg.norm(template)*math.sqrt(len(template)))
    return [s for s,q in zip(usable,score) if q>=.56]


def recover_motion(path,info,lift,progress):
    """Navigation only. No inferred positions enter distance or speed calculations."""
    from .automatic import luma
    from .profile_search import tips, walk
    if min(info['h'],info['w'])<150 or info['frames']<16 or info['fps']<7:
        return None
    frames,thumbs,flow=sample_motion(path,info,luma,lambda n:progress(round(.42*n)))
    rows=cycles(frames,thumbs,flow,info,lift)
    if not rows:
        return None
    bench=lift=="bench"
    evidence,patches=observations(path,info,rows,luma,tips,lambda n:progress(42+round(.32*n)),bench)
    seeds=locks(info,rows,evidence,bench)
    if not seeds:
        return None
    seeds=consistent(seeds,patches)
    if len(seeds)<max(3,.18*len(rows)):
        return None
    if bench:
        # Protect against a small dark bracelet detail that also looks
        # circular but lies well below the repeated top position.
        y=np.median([s["y"] for s in seeds])
        radius=np.median([s["r"] for s in seeds])
        seeds=[s for s in seeds if abs(s["y"]-y)<2.5*radius and s["r"]>=.80*radius]
        if len(seeds)<3:
            return None
    trace=follow_caps(path,info,seeds,luma,walk,lambda n:progress(74+round(.26*n)),bench)
    if bench and len(trace)<3:
        return None
    return dict(target="motion",anchors=[],points=[],segments=rows,cuePoints=trace)
