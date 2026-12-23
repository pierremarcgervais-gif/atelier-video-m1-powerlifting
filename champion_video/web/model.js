// SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
// SPDX-License-Identifier: GPL-3.0-only
// 1.3 stays frozen for paired replay. A velocity never sees its target sensor row.
import {summary,kept,sensorSet,profileEstimate as profile13} from './metrics.js';
import {velocityEstimate as previous,frameSensitivity as previousRange} from './precision.js';
export {intervalCheck} from './precision.js';

const median=values=>{
 const a=values.slice().sort((x,y)=>x-y);
 return (a[(a.length-1)>>1]+a[a.length>>1])/2;
};
function interval(s,info,r){
 const p=s.points,y=p[r.push][1],dy=y-p[r.top][1],pts=info.pts;
 const crossing=level=>{
  const goal=y-level*dy;
  for(let i=r.push+1;i<=r.top;i++){
   const a=p[i-1][1],b=p[i][1];
   if(a>goal&&b<=goal)return pts[i-1]+(pts[i]-pts[i-1])*(a-goal)/(a-b);
  }
  return NaN;
 };
 const t0=crossing(.15),t1=crossing(.9);
 return {t0,t1,span:t1-t0};
}

function peers(s,info,meta,r,b){
 const set=sensorSet(s,meta),rows=[];
 for(const [i,ref] of s.segments.filter(kept).entries()){
  if(ref===r)continue;
  const m=summary(s,info,ref),q=set.values[i];
  if(!m.height||m.weak||!(q?.rom>=50&&q.rom<=1500)||Math.abs(q.rom/1000/m.height/b.scale-1)>.10)continue;
  rows.push({ref,m,q});
 }
 return rows;
}

function timing(s,info,r,b,refs){
 const mid=interval(s,info,r),up=info.pts[r.top]-info.pts[r.push];
 if(!(mid.span>.2&&mid.span<up))return null;
 const delays=[];
 for(const {ref,m,q} of refs){
  const {span}=interval(s,info,ref);
  if(!(span>.2&&span<m.up&&q.duration>span))continue;
  if(Math.abs(q.duration-m.up)>Math.min(.95,.85*m.up))continue;
  delays.push(q.duration-span);
 }
 if(delays.length<2)return null;
 const centre=median(delays),good=delays.filter(d=>Math.abs(d-centre)<=.16);
 if(good.length<2||good.length*2<=refs.length)return null;
 const margin=median(good),spread=Math.max(...good)-Math.min(...good);
 const duration=mid.span+margin,shift=duration-up;
 if(spread>.30||shift<=Math.max(.06,2/(info.fps||30))||shift>Math.min(.90,.8*up))return null;
 // Reject changes that depend strongly on the exact choice of crossing.
 if(Math.abs(duration-b.central.duration)>.10)return null;
 return {...mid,margin,duration,shift,spread,n:good.length,lower:15};
}

// Keep the same time support as the original derivative. Taper the
// influence of frames further away from a fast, isolated maximum.
export function taperedPeak(s,info,r){
 const {push:lo,top:hi}=r,p=s.points,t=info.pts;
 if(!(hi>lo&&t[hi]-t[lo]>.14))return null;
 let peak=0,frame=null;
 for(let i=lo;i<=hi;i++){
  if(!p[i]||p[i][2]<.62)return null;
  let j=i;while(j>lo&&t[i]-t[j-1]<.068)j--;
  let w=0,x=0,y=0,x2=0,xy=0,count=0;
  for(;j<=hi&&t[j]-t[i]<.068;j++){
   if(!p[j])return null;
   const dt=t[j]-t[i],h=-p[j][1],weight=1-Math.abs(dt)/.068;
   w+=weight;x+=weight*dt;y+=weight*h;x2+=weight*dt*dt;xy+=weight*h*dt;count++;
  }
  const denom=w*x2-x*x;
  if(count<3||denom<1e-12)continue;
  const v=(w*xy-x*y)/denom;
  if(v>peak){peak=v;frame=i}
 }
 return frame!=null?{peak,frame}:null;
}
function fastSquat(s,info,r,b,refs){
 const speeds=refs.filter(({q,m})=>q.peak>0&&m.peak>0).map(({m})=>m.peak*b.scale);
 if(speeds.length<2||b.rawPeak<=1.25*median(speeds))return null;
 const result=taperedPeak(s,info,r);
 if(!result||Math.abs(result.peak*b.scale/b.rawPeak-1)>.10)return null;
 return {peak:result.peak*b.scale,peakFrame:result.frame,peakPolicy:'tapered'};
}

export function velocityEstimate(s,info,meta,r){
 const b=previous(s,info,meta,r);
 if(!b)return null;
 const e={...b,avg13:b.avg,peak13:b.peak};
 if(s.lift==='squat'&&b.peakPolicy==='outside'){
  const peak=fastSquat(s,info,r,b,peers(s,info,meta,r,b));
  if(peak)Object.assign(e,peak);
 }
 if(b.central){
  const central=timing(s,info,r,b,peers(s,info,meta,r,b));
  if(central)Object.assign(e,{central,avg:b.height/central.duration,shift:central.shift,
     timingN:central.n,timingSpread:central.spread});
 }
 return e;
}

export function profileEstimate(s,info,meta,r){
 const b=profile13(s,info,meta,r);
 if(!b||!(meta.profile.centralRatio>1&&meta.profile.centralRatio<5)||
    !/^(sumo (deadlift|dl)|deadlift sumo)$/i.test(meta.exercise.trim()))return b;
 const span=interval(s,info,r).span,central=span*meta.profile.centralRatio;
 const total=b.distance/b.avg;
 if(!(span>.2)||Math.abs(central/total-1)>.30)return b;
 const dt=(central+total)/2;
 return {...b,avg:b.distance/dt,avg13:b.avg,combined:true,shift:dt-(info.pts[r.top]-info.pts[r.push])};
}

export function frameSensitivity(s,info,r,e){
 if(e?.central?.lower!==15)return previousRange(s,info,r,e);
 if(r.push<1||r.top+1>=info.pts.length||r.top-r.push<4)return null;
 const values=[];
 for(const a of [-1,0,1])for(const b of [-1,0,1]){
  const alt={...r,push:r.push+a,top:r.top+b},m=summary(s,info,alt);
  if(!m.height||m.weak)return null;
  const dt=interval(s,info,alt).span+e.central.margin;
  if(!(dt>0))return null;
  values.push(m.height*e.scale/dt);
 }
 return {low:Math.min(...values),high:Math.max(...values)};
}
