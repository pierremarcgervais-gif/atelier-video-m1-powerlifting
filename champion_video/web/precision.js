// SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
// SPDX-License-Identifier: GPL-3.0-only
// Estimation 1.3. Keep the 1.2 implementation for paired checks on identical traces.
import {summary,kept,velocityEstimate as preceding,sensorSet,frameAt,sensorRep} from './metrics.js';
import {frameSensitivity as simpleRange} from './reliability.js';

const median=xs=>{
 const a=xs.slice().sort((x,y)=>x-y);
 return .5*(a[(a.length-1)>>1]+a[a.length>>1]);
};
const sumo=meta=>/^(sumo (deadlift|dl)|deadlift sumo)$/i.test(meta.exercise?.trim());
function crossing(s,info,r,level){
 const y=s.points[r.push][1],dy=y-s.points[r.top][1],goal=y-level*dy;
 for(let i=r.push+1;i<=r.top;i++){
  const a=s.points[i-1][1],b=s.points[i][1];
  if(a>goal&&b<=goal)return info.pts[i-1]+(info.pts[i]-info.pts[i-1])*(a-goal)/(a-b);
 }
 return NaN;
}
function midTime(s,info,r){
 const t0=crossing(s,info,r,.1),t1=crossing(s,info,r,.9);
 return {t0,t1,span:t1-t0};
}

// Filter support again after 1.2 scale selection. The target row is never read.
function support(s,info,meta,r,scale){
 const set=sensorSet(s,meta),rows=[];
 for(const [index,ref] of s.segments.filter(kept).entries()){
  if(r===ref)continue;
  const v=summary(s,info,ref),q=set.values[index];
  if(!q||!v.height||v.weak||!(q.rom>=50&&q.rom<=1500)||Math.abs(q.rom/1000/v.height/scale-1)>.10)continue;
  rows.push({v,q,r:ref});
 }
 return rows;
}

function sumoTiming(s,info,r,m,refs){
 // Predict time outside the central 80% from the other rises. The optical
 // endpoints and the sensor can cover different parts of the effort.
 const mid=midTime(s,info,r);
 if(!(mid.span>.2&&mid.span<m.up))return null;
 const samples=[];
 for(const row of refs){
  const part=midTime(s,info,row.r);
  const duration=row.q.duration;
  if(!(part.span>.2&&part.span<row.v.up&&duration>part.span))continue;
  if(Math.abs(duration-row.v.up)>Math.min(.95,.85*row.v.up))continue;
  samples.push(duration-part.span);
 }
 if(samples.length<2)return null;
 const centre=median(samples);
 const cluster=samples.filter(x=>Math.abs(x-centre)<=.16);
 if(cluster.length<2||cluster.length*2<=refs.length)return null;
 const margin=median(cluster),spread=Math.max(...cluster)-Math.min(...cluster);
 const duration=mid.span+margin,shift=duration-m.up;
 if(spread>.30||shift<=Math.max(.06,2/(info.fps||30))||shift>Math.min(.90,.80*m.up))return null;
 return {...mid,margin,duration,shift,spread,n:cluster.length};
}
function squatPeak(b,refs){
 const fallback=peakPolicy=>({peak:b.rawPeak,peakN:0,peakPolicy});
 if(!b.peakN)return fallback('scale');
 // Keep the 1.2 gain if all references agree and the target is near their centre.
 const all=refs.filter(({q,v})=>q.peak>0&&v.peak>0);
 const residuals=all.map(({q,v})=>q.peak-v.peak*b.scale);
 if(all.length===b.peakN&&residuals.every(x=>x*(b.peak-b.rawPeak)>0)&&
    Math.abs(b.rawPeak/median(all.map(({v})=>v.peak*b.scale))-1)<=.25)
  return {peak:b.peak,peakN:b.peakN,peakPolicy:'series'};
 // Local comparison. Do not transfer the overall ratio to a much faster rise.
 const peers=refs.filter(({q,v})=>q.peak>0&&v.peak>0&&Math.abs(b.rawPeak/(v.peak*b.scale)-1)<=.25);
 const n=peers.length;
 if(n<2)return fallback('outside');
 const deltas=peers.map(({q,v})=>q.peak-v.peak*b.scale);
 const centre=median(deltas),mad=median(deltas.map(x=>Math.abs(x-centre)));
 if(deltas.filter(x=>x*centre>0).length*3<2*n)return fallback('mixed');
 if(Math.abs(centre)<Math.max(.005,mad)||Math.abs(centre)>.15*b.rawPeak)return fallback('small');
 // Two neutral observations damp the correction when support is sparse.
 return {peak:b.rawPeak+centre*n/(n+2),peakN:n,peakPolicy:'local'};
}

export function velocityEstimate(s,info,meta,r){
 const b=preceding(s,info,meta,r);
 if(!b)return null;
 const e={...b,previousAvg:b.avg,previousPeak:b.peak,peakPolicy:b.peakN?'series':'scale'};
 const isSumo=s.lift==='deadlift'&&sumo(meta);
 if(!isSumo&&s.lift!=='squat')return e;
 const refs=support(s,info,meta,r,b.scale);
 if(isSumo){
  const timing=sumoTiming(s,info,r,summary(s,info,r),refs);
  if(timing)Object.assign(e,{avg:b.height/timing.duration,shift:timing.shift,timingN:timing.n,
   timingSpread:timing.spread,central:timing});
 }
 if(s.lift==='squat')Object.assign(e,squatPeak(b,refs));
 return e;
}

export function frameSensitivity(state,info,r,e){
 if(!e?.central)return simpleRange(state,info,r,e);
 if(r.push<1||r.top+1>=info.pts.length||r.top-r.push<4)return null;
 const values=[];
 for(const a of [-1,0,1])for(const b of [-1,0,1]){
  const alt={...r,push:r.push+a,top:r.top+b};
  const m=summary(state,info,alt);
  if(!m.height||m.weak)return null;
  const dt=midTime(state,info,alt).span+e.central.margin;
  if(!(dt>0))return null;
  values.push(m.height*e.scale/dt);
 }
 return {low:Math.min(...values),high:Math.max(...values)};
}

// Post-measurement check only. Changing the target RepOne row may change
// this diagnostic, never an estimate, a frame marker or the scale.
export function intervalCheck(s,info,meta,r,e){
 if(s.lift!=='deadlift'||!r||!e)return null;
 const q=sensorRep(s,meta,r),m=summary(s,info,r);
 if(!m.height||m.weak||!(q?.duration>0&&q.rom>0&&q.avg>0))return null;
 if(m.up-q.duration<.15||q.rom>e.height*1000*.9)return null;
 const ts=info.pts[r.top]-q.duration,frame=frameAt(info.pts,ts);
 if(frame<r.push||frame>=r.top)return null;
 const dt=info.pts[frame+1]-info.pts[frame];
 if(!(dt>0))return null;
 const y0=s.points[frame][1],y1=s.points[frame+1][1];
 const y=y0+(y1-y0)*(ts-info.pts[frame])/dt;
 const height=(y-s.points[r.top][1])*e.scale;
 if(height<=0||height>e.height)return null;
 const end=info.pts[r.push]+q.duration,i=frameAt(info.pts,end);
 if(i>=r.top||!(info.pts[i+1]>info.pts[i]))return null;
 const yEnd=s.points[i][1]+(s.points[i+1][1]-s.points[i][1])*(end-info.pts[i])/(info.pts[i+1]-info.pts[i]);
 const first=(s.points[r.push][1]-yEnd)*e.scale;
 const error=height*1000-q.rom,firstError=first*1000-q.rom;
 return {ts,frame,height,avg:height/q.duration,earlyHeight:first,error,firstError,
  skipped:1-height/e.height,consistent:Math.abs(error)<=.08*q.rom&&Math.abs(error)<Math.abs(firstError)};
}
