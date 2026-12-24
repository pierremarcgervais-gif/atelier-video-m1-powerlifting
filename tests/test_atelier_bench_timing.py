# SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
# SPDX-License-Identifier: GPL-3.0-only
"""Check the endpoints separately. A correct count alone is insufficient."""
from copy import deepcopy
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from champion_video import automatic, motion
from champion_video.bench_timing import refine_presses
from champion_video.media import save_json
from champion_video.notebook import load_state


def held_press(fps=60):
    # A calm bottom, uniform rise, then four seconds at arm's length.
    n = fps * 7
    y = [120 + 150 * max(0, min(1, (i/fps-.1)/.7, (1.7-i/fps)/.7)) for i in range(n)]
    info = dict(pts=[i/fps for i in range(n)], h=540, w=960, frames=n, fps=fps, sha="1"*64)
    row = dict(start=0, bottom=round(.8*fps), push=round(.95*fps), top=round(1.8*fps), status="review")
    return [[210, v, .97] for v in y], info, [row]


class PressTimingTests(unittest.TestCase):
    def test_start_end_and_hold_at_multiple_rates(self):
        for fps in (24, 30, 60, 120):
            points, info, rows = held_press(fps)
            before = deepcopy((points, rows))
            r = refine_presses(points, info, rows)[0]
            self.assertEqual(r["push"], fps)
            self.assertLessEqual(abs(r["top"] - 1.7*fps), 1)
            self.assertEqual((points, rows), before)
            self.assertEqual(r["bottom"], rows[0]["bottom"])

    def test_uneven_timestamps_and_late_rack_movement(self):
        points, info, rows = held_press()
        for i in range(1, len(points)):
            info["pts"][i] += .004 if i%2 else -.004
            if i >= 156:
                points[i][1] -= 10
                points[i][0] -= 22
        r = refine_presses(points, info, rows)[0]
        self.assertEqual((r["push"],r["top"]), (60,102))

    def test_slow_start_is_vertical_and_continuous(self):
        points, info, rows = held_press()
        rows[0].update(push=60)
        for j in range(50,61):
            points[j][1] += (60-j)*.26
        r = refine_presses(points, info, rows)[0]
        self.assertLess(r["push"], 58)
        self.assertGreaterEqual(r["push"], 51)
        for axis in (0,1):
            changed = deepcopy(points)
            changed[55][axis] += 4
            self.assertEqual(refine_presses(changed, info, rows)[0]["push"], 60)

    def test_do_not_stop_at_sticking_point(self):
        points, info, rows = held_press()
        # Reach the sticking region without a discontinuous jump in the track.
        for j in range(60,93):
            points[j][1] = 270 - (j-60)*144/33
        for j in range(93,109):
            points[j][1] = 126 if j <= 100 else max(120,126-(j-100))
        rows[0]["top"] = 102
        self.assertEqual(refine_presses(points, info, rows)[0]["top"],106)

    def test_gaps_weak_points_roll_and_manual_decisions(self):
        for bad in (None, [200,170,.51], [210,12,1]):
            points, info, rows = held_press()
            points[82] = bad
            self.assertEqual(refine_presses(points, info, rows), rows)
        points, info, rows = held_press()
        for flag in (dict(status="short"),dict(status="complete"),dict(status="skip"),
                     dict(edited=True),dict(events={"press":61}),dict(assess={"top":True})):
            protected = [dict(rows[0],**flag)]
            self.assertEqual(refine_presses(points, info, protected), protected)
        info["pts"][83] += .14
        self.assertEqual(refine_presses(points,info,rows), rows)
        self.assertEqual(refine_presses([],info,rows), rows)

    def test_long_set_does_not_mix_neighbours(self):
        pts, _, rows = held_press(30)
        n = len(pts)
        matches = [dict(r,**{k:r[k]+j*n for k in ("start","bottom","push","top")})
                   for j in range(40) for r in rows]
        info = dict(pts=[j/30 for j in range(n*40)],h=540)
        refined = refine_presses(pts*40,info,matches)
        self.assertEqual([(r["push"],r["top"]) for r in refined],
                         [(j*n+30,j*n+51) for j in range(40)])

    def test_old_cache_corrected_once_in_memory_and_saved_review_wins(self):
        points, info, rows = held_press()
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)/"a"
            folder.mkdir()
            doc = dict(points=points, sha=info["sha"], lift="bench", segments=rows, algorithm="sbd-1.5")
            path = folder/"auto.json"
            for version in ("sbd-1.1", "sbd-1.5"):
                save_json(path,dict(doc, algorithm=version))
                original = path.read_bytes()
                r = automatic.cached(folder,info,"bench")["segments"][0]
                self.assertEqual((r["push"],r["top"]), (60,102))
                self.assertEqual(path.read_bytes(), original)
            save_json(path,dict(doc,algorithm=automatic.ALGORITHM))
            self.assertEqual(automatic.cached(folder,info,"bench")["segments"],rows)
            save_json(Path(tmp)/"analyses"/(info["sha"]+".json"),
                      dict(doc, rev=4, anchors=[], marks=[], sensor=None))
            state = load_state(dict(id="a",lift="bench",sensors=[]), info, Path(tmp), Path(tmp))
            self.assertEqual(state["segments"],rows)

    def test_no_refinement_on_other_lifts_or_between_tracker_candidates(self):
        points, info, rows = held_press()
        with patch.object(motion, "candidate_segments",return_value=rows):
            for lift in ("squat","deadlift","other"):
                self.assertEqual(motion.segment(points,info,lift),rows)
            self.assertEqual(motion.segment(points,info,"bench")[0]["top"],102)
        with patch.object(automatic, "_primary",return_value=dict(points=points,segments=rows)), \
                patch("champion_video.profile_search.recover", side_effect=lambda *a:a[4]), \
                patch("champion_video.profile_search.bench_track", side_effect=lambda *a:a[3]), \
                patch.object(automatic, "refine_presses", wraps=refine_presses) as refine:
            self.assertEqual(automatic.run(None,info,"bench",hits=[])["segments"][0]["push"],60)
            refine.assert_called_once()
