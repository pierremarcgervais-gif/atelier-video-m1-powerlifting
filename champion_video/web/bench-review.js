// SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
// SPDX-License-Identifier: GPL-3.0-only
import {kept,summary,sensorRep} from './metrics.js';

function median(values){
 const sorted=values.slice().sort((a,b)=>a-b);
 const m=sorted.length>>1;
 return sorted.length?(sorted[m]+sorted[sorted.length-1-m])/2:0;
}

// A second effort is a navigation cue. Never extend the measured interval,
// merge attempts across a tracking gap, or declare a competition result.
export function secondEffort({points,segments},info,index){
 const r=segments[index],{pts}=info;
 if(!r||r.status!=='short'||!points?.[r.top]||!points[r.push])return null;
 const spans=segments.slice(0,index).filter(kept)
   .map(v=>points[v.push]?.[1]-points[v.top]?.[1]).filter(x=>x>info.h*.05);
 if(spans.length<2)return null;
 const span=median(spans),start=points[r.push][1],peak=points[r.top][1];
 if(start-peak<.3*span||start-peak>.8*span)return null;
 const end=segments[index+1]?.start??points.length;
 let turn=r.top,again=-1;
 for(let j=r.top+1;j<end && pts[j]-pts[r.top]<=4;j++){
  const p=points[j];
  if(!p||p[2]<.5||pts[j]-pts[j-1]>.12)break;
  if(p[1]>=start-.08*span)break;
  if(again<0&&p[1]>points[turn][1])turn=j;
  if(points[turn][1]-peak<.16*span||pts[j]-pts[turn]<.18)continue;
  if(start-p[1]>=.86*span&&(again<0||p[1]<points[again][1]))again=j;
  if(again>=0&&pts[j]-pts[again]>.28)break;
 }
 return again<0?null:{turn,again};
}

// An upper hold needs a continuous view of the plate followed by a
// descent. Neither an idle timer nor a missing point proves a lockout.
function upperHold({points},info,row,next,i){
 const {pts}=info,first=row.top,last=next.push;
 if(!kept(row)||!kept(next)||!points?.[first]||!points[row.push]||!points[last]||
    pts[last]-pts[first]<1.2)return null;
 const [x,y]=points[first],span=points[row.push][1]-y;
 if(!(span>info.h*.05)||points[last][1]-y<span*.60)return null;
 let end=first;
 // Stop the clock when the bar leaves a narrow band around the top.
 // Require a real descent just afterwards, even on slow tempo sets.
 for(let f=first;f<=last;f++){
  const q=points[f];
  if(!q||!(q[2]>=.62)||(f>first&&(!(pts[f]>pts[f-1])||pts[f]-pts[f-1]>.12)))return null;
  if(f>first&&Math.abs(q[1]-points[f-1][1])>span*Math.max(.12,3.2*(pts[f]-pts[f-1])))return null;
  if(Math.abs(q[0]-x)>.27*span||q[1]<y-.08*span)return null;
  if(q[1]>y+.20*span){
   if(pts[f]-pts[end]>.85||pts[f]-pts[end]<.04||pts[end]-pts[first]<1)return null;
   // Reject a progressive descent that never settles at the top.
   const ys=points.slice(first,end+1).map(p=>p[1]);
   if(Math.abs(median(ys.slice(-Math.ceil(ys.length/4)))-median(ys.slice(0,Math.ceil(ys.length/4))))>.085*span)return null;
   return {i,first,end,seconds:pts[end]-pts[first]};
  }
  // Allow the plate to settle below its highest pixel, but stop
  // before a sustained drop. A slow descent is not a stationary pause.
  if(q[1]<=y+.13*span){
   let prev=f;
   while(prev>first && pts[f]-pts[prev]<.23)prev--;
   if(q[1]-points[prev][1]<.045*span)end=f;
  }
 }
 return null;
}

export function benchIndex(state,info){
 const rows=state.segments;
 if(state.lift!=='bench'||!rows.length)return null;
 const short=[],jumps=[],gaps=[],holds=[];
 const span=(r,i)=>info.pts[r.push]-info.pts[rows[i-1].push];
 const period=median(rows.slice(1).map((r,i)=>span(r,i+1)).filter(n=>n>0));
 rows.forEach((row,i)=>{
  if(i===0||(i+1)%5===0||i===rows.length-1)jumps.push(i);
  if(row.status==='short'||row.status==='partial')short.push(i);
  const hold=i&&upperHold(state,info,rows[i-1],row,i);
  if(hold)holds.push(hold);
  if(i&&rows.length>=6&&period>0&&span(row,i)>1.7*period&&
     info.pts[row.push]-info.pts[rows[i-1].top]>period){
   gaps.push({i,frame:rows[i-1].top,seconds:span(row,i)});
  }
 });
 return {jumps,short,gaps,holds,retained:rows.filter(kept).length};
}

// These are video timestamps. Never infer elbow lockout or a judge's
// command from a plateau. Do not expose data from a concealed trial.
export function pressWindow(p,{lang,fmt,btn}){
 const {state:s,info,index:i,id}=p,r=s.segments[i];
 if(s.lift!=='bench'||!r||!kept(r)||!s.points?.length||['blind','sealed'].includes(p.meta?.trial))return '';
 const v=summary(s,info,r),from=info.pts[r.push],to=info.pts[r.top];
 if(!v.height||v.weak||!(to>from))return '';
 const jump=(f,label)=>btn('cueJump',label+' · '+fmt(info.pts[f],3)+' s',`data-f="${f}" data-slot="${id}"`,'quiet');
 return `<div class="cell" data-press-window="${id}">
  <strong>${lang('Poussée','Press')} R${i+1} · ${fmt(to-from,3)} s</strong>
  <div class="line">${jump(r.push,lang('Début','Start'))}${jump(r.top,lang('Fin','End'))}</div>
  <small>${lang('Vérifie le départ de la barre et son premier sommet. Le maintien en haut est séparé.','Check when the bar starts rising and first reaches the top. Time held at the top is separate.')}</small>
 </div>`;
}

export function benchPanel(p,{btn,lang,fmt,group}){
 const activePress=pressWindow(p,{lang,fmt,btn});
 const {state:s,info,id,index}=p;
 const report=benchIndex(s,info);
 if(!report||(!report.short.length&&!report.holds.length&&s.segments.length<6))return activePress;
 const {jumps,short,gaps,holds,retained}=report;
 const jump=(i,label,style)=>btn('rep',label,`data-i="${i}" data-slot="${id}"`,style);
 const see=(frame,label)=>btn('cueJump',label,`data-f="${frame}" data-slot="${id}"`,'quiet');
 let html=`<div class="line">${jumps.map(i=>jump(i,'R'+(i+1),index===i?'on':'quiet')).join('')}</div>`;
 if(short.length){
  html+=`<p class="amber">${lang('Passages courts ou partiels exclus du compte','Short or partial presses excluded from the count')}</p>
   <div class="line">${short.map(i=>jump(i,'R'+(i+1)+' ?',i===index?'on':'quiet')).join('')}</div>`;
  const extra=secondEffort(s,info,index);
  if(extra){
   html+=`<p>${lang('La barre semble redescendre avant une seconde poussée. Vérifie les images. Le temps de la reprise reste séparé.','The bar appears to dip before a second effort. Check the footage. The extra time stays separate.')}</p>
    <div class="line">${see(extra.turn,lang('Reprise possible','Possible second effort'))}${see(extra.again,lang('Retour en haut','Return to top'))}</div>`;
  }
 }
 if(holds.length){
  html+=`<p><strong>${lang('Pauses en haut','Top holds')}</strong> · ${fmt(holds.reduce((t,h)=>t+h.seconds,0),1)} s ${lang('au total','total')}</p>
   <p>${lang('Barre près du sommet pendant au moins 1 s. La vidéo seule ne confirme pas le verrouillage des coudes.','Bar near the top for at least 1 s. Video alone cannot confirm elbow lockout.')}</p>
   ${holds.map(h=>`<div class="line">${see(h.first,'R'+h.i+' · '+fmt(h.seconds,1)+' s')}${see(h.end,lang('Revoir la descente','Review descent')+' → R'+(h.i+1))}</div>`).join('')}`;
 }
 if(gaps.length){
  html+=`<p>${lang('Intervalle long entre deux départs de poussée. Vérifie le passage complet.','Long gap between press starts. Review the full interval.')}</p>
  <div class="line">${gaps.map(g=>see(g.frame,'R'+g.i+' → R'+(g.i+1)+' · '+fmt(g.seconds,1)+' s')).join('')}</div>`;
 }
 return activePress+group(lang('Bench · Montées retenues','Bench · Counted presses')+' '+retained+' / '+s.segments.length,html);
}

// Keep geometric scale and sensor-assisted estimates in separate columns.
// A missing or weak trace contributes no error, even when a duration exists.
export function benchAgreement(p,estimates){
 const {state:s,info,meta:m}=p;
 if(s.lift!=='bench'||['blind','sealed'].includes(m.trial))return null;
 const rows=[];
 s.segments.forEach((r,i)=>{
  if(!kept(r))return;
  const sensor=sensorRep(s,m,r);
  if(!sensor)return;
  const v=summary(s,info,r);
  const good=v.height>0&&!v.weak;
  const video=good&&v.metric>0?{avg:v.avg*v.metric,peak:v.peak*v.metric}:null;
  rows.push({i,sensor,video,assisted:good?estimates[i]:null,time:good?{duration:v.up}:null});
 });
 if(!rows.length)return null;
 function stats(source,key){
  const pairs=[];
  for(const row of rows){
   const a=row[source]?.[key],b=row.sensor[key];
   if(Number.isFinite(a)&&a>0&&Number.isFinite(b)&&b>0)pairs.push({i:row.i,diff:a-b});
  }
  if(!pairs.length)return null;
  const worst=pairs.reduce((a,b)=>Math.abs(b.diff)>Math.abs(a.diff)?b:a);
  const mean=fn=>pairs.reduce((sum,v)=>sum+fn(v.diff),0)/pairs.length;
  return {n:pairs.length,mae:mean(Math.abs),bias:mean(d=>d),worst};
 }
 const errors=source=>({avg:stats(source,'avg'),peak:stats(source,'peak')});
 return {n:rows.length,timing:stats('time','duration'),video:errors('video'),assisted:errors('assisted')};
}

export function benchComparison(p,estimates,{lang,fmt,btn}){
 const data=benchAgreement(p,estimates);
 if(!data)return '';
 const signed=n=>(n>0?'+':'')+fmt(n,3);
 const block=(stats,label,note)=>{
  if(!stats.avg&&!stats.peak)return '';
  function line(item,name){
   if(!item)return '';
   const {n,mae,bias,worst}=item;
   return `<p><strong>${name} · ${fmt(mae,3)} m/s</strong> · ${n}/${data.n}<br>
    ${lang('Biais','Bias')} ${signed(bias)} m/s · ${lang('Écart maximal','Largest gap')}
    ${btn('rep','R'+(worst.i+1)+' · '+signed(worst.diff)+' m/s',`data-i="${worst.i}" data-slot="${p.id}"`,'quiet')}</p>`;
  }
  return `<div class="cell"><strong>${label}</strong>${line(stats.avg,lang('Moyenne','Mean'))}${line(stats.peak,lang('Pic','Peak'))}<p>${note}</p></div>`;
 };
 const video=block(data.video,lang('Vidéo avec échelle','Scaled video'),
  lang('Avec la distance étalonnée dans la vidéo.','Uses the distance calibrated in the video.'));
 const assisted=block(data.assisted,lang('Estimation avec RepOne','RepOne-assisted estimate'),
  lang('Utilise les autres répétitions de la série. La répétition évaluée est exclue du calcul.','Uses the other reps in this set. The rep being evaluated is left out of the estimate.'));
 const time=data.timing;
 const ms=(d,signed=false)=>((signed&&Math.round(d*1000)>0)?'+':'')+Math.round(d*1000)+' ms';
 const timing=time?`<div class="cell" data-press-error="${p.id}"><strong>${lang('Durée de poussée','Press duration')} · ${ms(time.mae)}</strong> · ${time.n}/${data.n}
  <p>${lang('Écart absolu moyen. Un signe + indique une poussée plus longue en vidéo. RepOne ne situe pas les deux images séparément.','Mean absolute error. A + means the press lasted longer on video. RepOne does not identify the two frames separately.')}</p>
  <div class="line">${lang('Écart maximal','Largest gap')} ${btn('rep','R'+(time.worst.i+1)+' · '+ms(time.worst.diff,true),`data-i="${time.worst.i}" data-slot="${p.id}"`,'quiet')}</div></div>`:'';
 const hint=video||assisted?'':`<p>${lang('Pour comparer les vitesses, vérifie le suivi et étalonne une distance.','Check tracking and calibrate a distance to compare velocities.')}</p>`;
 if(!timing&&!video&&!assisted)return hint;
 return `<details><summary>${lang('RepOne · Écarts de vitesse','RepOne · Velocity differences')}</summary>
  ${timing}<p>${lang('Écart absolu moyen et nombre de montées comparées. Un biais positif indique une vitesse supérieure à RepOne. Les suivis fragiles ou incomplets sont exclus.','Mean absolute error and number of presses compared. Positive bias means faster than RepOne. Weak or incomplete tracks are excluded.')}</p>
  ${video}${assisted}${hint}</details>`;
}
