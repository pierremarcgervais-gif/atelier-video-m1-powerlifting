# SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
# SPDX-License-Identifier: GPL-3.0-only
"""Explicit one-time setup. Nothing is fetched while reviewing video."""
from . import ROOT, RUNTIME
from pathlib import Path
import hashlib
import subprocess
import sys
import tarfile
import urllib.request

MODELS = RUNTIME / "video_models"
MODEL = MODELS / "pose_landmarker_full.task"
VISION = MODELS / "vision"
SOURCES = [
    (MODEL, "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task",
     "5134a3aad27a58b93da0088d431f366da362b44e3ccfbe3462b3827a839011b1"),
    (RUNTIME/"downloads/m1-vision.tgz", "https://registry.npmjs.org/@mediapipe/tasks-vision/-/tasks-vision-0.10.35.tgz",
     "84597a25e13d123b5f4cbe768bb72e97a2c28c7a465f0ace287d8cbe5246bff0")
]


def install_vision():
    for path, url, sha in SOURCES:
        path.parent.mkdir(exist_ok=True, parents=True)
        if not path.is_file() or hashlib.sha256(path.read_bytes()).hexdigest() != sha:
            with urllib.request.urlopen(url, timeout=90) as src:
                data = src.read()
            if hashlib.sha256(data).hexdigest() != sha:
                raise ValueError("Intégrité du modèle ou du moteur non vérifiée.")
            path.write_bytes(data)
    VISION.mkdir(exist_ok=True)
    with tarfile.open(SOURCES[1][0], "r:gz") as source:
        for member in source:
            if member.isfile() and member.name.endswith((".wasm", ".js", ".mjs")):
                (VISION / Path(member.name).name).write_bytes(source.extractfile(member).read())


if __name__ == "__main__":
    if "--vision-only" not in sys.argv:
        subprocess.run([sys.executable, "-m", "pip", "install", "--only-binary=:all:", "--upgrade",
                        "--target", str(RUNTIME/"video_m1"), "--disable-pip-version-check",
                        "numpy==2.3.5", "av==16.1.0", "opencv-python-headless==4.13.0.92",
                        "imageio-ffmpeg==0.6.0"], check=True, cwd=ROOT)
    install_vision()
    print("Installation locale terminée.")
