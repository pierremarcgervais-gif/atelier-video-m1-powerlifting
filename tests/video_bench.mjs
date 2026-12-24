// SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
// SPDX-License-Identifier: GPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {benchIndex,secondEffort,benchPanel,benchAgreement,benchComparison,pressWindow} from '../champion_video/web/bench-review.js';

const info={pts:Array.from({length:3200},(_,i)=>i/30),h:540};
function series(n){
 const segments=Array.from({length:n},(_,i)=>({start:60*i,push:60*i+16,top:60*i+34,status:'review'}));
 const points=info.pts.map((_,i)=>[0,i%60===16?260:110,.95]);
 return {lift:'bench',segments,points};
}
test('Bench · long-set jumps and short presses stay separate',()=>{
 const state=series(41);
 state.segments[26].status='short';
 const report=benchIndex(state,info);
 assert.equal(report.retained,40);
 assert.deepEqual(report.jumps,[0,4,9,14,19,24,29,34,39,40]);
 assert.deepEqual(report.short,[26]);
 assert.deepEqual(report.gaps,[]);
 assert.equal(benchIndex({...state,lift:'squat'},info),null);
});
test('Bench · a second effort needs a return without a tracking gap',()=>{
 const state=series(5),last=state.segments.at(-1);
 last.status='short';
 const n=last.top;
 [178,184,200,216,216,210,190,173,143,121,110,102,114,146,180].forEach((y,i)=>state.points[n+i][1]=y);
 const orig=JSON.stringify(state);
 assert.deepEqual(secondEffort(state,info,4),{turn:n+3,again:n+11});
 assert.equal(JSON.stringify(state),orig);
 state.points[n+4]=null;
 assert.equal(secondEffort(state,info,4),null);
 state.points[n+4]=[0,260,1];
 assert.equal(secondEffort(state,info,4),null);
});
test('Bench · a long gap can be inspected without inventing a press',()=>{
 const state=series(10);
 state.segments.splice(3,1);
 assert.deepEqual(benchIndex(state,info).gaps,[{i:3,frame:154,seconds:4}]);
 const view=benchPanel({state,info,id:'B',index:0},{btn:(act,name,args)=>args,lang:(f,e)=>e,fmt:String,group:(h,b)=>h+b});
 assert.match(view,/9 \/ 9/);
 assert.match(view,/data-f="154" data-slot="B"/);
 assert.equal(state.segments.length,9);
});
test('Bench · timing-only clips and singles can be reviewed without position data',()=>{
 const state=series(1);
 state.segments[0].status='partial';
 state.points=[];
 assert.equal(secondEffort(state,info,0),null);
 assert.equal(benchIndex(state,info).retained,0);
 assert.equal(benchIndex({...state,segments:[]},info),null);
});

function holdSet(){
 const state=series(2);
 // A 1.5 second hold at 30 fps, then ten frames of descent.
 state.segments[1]={start:79,push:89,top:105,status:'review'};
 for(let k=34;k<=89;k++)state.points[k]=[10,110+Math.max(k-79,0)*15,.95];
 return state;
}
test('Bench · time at the top stops before the next descent, including on short sets',()=>{
 const state=holdSet(),snapshot=JSON.stringify(state);
 const h=benchIndex(state,info).holds;
 assert.equal(h.length,1);
 assert.deepEqual([h[0].i,h[0].first,h[0].end],[1,34,79]);
 assert.ok(Math.abs(h[0].seconds-1.5)<.001);
 const view=benchPanel({state,info,id:'A',index:0},{btn:(act,name,args)=>name+args,lang:f=>f,fmt:String,group:(h,b)=>h+b});
 assert.match(view,/Pauses en haut/);
 assert.match(view,/data-f="79" data-slot="A"/);
 assert.equal(JSON.stringify(state),snapshot);
});
test('Bench · exclude occlusions, dropped timestamps, partial presses, rack motion and short stops',()=>{
 for(const edit of [s=>s.points[66]=null,s=>s.points[35][2]=.5,s=>s.points[54][0]+=66,
   s=>s.segments[1].status='partial',s=>s.points=[],s=>s.points[50][1]+=28]){
  const state=holdSet();edit(state);
  assert.deepEqual(benchIndex(state,info).holds,[]);
 }
 const pts=info.pts.map((t,i)=>i>50?t+.25:t);
 assert.deepEqual(benchIndex(holdSet(),{...info,pts}).holds,[]);
 assert.deepEqual(benchIndex(series(9),info).holds,[]);
});

function benchPair(){
 const state=series(3);
 state.scale={pts:[[0,0],[0,150]],mm:300};
 for(const row of state.segments){
  for(let i=row.push;i<=row.top;i++)state.points[i][1]=260-150*(i-row.push)/18;
 }
 return {state,info,id:'B',meta:{lift:'bench',sensors:[{id:'one',values:[
   {avg:.43,peak:.52},{avg:.56,peak:.72},{avg:.55,peak:null}
 ]}]}};
}
test('Bench · scaled velocity errors and estimates use distinct reference sets',()=>{
 const p=benchPair();
 const estimates=[{avg:.48,peak:.45},null,{avg:.52,peak:.50}];
 const data=benchAgreement(p,estimates);
 assert.equal(data.n,3);
 assert.equal(data.video.avg.n,3);
 assert.ok(Math.abs(data.video.avg.mae-.06)<1e-6);
 assert.ok(Math.abs(data.video.avg.bias+.04/3)<1e-6);
 assert.equal(data.video.peak.n,2);
 assert.equal(data.video.peak.worst.i,1);
 assert.equal(data.assisted.avg.n,2);
 assert.equal(data.assisted.peak.n,1);
 const body=benchComparison(p,estimates,{lang:(f,e)=>e,fmt:String,btn:(a,l,t)=>l+t});
 assert.match(body,/Scaled video/);
 assert.match(body,/RepOne-assisted estimate/);
 assert.match(body,/data-i="1" data-slot="B"/);
 delete p.state.scale;
 assert.equal(benchAgreement(p,estimates).video.avg,null);
});
test('Bench · no mismatched counts, weak tracks, ambiguous sets or concealed reference data',()=>{
 const p=benchPair();
 p.state.points[17][2]=.45;
 p.state.points[80]=null;
 assert.equal(benchAgreement(p,[]).video.avg.n,1);
 p.state.segments[1].status='short';
 assert.equal(benchAgreement(p,[]),null);
 p.state.segments[1].status='review';
 p.meta.sensors.push({...p.meta.sensors[0],id:'two'});
 assert.equal(benchAgreement(p,[]),null);
 p.state.sensor='one';
 assert.equal(benchAgreement(p,[]).n,3);
 for(const trial of ['blind','sealed']){
  p.meta.trial=trial;
  assert.equal(benchAgreement(p,[]),null);
 }
});

const ui={lang:(fr,en)=>en,fmt:n=>n.toFixed(3),btn:(a,l,t)=>l+' '+t};
test('Bench · press window follows the selected rep without changing its timing',()=>{
 const p={...benchPair(),index:1};
 const before=JSON.stringify(p);
 const html=pressWindow(p,ui);
 assert.match(html,/Press R2 · 0.600 s/);
 assert.match(html,/Start · 2.533 s data-f="76" data-slot="B"/);
 assert.match(html,/End · 3.133 s data-f="94" data-slot="B"/);
 assert.equal(JSON.stringify(p),before);
 p.state.points[83]=null;
 assert.equal(pressWindow(p,ui),'');
 p.state.points[83]=[0,201,.41];
 assert.equal(pressWindow(p,ui),'');
 for(const trial of ['blind','sealed']){
  const q=benchPair();q.meta.trial=trial;
  assert.equal(pressWindow({...q,index:1},ui),'');
  assert.equal(benchComparison(q,[],ui),'');
 }
});
test('Bench · durations have no scale requirement and use only reliable matched presses',()=>{
 const p=benchPair();
 delete p.state.scale;
 const values=p.meta.sensors[0].values;
 values[0].duration=.5;values[1].duration=.75;values[2].duration=0;
 const t=benchAgreement(p,[]).timing;
 assert.equal(t.n,2);
 assert.equal(t.worst.i,1);
 assert.ok(Math.abs(t.mae-.125)<1e-7);
 const html=benchComparison(p,[],ui);
 assert.match(html,/Press duration · 125 ms/);
 assert.match(html,/R2 · -150 ms data-i="1" data-slot="B"/);
 p.state.points[84]=null;
 assert.equal(benchAgreement(p,[]).timing.n,1);
 assert.match(benchComparison(p,[],ui),/R1 · \+100 ms/);
 p.state.points[21][2]=.5;
 assert.equal(benchAgreement(p,[]).timing,null);
});
