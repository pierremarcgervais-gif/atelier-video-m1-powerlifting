// SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
// SPDX-License-Identifier: GPL-3.0-only
// All calculations are local. An absent result means the available evidence is insufficient.
export const presets={
 squat:['Low bar squat','High bar squat','Pause squat','Paused low bar squat','Paused high bar squat','Pin squat','Tempo squat','Tempo low bar squat','Tempo high bar squat','Front squat','SSB squat','Belt squat','Box squat'],
 bench:['Comp bench','Close grip bench','Wide grip bench','Spoto press','2ct Spoto press','Larsen press','Block press','Pin press','2ct pause bench press','3ct pause bench press','Tempo bench','Touch and go bench press','Incline bench'],
 deadlift:['Sumo deadlift','Conventional deadlift','Tempo sumo deadlift','Tempo conventional deadlift','Tempo to knee sumo deadlift',...['sumo','conventional'].flatMap(s=>['off floor','mid shin','below knee','at knee','above knee'].map(p=>'Paused '+p+' '+s+' deadlift')), 'Beltless conv deadlift','Beltless sumo deadlift','Deficit deadlift','Block pull','Romanian deadlift'],
 other:[]
};
const aliases=new Map(Object.entries({'comp bench press':'comp bench','competition bench':'comp bench','close grip bench press':'close grip bench','wide grip bench press':'wide grip bench','low bar quat':'low bar squat','ssb squar':'ssb squat','conv beltless deadlift':'beltless conv deadlift','beltless conv dl':'beltless conv deadlift','tng bench press':'touch and go bench press','conv deadlift':'conventional deadlift'}));
export function variant(m){
 const name=(m.variant||m.exercise||'').trim().toLowerCase().replace(/\s+/g,' ');
 return aliases.get(name)||name;
}
export function variantLabel(m){
 const v=variant(m);
 return presets[m.lift]?.find(n=>n.toLowerCase()===v)||v.charAt(0).toUpperCase()+v.slice(1);
}
export const convert=(n,from,to)=>!Number.isFinite(n)?null:from===to?n:from==='lb'?n*.45359237:n/.45359237;
export function median(values){
 const a=values.filter(Number.isFinite).sort((x,y)=>x-y);
 return a.length?(a[(a.length-1)>>1]+a[a.length>>1])/2:null;
}
function groups(rows,key){
 const by=new Map();
 for(const row of rows){
  const k=key(row);if(!by.has(k))by.set(k,[]);
  by.get(k).push(row);
 }
 return [...by.values()];
}
const validEffort=(n,r)=>Number.isInteger(n)&&n>=1&&n<=10&&r>=5&&r<=10&&n+10-r<=12;
export function estimate(load,reps,rpe){
 if(!validEffort(reps,rpe)||!(load>0&&Number.isFinite(load)))return null;
 const steps=reps-1+10-rpe;
 return [.02,.03,.04].map(rate=>load*(1+rate*steps));
}
export function targetLoad(range,reps,rpe){
 const f=estimate(1,reps,rpe);
 return f&&range?range.map((x,i)=>x/f[2-i]):null;
}
export function series(rows,unit,source){
 const seen=new Set(),result=[];
 for(const r of [...rows].sort((a,b)=>Number(!!a.offline)-Number(!!b.offline))){
  if(r.simulation||['blind','sealed'].includes(r.trial)||!(r.weight>0)||!Number.isInteger(r.reps)||
   !['lb','kg'].includes(r.unit)||!r.date||!/^\d{4}-\d\d-\d\d$/.test(r.date)||!Number.isFinite(Date.parse(r.date)))continue;
  const load=convert(r.weight,r.unit,unit),range=estimate(load,r.reps,r.rpe);
  const id=source==='repone'?r.sensor:r.id;
  const track=r[source];
  const valid=id&&!seen.has(id)&&Array.isArray(track)&&track.length===r.reps&&track.every(v=>v>.02&&v<3);
  if(valid)seen.add(id);
  const first=valid?track[0]:null,last=valid?track.at(-1):null;
  result.push({...r,load,range,first,last,loss:valid?100*(1-last/Math.max(...track)):null});
 }
 return result.sort((a,b)=>b.date.localeCompare(a.date));
}
export function trends(rows){
 return groups(rows.filter(r=>r.range),r=>r.date).map(rs=>({date:rs[0].date,
  range:[0,1,2].map(i=>median(rs.map(r=>r.range[i])))})).sort((a,b)=>b.date.localeCompare(a.date));
}
export function recentRange(points){
 return points.length?[0,1,2].map(i=>median(points.slice(0,3).map(p=>p.range[i]))):null;
}
// A resistant fit. Distinct loads receive equal weight regardless of back-off volume.
function fit(points){
 const slopes=[];
 for(const a of points)for(const b of points)if(b.x>a.x)slopes.push((b.y-a.y)/(b.x-a.x));
 const slope=median(slopes);
 if(!Number.isFinite(slope)||slope>=0)return null;
 const intercept=median(points.map(p=>p.y-slope*p.x));
 const avg=points.reduce((s,p)=>s+p.y,0)/points.length;
 const total=points.reduce((s,p)=>s+(p.y-avg)**2,0);
 const predict=x=>slope*x+intercept;
 const r2=total>0?1-points.reduce((s,p)=>s+(p.y-predict(p.x))**2,0)/total:0;
 return {slope,intercept,predict,invert:y=>(y-intercept)/slope,r2};
}
const days=rs=>new Set(rs.map(r=>r.date)).size;
export function profile(rows){
 const raw=rows.filter(r=>r.first>0);
 const pts=groups(raw,r=>r.load.toFixed(2)).map(rs=>({x:rs[0].load,y:median(rs.map(r=>r.first))})).sort((a,b)=>a.x-b.x);
 const base={pts,count:raw.length,days:days(raw)};
 if(pts.length<4||base.days<3)return {...base,reason:'few'};
 const low=pts[0].x,high=pts.at(-1).x,line=fit(pts);
 if(high-low<.1*high)return {...base,reason:'span'};
 if(!line||line.r2<.6||line.predict(low)-line.predict(high)<.06)return {...base,reason:'scatter'};
 // Leave one full day out. This descriptive diagnostic is not a prospective guarantee.
 const errors=[];
 for(const day of groups(raw,r=>r.date)){
  const train=raw.filter(r=>r.date!==day[0].date);
  const xs=groups(train,r=>r.load.toFixed(2)).map(rs=>({x:rs[0].load,y:median(rs.map(r=>r.first))}));
  if(xs.length<3)continue;
  const alt=fit(xs);
  if(!alt||alt.r2<.5)continue;
  for(const row of day){
   const w=alt.invert(row.first);
   if(w>=Math.min(...xs.map(p=>p.x))&&w<=Math.max(...xs.map(p=>p.x)))errors.push(Math.abs(w-row.load));
  }
 }
 const singles=raw.filter(r=>r.reps===1&&r.rpe===10);
 const mvt=days(singles)>=2?median(groups(singles,r=>r.date).map(g=>median(g.map(r=>r.first)))):null;
 const max=mvt?line.invert(mvt):null;
 return {...base,line,low,high,mvt,max:max>=high*.90&&max<=high*1.10?max:null,error:errors.length>=3?median(errors):null,n:errors.length};
}
export function weightAt(fit,v){
 if(!fit.line||!(v>0))return null;
 const load=fit.line.invert(v);
 return load>=fit.low-1e-6&&load<=fit.high+1e-6?load:null;
}
// Use only prior dates. An athlete must record their own RPE before the comparison is shown.
export function neighbour(row,rows){
 if(!row?.last||!validEffort(row.reps,row.rpe))return null;
 return rows.filter(r=>r.date<row.date&&r.last>0&&validEffort(r.reps,r.rpe)
  &&variant(r)===variant(row)&&r.lift===row.lift&&r.id!==row.id&&(!r.sensor||r.sensor!==row.sensor)
  &&r.reps===row.reps&&Math.abs(row.last-r.last)<=.050001)
  .sort((a,b)=>Math.abs(row.last-a.last)-Math.abs(row.last-b.last)||b.date.localeCompare(a.date))[0]||null;
}
export function effort(row,rows){
 if(!row?.last||!validEffort(row.reps,row.rpe))return null;
 const prior=rows.filter(r=>r.date<row.date&&r.last>0&&validEffort(r.reps,r.rpe)
  &&variant(r)===variant(row)&&r.lift===row.lift&&r.id!==row.id&&(!r.sensor||r.sensor!==row.sensor)
  &&Math.abs(r.reps-row.reps)<=2);
 const pts=groups(prior,r=>r.date).map(g=>({x:median(g.map(r=>r.last)),y:median(g.map(r=>r.rpe))}));
 if(pts.length<4||new Set(pts.map(p=>p.y)).size<3)return null;
 const vs=pts.map(p=>p.x),lo=Math.min(...vs),hi=Math.max(...vs),line=fit(pts);
 if(hi-lo<.06||row.last<lo||row.last>hi||!line||line.r2<.5)return null;
 const value=line.predict(row.last);
 if(value<5||value>10)return null;
 return {value:Math.round(value*2)/2,n:pts.length};
}
