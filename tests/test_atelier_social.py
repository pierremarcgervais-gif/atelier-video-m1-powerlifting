# SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
# SPDX-License-Identifier: GPL-3.0-only
"""Exercise the actual social layouts with synthetic, silent frames only."""
import base64
from pathlib import Path
import subprocess
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import MagicMock, patch

from champion_video import render
from champion_video.media import decoder, frame_times
from champion_video.notebook import Conflict
import av
import cv2
import numpy as np


class SocialTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        tmp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(tmp.cleanup)
        cache = Path(tmp.name)
        key = cls.key = 'b'*24
        (cache/key).mkdir()
        path = cache/key/'video.mp4'
        image = np.zeros((180,320,3),np.uint8)
        image[:,:100,2] = 250
        image[:,100:220,1] = 250
        image[:,220:,0] = 250
        # Six frames with known colour blocks, alternating luminance.
        raw = b''.join((image if i%2 else image//2).tobytes() for i in range(6))
        subprocess.run([decoder(),'-nostdin','-loglevel','error','-f','rawvideo',
                        '-pix_fmt','bgr24','-s','320x180','-r','30','-i','pipe:0',
                        '-an','-c:v','libx264','-pix_fmt','yuv420p',
                        '-metadata','title=private-example','-threads','2',str(path)],
                       input=raw,check=True,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
        pts, width, height, _, _ = frame_times(path)
        info = dict(pts=pts, w=width, h=height, fps=30, frames=len(pts), sha='1'*64)
        meta = dict(id=key,lift='squat',weight=120,unit='kg',sensors=[])
        cls.server = SimpleNamespace(cache=cache,private=cache/'private',info=lambda _: (info,meta))
        spec = dict(id=key,rev=0,index=0,offset=0)
        cls.base = dict(views=[spec],start=0,end=.1,rate=1,single=False,trail=True,pose=False)

    def options(self, **options):
        return {**self.base,**options}

    def preview(self, **options):
        return render.preview(self.server,self.key,self.options(**options))

    @staticmethod
    def jpeg(pic):
        b = np.frombuffer(base64.b64decode(pic['jpeg']),np.uint8)
        return cv2.imdecode(b,cv2.IMREAD_COLOR)

    def test_original_and_compact(self):
        self.assertEqual(self.preview()['size'],(1906,1126))
        self.assertEqual(self.preview(format='compact')['size'][0],720)
        self.assertEqual(self.preview(rate=.5)['count'],6)

    def test_full_frame_padding_and_crop_direction(self):
        pic = self.preview(format='reel',header=False)
        self.assertIsNone(pic['axis'])
        frame = self.jpeg(pic)
        y = frame.shape[0]//2
        self.assertLess(frame[5].max(),35)
        self.assertEqual(frame[y,10].argmax(),2)
        self.assertEqual(frame[y,-10].argmax(),0)
        for position,channel in [(0,2),(50,1),(100,0)]:
            pic = self.preview(format='reel',framing='crop',position=position,header=False)
            self.assertEqual(pic['axis'],'x')
            crop = self.jpeg(pic)
            self.assertEqual(crop[y,crop.shape[1]//2].argmax(),channel)
        self.assertEqual(render.source_crop(180,320,160,90,100),(0,219,180,101))

    def test_stacked_clip_keeps_offsets(self):
        a = self.base['views'][0]
        pic = self.preview(format='reel',framing='stack',header=False,
                           views=[a,dict(a,offset=-.12),a])
        frame = self.jpeg(pic)
        self.assertGreater(frame[120,202,1],100)
        self.assertLess(frame[360].max(),35)
        self.assertGreater(frame[600,202,1],100)

    def test_variable_frame_rate_seek_matches_sequential_decode(self):
        # Midway through this proxy the frame interval doubles. Nominal FPS
        # cannot identify the image at a requested timestamp.
        key = 'c'*24
        path = self.server.cache/key/'video.mp4'
        path.parent.mkdir()
        raw = b''.join(bytes([230 if i%2 else 25])*(96*64*3) for i in range(60))
        subprocess.run([decoder(),'-nostdin','-loglevel','error','-f','rawvideo',
                        '-pix_fmt','bgr24','-s','96x64','-r','60','-i','pipe:0',
                        '-vf','setpts=N+max(0\\,N-30)','-fps_mode','passthrough',
                        '-an','-c:v','libx264','-g','10','-pix_fmt','yuv420p',
                        '-threads','2',str(path)],input=raw,check=True,
                       creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
        pts, w, h, _, _ = frame_times(path)
        pts = [round(t,6) for t in pts]
        self.assertGreater(pts[41]-pts[40],1.9*(pts[11]-pts[10]))
        with av.open(str(path)) as src:
            ref = [f.to_ndarray(format='bgr24') for f in src.decode(video=0)]
        info = dict(pts=pts,w=w,h=h,fps=40,frames=len(pts),sha='2'*64)
        meta = dict(id=key,lift='bench',weight=120,unit='kg',sensors=[])
        server = SimpleNamespace(cache=self.server.cache,private=self.server.private,
                                 info=lambda _: (info,meta))
        opts = self.options(start=pts[41]+.001,end=pts[44],format='compact',header=False,
                            views=[dict(id=key,rev=0,index=0,offset=0)])
        out = render.render(server,key,opts,lambda _:None)
        with av.open(str(server.cache/'exports'/out['file'])) as src:
            exported = [f.to_ndarray(format='bgr24') for f in src.decode(video=0)]
        self.assertEqual(len(exported),3)
        for i,frame in enumerate(exported):
            still = self.jpeg(render.preview(server,key,dict(opts,previewIndex=i)))
            for image in [frame,still]:
                self.assertAlmostEqual(image.mean(),ref[41+i].mean(),delta=5)

    def test_seek_past_target_falls_back_to_sequential(self):
        path = self.server.cache/self.key/'video.mp4'
        pts = self.server.info(self.key)[0]['pts']
        with av.open(str(path)) as src:
            ref = list(src.decode(video=0))
        late = MagicMock()
        late.__enter__.return_value = late
        late.streams.video[0].time_base = ref[0].time_base
        late.decode.return_value = iter(ref[4:])
        with patch.object(render.av,'open',side_effect=[late,av.open(str(path))]):
            actual = list(render._export_frames(path,pts,2,4))
        self.assertEqual([n for n,_ in actual],[2,3,4])
        for k,image in actual:
            np.testing.assert_array_equal(image,ref[k].to_ndarray(format='bgr24'))

    def test_reject_invalid_framing_or_stale_review(self):
        for opts in [dict(format='invalid'),dict(framing='crop'),dict(format='portrait',framing='stack'),
                     dict(position=-1),dict(position=101),dict(position=True),dict(previewIndex=3),
                     dict(format='reel',framing='crop',views=self.base['views']*2),
                     dict(header='false'),dict(annotations=0)]:
            with self.subTest(opts=opts),self.assertRaises(ValueError):
                self.preview(**opts)
        with self.assertRaises(Conflict):
            self.preview(views=[dict(self.base['views'][0],rev=1)])

    def test_export_matches_preview_and_strips_metadata(self):
        for fmt, size in [('square',(1080,1080)),('portrait',(1080,1350)),
                          ('reel',(1080,1920)),('wide',(1920,1080))]:
            opts = self.options(format=fmt,framing='crop',position=73,header=False,annotations=False)
            with self.subTest(fmt=fmt):
                pic = self.preview(**opts,previewIndex=1)
                out = render.render(self.server,self.key,opts,lambda _:None)
                path = self.server.cache/'exports'/out['file']
                pts,w,h,_,sound = frame_times(path)
                self.assertEqual((w,h),size)
                self.assertEqual(len(pts),3)
                self.assertFalse(sound)
                self.assertAlmostEqual(out['duration'],.1)
                self.assertNotIn(b'private-example',path.read_bytes())
                with av.open(str(path)) as stream:
                    decoded = list(stream.decode(video=0))[1].to_ndarray(format='bgr24')
                still = self.jpeg(pic)
                crop = cv2.resize(decoded,(still.shape[1],still.shape[0]),interpolation=cv2.INTER_AREA)
                self.assertLess(cv2.absdiff(still,crop).mean(),5)
        self.assertFalse(list((self.server.cache/'exports').glob('*.partial.mp4')))


if __name__ == '__main__':
    unittest.main()
