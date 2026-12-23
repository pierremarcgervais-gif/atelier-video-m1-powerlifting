# SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
# SPDX-License-Identifier: GPL-3.0-only
"""Compile from an explicit set of public files, never the working project tree."""
from pathlib import Path
import hashlib
import os
import subprocess
import sys
import zipfile

WIN=Path(__file__).resolve().parent
SRC=WIN.parent
ROOT=SRC.parent
VERSION="3.0.0"
FILES=['strength.py','web/strength.js','web/performance.js','web/platform.js','web/guide.js','web/studio.css','web/language.js','web/english.js',
       "__init__.py","__main__.py","media.py","motion.py","automatic.py","calibration.py","library.py","imports.py",
       "notebook.py","install.py","server.py","bootstrap.py","render.py","demo.py",
       "web/index.html","web/app.js","web/metrics.js","web/passages.js","web/passages-view.js","web/precision.js","web/model.js","web/validation.js","web/benchmarks.js","validation.py","repone.py","snapshots.py","web/reliability.js","web/app.css"]
APP={"champion_video/"+name:SRC/name for name in FILES}
APP.update({name:WIN/name for name in ["packages.tsv","Ouvrir Atelier video.cmd","README.md"]})
NOTICES={"LICENSE.txt":ROOT/"LICENSE","ENGAGEMENT.md":ROOT/"ENGAGEMENT.md","TIERS.md":ROOT/"TIERS.md"}
APP.update(NOTICES)
APP["docs/Disque.mp4"]=ROOT/"docs/Disque.mp4"
DOCS={name:ROOT/"docs"/name for name in ("Apercu.png","Passages.png","Performance.png","Visite.png","METHODES.md","Simulation.mp4","BIENVENUE.html","NOTES-DE-VERSION.md")}
SOURCE={"champion_video/"+name:SRC/name for name in FILES}
SOURCE.update({"champion_video/windows/"+name:WIN/name for name in
               ["packages.tsv","Ouvrir Atelier video.cmd","README.md","Setup.cs","build.py","ignore.txt"]})
SOURCE.update({name:ROOT/name for name in ["LICENSE","ENGAGEMENT.md","TIERS.md","README.md","ENGLISH.md",
              ".gitignore",".gitattributes",".github/ISSUE_TEMPLATE/idee.md",".github/ISSUE_TEMPLATE/probleme.md"]})
SOURCE["docs/Disque.mp4"]=ROOT/"docs/Disque.mp4"
SOURCE.update({"docs/"+name:path for name,path in DOCS.items()})
SOURCE.update({"tests/"+name:ROOT/"tests"/name for name in ["test_atelier_video.py","video_metrics.mjs"]})
OUT=ROOT/"dist"/"Atelier-Video"/VERSION
BASE="Atelier-Video-M1-"+VERSION
DISALLOWED=[str(ROOT.resolve()),str(Path.home()),Path.home().as_posix()]


def archive(target,files):
    with zipfile.ZipFile(target,"w",compression=zipfile.ZIP_DEFLATED) as z:
        for name,path in sorted(files.items()):
            if name.endswith((".png",".mp4")):
                z.writestr(name,path.read_bytes())
                continue
            raw=path.read_text(encoding="utf-8-sig")
            if any(term.lower() in raw.lower() for term in DISALLOWED):
                raise ValueError("Private pointer or local path in "+name)
            if name.endswith(".cmd"):
                raw=raw.replace("\n","\r\n")
            z.writestr(name,raw.encode("utf-8"))
    with zipfile.ZipFile(target) as z:
        assert set(z.namelist())==set(files) and z.testzip() is None


def package(out, setup, source):
    # Keep the gift self-contained. Never collect files by walking a working installation.
    files = {**DOCS, **NOTICES, "README.md":WIN/"README.md", setup.name:setup,
             source.name:source, "SHA256SUMS.txt":out/"SHA256SUMS.txt"}
    gift = out / ("Cadeau-de-Noel-"+BASE+".zip")
    with zipfile.ZipFile(gift,"w",compression=zipfile.ZIP_DEFLATED) as z:
        for name,path in sorted(files.items()):
            z.writestr(name,path.read_bytes())
    with zipfile.ZipFile(gift) as z:
        assert z.testzip() is None and set(z.namelist()) == set(files)
        assert all(z.read(n)==p.read_bytes() for n,p in files.items())
    digest = hashlib.sha256(gift.read_bytes()).hexdigest()
    (out/(gift.name+".sha256")).write_bytes((digest+"  "+gift.name+"\n").encode("ascii"))
    print(digest,gift.name)


if __name__=="__main__":
    if hashlib.sha256((ROOT/"LICENSE").read_bytes()).hexdigest() != "3972dc9744f6499f0f9b2dbf76696f2ae7ad8af9b23dde66d6af86c9dfb36986":
        raise ValueError("Le texte complet de la GPLv3 doit être présent et inchangé.")
    test="--test-build" in sys.argv
    out=ROOT/".runtime"/"atelier-build" if test else OUT
    out.mkdir(exist_ok=True,parents=True)
    obj=ROOT/".runtime"/"atelier-build"
    obj.mkdir(exist_ok=True,parents=True)
    setup=out/(BASE+"-Windows-x64.exe")
    payload=obj/"payload.zip"
    if "--sources-only" in sys.argv:
        # Retain an already tested binary only if the application in it is identical.
        with zipfile.ZipFile(payload) as installed:
            assert set(installed.namelist())==set(APP)
            for name,path in APP.items():
                assert installed.read(name).decode("utf-8").replace("\r\n","\n")==path.read_text(encoding="utf-8-sig")
        assert payload.read_bytes() in setup.read_bytes()
        assert (WIN/"Setup.cs").stat().st_mtime_ns<=setup.stat().st_mtime_ns
    else:
        archive(payload,APP)
        compiler=Path(os.environ["WINDIR"])/"Microsoft.NET/Framework64/v4.0.30319/csc.exe"
        subprocess.run([str(compiler),"/nologo","/target:winexe","/platform:x64","/optimize+","/codepage:65001",
                        "/r:System.IO.Compression.dll","/r:System.IO.Compression.FileSystem.dll",
                        "/r:System.Windows.Forms.dll","/r:System.Drawing.dll","/r:Microsoft.CSharp.dll",
                        "/resource:"+str(payload)+",payload.zip","/out:"+str(setup),str(WIN/"Setup.cs")],check=True)
    print(setup)
    if not test:
        source=out/(BASE+"-Sources.zip")
        # The public source tree must contain every file consumed by its own builder.
        for path in (*APP.values(), *SOURCE.values()):
            if path.relative_to(ROOT).as_posix() not in SOURCE:
                raise ValueError("Missing build input: "+path.name)
        archive(source,SOURCE)
        sums=[hashlib.sha256(p.read_bytes()).hexdigest()+"  "+p.name for p in [setup,source]]
        (out/"SHA256SUMS.txt").write_bytes(("\n".join(sums)+"\n").encode("ascii"))
        print(*sums,sep="\n")
        package(out,setup,source)
