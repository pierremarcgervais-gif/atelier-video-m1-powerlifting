// SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
// SPDX-License-Identifier: GPL-3.0-only
export const clamp=(x,a,b)=>Math.min(Math.max(x,a),b);
export const dist=([x,y],[u,v])=>Math.hypot(x-u,y-v);
export const fmt=(n,d=2)=>Number.isFinite(n)?n.toFixed(d).replace('.',','):'—';
export const phases=['start','bottom','push','top'];
export const names={squat:'Squat',bench:'Bench press',deadlift:'Deadlift',other:'Autre'};
export const votes={visible:'Conforme',risk:'À revoir',hidden:'Masqué',unknown:'Incertain'};
export const statuses={review:'À vérifier',short:'Course courte à vérifier',complete:'Complète',partial:'Partielle',skip:'Hors série'};
export const rulebook='https://www.powerlifting.sport/fileadmin/ipf/data/rules/technical-rules/english/2026_IPF_Technical_Rulebook__effective_01_March_2026__v3.pdf';
export const rulePage={squat:20,bench:22,deadlift:25};
export const criteria={
 squat:[
 ['start','Départ et commande','Position redressée, genoux verrouillés et immobilité avant « Squat ».'],
 ['bottom','Profondeur','Le dessus de la cuisse à la hanche passe strictement sous le sommet du genou. Compare le même côté.'],
 ['push','Remontée','Une seule descente, sans double rebond ni redescente pendant la remontée.'],
 ['top','Verrouillage final','Retour redressé, genoux verrouillés. Attendre immobile la commande « Rack ».'],
 ['start','Appuis et assistance','Pas de déplacement des pieds avant « Rack », ni d’aide pendant le mouvement.']
 ],
 bench:[
 ['start','Départ','Coudes verrouillés et barre immobile avant « Start ».'],
 ['bottom','Contact','Barre sur la poitrine ou l’abdomen, sans contact avec la ceinture.'],
 ['bottom','Profondeur des deux coudes','Le dessous de chaque coude atteint ou dépasse vers le bas le sommet de l’épaule correspondante. Vérifie les deux côtés.'],
 ['push','Pause et « Press »','Barre immobile sur le corps jusqu’à « Press ». Aucune durée minimale fixe.'],
 ['push','Poussée','Aucun enfoncement ou rebond pour aider, ni redescente de la barre entière.'],
 ['top','Verrouillage final','Les deux coudes verrouillés, barre immobile jusqu’à « Rack ».'],
 ['start','Points de contact','Tête, épaules et fesses en contact. Pieds à plat, mains fixes et prise réglementaire.']
 ],
 deadlift:[
 ['push','Décollage','Une fois la tentative engagée, pas de retour vers le sol avant la position finale. Aucune commande de départ.'],
 ['push','Passage des cuisses','Pas de soutien de la barre sur les cuisses. Un simple frottement est permis.'],
 ['top','Verrouillage des genoux','Genoux complètement tendus et verrouillés.'],
 ['top','Position finale','Debout droit, épaules en arrière. Deltoïde antérieur derrière la verticale de la barre. Un léger tassement pendant le retrait des épaules est permis.'],
 ['top','Immobilité et « Down »','Attendre le signal sans déplacement des pieds, puis contrôler la barre des deux mains jusqu’au sol.']
 ],
 other:[]
};
export function angle(a,b,c){
 if(!a||!b||!c||dist(a,b)<2||dist(c,b)<2)return null;
 return Math.acos(clamp(((a[0]-b[0])*(c[0]-b[0])+(a[1]-b[1])*(c[1]-b[1]))/(dist(a,b)*dist(b,c)),-1,1))*180/Math.PI;
}
export function vertical(a,b){
 if(!a||!b||dist(a,b)<2)return null;
 return Math.atan2(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]))*180/Math.PI;
}
export function bodyAngles(row,offset=0){
 const [s,e,w,h,k,a]=row.slice(offset);
 return {Coude:angle(s,e,w),Tronc:vertical(s,h),Hanche:angle(s,h,k),Genou:angle(h,k,a)};
}
// Return frame containing this presentation time, including irregular frame intervals.
export function frameAt(pts,t){
 let l=0,h=pts.length;
 while(l<h){let i=(l+h)>>1;if(pts[i]<=t+.00001)l=i+1;else h=i}
 return Math.max(0,l-1);
}
export function seekTime(pts,f){
 return pts[f]+Math.min(.002,((pts[f+1]??(pts[f]+.004))-pts[f])*.45);
}
export function poseAt(pose,f){
 if(!pose)return null;
 const n=Math.floor(pose.step/2);
 for(let j=0;j<=n;j++)for(const offset of [j,-j])if(pose.rows[f+offset])return pose.rows[f+offset];
 return null;
}
export function scaleOf(s){return s.scale?s.scale.mm/1000/dist(...s.scale.pts):null}
export function speed(points,pts,i,lo=0,hi=pts.length-1){
 if(!points[i])return null;
 // Least-squares slope over a short symmetric neighbourhood in elapsed seconds.
 let a=i,b=i;
 while(a>lo&&pts[i]-pts[a-1]<=.068)a--;
 while(b<hi&&pts[b+1]-pts[i]<=.068)b++;
 if(b-a<2){a=Math.max(lo,i-1);b=Math.min(hi,i+1)}
 let tx=0,y=0,xx=0,xy=0,n=0;
 for(let k=a;k<=b;k++){
  if(!points[k])return null;
  const t=pts[k]-pts[i];tx+=t;y+=points[k][1];xx+=t*t;xy+=t*points[k][1];n++;
 }
 return n>=2&&xx*n>tx*tx?(tx*y-n*xy)/(n*xx-tx*tx):null;
}
export function summary(state,info,r){
 if(!r)return {};
 const pts=info.pts, p=state.points, {start,bottom,push,top}=r;
 const dt=pts[top]-pts[push], a=p[push],b=p[top], m=scaleOf(state);
 const times={down:pts[bottom]-pts[start],pause:pts[push]-pts[bottom],up:dt};
 if(!a||!b||!dt)return times;
 const part=p.slice(push,top+1);
 if(part.some((q,i)=>!q||(i>0&&(pts[i+push]-pts[i+push-1]>.12||
     dist(q,part[i-1])>Math.max(info.h*.045,info.h*2.4*(pts[i+push]-pts[i+push-1]))))))return times;
 const height=a[1]-b[1];
 if(height<=0)return times;
 const vel=part.map((_,j)=>speed(p,pts,push+j,push,top));
 const peak=Math.max(...vel.filter(Number.isFinite));
 const positions=part.map(q=>q[0]);
 const crossings=[.3,.7].map(ratio=>part.findIndex(q=>a[1]-q[1]>=height*ratio));
 return {...times,height,avg:height/dt,peak,rangeX:Math.max(...positions)-Math.min(...positions),
  dx:b[0]-a[0],metric:m,mid:pts[push+crossings[1]]-pts[push+crossings[0]],
  peakFrame:push+vel.indexOf(peak),weak:part.some(q=>q[2]<.62)};
}
export function sensorSet(s,meta){
 if(s.sensor==='none'||s.lift!==meta.lift)return null;
 if(s.sensor)return meta.sensors.find(row=>row.id===s.sensor);
 return meta.sensors.length===1?meta.sensors[0]:null;
}
export function sensorRep(s,meta,r){
 const set=sensorSet(s,meta), valid=s.segments.filter(seg=>['review','complete'].includes(seg.status));
 if(!set||valid.length!==set.values.length||!valid.includes(r))return null;
 return set.values[valid.indexOf(r)];
}

export const kept=r=>['review','complete'].includes(r.status);
export function collision(segments,item,pts){
 const t=pts[item.push],end=pts[item.top];
 return segments.some(r=>(Math.abs(pts[r.push]-t)<.32||
  Math.min(pts[r.top],end)-Math.max(pts[r.push],t)>.06));
}
export function missingReps(current, proposed, pts){
 const rows=[];
 for(const r of proposed)if(!collision([...current,...rows],r,pts))rows.push(r);
 return rows;
}
export function manualRep(segments,info,f){
 if(segments.some(r=>f>=r.start&&f<=r.top))return null;
 const t=info.pts[f],at=sec=>frameAt(info.pts,sec);
 const prev=segments.filter(s=>s.push<f).at(-1),next=segments.find(s=>s.push>=f);
 const start=Math.min(f,Math.max(prev?.top??0,at(t-1.6)));
 const top=Math.min(next?(next.start>f?next.start:next.push-1):info.frames-1,at(t+1.5));
 if(top<=f||info.pts[top]-t<.10)return null;
 const item={start,bottom:f,push:f,top,status:'review',edited:true};
 return collision(segments,item,info.pts)?null:item;
}
const median=a=>{const b=a.slice().sort((x,y)=>x-y);return (b[(b.length-1)>>1]+b[b.length>>1])/2};
// A prediction must not read any measurement from the target sensor row.
// Align by the order of retained attempts only, after choosing a unique set.
function otherReps(s,info,meta,target,cleanOnly=false){
 const set=sensorSet(s,meta), attempts=s.segments.filter(kept);
 if(!set||attempts.length!==set.values.length||!attempts.includes(target))return null;
 const m=summary(s,info,target);
 if(!m.height)return null;
 const rows=[];
 for(const [i,r] of attempts.entries()){
  if(r===target)continue;
  const source=set.values[i],part=summary(s,info,r);
  if(!part.height||(cleanOnly&&part.weak)||!(source?.rom>=50&&source.rom<=1500))continue;
  rows.push({source,part,scale:source.rom/1000/part.height});
 }
 if(rows.length<2)return null;
 const centre=median(rows.map(x=>x.scale)), valid=rows.filter(x=>Math.abs(x.scale/centre-1)<=.10);
 const scales=valid.map(x=>x.scale);
 if(valid.length<2||valid.length*2<=rows.length||Math.max(...scales)/Math.min(...scales)>1.16)return null;
 return {m,valid,scale:median(scales)};
}
function scaled({m,scale,valid}){
 return {avg:m.avg*scale,scale,n:valid.length,height:m.height*scale,peak:m.peak*scale};
}
// The 1.1 estimate stays available for reproducible, paired evaluation.
export function referenceEstimate(s,info,meta,target){
 const base=otherReps(s,info,meta,target);
 return base?scaled(base):null;
}

// Centre of a consistent majority of at least two independent references.
function consensus(values,tolerance){
 if(values.length<2)return null;
 const mid=median(values),cluster=values.filter(v=>Math.abs(v-mid)<=tolerance);
 if(cluster.length<2||cluster.length*2<=values.length)return null;
 return {value:median(cluster),n:cluster.length,spread:Math.max(...cluster)-Math.min(...cluster)};
}
export function velocityEstimate(s,info,meta,target){
 const base=otherReps(s,info,meta,target,true);
 if(!base||base.m.weak)return null;
 const {m,valid:clean,scale}=base;
 const raw=scaled(base);
 const result={...raw,rawAvg:raw.avg,rawPeak:raw.peak,shift:0,timingN:0,peakN:0};
 // Time offsets are specific to the deadlift. A physical cue never moves.
 if(s.lift==='deadlift'){
  const offsets=[];
  for(const {source,part} of clean){
   const dt=source.duration-part.up;
   if(source.duration>0&&Number.isFinite(dt)&&Math.abs(dt)<=Math.min(.75,.60*part.up))offsets.push(dt);
  }
  const timing=consensus(offsets,.12);
  if(timing&&timing.n*2>clean.length&&timing.value>Math.max(.08,2/(info.fps||30),timing.spread*.75)&&
     timing.value<=Math.min(.65,.50*m.up)&&timing.spread<=.22){
   result.shift=timing.value;
   result.timingN=timing.n;
   result.timingSpread=timing.spread;
   result.avg=raw.height/(m.up+timing.value);
  }
 }
 // A peak is a local slope. Never apply a whole-rep duration offset to it.
 const gains=clean.filter(({source,part})=>source.peak>0&&part.peak>0)
  .map(({source,part})=>source.peak/(part.peak*scale));
 const peaks=consensus(gains,.09);
 if(peaks&&peaks.n*2>clean.length&&Math.abs(peaks.value-1)<=.15&&peaks.spread<=.16){
  result.peak=raw.peak*peaks.value;
  result.peakN=peaks.n;
 }
 return result;
}

// An independent retrospective baseline for a single athlete, including
// singles. No row (even of another video) on the target date may enter it.
export function profileEstimate(s,info,meta,target){
 const profile=meta.profile;
 if(!profile||s.sensor==='none'||s.lift!=='deadlift'||s.lift!==meta.lift||!meta.date||
    profile.exercise!==meta.exercise||!target||!kept(target)||!s.segments.includes(target)||
    profile.days<3||profile.n<6||profile.dates.includes(meta.date))return null;
 const m=summary(s,info,target);
 if(!m.height||m.weak||m.up<.4||m.up>5||m.height<info.h*.08||
    Math.abs(profile.shift)>m.up*.5||!(profile.rom>0))return null;
 // Avoid projecting full ROM onto a partial attempt, even before review.
 const heights=s.segments.filter(kept).map(r=>summary(s,info,r).height).filter(Boolean);
 if(Math.abs(m.height/median(heights)-1)>.15)return null;
 const distance=m.metric?m.metric*m.height:profile.rom/1000;
 if(Math.abs(distance*1000/profile.rom-1)>.15)return null;
 return {avg:distance/(m.up+profile.shift),distance,measured:!!m.metric,
  shift:profile.shift,n:profile.n,days:profile.days};
}

export function comparisonSuggestions(all,meta){
 return all.filter(m=>m.id!==meta.id&&m.date&&m.exercise===meta.exercise&&m.reps===meta.reps&&
   m.unit===meta.unit&&meta.weight&&m.weight&&Math.abs(m.weight/meta.weight-1)<=.050001)
   .sort((a,b)=>Math.abs(a.weight-meta.weight)-Math.abs(b.weight-meta.weight)||b.date.localeCompare(a.date));
}
