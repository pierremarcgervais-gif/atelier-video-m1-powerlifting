// SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
// SPDX-License-Identifier: GPL-3.0-only
import {frameSensitivity} from '../champion_video/web/reliability.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {collision,manualRep,missingReps,velocityEstimate,profileEstimate,referenceEstimate,angle,vertical,bodyAngles,frameAt,seekTime,speed,summary,sensorRep,sensorSet,comparisonSuggestions} from '../champion_video/web/metrics.js';

test('Angles projetés et points masqués',()=>{
 assert.equal(angle([0,0],[0,20],[30,20]),90);
 assert.equal(angle([0,0],[0,5],[0,8]),180);
 assert.equal(vertical([0,0],[5,5]),45);
 assert.equal(angle([0,0],[0,0],[20,10]),null);
 assert.equal(bodyAngles([]).Hanche,null);
});
const pts=[0,.015,.034,.052,.072,.091,.107,.124,.140,.165];
const points=pts.map(t=>[20,480-400*t,.86]);
const r={start:0,bottom:1,push:2,top:9,status:'review'};
test('Temps irréguliers et repérage image par image',()=>{
 pts.forEach((t,f)=>assert.equal(frameAt(pts,seekTime(pts,f)),f));
 assert.ok(Math.abs(speed(points,pts,4)-400)<.001);
});
test('Échelle explicite, montée et interruption du suivi',()=>{
 const info={pts,h:720};
 const raw=summary({points},info,r);
 assert.equal(raw.metric,null);
 assert.ok(Math.abs(raw.avg-400)<.001);
 const val=summary({points,scale:{mm:450,pts:[[0,0],[0,300]]}},info,r);
 assert.ok(Math.abs(val.metric*val.avg-.60)<1e-8);
 const lost=structuredClone(points);lost[5]=null;
 assert.equal(summary({points:lost},info,r).avg,undefined);
 assert.equal(speed(lost,pts,4),null);
});
test('RepOne ne reçoit pas de tentative courte et attend le choix en cas de doublon',()=>{
 const second={...r,status:'short'};
 const state={lift:'bench',segments:[r,second]};
 const meta={lift:'bench',sensors:[{id:'a',values:[{avg:.25}]},{id:'b',values:[{avg:.31}]}]};
 assert.equal(sensorSet(state,meta),null);
 state.sensor='b';
 assert.equal(sensorRep(state,meta,r).avg,.31);
 assert.equal(sensorRep(state,meta,second),null);
 assert.equal(sensorSet({...state,lift:'squat'},meta),null);
 state.sensor=null;
 meta.sensors.pop();
 assert.equal(sensorRep(state,meta,r).avg,.25);
 second.status='review';
 assert.equal(sensorRep(state,meta,r),null);
});
test('Retrouver la cinquième montée, sans dédoubler la quatrième',()=>{
 const info={frames:1801,pts:Array.from({length:1801},(_,i)=>i/60)};
 const all=[7,10,14,20,24].map(t=>({start:(t-1)*60,bottom:t*60-5,push:t*60,top:t*60+78,status:'review'}));
 const four=all.slice(0,4);
 assert.deepEqual(missingReps(four,all,info.pts),[all[4]]);
 assert.equal(manualRep(four,info,all[3].bottom),null);
 assert.equal(manualRep(four,info,all[3].push+6),null);
 assert.equal(manualRep(four,info,1440).push,1440);
 assert.equal(manualRep(four,info,1800),null);
 assert.equal(collision(four,{...all[2],push:840+18},info.pts),true);
 assert.deepEqual(missingReps([all[0],...all.slice(2)],all,info.pts),[all[1]]);
});
test('Échelle RepOne sans réutiliser les valeurs de la répétition cible',()=>{
 const info={frames:301,h:720,pts:Array.from({length:301},(_,i)=>i/60)};
 const points=info.pts.map((_,i)=>[200,400-4*(i%60),1]);
 const segments=[0,1,2,3,4].map(i=>({start:60*i,bottom:60*i,push:60*i,top:i*60+50,status:'review'}));
 const state={lift:'bench',points,segments},values=segments.map(()=>({avg:.33,rom:250}));
 const meta={lift:'bench',sensors:[{id:'s1',values}]};
 const last=segments[4], first=referenceEstimate(state,info,meta,last);
 assert.ok(Math.abs(first.avg-.30)<.0001);
 assert.equal(first.n,4);
 values[4]={avg:.05,rom:600};
 assert.deepEqual(referenceEstimate(state,info,meta,last),first);
 meta.sensors.push({id:'s2',values});
 assert.equal(referenceEstimate(state,info,meta,last),null);
 state.sensor='s1';assert.deepEqual(referenceEstimate(state,info,meta,last),first);
 values[0].rom=110;values[1].rom=140;
 assert.equal(referenceEstimate(state,info,meta,last),null);
 segments[1].status='short';assert.equal(referenceEstimate(state,info,meta,last),null);
});
test('Comparables à exercice, unité et nombre de répétitions identiques',()=>{
 const a={date:'2026-03-01',id:'a',exercise:'sumo deadlift',unit:'kg',weight:200,reps:3};
 const b={...a,id:'b',weight:210};
 const rows=[a,b,{...b,id:'c',weight:211},{...b,id:'d',unit:'lb'},{...b,id:'e',exercise:'pause'}];
 assert.deepEqual(comparisonSuggestions(rows,a),[b]);
});

test('Sensibilité image par image avec horodatage irrégulier et suivi incomplet',()=>{
 const info={pts,h:720};
 const state={points:structuredClone(points),scale:{mm:450,pts:[[0,0],[0,300]]}};
 const region={...r,top:8};
 const exact=frameSensitivity(state,info,region);
 assert.ok(Math.abs(exact.low-.6)<1e-7&&Math.abs(exact.high-.6)<1e-7);
 const varied=frameSensitivity(state,info,region,{scale:.0015,shift:.04});
 assert.ok(varied.low<varied.high&&varied.high<.6);
 state.points[1]=null;
 assert.equal(frameSensitivity(state,info,region),null);
 assert.equal(frameSensitivity(state,info,r),null);
 assert.equal(frameSensitivity({points},info,region),null);
});

function deadliftTrial(){
 const info={h:720,frames:270,fps:60,pts:Array.from({length:270},(_,i)=>i/60)};
 const points=info.pts.map((_,i)=>[170,610-5*(i%90),.98]);
 const segments=[0,1,2].map(i=>({start:90*i,bottom:90*i,push:90*i,top:90*i+60,status:'review'}));
 const state={lift:'deadlift',points,segments}, values=segments.map(()=>({avg:.32,rom:450,duration:1.4,peak:.48}));
 const meta={lift:'deadlift',exercise:'sumo deadlift',date:'2025-04-20',sensors:[{id:'a',values}]};
 return {state,meta,values,info,segments,target:segments[1]};
}
test('Le calcul moyen et le pic excluent toutes les mesures de la répétition visée',()=>{
 const {state,meta,values,info,segments,target}=deadliftTrial(), before=structuredClone(segments);
 const e=velocityEstimate(state,info,meta,target);
 assert.ok(Math.abs(e.avg-.45/1.4)<1e-8);
 assert.ok(Math.abs(e.peak-.48)<1e-8);
 assert.ok(Math.abs(e.rawPeak-.45)<1e-8);
 assert.ok(Math.abs(e.rawAvg-.45)<1e-8);
 assert.equal(e.timingN,2);assert.equal(e.peakN,2);
 values[1]={rom:1300,avg:1.56,duration:.1,peak:1.7};
 assert.deepEqual(velocityEstimate(state,info,meta,target),e);
 values[1]=null;assert.deepEqual(velocityEstimate(state,info,meta,target),e);
 assert.deepEqual(segments,before);assert.equal(summary(state,info,target).up,1);
});
test('Aucun décalage systématique si les durées divergent, ni au squat ou au bench',()=>{
 const {state,meta,values,info,target}=deadliftTrial();
 values[0].duration=1.02;
 values[2].peak=1.12;
 const estimate=()=>velocityEstimate(state,info,meta,target);
 assert.equal(estimate().shift,0);assert.equal(estimate().peakN,0);
 values[0].duration=1.4;
 for(const lift of ['squat','bench']){
  state.lift=meta.lift=lift;
  assert.equal(estimate().shift,0);assert.equal(estimate().avg,estimate().rawAvg);
 }
});
test('Refus des tracés fragiles, séries ambiguës et passages courts',()=>{
 const {state,meta,info,segments,target}=deadliftTrial();
 const estimate=()=>velocityEstimate(state,info,meta,target);
 const b=structuredClone(meta.sensors[0]);b.id='b';meta.sensors.push(b);
 assert.equal(estimate(),null);state.sensor='b';assert.ok(estimate());
 state.points[14][2]=.6;assert.equal(estimate(),null);
 state.points[14][2]=.9;state.points[94][2]=.6;assert.equal(estimate(),null);
 state.points[94][2]=.9;segments[0].status='short';assert.equal(estimate(),null);
});
test('Un single ne reçoit que le profil personnel d’autres dates et distingue sa course mesurée',()=>{
 const {state,meta,info,target}=deadliftTrial();
 state.segments=[target];meta.sensors=[];
 const profile=()=>profileEstimate(state,info,meta,target);
 meta.profile={n:8,days:3,dates:['2025-01-10','2025-02-12','2025-02-19'],rom:460,shift:.3,exercise:meta.exercise};
 assert.ok(Math.abs(profile().avg-.46/1.3)<1e-8);
 assert.equal(profile().measured,false);
 state.scale={mm:450,pts:[[0,0],[0,300]]};
 assert.equal(profile().measured,true);assert.ok(Math.abs(profile().avg-.45/1.3)<1e-8);
 state.scale.mm=320;assert.equal(profile(),null);state.scale=null;
 state.sensor='none';assert.equal(profile(),null);state.sensor=null;
 meta.profile.dates[0]=meta.date;assert.equal(profile(),null);
 meta.profile.dates[0]='2025-01-03';target.status='partial';assert.equal(profile(),null);
});

import {velocityEstimate as estimate13,frameSensitivity as range13,intervalCheck} from '../champion_video/web/precision.js';

test('Sumo 1.3 · intervalle central interpolé et cible exclue',()=>{
 const {state,info,meta,target,values}=deadliftTrial();
 const first=estimate13(state,info,meta,target);
 assert.ok(Math.abs(first.central.span-.8)<1e-8);
 assert.ok(Math.abs(first.central.margin-.6)<1e-8);
 assert.ok(Math.abs(first.avg-.45/1.4)<1e-8);
 assert.equal(first.central.n,2);
 assert.equal(range13(state,info,target,first),null); // Previous frame belongs to a different stroke.
 state.points[target.push-1][1]=state.points[target.push][1];
 const range=range13(state,info,target,first);
 assert.ok(range.low<=first.avg&&range.high>=first.avg);
 values[1]={avg:.41,peak:.7,duration:.65,rom:300};
 assert.deepEqual(estimate13(state,info,meta,target),first);
 const d=intervalCheck(state,info,meta,target,first);
 assert.ok(Math.abs(d.ts-1.85)<1e-8);
 assert.ok(Math.abs(d.skipped-.35)<1e-8);
 assert.ok(Math.abs(d.avg-.45)<1e-8);
 assert.equal(d.consistent,false);
 values[1]=null;
 assert.deepEqual(estimate13(state,info,meta,target),first);
 assert.equal(intervalCheck(state,info,meta,target,first),null);
});
test('Sumo 1.3 · repli si dispersion, variante ou série ambiguë',()=>{
 const {state,info,meta,target,values}=deadliftTrial();
 const get=()=>estimate13(state,info,meta,target);
 values[0].duration=1.02;
 assert.equal(get().central,undefined);
 values[0].duration=1.4;meta.exercise='paused sumo deadlift';
 assert.equal(get().central,undefined);
 assert.equal(get().avg,get().previousAvg);
 meta.exercise='Sumo DL';meta.sensors.push({id:'b',values});
 assert.equal(get(),null);
 state.sensor='b';assert.equal(get().central.n,2);
 state.points[92][2]=.1;assert.equal(get(),null);
});
test('Squat 1.3 · gain concordant, corrections opposées et absence d’extrapolation',()=>{
 const {state,info,meta,target,values}=deadliftTrial();
 state.lift=meta.lift='squat';meta.exercise='low bar squat';
 const get=()=>estimate13(state,info,meta,target);
 const e=get();
 assert.equal(e.peakPolicy,'series');assert.ok(Math.abs(e.peak-.48)<1e-8);
 assert.equal(e.avg,e.previousAvg);assert.equal(e.central,undefined);
 values[1]=null;assert.deepEqual(get(),e);
 values[0].peak=.44;
 assert.equal(get().peakPolicy,'mixed');assert.equal(get().peak,get().rawPeak);
 values[0].peak=.48;
 for(let i=target.push;i<=target.top;i++)state.points[i][1]=610-8*(i-target.push);
 assert.equal(get().peakPolicy,'outside');assert.equal(get().peak,get().rawPeak);
});
test('Squat 1.3 · correction locale atténuée si deux pics sur trois concordent',()=>{
 const {state,info,meta,target,values}=deadliftTrial();
 state.lift=meta.lift='squat';
 state.points.push(...state.points.slice(0,90));
 info.pts.push(...Array.from({length:90},(_,i)=>4.5+i/60));info.frames+=90;
 state.segments.push({start:270,bottom:270,push:270,top:330,status:'complete'});
 values.push({...values[0],peak:.44});
 const e=estimate13(state,info,meta,target);
 assert.equal(e.peakPolicy,'local');assert.ok(Math.abs(e.peak-.468)<1e-8);
 values[1]=null;assert.deepEqual(estimate13(state,info,meta,target),e);
});
test('Le bench conserve ses mesures de la version 1.2',()=>{
 const {state,info,meta,target}=deadliftTrial();
 state.lift=meta.lift='bench';
 const next=estimate13(state,info,meta,target),prev=velocityEstimate(state,info,meta,target);
 for(const [k,v] of Object.entries(prev))assert.deepEqual(next[k],v);
});

import {velocityEstimate as latest,frameSensitivity as sensitivity} from '../champion_video/web/model.js';
test('Sumo · fenêtre décalée, mêmes repères, aucune mesure cible',()=>{
 const {state,info,meta,target,values}=deadliftTrial();
 state.points[target.push-1][1]=610;
 const before=structuredClone(state),e=latest(state,info,meta,target);
 assert.equal(e.central.lower,15);assert.ok(Math.abs(e.central.span-.75)<1e-9);
 assert.ok(Math.abs(e.avg-.45/1.4)<1e-8);
 assert.ok(sensitivity(state,info,target,e).low<=e.avg);
 values[1]=null;assert.deepEqual(latest(state,info,meta,target),e);
 assert.deepEqual(state,before);
 meta.exercise='sumo block pull';assert.equal(latest(state,info,meta,target).central,undefined);
});

import {taperedPeak} from '../champion_video/web/model.js';
test('Pic rapide · pente pondérée, temps irréguliers, limites de qualité',()=>{
 const {state,info,target,meta,values}=deadliftTrial();
 state.lift=meta.lift='squat';
 for(let i=target.push;i<=target.top;i++){
  info.pts[i]+=.0007*Math.sin(i);
  state.points[i][1]=610-480*(info.pts[i]-info.pts[target.push]);
 }
 const e=latest(state,info,meta,target);
 assert.equal(e.peakPolicy,'tapered');assert.ok(Math.abs(e.peak-.72)<1e-9);
 values[1]=null;assert.deepEqual(latest(state,info,meta,target),e);
 state.points[target.push+8]=null;
 assert.equal(taperedPeak(state,info,target),null);
 assert.equal(latest(state,info,meta,target),null);
});

import {stats,paired,evaluate,replay,csvData} from '../champion_video/web/benchmarks.js';
test('Le bilan recalcule les trois versions uniquement sur les montées communes',()=>{
 const {state,info,meta,segments,values}=deadliftTrial();
 const row={phase:'paired',key:'example',labels:{exercise:meta.exercise,lift:meta.lift,date:meta.date},
  geometry:{h:info.h,fps:info.fps},forecasts:values.map((v,i)=>({avg:i?.36:null})),reading:meta.sensors[0],
  trace:segments.map(r=>({t:info.pts.slice(r.push,r.top+1),p:state.points.slice(r.push,r.top+1)}))};
 const rows=replay(row),live=evaluate(state,info,meta);
 assert.deepEqual(rows.map(x=>x.avgNow),live.map(x=>x.avgNow));
 assert.equal(stats(rows,'avgBlind','avg').n,2);
 assert.equal(paired(rows,'avg')[0].n,3);
 rows[0].avg11=null;
 assert.deepEqual(paired(rows,'avg').map(x=>x.n),[2,2,2]);
 assert.equal(replay({...row,phase:'sealed'}).length,0);
 assert.match(csvData([{exercise:'=2+2'}]),/['\u0027]=2\+2/);
});

import {profileEstimate as combined} from '../champion_video/web/model.js';
test('Profil sumo à deux durées · pas de cible, repli, variantes',()=>{
 const {state,meta,info,target}=deadliftTrial();
 meta.profile={n:8,days:3,dates:['2025-01-10','2025-02-12','2025-02-19'],rom:450,shift:.3,
  exercise:meta.exercise,centralRatio:2};
 const get=()=>combined(state,info,meta,target);
 assert.ok(get().combined);assert.ok(Math.abs(get().avg-.45/1.4)<1e-8);
 assert.ok(Math.abs(get().avg13-.45/1.3)<1e-8);
 meta.profile.centralRatio=4;assert.ok(!get().combined);
 meta.profile.centralRatio=2;meta.exercise=meta.profile.exercise='paused sumo deadlift';assert.ok(!get().combined);
 meta.profile.dates.push(meta.date);assert.equal(get(),null);
});

import {passageMap, crossing, contrast, reviewText} from '../champion_video/web/passages.js';
import {drawSheet} from '../champion_video/web/passages-view.js';

function fixture(durations=[[250,250,250,250],[500,500,500,500]]){
 const state={points:[],segments:[]},info={pts:[],h:1000,w:1000};
 let t=0;
 for(const parts of durations){
  const push=info.pts.length;
  const add=y=>{state.points.push([300,800-y*400,.99]);info.pts.push(t)};
  add(0);
  for(let k=0;k<4;k++){
   for(let j=1;j<=20;j++){
    t+=parts[k]/20000;
    add((k+j/20)/4);
   }
  }
  state.segments.push({push,top:push+80,status:'complete'});
  t+=.8;
 }
 return {state,info,map:()=>passageMap(state,info)};
}

test('Same course at half speed changes duration, not the share of time',()=>{
 const [a,b]=fixture().map();
 const abs=contrast(b,a), rel=contrast(b,a,'share');
 assert.equal(Math.round(abs.total),1000);
 assert.ok(abs.parts.every(p=>Math.round(p.delta)===250&&p.clear));
 assert.ok(rel.parts.every(p=>Math.abs(p.delta)<1e-7&&!p.clear));
 assert.equal(rel.peak,null);
 assert.equal(crossing(a,0).frame,0);
 assert.equal(crossing(b,100).frame,161);
 assert.equal(crossing(b,50).frame,121);
});
test('Local slowing is distinguished from an overall change of tempo',()=>{
 const [a,b]=fixture([[250,250,250,250],[220,530,250,250]]).map();
 const rel=contrast(b,a,'share');
 assert.equal(rel.peak,1);
 assert.equal(Math.round(rel.parts[1].delta*10),174);
 assert.equal(contrast(b,a).peak,1);
 assert.ok(reviewText(b,a,37,'share').includes('R2 comparée à R1'));
 assert.ok(reviewText(b,a,37,'share').includes('+17,4 pt'));
});
test('First crossing uses the real timestamp even on an irregular recording',()=>{
 const x=fixture();x.state.points[20][1]=702;
 x.info.pts[21]=.27;
 const a=x.map()[0], hit=crossing(a,25);
 assert.ok(Math.abs(hit.time-(.25+.02*2/7))<1e-8);
 assert.equal(hit.frame,20);
 assert.ok(Math.abs(a.parts.reduce((s,p)=>s+p.duration,0)-a.total)<1e-9);
});
test('No inference across gaps, unreliable frames or downward resets',()=>{
 for(const edit of [
  o=>o.state.points[16]=null, o=>o.state.points[6][1]+=45,
  o=>o.state.points[12][0]+=132, o=>o.info.pts[65]+=.2,
  o=>o.info.pts[3]=o.info.pts[2], o=>o.state.points[11][1]=NaN,
  o=>o.state.points.slice(0,24).forEach(p=>p[2]=.5),
  o=>o.state.segments[0].status='short', o=>o.state.segments[0].status='skip',
  o=>o.state.segments[0].status='partial',o=>o.state.segments[0].top=6
 ]){
  const x=fixture();edit(x);assert.ok(x.map()[0].reason);assert.ok(x.map()[1].parts);
 }
});
test('No highlighted segment when amplitude, resolution or confidence are limiting',()=>{
 const x=fixture();
 x.state.points[8][2]=.5;
 let [a,b]=x.map();
 assert.ok(contrast(a,b).warning);
 assert.equal(contrast(b,a).peak,null);
 x.state.points[8][2]=.99;
 x.state.points.slice(0,81).forEach(p=>p[1]=800-(800-p[1])*.78);
 [a,b]=x.map();
 assert.match(contrast(b,a).warning,/12 %/);
 [a,b]=fixture([[250,250,250,250],[251,250,250,250]]).map();
 assert.ok(contrast(b,a).parts.every(v=>!v.clear));
});
test('All five reps, including the fifth, keep their original index after one exclusion',()=>{
 const x=fixture(Array.from({length:5},()=>[250,250,250,250]));
 x.state.segments[1].status='skip';
 x.state.segments[4].status='review';
 const rows=x.map().filter(r=>!r.reason);
 assert.deepEqual(rows.map(r=>r.index),[0,2,3,4]);
 assert.equal(crossing(rows.at(-1),100).frame,x.state.segments[4].top);
 assert.ok(rows.at(-1).review);
});
test('Sheet exports only explicit numerical fields, without a photo or any free text',()=>{
 const [a,b]=fixture().map(),lines=[];
 const ctx={fillRect(){},fillText(s){lines.push(s)}};
 Object.assign(b,{notes:'PRIVATE_NOTE',email:'PRIVATE_EMAIL',source:'PRIVATE_PATH',weight:'PRIVATE_WEIGHT'});
 drawSheet({getContext(){return ctx}},b,a,'PRIVATE_LIFT',true);
 assert.ok(!lines.join(' ').includes('PRIVATE_'));
 assert.match(lines.join(' '),/Simulation/);
 assert.match(lines.join(' '),/\+1000 ms/);
});

import {language,setLanguage,locale,labelsFor,t,localMessage,formatNumber} from '../champion_video/web/language.js';
import {statuses,criteria} from '../champion_video/web/metrics.js';

test('La langue change les libellés et les décimales, sans modifier les codes du protocole',()=>{
 const source=JSON.stringify({statuses,criteria}), status=labelsFor(statuses), checks=labelsFor(criteria);
 try{
  setLanguage('fr');
  assert.equal(formatNumber(0.625,3),'0,625');
  assert.equal(status.complete,'Complète');
  assert.equal(t('Passages'),'Passages');
  assert.ok(setLanguage('en'));
  assert.equal(locale(),'en-CA');
  assert.equal(formatNumber(0.625,3),'0.625');
  assert.equal(t('Passages'),'Splits');
  assert.equal(status.complete,'Complete');
  assert.equal(checks.squat[1][0],'bottom');
  assert.equal(checks.squat[1][1],'Depth');
  assert.equal(localMessage('Série RepOne incomplète à la ligne 17.'),'Incomplete RepOne set on line 17.');
  assert.equal(t('My set · 重量'),'My set · 重量');
  assert.equal(setLanguage('unsupported'),false);
  assert.equal(language(),'en');
  assert.equal(JSON.stringify({statuses,criteria}),source);
 }finally{setLanguage('fr')}
 assert.equal(checks.squat[1][1],'Profondeur');
});

test('English chart and draft use the same frames and timings as French',()=>{
 const f=fixture(), [a,b]=f.map(), before=JSON.stringify(f.state), part=contrast(b,a);
 const lines=[],canvas={getContext:()=>({fillRect(){},fillText(s){lines.push(s)}})};
 try{
  setLanguage('en');
  assert.deepEqual(contrast(b,a),part);
  assert.match(reviewText(b,a,37,'share'),/Splits · R2 compared with R1/);
  drawSheet(canvas,b,a,'bench',false);
  assert.match(lines.join(' '),/SPLITS/);
  assert.match(lines.join(' '),/Relative height/);
  assert.match(lines.join(' '),/\+1000 ms/);
  assert.equal(crossing(b,50).frame,121);
  assert.equal(JSON.stringify(f.state),before);
 }finally{setLanguage('fr')}
 assert.match(reviewText(b,a,37,'share'),/Passages · R2 comparée à R1/);
});


import * as strength from '../champion_video/web/strength.js';
import {review,checks,cueAt} from '../champion_video/web/platform.js';

test('RPE · estimates are ranges, bounded and reversible',()=>{
 assert.deepEqual(strength.estimate(100,1,10),[100,100,100]);
 assert.deepEqual(strength.estimate(100,3,8).map(Math.round),[108,112,116]);
 assert.equal(strength.estimate(100,3,null),null);
 assert.equal(strength.estimate(100,9,5),null);
 assert.equal(strength.targetLoad([100,112,120],3,8)[1].toFixed(1),'100.0');
 assert.equal(strength.convert(100,'lb','kg').toFixed(3),'45.359');
});
const sets=Array.from({length:7},(_,i)=>({date:'2026-02-0'+(i+1),id:'key'+i,exercise:'comp bench',lift:'bench',sensor:'s'+i,weight:100+10*i,unit:'kg',reps:2,rpe:5+.75*i,repone:[.6-i*.05,.5-i*.05]}));
test('One sensor per set, one source, no blind or simulated data',()=>{
 const data=strength.series([...sets,sets[0],{...sets[3],trial:'blind'},{...sets[3],simulation:true}],'kg','repone');
 assert.equal(data.length,8);
 assert.equal(data.filter(d=>d.first).length,7);
 assert.equal(strength.profile(strength.series(sets,'lb','video')).count,0);
 assert.equal(strength.trends(data).length,7);
 assert.equal(strength.variant({exercise:'close grip bench press'}),'close grip bench');
 assert.notEqual(strength.variant({exercise:'tempo low bar squat'}),strength.variant({exercise:'low bar squat'}));
});
test('Load model · no outward extrapolation or generic 1RM velocity',()=>{
 const rows=strength.series(sets,'kg','repone'),fit=strength.profile(rows);
 assert(Math.abs(strength.weightAt(fit,.45)-130)<.01);
 assert.equal(strength.weightAt(fit,.7),null);
 assert.equal(fit.max,null);
 assert.equal(strength.profile(rows.slice(0,3)).reason,'few');
 assert.equal(strength.profile(rows.map(r=>({...r,first:1-r.first}))).reason,'scatter');
 assert.equal(strength.profile(rows.map(r=>({...r,date:'2026-01-01'}))).reason,'few');
 const maxima=[{...rows[0],rpe:10,reps:1},{...rows[0],rpe:10,reps:1,date:'2026-02-09'}];
 assert(Math.abs(strength.profile(rows.concat(maxima)).max-160)<.01);
});
test('Personal RPE uses prior days of this variation after self-rating',()=>{
 const rows=strength.series(sets,'kg','repone');
 const row={...rows[2],sensor:'new',date:'2026-02-06',id:'other',rpe:8.5};
 assert.equal(strength.effort(row,rows)?.value,8);
 assert.equal(strength.effort({...row,rpe:8},rows)?.value,8);
 for(const edit of [{rpe:null},{date:'2026-02-02'},{last:.99},{variant:'Spoto press'},{reps:7}])
  assert.equal(strength.effort({...row,...edit},rows),null);
 assert.equal(strength.neighbour(row,rows).date,'2026-02-05');
});
function platformSet(lift){
 const info={pts:Array.from({length:121},(_,i)=>i/30),h:720};
 const state={lift,marks:[],points:info.pts.map((_,i)=>[35,360-i*2,1])};
 const rep={start:10,bottom:40,push:52,top:95,assess:{},events:{},status:'complete'};
 return [{state,info},rep];
}
test('IPF · one viewpoint, missing cues and hidden items cannot yield a white light',()=>{
 for(const lift of ['squat','bench','deadlift']){
  const [p,r]=platformSet(lift);
  for(const c of checks(lift))r.assess[c.key]={frame:40,value:'visible'};
  assert.equal(review(p,r).status,'neutral');
  r.events={squat:{squat:1,rack:108},bench:{start:1,press:50,rack:108},deadlift:{down:108}}[lift];
  assert.equal(review(p,r).status,'white');
  r.assess[lift+1].value='hidden';
  assert.equal(review(p,r).status,'neutral');
  r.assess[lift+1].value='risk';
  const result=review(p,r);
  assert.equal(result.status,'red');
  assert.equal(result.risks[0].code,lift==='deadlift'?2:1);
 }
});
test('IPF · timing alerts, reversal, geometric markers and actual commands',()=>{
 let [p,r]=platformSet('bench');
 r.events={start:3,press:60,rack:110};
 assert.equal(cueAt({...p,f:3},r),'Start');
 assert.equal(cueAt({...p,f:60},r),'Press');
 assert(review(p,r).warnings.some(e=>e.key==='bench3'));
 p.state.points[70][1]+=12;p.state.points[71][1]+=16;p.state.points[72][1]+=14;
 assert(review(p,r).warnings.some(e=>e.key==='bench4'));
 [p,r]=platformSet('squat');
 p.state.marks.push({type:'depth',frame:r.bottom,pts:[[2,145],[30,110]]});
 assert(review(p,r).warnings.some(e=>e.key==='squat1'));
 [p,r]=platformSet('deadlift');
 r.events={down:115};
 for(let i=96;i<121;i++)p.state.points[i][1]=170+(i-95)*4;
 assert(review(p,r).warnings.some(e=>e.key==='deadlift4'));
 assert.deepEqual(checks('deadlift').map(c=>c.code),[2,2,1,1,3]);
});

import {assess,automaticPanel} from '../champion_video/web/referee.js';
import {keyFrames,mapBody,scanKey,subject} from '../champion_video/web/auto-pose.js';
import {card} from '../champion_video/web/platform.js';

function trial4(lift){
 const [p,r]=platformSet(lift);
 Object.assign(p,{id:'A',meta:{id:'test'},index:0});
 Object.assign(p.info,{w:1280,sha:'test',frames:p.info.pts.length});
 p.state.segments=[r];
 return [p,r];
}
function dip4(p,peak=67){
 for(const [i,offset] of [4,9,14,18,15].entries())p.state.points[peak+i+1][1]=p.state.points[peak][1]+offset;
}
function pose4(p,frames,limb,off=0){
 p.ipfPose??={rows:{},blocked:{}};
 for(const frame of frames){
  const row=p.ipfPose.rows[frame]??=Array(14).fill(null);
  for(const [i,x,y,c=1] of limb)row[i+off]=[x,y,c];
 }
}
test('V4 · sustained reversal flags a possible blue card, never an automatic white',()=>{
 for(const lift of ['squat','bench','deadlift']){
  const [p,r]=trial4(lift);
  assert.equal(assess(p,r).status,'neutral');
  dip4(p);
  const expected=lift==='bench'?'check':'red';
  const {status,rows}=assess(p,r);
  assert.equal(status,expected);
  const row=rows.find(x=>x.level===expected);
  assert.equal(row.frame,71);
  assert.equal(checks(lift).find(x=>x.key===row.key).code,2);
  const html=automaticPanel(p,r,checks(lift),card);
  assert(html.includes('data-f="71"')&&html.includes('2 · bleue'));
  if(lift==='bench')assert(row.reason.includes('barre entière'));
 }
});
test('V4 · a lost track, a single bounce or a tentative lockout cannot be a definite reversal',()=>{
 const [p,r]=trial4('deadlift');
 p.state.points[65][1]+=14;
 assert.equal(assess(p,r).status,'neutral');
 dip4(p);
 p.state.points[68][2]=.3;
 assert.equal(assess(p,r).status,'neutral');
 p.state.points[68]=null;
 assert.equal(assess(p,r).status,'neutral');
 const [late,event]=trial4('deadlift');
 late.state.points[90][1]=171;
 for(let f=91;f<=94;f++)late.state.points[f][1]=180;
 assert.equal(assess(late,event).status,'check');
 assert(assess(late,event).rows.some(x=>x.reason.includes('tassement')));
});
test('V4 · cue timing compares markers only, with no bench pause minimum',()=>{
 const [p,r]=trial4('bench');
 for(let f=30;f<52;f++)p.state.points[f][1]=310-Math.abs(40-f)*5;
 assert.equal(assess(p,r).status,'check');
 assert(assess(p,r).rows.some(x=>x.reason.includes('Aucune durée minimale')));
 r.events={press:60};
 assert(assess(p,r).rows.some(x=>x.level==='red'&&x.key==='bench3'));
 r.status='review';
 assert.equal(assess(p,r).status,'check');
 r.status='complete';
 r.events={press:51,start:19};
 assert(assess(p,r).rows.some(x=>x.level==='red'&&x.key==='benchsignals'));
 r.events={};
 assert(!assess(p,r).rows.some(x=>x.level==='red'));
});
test('V4 · a marked Down can reveal early lowering, no deadlift start cue is required',()=>{
 const [p,r]=trial4('deadlift');
 for(let f=96;f<121;f++)p.state.points[f][1]=170+(f-95)*4;
 assert.equal(assess(p,r).status,'neutral');
 r.events.down=115;
 const risk=assess(p,r).rows.find(x=>x.level==='red');
 assert.equal(risk.key,'deadlift4');
 assert.equal(checks('deadlift').find(x=>x.key===risk.key).code,3);
 assert(risk.frame>r.top&&risk.frame<115);
});
test('V4 · distinguish anatomical depth from the plate and abstain with insufficient evidence',()=>{
 for(const lift of ['squat','bench']){
  const [p,r]=trial4(lift),bench=lift==='bench',key=bench?'bench2':'squat1';
  const limb=bench?[[0,240,260],[1,340,210]]:[[4,400,340],[3,285,275]];
  const depth=()=>assess(p,r).rows.find(x=>x.key===key);
  pose4(p,[38,40],limb);
  assert.equal(depth().level,'neutral');
  pose4(p,[42],limb);
  assert.equal(depth().level,'red');
  assert.equal(depth().points.length,2);
  assert.equal(checks(lift).find(x=>x.key===key).code,1);
  const opposite=structuredClone(limb);opposite[1][2]+=100;
  pose4(p,[38,40,42],opposite,7);
  assert.equal(depth().level,'check');
  p.ipfPose.blocked[40]='multiple';
  assert.equal(depth().level,'neutral');
  assert.match(depth().reason,/Plusieurs/);
 }
});
test('V4 · stable joint extension deficits require three reliable observations near the actual phase',()=>{
 for(const lift of ['bench','squat','deadlift']){
  const [p,r]=trial4(lift),k=lift==='bench'?0:3,limb=[[k,210,140],[k+1,210,220],[k+2,270,270]];
  pose4(p,[95,97,99,101],limb);
  const risk=assess(p,r).rows.find(x=>x.level==='red');
  assert.equal(risk.points.length,3);
  const code=checks(lift).find(x=>x.key===risk.key).code;
  assert.equal(code,lift==='deadlift'?1:2);
  limb[1][3]=.7;pose4(p,[95,97,99,101],limb);
  assert.equal(assess(p,r).status,'neutral');
  limb[1][3]=1;pose4(p,[75,77,79],limb);
  assert.equal(assess(p,r).status,'neutral');
 }
});
test('V4 · rotation, identity ambiguity, skipped sets and duplicate timestamps',()=>{
 const [p,r]=trial4('bench'),li=Array(33).fill(null);li[11]={x:.2,y:.5,visibility:1};
 assert.deepEqual(mapBody(li,1,1280,720)[0],[640,576,1]);
 assert.deepEqual(mapBody(li,-1,1280,720)[0],[640,144,1]);
 assert.deepEqual(mapBody(li,0,1280,720)[0],[256,360,1]);
 const row=[[400,400,1],[370,300,1],[380,190,1],[650,390,1],null,null,null];
 assert(subject([row],'bench',[361,224],p.info));
 assert(subject([row,row],'bench',[361,224],p.info).ambiguous);
 const key=scanKey(p),frames=keyFrames(p.info,[r,r],'bench');
 assert(frames.includes(r.bottom)&&frames.includes(r.top)&&new Set(frames).size===frames.length);
 for(const status of ['partial','skip','short']){
  r.status=status;
  assert.notEqual(scanKey(p),key);
  assert.equal(assess(p,r).status,'neutral');
  assert.deepEqual(keyFrames(p.info,[r],'bench'),[]);
 }
});
test('V4 · sensor choices, manual votes and data stay separate from automatic reasons in both languages',()=>{
 const [p,r]=trial4('squat');dip4(p);
 const original=assess(p,r);
 r.assess.squat2={frame:30,value:'visible'};p.state.sensor=1;p.state.notes=['privé'];
 const data=JSON.stringify(p);
 assert.deepEqual(assess(p,r),original);
 try{
  setLanguage('en');
  const html=automaticPanel(p,r,checks('squat'),card);
  assert(html.includes('Risk detected')&&html.includes('2 · blue')&&html.includes('Plate moved down'));
  assert(!html.includes('privé'));
 }finally{setLanguage('fr')}
 assert.equal(JSON.stringify(p),data);
});

import {relativeHeight} from '../champion_video/web/referee.js';
test('V4 · relative plate height is context only and requires two other comparable reps',()=>{
 const [p,r]=trial4('squat');
 p.state.segments.push({...r,bottom:41});
 assert.equal(relativeHeight(p,r),null);
 p.state.segments.push({...r,bottom:42});
 const row=relativeHeight(p,r);
 assert.equal(row.peers,2);assert.equal(row.reference,277);assert.equal(row.level,'neutral');
 assert.equal(assess(p,r).status,'neutral');
 p.state.points[41][0]=300;
 assert.equal(relativeHeight(p,r),null);
 p.state.points[41][0]=35;
 p.state.segments[1].status='skip';
 assert.equal(relativeHeight(p,r),null);
});
test('V4 · screen for a second dip before the marked push, never infer assistance',()=>{
 for(const lift of ['bench','squat']){
  const [p,r]=trial4(lift);
  for(const [j,y] of [280,278,274,270,268,270,274,278,279,272,260,244,256].entries())
   p.state.points[r.bottom+j][1]=y;
  const output=assess(p,r);
  const row=output.rows.find(x=>x.key===(lift==='bench'?'benchdrive':'squat2')&&x.level==='check');
  assert(row&&row.frame>=44&&row.frame<r.push);
  assert.equal(output.status,'check');
 }
});
test('V4 · no red based on a missing plate reference or a weak timing track',()=>{
 const [p,r]=trial4('squat');
 pose4(p,[38,40,42],[[4,400,340],[3,285,275]]);
 p.state.points[40]=null;
 assert.equal(assess(p,r).status,'check');
 r.events={squat:30};p.state.points[53]=null;
 assert.equal(assess(p,r).status,'check');
});
