// SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
// SPDX-License-Identifier: GPL-3.0-only
import {kept} from './metrics.js';
import {language,formatNumber as fmt} from './language.js';
const l=(fr,en)=>language()==='en'?en:fr;
const labels=()=>({
 rise:l('Montée sans sommet identifié','Ascent without a recorded top'),
 drop:l('Descente hors répétition','Descent outside a rep'),
 short:l('Course courte à vérifier','Short range to review'),
 noted:l('Tentative interrompue','Interrupted attempt'),ignore:l('Écartée','Dismissed')
});
const near=(t,a,b)=>Math.abs(t[a]-t[b])<.55;

// Look outside the normal attempts, on continuous, measured parts of the track.
// Findings never enter the rep array or feed velocity estimates.
export function findInterruptions(p){
 const {points:q,segments,lift}=p.state,t=p.info.pts;
 const rises=segments.filter(kept).map(r=>q[r.push]&&q[r.top]?q[r.push][1]-q[r.top][1]:0)
   .filter(x=>x>0).sort((a,b)=>a-b);
 const norm=rises[Math.floor(rises.length/2)]||.23*p.info.h;
 const dl=lift==='deadlift';
 const threshold=Math.max(9,(dl ? .018 : .048)*p.info.h,(dl ? .1 : rises.length ? .42 : .24)*norm);
 const lows=segments.filter(kept).map(r=>q[r.bottom]?.[0]).filter(Number.isFinite).sort((a,b)=>a-b);
 const normalX=lows[Math.floor(lows.length/2)];
 const list=[],used=p.state.attemptLog||[];
 function add(frame,kind){
  // Racking often moves the bar down behind the head, away from the usual touch point.
  if(kind==='drop'&&Number.isFinite(normalX)&&Math.abs(q[frame][0]-normalX)>.5*norm)return;
  if(list.length>=80||used.some(a=>near(t,frame,a.frame))||list.some(a=>near(t,frame,a.frame)))return;
  list.push({frame,kind});
 }
 for(const r of segments)if(r.status==='short')add(r.push,'short');
 let previous=null,base=null,peak=null,moving=false,through=0;
 const ordered=[...segments].sort((a,b)=>a.start-b.start);
 const dir=lift==='deadlift'?1:-1;
 const y=i=>dir*q[i][1];
 function finish(){
  if(moving&&peak!=null&&t[peak]-t[base]>=.12&&t[peak]-t[base]<=6&&
    y(base)-y(peak)>=threshold&&y(base)-y(peak)<1.5*norm){
   add(peak,dir===1?'rise':'drop');
  }
  previous=base=peak=null;moving=false;
 }
 for(let i=0;i<q.length;i++){
  while(through<ordered.length&&t[i]>t[ordered[through].top]+.30)through++;
  const next=ordered[through];
  if(next&&t[i]>=t[next.start]-.18){previous=base=peak=null;moving=false;continue}
  if(!q[i]||q[i][2]<.7||(previous!=null&&(t[i]-t[previous]>.10||
    Math.hypot(q[i][0]-q[previous][0],q[i][1]-q[previous][1])>.20*norm))){
   // Never bridge an occlusion or interpret a tracking jump as a lift.
   previous=base=peak=null;moving=false;continue;
  }
  previous=i;
  if(base==null){base=peak=i;continue}
  if(!moving){
   if(y(i)>=y(base)||t[i]-t[base]>6)base=i;
   if(y(base)-y(i)>=threshold){moving=true;peak=i}
  }else{
   if(y(i)<y(peak))peak=i;
   if(y(i)-y(peak)>=threshold*.6&&t[i]-t[peak]>.06){
    const depth=y(base)-y(peak);
    if(Math.abs(q[base][0]-q[peak][0])<norm*.65&&depth>=threshold)finish();
    base=peak=i;moving=false;
   }
  }
 }
 if(moving&&t.at(-1)-t[peak]>=.15)finish();
 return list.sort((a,b)=>a.frame-b.frame);
}
export function logAttempt(p,frame,kind){
 if(!['noted','ignore'].includes(kind)||!Number.isInteger(frame)||!Number.isFinite(p.info.pts[frame]))return false;
 const items=p.state.attemptLog||[];
 if(items.length>=80||items.some(x=>near(p.info.pts,x.frame,frame)))return false;
 p.state.attemptLog=[...items,{frame,kind}].sort((a,b)=>a.frame-b.frame);
 return true;
}
export function attemptsPanel(p){
 const rows=findInterruptions(p),log=p.state.attemptLog||[],name=labels();
 const line=({frame,kind},saved)=>`<div class="attemptItem"><button class="viewCheck" data-slot="${p.id}" data-act="jump" data-f="${frame}">
  ${name[kind]} <b>${fmt(p.info.pts[frame],3)} s ↗</b></button>
  <div class="toolLine">${(saved?['undo']:['noted','ignore']).map(action=>`<button data-act="attempt" data-slot="${p.id}" data-f="${frame}" data-kind="${action}">${action==='undo'?l('Annuler le choix','Undo choice'):action==='ignore'?l('Écarter','Dismiss'):l('Confirmer l’interruption','Confirm interruption')}</button>`).join('')}</div></div>`;
 return `<details class="ipfBox" id="attemptsBox"><summary>${l('Tentatives interrompues','Interrupted attempts')}<b>${rows.length} ${l('à voir','to check')}</b></summary>
 <p>${l('Le relevé reste séparé des répétitions et de RepOne. Vérifie la vidéo entière, surtout si le disque ne quitte pas le sol.','Logged outside the rep count and RepOne. Review the full clip, especially if the bar never leaves the floor.')}</p>
 ${!rows.length?`<p>${!p.state.points.length?l('Aucun tracé disponible.','No track available.'):l('Aucun autre mouvement net sur le tracé.','No other clear excursion on this track.')}</p>`:''}
 ${rows.map(x=>line(x,false)).join('')}
 <div class="toolLine"><button data-act="attempt" data-slot="${p.id}" data-kind="noted">＋ ${l('Noter une interruption ici','Log interruption here')}</button></div>
 ${log.length?`<div class="toolLabel">${l('Relevé local','Local log')}</div>${log.map(x=>line(x,true)).join('')}`:''}</details>`;
}
export function attemptText(p){
 return (p.state.attemptLog||[]).filter(a=>a.kind==='noted').map(a=>'- '+labels().noted+' · '+fmt(p.info.pts[a.frame],3)+' s');
}
