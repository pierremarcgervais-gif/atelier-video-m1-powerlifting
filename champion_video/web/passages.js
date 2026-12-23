// SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
// SPDX-License-Identifier: GPL-3.0-only
// Video only. Never consult a sensor, a profile or a validation trial here.
import {t as ui,formatNumber as fmt} from './language.js';
import {kept,clamp} from './metrics.js';

export const quarters = ['0–25', '25–50', '50–75', '75–100'];

// The first crossing is interpolated in presentation time, including on VFR video.
// Keep the two bracketing timestamps for the resolution check. The view always
// shows a real frame, never a synthetic intermediate image.
export function crossing(row, percent) {
  const samples=row.samples, last=samples.length-1;
  const pos=clamp(percent,0,100)/100;
  if(pos===0||pos===1){
    const s=samples[pos?last:0];
    return {frame:s.frame, time:s.t, low:s.t, high:s.t};
  }
  const j=samples.findIndex(s=>s.y>=pos);
  const l=samples[j-1], r=samples[j], w=(pos-l.y)/(r.y-l.y);
  return {frame:w<.5?l.frame:r.frame, time:l.t+w*(r.t-l.t), low:l.t, high:r.t};
}

export function passageRow(state,info,index){
  const r=state.segments[index], pts=info.pts, p=state.points;
  const fail=reason=>({index,reason});
  if(!r||!kept(r))return fail(ui('Répétition partielle, courte ou hors série.'));
  const {push,top}=r;
  if(!Number.isInteger(push)||!Number.isInteger(top)||push<0||top>=pts.length||top-push<8)
    return fail(ui('Trop peu d’images entre la poussée et la fin.'));
  if(!p[push]||!p[top])return fail(ui('Centre de la barre absent au départ ou à la fin.'));
  const height=p[push][1]-p[top][1];
  if(!(height>=Math.max(12,info.h*.03)))return fail(ui('Course trop courte ou repères inversés.'));
  const samples=[];
  let highest=0, weak=0;
  for(let f=push;f<=top;f++){
    const q=p[f], t=pts[f];
    if(!q||![q[0],q[1],t].every(Number.isFinite))return fail(ui('Suivi interrompu pendant la montée.'));
    if(f>push){
      const dt=t-pts[f-1];
      if(dt<=0||dt>.12001)return fail(ui('Intervalle vidéo irrégulier ou trop long.'));
      if(Math.hypot(q[0]-p[f-1][0],q[1]-p[f-1][1])>info.h*Math.max(.045,2.4*dt))
        return fail(ui('Saut du point suivi. Vérifie le disque.'));
    }
    const y=(p[push][1]-q[1])/height;
    highest=Math.max(y,highest);
    if(highest-y>Math.max(.06,3/height))return fail(ui('Retour vers le bas. Vérifie la trajectoire et les repères.'));
    if(q[2]!=null&&q[2]<.62)weak++;
    samples.push({frame:f,t,y});
  }
  if(weak>samples.length*.15)return fail(ui('Trop d’images avec un suivi fragile.'));
  const row={index, height, samples, total:pts[top]-pts[push], weak:weak>0, review:r.status==='review'};
  const cuts=[0,25,50,75,100].map(pc=>crossing(row,pc));
  row.parts=cuts.slice(1).map((b,k)=>{
    const a=cuts[k];
    return {duration:b.time-a.time, min:Math.max(0,b.low-a.high), max:b.high-a.low,
            frames:b.frame-a.frame};
  });
  if(row.parts.some(part=>part.frames<1))return fail(ui('Un quart de montée tient dans une seule image.'));
  return row;
}

export function passageMap(state, info){
  return state.segments.map((_,i)=>passageRow(state,info,i));
}

// "local" compares the fraction of each ascent spent in the given band,
// cancelling a uniform tempo change. These bounds are frame-resolution
// checks, not a statistical confidence interval or a precision guarantee.
export function contrast(row,ref,mode='ms'){
  const local=mode==='share', k=local?100/row.total:1000, j=local?100/ref.total:1000;
  const amplitude=Math.max(row.height,ref.height)/Math.min(row.height,ref.height)-1;
  const warning=amplitude>.12?ui('Courses verticales différentes de plus de 12 %. Vérifie les repères.'):
    row.weak||ref.weak?ui('Suivi fragile sur certaines images. Revois le centre du disque.'):'';
  const same=row.index===ref.index;
  const parts=row.parts.map((b,i)=>{
    const a=ref.parts[i], delta=b.duration*k-a.duration*j;
    const low=b.min*k-a.max*j, high=b.max*k-a.min*j;
    const clear=!same&&!warning&&a.frames>=2&&b.frames>=2&&
      (low>1e-6||high< -1e-6)&&Math.abs(delta)>=(local?.05:.5);
    return {delta,clear,low,high};
  });
  return {parts,warning,total:(row.total-ref.total)*1000,
    peak:parts.reduce((best,part,i)=>part.clear&&part.delta>0&&
      (best===null||part.delta>parts[best].delta)?i:best,null)};
}

export function signed(value,mode='ms'){
  const n=Number(value.toFixed(mode==='share'?1:0));
  return (n>0?'+':'')+(mode==='share'?fmt(n,1):String(n))+(mode==='share'?' pt':' ms');
}
export function reviewText(row,ref,pct,mode){
  const k=Math.min(3,Math.floor(pct/25));
  const result=contrast(row,ref,mode), part=result.parts[k];
  const at=mode==='share'?ui('Part du temps de montée'):ui('Durée');
  const reserve=result.warning||(!part.clear?ui('Écart à confirmer image par image.'):'');
  return ui('Passages · R')+(row.index+1)+` ${ui("comparée à R")}`+(ref.index+1)+' · '+pct+` ${ui("% de la montée.")} `+
    `${ui("Temps total")} `+signed(result.total)+'. '+at+` ${ui("sur")} `+quarters[k]+' % '+signed(part.delta,mode)+'. '+
    (reserve?reserve+' ':'')+`${ui("À vérifier sur la vidéo.")} `;
}
