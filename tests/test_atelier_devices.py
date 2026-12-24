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

from champion_video import snapshots, trackers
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


if __name__ == "__main__":
    unittest.main()
