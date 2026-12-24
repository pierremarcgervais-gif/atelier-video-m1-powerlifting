# SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
# SPDX-License-Identifier: GPL-3.0-only
"""Second pass for uncertain side views. Never use a declared count or load."""
import math

import cv2
import numpy as np

from .motion import frames, refine, candidate_segments as segment, candidate_track as track


def coverage(result):
    points=(result or {}).get("points",[])
    return sum(p is not None for p in points)/max(1,len(points))


def reliable(result):
    if not result or not result["segments"]:
        return False
    partial=any(s["status"]=="short" for s in result["segments"])
    return coverage(result)>=(.97 if partial else .90)


# Use the same minimum rate of ring sightings for both tracking routes.
PLATE_FRACTION=.24


def plate_band(hits,info,min_fraction=PLATE_FRACTION):
    """Find a frequently visible ring with consistent size and lateral position."""
    if len(hits)<5:
        return []
    a=np.asarray(hits,dtype=float)
    steps=max(1,round(info["fps"]/5),math.ceil(info["frames"]/500))
    count=math.ceil(info["frames"]/steps)
    threshold=max(5,min_fraction*count)
    best=[]
    for _,x,_,r in hits:
        mask=(abs(a[:,1]-x)<r*1.06)&(abs(a[:,3]-r)<r*.12)
        if mask.sum()<=max(len(best),threshold):
            continue
        group=a[mask]
        cost=abs(group[:,1]-x)/r+abs(group[:,3]-r)*4/r
        chosen=sorted(group[np.argsort(cost)[::-1]],key=lambda row:row[0])
        subset=list({int(t[0]):tuple(map(int,t)) for t in chosen}.values())
        if len(subset)<=max(len(best),threshold):continue
        ys=np.array([t[2] for t in subset])
        if np.ptp(np.percentile(ys,[5,95]))<max(.075*info["h"],.6*r):continue
        best=subset
    return best



def recover_plate(path,info,lift,group,progress,*,fixed_only=False):
    from .automatic import guided, support

    # First favour an observable centre over an edge of a rotating plate.
    mid_x,_,mid_r=np.median(np.array(group)[:,1:],axis=0)
    edge=lift=="deadlift" and any(y+r>info["h"] for _,_,y,r in group)
    if not edge and not fixed_only:
        result=guided(path,info,lift,group,lambda n:progress(n//2))
        if support(result,group,info)>=.80 and coverage(result)>=.90:
            return result
    # A rack may obscure the first repetition, or the hub may leave the image.
    # Require repeated sightings independent of the template matches.
    for f,x,y,r in group:
        if abs(r-mid_r)>.11*mid_r or abs(x-mid_x)>.70*mid_r:
            continue
        offset=round(.93*r) if edge else 0
        radius=int(np.clip(int((.35 if edge else .44)*r),12,60))
        if min(x,info["w"]-x,y-offset,info["h"]-y+offset)<=radius:
            continue
        seed=dict(frame=f,x=x,y=y-offset,r=radius)
        try:
            result=track(path,info,[seed],lift,lambda n:progress(50+n//2))
        except ValueError:
            return None
        guides=[(f,x,y-offset,r) for f,x,y,r in group]
        if support(result,guides,info)>=.78 and coverage(result)>=.90:
            if edge:
                return dict(target="rim",points=[],anchors=[],segments=result["segments"])
            return result
        break
    return None


def bench_track(path,info,hits,result):
    """Prefer one stable template if the near-side track keeps dropping out."""
    if not result or not result.get("points") or not result.get("anchors"):
        return result
    rows=result["segments"]
    if len(rows)<6:
        return result
    points=result["points"]
    gaps=[i for i in range(max(1,rows[0]["start"]),rows[-1]["top"])
          if not points[i] and points[i-1]]
    if len(gaps)<2:
        return result
    group=plate_band(hits,info)
    if not group:
        return result
    # Compare against actual ring sightings, never the count or weight.
    # A dropout on a whole sequence is worse than an isolated lost frame.
    def quality(track):
        ps=track["points"]
        miss=sum(not p for p in ps)
        errors=[math.hypot(ps[i][0]-x,ps[i][1]-y)/r if ps[i] else 2.
                for i,x,y,r in group]
        return miss,float(np.percentile(errors,90))
    from .automatic import support
    reference=recover_plate(path,info,"bench",group,lambda n:None,fixed_only=True)
    if reference and support(reference,group,info)>=.94:
        missing,err=quality(result)
        lost,distance=quality(reference)
        if lost*2<=missing and distance<=min(.30,err+.06):
            return reference

    # A very short run between failures can jump to the far plate or
    # a shirt. Hide such a run when independent sightings disagree or
    # both boundaries jump abruptly in opposite directions. Do not
    # manufacture a continuous velocity trace by joining the two sides.
    pts=info["pts"]
    radius=float(np.median([r for _,x,y,r in group]))
    clean=points.copy()
    for left,right in zip(gaps,gaps[1:]):
        if pts[right]-pts[left]>.70:
            continue
        first=left+1
        while first<right and not points[first]:
            first+=1
        if first>=right:
            continue
        errors=[math.hypot(points[i][0]-x,points[i][1]-y)/r
                for i,x,y,r in group if first<=i<right]
        if any(err<=.36 for err in errors):
            continue
        end=right+1
        while end<len(points) and not points[end]:
            end+=1
        rebound=False
        if end<len(points) and max(pts[first]-pts[left-1],pts[end]-pts[right-1])<=.12:
            a=points[first][1]-points[left-1][1]
            b=points[end][1]-points[right-1][1]
            rebound=a*b<0 and min(abs(a),abs(b))>.45*radius
        if rebound or sum(err>.65 for err in errors)>=2:
            clean[first:right]=[None]*(right-first)
    return dict(result,points=clean)


def tips(gray):
    """Seek a small sleeve end: circular edges around a plain cap."""
    h,w=gray.shape
    ratio=min(1.,540/min(h,w),880/max(h,w))
    small=cv2.resize(gray,None,fx=ratio,fy=ratio,interpolation=cv2.INTER_AREA)
    a=cv2.GaussianBlur(small,(3,3),.72)
    gx=cv2.Sobel(a,cv2.CV_32F,1,0,ksize=3,scale=.125)
    gy=cv2.Sobel(a,cv2.CV_32F,0,1,ksize=3,scale=.125)
    mag=cv2.magnitude(gx,gy)
    H,W=mag.shape
    ys,xs=np.where(mag>8)
    dx=gx[ys,xs]/mag[ys,xs]
    dy=gy[ys,xs]/mag[ys,xs]
    peaks=[]
    for r in range(5, min(17,round(min(W,H)*.032)),2):
        acc=np.zeros((H,W),np.float32)
        for sign in [-r,r]:
            x=xs+np.rint(dx*sign).astype(int)
            y=ys+np.rint(dy*sign).astype(int)
            ids=(y*W+x).clip(0,W*H-1)
            acc+=np.bincount(ids,minlength=W*H).reshape(H,W)
        acc[:r+2]=acc[-r-2:]=0
        acc[:,:r+2]=acc[:,-r-2:]=0
        acc=cv2.GaussianBlur(acc,(5,5),1.2)
        y,x=np.where((acc>2.8)&(acc==cv2.dilate(acc,np.ones((9,9),np.uint8))))
        top=np.argsort(-acc[y,x])[:28]
        peaks.extend(zip(x[top],y[top],[r]*len(top)))
    if not peaks:return []
    x,y,r=np.array(peaks,np.float32).T
    phase=np.arange(32,dtype=np.float32)*np.float32(2*math.pi/32)
    c,s=np.cos(phase),np.sin(phase)
    distances=np.arange(-2,3,dtype=np.float32)
    d=r[:,None,None]+distances[None,:,None]
    px=x[:,None,None]+c*d
    py=y[:,None,None]+s*d
    def take(image,px,py):
        return cv2.remap(image,px.reshape(-1,32),py.reshape(-1,32),cv2.INTER_LINEAR).reshape(px.shape)
    ex,ey=take(gx,px,py),take(gy,px,py)
    dot=ex*c+ey*s
    edge=np.max(np.where((np.abs(dot)>.92*np.hypot(ex,ey)),np.abs(dot),0),axis=1)
    support=np.minimum(1,edge/11).mean(axis=1)
    core=take(small,x[:,None]+r[:,None]*.51*c,y[:,None]+r[:,None]*.51*s).astype(float)
    ring=take(small,px,py).max(axis=1)
    center=core.mean(axis=1)
    contrast=(ring>center[:,None]+16).mean(axis=1)
    score=support+.38*contrast-.015*core.std(axis=1)
    out=[]
    for j in np.argsort(-score):
        if support[j]<.58 or score[j]<.76 or contrast[j]<.18:continue
        xx,yy,rr=round(x[j]/ratio),round(y[j]/ratio),round(r[j]/ratio)
        if any(math.hypot(xx-u,yy-v)<rr for u,v,*_ in out):continue
        out.append((xx,yy,rr,round(float(score[j]),3)))
    return out[:14]



def sleeve_seed(hits,info):
    if len(hits)<8:return None
    a=np.array(hits[:980])
    f,x,y,r,s=a.T
    # A metal end-cap moves. Suppress stationary bolts and lettering.
    near=(abs(x[:,None]-x)<r[:,None]*.85)&(abs(y[:,None]-y)<r[:,None]*.85)
    recent=(abs(f[:,None]-f)>info['fps']*.50)
    unique=np.sum(near&recent,axis=0)
    strength=np.clip(s-.87,0,.48)**2/np.sqrt(1+unique)
    dy=abs(y[:,None]-y)
    dx=abs(x[:,None]-x)
    neighbours=(dx<.082*info['h']+.19*dy)&(dy>.06*info['h'])&(dy<.65*info['h'])&recent
    score=strength*np.sqrt((neighbours*strength).sum(axis=0))
    order=np.argsort(-score)
    for j in order[:5]:
        if score[j] < .011:continue
        if min(x[j],y[j],info['w']-x[j],info['h']-y[j])<r[j]*1.8:continue
        return dict(frame=int(f[j]),x=int(x[j]),y=int(y[j]),r=int(np.clip(r[j]*1.5,10,35)))



def waypoints(hits,info):
    if not hits:return []
    fps=info['fps']
    seed=sleeve_seed([v for v in hits if v[0]<=16*fps],info)
    if not seed:return []
    a=np.asarray(hits,dtype=float)
    f,x,y,r,s=a.T
    # Reject static background objects, even in a column crossed by the bar.
    weight=s.copy()
    for j in np.flatnonzero(s>.93):
        same=(abs(x-x[j])<=4)&(abs(y-y[j])<=4)&(abs(f-f[j])>fps*.6)
        weight[j]-=.08*max(0,int(same.sum())-1)
    eligible=(abs(x-seed["x"])<info['h']*.15)&(abs(y-seed["y"])<info['h']*.49)&(weight>1.0)
    valid=np.flatnonzero(eligible)
    if len(valid)<4:return []
    cx=np.median(x[valid])
    best=[]
    for j in np.argsort(-weight):
        if not eligible[j] or abs(x[j]-cx)>info['h']*.103:continue
        if min(x[j],y[j],info['w']-x[j],info['h']-y[j])<r[j]*1.8:continue
        if any(abs(item["frame"]-f[j])<max(fps*1.05,info['frames']/50) for item in best):continue
        best.append(dict(frame=int(f[j]),x=int(x[j]),y=int(y[j]),r=int(np.clip(round(.013*min(info["h"],info["w"])),8,27))))
        if len(best)>=32:break
    return sorted(best,key=lambda a:a["frame"])


def walk(seed,sequence,info,min_match=None):
    radius=seed['r']
    x,y=seed['x'],seed['y']
    dx=dy=0
    last=None
    missing=0
    for j,im in sequence:
        h,w=im.shape
        r=radius
        if last is None:
            ref=im[y-r:y+r+1,x-r:x+r+1].copy()
            if ref.shape!=(2*r+1,2*r+1) or ref.std()<5:return
            last=ref
            value=1.
        else:
            px,py=round(x+dx),round(y+dy)
            span=int(min(70,max(12,r*1.6*30/info['fps']+missing*6)))
            left=max(0,px-span-r)
            top=max(0,py-span-r)
            region=im[top:py+span+r+1,left:px+span+r+1]
            if min(region.shape)<2*r+1:break
            res=cv2.matchTemplate(region,last,cv2.TM_CCOEFF_NORMED)
            fixed=cv2.matchTemplate(region,ref,cv2.TM_CCOEFF_NORMED)
            xx=np.arange(res.shape[1])+left+r-px
            yy=np.arange(res.shape[0])+top+r-py
            rank=res+.24*fixed-.33*np.minimum(1.,(xx**2+yy[:,None]**2)/span**2)
            _,_,_,(ix,iy)=cv2.minMaxLoc(rank)
            value=float(res[iy,ix])
            if min_match is not None and fixed[iy,ix]<min_match:
                break
            if value<.46:
                missing+=1
                dx*=.55
                dy*=.55
                if missing>4:break
                continue
            mx,my=refine(rank,ix,iy)
            nx,ny=mx+left+r,my+top+r
            dx=.2*dx+.80*(nx-x)
            dy=.2*dy+.80*(ny-y)
            x,y=nx,ny
            last=region[iy:iy+2*r+1,ix:ix+2*r+1].copy()
            missing=0
        yield j,[round(float(x),2),round(float(y),2),round(min(value,1.),3)]


def continuous(path,info,seed):
    out=[None]*info["frames"]
    anchor=dict(seed,r=int(np.clip(round(.013*min(info["h"],info["w"])),8,27)))
    for stop in (0,len(out)-1):
        for j,p in walk(anchor,frames(path,seed["frame"],stop),info):
            out[j]=p
    return out


def link_caps(path,info,anchors,luma,progress):
    if len(anchors)<2:return []
    n=info['frames']
    out=[None]*n
    def merge(buf,prev,nxt):
        forward=dict(walk(prev,iter(buf),info)) if prev else {}
        backward=dict(walk(nxt,reversed(buf),info)) if nxt else {}
        if prev and nxt:
            def error(tr,a):
                p=tr.get(a['frame'])
                return math.hypot(p[0]-a['x'],p[1]-a['y']) if p else 1e6
            d1,d2=error(forward,nxt),error(backward,prev)
            start,end=prev["frame"],nxt["frame"]
            if min(d1,d2)<prev["r"]*1.8:
                result=forward if d1<=d2 else backward
            else:
                both=forward.keys() & backward.keys()
                cut=min(both,key=lambda j:math.dist(forward[j][:2],backward[j][:2])+.03*abs(j-.5*(start+end))) if both else (start+end)//2
                result={j:p for j,p in forward.items() if j<=cut}
                result.update({j:p for j,p in backward.items() if j>cut})
        else:
            result=forward or backward
        for j,p in result.items():
            out[j]=p
    images=[]
    pos=0
    # Keep a full 4.5 s interval at 30 Hz on a 1080p half-frame.
    # A shorter interval can break near the turn of long sets.
    limit=max(2,min(round(4.5*info['fps']),int(165_000_000/info['w']/info['h'])))
    for i,im in luma(path):
        if i>=n:break
        if i%32==0:progress(round(i*98/n))
        prev=anchors[pos-1] if pos else None
        nxt=anchors[pos] if pos<len(anchors) else None
        if (prev and i-prev['frame']<limit) or (nxt and nxt['frame']-i<limit):
            if images and (len(images)>=limit or images[-1][0]+1<i):
                if prev and images[0][0]==prev['frame']:merge(images,prev,None)
                images=[]
            images.append((i,im.copy()))
        if nxt and i==nxt['frame']:
            merge(images,prev if prev and images[0][0]==prev['frame'] else None,nxt)
            images=[images[-1]]
            pos+=1
        elif i==n-1 and images and prev and images[0][0]==prev["frame"]:
            merge(images,prev,None)
    return out


def timing_only(points,info,lift,anchors):
    """A sleeve-like patch may be on a wrist. Use it only for navigation."""
    if not points or len(anchors)<4:
        return None
    seen=[i for i,p in enumerate(points) if p]
    if len(seen)<.85*len(points):
        return None
    # Cross-check the continuous track against independent samples of the cap.
    same=sum(1 for a in anchors if (p:=points[a["frame"]]) and
             math.hypot(p[0]-a["x"],p[1]-a["y"])<.065*info["h"])
    if same<.60*len(anchors):
        return None
    gaps=[]
    for i,j in zip(seen,seen[1:]):
        dt=info["pts"][j]-info["pts"][i]
        if dt<.15 and math.dist(points[i][:2],points[j][:2])>max(.042,2*dt)*info["h"]:
            gaps.append(j)
    if len(gaps)>1:
        return None
    for j in gaps:
        pad=max(2,round(.10*info["fps"]))
        for k in range(max(0,j-pad),min(len(points),j+pad+1)):
            points[k]=None
    rows=segment(points,info,lift)
    if len(rows)<2 or sum(s["status"]=="short" for s in rows)>.25*len(rows):
        return None
    return dict(target="sleeve",anchors=[],points=[],segments=rows)


def recover_sleeve(path,info,lift,progress):
    from .automatic import luma
    # Bound the cost of the second pass on long recordings.
    fps=info["fps"]
    step=max(1,round(fps/2.8),math.ceil(info["frames"]/450))
    early=max(1,round(fps/4))
    seed_hits,all_hits=[],[]
    for i,gray in luma(path):
        if i>=info["frames"]:
            break
        initial=i<=16*fps+early and i%early==0
        if i%step and not initial:
            continue
        hits=[(i,*d) for d in tips(gray)]
        if initial:
            seed_hits.extend(hits)
        if not i%step:
            all_hits.extend(hits)
        progress(int(55*i/info["frames"]))
    anchors=waypoints(all_hits,info)
    if len(anchors)<4:
        return None
    seed=sleeve_seed(seed_hits,info)
    if seed:
        result=timing_only(continuous(path,info,seed),info,lift,anchors)
        if result:
            return result
    points=link_caps(path,info,anchors,luma,lambda n:progress(67+int(.32*n)))
    return timing_only(points,info,lift,anchors)


def at_lower_edge(result,info):
    """A template pinned against the image border can still look confident."""
    if not result or not result.get("anchors") or not result.get("points"):
        return False
    margin=max(3,.65*min(a.get("r",16) for a in result["anchors"]))
    cutoff=info["h"]-margin-1
    near=sum(1 for p in result["points"] if p and p[1]>=cutoff)
    return near>=max(2,round(.05*info["fps"]))


def sparse_plate(result,info,hits):
    """Reject a convincing template match on e.g. a hip or elbow, without ring evidence."""
    points=(result or {}).get("points")
    if not points:
        return False
    step=max(1,round(info["fps"]/5),math.ceil(info["frames"]/500))
    required=max(3,PLATE_FRACTION*math.ceil(info["frames"]/step))
    seen={f for f,x,y,r in hits if 0<=f<len(points) and points[f] and
          math.hypot(x-points[f][0],y-points[f][1]) < .44*r}
    return len(seen)<required


def recover(path,info,lift,hits,original,progress):
    from .sleeve import recover_motion

    edge=lift=="deadlift" and at_lower_edge(original,info)
    if not edge and sparse_plate(original,info,hits):
        original=None
    usable=original and any(row["status"]!="short" for row in original["segments"])
    # A competing circle can take over for part of a long bench set.
    # Retry the tighter ring band only where the existing +2.5 percentage
    # point rule below could still materially improve coverage.
    retry=lift=="bench" and usable and len(original["segments"])>=6 and coverage(original)<.975
    if usable and reliable(original) and not edge and not retry:
        return original
    group=plate_band(hits,info)
    if lift=="deadlift" and not group:
        # When the hub disappears for most of a pull, even a short run of
        # consistent sightings near the top can identify the upper rim.
        sparse=plate_band(hits,info,.12)
        if any(y+r>info["h"] for _,_,y,r in sparse):
            group=sparse
    if group:
        other=recover_plate(path,info,lift,group,lambda n:progress(n//4))
        if not edge and sparse_plate(other,info,hits):
            other=None
        if other and (not usable or edge or
                      (other["points"] and coverage(other)>coverage(original)+.025)):
            if edge and other.get("points"):
                return dict(target="rim",points=[],anchors=[],segments=other["segments"])
            return other
    if edge:
        return dict(target="rim",points=[],anchors=[],segments=original["segments"])
    if not usable:
        proposal=recover_motion(path,info,lift,lambda n:progress(25+int(.55*n)))
        if proposal:
            return proposal
        if not group and (not original or not original["segments"]):
            return recover_sleeve(path,info,lift,lambda n:progress(80+n//5))
    return original
