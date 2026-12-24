# SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
# SPDX-License-Identifier: GPL-3.0-only
"""An optional read of one public release tag. Never install or fetch assets."""
from __future__ import annotations

import json
import re
import threading
import time
from http.client import HTTPException, HTTPSConnection

from .media import read_json, save_json

VERSION = "1.2.0"
# Tags that predate the restart of version numbering for production.
PROTOTYPES = frozenset({"2.0.1", "2.1.0", "3.0.0", "20.0.0", "21.0.0"})
CHANNEL = "production"
REPO = "pierremarcgervais-gif/atelier-video-m1-powerlifting"
INTERVAL = 24 * 60 * 60
_lock = threading.Lock()


def version(value):
    match = re.fullmatch(r"v?(\d{1,5})\.(\d{1,5})\.(\d{1,5})", str(value))
    if match:
        return tuple(map(int, match.groups()))
    return None


def latest():
    # No redirects, authentication, user data, installation id or query string.
    conn = HTTPSConnection("api.github.com", timeout=6)
    try:
        conn.request("GET", "/repos/" + REPO + "/releases/latest",
                     headers={"Accept": "application/vnd.github+json", "User-Agent": "Atelier-Video-M1"})
        response = conn.getresponse()
        if response.status != 200:
            raise ValueError("releaseStatus")
        body = response.read(512 * 1024 + 1)
        if len(body) > 512 * 1024:
            raise ValueError("releaseSize")
        row = json.loads(body)
        if not isinstance(row, dict) or row.get("draft") is not False or row.get("prerelease") is not False:
            raise ValueError("releaseType")
        tag = row.get("tag_name")
        if not version(tag):
            raise ValueError("releaseTag")
        return tag.lstrip("v")
    finally:
        conn.close()


def check(private, action):
    if action not in ("status", "enable", "disable", "startup", "manual"):
        raise ValueError("updateAction")
    # Keep this preference on the current installation, outside portable snapshots.
    path = private / "release-check.json"
    with _lock:
        saved = read_json(path, {})
        if not isinstance(saved, dict):
            saved = {}
        enabled = saved.get("enabled") is True
        # Preserve the user's opt-in, not a pre-production comparison or its TTL.
        if saved.get("channel") != CHANNEL:
            saved = {}
        checked = saved.get("checked", 0)
        if type(checked) is not int or not 0 <= checked <= time.time():
            checked = 0
        tag = saved.get("latest")
        if not version(tag):
            tag = None
        if action in ("enable", "disable"):
            enabled = action == "enable"
        now = int(time.time())
        due = enabled and action in ("startup", "enable") and now - checked >= INTERVAL
        failed = saved.get("failed") is True
        if action == "manual" or due:
            checked = now
            try:
                tag = latest()
                failed = False
            except (OSError, HTTPException, ValueError, RecursionError):
                failed = True
        state = dict(channel=CHANNEL, enabled=enabled, checked=checked, latest=tag, failed=failed)
        if action in ("enable", "disable", "manual") or due:
            save_json(path, state)
        return dict(state, current=VERSION, available=bool(tag and tag.lstrip("v") not in PROTOTYPES and version(tag) > version(VERSION)))
