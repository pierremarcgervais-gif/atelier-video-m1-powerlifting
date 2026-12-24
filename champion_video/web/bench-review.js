// SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
// SPDX-License-Identifier: GPL-3.0-only
import {kept} from './metrics.js';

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

export function benchIndex(state,info){
 const rows=state.segments;
 if(state.lift!=='bench'||!rows.length)return null;
 const short=[],jumps=[],gaps=[];
 const span=(r,i)=>info.pts[r.push]-info.pts[rows[i-1].push];
 const period=median(rows.slice(1).map((r,i)=>span(r,i+1)).filter(n=>n>0));
 rows.forEach((row,i)=>{
  if(i===0||(i+1)%5===0||i===rows.length-1)jumps.push(i);
  if(row.status==='short'||row.status==='partial')short.push(i);
  if(i&&rows.length>=6&&period>0&&span(row,i)>1.7*period&&
     info.pts[row.push]-info.pts[rows[i-1].top]>period){
   gaps.push({i,frame:rows[i-1].top,seconds:span(row,i)});
  }
 });
 return {jumps,short,gaps,retained:rows.filter(kept).length};
}

export function benchPanel(p,{btn,lang,fmt,group}){
 const {state:s,info,id,index}=p;
 const report=benchIndex(s,info);
 if(!report||(!report.short.length&&s.segments.length<6))return '';
 const {jumps,short,gaps,retained}=report;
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
 if(gaps.length){
  html+=`<p>${lang('Intervalle plus long entre deux poussées. Vérifie s’il y a une pause ou une répétition manquante.','Longer gap between presses. Check for a rest or a missed rep.')}</p>
  <div class="line">${gaps.map(g=>see(g.frame,'R'+g.i+' → R'+(g.i+1)+' · '+fmt(g.seconds,1)+' s')).join('')}</div>`;
 }
 return group(lang('Bench · Montées retenues','Bench · Counted presses')+' '+retained+' / '+s.segments.length,html);
}
