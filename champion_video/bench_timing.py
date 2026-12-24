# SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
# SPDX-License-Identifier: GPL-3.0-only
"""Frame-level bench press timing from the selected plate trace alone.

A reversal has two useful times. On the chest we want the last quiet
frame before lift-off. At arm's length we want the first crest, even if
the next eccentric starts much later. Work in elapsed time, not fps.
"""
from bisect import bisect_left, bisect_right
from math import dist


def _continuous(points, pts, height, left, right):
    for j in range(left, right + 1):
        q = points[j]
        if not q or len(q) < 3 or not q[2] >= .62:
            return False
        if j > left:
            dt = pts[j] - pts[j-1]
            if not 0 < dt <= .12 or dist(q[:2], points[j-1][:2]) > height * max(.045, 2.4 * dt):
                return False
    return True


def _departure(points, y, t, low, push, end, span):
    # Detect the last quiet sample before the continuous rise. Recheck
    # the entire foot of an apparent pause rather than the steep ramp.
    last = bisect_right(t, t[push]+.07, push, end)-1
    base = max(range(push, last+1), key=y.__getitem__)
    band = max(.22, .002*span)
    edge = next((j for j in range(base, end) if y[base]-y[j] > .04*span), end)
    if t[edge]-t[push] > .30:
        return push
    start = next((j for j in range(edge-1, base-1, -1) if y[base]-y[j] <= band), base)
    if t[start]-t[push] > .08:
        return push
    # A slow start can flatten before accelerating. Accept only a
    # predominantly vertical lift without a re-dip or lateral roll.
    prior = max(range(low, push+1), key=y.__getitem__)
    if y[prior]-y[base] > .01*span and t[push]-t[prior] >= .10:
        xs = [p[0] for p in points[prior:push+1]]
        if max(xs)-min(xs) > .01*span:
            return push
        # A bar can creep steadily throughout the pause. A nearly
        # linear drift at low speed gives no evidence of an earlier drive.
        rate = (y[prior]-y[base]) / (t[base]-t[prior])
        coast = bisect_left(t, t[base]+.04, base, edge)
        if rate < .16*span and all(
                abs(y[j]-y[prior]+rate*(t[j]-t[prior])) <= max(.12, .001*span)
                for j in range(prior+1, coast+1)):
            return push
        peak = y[prior]
        for j in range(prior+1, start+1):
            peak = min(peak, y[j])
            if y[j]-peak > band*1.5:
                break
        else:
            # Do not count a whole settling phase as active pressing.
            quiet = next(j for j in range(push, prior-1, -1) if y[prior]-y[j] <= band)
            return max(quiet, bisect_left(t, t[push]-.15, prior, push))
        return push
    return start if t[start]-t[push] >= .025 and y[base]-y[push] <= band else push


def _arrival(points, y, t, push, top, stop, span):
    # Search for the first local crest, not the highest position reached
    # while resting. Stop at a clear reversal or a sustained flat section.
    left = bisect_left(t, t[top] - .32, push, top)
    right = bisect_right(t, t[top] + .24, top, stop+1) - 1
    band = max(.28, .0008 * span)
    best = left
    for k in range(left + 1, right+1):
        if y[k] < y[best]:
            best = k
        # A sticking point just below the summit is not the end if
        # ascent has already resumed through the proposed endpoint.
        if y[best]-y[top] > .018*span or (k < top and y[best] > y[top]+band):
            continue
        if y[k]-y[best] > max(.6, .004*span) or t[k]-t[best] >= .10:
            break
    if t[best]-t[top] > .075 and (y[top]-y[best] < .01*span or
                                 abs(points[best][0]-points[top][0]) > .06*span):
        best = top
    if best == left or y[best]-y[top] > .018*span:
        return top
    level = y[best] + band
    while best > left and y[best-1] <= level:
        best -= 1
    return best


def refine_presses(points, info, segments):
    """Only change proposed timings. Preserve the original set, status and path."""
    if not points or not segments:
        return segments
    t = info["pts"]
    if len(t) != len(points):
        return segments
    y = [p[1] if p else None for p in points]
    result = []
    for index, row in enumerate(segments):
        result.append(row)
        if row.get("status") != "review" or any(row.get(k) for k in ("edited", "events", "assess")):
            continue
        b, e = row["push"], row["top"]
        if not (0 <= row["bottom"] <= b < e < len(t)) or not points[b] or not points[e]:
            continue
        span = y[b]-y[e]
        if span < max(20, info["h"]*.055) or not .25 <= t[e]-t[b] <= 8:
            continue
        low = max(row["bottom"], bisect_left(t, t[b]-.20, 0, b))
        stop = min(bisect_right(t, t[e]+.25, e)-1,
                   segments[index+1]["start"] if index+1 < len(segments) else len(t)-1)
        if stop < e or not _continuous(points, t, info["h"], low, stop):
            continue
        push = _departure(points, y, t, low, b, e, span)
        top = _arrival(points, y, t, b, e, stop, span)
        if index and push < segments[index-1]["top"]:
            continue
        if (push != b or top != e) and .2 <= t[top]-t[push] <= 8:
            result[-1] = dict(row, push=push, top=top)
    return result
