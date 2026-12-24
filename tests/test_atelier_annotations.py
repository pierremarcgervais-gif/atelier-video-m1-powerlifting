# SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
# SPDX-License-Identifier: GPL-3.0-only
"""Regression cases for the local 21.0.1 annotation tools."""
import math
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from champion_video import snapshots
from champion_video.motion import cv2, np, safe_pose, drawing_pose, rim_candidates
from champion_video.notebook import add_note, change_note, notes, validate, Conflict


class Rims(unittest.TestCase):
    def test_plain_oval_is_not_a_trackable_disc(self):
        frame = np.full((450,770),220,np.uint8)
        cv2.ellipse(frame,(170,205),(57,82),0,0,360,55,-1,cv2.LINE_AA)
        self.assertEqual(rim_candidates(frame),[])
        cv2.ellipse(frame,(531,201),(105,115),0,0,360,36,-1,cv2.LINE_AA)
        cv2.circle(frame,(531,201),26,192,-1,cv2.LINE_AA)
        first = rim_candidates(frame)[0]
        self.assertAlmostEqual(first["x"],531,delta=3)
        self.assertAlmostEqual(first["radius"],115,delta=3)

    def test_oblique_plate_with_hub(self):
        img = np.full((510,820), 214, np.uint8)
        cv2.ellipse(img,(433,220),(102,133),-7,0,360,32,-1,cv2.LINE_AA)
        cv2.ellipse(img,(433,220),(53,65),-7,0,360,190,-1,cv2.LINE_AA)
        cv2.line(img,(430,220),(610,210),115,18)
        first = rim_candidates(img)[0]
        self.assertFalse(first["inner"])
        self.assertAlmostEqual(first["radius"],133,delta=3)
        self.assertAlmostEqual(first["rx"],102,delta=3)
        self.assertLess(math.hypot(first["x"]-433,first["y"]-220),3)

    def test_outer_edge_and_no_circle(self):
        img = np.zeros((420,660),np.uint8)
        self.assertFalse(rim_candidates(img))
        for r,level in [(99,236),(94,63),(75,219),(40,51)]:
            cv2.circle(img,(315,205),r,level,-1,cv2.LINE_AA)
        choices = rim_candidates(img)
        self.assertAlmostEqual(choices[0]["radius"],100,delta=1)
        self.assertFalse(choices[0]["inner"])
        self.assertTrue(any(c["inner"] for c in choices[1:]))


class Pose(unittest.TestCase):
    def setUp(self):
        self.info = dict(w=500,h=800,sha="1"*64,frames=50)
        self.state = dict(sha=self.info["sha"],rev=0,anchors=[],marks=[],points=[],segments=[],lift="squat")
        self.raw = [[100,110,.98],[120,220,.88],[100,320,.79],[155,350,.99],
                    [240,455,.92],[180,640,.95],None]+[None]*7

    def filtered(self):
        return safe_pose(dict(rows={"10":self.raw},sha=self.info["sha"],step=4),self.info,"squat")

    def test_visibility_and_invalid_torso(self):
        self.assertIsNone(self.filtered()["rows"]["10"][2])
        self.assertIsNotNone(self.raw[2])
        self.raw[0]=[32,390,.99]
        result = self.filtered()
        self.assertEqual(result["reasons"]["10"],"shape")
        self.assertFalse(any(result["rows"]["10"]))

    def test_overrides_are_frame_local_and_never_modify_the_input(self):
        p = self.filtered()
        self.state["poseEdits"]={"11":{"2":[110,280],"3":None}}
        row=drawing_pose(p,self.state,11)
        self.assertIsNone(row[3])
        self.assertEqual(row[2],[110,280])
        self.assertIsNone(drawing_pose(p,self.state,10)[2])
        self.assertIsNotNone(p["rows"]["10"][3])
        self.assertFalse(any(drawing_pose(p,self.state,15)))
        validate(self.state,self.info,dict(sensors=[]))
        for frame,index,pt in [("0","14",[10,20]),("50","4",None),("3","3",[10,900]),
                               ("2","0",[1,2,.94]),("1","5",[float("nan"),20])]:
            with self.assertRaises(ValueError):
                validate(dict(self.state,poseEdits={frame:{index:pt}}),self.info,dict(sensors=[]))


class Notes(unittest.TestCase):
    def setUp(self):
        tmp=TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.private=Path(tmp.name)
        self.info=dict(frames=2,pts=[0,.25],sha="a"*64)
        self.meta=dict(id="b"*24,projectPath="example.mp4",date=None,week=None,sensors=[])
        self.data=dict(frame=1,rev=0,text="First\nSecond",kind="Observation",id="e"*32)
        with patch("champion_video.notebook.load_state",return_value=dict(rev=0,segments=[],lift="squat",marks=[])):
            self.note=add_note(self.data,self.meta,self.info,self.private)
        self.ref={k:self.note[k] for k in ("id","sha","version")}

    def test_edit_preserves_context_and_rejects_stale_updates(self):
        text="Corrigé\n\n# Test <image> & [x]"
        r=change_note(self.private,dict(self.ref,action="edit",text=text,kind="Sensation",frame=0))
        current=r["notes"][0]
        self.assertEqual(current["text"],text)
        self.assertEqual(current["kind"],"Sensation")
        for key in ("created","video","time","id","rev","frame","sha","angles","avg"):
            self.assertEqual(current[key],self.note[key])
        self.assertIn("Corrigé",(self.private/"Carnet.md").read_text("utf8"))
        with self.assertRaises(Conflict):
            change_note(self.private,dict(self.ref,action="trash"))
        with self.assertRaises(ValueError):
            change_note(self.private,dict(self.ref,id="../x",action="edit"))
        self.assertEqual(notes(self.private),r["notes"])

    def test_trash_and_restore_without_video(self):
        backup=snapshots.snapshot(self.private)
        r=change_note(self.private,dict(self.ref,action="trash"))
        self.assertFalse(r["notes"])
        self.assertEqual(r["trash"],[self.note])
        self.assertNotIn("First",(self.private/"Carnet.md").read_text("utf8"))
        with self.assertRaises(Conflict):
            snapshots.inspect(self.private,backup["file"],restore=True)
        self.assertFalse(notes(self.private))
        r=change_note(self.private,dict(self.ref,action="restore"))
        self.assertEqual(r["notes"],[self.note])
        self.assertFalse(r["trash"])


if __name__=="__main__":
    unittest.main()
