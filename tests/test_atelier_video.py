# SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
# SPDX-License-Identifier: GPL-3.0-only
"""Regression tests using synthetic data only. Run from the repository root."""
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory
import csv
import json
import math
import threading
import unittest
from urllib.error import HTTPError
from urllib.request import urlopen, Request

from champion_video import ROOT
from champion_video.calibration import aggregate
from champion_video.demo import make_demo, position
from champion_video.imports import receive, describe
from champion_video.library import catalog, matches, metadata, repone_index
from champion_video.media import frame_times, fingerprint, prepare, read_json
from champion_video.motion import plates, segment, track
from champion_video.notebook import add_note, Conflict, load_state, notes, save_state
from champion_video.server import Workshop, byte_range


class Rules(unittest.TestCase):
    def test_classification(self):
        for name,lift in (("Comp Bench","bench"),("low_bar_squat","squat"),("sumo deadlift","deadlift")):
            m=metadata("2026-04-04_-_"+name+"_215lbs_5reps_rpe65")
            self.assertEqual((m["lift"],m["rpe"],m["reps"],m["weight"]),(lift,6.5,5,215))
            self.assertTrue(m["competition"])
        self.assertFalse(metadata("paused_low_bar_squat_215lbs_1rep")["competition"])

    def test_sensor_candidates_and_decimal(self):
        with TemporaryDirectory() as d:
            f=Path(d)/"export.csv"
            f.write_text("Workout Start Time,Exercise,Weight,Metric,Set,Rep,Concentric Avg Velocity (m/s)\n"
                         "2026-03-12 10:00,comp bench,172.5,lbs,1,1,0.3\n"
                         "2026-03-12 10:00,comp bench,172.5,lbs,2,1,0.4\n"
                         "2026-03-12 10:00,comp bench,172.5,lbs,3,2,0.5\n")
            index=repone_index(f)
            m=metadata("2026-03-12_-_comp_bench_1725lbs_1rep")
            self.assertEqual(len(matches(m,index)),2)
            self.assertEqual(m["weight"],172.5)
            for invalid in (dict(reps=3),dict(date="2026-03-13"),dict(unit="kg"),dict(exercise="paused bench")):
                self.assertEqual(matches({**m,**invalid},index),[])

    def test_ranges(self):
        for value,want in [("bytes=3-6",(3,6)),("bytes=-2",(8,9)),("bytes=1-99",(1,9)),
                           ("bytes=7-",(7,9)),(None,(0,9))]:
            self.assertEqual(byte_range(value,10),want)
        for bad in ["bytes=-","bytes=8-1","bytes=10-","text=3-5","bytes=0-1,5-6"]:
            with self.assertRaises(ValueError):
                byte_range(bad,10)

    def test_missing_and_static(self):
        info=dict(pts=[i/30 for i in range(180)],fps=30,h=720)
        self.assertEqual(segment([None]*180,info,"bench"),[])
        self.assertEqual(segment([[0,100,1]]*180,info,"squat"),[])
        self.assertEqual(segment([[1,500,1]]*60+[None]*60+[[1,100,1]]*60,info,"deadlift"),[])

    def test_short_attempt(self):
        y=[20,20,200,200,20,20,200,200,110,110,200,200]
        rows=[]
        for a,b in zip(y,y[1:]):
            rows.extend([[10,a+(b-a)*i/24,1] for i in range(24)])
        result=segment(rows,dict(pts=[i/30 for i in range(len(rows))],h=720,fps=30),"bench")
        self.assertEqual([r["status"] for r in result],["review","short"])


class Calibration(unittest.TestCase):
    def test_equivalent_names_do_not_mix_variants_or_join_split_sets(self):
        with TemporaryDirectory() as d:
            f=Path(d)/"s.csv"
            rows = ["Workout Start Time,Exercise,Weight,Metric,Set,Rep",
                    "2025-04-08 10:01,beltless conv deadlift,200,kg,1,1",
                    "2025-04-08 10:01,beltless conv deadlift,200,kg,1,2",
                    "2025-04-08 10:01,beltless conv deadlift,200,kg,2,1"]
            f.write_text("\n".join(rows))
            idx=repone_index(f)
            for ex in ["conv_beltless_deadlift","beltless_conv_dl"]:
                m=metadata("2025-04-08_-_"+ex+"_200kg_2reps")
                self.assertEqual(len(matches(m,idx)),1)
                self.assertFalse(matches(dict(m,reps=3),idx))
                for invalid in ("sumo deadlift","conv deadlift","paused beltless conv deadlift"):
                    self.assertFalse(matches(dict(m,exercise=invalid),idx))

    def test_cumulative_export_only_for_a_missing_date(self):
        with TemporaryDirectory() as d:
            root=Path(d)
            one,two,three=[root/"weekly"/f"2025-W0{i}" for i in (1,2,3)]
            for w in [one,two,three]:
                (w/"videos").mkdir(parents=True)
                (w/"data").mkdir()
            f=one/"videos"/"2025-01-05_-_sumo_deadlift_205kg_1rep.mp4"
            f.write_bytes(b"a"*1200)
            head="Workout Start Time,Exercise,Weight,Metric,Set,Rep\n"
            line="2025-01-05 11:00,sumo deadlift,205,kg,1,1\n"
            for w in [two,three]:
                (w/"data/repone_export.csv").write_text(head+line)
            def item():
                return next(iter(catalog(root,root/"cache",root/"test")[1].values()))
            self.assertEqual(len(item()["sensors"]),1)
            self.assertEqual(item()["sensorWeek"],two.name)
            (one/"data/repone_export.csv").write_text(head+line.replace("205","225"))
            self.assertEqual(item()["sensors"],[])

    def training_row(self,day,rom=450,shift=.3):
        values=[dict(rom=rom,duration=1+shift) for i in range(3)]
        m=dict(date=day,lift="deadlift",exercise="sumo deadlift",sensors=[dict(id="s",values=values)])
        pts=[i/60 for i in range(210)]
        s=dict(lift="deadlift",points=[[100,550-5*(i%70),1.] for i in range(len(pts))],
               segments=[dict(push=i,top=i+60,status="review") for i in (0,70,140)])
        return (m,s,dict(pts=pts,h=720))

    def test_other_days_only_and_one_vote_per_day(self):
        target,_,_=self.training_row("2025-01-04")
        dates=[self.training_row("2025-01-0"+str(i)) for i in (1,2,3)]
        many=[self.training_row("2025-01-03",485,.5) for _ in range(5)]
        self.assertIsNone(aggregate(target,dates[:2]+[self.training_row(target["date"])]))
        v=aggregate(target,dates+many)
        self.assertEqual((v["days"],v["rom"]),(3,450))
        self.assertAlmostEqual(v["shift"],.3)
        self.assertEqual(v,aggregate(target,dates+many+[self.training_row(target["date"],410,.1)]))
        self.assertIsNone(aggregate(dict(target,exercise="paused sumo deadlift"),dates))
        self.assertIsNone(aggregate(dict(target,date=None),dates))

    def test_central_ratio_is_learned_from_other_dates_only(self):
        from champion_video.validation import day_profile, forecast
        target,s,info=self.training_row("2025-02-04")
        examples=[self.training_row("2025-02-0"+str(i)) for i in (1,2,3)]
        h=day_profile(target,examples)
        self.assertAlmostEqual(h["centralRatio"],1.3/.75)
        self.assertEqual(h,day_profile(target,examples+[self.training_row(target["date"],410,.65)]))
        self.assertIsNone(day_profile(target,examples[:2]))
        self.assertNotIn(target["date"],h["centralDays"])
        a=forecast(s,info,h)
        self.assertAlmostEqual(a[0]["avg"],.45/1.3)
        self.assertIsNone(a[0]["peak"])
        s["scale"]=dict(mm=440,pts=[[0,0],[0,300]])
        b=forecast(s,info,h)
        self.assertEqual(b[0]["method"],"calibratedPrior")
        self.assertAlmostEqual(b[0]["avg"],.44/1.3)
        self.assertAlmostEqual(b[0]["peak"],.44)
        h["centralRatio"]=4
        self.assertAlmostEqual(forecast(s,info,h)[0]["avg"],.44/1.3)

    def test_explicit_choice_exclusion_and_interrupted_tracking(self):
        target,_,_=self.training_row("2025-02-04")
        dates=[self.training_row("2025-02-0"+str(i)) for i in (1,2,3)]
        m,s,info=dates[0]
        m["sensors"].append(dict(m["sensors"][0],id="b"))
        self.assertIsNone(aggregate(target,dates))
        s["sensor"]="b"
        self.assertEqual(aggregate(target,dates)["n"],9)
        s["sensor"]="none"
        self.assertIsNone(aggregate(target,dates))
        s["sensor"]="s"
        s["points"][10]=None
        s["points"][80][2]=.55
        self.assertEqual(aggregate(target,dates)["n"],7)
        s["segments"][2]["status"]="partial"
        self.assertIsNone(aggregate(target,dates))


class Lab(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        (ROOT/".runtime").mkdir(exist_ok=True)
        cls.temp=TemporaryDirectory(dir=ROOT/".runtime")
        cls.root=Path(cls.temp.name)
        cls.source=cls.root/"input.mp4"
        make_demo(cls.source)
        cls.cache=cls.root/"cache"
        cls.profile=cls.root/"profile"
        cls.srv=Workshop(0,cls.profile,cls.cache,cls.root)
        cls.before=cls.source.read_bytes()
        cls.key=receive(cls.srv,BytesIO(cls.before),"squat 2 reps.mp4",len(cls.before))["id"]
        cls.clip=cls.srv.detail(cls.key,lambda _p:None)
        cls.info,cls.meta=cls.clip["info"],cls.clip["meta"]
        cls.proxy=cls.cache/cls.key/"video.mp4"
        cls.thread=threading.Thread(target=cls.srv.serve_forever,daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.srv.close()
        cls.thread.join()
        cls.temp.cleanup()

    def test_bundled_two_rep_demo(self):
        from champion_video.demo import copy_demo, CLIP_SHA256
        import hashlib
        import tempfile
        with tempfile.TemporaryDirectory() as folder:
            target=Path(folder)/"sample.mp4"
            copy_demo(target)
            self.assertEqual(hashlib.sha256(target.read_bytes()).hexdigest(), CLIP_SHA256)
            self.assertEqual(len(frame_times(target)[0]),378)

    def test_passages_assets_offline(self):
        for name in ("passages.js", "passages-view.js"):
            with self.subTest(name=name), urlopen(self.srv.base+"/"+name,timeout=5) as response:
                self.assertEqual(response.headers.get_content_type(),"text/javascript")
                self.assertEqual(response.read(), (ROOT/"champion_video/web"/name).read_bytes())
        with urlopen(self.srv.base+"/",timeout=5) as response:
            self.assertIn(b'id="passagesBtn"',response.read())

    def test_license_available_offline(self):
        for route, name in [("/license", "LICENSE"), ("/engagement", "ENGAGEMENT.md"), ("/tiers", "TIERS.md")]:
            with self.subTest(route=route), urlopen(self.srv.base+route,timeout=5) as response:
                self.assertEqual(response.headers.get_content_type(), "text/plain")
                self.assertEqual(response.read(), (ROOT / name).read_bytes())
        self.assertIn("GPL-3.0-only", (ROOT/"ENGAGEMENT.md").read_text(encoding="utf-8"))
        self.assertIn("Version 3, 29 June 2007", (ROOT/"LICENSE").read_text(encoding="utf-8"))

    def test_bilingual_offline(self):
        for name in ("passages.js", "passages-view.js", "language.js", "english.js", "guide.js", "platform.js", "auto-pose.js", "review.js", "referee.js", "cues.js", "attempts.js", "angles.js", "study.js", "strength.js", "performance.js"):
            with self.subTest(name=name), urlopen(self.srv.base+"/"+name,timeout=5) as response:
                self.assertEqual(response.headers.get_content_type(), "text/javascript")
                self.assertEqual(response.read(), (ROOT/"champion_video/web"/name).read_bytes())
        with urlopen(self.srv.base+"/",timeout=5) as response:
            body=response.read()
            for control in (b'id="language"',b'id="passagesBtn"',b'value="en"',b'value="fr"'):
                self.assertIn(control,body)

    def test_profile_and_display_only_tags(self):
        from champion_video.strength import settings,LIFTS
        from champion_video.snapshots import snapshot
        from types import SimpleNamespace
        box=SimpleNamespace(private=self.root/"test3")
        self.assertEqual(settings(box)["rev"],0)
        body=dict(unit="lb",rev=0,goals={k:dict(target=340,best=305) for k in LIFTS})
        self.assertEqual(settings(box,body)["rev"],1)
        self.assertEqual(settings(box)["goals"]["bench"]["best"],305)
        with self.assertRaises(Conflict):settings(box,body)
        body["rev"]=1
        body["goals"]["bench"]["target"]=-1
        with self.assertRaises(ValueError):settings(box,body)
        self.assertEqual(snapshot(box.private)["total"],1)

    def test_archive_recreates_playback_only_and_blind_trials_stay_out(self):
        from champion_video.strength import history,archive
        from champion_video.snapshots import snapshot
        from unittest.mock import patch
        root=self.root/"archive-test"
        srv=Workshop(0,root/"private",root/"cache",root)
        try:
            key=receive(srv,BytesIO(self.before),"2026-02-01 low bar squat 120kg 2 reps.mp4",len(self.before))["id"]
            detail=srv.detail(key,lambda p:None)
            raw=dict(detail["meta"],variant="Tempo squat",occasion="meet",rev=0,rpe=8)
            updated=describe(srv,key,raw)
            before=load_state(updated["meta"],detail["info"],srv.private,srv.cache)
            self.assertEqual(updated["meta"]["exercise"],"low bar squat")
            data=history(srv)
            self.assertEqual(data["rows"][0]["variant"],"Tempo squat")
            self.assertEqual(data["rows"][0]["occasion"],"meet")
            self.assertEqual(len(data["storage"]),1)
            noop=lambda p:None
            proxy=srv.cache/key/"video.mp4"
            wrong=dict(data["storage"][0],sha="0"*64)
            self.assertEqual(archive(srv,dict(items=[wrong]),noop)["skipped"],1)
            with patch("champion_video.validation.status",return_value="blind"):
                self.assertFalse(history(srv)["rows"])
                self.assertFalse(history(srv)["storage"])
                self.assertEqual(archive(srv,dict(items=data["storage"]),noop)["skipped"],1)
            self.assertTrue(proxy.exists())
            result=archive(srv,dict(items=data["storage"]),noop)
            self.assertEqual(result["released"],data["storage"][0]["size"])
            self.assertFalse(proxy.exists())
            source=srv.paths[key]
            self.assertEqual(source.read_bytes(),self.before)
            self.assertEqual(len(history(srv)["rows"]),1)
            moved=source.rename(root/"offline.mp4")
            srv.refresh()
            self.assertTrue(history(srv)["rows"][0]["offline"])
            self.assertGreaterEqual(snapshot(srv.private)["total"],3)
            moved.rename(source)
            srv.refresh()
            again=srv.detail(key,noop)
            self.assertEqual(again["state"],before)
            self.assertEqual(again["meta"]["variant"],"Tempo squat")
            self.assertTrue(proxy.is_file())
            self.assertEqual(len(history(srv)["rows"]),1)
        finally:
            srv.worker.shutdown(wait=True)
            srv.server_close()

    def test_history_requires_confirmed_calibrated_repetitions(self):
        from champion_video.strength import video_means
        info=dict(h=720,pts=[i/30 for i in range(31)])
        state=dict(scale=dict(mm=450,pts=[[0,0],[0,90]]),points=[[0,180-i*3,.95] for i in range(31)])
        segments=[dict(status="complete",push=0,top=30)]
        self.assertEqual(video_means(info,state,segments),[.45])
        segments[0]["status"]="review"
        self.assertIsNone(video_means(info,state,segments))
        segments[0]["status"]="complete"
        state["points"][9]=None
        self.assertIsNone(video_means(info,state,segments))

    def test_proxy(self):
        self.assertEqual(self.info["frames"],378)
        self.assertEqual(frame_times(self.source)[0],frame_times(self.proxy)[0])
        self.assertEqual(self.before,self.source.read_bytes())
        self.assertEqual(prepare(self.srv.paths[self.key],root=self.cache)["sha"],self.info["sha"])

    def test_import_and_duplicates(self):
        key=receive(self.srv,BytesIO(self.before),"test.mp4",len(self.before))
        self.assertTrue(key["existing"])
        self.assertEqual(len(self.srv.items),1)
        with self.assertRaises(Conflict):
            receive(self.srv,BytesIO(self.before+b"x"),"squat 2 reps.mp4",len(self.before)+1)
        self.assertEqual(self.srv.paths[self.key].read_bytes(),self.before)

    def test_import_names(self):
        for name in ("..%2Fexemple.mp4","bad.txt","C:%5Ctmp.mp4","%5cfile.mp4","..","file.mp4:stream"):
            with self.assertRaises(ValueError):
                receive(self.srv,BytesIO(self.before),name,len(self.before))

    def test_real_tracking_on_reference_motion(self):
        index=143
        options=plates(self.proxy,self.info,index)
        self.assertTrue(options)
        c=options[0]
        self.assertLess(math.dist(position(index/60),(c["x"],c["y"])),6)
        self.assertAlmostEqual(c["radius"],100,delta=5)
        a=dict(frame=index,x=c["x"],y=c["y"],r=28)
        res=track(self.proxy,self.info,[a],"squat")
        self.assertEqual(len(res["segments"]),2)
        self.assertTrue(all(res["points"]))
        for i in (0,15,47,48,95,143,275,377):
            self.assertLess(math.dist(res["points"][i][:2],position(i/60)),6)
        for s,seconds in zip(res["segments"],[1,1.45]):
            self.assertAlmostEqual((s["top"]-s["push"])/60,seconds,delta=.04)
            measured=(res["points"][s["push"]][1]-res["points"][s["top"]][1])*.45/(2*c["radius"])
            self.assertAlmostEqual(measured,.72,delta=.035)
            self.assertAlmostEqual((s["push"]-s["bottom"])/60,.2,delta=.04)

    def test_circle_and_anchor_guard(self):
        with self.assertRaises(ValueError):
            plates(self.proxy,self.info,-1)
        with self.assertRaises(ValueError):
            track(self.proxy,self.info,[dict(frame=0,x=-1,y=0)],"squat")

    def test_state_conflict(self):
        private=self.root/"conflict"
        state=load_state(self.meta,self.info,private,self.cache)
        self.assertEqual(save_state(state,self.meta,self.info,private)["rev"],1)
        with self.assertRaises(Conflict):
            save_state(state,self.meta,self.info,private)
        state["segments"]=[dict(start=0,bottom=10,push=11,top=8,status="review")]
        with self.assertRaises(ValueError):
            save_state(state,self.meta,self.info,private)

    def test_detection_without_click(self):
        from champion_video.automatic import run, candidates
        self.assertFalse(candidates([(i,200,230,85) for i in range(0,180,9)],self.info,"bench"))
        result=run(self.proxy,self.info,"squat")
        self.assertIsNotNone(result)
        self.assertEqual(len(result["segments"]),2)
        self.assertEqual(len(result["points"]),self.info["frames"])
        for expected,rep in zip((1.6,4.2),result["segments"]):
            self.assertAlmostEqual(self.info["pts"][rep["push"]],expected,delta=.14)
        with self.assertRaises(ValueError):
            run(self.proxy,self.info,"other")

    def test_fifth_bench_and_separate_pause(self):
        # Five complete cycles with a small upward drift during the stop. A sixth
        # partial movement must not be counted as an ordinary repetition.
        rows=[]
        for i in range(6):
            for a,b,n in [(140,140,18),(140,320,43),(320,315,26),
                          (315,140 if i<5 else 235,54)]:
                rows.extend([[200,a+(b-a)*j/n,1] for j in range(n)])
        rows.extend([[200,235,1]]*12)
        info=dict(pts=[i/60 for i in range(len(rows))],fps=60,h=720)
        reps=segment(rows,info,"bench")
        self.assertEqual([r["status"] for r in reps],["review"]*5+["short"])
        self.assertAlmostEqual(reps[4]["push"]/60,(4*141+87)/60,delta=.13)
        self.assertGreater(reps[4]["push"]-reps[4]["bottom"],14)

    def test_deadlift_floor_roll(self):
        points=[[1,620-i*.02,1] for i in range(220)]
        points.extend([[1,615.6-i*4,1] for i in range(95)])
        points.extend([[1,236,1]]*20)
        info=dict(pts=[i/60 for i in range(len(points))],h=1280,fps=60)
        reps=segment(points,info,"deadlift")
        self.assertEqual(len(reps),1)
        self.assertAlmostEqual(reps[0]["push"]/60,220/60,delta=.20)

    def test_missing_rep_does_not_overwrite_a_review(self):
        from champion_video.automatic import ALGORITHM
        from champion_video.media import save_json
        from champion_video.notebook import load_state
        profile=self.root/"preserve"
        cache=self.root/"proposals"
        row=dict(start=0,bottom=60,push=80,top=145,status="review",edited=True,
                 events={"squat":0},assess={"squat0":{"value":"hidden","frame":0}})
        data=dict(self.clip["state"],segments=[row])
        save_state(data,self.meta,self.info,profile)
        save_json(cache/self.key/"auto.json",dict(sha=self.info["sha"],algorithm=ALGORITHM,lift="squat",
                    anchors=[],points=[],segments=[row,{**row,"push":205,"top":325}]))
        current=load_state(self.meta,self.info,profile,cache)
        self.assertEqual(current["segments"],[row])
        self.assertEqual(len(load_state(self.meta,self.info,self.root/"fresh",cache)["segments"]),2)

    def test_notebook_roundtrip(self):
        private=self.root/"notebook"
        data=dict(frame=90,rev=0,text="Essai <texte> & [lien]\nSeconde ligne",kind="Sensation",id="1"*32)
        for _ in range(2):
            add_note(data,self.meta,self.info,private,self.cache)
        self.assertEqual(len(notes(private)),1)
        n=notes(private)[0]
        self.assertEqual(n["text"],data["text"])
        self.assertAlmostEqual(n["time"],1.5,places=3)
        self.assertEqual(n["sha"],self.info["sha"])
        self.assertIn(n["id"]+".md",(private/"Carnet.md").read_text(encoding="utf-8"))
        with self.assertRaises(Conflict):
            add_note({**data,"text":"Nouvelle note"},self.meta,self.info,private,self.cache)

    def test_note_measurements(self):
        from champion_video.notebook import angles_at, matched_sensor
        state = dict(lift="squat", marks=[dict(frame=8,type="angle",pts=[[1,0],[0,0],[0,1]])],
                     segments=[dict(status="short"), dict(status="review")])
        first = dict(id="a",values=[dict(avg=.22)])
        meta = dict(lift="squat", sensors=[first])
        self.assertEqual(angles_at(state, 8), [90])
        self.assertFalse(angles_at(state, 9))
        self.assertEqual(matched_sensor(state, meta, 0), (None,None))
        self.assertEqual(matched_sensor(state, meta, 1)[1]["avg"], .22)
        meta["sensors"].append(dict(id="b",values=[dict(avg=.31)]))
        self.assertEqual(matched_sensor(state, meta, 1), (None,None))
        state["sensor"]="b"
        self.assertEqual(matched_sensor(state, meta, 1)[1]["avg"], .31)
        state["sensor"]="none"
        self.assertEqual(matched_sensor(state, meta, 1), (None,None))

    def test_prospective_flow(self):
        from champion_video import validation as study
        from champion_video.media import save_json
        from types import SimpleNamespace
        data=self.clip["state"]
        private=self.root/"trial"
        info=self.info
        candidate=dict(id="demo",number="2",time="2025-06-06",values=[
            dict(rep=1,avg=.252,peak=.8),dict(rep=2,avg=.53,peak=.9)])
        meta=dict(self.meta,date="2025-06-06",weight=100,reps=2,sensors=[candidate])
        server=SimpleNamespace(private=private,root=self.root,items={},cache=self.cache,
                               info=lambda k:(info,meta),lock=threading.RLock())
        cfg=study.arm(server)
        cfg["cutoff"]="2025-06-05"
        save_json(private/"validation"/"protocol.json",cfg)
        self.assertEqual(study.status(server,dict(meta,date="2025-06-05"),cfg),None)
        self.assertEqual(study.display(server,meta)["sensors"],[])
        points=[[*position(t),.99] for t in info["pts"]]
        state=dict(data,rev=0,points=points,segments=segment(points,info,"squat"),
                   scale=dict(mm=720,frame=3,pts=[[310,190],[310,510]]))
        save_state(state,meta,info,private)
        def call(cmd,rev=1,**kwargs):
            return study.act(server,self.key,dict(sha=info["sha"],rev=rev,cmd=cmd,**kwargs))
        before=call("inspect")
        self.assertEqual(len(before["forecasts"]),2)
        candidate["values"][0]["avg"]=.888
        self.assertEqual(call("inspect"),before)
        with self.assertRaises(Conflict):
            call("seal",token="wrong")
        sealed=call("seal",token=before["token"])
        self.assertNotIn("values",sealed["choices"][0])
        state["rev"]=1
        state["scale"]["mm"]=710
        save_state(state,meta,info,private)
        self.assertEqual(call("inspect",2)["forecasts"],before["forecasts"])
        with self.assertRaises(Conflict):
            call("reveal",2,choice="unknown")
        self.assertEqual(call("reveal",2,choice="demo")["phase"],"paired")
        self.assertEqual(study.records(server)[0]["forecasts"],before["forecasts"])
        with self.assertRaises(Conflict):
            call("reveal",3,choice="demo")

    def test_unsupported_measurements_stay_empty(self):
        from champion_video.validation import forecast
        info=self.info
        points=[[*position(t),.99] for t in info["pts"]]
        state=dict(self.clip["state"],points=points,scale=None,segments=segment(points,info,"squat"))
        self.assertFalse(any(r["avg"] for r in forecast(state,info)))
        state["scale"]=dict(mm=720,pts=[[310,190],[310,510]])
        state["points"][state["segments"][1]["push"]]=None
        row1,row2=forecast(state,info)
        self.assertIsNotNone(row1["avg"])
        self.assertIsNone(row2["avg"])

    def test_repeating_csv_import_preserves_native_sets(self):
        from champion_video.repone import ingest,supplement,normalize
        from types import SimpleNamespace
        private=self.root/"csv"
        item=dict(self.meta,date="2025-03-01",weight=100,unit="kg",reps=2,
                  exercise="low bar squat",sensors=[])
        native=dict(item,sensors=[{"id":"earlier"}])
        items={"a":item,"native":native}
        svc=SimpleNamespace(lock=threading.RLock(),private=private,items=items,
                            refresh=lambda:supplement(private,items))
        raw=("Exercise;Set;Rep;Weight;Metric;Workout Start Time;Concentric Avg Velocity (m/s);"
             "Concentric Peak Velocity (m/s)\n"
             "low bar squat;3;1;100;kg;2025-03-01 12:30;0,35;0,62\n"
             "low bar squat;3;2;100;kg;2025-03-01 12:30;0,31;0,60\n").encode()
        for _ in range(2):
            self.assertEqual(ingest(svc,raw)["count"],2)
        self.assertEqual(len(item["sensors"]),1)
        self.assertEqual(item["sensors"][0]["values"][1]["avg"],.31)
        self.assertEqual(native["sensors"],[{"id":"earlier"}])
        self.assertEqual(len(list((private/"repone").glob("*.csv"))),1)
        for invalid in [b"",b"no header",raw.replace(b"0,31",b"nan")]:
            with self.assertRaises(ValueError):
                normalize(invalid)

    def test_private_backups_never_replace_an_analysis(self):
        from champion_video.snapshots import snapshot,inspect
        original=self.root/"backup"
        original.mkdir()
        (original/"opening.json").write_text('{"a":"demo"}')
        (original/"other.txt").write_text("Ignored")
        copy=snapshot(original)
        self.assertEqual(copy["total"],1)
        dest=self.root/"restored"
        path=dest/"sauvegardes"/copy["file"]
        path.parent.mkdir(parents=True)
        path.write_bytes((original/"sauvegardes"/copy["file"]).read_bytes())
        self.assertEqual(inspect(dest,copy["file"])["missing"],1)
        self.assertEqual(inspect(dest,copy["file"],True)["restored"],1)
        self.assertEqual(read_json(dest/"opening.json")["a"],"demo")
        (dest/"opening.json").write_text("{}")
        with self.assertRaises(Conflict):
            inspect(dest,copy["file"],True)
        self.assertEqual(read_json(dest/"opening.json"),{})
        path.write_bytes(b"corrupt")
        with self.assertRaises(Conflict):
            inspect(dest,copy["file"])
        with self.assertRaises(ValueError):
            inspect(dest,"../unknown.zip")

    def test_local_http(self):
        def get(path,headers=None):
            return urlopen(Request(self.srv.base+path, headers=headers or {}),timeout=3)
        with get("/precision.js") as r:
            self.assertIn(b"intervalCheck",r.read())
        with get("/api/catalog",{"X-Atelier":"m1"}) as r:
            response=json.load(r)
            self.assertFalse(response["personal"])
            self.assertEqual(len(response["items"]),1)
            self.assertIn("connect-src 'self'",r.headers["Content-Security-Policy"])
        with get("/movie/"+self.key,{"Referer":self.srv.base+"/","Range":"bytes=0-8"}) as r:
            self.assertEqual(r.status,206)
            self.assertEqual(len(r.read()),9)
        for headers in ({},{"X-Atelier":"m1","Origin":"https://example.org"}):
            with self.assertRaises(HTTPError) as e:
                get("/api/catalog",headers)
            self.assertEqual(e.exception.code,403)


if __name__=="__main__":
    unittest.main()
