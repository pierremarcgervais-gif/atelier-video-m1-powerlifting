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


def plates(path, info, index):
    """Candidate circles only. The athlete selects a rim and confirms its diameter."""
    if type(index) is not int or not 0 <= index < info["frames"]:
        raise ValueError("Image inexistante.")
    gray = next(frames(path, index, index))[1]
    h, w = gray.shape
    ratio = min(1, 640/max(h, w))
    image = cv2.resize(gray, None, fx=ratio, fy=ratio, interpolation=cv2.INTER_AREA)
    blur = cv2.GaussianBlur(image, (5,5), 1.4)
    candidates = cv2.HoughCircles(blur, cv2.HOUGH_GRADIENT_ALT, 1.5, 48,
                                  param1=100, param2=.72,
                                  minRadius=round(.09*min(image.shape)),
                                  maxRadius=round(.46*min(image.shape)))
    result = []
    if candidates is not None:
        for x, y, radius in candidates[0]/ratio:
            if radius < 18 or min(x, y, w-x, h-y) < radius:
                continue
            if any(abs(x-v["x"])+abs(y-v["y"]) < radius*.24 and
                   abs(radius-v["radius"]) < radius*.07 for v in result):
                continue
            result.append(dict(x=round(float(x)), y=round(float(y)), radius=round(float(radius))))
    return result[:6]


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


def track(path, info, anchors, lift, progress=lambda percent: None):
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
    return dict(points=points, segments=segment(points, info, lift), anchors=anchors)


def segment(points, info, lift):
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


