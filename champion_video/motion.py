# SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
# SPDX-License-Identifier: GPL-3.0-only
"""Point tracking, provisional segmentation and optional on-device pose estimation."""
from __future__ import annotations

from bisect import bisect_left
from pathlib import Path

import cv2
import numpy as np

cv2.setNumThreads(2)
MIN_SCORE = 0.54


def outside_portraits(gray, rims):
    """Do not offer a head as a plate. No boxes are saved or sent to the client."""
    # The cascade can flag concentric discs. Preserve strongly supported
    # outlines, including the calibration target, regardless of the cascade.
    if all(rim.get("support", 0) >= .90 for rim in rims):
        return rims
    try:
        model = cv2.CascadeClassifier(cv2.data.haarcascades + "haarcascade_frontalface_default.xml")
        if model.empty():
            return rims
        ratio = min(1., 640/max(gray.shape))
        small = cv2.resize(gray, None, fx=ratio, fy=ratio, interpolation=cv2.INTER_AREA)
        boxes = model.detectMultiScale(small, 1.08, 4, minSize=(32,32))
    except (AttributeError, cv2.error):
        return rims

    def overlap(rim):
        if rim.get("support", 0) >= .90:
            return False
        for x, y, w, h in boxes:
            cx = ratio*rim["x"]-(x+w/2)
            cy = ratio*rim["y"]-(y+h/2)
            if .42*w <= 2*ratio*rim["radius"] <= 2.3*w and np.hypot(cx,cy) <= .56*w:
                return True
        return False
    return [rim for rim in rims if not overlap(rim)]


def rim_candidates(gray, target=None):
    """Fit concentric rims in the original frame, including oblique views."""
    h, w = gray.shape
    small = min(h, w)
    if target is not None and (not isinstance(target, list) or len(target) != 2
                               or any(type(n) is not int or not 0 <= n < lim
                                      for n, lim in zip(target, (w, h)))):
        raise ValueError("Point hors cadre.")
    # Hough is a source of hypotheses, not a diameter measurement. Preserve arcs
    # that are elliptical in perspective and score their edge coverage separately.
    seeds = []
    for scale, sigma, low in [(1., 1., 16), (1., 2., 16), (.5, 1., 16), (1., 1., 6)]:
        source = gray if scale == 1 else cv2.resize(gray, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
        edges = cv2.Canny(cv2.GaussianBlur(source, (0, 0), sigma), low, low*2)
        contours, _ = cv2.findContours(edges, cv2.RETR_LIST, cv2.CHAIN_APPROX_NONE)
        for contour in contours:
            if len(contour) < small * scale * .38:
                continue
            _, _, a, b = cv2.boundingRect(contour)
            if min(a,b) < small * scale * .11 or max(a,b) > small * scale * 1.12:
                continue
            (x,y), (minor,major), degrees = cv2.fitEllipse(contour.astype(np.float32)/scale)
            if .67*major <= minor <= major and .16*small < major < .96*small:
                seeds.append((x,y,minor/2,major/2,degrees))
    for limit, sensitivity in ((640,.72),(960,.55),(512,.58)):
        ratio = min(1.,limit/max(h,w))
        source = cv2.resize(gray,None,fx=ratio,fy=ratio,interpolation=cv2.INTER_AREA)
        circles = cv2.HoughCircles(cv2.GaussianBlur(source,(5,5),1.4 if limit==640 else 1.2),
                                  cv2.HOUGH_GRADIENT_ALT, 1.5, 38, param1=88, param2=sensitivity,
                                  minRadius=round(.077*min(source.shape)), maxRadius=round(.46*min(source.shape)))
        if circles is not None:
            seeds.extend((float(x),float(y),float(r),float(r),0.) for x,y,r in circles[0][:20]/ratio)
    phase = np.arange(144, dtype=np.float32)*(2*np.pi/144)
    u, v = np.cos(phase), np.sin(phase)
    smooth = cv2.GaussianBlur(gray,(5,5),.9)
    grad = [cv2.Sobel(smooth, cv2.CV_32F, i, 1-i, ksize=3, scale=1/8) for i in (1,0)]

    def fit(seed):
        x, y, rx, ry, tilt = seed
        for step in range(5):
            if not (18 <= ry < .49*small and .67*ry <= rx <= ry and 0 <= x < w and 0 <= y < h):
                return
            a = np.deg2rad(tilt)
            c, s = float(np.cos(a)), float(np.sin(a))
            dx, dy = rx*u*c-ry*v*s, rx*u*s+ry*v*c
            if min(x-np.max(dx), y-np.max(dy), w-1-x-np.max(dx), h-1-y-np.max(dy)) < 0:
                return
            nx, ny = ry*u*c-rx*v*s, ry*u*s+rx*v*c
            length = np.hypot(nx,ny)
            nx, ny = nx/length, ny/length
            span = min(10,max(3,round(ry*.06))) if step==0 else 3
            d = np.arange(-span,span+1,dtype=np.float32)[:,None]
            px, py = (x+dx+d*nx).astype(np.float32), (y+dy+d*ny).astype(np.float32)
            gx, gy = (cv2.remap(g,px,py,cv2.INTER_LINEAR) for g in grad)
            normal = gx*nx + gy*ny
            strength = np.abs(normal)
            ok = (strength >= 6) & (strength >= .87*np.hypot(gx,gy))
            # Prefer a nearby rim over a stronger, more distant inner ring.
            weight = np.where(ok, np.minimum(strength,50)/(1+(d/(span*.58))**2), 0)
            idx = np.argmax(weight,axis=0)
            col = np.arange(len(idx))
            hit = ok[idx,col]
            if hit.mean() < .38:
                return
            if step>=2:
                close = hit & (np.abs(idx-span)<=2)
                support = float(close.mean())
                sectors = np.count_nonzero(close.reshape(12,-1).mean(axis=1)>=.4)
                if support < .58 or sectors < 9:
                    if step==4:
                        return
                else:
                    coherence = abs(float(np.sign(normal[idx,col][close]).mean()))
                    if rx/ry > .98:
                        rx = ry = (rx+ry)/2
                        tilt = 0.
                    # Distinguish the sleeve and inner rings from a smooth oval.
                    patch=gray[round(y-.36*rx):round(y+.36*rx),round(x-.36*rx):round(x+.36*rx)]
                    detail=float(cv2.Laplacian(patch,cv2.CV_32F).std())
                    if rx<.84*ry and detail < 5:
                        return
                    # In a crowded frame a small arc could be a face or a logo.
                    # Require stronger radial evidence unless the user has aimed
                    # at a particular plate. Never substitute a distant circle.
                    aligned = close & (strength[idx,col] > .97*np.hypot(gx[idx,col],gy[idx,col]))
                    if target is None:
                        if aligned.mean() < .44 or (support < .83 and
                                (ry < .12*small or (ry < .15*small and coherence < .60))):
                            return
                    elif np.hypot(target[0]-x, target[1]-y) > rx*.55:
                        return
                    score = support + .12*coherence + .85*ry/small + .17*rx/ry
                    return dict(x=round(x,1),y=round(y,1),radius=round(ry,1),rx=round(rx,1),
                                tilt=round((tilt+90)%180-90,1),support=round(support,2),score=score)
            # Estimate the gradient maximum between neighbouring samples.
            a0 = strength[np.maximum(idx-1,0),col]
            a1 = strength[idx,col]
            a2 = strength[np.minimum(idx+1,2*span),col]
            curvature = 2*a1-a0-a2
            delta = np.where((curvature > .1) & (idx>0) & (idx<2*span),
                             np.clip((a2-a0)/np.maximum(2*curvature,.2),-.5,.5), 0)
            pts = np.column_stack(((px[idx,col]+nx*delta)[hit],(py[idx,col]+ny*delta)[hit])).astype(np.float32)
            (x,y),(minor,major),tilt = cv2.fitEllipse(pts)
            rx, ry = minor/2, major/2
    fits = [r for seed in seeds if (r:=fit(seed))]
    result = []
    for rim in sorted(fits,key=lambda r:-r["score"]):
        def near(other):
            return np.hypot(other["x"]-rim["x"],other["y"]-rim["y"]) < .36*max(other["radius"],rim["radius"])
        if any(near(r) and abs(r["radius"]-rim["radius"]) < rim["radius"]*.045 for r in result):
            continue
        inside = any(near(r) and r["radius"] > rim["radius"]*1.045 and
                     r["support"] >= max(.65,rim["support"]-.14) for r in fits)
        rim["inner"] = inside
        result.append(rim)
    result.sort(key=lambda r: (r["inner"],-r["score"]))
    for rim in result:
        del rim["score"]
    return outside_portraits(gray, result)[:6]


def bar_ends(gray):
    """Find two possible sleeve junctions in a front view. Never infer scale."""
    h, w = gray.shape
    if min(h, w) < 120:
        return []
    width = min(512, w, int(960 * w / h))
    height = round(h * width / w)
    if width < 180 or height < 90:
        return []
    im = cv2.resize(gray, (width, height), interpolation=cv2.INTER_AREA)
    im = cv2.GaussianBlur(im, (3, 3), .8).astype(np.float32)
    # A bar has a narrow, nearly horizontal highlight bounded on both sides.
    # A floor seam or the single edge of a rack should not suffice.
    gap = max(4, round(width * .016))
    ridge = np.zeros_like(im)
    ridge[gap:-gap] = im[gap:-gap] - np.maximum(im[:-2*gap], im[2*gap:])
    lines = cv2.HoughLinesP((ridge > 34).astype(np.uint8), 1, np.pi / 360,
                            max(25, width//6), minLineLength=width*.32, maxLineGap=width*.16)
    if lines is None:
        return []
    xs = np.arange(width)
    best, result = 0, []
    seen = set()
    for x1, y1, x2, y2 in lines[:100, 0, :]:
        if x2 <= x1 or abs(y2-y1) > .17 * (x2-x1):
            continue
        slope = (y2-y1)/(x2-x1)
        key = (round((y1-slope*x1)/2), round(slope*100))
        if key in seen:
            continue
        seen.add(key)
        ys = np.rint(y1 + slope*(xs-x1)).astype(int)
        radius = gap*3
        if min(ys) < radius or max(ys) >= height-radius:
            continue
        strip = im[ys + np.arange(-radius,radius+1)[:,None], xs]
        local = ridge[ys + np.arange(-gap//2,gap//2+1)[:,None], xs]
        hits = local.max(axis=0) > 28
        # A dark plate should extend above AND below the shaft. Locate its
        # inner edge on each side of an unbroken span of the bar.
        band = np.maximum(strip[:radius-gap].mean(axis=0), strip[-radius+gap:].mean(axis=0))
        center = strip[radius-gap//2:radius+gap//2+1].max(axis=0)
        shadow = np.maximum(center, band)
        candidates = []
        for direction in [1, -1]:
            edge = shadow[::direction]
            shaft = center[::direction]
            support = hits[::direction]
            steps = np.arange(gap, int(width*.47))
            outside = np.mean(edge[steps[:,None]-np.arange(2,gap+1)], axis=1)
            inside = steps[:,None]+np.arange(2,gap*2)
            contrast = np.mean(shaft[inside],axis=1)-outside
            confidence = np.clip(contrast,0,160) * support[inside].mean(axis=1)
            # Is there a sleeve continuing past this interruption? A plain
            # highlight ending in empty background has no matching sleeve.
            beyond = steps[:,None] - np.arange(gap*2, gap*10)
            sleeve = (support[beyond] & (beyond >= 0)).mean(axis=1)
            confidence *= .38 + np.minimum(sleeve*2,1)
            # Keep isolated edge peaks, not the ten nearest pixels.
            peaks = (confidence >= cv2.dilate(confidence[None,:],np.ones((1,gap*2+1),np.uint8))[0])
            order = np.argsort(-confidence*peaks)[:8]
            candidates.append([(int(steps[i] if direction==1 else width-1-steps[i]), confidence[i])
                               for i in order if peaks[i] and confidence[i]>38])
        for left, lscore in candidates[0]:
            for right, rscore in candidates[1]:
                span = right-left
                if span < width*.50:
                    continue
                coverage = hits[left:right].mean()
                score = (lscore+rscore)*coverage*(span/width)**.9
                if coverage < .60 or score < 55 or score <= best:
                    continue
                best = score
                result = []
                for x, sign in [(left,1),(right,-1)]:
                    region = strip[:, x+gap//2:x+gap*2] if sign>0 else strip[:, x-gap*2:x-gap//2]
                    section = region.mean(axis=1)
                    offsets = np.arange(-gap, gap+1)
                    weights = section[radius+offsets]-np.median(section)
                    dy = np.average(offsets,weights=np.maximum(weights,0)+.01)
                    result.append(dict(x=round((x+.5)*w/width),y=round((ys[x]+dy+.5)*h/height)))
    return result


def front_points(path, info, index):
    if type(index) is not int or not 0 <= index < info["frames"]:
        raise ValueError("Image inexistante.")
    return bar_ends(next(frames(path,index,index))[1])


def plates(path, info, index, target=None):
    if type(index) is not int or not 0 <= index < info["frames"]:
        raise ValueError("Image inexistante.")
    return rim_candidates(next(frames(path,index,index))[1],target)


def frames(path: Path, first: int, last: int, step=1, gray=True):
    """Yield an inclusive interval in either direction, with bounded RAM."""
    cap = cv2.VideoCapture(str(path), cv2.CAP_FFMPEG, [cv2.CAP_PROP_N_THREADS, 3])
    if not cap.isOpened():
        raise ValueError("Copie de lecture inaccessible.")
    try:
        direction = 1 if first <= last else -1
        block = 48 if direction == -1 else (last - first + 1)
        for start in range(first, last + direction, direction * block):
            lo = start if direction == 1 else max(last, start - block + 1)
            hi = last if direction == 1 else start
            if lo or direction == -1:
                cap.set(cv2.CAP_PROP_POS_FRAMES, lo)
            reverse = []
            for i in range(lo, hi + 1):
                if not cap.grab():
                    raise ValueError("Image manquante dans la copie de lecture.")
                if (i - first) % step:
                    continue
                ok, image = cap.retrieve()
                if not ok:
                    raise ValueError("Lecture de l’image impossible.")
                if gray:
                    image = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
                if direction == 1:
                    yield i, image
                else:
                    reverse.append((i, image))
            yield from reversed(reverse)
    finally:
        cap.release()


def refine(scores, x, y):
    """Subpixel maximum on a three-point parabola, guarded near flat regions."""
    def offset(a, b, c):
        return max(-0.5, min(0.5, float(0.5*(a-c)/(a-2*b+c)))) if a-2*b+c < -1e-6 else 0
    dx = offset(*scores[y, x-1:x+2]) if 0 < x < scores.shape[1]-1 else 0
    dy = offset(*scores[y-1:y+2, x]) if 0 < y < scores.shape[0]-1 else 0
    return x + dx, y + dy


def follow(sequence, anchor, radius, fps):
    """Fixed reference plus slowly updated appearance. Never bridge a long loss."""
    x, y = round(anchor["x"]), round(anchor["y"])
    r = radius
    search = int(np.clip(round(1200 / fps), 15, 55))
    ref = None
    dx = dy = missing = 0
    for i, image in sequence:
        h, w = image.shape
        if ref is None:
            r = min(r, x, y, w-1-x, h-1-y)
            if r < 7:
                raise ValueError("Choisis un point un peu plus loin du bord.")
            ref = image[y-r:y+r+1, x-r:x+r+1].copy()
            if ref.std() < 6:
                raise ValueError("Point trop uniforme. Vise le contour contrasté du manchon.")
            model = ref.copy()
            yield i, [float(x), float(y), 1.0]
            continue
        distance = search + min(missing * 5, 38)
        u, v = round(x+dx), round(y+dy)
        x0, y0 = max(-r//2, u-distance-r), max(-r//2, v-distance-r)
        x1, y1 = min(w+r//2, u+distance+r+1), min(h+r//2, v+distance+r+1)
        crop = image[max(0,y0):y1, max(0,x0):x1]
        if x0 < 0 or y0 < 0 or x1 > w or y1 > h:
            crop = cv2.copyMakeBorder(crop, max(0,-y0), max(0,y1-h),
                                      max(0,-x0), max(0,x1-w), cv2.BORDER_REPLICATE)
        if min(crop.shape) < 2*r+1:
            break
        scores = cv2.matchTemplate(crop, model, cv2.TM_CCOEFF_NORMED)
        _, score, _, (mx, my) = cv2.minMaxLoc(scores)
        px, py = refine(scores, mx, my)
        nx, ny = px+x0+r, py+y0+r
        patch = crop[my:my+2*r+1, mx:mx+2*r+1]
        match = cv2.matchTemplate(patch, ref, cv2.TM_CCOEFF_NORMED)[0, 0]
        quality = min(score, 0.66*score+0.34*match)
        if quality < MIN_SCORE or match < .19:
            missing += 1
            if missing > max(4, round(fps * 0.18)):
                break
            dx *= .5
            dy *= .5
            yield i, None
            continue
        dx, dy = ((nx-x)*.7 + dx*.3, (ny-y)*.7 + dy*.3) if not missing else (0, 0)
        x, y, missing = nx, ny, 0
        if match > 0.34 and score > .62:
            model = cv2.addWeighted(model, 0.82, patch, 0.14, 0)
            model = cv2.addWeighted(model, 1, ref, 0.04, 0)
        yield i, [round(nx, 2), round(ny, 2), round(float(quality), 3)]


def candidate_track(path, info, anchors, lift, progress=lambda percent: None):
    n = info["frames"]
    points = [None] * n
    anchors = sorted(anchors, key=lambda a: a["frame"])
    if not anchors or len(anchors) > 32 or len({a["frame"] for a in anchors}) != len(anchors):
        raise ValueError("Un à 32 repères distincts sont nécessaires.")
    count = 0
    for j, a in enumerate(anchors):
        i = a["frame"]
        if not (type(i) is int and 0 <= i < n and 0 <= a["x"] < info["w"] and 0 <= a["y"] < info["h"]):
            raise ValueError("Repère hors de la vidéo.")
        left = (anchors[j-1]["frame"]+i)//2+1 if j else 0
        right = (anchors[j+1]["frame"]+i)//2 if j+1 < len(anchors) else n-1
        for end in (left, right):
            for f, p in follow(frames(path, i, end), a, int(np.clip(a.get("r", 24), 9, 60)), info["fps"]):
                points[f] = p
                count += 1
                if count % 50 == 0:
                    progress(min(99, round(count*100/n)))
    if sum(p is not None for p in points) < min(n, info["fps"]*.4):
        raise ValueError("Suivi trop court. Choisis un détail plus contrasté.")
    return dict(points=points, segments=candidate_segments(points, info, lift), anchors=anchors)


def track(path, info, anchors, lift, progress=lambda percent: None):
    result = candidate_track(path, info, anchors, lift, progress)
    if lift == "bench":
        from .bench_timing import refine_presses
        result["segments"] = refine_presses(result["points"], info, result["segments"])
    return result


def segment(points, info, lift):
    rows = candidate_segments(points, info, lift)
    if lift == "bench":
        from .bench_timing import refine_presses
        return refine_presses(points, info, rows)
    return rows


def candidate_segments(points, info, lift):
    """Detect upward excursions with hysteresis, never equate them with IPF success."""
    pts = np.array(info["pts"])
    fps = info["fps"]
    y = np.array([p[1] if p else np.nan for p in points])
    valid = np.where(np.isfinite(y))[0]
    if len(valid) < 5:
        return []
    y = np.interp(pts, pts[valid], y[valid])
    size = max(3, 2 * round(fps*.06) + 1)
    y = cv2.GaussianBlur(y[None], (size, 1), fps*.028)[0]
    span = np.percentile(y[valid], 98)-np.percentile(y[valid], 2)
    limit = max(.055*info["h"], .30*span)
    excursions = []
    for region in np.split(valid, np.where(np.diff(pts[valid]) > max(.12, 2.2/fps))[0]+1):
        if len(region) < 5:
            continue
        low = high = int(region[0])
        up = False
        for frame in region:
            i = int(frame)
            if not up:
                if y[i] >= y[low]:
                    low = i
                if y[low] - y[i] >= limit:
                    up, high = True, i
            else:
                if y[i] < y[high]:
                    high = i
                if y[i] - y[high] >= limit*.65:
                    excursions.append((low, high))
                    low, up = i, False
        if up:
            excursions.append((low, high))

    def back(index, condition, seconds):
        k = index
        while k > 0 and pts[index]-pts[k-1] <= seconds and condition(k-1):
            k -= 1
        return k

    result = []
    for low, high in excursions:
        amp = y[low]-y[high]
        # Local bottom plateau. The time interval is an image cue only.
        eps = max(.35, amp*.001)
        bottom = back(low, lambda i: y[i] >= y[low]-eps, 1.7)
        mid = next(i for i in range(low, high+1) if y[i] < y[low] - .5*amp)
        push = back(mid, lambda i: i >= low and y[i] < y[low]-eps, 4)
        push = max(low, push-1)
        # Narrow the departure to the first sustained upward motion. The bench can
        # settle during the pause and the bar can roll for several seconds on the floor.
        if lift in ("bench","deadlift"):
            window = max(2,round(.10*fps))
            edge = next(i for i in range(low,mid+1) if y[i] < y[low]-.105*amp)
            threshold = amp*(.21 if lift=="bench" else .085)
            sustained = edge
            while sustained>push:
                k=sustained-1
                last=min(k+window,mid)
                if y[k]-y[last] < threshold*(pts[last]-pts[k]):
                    break
                sustained=k
            pad = .023 if lift=='bench' else .065
            if lift == "bench" or pts[sustained]-pts[push] > .30:
                push=max(push,bisect_left(pts,pts[sustained]-pad))
            while push<mid and not points[push]:
                push+=1
        stride = max(2, round(.13*fps))
        # End the upward excursion near the first local summit, before re-racking.
        approach = next((i for i in range(mid, high)
                    if y[i] <= y[low]-.83*amp
                    and y[i] - y[min(i+stride,high)] < max(eps,amp*.01)), high)
        local_min = min(y[approach:min(approach+stride,high)+1])
        top = next(i for i in range(approach,high+1) if y[i]<=local_min+eps)
        top = next((i for i in range(top, mid-1, -1) if points[i]), top)
        if pts[top]-pts[push] < .19 or pts[top]-pts[push] > 10:
            continue
        if lift == "deadlift":
            bottom = push
            start = max(0, bisect_left(pts, pts[push]-.45))
        else:
            start = back(bottom, lambda i: points[i] is not None and
                         (y[i] > y[low]-.65*amp or y[i]-y[max(0,i-stride)] > max(1.5,.012*amp)), 5.5)
            if result:
                start = max(start, result[-1]["top"])
            if start > bottom or y[bottom] - y[start] < .45*amp:
                continue
        result.append(dict(start=int(start), bottom=int(bottom), push=int(push),
                           top=int(top), status="short" if amp < .60*span else "review"))
    return result




# A visibility score is not an accuracy probability. Keep the cached detections
# unmodified so that changing the display filter never rewrites an analysis.
MIN_VISIBILITY = .80


def safe_pose(pose, info, lift):
    if not pose or pose.get("sha")!=info.get("sha"):
        return None
    rows, reasons = {}, {}
    size = max(info["w"],info["h"])
    for key, raw in pose["rows"].items():
        valid, rejected = [None]*14, False
        for side in (0,7):
            body = raw[side:side+7]
            if not any(body):
                continue
            good = [pt if pt and MIN_VISIBILITY <= pt[2] <= 1 else None for pt in body]
            shoulder, _, _, hip = good[:4]
            # A confident shoulder on a foot is still the wrong body. Demand a
            # visible torso and a plausible orientation before showing that side.
            if not shoulder or not hip:
                continue
            dx,dy = hip[0]-shoulder[0], hip[1]-shoulder[1]
            torso = float(np.hypot(dx,dy))
            if (not .105*size <= torso <= .62*size or
                (lift in ("squat","deadlift") and dy < .23*torso) or
                (lift=="bench" and abs(dx) < .70*torso)):
                rejected = True
                continue
            for a,b in ((0,1),(1,2),(3,4),(4,5),(5,6)):
                pa,pb=good[a],good[b]
                if pa and pb:
                    span = np.hypot(pb[0]-pa[0],pb[1]-pa[1])/torso
                    if not (.08 if b==6 else .16) <= span <= (1 if b==6 else 1.65):
                        good[b] = None
                        rejected = True
            valid[side:side+7] = good
        rows[key] = valid
        if rejected:
            reasons[key] = "shape"
        elif sum(bool(p) for p in valid)<sum(bool(p) for p in raw):
            reasons[key] = "visibility"
    return dict(pose, rows=rows, reasons=reasons, threshold=MIN_VISIBILITY, lift=lift)


def drawing_pose(pose, state, frame):
    row = [None]*14
    if pose and pose.get("lift")==state["lift"]:
        for gap in range(pose["step"]//2+1):
            key = next((str(frame+i) for i in (gap,-gap) if str(frame+i) in pose["rows"]),None)
            if key is not None:
                row = pose["rows"][key].copy()
                break
    overrides = state.get("poseEdits",{}).get(str(frame),{})
    for joint,value in overrides.items():
        row[int(joint)] = value
    return row
