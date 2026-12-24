// SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
// SPDX-License-Identifier: GPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {assess,coverage,framingPanel} from '../champion_video/web/referee.js';
import {exposure} from '../champion_video/web/auto-pose.js';
import {setLanguage} from '../champion_video/web/language.js';
function sample(lift='squat',fps=30){
 const pts=Array.from({length:fps*10},(_,i)=>i/fps),r={start:30,bottom:60,push:63,top:90,status:'complete',events:{}};
 return {id:'A',index:0,info:{sha:'a'.repeat(64),w:1280,h:720,pts,frames:pts.length,fps},meta:{id:'local',occasion:'training'},
  state:{segments:[r],lift,marks:[],points:pts.map(()=>[300,200,.98])},ipfPose:{rows:{},blocked:{}}};
}
test('V5 · distinguish clipping, multiple people and unstable projections',()=>{
 assert.equal(exposure([10,10,10,255]),'dark');assert.equal(exposure([250,250,250,255]),'bright');
 assert.equal(exposure([60,60,60,255]),null);
 const p=sample(),r=p.state.segments[0];
 for(const f of [58,60,62]){
  const row=Array(14).fill(null);row[3]=[330,250,.96];row[4]=[430,310,.97];p.ipfPose.rows[f]=row;
 }
 assert.deepEqual(coverage(p,r)[1].sides,[3,0]);assert.equal(assess(p,r).status,'red');
 p.ipfPose.blocked[61]='multiple';
 assert.equal(coverage(p,r)[1].reason,'multiple');assert.equal(assess(p,r).status,'neutral');
 p.ipfPose={rows:{},blocked:{60:'dark'}};
 assert.match(framingPanel(p,r),/Trop sombre/);
 try{setLanguage('en');assert.match(framingPanel(p,r),/Too dark/)}finally{setLanguage('fr')}
});
test('V5 · no fabricated scores on an excluded attempt or missing pose model',()=>{
 const p=sample('deadlift'),r=p.state.segments[0];assert.equal(coverage(p,r).length,2);
 r.status='partial';assert.equal(framingPanel(p,r),'');r.status='complete';p.ipfPose=null;
 assert.deepEqual(coverage(p,r),[]);
});

import {suggestedCues,soundPanel} from '../champion_video/web/cues.js';
test('V6 · use timestamps only as proposals and honour existing commands',()=>{
 const p=sample('bench'),r=p.state.segments[0],before=JSON.stringify(p.state);
 p.sound={status:'ok',candidates:[[.9,.2,13],[2,.3,17],[3.3,.2,10]]};
 assert.deepEqual(suggestedCues(p,r).map(c=>c.frame),[27,60,99]);
 assert.match(soundPanel(p,r),/Confirmer/);assert.equal(JSON.stringify(p.state),before);
 r.events.press=61;assert.equal(suggestedCues(p,r)[1].frame,61);
 assert.equal(suggestedCues(p,r)[1].confirmed,true);
});
test('V6 · competing sounds abstain, no speaker label is trusted',()=>{
 const p=sample('deadlift'),r=p.state.segments[0];
 p.sound={status:'ok',candidates:[[3,.12,12],[3.09,.12,12]]};
 assert.equal(suggestedCues(p,r)[0].frame,null);assert.doesNotMatch(soundPanel(p,r),/accept-cue/);
 p.sound={status:'absent',candidates:[]};assert.match(soundPanel(p,r),/Aucune piste/);
});

import {findInterruptions,logAttempt,attemptText} from '../champion_video/web/attempts.js';
test('V7 · map an excursion beyond normal reps, preserve indices and sensors',()=>{
 for(const lift of ['deadlift','squat','bench']){
  const p=sample(lift);p.state.sensor='chosen';
  const prior=JSON.stringify(p.state.segments);
  for(let i=140;i<=180;i++)p.state.points[i][1]+=(20-Math.abs(i-160))*3*(lift==='deadlift'?-1:1);
  assert.deepEqual(findInterruptions(p),[{frame:160,kind:lift==='deadlift'?'rise':'drop'}]);
  assert(logAttempt(p,160,'noted'));assert(!logAttempt(p,161,'noted'));
  assert.equal(findInterruptions(p).length,0);assert.equal(attemptText(p).length,1);
  assert.equal(JSON.stringify(p.state.segments),prior);assert.equal(p.state.sensor,'chosen');
 }
});
test('V7 · interrupted trace does not create a normal rep',()=>{
 const p=sample('deadlift');p.state.segments=[];
 p.state.points[111]=null;p.state.points[112]=[100,50,.65];
 assert.deepEqual(findInterruptions(p),[]);
 assert(logAttempt(p,111,'ignore'));assert.deepEqual(attemptText(p),[]);
 assert(!logAttempt(p,500,'noted'));assert.equal(p.state.segments.length,0);
});

test('V7 · do not count the bench bar moving back and down into the rack',()=>{
 const p=sample('bench');
 p.state.points[60]=[260,360,.99];p.state.points[63]=[260,360,.99];
 for(let f=147;f<180;f++)p.state.points[f]=[300+(f-147)*2,200+(f-147)*3,.99];
 for(let f=180;f<300;f++)p.state.points[f]=[364,296,.99];
 assert.deepEqual(findInterruptions(p),[]);
});

import {projectFrame,pairOf,linkPair,compareViews} from '../champion_video/web/angles.js';
test('V8 · link distinct files by timestamp at 30/60 fps and detect conflicts',()=>{
 const a=sample(),b=sample('squat',60);a.f=50;b.f=97;
 assert(!linkPair(a,b));b.info.sha='b'.repeat(64);
 assert(linkPair(a,b));const link=pairOf(a,b);
 assert.equal(projectFrame(a,b,link,60).frame,117);
 assert.equal(projectFrame(a,b,link,0).status,'outside');
 assert.equal(projectFrame(b,a,link,117,true).frame,60);
 a.state.segments[0].assess={squat1:{value:'risk'}};
 b.state.segments[0].assess={squat1:{value:'visible'}};
 assert(compareViews(a,b).some(c=>c.key==='squat1'&&c.different));
 b.info.pts.splice(112,12);assert.equal(projectFrame(a,b,link,60).status,'gap');
 b.state.segments[0].push++;assert(!pairOf(a,b));
});
test('V8 · reject off-attempt anchors and mismatched lifts',()=>{
 const a=sample(),b=sample('bench');a.f=b.f=62;b.info.sha='b'.repeat(64);
 assert(!linkPair(a,b));b.state.lift='squat';a.f=270;
 assert(!linkPair(a,b));assert.deepEqual(compareViews(a,b),[]);
});

import {forecast,summarize,blankSheet} from '../champion_video/web/study.js';
test('V9 · blind sheet contains no forecasts, user labels, identifiers or video links',()=>{
 const p=sample(),id='b'.repeat(24);p.state.segments[0].assess={squat1:{value:'risk'}};
 const study={id,lift:'squat',rows:forecast(p),labels:null};
 const paper=blankSheet(study,p.info.pts);
 assert.match(paper,/independent/);assert.doesNotMatch(paper,/codes|\.mp4|risk|neutral|aaaaaaa/);
 assert.deepEqual(summarize(study),[]);
 assert.equal(study.rows[0].codes.squat1,'neutral');
});
test('V9 · count hidden, abstentions, hits and missed risks separately',()=>{
 const study={lift:'squat',rows:['red','check','neutral','clear','clear','neutral'].map(v=>({codes:{squat1:v}})),
  labels:['fault','ok','fault','fault','ok','hidden'].map(v=>({squat1:v}))};
 const m=summarize(study).find(row=>row.key==='squat1');
 assert.deepEqual([m.tp,m.fp,m.fn,m.tn,m.abstain,m.hidden,m.missedOnAbstention],[1,1,1,1,1,1,1]);
 assert.equal(m.coverage,.8);
});

import {practice} from '../champion_video/web/guide.js';
test('V10 · example and live panel use the same rules',()=>{
 for(const lift of ['squat','bench','deadlift']){
  assert.equal(practice(lift,'dip').result.status,lift==='bench'?'check':'red');
  assert.equal(practice(lift,'dip').code,2);
  assert.equal(practice(lift,'lost').result.status,'neutral');
  assert.equal(practice(lift,'smooth').result.status,'neutral');
 }
});
