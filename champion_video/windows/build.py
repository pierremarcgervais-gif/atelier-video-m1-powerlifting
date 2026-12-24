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
VERSION="1.2.0"
FILES=["bench_timing.py","web/bench-review.js","sleeve.py","profile_search.py","web/load-estimate.css","web/load-estimate.js","web/social.css","web/social.js","releases.py","web/tracker-formats.js","web/annotations.js","web/pan.js","web/tracker.js","trackers.py","tracker_table.py","web/review.js",'web/auto-pose.js', 'web/referee.js', 'web/cues.js', 'web/attempts.js', 'web/angles.js', 'web/study.js', 'listening.py', 'ipf_study.py', 'strength.py','web/strength.js','web/performance.js','web/platform.js','web/guide.js','web/studio.css','web/language.js','web/english.js',
       "__init__.py","__main__.py","media.py","motion.py","automatic.py","calibration.py","library.py","imports.py",
       "notebook.py","install.py","server.py","bootstrap.py","render.py","demo.py",
       "web/index.html","web/app.js","web/metrics.js","web/passages.js","web/passages-view.js","web/precision.js","web/model.js","web/validation.js","web/benchmarks.js","validation.py","repone.py","snapshots.py","web/reliability.js","web/app.css"]
APP={"champion_video/"+name:SRC/name for name in FILES}
APP.update({name:WIN/name for name in ["packages.tsv","Ouvrir Atelier video.cmd","README.md"]})
NOTICES={"LICENSE.txt":ROOT/"LICENSE","ENGAGEMENT.md":ROOT/"ENGAGEMENT.md","TIERS.md":ROOT/"TIERS.md"}
APP.update(NOTICES)
APP["docs/Disque.mp4"]=ROOT/"docs/Disque.mp4"
DOCS={name:ROOT/"docs"/name for name in ("Studio.png","Carte.png","Feux.png","Apercu.png","Passages.png","Performance.png","Visite.png","METHODES.md","Simulation.mp4","BIENVENUE.html","NOTES-DE-VERSION.md")}
SOURCE={"champion_video/"+name:SRC/name for name in FILES}
SOURCE.update({"champion_video/windows/"+name:WIN/name for name in
               ["packages.tsv","Ouvrir Atelier video.cmd","README.md","Setup.cs","build.py","ignore.txt"]})
SOURCE.update({name:ROOT/name for name in ["LICENSE","ENGAGEMENT.md","TIERS.md","README.md","ENGLISH.md",
              ".gitignore",".gitattributes",".github/workflows/windows.yml","docs/SIGNATURE.md",".github/ISSUE_TEMPLATE/idee.md",".github/ISSUE_TEMPLATE/probleme.md"]})
SOURCE["docs/Disque.mp4"]=ROOT/"docs/Disque.mp4"
SOURCE.update({"docs/"+name:path for name,path in DOCS.items()})
SOURCE.update({"tests/"+name:ROOT/"tests"/name for name in ["test_atelier_bench_timing.py","video_bench.mjs","test_atelier_profile.py","test_atelier_social.py","video_load.mjs","test_atelier_video.py","video_metrics.mjs","video_studio.mjs","test_atelier_studio.py","video_review.mjs","video_annotations.mjs","test_atelier_annotations.py","video_devices.mjs","test_atelier_devices.py"]})
OUT=ROOT/"dist"/"Atelier-Video"/VERSION
BASE="Atelier-Video-M1-"+VERSION
DISALLOWED=[str(ROOT.resolve()),str(Path.home()),Path.home().as_posix()]


def put(z,name,content):
    entry=zipfile.ZipInfo(name,date_time=(2026,1,1,0,0,0))
    entry.compress_type=zipfile.ZIP_STORED if name.endswith((".exe",".zip")) else zipfile.ZIP_DEFLATED
    entry.create_system=0
    z.writestr(entry,content)


def archive(target,files):
    with zipfile.ZipFile(target,"w",compression=zipfile.ZIP_DEFLATED) as z:
        for name,path in sorted(files.items()):
            if name.endswith((".png",".mp4")):
                put(z,name,path.read_bytes())
                continue
            raw=path.read_text(encoding="utf-8-sig")
            if any(term.lower() in raw.lower() for term in DISALLOWED):
                raise ValueError("Private pointer or local path in "+name)
            if name.endswith(".cmd"):
                raw=raw.replace("\n","\r\n")
            put(z,name,raw.encode("utf-8"))
    with zipfile.ZipFile(target) as z:
        assert set(z.namelist())==set(files) and z.testzip() is None


def package(out, setup, source):
    # Keep the gift self-contained. Never collect files by walking a working installation.
    files = {**DOCS, **NOTICES, "README.md":WIN/"README.md", setup.name:setup,
             source.name:source, "SHA256SUMS.txt":out/"SHA256SUMS.txt"}
    gift = out / ("Cadeau-de-Noel-"+BASE+".zip")
    with zipfile.ZipFile(gift,"w",compression=zipfile.ZIP_DEFLATED) as z:
        for name,path in sorted(files.items()):
            put(z,name,path.read_bytes())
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
    if "--sign-azure" in sys.argv:
        if "--sources-only" in sys.argv or test:
            raise ValueError("Use a separate full build for signing.")
        # Never leave unsigned files in the signed distribution directory after an error.
        out=OUT.parent/(VERSION+"-signed")
        if out.exists():
            raise FileExistsError(out)
        if not all(os.environ.get(n) for n in ("M1_SIGNTOOL","M1_DLIB","M1_METADATA","M1_EXPECTED_SUBJECT")):
            raise ValueError("Azure signing requested without its complete configuration.")
    out.mkdir(exist_ok=True,parents=True)
    obj=ROOT/".runtime"/"atelier-build"
    obj.mkdir(exist_ok=True,parents=True)
    destination=out/(BASE+"-Windows-x64.exe")
    setup=(obj/destination.name) if "--sign-azure" in sys.argv else destination
    payload=obj/"payload.zip"
    if "--sources-only" in sys.argv:
        # Retain an already tested binary only if the application in it is identical.
        with zipfile.ZipFile(payload) as installed:
            assert set(installed.namelist())==set(APP)
            for name,path in APP.items():
                if name.endswith((".mp4",".png")):
                    assert installed.read(name)==path.read_bytes()
                else:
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
    if "--sign-azure" in sys.argv:
        # Do not supply passwords, keys or tokens to this build. Use the local Azure identity.
        import json
        tool,dlib,metadata=(Path(os.environ[n]).resolve(strict=True) for n in
                            ("M1_SIGNTOOL","M1_DLIB","M1_METADATA"))
        if metadata.is_relative_to(ROOT) or not metadata.is_file():
            raise ValueError("Keep signing metadata outside the repository.")
        config=json.loads(metadata.read_text("utf-8-sig"))
        if not all(config.get(k) for k in ("Endpoint","CodeSigningAccountName","CertificateProfileName")):
            raise ValueError("Missing Azure signing account or certificate profile.")
        if not config["Endpoint"].startswith("https://"):
            raise ValueError("HTTPS required for the signing endpoint.")
        subprocess.run([str(tool),"sign","/fd","SHA256","/tr","http://timestamp.acs.microsoft.com",
                        "/td","SHA256","/dlib",str(dlib),"/dmdf",str(metadata),str(setup)],check=True)
        subprocess.run([str(tool),"verify","/pa","/all","/tw",str(setup)],check=True)
        subprocess.run(["powershell.exe","-NoProfile","-NonInteractive","-Command",
            "$s=Get-AuthenticodeSignature -LiteralPath $env:M1_OUTPUT; "
            "if($s.Status -ne 'Valid' -or !$s.TimeStamperCertificate -or "
            "$s.SignerCertificate.Subject -ne $env:M1_EXPECTED_SUBJECT){exit 1}"],
            env={**os.environ,"M1_OUTPUT":str(setup),"M1_EXPECTED_SUBJECT":os.environ["M1_EXPECTED_SUBJECT"]},check=True)
        setup.replace(destination)
        setup=destination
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
