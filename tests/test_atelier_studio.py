# SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
# SPDX-License-Identifier: GPL-3.0-only
import unittest
from unittest.mock import patch
from types import SimpleNamespace

from champion_video.listening import analyze, events


class ListeningTests(unittest.TestCase):
    def test_missing_track(self):
        with patch("champion_video.listening.av.open") as op:
            op.return_value.__enter__.return_value.streams = SimpleNamespace(audio=[])
            self.assertEqual(analyze("unused")["status"], "absent")

    def test_silence_noise_and_onset_clock(self):
        # Features only, no audio generation.
        self.assertEqual(events([(i*.02, -119, 0) for i in range(160)]), [])
        self.assertEqual(events([(i*.02, -25, .8) for i in range(160)]), [])
        def rows(on, share):
            return [(i*.02, -22 if on<=i<on+9 else -59, share) for i in range(180)]
        self.assertEqual(events(rows(45,.2)), [])
        self.assertEqual(events(rows(45,.7))[0][0],.9)
        self.assertEqual(events(rows(63,.7))[0][0],1.26)

from champion_video.ipf_study import accept
from champion_video.notebook import Conflict


class IndependentReview(unittest.TestCase):
    def test_no_overwrite_or_foreign_answers(self):
        record = dict(id="x", rows=[dict(codes={"bench1":"red"})])
        form = dict(id="x",count=1,independent=True,labels=[{"bench1":"fault"}])
        for bad in [dict(id="y"),dict(independent=False),dict(count=-1),dict(labels=[{}]),dict(labels=[{"bench1":"fake"}])]:
            with self.assertRaises(ValueError):
                accept(record, dict(form, **bad))
        complete = accept(record, form)
        self.assertNotIn("labels", record)
        with self.assertRaises(Conflict):
            accept(complete, form)
