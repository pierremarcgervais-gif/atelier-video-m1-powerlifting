# SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
# SPDX-License-Identifier: GPL-3.0-only
"""Optional local simulation. No real person, performance or media file is shipped."""
from __future__ import annotations
from math import cos, pi, sin
from pathlib import Path
import hashlib
import os
import subprocess
import uuid

import cv2
import numpy as np
from .library import inbox, project_mode
from .media import decoder, fingerprint
from .notebook import check

NAME="Simulation - squat - 2 reps.mp4"


def position(t):
    phase=max(0, min(1, (t-.4)/1.0))
    if t>=1.6:
        phase=1-max(0,min(1,(t-1.6)/1.0))
    if t>=3:
        phase=max(0, min(1,(t-3)/1.0))
    if t>=4.2:
        phase=1-max(0,min(1,(t-4.2)/1.45))
    frac=(1-cos(pi*phase))/2
    return (535+round(32*sin(frac*pi)),190+round(320*frac))


def make_demo(file):
    base=np.full((720,1080,3),[26,22,18],dtype=np.uint8)
    for x in range(40,1080,50):
        cv2.line(base,(x,0),(x,720),(41,37,33))
    for y in range(10,720,50):
        cv2.line(base,(0,y),(1080,y),(41,37,33))
    cv2.line(base,(310,190),(310,510),(118,129,139),2)
    for y in [190,510]:
        cv2.line(base,(302,y),(318,y),(118,129,139),3)
        cv2.line(base,(358,y),(755,y),(71,71,67),1)
    for label,x,y,scale,color in [
        ("M1    /    SIMULATION",60,66,.73,(101,247,196)),("72 cm",179,361,.93,(218,218,211)),
        ("Disque",794,325,.8,(175,178,178)),("450 mm",791,376,1.13,(245,244,240)),
        ("2 montees   /   60 images par seconde",60,669,.68,(175,178,178))]:
        cv2.putText(base,label,(x,y),cv2.FONT_HERSHEY_SIMPLEX,scale,color,2,cv2.LINE_AA)
    # The 50% coverage contour defines the nominal 200 px diameter. Rasterizing
    # the outside of an inclusive, filled OpenCV circle adds an extra edge pixel.
    grid = np.arange(-101,102,dtype=np.float32)
    coverage = np.clip(100.5-np.hypot(grid[:,None],grid),0,1)[:,:,None]
    with subprocess.Popen([decoder(),"-loglevel","error","-nostdin","-f","rawvideo","-pix_fmt","bgr24",
                           "-s","1080x720","-r","60","-i","pipe:0","-an","-c:v","libx264","-crf","16",
                           "-threads","4","-pix_fmt","yuv420p","-movflags","+faststart",str(file)],
                           stdin=subprocess.PIPE,creationflags=getattr(subprocess,"CREATE_NO_WINDOW",0)) as proc:
        for i in range(378):
            frame=base.copy()
            x,y=position(i/60)
            patch=frame[y-101:y+102,x-101:x+102]
            patch[:] = np.rint(patch*(1-coverage)+np.array([251,211,122],np.float32)*coverage)
            for radius,color in [(95,(163,101,30)),(80,(189,120,41)),
                                  (43,(133,79,25)),(31,(213,218,221)),(24,(33,29,27)),(13,(230,234,231)),
                                  (8,(66,60,58))]:
                cv2.circle(frame,(x,y),radius,color,-1,cv2.LINE_AA)
            cv2.putText(frame,"M1",(x-19,y-53),cv2.FONT_HERSHEY_SIMPLEX,.8,(248,250,248),2,cv2.LINE_AA)
            proc.stdin.write(memoryview(frame))
        proc.stdin.close()
        if proc.wait():
            raise ValueError("Simulation indisponible.")


CLIP_SHA256="3d424249486faed55283bfbc5a60b325096a3289cbdf1276dbe48a8723fa8d14"


def copy_demo(tmp):
    # The same two-rep simulation as make_demo, included for offline first use.
    clip=Path(__file__).resolve().parents[1]/"docs"/"Disque.mp4"
    if clip.exists():
        data=clip.read_bytes()
        if hashlib.sha256(data).hexdigest()==CLIP_SHA256:
            with tmp.open("xb") as fp:
                fp.write(data)
            return
    make_demo(tmp)


def simulate(server):
    check(not project_mode(server.root))
    shelf=inbox(server.root)
    shelf.mkdir(exist_ok=True,parents=True)
    check(shelf.resolve().is_relative_to(server.root.resolve()))
    path=shelf/NAME
    with server.lock:
        if not path.exists():
            tmp=shelf/("."+uuid.uuid4().hex+".mp4")
            try:
                copy_demo(tmp)
                if os.name == "nt":
                    os.rename(tmp,path)
                else:
                    os.link(tmp,path)
            finally:
                tmp.unlink(missing_ok=True)
        server.refresh()
    return {"id":fingerprint(path)}
