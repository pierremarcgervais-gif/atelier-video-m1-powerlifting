# SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
# SPDX-License-Identifier: GPL-3.0-only
"""Prepare the Windows runtime from verified upstream packages inside this installation."""
from pathlib import Path
import hashlib
import subprocess
import sys
import zipfile

from . import ROOT, RUNTIME
from .install import install_vision


def bootstrap():
    deps=RUNTIME/"video_m1"
    for line in (ROOT/"packages.tsv").read_text(encoding="utf-8-sig").splitlines():
        package, sha, url = line.split("\t")
        if package in ("python","pose","vision"):
            continue
        path=RUNTIME/"downloads"/url.split("/")[-1]
        if hashlib.sha256(path.read_bytes()).hexdigest()!=sha:
            raise RuntimeError("Empreinte incorrecte "+package)
        with zipfile.ZipFile(path) as wheel:
            if any(not (deps/name).resolve().is_relative_to(deps.resolve()) for name in wheel.namelist()):
                raise ValueError("Chemin de dépendance incorrect.")
            wheel.extractall(deps)
    install_vision()
    result=subprocess.run([sys.executable,"-m","champion_video.bootstrap","--check"],cwd=ROOT)
    result.check_returncode()


def verify():
    import av
    import cv2
    import numpy as np
    from .media import decoder
    from .server import Workshop
    ffmpeg=decoder()
    subprocess.run([ffmpeg,"-v","error","-f","lavfi","-i","color=s=64x64:d=0.1","-c:v","libx264",
                    "-f","null","-"],check=True)
    assert cv2.getBuildInformation() and av.__version__ and np.__version__
    server=Workshop(0)
    server.server_close()
    print("Verification locale OK")


if __name__=="__main__":
    verify() if "--check" in sys.argv else bootstrap()
