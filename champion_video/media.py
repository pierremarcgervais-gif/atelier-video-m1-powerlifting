# SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
# SPDX-License-Identifier: GPL-3.0-only
"""Local frame-preserving proxies. All coordinates refer to the upright proxy."""
from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path
import subprocess
import threading
import uuid

import av

from . import CACHE, ROOT, RUNTIME


def read_json(path, default=None):
    try:
        return json.loads(path.read_text(encoding="utf-8-sig"))
    except FileNotFoundError:
        return default


def replace_text(path: Path, text: str):
    path.parent.mkdir(exist_ok=True, parents=True)
    tmp = path.with_suffix(f".{uuid.uuid4().hex}.tmp")
    tmp.write_text(text, encoding="utf-8")
    os.replace(tmp, path)


def save_json(path, data):
    replace_text(path, json.dumps(data, ensure_ascii=False, allow_nan=False, separators=(",", ":")))


def decoder():
    for folder in [RUNTIME / "video_m1", ROOT / ".social_deps"]:
        binary = next((folder / "imageio_ffmpeg/binaries").glob("ffmpeg-win*.exe"), None)
        if binary:
            return str(binary)
    raise RuntimeError("FFmpeg absent. Exécuter l’installation de l’atelier.")


def signature(path):
    # Same identity across the holding area and the weekly filing. Full SHA
    # verified before publishing a proxy or accepting a note.
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def fingerprint(path):
    size = path.stat().st_size
    with path.open("rb") as stream:
        h = hashlib.sha256(str(size).encode())
        for pos in (0, size // 2, max(0, size - 65536)):
            stream.seek(pos)
            h.update(stream.read(65536))
        return h.hexdigest()[:24]


def frame_times(path):
    with av.open(str(path), options={"protocol_whitelist":"file"}) as src:
        stream = src.streams.video[0]
        times = sorted(float(p.pts * stream.time_base) for p in src.demux(stream)
                       if p.pts is not None and p.size)
        if len(times) < 2 or times[-1] <= times[0]:
            raise ValueError("La piste vidéo est trop courte.")
        return times, stream.width, stream.height, stream.codec_context.color_trc, bool(src.streams.audio)


def encode(path, target, progress=lambda value: None):
    timestamps, width, height, trc, audio = frame_times(path)
    size = min(max(width, height), 1280) // 2 * 2
    scale = f"scale=w='if(gt(iw,ih),{size},-2)':h='if(gt(iw,ih),-2,{size})':flags=fast_bilinear"
    if trc in (16, 18):
        scale += (",zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,"
                  "tonemap=tonemap=mobius:desat=1,zscale=t=bt709:m=bt709:r=tv")
    cmd = [decoder(), "-nostdin", "-v", "error", "-xerror", "-y", "-threads", "7",
           "-protocol_whitelist", "file", "-i", str(path), "-map", "0:v:0", "-map", "0:a:0?", "-map_metadata", "-1",
           "-map_chapters", "-1", "-filter_threads", "4", "-vf", scale + ",format=yuv420p,setsar=1",
           "-fps_mode", "passthrough", "-enc_time_base:v", "1:90000", "-c:v", "libx264",
           "-threads:v", "5", "-preset", "veryfast", "-crf", "18", "-g", "15", "-bf", "0",
           "-c:a", "aac", "-b:a", "112k", "-movflags", "+faststart",
           "-progress", "pipe:1", str(target)]
    with subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                          text=True, errors="replace", creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0)) as proc:
        messages = []
        for line in proc.stdout:
            if line.startswith("frame="):
                progress(min(98, int(99 * int(line.split("=")[1]) / len(timestamps))))
            elif "=" not in line:
                messages.append(line.strip())
        if proc.wait():
            raise RuntimeError("Décodage vidéo impossible. " + " ".join(messages[-2:])[:240])
    pts, w, h, _, has_sound = frame_times(target)
    if len(pts) != len(timestamps) or max(abs((x-pts[0])-(y-timestamps[0]))
                                           for x, y in zip(pts, timestamps)) > 0.001:
        raise ValueError("Horodatages différents de la source. Mesures suspendues.")
    if audio and not has_sound:
        raise ValueError("Piste audio perdue.")
    return dict(pts=[round(t, 6) for t in pts], w=w, h=h, sound=has_sound,
                fps=round((len(pts)-1)/(pts[-1]-pts[0]), 3), frames=len(pts))


_locks = {}


def prepare(path: Path, progress=lambda value: None, root=CACHE):
    key = fingerprint(path)
    folder = root / key
    with _locks.setdefault(key, threading.Lock()):
        folder.mkdir(parents=True, exist_ok=True)
        state = folder / "video.json"
        video = folder / "video.mp4"
        info = read_json(state, {})
        if (info.get("version") == 2 and video.is_file() and info["bytes"] == video.stat().st_size
                and info.get("mtime") == path.stat().st_mtime_ns):
            return info
        mtime = path.stat().st_mtime_ns
        sha = signature(path)
        if (info.get("version") == 2 and info["sha"] == sha and video.is_file()
                and info["bytes"] == video.stat().st_size):
            info["mtime"] = mtime
        else:
            draft = folder / f"{uuid.uuid4().hex}.partial.mp4"
            try:
                info = encode(path, draft, progress)
                if mtime != path.stat().st_mtime_ns or key != fingerprint(path):
                    raise ValueError("Le fichier a changé pendant la préparation.")
                os.replace(draft, video)
            finally:
                draft.unlink(missing_ok=True)
            info.update(version=2, mtime=mtime, sha=sha, bytes=video.stat().st_size)
        save_json(state, info)
        return info


if __name__ == "__main__":
    import sys
    for pattern in sys.argv[1:]:
        for path in sorted(ROOT.glob(pattern), reverse=True):
            print(path.name, fingerprint(path), flush=True)
            info = prepare(path)
            print(info["w"], info["h"], info["frames"], info["fps"], info["bytes"], flush=True)
