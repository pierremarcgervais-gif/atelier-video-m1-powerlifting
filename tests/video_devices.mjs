// SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
// SPDX-License-Identifier: GPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {axis,anchored} from '../champion_video/web/pan.js';
test('Panning clamps both edges and centers letterboxed axes',()=>{
 assert.deepEqual(axis(400,200,1),{offset:100,center:.5});
 assert.deepEqual(axis(200,400,-1),{offset:0,center:.25});
 assert.deepEqual(axis(200,400,2),{offset:-200,center:.75});
});
test('Wheel anchors the same video point, independent of aspect and zoom level',()=>{
 for(const [w,size,center,mouse,ratio] of [[320,720,.4,120,1.25],[700,1550,.57,370,.8],[500,500,.5,413,1.25]]){
  const next=anchored(w,size,center,mouse,ratio);
  const pct=(mouse-axis(w,size,center).offset)/size;
  assert.ok(Math.abs(pct-(mouse-axis(w,size*ratio,next).offset)/(size*ratio))<1e-9);
 }
});

import {guess,groups,convert,manual,reading,unitOf} from '../champion_video/web/tracker.js';
import {series} from '../champion_video/web/strength.js';
const header=['Athlète','Date','Exercice','Charge (kg)','Série','Répétition','Vitesse moyenne (cm/s)','Peak Velocity (cm/s)'];
const mapping=guess(header);
const setRows=[['A','D','Squat','100','1','2','37,5','65'],['A','D','Squat','100','1','1','42','70']];
const first=groups(setRows,mapping)[0];
test('Same load: separate athletes, dates, exercises, weights and sets before picking one',()=>{
 assert.deepEqual(mapping,{avg:6,peak:7,rep:5,set:4,load:3,athlete:0,date:1,exercise:2});
 const rows=[...setRows,...Array.from({length:5},(_,i)=>setRows[0].map((x,k)=>k===i?'other':x))];
 assert.equal(groups(rows,mapping).length,6);
 assert.deepEqual(convert(first,header,mapping,'cm/s',2),[{avg:.42,peak:.7},{avg:.375,peak:.65}]);
});
test('Ambiguous means and unrelated metrics are never guessed',()=>{
 assert.equal(guess(['MCV','Mean Velocity']).avg,-1);
 assert.equal(guess(['Mean power','Avg eccentric speed','Best mean velocity','Mean propulsive velocity','Velocity loss %']).avg,-1);
 assert.equal(guess(['Rep','Peak Power','Peak Concentric Velocity [m/s]']).peak,2);
 for(const name of ['Mean propulsive velocity','MPV','Vitesse moyenne excentrique','Peak speed','Mean power','% mean velocity']){
  assert.throws(()=>convert(first,header.map((h,i)=>i===6?name:h),mapping,'cm/s',2),/metric/);
 }
 assert.throws(()=>convert(first,header,{...mapping,peak:6},'cm/s',2),/columns/);
});
test('Prevent silent unit mistakes, skipped reps and reversed peaks',()=>{
 assert.equal(unitOf('Mean velocity (mm/s)'), 'mm/s');
 assert.throws(()=>convert(first,header,mapping,'m/s',2),/unit/);
 assert.throws(()=>convert(first,header,mapping,'cm/s',3),/wrongCount/);
 for(const [i,x,why] of [[5,'1',/order/],[5,'3',/order/],[6,'',/speed/],[7,'2',/lower/]]){
  const rows=setRows.map(r=>[...r]);rows[0][i]=x;
  assert.throws(()=>convert(groups(rows,mapping)[0],header,mapping,'cm/s',2),why);
 }
});
test('Quick entry preserves decimal commas and distinguishes peak-only inputs',()=>{
 assert.deepEqual(manual('0,44;0.40\n.35','m/s',3).map(r=>r.avg),[.44,.4,.35]);
 assert.deepEqual(manual('900 801','mm/s',2,'peak'),[{avg:null,peak:.9},{avg:null,peak:.801}]);
 assert.equal(manual('1','ft/s',1)[0].avg,.3048);
 assert.equal(manual('3.6','km/h',1)[0].avg,1);
 for(const x of ['0','-0.4','Infinity','1.2.3','=3+4','100','1e9'])assert.throws(()=>manual(x,'m/s',1),/speed/);
});
test('No cross-device fallback, no shifting on partial reps or changed markers, no blind results',()=>{
 const segments=['partial','review','complete'].map((status,i)=>({status,push:i*3,top:i*3+2}));
 const p={state:{lift:'bench',segments},meta:{lift:'bench',tracker:'vitruve',external:{markers:[[3,5],[6,8]],values:[{avg:.44},{avg:.39}]},sensors:[{values:[{avg:.41},{avg:.34}]}]}};
 assert.equal(reading(p,segments[0]),null);
 assert.equal(reading(p,segments[2]).avg,.39);
 segments[2].top++;assert.equal(reading(p,segments[1]),null);
 segments[2].top--;p.meta.trial='blind';assert.equal(reading(p,segments[1]),null);
 p.meta.trial=null;p.meta.tracker='none';assert.equal(reading(p,segments[1]),null);
 p.meta.tracker='repone';assert.equal(reading(p,segments[1]).avg,.41);
 p.meta.trial='sealed';assert.equal(reading(p,segments[1]),null);
});
test('Strength history uses just the requested device',()=>{
 const rows=[{id:'a',date:'2024-01-01',weight:180,reps:2,unit:'kg',lift:'squat',vitruve:[.5,.4],gymaware:[.44,.33]}];
 assert.equal(series(rows,'kg','vitruve')[0].first,.5);
 assert.equal(series(rows,'kg','stance')[0].first,null);
});
