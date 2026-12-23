// SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
// SPDX-License-Identifier: GPL-3.0-only
// An evidence review for one camera. These are hints, not three virtual referees.
import {criteria,poseAt,bodyAngles,summary,rulebook} from './metrics.js';
import {language,t,formatNumber as fmt} from './language.js';
const l=(fr,en)=>language()==='en'?en:fr;
const codes={squat:[2,1,2,2,3],bench:[2,1,1,3,2,2,3],deadlift:[2,2,1,1,3]};
const commands={squat:['squat','rack'],bench:['start','press','rack'],deadlift:['down']};
const command=s=>s.charAt(0).toUpperCase()+s.slice(1);
const colour=code=>[null,l('rouge','red'),l('bleue','blue'),l('jaune','yellow')][code];
export function checks(lift){
 const rows=criteria[lift].map(([phase,title,detail],i)=>({phase,title:t(title),detail:t(detail),code:codes[lift][i],key:lift+i}));
 const set=(i,title,detail)=>Object.assign(rows[i],{title,detail});
 const add=(phase,key,title,detail)=>rows.push({phase,key:lift+key,title,detail,code:3});
 if(lift==='squat'){
  set(0,l('Verrouillage de départ','Starting lockout'),l('Buste droit et genoux verrouillés avant « Squat ».','Upright with locked knees before “Squat”.'));
  set(3,l('Verrouillage final','Final lockout'),l('Retour debout, buste droit et genoux verrouillés.','Stand upright again with locked knees.'));
  add('bottom','support',l('Soutien et retour au rack','Support and return'),l('Aucun appui des bras sur les cuisses qui aide la montée. Ne pas lâcher la barre.','No help from bracing the arms on the thighs. Keep hold of the bar.'));
 }
 if(lift==='bench'){
  set(4,l('Remontée de la barre','Upward motion'),l('Vérifie si la barre entière redescend pendant la poussée.','Check for downward motion of the entire bar while pressing.'));
  set(5,l('Verrouillage final','Final lockout'),l('Extension complète et verrouillage des deux coudes.','Both elbows fully extended and locked.'));
  add('push','drive',l('Enfoncement ou élan','Sinking or heaving'),l('Après l’arrêt, aucun enfoncement aidant la poussée, ni élan du buste.','No sinking for assistance after the stop, heaving or upper body thrust.'));
  add('top','assist',l('Aide extérieure','External assistance'),l('Aucune aide des pareurs ni appui sur les montants ou les supports.','No assistance from spotters, uprights or supports.'));
 }
 if(lift==='bench'||lift==='squat')add('top','signals',l('Respect des signaux','Follow the signals'),l('Attendre le signal de départ et rester immobile à la fin jusqu’à « Rack ».','Wait for the start signal. Hold steady at the finish until “Rack”.'));
 return rows;
}
function hints(p,r){
 const {lift,points,marks}=p.state,{pts,h}=p.info,e=r.events||{},list=[];
 const add=(key,frame,text,risk=true,timing=false)=>list.push({key:lift+key,frame,text,risk,timing});
 const delay=(key,command,frame,reason)=>{
  if(Number.isInteger(e[command])&&pts[e[command]]-pts[frame]>.06)add(key,frame,reason+' · '+fmt(pts[e[command]]-pts[frame],2)+' s',true,true);
 };
 if(lift==='bench'||lift==='squat'){
  const start=lift==='bench'?'start':'squat';
  delay('signals',start,r.start,l('Descente repérée avant ','Descent marked before ')+command(start));
  if(pts[r.top]-pts[e.rack]>.06)add('signals',e.rack,l('« Rack » placé avant la fin. Revois les repères.','“Rack” marked before the finish. Check timing.'),true,true);
 }
 if(lift==='bench'){
  delay(3,'press',r.push,l('Montée repérée avant « Press »','Pressing appears to start before “Press”'));
  if(pts[e.still]-pts[r.push]>.06)add(3,e.still,l('Arrêt marqué après la reprise. Vérifie les images.','Stop marked after the press began. Check the frames.'),true,true);
 }
 if(lift==='deadlift'&&pts[r.top]-pts[e.down]>.06)add(4,e.down,l('« Down » placé avant la fin du tirage. Vérifie le repère.','“Down” marked before the pull ends. Check timing.'),true,true);
 const m=summary(p.state,p.info,r);
 if(m.height&&lift==='deadlift'&&e.down>r.top){
  const cut=Math.max(5,.06*m.height);
  for(let f=r.top+1;f<e.down-1;f++){
   if(!points[f]||!points[f+1]||pts[f]-pts[r.top]>5)break;
   if(points[f][1]-points[r.top][1]>cut&&points[f+1][1]-points[r.top][1]>cut&&pts[e.down]-pts[f]>.06){
    add(4,f,l('Descente possible avant « Down ». Vérifie le signal et le suivi.','Possible lowering before “Down”. Check the cue and the track.'));
    break;
   }
  }
 }
 if(lift==='bench'&&points[r.bottom]&&r.push>=r.bottom){
  let a=r.bottom,b=r.bottom;
  const near=f=>points[f]&&Math.abs(points[f][1]-points[r.bottom][1])<=Math.max(2,h*.003);
  while(a>r.start&&near(a-1)&&pts[a]-pts[a-1]<.12)a--;
  while(b<r.top&&near(b+1)&&pts[b+1]-pts[b]<.12)b++;
  if(b>a)add(3,a,l('Disque près du point bas','Plate near lowest point')+' · '+fmt(pts[b]-pts[a],2)+' s. '+l('Confirme le contact et l’arrêt.','Check contact and stillness.'),false);
 }
 if(m.height&&r.top>r.push+3){
  let high=points[r.push][1],start=r.push;
  for(let i=r.push+1;i<r.top;i++){
   const y=points[i][1];
   if(y<high){high=y;start=i}
   const cut=Math.max(3,.025*m.height);
   if(high-y< -cut&&points[i+1][1]>high+cut*.75&&pts[i]-pts[start]>.045){
    add(lift==='bench'?4:lift==='squat'?2:0,i,l('Recul du disque','Plate reversed')+' · '+fmt(y-high,1)+' px. '+(lift==='bench'?l('Vérifie la barre entière.','Check the whole bar.'):lift==='deadlift'?l('Distingue le tassement final.','Rule out settling at lockout.'):l('Vérifie la remontée.','Review the ascent.')));
    break;
   }
  }
 }
 if(lift!=='deadlift'){
  const squat=lift==='squat';
  for(const mark of marks.filter(m=>m.type===(squat?'depth':'elbow')&&m.frame>=r.start&&m.frame<=r.top&&Math.abs(pts[m.frame]-pts[r.bottom])<=.35)){
   const d=mark.pts[1][1]-mark.pts[0][1],margin=Math.max(2,.004*h);
   const words=(squat?l('Hanche','Hip'):l('Coude','Elbow'))+' · '+fmt(Math.abs(d),1)+' px '+(d>0?l('plus bas','below'):l('plus haut','above'));
   add(squat?1:2,mark.frame,Math.abs(d)<=margin?l('Niveaux trop proches pour conclure.','Too close to call.'):words+(squat?'':l(' · vérifier les deux côtés',' · check both sides')),d<=margin);
  }
 }else{
  const mk=marks.find(m=>m.type==='shoulder'&&Math.abs(pts[m.frame]-pts[r.top])<.4);
  if(mk)add(3,mk.frame,l('Barre → deltoïde. Vérifie la verticale de profil.','Bar → deltoid. Check the vertical from the side.'),false);
 }
 // Medial joint centres cannot establish legal depth. Only flag large apparent lockout deficits.
 for(const f of lift==='deadlift'?[r.top]:[r.start,r.top]){
  const row=poseAt(p.pose,f);
  if(!row)continue;
  const elbow=lift==='bench',a=elbow?0:3;
  const angles=[0,7].filter(k=>row.slice(k+a,k+a+3).every(q=>q&&q[2]>=.8))
   .map(k=>bodyAngles(row,k)[elbow?'Coude':'Genou']).filter(Number.isFinite);
  if(angles.length){
   const val=Math.min(...angles);
   add(f===r.start?0:elbow?5:lift==='squat'?3:2,f,(elbow?l('Coude','Elbow'):l('Genou','Knee'))+' · '+fmt(val,0)+'° '+l('en 2D. Confirme le verrouillage.','in 2D. Verify lockout.'),val<158);
  }
 }
 return list;
}
export function review(p,r){
 const lift=p.state.lift,items=checks(lift),events=r.events||{},votes=r.assess||{};
 const evidence=hints(p,r);
 const missing=commands[lift].filter(k=>!Number.isInteger(events[k]));
 const risks=items.filter(c=>votes[c.key]?.value==='risk');
 const warnings=evidence.filter(e=>e.risk&&(e.timing||!votes[e.key]));
 const reviewed=items.filter(c=>votes[c.key]?.value==='visible').length;
 const status=risks.length?'red':warnings.length?'check':
  !missing.length&&items.length&&reviewed===items.length&&r.status==='complete'?'white':'neutral';
 return {items,evidence,missing,risks,warnings,reviewed,status};
}
export const card=code=>`<span class="cardCode c${code}">${code} · ${colour(code)}</span>`;
export function platform(p,r,timeLink){
 const {items,evidence,missing,risks,warnings,reviewed,status}=review(p,r);
 const title={red:l('Risque signalé','Flagged risk'),check:l('Image à vérifier','Check the frame'),neutral:l('Indéterminé','Undetermined'),white:l('Conforme selon ta revue','Passed your review')}[status];
 const events=r.events||{};
 const reasons=risks.map(c=>`<div class="clue">${card(c.code)}<span>${c.title}</span>${timeLink(p,r.assess[c.key].frame)}</div>`).join('');
 const stateText=missing.length?l('Signaux à placer','Missing cues')+' · '+missing.map(command).join(' / '):r.status!=='complete'?l('Confirme la répétition complète dans Repères.','Confirm a complete rep in Markers.'):reviewed!==items.length?l('Vérifie les critères visibles.','Review the visible criteria.'):l('Grille complète et signaux placés.','Checklist complete and cues marked.');
 return `<div class="platform">
 <div class="ruling ${status}" role="status"><span class="lamp"></span><div><strong>${title}</strong><small>${reviewed} / ${items.length} ${l('conformes','passed')} · ${l('un seul angle','one angle')}</small></div></div>
 <div class="sequence">${commands[p.state.lift].map(k=>`<button data-act="${events[k]!=null?'jump':'signals'}" data-slot="${p.id}" data-f="${events[k]??0}" class="${events[k]!=null?'on':''}">${command(k)} <small>${events[k]!=null?fmt(p.info.pts[events[k]],2)+' s':'＋'}</small></button>`).join('<span>›</span>')}</div>
 ${reasons}${risks.length?'':`<p>${stateText}</p>`}
 ${evidence.map(e=>`<div class="clue ${warnings.includes(e)?'flag':''}">${warnings.includes(e)?card(items.find(c=>c.key===e.key).code):''}<span>${e.text}</span>${timeLink(p,e.frame)}</div>`).join('')}
 <p>${l('Expérimental · L’angle, les repères et la qualité de la vidéo limitent la revue. Les alertes invitent à vérifier. Seule ta grille allume un feu.','Experimental · Camera angle, markers and video quality limit this review. Alerts prompt a check. Only your assessment lights a lamp.')}</p>
 <details><summary>${l('Comprendre les feux et les cartes','Read the lights and cards')}</summary>
 <p>${l('Rouge si tu signales un risque. Blanc si tu confirmes tous les critères, les signaux et la répétition. Gris si la revue reste ouverte. Une carte indique un motif possible. Aucune décision officielle.','Red for a risk you mark. White requires all checks, cues and a complete rep. Grey means open. A card gives a possible reason. No official decision.')}</p>
 <a href="${rulebook}#page=10" target="_blank" rel="noopener noreferrer">IPF · 2.9 ↗</a></details></div>`;
}
export function cueAt(p,r){
 if(!r||!commands[p.state.lift])return '';
 const k=commands[p.state.lift].findLast(key=>{
  const time=p.info.pts[r.events?.[key]],now=p.info.pts[p.f];
  return now>=time&&now-time<.8;
 });
 return k?command(k):'';
}
