# SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
# SPDX-License-Identifier: GPL-3.0-only
"""Atelier vidéo privé de Champion M1."""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RUNTIME = ROOT / ".runtime"
CACHE = ROOT / "outputs/video/atelier"
PRIVATE = ROOT / "data/private/atelier_video"
sys.path.insert(0, str(RUNTIME / "video_m1"))
