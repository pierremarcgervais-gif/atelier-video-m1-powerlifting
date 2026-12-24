# SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
# SPDX-License-Identifier: GPL-3.0-only
"""Local sound onsets on the playback clock. No audio or transcription is stored."""
import av
import numpy as np

def bands(power, rate, length):
    bins = np.fft.rfftfreq(length, 1.0 / rate)
    voice = (bins >= 190) & (bins <= 3400)
    total = float(power.sum())
    return float(power[voice].sum() / max(1e-15, total))


def events(rows):
    """Group 20 ms energy rises. Inputs are (media seconds, dBFS, band share)."""
    if len(rows) < 6:
        return []
    volumes = np.array([v for _,v,_ in rows])
    candidates = []
    start = end = None
    peak = strength = 0
    for i, (t, db, share) in enumerate(rows + [(rows[-1][0]+1, -120, 0)]):
        if end is not None and t-end > .085:
            duration = end-start+.02
            if .08 <= duration <= 1.05 and peak >= 9:
                candidates.append([round(start,4),round(duration,3),round(strength,1)])
            start = end = None
        if i < 6 or share < .44 or db < -53:
            continue
        baseline = np.median(volumes[max(0, i-40):i-2])
        rise = db-float(baseline)
        if start is None:
            if rise < 7:
                continue
            start = t
            reference = baseline
            peak = strength = 0
        if db >= reference + 4:
            end=t
            peak=max(peak,db-reference)
            strength=max(strength,(db-reference)*share)
    return candidates


def analyze(path, update=lambda *_: None):
    rows=[]
    with av.open(str(path)) as container:
        if not container.streams.audio:
            return dict(status="absent", candidates=[])
        stream=container.streams.audio[0]
        converter=av.AudioResampler(format="fltp",layout="mono",rate=16000,frame_size=320)
        offset=(container.start_time or 0)/av.time_base
        window=np.hanning(320)
        duration=(container.duration or 0)/av.time_base
        for frame in container.decode(stream):
            for buf in converter.resample(frame):
                if buf.pts is None or buf.time_base is None or buf.samples!=320:
                    continue
                t=float(buf.pts*buf.time_base)-offset
                if t<0:
                    continue
                x=buf.to_ndarray()[0].astype(float)
                db=float(10*np.log10(max(float(x@x)/len(x),1e-12)))
                power=np.abs(np.fft.rfft(window*x))**2
                rows.append((t,db,bands(power,16000,len(x))))
                if duration and len(rows)%250==0:
                    update(min(95,int(95*t/duration)))
    if not rows:
        return dict(status="unreadable", candidates=[])
    if max(row[1] for row in rows)<-53:
        return dict(status="silent", candidates=[])
    return dict(status="ok", candidates=events(rows))
