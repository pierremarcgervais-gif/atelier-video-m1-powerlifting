# SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
# SPDX-License-Identifier: GPL-3.0-only
import argparse
import sys
import threading
import time
import urllib.request
import webbrowser


def main():
    from .server import Workshop
    parser = argparse.ArgumentParser(description="Champion M1 · Atelier vidéo")
    parser.add_argument("--port", type=int, default=51839)
    parser.add_argument("--no-browser", action="store_true")
    args = parser.parse_args()
    try:
        server = Workshop(args.port)
    except OSError:
        addr = f"http://127.0.0.1:{args.port}"
        req = urllib.request.Request(addr+"/api/ping", headers={"X-Atelier":"m1"})
        if urllib.request.urlopen(req, timeout=2).read() != b'{"ok": true}':
            raise
        if not args.no_browser:
            webbrowser.open(addr)
        return
    print("Atelier vidéo · Champion M1", server.base, flush=True)
    print("Laisse cette fenêtre ouverte pendant la revue. Ctrl+C pour quitter.", flush=True)
    if not args.no_browser:
        webbrowser.open(server.base)

    def stop_idle():
        while time.monotonic()-server.last_seen < 15*60:
            time.sleep(30)
        server.shutdown()
    threading.Thread(target=stop_idle, daemon=True).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.worker.shutdown(wait=True)
        server.server_close()


if __name__ == "__main__":
    try:
        main()
    except ImportError as exc:
        print("Dépendance indisponible.", exc, "Lance python -m champion_video.install")
        sys.exit(1)
