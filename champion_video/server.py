# SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
# SPDX-License-Identifier: GPL-3.0-only
"""Loopback-only review service with an explicit, bounded local import."""
from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import re
import secrets
import threading
import time
from urllib.parse import urlsplit

from . import CACHE, PRIVATE, ROOT
from .library import catalog, project_mode
from . import validation, repone, snapshots, strength, trackers
from .imports import describe, receive
from .demo import simulate
from .render import render, coach_package
from .media import fingerprint, prepare, read_json, save_json
from .motion import track, plates, safe_pose
from .automatic import analyze, cached, automatic_lifts
from .install import MODEL, VISION
from .notebook import add_note, change_note, check, Conflict, load_state, notes, save_state

WEB = ROOT / "champion_video/web"
STATIC = {"/": ("index.html", "text/html"), "/app.js": ("app.js", "text/javascript"),
          "/reliability.js": ("reliability.js", "text/javascript"),
          "/benchmarks.js": ("benchmarks.js", "text/javascript"),
          "/validation.js": ("validation.js", "text/javascript"),
          "/passages.js": ("passages.js", "text/javascript"),
          "/passages-view.js": ("passages-view.js", "text/javascript"),
          "/bench-review.js": ("bench-review.js", "text/javascript"),
          "/language.js": ("language.js", "text/javascript"),
          "/strength.js": ("strength.js", "text/javascript"),
          "/performance.js": ("performance.js", "text/javascript"),
          "/guide.js": ("guide.js", "text/javascript"),
          "/platform.js": ("platform.js", "text/javascript"),
          "/auto-pose.js": ("auto-pose.js", "text/javascript"),
          "/cues.js": ("cues.js", "text/javascript"),
          "/attempts.js": ("attempts.js", "text/javascript"),
          "/angles.js": ("angles.js", "text/javascript"),
          "/study.js": ("study.js", "text/javascript"),
          "/review.js": ("review.js", "text/javascript"),
          "/pan.js": ("pan.js", "text/javascript"),
          "/tracker.js": ("tracker.js", "text/javascript"),
          "/tracker-formats.js": ("tracker-formats.js", "text/javascript"),
          "/annotations.js": ("annotations.js", "text/javascript"),
          "/referee.js": ("referee.js", "text/javascript"),
          "/social.css": ("social.css", "text/css"),
          "/social.js": ("social.js", "text/javascript"),
          "/studio.css": ("studio.css", "text/css"),
          "/load-estimate.css": ("load-estimate.css", "text/css"),
          "/load-estimate.js": ("load-estimate.js", "text/javascript"),
          "/english.js": ("english.js", "text/javascript"),
          "/model.js": ("model.js", "text/javascript"),
          "/precision.js": ("precision.js", "text/javascript"),
          "/metrics.js": ("metrics.js", "text/javascript"), "/app.css": ("app.css", "text/css")}


def byte_range(header, size):
    if not header:
        return 0, size-1
    match = re.fullmatch(r"bytes=(\d*)-(\d*)", header.strip())
    if not match or not any(match.groups()):
        raise ValueError()
    lo, hi = match.groups()
    if not lo:
        start, end = max(0, size-int(hi)), size-1
    else:
        start, end = int(lo), min(size-1, int(hi)) if hi else size-1
    if not 0 <= start <= end:
        raise ValueError()
    return start, end


class Workshop(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = False

    def __init__(self, port=0, private=PRIVATE, cache=CACHE, root=ROOT):
        self.private, self.cache, self.root = private, cache, root
        self.jobs = {}
        self.worker = ThreadPoolExecutor(max_workers=2)
        self.lock = threading.RLock()
        self.refresh()
        super().__init__(("127.0.0.1", port), Handler)
        self.host = "127.0.0.1:" + str(self.server_port)
        self.base = "http://" + self.host
        self.last_seen = time.monotonic()

    def refresh(self):
        with self.lock:
            self.paths, self.items = catalog(self.root, self.cache, self.private)
            repone.supplement(self.private,self.items)
            for key, meta in self.items.items():
                if len(meta["sensors"]) < 2:
                    continue
                info = read_json(self.cache/key/"video.json", {})
                sha = info.get("sha", "")
                if re.fullmatch("[a-f0-9]{64}", sha) and info.get("mtime") == self.paths[key].stat().st_mtime_ns:
                    record = read_json(self.private/"analyses"/(sha+".json"), {})
                    meta["paired"] = self.paired(meta, record)

    @staticmethod
    def paired(meta, state):
        return (meta["lift"] == state.get("lift") and
                any(state.get("sensor") == s["id"] for s in meta["sensors"]))

    def close(self):
        self.shutdown()
        self.worker.shutdown(wait=True)
        self.server_close()

    def get_item(self, key):
        with self.lock:
            if key not in self.paths:
                raise ValueError("Vidéo absente du projet. Actualise la bibliothèque.")
            path, meta = self.paths[key], self.items[key]
        if not path.is_file() or fingerprint(path) != key:
            raise Conflict("Le fichier source a changé. Actualise la bibliothèque.")
        return path, meta

    def info(self, key):
        path, meta = self.get_item(key)
        info = read_json(self.cache/key/"video.json")
        if not info or info["mtime"] != path.stat().st_mtime_ns:
            raise Conflict("La source a changé. Rouvre la vidéo.")
        return info, meta

    def with_profile(self, meta, info=None):
        source = trackers.selected(self)
        meta = trackers.present(self, validation.display(self, meta, info=info), source, info)
        if source != "repone":
            return meta
        if meta.get("trial") in ("blind","sealed"):
            return meta
        # Project mode represents one athlete. Shared imports have no athlete ID.
        if meta["lift"] != "deadlift" or not meta["date"] or not project_mode(self.root):
            return meta
        profile = validation.profile(self,meta)
        return dict(meta, profile=profile)

    def detail(self, key, update):
        path, meta = self.get_item(key)
        folder = self.cache / key
        info = prepare(path, update, self.cache)
        state = load_state(meta, info, self.private, self.cache)
        pose = read_json(folder/"pose.json", {})
        if pose.get("sha") != info["sha"]:
            pose = None
        meta["ready"] = True
        if meta.get("factSha") != info["sha"]:
            meta["fact"] = None
        return dict(info=info, state=state, pose=safe_pose(pose,info,state["lift"]), meta=self.with_profile(meta, info),
                    scanned=cached(folder, info, state["lift"]) is not None)

    def run(self, kind, key, data, update):
        if kind == "archive":
            return strength.archive(self, data, update)
        if kind == "open":
            return self.detail(key, update)
        info, meta = self.info(key)
        check(data["sha"] == info["sha"])
        folder = self.cache/key
        if kind == "sounds":
            from .listening import analyze as detect_sounds
            return detect_sounds(folder / "video.mp4",update)
        if kind == "probe":
            # Reanalyse without replacing the cached suggestion or the saved review.
            from .automatic import run
            lift=data["lift"]
            check(lift in automatic_lifts)
            result=run(folder/"video.mp4",info,lift,update) or {}
            rows=result.get("segments",[])
            check(len(rows)<=80)
            return dict(segments=rows,target=result.get("target","plate"))
        if kind == "suggest":
            lift = data["lift"]
            check(lift in automatic_lifts)
            return analyze(folder, info, lift, update)
        if kind == "recover":
            state = load_state(meta,info,self.private,self.cache)
            check(data["rev"] == state["rev"])
            from .motion import segment
            check(state["points"] and state["lift"] in automatic_lifts)
            return dict(segments=segment(state["points"],info,state["lift"]))
        if kind == "coach":
            return coach_package(self, key, data, update)
        if kind == "render":
            return render(self, key, data, update)
        if kind == "track":
            check(data["lift"] in ("squat", "bench", "deadlift", "other"))
            return track(folder/"video.mp4", info, data["anchors"], data["lift"], update)
        if kind == "pose":
            check(0 <= data["first"] <= data["last"] < info["frames"] and 1 <= data["step"] <= 60)
            for i, row in data["rows"].items():
                check(data["first"] <= int(i) <= data["last"] and len(row) == 14)
                for point in row:
                    if point is not None:
                        check(len(point) == 3 and 0 <= point[0] <= info["w"] and
                              0 <= point[1] <= info["h"] and .65 <= point[2] <= 1)
            overlay = dict(data)
            with self.lock:
                prior = read_json(folder/"pose.json", {})
                if prior.get("sha") == info["sha"]:
                    # Do not keep an old detection on a frame where a new scan found nothing.
                    skipped = {str(f) for f in range(data["first"],data["last"]+1,data["step"])}
                    previous = {i:r for i,r in prior["rows"].items() if i not in skipped}
                    overlay["rows"] = {**previous, **overlay["rows"]}
                save_json(folder/"pose.json", overlay)
            return safe_pose(overlay, info, load_state(meta,info,self.private,self.cache)["lift"])
        raise ValueError("Action inconnue.")

    def start_job(self, kind, key, data):
        self.get_item(key)
        with self.lock:
            self.jobs = {k:v for k,v in self.jobs.items() if not v.get("done") or
                         v["done"] > time.monotonic()-300}
            if sum(1 for j in self.jobs.values() if "done" not in j) >= 5:
                raise ValueError("Plusieurs traitements en cours. Attends un instant.")
            job = secrets.token_hex(12)
            record = self.jobs[job] = {"progress":0}

        def execute():
            try:
                record["result"] = self.run(kind, key, data, lambda p: record.update(progress=p))
            except Exception as exc:
                record["error"] = str(exc) or "Le traitement a échoué."
            finally:
                record["done"] = time.monotonic()
        self.worker.submit(execute)
        return dict(job=job)


class Handler(BaseHTTPRequestHandler):
    server: Workshop

    def log_message(self, *_):
        pass

    def end_headers(self):
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.send_header("Referrer-Policy", "same-origin")
        self.send_header("Content-Security-Policy", "default-src 'self'; connect-src 'self'; "
                         "script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; "
                         "img-src 'self' data: blob:; frame-ancestors 'none'; form-action 'none'; base-uri 'none'")
        self.send_header("Cache-Control", "private, no-store")
        super().end_headers()

    def respond(self, data, status=200, mime="application/json"):
        if not isinstance(data, bytes):
            data = json.dumps(data, ensure_ascii=False, allow_nan=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", mime if mime in ("application/wasm","application/octet-stream") else mime+"; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(data)

    def movie(self, key):
        self.server.get_item(key)
        file = self.server.cache/key/"video.mp4"
        size = file.stat().st_size
        header = self.headers.get("Range")
        try:
            start, end = byte_range(header, size)
        except ValueError:
            self.send_response(416)
            self.send_header("Content-Range", f"bytes */{size}")
            self.end_headers()
            return
        self.send_response(206 if header else 200)
        self.send_header("Content-Type", "video/mp4")
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Length", str(end-start+1))
        if header:
            self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        self.end_headers()
        if self.command != "HEAD":
            with file.open("rb") as stream:
                stream.seek(start)
                remaining = end-start+1
                while remaining:
                    block = stream.read(min(256*1024, remaining))
                    if not block:
                        return
                    self.wfile.write(block)
                    remaining -= len(block)

    def dispatch(self):
        srv = self.server
        path = urlsplit(self.path).path
        post = self.command == "POST"
        if (self.headers.get("Host") != srv.host or self.headers.get("Origin", srv.base) != srv.base
                or self.headers.get("Sec-Fetch-Site", "none") not in ("none", "same-origin")):
            return self.respond({}, 403)
        if not post and path in ("/license", "/engagement", "/tiers"):
            names = {"/license": "LICENSE.txt", "/engagement": "ENGAGEMENT.md", "/tiers": "TIERS.md"}
            notice = ROOT / names[path]
            if path == "/license" and not notice.is_file():
                notice = ROOT / "LICENSE"
            return self.respond(notice.read_bytes(), mime="text/plain")
        if path in STATIC and not post:
            file, mime = STATIC[path]
            return self.respond((WEB/file).read_bytes(), mime=mime)
        if not post and re.fullmatch(r"/vision/(pose\.task|vision_bundle\.mjs|vision_wasm_(?:module_|nosimd_)?internal\.(?:js|wasm))", path):
            file = MODEL if path.endswith(".task") else VISION/path.split("/")[-1]
            mime = {".wasm":"application/wasm", ".task":"application/octet-stream"}.get(file.suffix, "text/javascript")
            return self.respond(file.read_bytes(), mime=mime)
        if re.fullmatch(r"/movie/[a-f0-9]{24}", path) and not post:
            if self.headers.get("Referer", "").startswith(srv.base+"/"):
                return self.movie(path.split("/")[-1])
            return self.respond({}, 403)
        backup = path.startswith("/copies/") and snapshots.NAME.fullmatch(path[8:])
        if (backup or re.fullmatch(r"/exports/atelier-[0-9a-f]{20}\.(?:mp4|zip)",path)) and not post:
            file = (snapshots.folder(srv.private) if backup else srv.cache/"exports")/path.split("/")[-1]
            if file.is_symlink():
                return self.respond({},404)
            if not self.headers.get("Referer", "").startswith(srv.base+"/") or not file.is_file():
                return self.respond({},404)
            self.send_response(200)
            self.send_header("Content-Type","application/zip" if file.suffix == ".zip" else "video/mp4")
            self.send_header("Content-Disposition",'attachment; filename="'+file.name+'"')
            self.send_header("Content-Length",str(file.stat().st_size))
            self.end_headers()
            if self.command=="GET":
                with file.open("rb") as src:
                    while block := src.read(256*1024):
                        self.wfile.write(block)
            return
        if not path.startswith("/api/") or self.headers.get("X-Atelier") != "m1":
            return self.respond({}, 403)
        srv.last_seen = time.monotonic()
        if post:
            length = int(self.headers.get("Content-Length", -1))
            if path == "/api/tracker-table":
                if not 0 < length <= 8*1024*1024:
                    return self.respond({"error": "tableSize"}, 413)
                from .tracker_table import table
                return self.respond(table(self.rfile.read(length), self.headers.get("X-Sheet", "0")))
            if path == "/api/repone":
                if not 0<length<=8*1024*1024:
                    return self.respond({"error":"CSV trop volumineux."},413)
                return self.respond(repone.ingest(srv,self.rfile.read(length)))
            if path == "/api/import":
                return self.respond(receive(srv, self.rfile, self.headers.get("X-Filename",""), length))
            if not 0 <= length <= 8*1024*1024 or self.headers.get_content_type() != "application/json":
                return self.respond({}, 413)
            data = json.loads(self.rfile.read(length))
            if path == "/api/release-check":
                from .releases import check as check_release
                return self.respond(check_release(srv.private, data.get("action")))
            if path == "/api/notes":
                return self.respond(change_note(srv.private, data))
            if path == "/api/tracker":
                return self.respond(trackers.configure(srv, data))
            if path == "/api/snapshots":
                return self.respond(snapshots.manage(srv,data))
            if path == "/api/strength":
                return self.respond(strength.settings(srv, data))
            if path == "/api/archive":
                return self.respond(srv.start_job("archive", None, data))
            if path == "/api/validation/start":
                validation.arm(srv)
                return self.respond(validation.summary(srv))
            if path=="/api/demo":
                return self.respond(simulate(srv))
            if path == "/api/refresh":
                srv.refresh()
                return self.respond({"ok":True})
            parts = path.strip("/").split("/")
            check(len(parts) == 3)
            _, kind, key = parts
            if kind in ("open", "track", "pose", "render", "coach", "suggest", "probe", "recover", "sounds"):
                return self.respond(srv.start_job(kind, key, data))
            if kind == "trial":
                return self.respond(validation.act(srv,key,data))
            info, meta = srv.info(key)
            if kind == "preview":
                check(info["sha"] == data["sha"])
                from .render import preview
                return self.respond(preview(srv,key,data))
            if kind == "measurements":
                check(info["sha"] == data["sha"])
                return self.respond(srv.with_profile(meta, info))
            if kind == "linktracker":
                return self.respond(trackers.associate(srv, key, data))
            if kind == "ipfreview":
                from .ipf_study import act as ipf_review
                return self.respond(ipf_review(srv, validation.display(srv, meta), info, data))
            if kind == "barends":
                from .motion import front_points
                return self.respond(front_points(srv.cache/key/"video.mp4",info,data["frame"]))
            if kind == "plates":
                return self.respond(plates(srv.cache/key/"video.mp4",info,data["frame"],data.get("target")))
            if kind == "metadata":
                return self.respond(describe(srv,key,data))
            if kind == "save":
                result = save_state(data, meta, info, srv.private)
                meta["paired"] = srv.paired(meta, data)
                if data.get("points"):
                    save_json(srv.private/"tracked"/(key+".json"),{"sha":info["sha"]})
                    meta["analysed"] = True
                return self.respond(result)
            if kind == "note":
                return self.respond(add_note(data, validation.display(srv, meta), info, srv.private, srv.cache, srv))
        elif path == "/api/strength":
            return self.respond(strength.history(srv))
        elif path == "/api/validation":
            return self.respond(validation.summary(srv))
        elif path == "/api/catalog":
            cfg=validation.protocol(srv)
            items=[validation.display(srv,m,cfg) for m in list(srv.items.values())] if cfg else list(srv.items.values())
            source = trackers.selected(srv)
            items = [trackers.present(srv, m, source) for m in items]
            return self.respond(dict(items=items, tracker=source, simulationOnly=getattr(srv,'simulation_only',False), notes=notes(srv.private), trash=notes(srv.private,True),
                                     personal=project_mode(srv.root),
                                     opening=read_json(srv.private/"opening.json"),
                                     pose=MODEL.is_file() and (VISION/"vision_bundle.mjs").is_file()))
        elif path.startswith("/api/jobs/"):
            job = path.rsplit("/",1)[-1]
            with srv.lock:
                item = dict(srv.jobs[job])
                if item.get("done"):
                    del srv.jobs[job]
                else:
                    item = {"progress":item["progress"]}
            return self.respond(item)
        elif path == "/api/ping":
            return self.respond({"ok":True})
        return self.respond({}, 404)

    def handle_request(self):
        try:
            self.dispatch()
        except Conflict as exc:
            self.respond({"error":str(exc)}, 409)
        except (KeyError, IndexError, TypeError, ValueError, OverflowError) as exc:
            self.respond({"error":str(exc) if isinstance(exc, ValueError) else "Données invalides."}, 400)
        except (ConnectionError, TimeoutError):
            pass
        except Exception as exc:
            self.respond({"error":str(exc)}, 500)

    do_GET = do_POST = do_HEAD = handle_request
