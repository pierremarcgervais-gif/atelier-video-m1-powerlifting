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

import {jsonRows,withUnits,headerAt,transpose,summaryOnly,forbidden} from '../champion_video/web/tracker-formats.js';

test('Preambles, separate units and multi-language rep headers',()=>{
 const headers=['Atleta','Fecha','Ejercicio','Carga','Serie','Repetición','Velocidad media concéntrica','Velocidad pico','VMP'];
 const body=[['','','','kg','','','cm/s','cm/s','cm/s'],['A','12','Press','100','1','1','36,5','65','48']];
 assert.equal(headerAt([['History'],['Gym, today'],headers,...body]),2);
 const result=withUnits(headers,body);
 const map=guess(result.head);
 assert.deepEqual(map,{avg:6,peak:7,rep:5,set:4,exercise:2,load:3,date:1,athlete:0});
 assert.equal(unitOf(result.head[map.avg]),'cm/s');
 assert.deepEqual(convert(groups(result.body,map)[0],result.head,map,'cm/s',1),[{avg:.365,peak:.65}]);
});
test('Do not map set summaries, eccentric, propulsive or target columns to individual reps',()=>{
 for(const name of ['MeanPropulsiveVelocity','MCpv','VMP','MeanEccentricVelocity','Average mean velocity','TargetPeakVelocity','Set mean velocity','Velocity Loss %','Mean Vel (m/s²)']){
  assert.ok(forbidden(name),name);
 }
 const head=['set','repCount','meanVelocity','averageMeanVelocity','peakVelocity'];
 const map=guess(head);
 assert.ok(summaryOnly(head,map));
 assert.throws(()=>convert(groups([['1','5','.55','.5','.74']],map)[0],head,map,'m/s',1),/summary/);
 assert.equal(guess(['MCV (m·s⁻¹)','MPV','Peak concentric velocity','Eccentric average velocity']).avg,0);
 assert.equal(unitOf('MCV (m·s⁻¹)'),'m/s');
});
test('Rep numbering can restart in files with no Set, but does not silently repair duplicates',()=>{
 const h=['Rep','MeanVelocity'],g=guess(h);
 const group=groups([['1','.6'],['2','.52'],['1','.53'],['2','.45']],g);
 assert.equal(group.length,2);
 assert.deepEqual(convert(group[1],h,g,'m/s',2).map(r=>r.avg),[.53,.45]);
 assert.equal(groups([['1','.6'],['1','.52']],g).length,1);
});
test('Recognise explicit rep columns only and keep the true order',()=>{
 const raw=[['Bar speed'],['Metric','Rep 1','Rep 2'],['Mean velocity m/s','.5','.38'],['Peak velocity m/s','.9','.66']];
 assert.equal(headerAt(raw),1);
 const [h,...rows]=transpose(raw,1),m=guess(h);
 assert.deepEqual(convert(groups(rows,m)[0],h,m,'m/s',2),[{avg:.5,peak:.9},{avg:.38,peak:.66}]);
 assert.equal(transpose([['Set','1','2'],['Mean velocity','.4','.5']],0),null);
});
test('GymAware reps JSON reads only non-deleted sets and per-rep measurements',()=>{
 const sample={athleteName:'A',exerciseName:'Squat',reference:'set-A',barWeight:100,repCount:2,meanVelocity:9,recorded:1710000000,
 reps:[{REPNUM:2,meanVelocity:.37,peakVelocity:.75},{REPNUM:1,meanVelocity:.42,peakVelocity:.8}]};
 const [h,...rows]=jsonRows([[sample,{...sample,deleted:true}]],'gymaware');
 const m=guess(h);
 assert.equal(rows.length,2);
 assert.deepEqual(convert(groups(rows,m)[0],h,m,'m/s',2),[{avg:.42,peak:.8},{avg:.37,peak:.75}]);
 assert.throws(()=>jsonRows([{...sample,reps:undefined}],'gymaware'),/summary/);
 assert.throws(()=>jsonRows([{...sample,repCount:1}],'gymaware'),/wrongCount/);
 assert.throws(()=>jsonRows([[sample,sample]],'gymaware'),/order/);
 assert.throws(()=>jsonRows([sample],'stance'),/jsonBrand/);
});
test('Vitruve workout uses its catalogs, keeps concentric readings and never substitutes the set metric or MPV',()=>{
 const values=[{metricId:'mean',value:.42},{metricId:'mpv',value:.67}];
 const rep={repNumber:1,serieId:'s',type:'concentric',metricValues:values};
 const series=[{id:'s',metricValues:[{metricId:'mean',value:3}],repetitions:[{...rep,type:'eccentric'},rep]}];
 const workout={data:{id:'test',userId:'a',blocks:[{prescriptionsGroups:[{prescriptions:[{exerciseId:'Ex',series}]}]}]}};
 const m={id:'mean',name:'Mean Concentric Velocity',group:'Velocity',unitId:'v'};
 const metrics={data:[m,{...m,id:'mpv',name:'Mean Propulsive Velocity'}]};
 const units={data:[{id:'v',label:'m/s'}]};
 const [head,row]=jsonRows([workout,metrics,units],'vitruve');
 assert.equal(head.length,7);assert.equal(row.at(-1),'0.42');
 assert.throws(()=>jsonRows([workout,units],'vitruve'),/catalogs/);
 assert.throws(()=>jsonRows([workout,metrics,metrics,units],'vitruve'),/catalogs/);
 assert.throws(()=>jsonRows([workout,metrics,{data:[{id:'v',label:'W'}]}],'vitruve'),/catalogs/);
});
test('Two-column quick entry, including decimal commas, keeps each rep distinct',()=>{
 assert.deepEqual(manual('0,45 0,76\n0,40;0,71','m/s',2,'both'),[{avg:.45,peak:.76},{avg:.4,peak:.71}]);
 assert.throws(()=>manual('0.40 0.34','m/s',1,'both'),/lower/);
 assert.throws(()=>manual('0.45 0.75\n0.4','m/s',2,'both'),/pair/);
});

test('Validate speed suffixes copied from a phone or spreadsheet',()=>{
 assert.equal(manual('0,46 m/s\n0,39 m/s','m/s',2)[1].avg,.39);
 assert.throws(()=>manual('42 cm/s','m/s',1),/unit/);
 const h=['Rep','Mean Velocity (m/s)'],map=guess(h);
 assert.equal(convert(groups([['1','0.45 m/s']],map)[0],h,map,'m/s',1)[0].avg,.45);
 assert.throws(()=>convert(groups([['1','0.45 cm/s']],map)[0],h,map,'m/s',1),/unit/);
});
