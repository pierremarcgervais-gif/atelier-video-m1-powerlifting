// SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
// SPDX-License-Identifier: GPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {labelPosition, patchRadius, losesTrack, diameterPoints, fitsImage, markText, poseReview, poseReport} from '../champion_video/web/annotations.js';
import {setLanguage} from '../champion_video/web/language.js';
import {dist} from '../champion_video/web/metrics.js';

test('Use the major axis of the selected ellipse, including its tilt',()=>{
 for(const tilt of [0,25,-80]){
  const r={x:143,y:200,rx:81,radius:100,tilt};
  assert.ok(fitsImage(r,{w:340,h:400}));
  assert.ok(!fitsImage({...r,x:36},{w:340,h:400}));
  assert.ok(Math.abs(dist(...diameterPoints(r))-200)<1e-8);
 }
});
test('Line and projected offset use only the explicit scale of that pane',()=>{
 const mark={type:'line',pts:[[10,24],[10,344]]};
 const s={scale:{mm:450,pts:[[61,10],[61,210]]}};
 setLanguage('fr');
 assert.equal(markText(mark,{}),'320,0 px');
 assert.equal(markText(mark,s),'72,0 cm');
 assert.match(markText({...mark,type:'depth'},s),/^72,0 cm/);
 assert.match(markText({...mark,type:'elbow'},{}),/^320,0 px/);
 s.scale={mm:720,pts:[[8,20],[8,340]]};
 assert.equal(markText(mark,s),'72,0 cm');
 setLanguage('en');
 assert.equal(markText(mark,s),'72.0 cm');
 setLanguage('fr');
});
test('Show minimum automatic visibility for each angle and distinguish mixed estimates',()=>{
 const row=[[10,20,.98],null,null,[10,90,.86],[80,90,.83],null,null,...Array(7).fill(null)];
 const p={state:{lift:'squat'},f:1,info:{pts:[0,.2,.4]},pose:{lift:'squat',step:4,rows:{2:row}}};
 assert.match(poseReport(p,true),/83\/100/);
 assert.match(poseReport(p,true),/Image analysée/);
 assert.match(poseReport(p,true),/90°/);
 p.state.poseEdits={1:{4:[60,95]}};
 assert.match(poseReport(p,true),/Mixte · 86\/100/);
 assert.deepEqual(poseReview(p,2).row,row);
 p.state.poseEdits[1][3]=null;
 assert.doesNotMatch(poseReport(p,true),/\d°/);
 assert.deepEqual(p.pose.rows[2][3],[10,90,.86]);
});
test('Manual points are local to one frame even without an automatic pose',()=>{
 const p={f:3,info:{},state:{poseEdits:{3:{0:[0,0],1:[0,20],2:[20,20]}}}};
 assert.match(poseReport(p,true),/90°/);
 assert.match(poseReport(p,true),/Manuel/);
 assert.equal(poseReview(p,4).count,0);
 assert.doesNotMatch(poseReport(p,false),/90°/);
});

test('Follow an oblique plate using the visible hub region and flag major coverage losses',()=>{
 assert.equal(patchRadius({radius:137.5,rx:113.8}),57);
 assert.equal(patchRadius({radius:100}),50);
 assert.equal(patchRadius({radius:250}),60);
 const old={points:Array(20).fill([10,20,.82]),segments:[{}]};
 assert.equal(losesTrack(old,old),false);
 assert.equal(losesTrack(old,{...old,points:[...old.points.slice(0,10),...Array(10).fill(null)]}),true);
 assert.equal(losesTrack(old,{...old,segments:[]}),true);
 assert.equal(losesTrack({segments:[],points:[]},old),false);
});

test('Parallel lines keep the mm calibration and measured length visible together',()=>{
 for(const [x,y] of [[320,510],[8,4],[1060,715]]){
  const a=labelPosition(x,y,110,1.6,1080,720,[]);
  const b=labelPosition(x-15,y,125,1.6,1080,720,[a]);
  assert.ok(b.x>=0&&b.x+b.width<=1080&&b.y>=11*1.6&&b.y<=720-11*1.6);
  assert.ok(Math.abs(a.y-b.y)>=24*1.6||a.x+a.width<=b.x||b.x+b.width<=a.x);
 }
});
