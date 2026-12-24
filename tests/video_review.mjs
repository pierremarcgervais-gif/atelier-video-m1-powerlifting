// SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
// SPDX-License-Identifier: GPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import * as studio from '../champion_video/web/review.js';
function mock(){
 const pts=Array.from({length:61},(_,i)=>i/30);
 const points=pts.map((_,i)=>[100+i/4,330-i*3,.93]);
 const segments=[0,30].map(push=>({start:push,bottom:push,push,top:push+30,status:'complete',events:{}}));
 return {info:{pts,h:720,w:1280},state:{points,segments,lift:'squat'},meta:{lift:'squat',sensors:[]}};
}
test('Continuous track, holes, low confidence and jumps',()=>{
 const p=mock(),r=p.state.segments[0];
 assert.equal(studio.inspectTrack(p,r).accepted,31);
 p.state.points[4]=null;p.state.points[6][2]=.12;p.state.points[9][0]=450;
 assert.deepEqual(studio.inspectTrack(p,r).issues.map(o=>o.code),['lost','weak','jump']);
});
test('No comparison on reversed markers, skipped reps or broken time',()=>{
 const p=mock(),r=p.state.segments[0];
 for(const fields of [{top:0},{bottom:-1},{status:'skip'},{push:1.3},{top:60.5}])
  assert.equal(studio.inspectTrack(p,{...r,...fields}).good,false);
 p.info.pts[2]=p.info.pts[1];
 assert.equal(studio.inspectTrack(p,r).issues[0].code,'clock');
});

test('Path is invariant under translation and uniform scaling',()=>{
 const p=mock(),r=p.state.segments[0],a=studio.trace(p,r);
 p.state.points=p.state.points.map(([x,y,c])=>[2*x-50,2*y+10,c]);
 assert.deepEqual(studio.trace(p,r),a);
 assert.deepEqual(a.line[0],[0,0]);assert.equal(a.line.at(-1)[1],100);
 assert.ok(a.drift>0&&a.drift===a.width);
 p.state.points[1]=null;assert.equal(studio.trace(p,r),null);
});
test('Same scale in both axes',()=>{
 const xy=studio.project([{line:[[-210,0],[5,146],[300,-17]]}]);
 assert.ok(Math.abs((xy([10,0])[0]-xy([0,0])[0])-(xy([0,0])[1]-xy([0,10])[1]))<1e-8);
 assert.ok(xy([300,0])[0]<430&&xy([0,146])[1]>0);
});

test('Height quarters interpolate variable time and preserve elapsed time',()=>{
 const p=mock(),r=p.state.segments[0];
 assert.deepEqual(studio.splits(p,r).dt,[.25,.25,.25,.25]);
 p.info.pts=p.info.pts.map(s=>s*s);
 const z=studio.splits(p,r);
 assert.ok(Math.abs(z.dt[0]-(49+64)/1800)<1e-10);
 assert.equal(z.dt.reduce((a,b)=>a+b),1);assert.deepEqual(z.frames,[0,8,15,23,30]);
});
test('Reversal retains first crossing, never interpolates a missing frame',()=>{
 const p=mock(),r=p.state.segments[0];
 p.state.points[9][1]=320;
 assert.equal(studio.splits(p,r).frames[1],8);
 p.state.points[14]=null;assert.equal(studio.splits(p,r),null);
});

test('Only pair explicitly resolved sets. Loss is per source, using the best to date.',()=>{
 const p=mock();
 p.state.scale={mm:450,pts:[[0,0],[0,90]]};
 p.meta.sensors=[{id:'a',values:[{avg:.6},{avg:.3}]},{id:'b',values:[{avg:.3},{avg:.6}]}];
 assert.equal(studio.velocityRows(p)[0].sensor,null);
 p.state.sensor='a';const q=studio.velocityRows(p);
 assert.equal(q[1].sensor.loss,50);assert.equal(q[1].video.loss,0);
 assert.ok(Math.abs(q[0].delta+.15)<1e-8);
 p.state.sensor='b';assert.equal(studio.velocityRows(p)[0].sensor.loss,0);
 for(const trial of ['blind','sealed']){
  p.meta.trial=trial;
  assert.ok(studio.velocityRows(p).every(x=>x.sensor===null&&x.delta===null));
 }
});
test('No false velocity with missing scale or sensor count mismatch',()=>{
 const p=mock();p.meta.sensors=[{id:'a',values:[{avg:.6}]}];
 assert.deepEqual(studio.velocityRows(p)[0],{i:0,video:null,sensor:null,delta:null});
});

test('Cues are explicit, with phase-specific direction and a two-marker margin',()=>{
 const p=mock(),r=p.state.segments[1];p.state.lift='bench';r.start=10;
 assert.ok(studio.signalsFor(p,r).every(x=>x.gap===null));
 r.events={start:4,press:35,rack:59};
 assert.deepEqual(studio.signalsFor(p,r).map(c=>c.status),['after','early','near']);
 p.state.lift='deadlift';r.events.down=50;
 assert.equal(studio.signalsFor(p,r)[0].status,'early');
 p.state.lift='squat';r.events.squat=0;r.events.rack=500;
 assert.deepEqual(studio.signalsFor(p,r).map(c=>c.status),['after','missing']);
});

test('IPF queue prioritizes a marked early start and leaves both reviews untouched',()=>{
 const p=mock();p.state.segments[1].events={squat:42};
 const before=structuredClone(p),q=studio.queue(p);
 assert.equal(q[0].i,1);assert.equal(q[0].level,'red');assert.equal(q[0].rule.code,3);
 assert.ok(q.some(entry=>entry.level==='neutral'));assert.deepEqual(p,before);
 p.state.lift='other';assert.deepEqual(studio.queue(p),[]);
});

test('Frame strip uses actual timestamps and leaves truncated edges empty',()=>{
 const pts=[0,.053,.094,.122,.15,.18,.201,.243,.273,.301,.67];
 assert.deepEqual(studio.neighbors(pts,0,.1),[null,0,2]);
 assert.deepEqual(studio.neighbors(pts,6,.1),[2,6,9]);
 assert.deepEqual(studio.neighbors(pts,9,.16),[4,9,null]);
 assert.deepEqual(studio.neighbors(pts,10,.16),[null,10,null]);
});

test('Share model contains no path, note, load, dates, sensor IDs, video or trial metadata',()=>{
 const p=mock();Object.assign(p.meta,{id:'SECRET',weight:'SECRET',date:'SECRET',trial:'sealed'});
 p.state.notes=['SECRET'];p.video={src:'SECRET'};p.info.pts=p.info.pts.map(t=>t+120);
 const [x,y]=p.state.segments.map((r,i)=>({a:studio.inspectTrack(p,r),r,i}));
 const data=studio.cardData({p,x,y});
 assert.deepEqual(Object.keys(data),['lift','simulation','lines']);
 assert.deepEqual(Object.keys(data.lines[0]),['number','up','line','quarters']);
 assert.ok(!JSON.stringify(data).includes('SECRET'));assert.equal(data.lines[0].up,1);
 assert.deepEqual(Object.values(studio.formats),[[1080,1080],[1080,1350],[1080,1920]]);
});

test('Time cursor picks the nearest real frame and never extends the shorter lift',()=>{
 const p=mock(),r=p.state.segments[1];
 assert.equal(studio.sampleAt(p,r,0),30);
 assert.equal(studio.sampleAt(p,r,.12),34);
 assert.equal(studio.sampleAt(p,r,1),60);
 assert.equal(studio.sampleAt(p,r,1.01),null);
 assert.equal(studio.sampleAt(p,r,-1),null);
});
