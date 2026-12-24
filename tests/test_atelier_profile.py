# SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
# SPDX-License-Identifier: GPL-3.0-only
"""Side-view recovery, false sightings, and preservation of prior reviews."""
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from champion_video import automatic as auto, profile_search as side, notebook
from champion_video.media import save_json


def info():
    return dict(w=480, h=540, fps=30, frames=180, sha="a"*64,
                pts=[i/30 for i in range(180)])


class SideViewTests(unittest.TestCase):
    def test_background_is_not_a_lift(self):
        hits=[(i,220,218,64) for i in range(0,180,6)]
        self.assertEqual(side.plate_band(hits,info()),[])
        self.assertIsNone(side.sleeve_seed([(*hit,1.23) for hit in hits],info()))
        self.assertEqual(side.tips(side.np.zeros((540,480),dtype=side.np.uint8)),[])

    def test_small_end_cap(self):
        image=side.np.full((540,480),85,dtype=side.np.uint8)
        side.cv2.circle(image,(241,164),12,235,-1)
        side.cv2.circle(image,(241,164),9,38,-1)
        self.assertTrue(any(abs(x-241)<3 and abs(y-164)<3
                            for x,y,r,strength in side.tips(image)))

    def test_recurrent_ring_beats_stationary_background(self):
        hits=[]
        for i in range(0,180,6):
            hits.extend([(i,70,75,56),(i,308,140+i,63)])
        group=side.plate_band(hits,info())
        self.assertEqual(len(group),30)
        self.assertTrue(all(row[1]==308 for row in group))

    def test_full_track_kept_unchanged(self):
        first=dict(points=[[20,30,.8]]*180,segments=[dict(status="review")])
        hits=[(i,20,30,40) for i in range(0,180,6)]
        self.assertIs(side.recover(None,info(),"squat",hits,first,None),first)

    def test_not_enough_independent_evidence(self):
        points=[[20,60,.8]]*180
        anchors=[dict(frame=i,x=120,y=140) for i in range(0,180,10)]
        self.assertIsNone(side.timing_only(points,info(),"bench",anchors))

    def test_jumps_are_not_repetitions(self):
        points=[[22,60 if i%2 else 175,.95] for i in range(180)]
        anchors=[dict(frame=i,x=22,y=175) for i in range(0,180,10)]
        self.assertIsNone(side.timing_only(points,info(),"squat",anchors))

    def test_navigation_has_no_velocity_and_reopens(self):
        rows=[dict(start=i,bottom=i+10,push=i+11,top=i+24,status="review") for i in (15,93)]
        anchors=[dict(frame=i,x=22,y=175) for i in range(0,180,10)]
        with patch.object(side,"segment",return_value=rows):
            data=side.timing_only([[22,175,.9]]*180,info(),"bench",anchors)
        self.assertEqual(data,dict(target="sleeve",points=[],anchors=[],segments=rows))
        with tempfile.TemporaryDirectory() as root:
            dest=Path(root)/"clip"
            dest.mkdir()
            save_json(dest/"auto.json",dict(algorithm=auto.ALGORITHM,sha=info()["sha"],lift="bench",**data))
            state=notebook.load_state(dict(id="clip",lift="bench",sensors=[]),info(),Path(root),Path(root))
            self.assertEqual(state["segments"],rows)
            self.assertEqual(state["autoTarget"],"sleeve")
            self.assertEqual(state["points"],[])

    def test_legacy_results_preserved_but_misses_can_retry(self):
        with tempfile.TemporaryDirectory() as root:
            folder=Path(root)
            for version,rows,expected in [("sbd-1.1",[],False),("sbd-1.1",[{}],True),
                                          ("other",[{}],False),(auto.ALGORITHM,[],True)]:
                data=dict(algorithm=version,sha=info()["sha"],lift="deadlift",segments=rows)
                save_json(folder/"auto.json",data)
                self.assertEqual(auto.cached(folder,info(),"deadlift"),data if expected else None)
                self.assertIsNone(auto.cached(folder,info(),"bench"))
                self.assertIsNone(auto.cached(folder,dict(info(),sha="b"*64),"deadlift"))


class EmptyBarTests(unittest.TestCase):
    def test_edge_template_loses_physical_status(self):
        tr=dict(anchors=[dict(x=132,y=318,r=20,frame=0)],
                points=[[128,529,.95]]*180,
                segments=[dict(start=0,bottom=8,push=8,top=25,status="review")])
        self.assertTrue(side.at_lower_edge(tr,info()))
        result=side.recover(None,info(),"deadlift",[],tr,lambda n:None)
        self.assertEqual(result,dict(target="rim",anchors=[],points=[],segments=tr["segments"]))
        tr["points"]=[[128,310,.95]]*180
        hits=[(i,128,311,20) for i in range(0,180,6)]
        self.assertIs(side.recover(None,info(),"deadlift",hits,tr,None),tr)

    def test_cache_retries_clipped_and_incomplete_tracks(self):
        with tempfile.TemporaryDirectory() as root:
            folder=Path(root)
            for version in ("sbd-1.1","sbd-1.2"):
                for y in (526,375):
                    data=dict(algorithm=version,sha=info()["sha"],lift="deadlift",
                              segments=[dict(status="review")],points=[[140,y,.96]]*180,
                              anchors=[dict(frame=0,x=140,y=203,r=24)])
                    save_json(folder/"auto.json",data)
                    self.assertEqual(auto.cached(folder,info(),"deadlift"),data if y==375 and version=="sbd-1.1" else None)
            data.update(target="sleeve",points=[],anchors=[])
            save_json(folder/"auto.json",data)
            self.assertIsNone(auto.cached(folder,info(),"deadlift"))

    def test_provisional_dots_not_used_for_velocity(self):
        with tempfile.TemporaryDirectory() as root:
            folder=Path(root)/"clip"
            folder.mkdir()
            rows=[dict(start=0,bottom=12,push=12,top=40,status="review")]
            cues={"38":[206.1,278.3],"39":[207,272]}
            data=dict(algorithm=auto.ALGORITHM,sha=info()["sha"],lift="deadlift",segments=rows,
                      points=[],anchors=[],cuePoints=cues,target="motion")
            save_json(folder/"auto.json",data)
            meta=dict(id="clip",lift="deadlift",sensors=[])
            state=notebook.load_state(meta,info(),Path(root),Path(root))
            self.assertEqual(state["cuePoints"],cues)
            self.assertEqual(state["points"],[])
            for bad in ({"180":[1,2]},{"0":[481,20]},{"-1":[3,1]},{"3":[1,2,3]}):
                with self.assertRaises(ValueError):
                    notebook.validate(dict(state,cuePoints=bad),info(),meta)

    def test_existing_review_precedes_new_cues(self):
        with tempfile.TemporaryDirectory() as root:
            private=Path(root)
            row=dict(start=1,bottom=8,push=8,top=40,status="review",edited=True)
            saved=dict(rev=5,sha=info()["sha"],lift="deadlift",points=[],anchors=[],
                       segments=[row],marks=[],sensor=None)
            (private/"analyses").mkdir()
            save_json(private/"analyses"/(info()["sha"]+".json"),saved)
            meta=dict(id="clip",lift="deadlift",sensors=[])
            self.assertEqual(notebook.load_state(meta,info(),private,private),saved)

    @staticmethod
    def fixture():
        np=side.np
        idx=np.arange(0,180,2)
        images=np.zeros((90,54,48),np.uint8)
        flow=np.zeros((89,3))
        for a in (4,34,64):
            flow[a:a+9,1]=.024
            flow[a+15:a+24,0]=.024
            images[a+8:a+15,16:43,15:31]=138
        return idx,images,flow

    def test_recurring_pulls_and_idle_tail(self):
        from champion_video.sleeve import cycles
        idx,images,flow=self.fixture()
        rows=cycles(idx,images,flow,info(),"deadlift")
        self.assertEqual(len(rows),3)
        self.assertTrue(all(0<=r["start"]<=r["push"]<r["top"]<180 for r in rows))
        self.assertTrue(all(r["status"]=="review" for r in rows))

    def test_camera_sweep_and_stationary_scene_rejected(self):
        from champion_video.sleeve import cycles
        idx,images,flow=self.fixture()
        self.assertEqual(cycles(idx,images*0,flow,info(),"deadlift"),[])
        flow[:,2]=.08
        self.assertEqual(cycles(idx,images,flow,info(),"deadlift"),[])
        self.assertEqual(cycles(idx,images,flow*0,info(),"deadlift"),[])

    def test_stationary_bolt_and_wrist_swaps(self):
        from champion_video.sleeve import locks,consistent
        rows=[dict(push=n,top=n+15) for n in (10,70,130)]
        still=[(208,245,9,1.32)]
        evidence={n:still for n in range(180)}
        self.assertEqual(locks(info(),rows,evidence),[])
        image=side.np.arange(441,dtype=side.np.float32).reshape(21,21)
        seeds=[dict(frame=i,x=200,y=240) for i in range(5)]
        patches={(i,200,240):image*(1 if i<4 else -1) for i in range(5)}
        self.assertEqual(consistent(seeds,patches),seeds[:4])

    def test_missing_frames_do_not_get_invented(self):
        from champion_video.sleeve import follow_caps
        def frames(path):
            for j in range(180):
                yield j,side.np.full((30,30),100,side.np.uint8)
        def match(seed,seq,info,min_match):
            for j,im in seq:
                yield j,[12.,15.,.91 if abs(j-seed["frame"])<3 else .1]
        anchors=[dict(frame=n,x=12,y=15,r=10) for n in (30,110)]
        trace=follow_caps(None,info(),anchors,frames,match,lambda n:None)
        self.assertEqual(sorted(map(int,trace)),[*range(28,33),*range(108,113)])

    def test_only_whole_scene_bobbing_blocks_counting(self):
        np=side.np
        original=np.random.default_rng(8).integers(0,235,(160,120),dtype=np.uint8)
        for ncols in (0,60,120):
            frames=[]
            motion=auto.SceneMotion()
            for j,y in enumerate([0,9,0,-9,0,9,0,-9,0]):
                frame=original.copy()
                frame[:,:ncols]=np.roll(original[:,:ncols],y,axis=0)
                frames.append((j*6,frame))
                motion.add(frame)
            self.assertEqual(motion.repeated,ncols==120)
        with patch.object(auto,"luma",return_value=frames), patch.object(auto,"circles",return_value=[]):
            with patch.object(auto,"_primary") as primary:
                self.assertIsNone(auto.run(None,info(),"bench"))
                primary.assert_not_called()

    def test_physical_deadlift_requires_independent_circles(self):
        tr=dict(points=[[128,310,.95]]*180,segments=[dict(status="review")])
        few=[(0,127,312,20)]*8+[(j,50,319,20) for j in range(0,180,6)]
        self.assertTrue(side.sparse_plate(tr,info(),few))
        timed=dict(target="motion",points=[],anchors=[],segments=tr["segments"])
        with patch.object(side,"plate_band",return_value=few), patch.object(side,"recover_plate",return_value=tr):
            with patch("champion_video.sleeve.recover_motion",return_value=timed):
                self.assertIs(side.recover(None,info(),"deadlift",few,tr,lambda n:None),timed)

    def test_occasional_circles_at_the_elbow_do_not_enable_speed(self):
        tr=dict(points=[[128,310,.95]]*180,segments=[dict(status="review")])
        hits=[(j,128,310,32) for j in range(0,180,30)]
        timed=dict(target="motion",points=[],anchors=[],segments=tr["segments"])
        for lift in ("bench","squat"):
            with patch("champion_video.sleeve.recover_motion",return_value=timed):
                self.assertIs(side.recover(None,info(),lift,hits,tr,lambda n:None),timed)

class LongBenchTests(unittest.TestCase):
    @staticmethod
    def series():
        np=side.np
        frames=np.arange(180)
        flow=np.zeros((179,3))
        thumbs=np.zeros((180,54,48),np.uint8)
        thumbs[:,9:19,19:29]=170
        bursts=[]
        rows=[]
        for push in range(10,170,25):
            top=push+10
            flow[push-7:push,0]=.013
            flow[push:top,1]=.01
            bursts.append((push,top,.10))
            thumbs[push-1:push+2]=0
            thumbs[push-1:push+2,22:32,19:29]=170
            rows.append(dict(start=push-7,bottom=push,push=push,top=top,status="review"))
        return frames,thumbs,flow,info(),bursts,rows

    def test_short_press_only_recovers_with_both_endpoints(self):
        from champion_video.sleeve import bench_cycles
        args=self.series()
        row=args[-1][-1]
        row["status"]="short"
        self.assertEqual(bench_cycles(*args)[-1]["status"],"review")
        self.assertEqual(row["status"],"short")
        args[1][row["top"]]=args[1][row["push"]]
        self.assertEqual(bench_cycles(*args)[-1]["status"],"short")
        args[1][row["top"]]=args[1][0]
        args[1][row["push"]]=args[1][0]
        self.assertEqual(bench_cycles(*args)[-1]["status"],"short")

    def test_recover_inside_the_set_only_with_motion_and_a_return(self):
        from champion_video.sleeve import bench_cycles
        args=self.series()
        drop=args[-1].pop(2)
        args[-2][2]=(drop["push"]+3,drop["top"],.035)
        found=bench_cycles(*args)
        self.assertEqual(len(found),7)
        self.assertAlmostEqual(found[2]["push"],drop["push"],delta=1)
        self.assertTrue(all(r["top"]<=n["start"] for r,n in zip(found,found[1:])))
        args[2][drop["start"]:drop["push"]]=0
        self.assertEqual(bench_cycles(*args),args[-1])
        args[-2].pop(2)
        self.assertEqual(bench_cycles(*args),args[-1])

    def test_unrack_and_partial_lift_are_not_promoted(self):
        from champion_video.sleeve import bench_cycles
        args=self.series()
        args[-1].pop(0)
        args[-2][0]=(10,20,.04)
        self.assertEqual(bench_cycles(*args),args[-1])
        args[-1][-1]["status"]="short"
        args[2][150:160,0]=0
        self.assertEqual(bench_cycles(*args)[-1]["status"],"short")

    def test_recentre_uniform_round_cap_and_reject_plain_or_clipped(self):
        from champion_video.sleeve import center_cap
        np=side.np
        image=np.full((80,80),172,np.uint8)
        seed={"r":16}
        self.assertIsNone(center_cap(image,[40,40],seed))
        side.cv2.circle(image,(40,40),10,35,-1)
        x,y=center_cap(image,[42,39],seed)
        self.assertAlmostEqual(x,40,delta=1.5)
        self.assertAlmostEqual(y,40,delta=1.5)
        self.assertIsNone(center_cap(image,[2,40],seed))

    def test_prior_bench_cache_recomputed_and_other_lifts_preserved(self):
        with tempfile.TemporaryDirectory() as root:
            for lift in ("bench","squat","deadlift"):
                row=dict(sha=info()["sha"],lift=lift,algorithm="sbd-1.3",segments=[{}])
                save_json(Path(root)/"auto.json",row)
                self.assertEqual(auto.cached(Path(root),info(),lift),None if lift=="bench" else row)

    def test_web_entrypoint_and_javascript_dependencies_are_served(self):
        import re
        from champion_video.server import STATIC
        todo=["app.js"]
        seen=set()
        while todo:
            name=todo.pop()
            if name in seen:
                continue
            seen.add(name)
            self.assertEqual(STATIC.get("/"+name),(name,"text/javascript"))
            source=(Path(auto.__file__).parent/"web"/name).read_text("utf8")
            todo.extend(re.findall(r'''(?:from\s*|import\s*\(?\s*)['"]\./([a-z0-9.-]+\.js)['"]''',source))
        self.assertIn("bench-review.js",seen)
