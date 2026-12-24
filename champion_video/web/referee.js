// SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
// SPDX-License-Identifier: GPL-3.0-only
// Experimental review. This module uses video time, the disk track and local landmarks only.
// Thresholds concern measurement quality. No calibrated probability or official IPF threshold.
import {angle,dist,kept,summary} from './metrics.js';
import {language,formatNumber as fmt} from './language.js';

const l=(fr,en)=>language()==='en'?en:fr;
const median=xs=>[...xs].sort((a,b)=>a-b)[Math.floor(xs.length/2)];
const strong=(...qs)=>qs.every(q=>q&&q[2]>=.80);
const closeEnough=(a,b,tolerance)=>Math.abs(a-b)<=tolerance;
const lights=['red','check','neutral','clear'];
export const textLight=v=>({
 red:l('Risque détecté','Risk detected'),
 check:l('À vérifier','Check video'),
 neutral:l('Indéterminé','Undetermined'),
 clear:l('Aucun indice sur ce point','No indication here')
})[v];
function usable(p,r){
 const result=summary(p.state,p.info,r);
 return result.height>=Math.max(20,p.info.h*.045)&&!result.weak&&r.top-r.push>=5?result:null;
}
function descent(p,r,height){
 const pts=p.info.pts,path=p.state.points,cut=Math.max(3,height*.025);
 let high=path[r.push][1],peak=r.push,worst=null;
 for(let i=r.push+1;i<r.top;i++){
  const y=path[i][1];
  if(y<high){high=y;peak=i;continue}
  const fall=y-high;
  if(fall<cut||path[i+1][1]-high<.75*cut||pts[i]-pts[peak]<.045)continue;
  const ratio=(path[r.push][1]-high)/height;
  if(ratio<.05)continue;
  const strong=fall>=Math.max(6,.045*height)&&pts[i]-pts[peak]>=.09&&
   path.slice(peak,i+2).every(q=>q[2]>=.72)&&ratio<.9;
  if(!worst||Number(strong)>Number(worst.strong)||strong===worst.strong&&fall>worst.fall)worst={frame:i,fall,ratio,strong};
 }
 return worst;
}
// Segmentation can put the start of the push after a first reversal.
// Check the bottom separately so that a double movement is not lost.
function doubleMovement(p,r,h){
 const t=p.info.pts,q=p.state.points,cut=Math.max(5,h*.045);
 const end=Math.min(r.top-1,r.push+1);
 let floor=null,crest=null;
 for(let i=r.start+1;i<=end;i++){
  if(t[i]<t[r.bottom]-.55||t[i]>t[r.bottom]+.7)continue;
  if(!q[i]||!q[i-1]||q[i][2]<.72||t[i]-t[i-1]>.1||dist(q[i],q[i-1])>h*.25){
   floor=crest=null;continue;
  }
  if(q[i][1]<q[r.bottom][1]-h*.2){floor=crest=null;continue}
  if(crest!=null&&q[i][1]-q[crest][1]>cut&&t[i]-t[crest]>=.065&&
     q[i-1][1]-q[crest][1]>cut*.6)return {frame:i,drop:q[i][1]-q[crest][1]};
  if(floor==null||q[i][1]>q[floor][1]){floor=i;crest=null}
  if(q[floor][1]-q[i][1]>=cut&&t[i]-t[floor]>=.065&&
     (crest==null||q[i][1]<q[crest][1]))crest=i;
 }
 return null;
}
function motion(p,r,emit){
 const {state:s,info}=p,pts=info.pts,path=s.points,bench=s.lift==='bench',dl=s.lift==='deadlift';
 const key=bench?4:dl?0:2;
 const result=usable(p,r);
 if(!result){
  emit(key,'neutral',r.push,l('Suivi trop court, interrompu ou incertain.','Track too short, interrupted or uncertain.'));
  if(bench)emit(3,'neutral',r.bottom,l('Arrêt non mesurable.','Stop cannot be measured.'));
  return;
 }
 const h=result.height,back=descent(p,r,h);
 if(!dl&&path[r.bottom]){
  const bounce=doubleMovement(p,r,h);
  if(bounce)emit(bench?'drive':2,'check',bounce.frame,
   (bench?l('Deuxième enfoncement possible. Vérifie le contact et l’aide à la poussée.','Possible second dip. Check contact and assistance to the press.'):
    l('Double rebond possible au point bas. Vérifie les deux changements de direction.','Possible double bounce at depth. Review both changes in direction.'))+' · '+fmt(bounce.drop,1)+' px');
 }
 if(back){
  const caveat=bench?l('Un disque est suivi. Vérifie la barre entière.','One plate tracked. Check the entire bar.'):
   dl&&back.ratio>=.9?l('Un tassement final peut être permis.','Final settling may be allowed.'):
   l('Vérifie la trajectoire et le cadrage.','Verify bar path and framing.');
  emit(key,back.strong&&!bench?'red':'check',back.frame,
   l('Redescente du disque','Plate moved down')+' · '+fmt(back.fall,1)+' px. '+caveat);
 }else emit(key,'clear',r.push,l('Aucune redescente nette du disque pendant la montée.','No clear plate reversal during the ascent.'));
 if(bench){
  let start=r.bottom,end=r.bottom;
  const good=i=>path[i]&&path[i][2]>=.67;
  const close=i=>good(i)&&Math.abs(path[i][1]-path[r.bottom][1])<=Math.max(1.5,h*.009);
  if(!good(r.bottom)||r.bottom-r.start<3||r.top-r.bottom<3){
   emit(3,'neutral',r.bottom,l('Point bas incomplet.','Missing part of the bottom position.'));
   return;
  }
  while(start>r.start&&close(start-1)&&pts[start]-pts[start-1]<=.10)start--;
  while(end<r.top&&close(end+1)&&pts[end+1]-pts[end]<=.10)end++;
  const before=path[start-1],after=path[end+1];
  const visible=before&&after&&good(start-1)&&good(end+1)&&start>r.start&&end<r.top&&pts[start]-pts[start-1]<.1&&pts[end+1]-pts[end]<.1;
  const stop=visible&&end-start<2&&before[1]<path[r.bottom][1]&&after[1]<path[r.bottom][1];
  const gap=pts[r.push]-pts[r.bottom],delayed=gap>.12&&end<r.push;
  const extra=delayed&&good(r.push)&&path[r.bottom][1]-path[r.push][1]>=Math.max(3,h*.02);
  const prompt=stop&&(!delayed||extra);
  const note=prompt&&(delayed||extra)?
   l('Petit mouvement du disque avant la poussée. Bas → poussée · ','Small plate movement before the press. Bottom → press · ')+fmt(gap,3)+' s. ':
   prompt?l('Reprise immédiate possible. ','Possible immediate reversal. '):'';
  emit(3,prompt?'check':'neutral',r.bottom,note+
   (visible?l('Disque près du bas','Plate near bottom')+' · '+fmt(pts[end]-pts[start],3)+' s. ':'')+
   l('Contact et immobilité à confirmer. Aucune durée minimale fixe.','Confirm contact and stillness. No fixed minimum pause.'));
 }
}
function signals(p,r,emit){
 const {lift,points}=p.state,e=r.events||{},t=p.info.pts,bench=lift==='bench',dl=lift==='deadlift';
 const cues=bench?['start','press','rack']:dl?['down']:['squat','rack'];
 const code=dl?4:'signals';
 const tracked=usable(p,r);
 const late=(body,cue,name,key)=>{
  const dt=t[e[cue]]-t[r[body]];
  if(dt>.06)emit(key,dt>.15&&tracked&&points[r[body]]?.[2]>=.72&&r.status==='complete'?'red':'check',r[body],name+' · '+fmt(dt,3)+' s. '+l('Confirme les repères.','Check the markers.'));
 };
 if(!dl)late('start',cues[0],bench?l('Descente avant « Start »','Descent before “Start”'):l('Descente avant « Squat »','Descent before “Squat”'),code);
 if(bench)late('push','press',l('Montée avant « Press »','Bar rising before “Press”'),3);
 const finish=e[dl?'down':'rack'];
 if(t[r.top]-t[finish]>.06)emit(code,'check',finish,l('Signal de fin placé avant le sommet. Vérifie les repères.','Final cue marked before the top. Check the markers.'));
 const measure=dl&&tracked;
 if(measure&&finish>r.top){
  const cut=Math.max(6,measure.height*.07);
  for(let i=r.top+1;i<finish-1;i++){
   if(!points[i]||!points[i+1]||points[i][2]<.7||points[i+1][2]<.7||t[i]-t[i-1]>.10||t[i]-t[r.top]>4)break;
   if(Math.min(points[i][1],points[i+1][1])-points[r.top][1]>cut&&t[finish]-t[i]>.08){
    emit(4,t[finish]-t[i]>.16&&r.status==='complete'?'red':'check',i,l('Retour vers le sol avant « Down ». Vérifie le signal placé.','Lowering before “Down”. Verify the cue timestamp.'));break;
   }
  }
 }
 const absent=cues.filter(k=>!Number.isInteger(e[k]));
 if(absent.length)emit(code,'neutral',r.start,l('Signaux non horodatés','Cues without timestamps')+' · '+absent.map(k=>k[0].toUpperCase()+k.slice(1)).join(' / '));
}
function framesNear(p,r,phase){
 const t=p.info.pts,f=r[phase],src=p.ipfPose;
 const [min,max]=phase==='top'?[-.045,.31]:phase==='bottom'?[-.12,.12]:[-.27,.016];
 return Object.entries(src?.rows||{}).filter(([i])=>{
  const dt=t[i]-t[f];
  return !src.blocked?.[i]&&dt>=min&&dt<=max;
 }).map(([i,row])=>({frame:+i,row})).sort((a,b)=>a.frame-b.frame);
}
function depth(row,o,bench){
 const top=row[o+(bench?0:4)],bottom=row[o+(bench?1:3)];
 if(!strong(top,bottom))return null;
 const length=dist(top,bottom);
 if(length<22)return null;
 // Positive means the relevant lower reference point is above its target in the image.
 return {value:(top[1]-bottom[1])/length,points:[top,bottom],pixels:bottom[1]-top[1]};
}
function extension(row,o,bench){
 const a=o+(bench?0:3),q=row.slice(a,a+3);
 if(q.length!==3||!strong(...q))return null;
 const span=dist(q[0],q[1]),span2=dist(q[1],q[2]);
 if(Math.min(span,span2)<18||Math.min(span,span2)/Math.max(span,span2)<.45)return null;
 const theta=angle(...q);
 if(theta==null)return null;
 return {value:180-theta,points:q};
}
function stable(frames,off,metric,t,phase,at){
 let sequence=[],runs=[];
 for(const {frame,row} of frames){
  const value=metric(row,off);
  const last=sequence.at(-1);
  if(!value||last&&(t[frame]-t[last.frame]>.125||value.points.some((q,i)=>dist(q,last.points[i])>.35*dist(last.points[0],last.points[1])))){
   runs.push(sequence);sequence=[];
  }
  if(value)sequence.push({...value,frame});
 }
 runs.push(sequence);
 const usable=runs.filter(xs=>xs.length>=3&&t[xs.at(-1).frame]-t[xs[0].frame]>=.07&&
  (phase==='bottom'?xs.some(x=>closeEnough(t[x.frame],t[at],.035)):xs.some(x=>closeEnough(t[x.frame],t[at],.17))));
 if(!usable.length)return null;
 const xs=usable.sort((a,b)=>b.length-a.length)[0];
 const mid=median(xs.map(x=>x.value));
 const best=xs.find(x=>x.value===mid);
 return {...best,low:Math.min(...xs.map(x=>x.value)),high:Math.max(...xs.map(x=>x.value)),samples:xs.length,off};
}
function lean(row,o){
 const shoulder=row[o],hip=row[o+3];
 if(!strong(shoulder,hip)||hip[1]-shoulder[1]<40)return null;
 return {value:Math.abs(Math.atan2(shoulder[0]-hip[0],hip[1]-shoulder[1])*180/Math.PI),points:[shoulder,hip]};
}
export function coverage(p,r){
 if(!p.ipfPose||!kept(r))return [];
 const {lift}=p.state,bench=lift==='bench',t=p.info.pts;
 const labels={start:l('Départ','Start'),bottom:l('Profondeur','Depth'),top:l('Verrouillage','Lockout'),torso:l('Tronc','Torso')};
 return (lift==='deadlift'?['top','torso']:['start','bottom','top']).map(name=>{
  const phase=name==='torso'?'top':name,frame=r[phase];
  const track=framesNear(p,r,phase);
  const metric=(row,o)=>name==='torso'?lean(row,o):(phase==='bottom'?depth:extension)(row,o,bench);
  const sides=[0,7].map(o=>stable(track,o,metric,t,phase,frame));
  const rejects=Object.entries(p.ipfPose.blocked||{}).filter(([f])=>{
   const dt=t[f]-t[frame];
   return phase==='start'?dt>=-.27&&dt<=.016:phase==='bottom'?Math.abs(dt)<=.12:dt>=-.045&&dt<=.31;
  }).map(([,why])=>why);
  const reason=rejects.includes('multiple')?'multiple':sides.some(Boolean)?'visible':
   rejects.includes('dark')?'dark':rejects.includes('bright')?'bright':track.length?'unstable':'hidden';
  const usable=reason==='visible'?sides:[null,null];
  return {name,label:labels[name],reason,sides:usable.map(x=>x?.samples||0),frame:usable.find(Boolean)?.frame??frame};
 });
}
export function framingPanel(p,r){
 const rows=coverage(p,r);
 if(!rows.length)return '';
 const why={multiple:l('Plusieurs personnes','Several people'),unstable:l('Repères instables','Unstable landmarks'),
  dark:l('Trop sombre','Too dark'),bright:l('Surexposition','Overexposed'),hidden:l('Articulations non repérées','Joints not found')};
 const n=rows.filter(c=>c.sides.some(Boolean)).length;
 const side=(k,m)=>l(k?'D':'G',k?'R':'L')+' '+(m||'—');
 return `<details class="ipfBox" id="framing"><summary>${l('Qualité du cadrage','Camera check')} <b>${n} / ${rows.length}</b></summary>
 <p>${l('Images stables par côté estimé. Un tiret indique un repère insuffisant. Clique sur une phase pour la revoir.','Stable frames per estimated side. A dash means insufficient evidence. Select a phase to review it.')}</p>
 ${rows.map(c=>`<button class="viewCheck" data-act="jump" data-slot="${p.id}" data-f="${c.frame}"><span>${c.label}</span><b>${why[c.reason]||side(0,c.sides[0])+' · '+side(1,c.sides[1])}</b></button>`).join('')}
 <p>${l('La visibilité indique ce qui peut être mesuré. Elle ne prédit pas le verdict.','Visibility indicates what can be measured. It does not predict a verdict.')}</p></details>`;
}
function anatomy(p,r,emit){
 const byPhase=coverage(p,r);
 const bench=p.state.lift==='bench',dl=p.state.lift==='deadlift',t=p.info.pts;
 const missing=!p.ipfPose?l('Non mesuré.','Not measured.'):l('Articulations masquées ou suivi instable.','Joints obscured or unstable tracking.');
 for(const phase of dl?['top']:['bottom','start','top']){
  const base=phase==='bottom',key=base?(bench?2:1):phase==='start'?0:dl?2:bench?5:3;
  const frames=framesNear(p,r,phase);
  const metric=(row,off)=>(base?depth:extension)(row,off,bench);
  const sides=[0,7].map(off=>stable(frames,off,metric,t,phase,r[phase])).filter(Boolean);
  const name=base?(bench?l('Profondeur des coudes','Elbow depth'):l('Profondeur du squat','Squat depth')):
   (phase==='start'?l('Départ','Start'):l('Fin','Finish'))+' · '+(bench?l('coudes','elbows'):l('genoux','knees'));
  if(!sides.length||byPhase.some(c=>c.name===phase&&c.reason==='multiple')){
   const ambiguous=Object.entries(p.ipfPose?.blocked||{}).some(([i,why])=>why==='multiple'&&Math.abs(t[i]-t[r[phase]])<.3);
   emit(key,'neutral',r[phase],name+' · '+(ambiguous?l('Plusieurs personnes plausibles.','Multiple possible lifters.'):missing));
   continue;
  }
  const s=sides.sort((a,b)=>b.value-a.value)[0],threshold=base?(bench ? .30 : .21):25;
  const clearSignal=s.low>threshold&&s.high-s.low<(base ? .18 : 12);
  const conflicting=sides.length===2&&sides[1].value<(base?-.1:12);
  const doubt=s.value>(base?(bench?-.04:-.1):14)||s.high-s.low>(base ? .22 : 17);
  const anchored=p.state.points[r[phase]]?.[2]>=.72&&p.state.points[s.frame]?.[2]>=.72;
  const severity=clearSignal&&!conflicting&&anchored?'red':doubt?'check':sides.length===1?'neutral':'clear';
  const detail=base?(bench?l('Coude par rapport à l’épaule','Elbow relative to shoulder'):l('Hanche par rapport au genou','Hip relative to knee'))+
   ' · '+fmt(Math.abs(s.pixels),0)+' px '+(s.pixels<0?l('au-dessus','above'):l('au-dessous','below')):name+' · '+fmt(180-s.value,0)+'°';
  const text=severity==='red'?(base?l('Profondeur possiblement insuffisante. ','Possible depth issue. '):l('Verrouillage possiblement incomplet. ','Possible incomplete lockout. ')):'';
  emit(key,severity,s.frame,text+detail+' · '+s.samples+' '+l('images','frames')+
   (sides.length<2?l(' · un côté visible',' · one side visible'):'')+l(' · projection 2D',' · 2D projection'),s.points);
 }
 if(dl){
  const frames=framesNear(p,r,'top');
  const torso=!byPhase.some(c=>c.name==='torso'&&c.reason==='multiple')&&[0,7].map(o=>stable(frames,o,lean,t,'top',r.top)).find(Boolean);
  emit(3,torso?.low>19?'check':'neutral',torso?.frame??r.top,
   (torso?l('Buste à ','Torso at ')+fmt(torso.value,0)+l('° de la verticale. ','° from vertical. '):'')+
   l('Vérifie le deltoïde et la verticale de la barre de profil.','Check the front deltoid and the vertical bar line from the side.'),torso?.points);
 }
}
// Same camera, same video only. A relative bar height is never an IPF decision.
export function relativeHeight(p,r){
 const {points,segments,lift}=p.state;
 if(!kept(r)||!segments?.includes(r)||segments.length<3)return null;
 const finish=lift==='deadlift',key=finish?'top':'bottom',anchor=finish?'bottom':'top';
 const a=points[r[key]],b=points[r[anchor]];
 if(!a||!b||a[2]<.7||b[2]<.7)return null;
 const span=b[1]-a[1],h=Math.abs(span);
 if(h<Math.max(20,p.info.h*.045)||finish!==(span>0))return null;
 const peers=[];
 segments.forEach((other,index)=>{
  if(other===r||!kept(other))return;
  const q=points[other[key]],ref=points[other[anchor]];
  if(!q||!ref||q[2]<.7||ref[2]<.7||!usable(p,other)||Math.abs(q[0]-a[0])>.18*h||Math.abs(ref[0]-b[0])>.22*h||
     Math.abs(ref[1]-b[1])>.14*h||Math.abs(ref[1]-q[1]-span)>.22*h)return;
  peers.push({y:q[1],index});
 });
 if(peers.length<2)return null;
 const ys=peers.map(x=>x.y).sort((a,b)=>a-b);
 const mid=(ys[Math.floor((ys.length-1)/2)]+ys[Math.floor(ys.length/2)])/2;
 const d=mid-a[1];
 const detail=lift==='squat'?l('Ne mesure pas le pli de hanche.','Does not measure the hip crease.'):
  finish?l('Ne prouve pas le verrouillage.','Does not establish lockout.'):l('Ne prouve pas le contact.','Does not establish contact.');
 const offset=Math.abs(d)<.5?l('à la même hauteur','at the same height'):fmt(Math.abs(d),1)+' px '+(d>0?l('plus haut','higher'):l('plus bas','lower'));
 return {key:lift+(finish?3:1),level:'neutral',frame:r[key],reference:mid,peers:peers.length,
  reason:(finish?l('Sommet du disque','Plate at lockout'):l('Point bas du disque','Plate at bottom'))+' · '+offset+
   l(' par rapport à la médiane de ',' vs the median of ')+peers.length+l(' autres répétitions à cadrage comparable. ',' other reps with similar framing. ')+detail};
}
export function assess(p,r){
 const rows=[];
 const emit=(key,level,frame,reason,points)=>rows.push({key:p.state.lift+key,level,frame,reason,points});
 if(!kept(r))emit(0,'neutral',r.push,l('Répétition courte, partielle ou exclue. Vérifie les repères.','Short, partial or excluded rep. Check the markers.'));
 else{
  motion(p,r,emit);signals(p,r,emit);
  const ref=relativeHeight(p,r);
  if(ref&&usable(p,r))rows.push(ref);
  if(!p.meta?.simulation)anatomy(p,r,emit);
 }
 const priority=lights.find(s=>s!=='clear'&&rows.some(x=>x.level===s));
 return {rows,status:priority||'neutral'};
}
function cameraHelp(p,active){
 const lift=p.state.lift;
 if(!p.ipfPose||!active.rows.some(a=>a.level==='neutral'&&a.reference==null&&
    [lift+(lift==='squat'?1:2),lift+(lift==='squat'?3:lift==='bench'?5:2)].includes(a.key)))return '';
 const detail={
  squat:l('Filme de côté, à hauteur de hanche. Au point bas, le pli de hanche et le dessus du genou du même côté doivent rester dégagés.','Film from the side at hip height. Keep the hip crease and top of the knee on the same side visible at depth.'),
  bench:l('Décale la caméra si le disque cache l’épaule ou le coude. Pour le côté masqué, filme aussi depuis l’autre côté.','Move the camera if the plate hides the shoulder or elbow. Record the other side to see the far arm.'),
  deadlift:l('Garde les genoux, les épaules, la barre et les pieds dans le cadre. Vérifie de profil que le disque ne masque pas les genoux à la fin.','Keep knees, shoulders, bar and feet in view. From the side, check that the plate does not hide the knees at lockout.')
 };
 return `<details class="cameraHelp"><summary>${l('Mieux cadrer ce mouvement','Improve the camera angle')}</summary><p>${detail[lift]}</p></details>`;
}
export function automaticPanel(p,r,items,card){
 const results=p.state.segments.map(seg=>assess(p,seg));
 const active=results[p.index];
 if(!active)return '';
 const statuses=results.map(({status},i)=>`<button class="autoRep ${status}" aria-label="R${i+1} · ${textLight(status)}" data-act="ipf-rep" data-slot="${p.id}" data-i="${i}" aria-pressed="${r===p.state.segments[i]}" title="${textLight(status)}"><i></i>R${i+1}</button>`).join('');
 const detail=(row,i)=>{
  const rule=items.find(c=>c.key===row.key),alert=['red','check'].includes(row.level);
  return `<button class="autoClue ${row.level}" aria-pressed="${current===row}" data-act="ipf-frame" data-slot="${p.id}" data-row="${i}" data-f="${row.frame}">
   <span>${alert&&rule?card(rule.code):''} ${row.reference!=null?l('Comparer les hauteurs','Compare heights'):textLight(row.level)}<b>${fmt(p.info.pts[row.frame],3)} s ↗</b></span>
   <span>${alert&&rule?`<strong>${rule.title} · </strong>`:''}${row.reason}</span></button>`;
 };
 const primary=[],secondary=[];
 const alerts=active.rows.filter(a=>a.level==='red'||a.level==='check');
 const current=active.rows.find(a=>a.frame===p.ipfFocus?.frame&&a.key===p.ipfFocus?.key&&a.reference===p.ipfFocus.reference&&r===p.ipfFocus.segment);
 const selected=current||alerts.find(a=>a.level==='red')||alerts[0]||active.rows.find(a=>a.frame===(p.state.lift==='deadlift'?r.top:r.bottom))||active.rows[0];
 active.rows.forEach((row,i)=>(['red','check'].includes(row.level)?primary:secondary).push(detail(row,i)));
 return `<div class="autoPanel" data-rep="${p.meta?.id}-${p.index}" data-state="${active.status}">
 <div class="autoTitle"><span class="autoLight ${active.status}"></span><span><small>${l('ANALYSE AUTO','AUTO REVIEW')} · R${p.index+1}</small><strong>${textLight(active.status)}</strong></span></div>
 <div class="autoReps">${statuses}</div>
 <div id="poseStatus" role="status"></div>
 ${primary.join('')}
 ${!primary.length?`<p>${active.rows.some(a=>a.level==='clear')?l('Aucun risque net sur les points mesurables. Des critères restent à vérifier.','No clear risks on measurable checks. Some criteria still need review.'):l('Données insuffisantes pour conclure.','Not enough evidence to tell.')}</p>`:''}
 <div class="ipfTools" data-slot="${p.id}" data-row="${active.rows.indexOf(selected)}">
 <button data-act="ipf-replay" title="${l('Revoir au ralenti autour de cette image','Replay around this frame')}">▷ ${fmt(.25,2)}× · <span>${fmt(p.info.pts[selected.frame],3)} s</span></button>
 ${p.id==='A'?`<button data-act="ipf-note">+ ${l('Note','Note')}</button>`:''}
 <button data-act="ipf-manual">${l('Ma grille','My checklist')} ↓</button></div>
 ${framingPanel(p,r)}${cameraHelp(p,active)}
 ${secondary.length?`<details id="autoDetails" ${!primary.length?'open':''}><summary>${l('Indices et limites','Evidence and limits')} · ${secondary.length}</summary>${secondary.join('')}</details>`:''}
 <p>${l('Expérimental · Une seule vue. Le rouge signale un risque possible. Le blanc est réservé à ta grille complète.','Experimental · One angle. Red flags a possible risk. White requires a complete manual review.')}</p>
 </div>`;
}
