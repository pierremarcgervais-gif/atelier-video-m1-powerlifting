// SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
// SPDX-License-Identifier: GPL-3.0-only
// Matched comparisons on the same trace, alongside the predictions saved
// before revealing the current day's sensor readings.
import {referenceEstimate,kept,sensorRep,summary} from './metrics.js';
import {velocityEstimate as baseline} from './precision.js';
import {velocityEstimate as current} from './model.js';

export function evaluate(s,info,meta){
 return s.segments.filter(kept).map((r,i)=>{
  const a=referenceEstimate(s,info,meta,r),b=baseline(s,info,meta,r),e=current(s,info,meta,r);
  const q=sensorRep(s,meta,r),v=summary(s,info,r);
  return {rep:i+1,avg:q?.avg,peak:q?.peak,seconds:v.up,pixels:v.height,weak:v.weak,
   avg11:a?.avg,peak11:a?.peak,avg13:b?.avg,peak13:b?.peak,
   avgNow:e?.avg,peakNow:e?.peak,policy:e?.peakPolicy,lower:e?.central?.lower,
   duration:q?.duration,rom:q?.rom,romEst:e?.height?1000*e.height:null};
 });
}
export function replay(row){
 if(row.phase!=='paired'||!row.reading||row.forecasts.length!==row.reading.values.length)return [];
 const s={lift:row.labels.lift,segments:[],points:[],sensor:row.reading.id,scale:row.scale};
 const info={...row.geometry,pts:[]};
 for(const path of row.trace){
  const push=info.pts.length;
  for(let i=0;i<path.t.length;i++){info.pts.push(path.t[i]);s.points.push(path.p[i]??null)}
  s.segments.push({start:push,bottom:push,push,top:info.pts.length-1,status:'review'});
 }
 info.frames=info.pts.length;
 return evaluate(s,info,{...row.labels,sensors:[row.reading]}).map((v,i)=>{
  const before=row.forecasts[i];
  return {...v,...row.labels,key:row.key,set:row.reading.number,sealed:row.sealed,paired:row.paired,
   method:before.method,reason:before.reason,avgBlind:before.avg,peakBlind:before.peak};
 });
}
export const measured=x=>Number.isFinite(x)&&x>0;
export function stats(rows,field,truth){
 const valid=rows.filter(r=>measured(r[field])&&measured(r[truth]));
 if(!valid.length)return {n:0};
 const errors=valid.map(r=>r[field]-r[truth]),abs=errors.map(Math.abs).sort((a,b)=>a-b);
 const n=abs.length,mean=xs=>xs.reduce((a,b)=>a+b,0)/n;
 return {n,days:new Set(valid.map(r=>r.date)).size,mae:mean(abs),bias:mean(errors),
  median:(abs[(n-1)>>1]+abs[n>>1])/2,worst:abs.at(-1),within:abs.filter(v=>v<=.020000001).length};
}
export function paired(rows,truth){
 const fields=['11','13','Now'].map(v=>truth+v);
 const common=rows.filter(r=>[truth,...fields].every(k=>measured(r[k])));
 return fields.map(field=>stats(common,field,truth));
}
export function csvData(rows){
 const fields=['date','lift','exercise','weight','unit','set','rep','sealed','paired','method','reason',
  'avgBlind','avg','avg11','avg13','avgNow','peakBlind','peak','peak11','peak13','peakNow','seconds','rom','duration','policy'];
 const safe=v=>typeof v==='number'?(Number.isFinite(v)?String(+v.toFixed(5)).replace('.',','):''):
  '"'+String(v??'').replace(/^[\s]*[=+@-]/,"'$&").replaceAll('"','""')+'"';
 return '\ufeff'+[fields.join(';'),...rows.map(row=>fields.map(k=>safe(row[k])).join(';'))].join('\r\n');
}
