# SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
# SPDX-License-Identifier: GPL-3.0-only
"""Synthetic fixtures only. No athlete files or network access."""
import io
import json
from pathlib import Path
import tempfile
from threading import RLock
from types import SimpleNamespace
import unittest
from unittest.mock import patch
from zipfile import ZipFile

from champion_video import releases, snapshots, trackers
from champion_video.notebook import Conflict
from champion_video.tracker_table import table


def workbook(external=False):
    raw = io.BytesIO()
    with ZipFile(raw, "w") as x:
        x.writestr("xl/workbook.xml", '<workbook xmlns:r="urn:test"><sheets>'
                  '<sheet name="Intro" r:id="a"/><sheet name="Training" r:id="b"/>'
                  '<sheet name="Private" state="hidden" r:id="b"/></sheets></workbook>')
        mode = "External" if external else "Internal"
        x.writestr("xl/_rels/workbook.xml.rels", '<Relationships>'
                  '<Relationship Id="a" Type="doc/worksheet" Target="worksheets/a.xml"/>'
                  f'<Relationship Id="b" Type="doc/worksheet" TargetMode="{mode}" '
                  'Target="/xl/worksheets/b.xml"/></Relationships>')
        x.writestr("xl/sharedStrings.xml", '<sst><si><t>Rep</t></si></sst>')
        x.writestr("xl/worksheets/a.xml", '<worksheet><sheetData/></worksheet>')
        x.writestr("xl/worksheets/b.xml", '<worksheet><sheetData>'
                  '<row><c r="A1" t="s"><v>0</v></c><c r="C1" t="inlineStr">'
                  '<is><t>Mean velocity (m/s)</t></is></c></row>'
                  '<row><c r="A2"><v>1</v></c><c r="C2"><v>0.42</v></c></row>'
                  '<row><c r="A3"><v>2</v></c><c r="C3"><f>1/3</f><v>0.33</v></c></row>'
                  '</sheetData></worksheet>')
    return raw.getvalue()


class TableTests(unittest.TestCase):
    def test_export_preamble_does_not_pick_the_wrong_delimiter(self):
        content="Coach, session\r\nSet;Rep;MCV;MPV\r\n1;1;0,45;0,50\r\n1;2;0,31;0,40"
        self.assertEqual(table(content.encode("utf8"))["rows"][-1],["1","2","0,31","0,40"])
        content='Report; title\n"Set","Rep","Mean velocity"\n1,1,0.5\n1,2,0.6'
        self.assertEqual(table(content.encode("utf8"))["rows"][-1],["1","2","0.6"])

    def test_decimal_comma_and_encodings(self):
        for encoding in ("utf-8-sig", "utf-16", "cp1252"):
            raw = 'sep=;\r\nSérie;Vitesse moyenne\r\n"A;B";0,41'.encode(encoding)
            self.assertEqual(table(raw)["rows"], [["Série", "Vitesse moyenne"], ["A;B", "0,41"]])
        self.assertEqual(table(b"Rep\tMean\n1\t0.44")["rows"][1], ["1", "0.44"])
        self.assertEqual(table(b'Rep,Mean\n1,"0,44"')["rows"][1], ["1", "0,44"])

    def test_excel_select_sheet_and_no_cached_formulas(self):
        raw = workbook()
        self.assertEqual(table(raw), dict(sheets=["Intro", "Training"], rows=[]))
        self.assertEqual(table(raw, "1")["rows"], [["Rep", "", "Mean velocity (m/s)"],
                         ["1", "", "0.42"], ["2", "", "#N/A"]])
        for data, index in [(raw, 2), (raw, -1), (workbook(True), 1)]:
            with self.assertRaises(ValueError):
                table(data, index)

    def test_size_and_format_guards(self):
        for raw in (b"PK\x00", b"\x00" * 6, b"text;" * 201, b" " * 20, b"X" * 4097,
                    b'col\n"unclosed', b"1\n"*20001, b"A" * (8 * 1024 * 1024+1)):
            with self.assertRaises(ValueError):
                table(raw)


class DeviceTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        root = Path(tmp.name)
        self.key = "1"*24
        self.meta = dict(id=self.key, lift="bench", weight=100, unit="kg", reps=2, sensors=[])
        self.info = dict(sha="a"*64)
        self.srv = SimpleNamespace(private=root, cache=root, root=root, items={self.key:self.meta},
                                   info=lambda key:(self.info, self.meta), lock=RLock())
        self.state = dict(lift="bench", rev=1, sensor="preserved", segments=[
            dict(status="review", push=1, top=3), dict(status="partial", push=4, top=8),
            dict(status="complete", push=10, top=16)])
        self.data = dict(identity=trackers.identity(self.meta, self.info), markers=[[1,3],[10,16]],
                         method="table", source="vitruve", rev=1, linkRev=None,
                         values=[dict(avg=.53, peak=.7, extra="discard"), dict(avg=.41)])
        mock = patch.object(trackers, "load_state", return_value=self.state)
        mock.start()
        self.addCleanup(mock.stop)
        display = patch.object(trackers.validation, "display", side_effect=lambda s,m,**kw:m)
        display.start()
        self.addCleanup(display.stop)

    def select(self, device):
        trackers.configure(self.srv, dict(source=device, previous=trackers.selected(self.srv)))

    def link(self, **kw):
        return trackers.associate(self.srv, self.key, {**self.data, **kw})

    def test_defaults_and_native_isolation(self):
        self.assertEqual(trackers.selected(self.srv), "none")
        self.meta["sensors"] = [dict(id="preserved", number=1, values=[dict(avg=.11), dict(avg=.12)])]
        self.assertEqual(trackers.selected(self.srv), "repone")
        self.select("none")
        self.assertFalse(trackers.present(self.srv,self.meta,"none")["sensors"])
        self.select("vitruve")
        self.link()
        self.select("gymaware")
        self.assertIsNone(trackers.available(self.srv,self.meta,self.info,"gymaware"))
        self.select("repone")
        self.assertEqual(trackers.for_rep(self.srv,self.meta,self.info,self.state,2)[1]["avg"], .12)
        self.select("vitruve")
        self.assertEqual(trackers.for_rep(self.srv,self.meta,self.info,self.state,2)[1]["avg"], .41)
        self.assertIsNone(trackers.for_rep(self.srv,self.meta,self.info,self.state,1)[1])
        self.assertEqual(self.state["sensor"], "preserved")

    def test_revision_movement_and_blinding(self):
        self.select("vitruve")
        self.link()
        for params in (dict(linkRev=1, rev=0),dict(identity=[]),{},dict(linkRev=1, markers=[]),
                       dict(source="other"),dict(linkRev=1, values=[dict(avg=.45)])):
            with self.assertRaises(Conflict):
                self.link(**params)
        self.meta["weight"] = 120
        self.assertTrue(trackers.available(self.srv,self.meta,self.info,"vitruve")["stale"])
        self.meta["weight"] = 100
        self.state["segments"][0]["top"] = 4
        self.assertIsNone(trackers.for_rep(self.srv,self.meta,self.info,self.state,0)[1])
        self.state["segments"][0]["top"] = 3
        for trial in ("sealed", "blind"):
            self.meta["trial"] = trial
            with self.assertRaisesRegex(Conflict,"hiddenTrial"):
                self.link(linkRev=1)
            self.assertIsNone(trackers.available(self.srv,self.meta,self.info,"vitruve"))

    def test_validate_values_and_source(self):
        self.select("vitruve")
        for row in (dict(avg=.6,peak=.3),{},dict(avg=True),dict(avg=float("nan")),
                    dict(avg="0.6"),dict(avg=-.1),dict(peak=11)):
            with self.assertRaises(ValueError):
                self.link(values=[row, row])
        with self.assertRaises(ValueError):
            self.select("../bad")
        with self.assertRaises(Conflict):
            trackers.configure(self.srv, dict(source="none",previous="other"))
        self.meta["reps"] = 5
        with self.assertRaises(Conflict):
            self.link(identity=trackers.identity(self.meta,self.info))

    def test_extra_profiles_are_separate_and_backed_up(self):
        for index, device in enumerate(("flex","enode","gymaware","stance")):
            self.select(device)
            self.assertIsNone(trackers.available(self.srv,self.meta,self.info,device))
            self.link(source=device,values=[dict(avg=.21+index*.1),dict(avg=.22)])
        backup = snapshots.snapshot(self.srv.private)
        with ZipFile(snapshots.folder(self.srv.private) / backup["file"]) as z:
            for device in ("flex","enode","gymaware","stance"):
                self.assertIn("trackers/"+device+"/",str(z.namelist()))

    def test_minimal_storage_and_backup(self):
        self.select("vitruve")
        self.link(unknown="discard")
        path = trackers.path_for(self.srv,self.key,"vitruve")
        saved = json.loads(path.read_text("utf8"))
        self.assertNotIn("discard", str(saved))
        self.assertEqual(saved["values"][1],dict(rep=2,avg=.41,peak=None))
        backup = snapshots.snapshot(self.srv.private)
        self.assertEqual(backup["total"],2)
        with ZipFile(snapshots.folder(self.srv.private) / backup["file"]) as z:
            self.assertIn(path.name, str(z.namelist()))
        self.assertEqual(self.link(linkRev=1)["rev"],2)


class FrontGuideTest(unittest.TestCase):
    def test_distinguish_sleeve_from_rack_and_tilt(self):
        from champion_video.motion import bar_ends, cv2, np
        for end in (164, 183, 212):
            image = np.full((380, 512), 90, np.uint8)
            cv2.line(image, (21, 171), (487, end), 235, 6)
            for x in (84, 427):
                y = round(171+(end-171)*(x-21)/466)
                cv2.rectangle(image, (x-12, y-42), (x+12, y+42), 24, -1)
            left, right = bar_ends(image)
            for target, expected in ((left, 96), (right, 415)):
                self.assertLessEqual(abs(target['x']-expected), 3)
                self.assertLessEqual(abs(target['y']-(171+(end-171)*(expected-21)/466)), 3)
                self.assertEqual(set(target), {'x', 'y'})

    @patch('champion_video.motion.cv2.CascadeClassifier')
    def test_discard_portrait_preserve_separate_rim(self, model):
        from champion_video.motion import outside_portraits, np
        portrait = dict(x=94,y=110,radius=48)
        plate = dict(x=307,y=120,radius=40)
        model.return_value.empty.return_value = False
        model.return_value.detectMultiScale.return_value = [(50,60,95,95)]
        image = np.zeros((256,480),np.uint8)
        self.assertEqual(outside_portraits(image,[portrait,plate]),[plate])
        target = dict(portrait, support=.99)
        self.assertEqual(outside_portraits(image,[target,plate]),[target,plate])

    def test_plate_target_cannot_jump_to_another_plate(self):
        from champion_video.motion import rim_candidates, cv2, np
        image = np.full((480, 640), 16, np.uint8)
        for x in (150, 482):
            cv2.circle(image, (x, 220), 92, 220, -1, cv2.LINE_AA)
            cv2.circle(image, (x, 220), 62, 48, -1, cv2.LINE_AA)
        for x in (150, 482):
            rims = rim_candidates(image, [x+4, 217])
            self.assertTrue(rims and all(abs(r['x']-x)<2 for r in rims))
            self.assertGreater(rims[0]['radius'], 89)
        self.assertEqual(rim_candidates(image, [310,220]), [])
        for target in ([0,480], [640,120], [None,0], [True,2], [], '0,0'):
            with self.assertRaises(ValueError):
                rim_candidates(image, target)

    def test_never_infer_points_from_a_plain_edge(self):
        from champion_video.motion import bar_ends, front_points, np
        image = np.full((380, 512), 20, np.uint8)
        image[:185] = 210
        self.assertEqual(bar_ends(image), [])
        self.assertEqual(bar_ends(image[:80]), [])
        with self.assertRaises(ValueError):
            front_points(None, {'frames': 1}, 1)


class ReleaseCheckTest(unittest.TestCase):
    def setUp(self):
        private = tempfile.TemporaryDirectory()
        self.addCleanup(private.cleanup)
        self.path = Path(private.name)
        major, minor, patch_number = releases.version(releases.VERSION)
        self.next_patch = f"{major}.{minor}.{patch_number + 1}"
        self.next_minor = f"{major}.{minor + 1}.0"

    def check(self, action):
        return releases.check(self.path, action)

    @patch('champion_video.releases.latest')
    def test_explicit_choice_once_per_day(self, fetch):
        fetch.return_value = self.next_patch
        self.assertFalse(self.check('startup')['enabled'])
        self.assertFalse(self.check('status')['available'])
        self.assertEqual(list(self.path.iterdir()), [])
        fetch.assert_not_called()
        with patch('champion_video.releases.time.time', return_value=123456):
            self.assertTrue(self.check('enable')['available'])
            self.assertTrue(self.check('startup')['enabled'])
        with patch('champion_video.releases.time.time', return_value=123456+86399):
            self.check('startup')
            fetch.assert_called_once_with()
        with patch('champion_video.releases.time.time', return_value=123456+86400):
            self.assertTrue(self.check('startup')['available'])
            self.assertEqual(fetch.call_count, 2)
        self.assertFalse(self.check('disable')['enabled'])
        self.assertFalse(self.check('startup')['enabled'])
        self.assertEqual(fetch.call_count, 2)
        with self.assertRaises(ValueError):
            self.check('install')

    @patch('champion_video.releases.latest')
    def test_manual_no_opt_in_offline_and_recovery(self, fetch):
        fetch.side_effect = ["1.0.0", OSError(), releases.VERSION, self.next_minor]
        older = self.check('manual')
        self.assertFalse(older['enabled'] or older['available'])
        offline = self.check('enable')
        self.assertFalse(offline['failed'])
        offline = self.check('manual')
        self.assertTrue(offline['failed'])
        self.assertEqual(self.check('startup')['latest'], '1.0.0')
        same = self.check('manual')
        self.assertFalse(same['failed'] or same['available'])
        self.assertEqual(same["current"], releases.VERSION)
        (self.path / 'release-check.json').write_text('{"enabled":true,"checked":99999999999}', 'utf8')
        self.assertTrue(self.check('startup')['available'])

    @patch("champion_video.releases.latest")
    def test_upgrade_keeps_consent_without_a_false_update(self, fetch):
        fetch.side_effect = ["21.0.0", "1.1.0", self.next_patch]
        path = self.path / "release-check.json"
        path.write_text(json.dumps(dict(enabled=True, latest="21.0.0", checked=123450)), "utf8")
        with patch("champion_video.releases.time.time", return_value=123456):
            status = self.check("status")
            self.assertTrue(status["enabled"])
            self.assertFalse(status["available"])
            self.assertIsNone(status["latest"])
            fetch.assert_not_called()
            self.assertFalse(self.check("startup")["available"])
            self.assertFalse(self.check("manual")["available"])
            self.assertTrue(self.check("manual")["available"])
            self.assertEqual(self.check("startup")["latest"], self.next_patch)
            self.assertEqual(fetch.call_count, 3)

    @patch('champion_video.releases.HTTPSConnection')
    def test_anonymous_fixed_repository_only_stable_release(self, connect):
        from champion_video import releases
        client = connect.return_value
        r = client.getresponse.return_value
        r.status = 200
        ok = dict(tag_name="v21.1.0", draft=False, prerelease=False)
        r.read.return_value = json.dumps(ok).encode()
        self.assertEqual(releases.latest(), "21.1.0")
        connect.assert_called_once_with("api.github.com", timeout=6)
        client.request.assert_called_once_with("GET", "/repos/pierremarcgervais-gif/atelier-video-m1-powerlifting/releases/latest",
            headers={"Accept": "application/vnd.github+json", "User-Agent": "Atelier-Video-M1"})
        for data in [dict(ok, draft=True), dict(ok, prerelease=True), dict(ok, tag_name="v21.1.0-pre"), {}, []]:
            r.read.return_value = json.dumps(data).encode()
            with self.assertRaises(ValueError):
                releases.latest()
        for status in (302, 403, 404):
            r.status = status
            with self.assertRaises(ValueError):
                releases.latest()
        self.assertEqual(client.close.call_count, 9)


if __name__ == "__main__":
    unittest.main()
