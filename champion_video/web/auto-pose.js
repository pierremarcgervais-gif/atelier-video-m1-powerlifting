// SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
// SPDX-License-Identifier: GPL-3.0-only
// Automatic review uses transient landmarks only. No writes to the manual posture track.
import {dist,frameAt,seekTime,kept} from './metrics.js';
const ids=[11,13,15,23,25,27,31,12,14,16,24,26,28,32];
const rotations=[0,1,-1];
const alive=(ok)=>{if(!ok())throw new DOMException('Cancelled','AbortError')};

export function keyFrames(info,segments,lift){
 const all=new Set(),pts=info.pts;
 for(const r of segments.filter(kept)){
  const add=(frame,offsets)=>offsets.forEach(t=>all.add(frameAt(pts,pts[frame]+t+.00001)));
  if(lift!=='deadlift'){
   add(r.start,[-.24,-.16,-.08,0]);
   add(r.bottom,[-.10,-.05,0,.05,.10]);
   if(pts[r.push]-pts[r.bottom]>.15)add(r.push,[-.12,-.06,0]);
  }
  add(r.top,[-.04,0,.07,.14,.21,.28]);
 }
 return [...all].sort((a,b)=>a-b);
}

export function mapBody(landmarks,turn,w,h){
 return ids.map(i=>{
  const a=landmarks[i];
  if(!a)return null;
  let x=a.x,y=a.y;
  if(turn===1)[x,y]=[y,1-x];
  if(turn===-1)[x,y]=[1-y,x];
  const score=Math.min(1,a.visibility??0,a.presence??1);
  return score>=.55&&x>=0&&x<=1&&y>=0&&y<=1?[x*w,y*h,score]:null;
 });
}

// Require a plausible torso and joint chain relative to the tracked plate.
// Perspective and camera distance vary. A second plausible body means abstention.
export function subject(candidates,lift,point,info){
 const bench=lift==='bench',limit=Math.max(info.w,info.h);
 const qualified=[];
 for(const row of candidates){
  const scores=[],accepted=Array(14).fill(null);
  for(const offset of [0,7]){
   const [s,e,w,h,k,a]=row.slice(offset);
   if(!s||!h||Math.min(s[2],h[2])<.6)continue;
   const length=dist(s,h);
   if(length<limit*.105||length>limit*.62)continue;
   if(bench){
    if(Math.abs(s[0]-h[0])<.72*length||!e)continue;
   }else if(h[1]-s[1]<.25*length||(!k&&lift!=='deadlift'))continue;
   const chain=bench?[s,e,w]:[h,k,a];
   const anchor=bench?(w||e):lift==='squat'?s:(w||h);
   if(point&&(Math.abs(anchor[1]-point[1])>length*(lift==='deadlift'&&!w?1.3:.85)||
              Math.abs(anchor[0]-point[0])>length*2.35))continue;
   if(chain[1]&&dist(chain[0],chain[1])<.16*length)continue;
   if(chain[1]&&chain[2]&&dist(chain[1],chain[2])<.16*length)continue;
   for(let i=offset;i<offset+7;i++)accepted[i]=row[i]||null;
   scores.push(Math.min(...chain.map(q=>q?.[2]??.45)));
  }
  if(scores.length)qualified.push({row:accepted,score:Math.max(...scores)+.04*scores.length});
 }
 return qualified.length>1?{ambiguous:true}:qualified[0]||null;
}
function loadFrame(video,kind,value){
 return new Promise((resolve,reject)=>{
  let timer;
  const done=ok=>{
   clearTimeout(timer);video.onloadeddata=null;video.onerror=null;video.onseeked=null;
   if(ok)resolve();else reject(Error('video'));
  };
  video.onerror=()=>done(false);
  timer=setTimeout(()=>done(false),9000);
  if(kind==='src')video.onloadeddata=()=>done(true);
  else video.onseeked=()=>done(true);
  video[kind]=value;
 });
}
export function scanKey(p){
 return [p.info.sha,p.state.lift,...p.state.segments.map(r=>[r.start,r.bottom,r.push,r.top,kept(r)].join(','))].join('|');
}
// Sample only the central field. Very dark or blown-out camera frames are unusable.
export function exposure(rgba){
 let low=0,high=0,count=0;
 for(let i=0;i+3<rgba.length;i+=4){
  const y=rgba[i]*.213+rgba[i+1]*.715+rgba[i+2]*.072;
  count++;if(y<20)low++;if(y>241)high++;
 }
 if(!count)return null;
 return low/count>.87?'dark':high/count>.87?'bright':null;
}
export async function scanPose(p,valid,progress){
 const {info,state}=p,frames=keyFrames(info,state.segments,state.lift);
 const rows={},blocked={},orientation={};
 const sample=document.createElement('canvas');sample.width=48;sample.height=36;
 const field=sample.getContext('2d',{willReadFrequently:true});
 const v=document.createElement('video');
 const canv=document.createElement('canvas'),ctx=canv.getContext('2d',{alpha:false});
 v.muted=true;v.preload='auto';v.playsInline=true;
 let detector;
 try{
  const {FilesetResolver,PoseLandmarker}=await import('/vision/vision_bundle.mjs');
  alive(valid);
  const engine=await FilesetResolver.forVisionTasks('/vision');
  detector=await PoseLandmarker.createFromOptions(engine,{baseOptions:{modelAssetPath:'/vision/pose.task',delegate:'CPU'},
   runningMode:'IMAGE',numPoses:2,minPoseDetectionConfidence:.42,minPosePresenceConfidence:.45});
  alive(valid);
  await loadFrame(v,'src',p.video.src);
  const order=state.lift==='bench'?[...rotations]:[0];
  for(let n=0;n<frames.length;n++){
   const frame=frames[n];
   alive(valid);
   await loadFrame(v,'currentTime',seekTime(info.pts,frame));
   alive(valid);
   field.drawImage(v,v.videoWidth*.1,v.videoHeight*.1,v.videoWidth*.8,v.videoHeight*.8,0,0,48,36);
   const problem=exposure(field.getImageData(0,0,48,36).data);
   if(problem){blocked[frame]=problem;progress(n+1,frames.length,frame);continue}
   let best=null,bestTurn=0;
   for(const turn of order){
    let image=v;
    if(turn!==0){
     canv.width=v.videoHeight;canv.height=v.videoWidth;
     if(turn>0)ctx.setTransform(0,1,-1,0,canv.width,0);
     else ctx.setTransform(0,-1,1,0,0,canv.height);
     ctx.drawImage(v,0,0);image=canv;
    }
    const result=detector.detect(image);
    const candidates=result.landmarks.map(l=>mapBody(l,turn,info.w,info.h));
    const found=subject(candidates,state.lift,state.points[frame],info);
    if(found?.ambiguous){blocked[frame]='multiple';best=null;break}
    if(found&&(!best||found.score>best.score)){best=found;bestTurn=turn}
    if(best?.score>.91)break;
   }
   if(best){
    rows[frame]=best.row;orientation[frame]=bestTurn;
    if(bestTurn!==order[0])order.unshift(...order.splice(order.indexOf(bestTurn),1));
   }else if(!blocked[frame])blocked[frame]='hidden';
   progress(n+1,frames.length,frame);
  }
  return {rows,blocked,orientation,step:1,frames:frames.length};
 }finally{
  detector?.close();v.removeAttribute('src');v.load();canv.width=canv.height=1;
 }
}
