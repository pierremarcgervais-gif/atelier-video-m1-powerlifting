// SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
// SPDX-License-Identifier: GPL-3.0-only
// Studio is a read-only view. No writes to labels, tracking, the trial or the sensor.
import {language,formatNumber as fmt} from './language.js';
import {kept,summary,frameAt,seekTime} from './metrics.js';
import {assess,textLight} from './referee.js';
import {card,checks} from './platform.js';
import {reading,tracker,labelFor} from './tracker.js';
import {concealed} from './validation.js';
const l=(fr,en)=>language()==='en'?en:fr;
const finite=Number.isFinite;
const validPoint=q=>q&&[q[0],q[1],q[2]].every(finite);
const rep=i=>'R'+(i+1);
const seconds=t=>fmt(t,3)+' s';
const signed=(v,n=1)=>finite(v)?(v>0?'+':'')+fmt(v,n):'—';

export function inspectTrack(p,r){
 const {pts,h}=p.info,points=p.state.points,issues=[];
 const fail=(code,f)=>{if(!issues.some(o=>o.code===code))issues.push({code,f})};
 const indices=[r.start,r.bottom,r.push,r.top];
 if(!kept(r)||!indices.every((f,i)=>Number.isInteger(f)&&f>=0&&f<pts.length&&finite(pts[f])&&(!i||f>=indices[i-1]))||r.top<=r.push)
  return {good:false,issues:[{code:'bounds',f:Number.isInteger(r.push)&&finite(pts[r.push])?r.push:0}]};
 let accepted=0;
 for(let i=r.push;i<=r.top;i++){
  const q=points[i],prev=points[i-1],dt=pts[i]-pts[i-1];
  if(i>r.push&&(!finite(dt)||dt<=0||dt>.12))fail('clock',i);
  if(!validPoint(q)){fail('lost',i);continue}
  if(q[2]<.62){fail('weak',i);continue}
  if(i>r.push&&validPoint(prev)&&Math.hypot(q[0]-prev[0],q[1]-prev[1])>Math.max(.045*h,h*2.4*dt))fail('jump',i);
  accepted++;
 }
 const span=r.top-r.push+1;
 if(span<5)fail('short',r.push);
 if(!issues.length&&points[r.push][1]-points[r.top][1]<Math.max(8,h*.015))fail('range',r.push);
 return {good:!issues.length,accepted,span,issues,up:pts[r.top]-pts[r.push]};
}
const names=()=>({
 bounds:l('Bornes à revoir ou essai exclu','Check boundaries or excluded attempt'),
 lost:l('Disque perdu','Missing plate'),clock:l('Temps discontinu','Time gap'),
 weak:l('Suivi fragile','Weak track'),jump:l('Déplacement abrupt','Abrupt displacement'),
 short:l('Moins de cinq images','Fewer than five frames'),range:l('Déplacement vertical trop court','Insufficient vertical travel')
});
const jumpBtn=(i,f,text,mode='frame')=>`<button data-jump="${i}" data-at="${f}" data-mode="${mode}">${text} ↗</button>`;
function diagnostic({p,rows}){
 return `<h3>${l('Fiabilité du tracé','Tracking quality')}</h3><p>${l('Les images utilisables concernent la montée du disque. Une coupure ou un saut suspend les comparaisons. Clique pour vérifier la première image en cause.','Usable frames cover the plate ascent. A gap or jump suspends comparisons. Select the first affected frame to review it.')}</p>
 <div class="srRows">${rows.map(({i,r,a})=>`<div class="srRow"><b>${rep(i)}</b><span>${a.span?`${a.accepted} / ${a.span} ${l('images','frames')}`:'—'}</span>
 <div class="srActions">${a.good?jumpBtn(i,r.push,l('Tracé continu','Continuous track')+' · '+seconds(a.up)):a.issues.map(o=>jumpBtn(i,o.f,names()[o.code]+' · '+seconds(p.info.pts[o.f]))).join('')}</div></div>`).join('')}</div>`;
}
export function showReview(p,api){
 const rows=p.state.segments.map((r,i)=>({r,i,a:inspectTrack(p,r)})),ok=rows.filter(x=>x.a.good);
 const tabs=[
  ['path',l('Trajectoires','Bar paths'),paths,true],
  ['tempo',l('Rythme','Pace'),tempo,false],
  ['speed',l('Vitesses','Speeds'),speeds,false],
  ['signals',l('Commandes','Commands'),signals,false],
  ['queue',l('Revue IPF','IPF review'),reviewList,false],
  ['frames',l('Loupe','Frame strip'),strip,true],
  ['track',l('Suivi','Tracking'),diagnostic,false],
  ['share',l('Partager','Share'),share,true]
 ];
 let active=tabs[0][0],i=rows[p.index]?.a.good?p.index:ok[0]?.i??0,j=ok.find(x=>x.i!==i)?.i??i;
 let stop=()=>{};
 function render(){
  stop();
  const tab=tabs.find(t=>t[0]===active);
  const ctx={p,api,rows,ok,i,j,x:rows[i],y:rows[j]};
  api.openModal(l('Studio de série','Set studio'),`<div class="setReview">
   <div class="srHead"><span>${l('VUE','VIEW')} ${p.id}　/　${p.meta.simulation?l('SIMULATION','SIMULATION'):({bench:'BENCH',squat:'SQUAT',deadlift:'DEADLIFT'}[p.state.lift]||l('SÉRIE','SET'))}</span>
   <b>${ok.length} / ${rows.length} ${l('tracés continus','continuous tracks')}</b></div>
   <div class="srTabs">${tabs.map(([key,label])=>`<button data-view="${key}" aria-pressed="${active===key}">${label}</button>`).join('')}</div>
   <div class="srBody">${tab[3]||active==="tempo"&&ok.length>1?picker(ctx,active):""}${tab[2](ctx)}</div></div>`);
  const root=document.querySelector('.setReview');
  if(active==='path'&&ctx.x?.a.good)cursor(ctx,root);
  if(active==='share'&&ctx.x?.a.good)wireCard(ctx,root);
  if(active==='frames'){
   const dialog=root.closest('dialog');
   const controller=new AbortController();
   stop=()=>controller.abort();
   dialog.addEventListener('close',stop,{once:true,signal:controller.signal});
   showFrames(ctx,root,controller.signal).catch(e=>{if(!controller.signal.aborted)api.problem(e)});
  }
  for(const el of root.querySelectorAll('[data-pick]'))el.onchange=()=>{
   if(el.dataset.pick==='i'){i=+el.value;if(i===j)j=ok.find(x=>x.i!==i)?.i??i}
   else{j=+el.value;if(i===j)i=ok.find(x=>x.i!==j)?.i??j}
   render();document.querySelector(`.setReview [data-pick="${el.dataset.pick}"]`)?.focus({preventScroll:true});
  };
  for(const b of root.querySelectorAll('[data-view]'))b.onclick=()=>{active=b.dataset.view;render();document.querySelector('.setReview [aria-pressed=true]')?.focus({preventScroll:true})};
  for(const b of root.querySelectorAll('[data-jump]'))b.onclick=()=>Promise.resolve(api.go(+b.dataset.jump,+b.dataset.at,b.dataset.mode)).catch(api.problem);
 }
 render();
}

const palette=['#c4f765','#74d6ff'];
function picker({ok,i,j},active){
 if(!ok.length)return '';
 const select=(key,title,value,list)=>`<label>${title}<select data-pick="${key}">${list.map(x=>`<option value="${x.i}" ${value===x.i?'selected':''}>${rep(x.i)} · ${seconds(x.a.up)}</option>`).join('')}</select></label>`;
 return `<div class="srPick">${active==='tempo'?'':select('i',l('Répétition','Rep'),i,ok)}${ok.length>1&&active!=="frames"?select('j',l('Référence','Reference'),j,active==='tempo'?ok:ok.filter(q=>q.i!==i)):''}</div>`;
}
function unavailable(){return `<p>${l('Aucune montée continue. Ouvre Suivi pour vérifier les images.','No continuous ascent. Open Tracking to inspect the frames.')}</p>`}
export function trace(p,r){
 if(!inspectTrack(p,r).good)return null;
 const q=p.state.points,base=q[r.push],h=base[1]-q[r.top][1];
 const line=q.slice(r.push,r.top+1).map(v=>[100*(v[0]-base[0])/h,100*(base[1]-v[1])/h]);
 const dx=line.map(c=>c[0]);
 return {line,drift:dx.at(-1),width:Math.max(...dx)-Math.min(...dx)};
}
function series({p,x,y}){
 return (x===y?[x]:[x,y]).filter(row=>row?.a.good).map(({i,r,a})=>({i,r,up:a.up,...trace(p,r)}));
}
export function project(lines,w=430,h=310){
 const pts=lines.flatMap(x=>x.line);
 const width=Math.max(22,...pts.map(q=>Math.abs(q[0])));
 const top=Math.max(100,...pts.map(q=>q[1])),bottom=Math.min(0,...pts.map(q=>q[1]));
 const scale=Math.min((w-86)/(width*2),(h-48)/(top-bottom));
 return ([x,y])=>[w/2+x*scale,h/2+((top+bottom)/2-y)*scale];
}
const stat=(title,value)=>`<div class="srStat"><small>${title}</small><strong>${value}</strong></div>`;
function paths(ctx){
 const arr=series(ctx);if(!arr.length)return unavailable();
 const xy=project(arr);
 const svg=`<svg viewBox="0 0 430 310" class="srPlot" role="img" aria-label="${l('Trajectoires à partir de la poussée','Bar paths from ascent onset')}">
 ${[0,25,50,75,100].map(v=>`<path d="M48 ${xy([0,v])[1]}h360" stroke="#37414a" stroke-dasharray="3 5"/><text x="8" y="${xy([0,v])[1]+4}" fill="#aebbc6" font-size="11">${v}%</text>`).join('')}
 <path d="M215 12V298" stroke="#566475"/>
 ${arr.map(({line},n)=>`<polyline points="${line.map(v=>xy(v).join(',')).join(' ')}" stroke="${palette[n]}" fill="none" stroke-linejoin="round" stroke-width="3" ${n?'stroke-dasharray="5 4"':''}/><circle cx="${xy(line.at(-1))[0]}" cy="${xy(line.at(-1))[1]}" r="4" fill="${palette[n]}"/>`).join('')}</svg>`;
 return `<div class="srSplit"><div>${svg}<p class="srLegend">← ${l('gauche de l’image','image left')}　·　${l('droite','right')} →</p></div>
 <div><h3>${l('Dérive de la barre','Bar drift')}</h3><p>${l('Départs alignés. Le déplacement horizontal est exprimé en pourcentage de la montée de chaque répétition. Le signe + indique la droite de l’image.','Starts aligned. Horizontal movement is a percentage of each rep’s rise. Positive values point to the right of the image.')}</p>
 ${arr.map(({i,r,drift,width},n)=>`<div class="srLine"><b style="color:${palette[n]}">${n?'┄':'━'} ${rep(i)}</b>${stat(l('Dérive nette','Net drift'),signed(drift)+' %')}${stat(l('Largeur','Span'),fmt(width,1)+' %')}${jumpBtn(i,r.push,l('Départ','Start'))}</div>`).join('')}
 <p>${l('Vue 2D. Un mouvement de caméra peut imiter une dérive.','2D projection. Camera motion can mimic drift.')}</p></div></div>
 <div class="srCursor"><label for="srTime">${l('Temps depuis la poussée','Time from ascent onset')} <output id="srNow"></output></label>
 <input type="range" min="0" step="1" id="srTime"><div class="srActions" id="srSeek"></div></div>`;
}

export function sampleAt(p,r,seconds){
 const t=p.info.pts,dt=t[r.top]-t[r.push];
 if(!finite(seconds)||seconds<0||seconds>dt+1e-7)return null;
 const target=t[r.push]+seconds;
 let f=Math.min(r.top,Math.max(r.push,frameAt(t,target)));
 if(f<r.top&&t[f+1]-target<target-t[f])f++;
 return f;
}
function cursor(ctx,root){
 const lines=series(ctx),xy=project(lines),range=root.querySelector('#srTime'),seek=root.querySelector('#srSeek');
 const svg=root.querySelector('.srPlot');
 const dots=lines.map((_,n)=>{
  const dot=document.createElementNS('http://www.w3.org/2000/svg','circle');
  dot.setAttribute('r',n?6:9);dot.setAttribute('stroke','#0d141b');dot.setAttribute('stroke-width',2);
  dot.setAttribute('fill',palette[n]);svg.append(dot);return dot;
 });
 range.max=Math.round(Math.max(...lines.map(a=>a.up))*1000);
 range.value=Math.round(Math.min(...lines.map(a=>a.up))*580);
 const draw=()=>{
  range.style.setProperty('--pct',(100*range.value/range.max)+'%');
  const t=+range.value/1000;
  root.querySelector('#srNow').textContent=seconds(t);seek.replaceChildren();
  lines.forEach(({i,line,r,up},n)=>{
   const f=sampleAt(ctx.p,r,t<=up+.00051?Math.min(t,up):t);
   const dot=dots[n],b=document.createElement('button');seek.append(b);
   b.style.color=palette[n];dot.style.display=f==null?'none':'';
   if(f==null){b.textContent=rep(i)+' · '+l('Terminée','Finished');b.disabled=true;return}
   const point=line[f-r.push],[x,y]=xy(point);
   dot.setAttribute('cx',x);dot.setAttribute('cy',y);
   b.textContent=rep(i)+' · '+fmt(point[1],0)+' %　↗';
   b.onclick=()=>ctx.api.go(i,f,'frame');
  });
 };
 range.oninput=draw;draw();
}

// First upward crossing per quarter. The final marker includes any settling at the top.
export function splits(p,r){
 const a=inspectTrack(p,r);if(!a.good)return null;
 const q=p.state.points,t=p.info.pts,y=q[r.push][1],h=y-q[r.top][1];
 const edges=[t[r.push]],frames=[r.push];
 let f=r.push+1;
 for(const ratio of [.25,.5,.75]){
  const target=y-h*ratio;
  while(f<r.top&&q[f][1]>target)f++;
  const dy=q[f-1][1]-q[f][1];if(!(dy>0))return null;
  edges.push(t[f-1]+(t[f]-t[f-1])*(q[f-1][1]-target)/dy);
  frames.push(f);
 }
 edges.push(t[r.top]);frames.push(r.top);
 const dt=edges.slice(1).map((v,k)=>v-edges[k]);
 return {dt,frames,edges,resolution:Math.max(...t.slice(r.push+1,r.top+1).map((v,k)=>v-t[k+r.push]))};
}
function tempo({p,ok,j}){
 if(!ok.length)return unavailable();
 const data=ok.map(x=>({...x,...splits(p,x.r)})),ref=data.find(x=>x.i===j)||data[0];
 const max=Math.max(...data.map(x=>x.a.up));
 return `<h3>${l('Où le temps s’accumule','Where time adds up')}</h3>
 <p>${l('Chaque bloc représente un quart de hauteur. Sa largeur indique le temps passé. Clique pour revoir le début de la zone.','Each block spans a quarter of the rise. Its width shows elapsed time. Select it to review the start of that zone.')}</p>
 <div class="srRows">${data.map(({i,dt,a,frames,resolution})=>{
  const delays=dt.map((v,k)=>v-ref.dt[k]),late=delays.indexOf(Math.max(...delays));
  const detail=i===ref.i?l('Référence','Reference'):delays[late]>resolution+ref.resolution?
   `${late*25}–${(late+1)*25} %　+${seconds(delays[late])}`:l('Aucun retard net','No clear delay');
  return `<div class="srPace"><b>${rep(i)}</b><div class="srBand">${dt.map((v,k)=>`<button data-jump="${i}" data-at="${frames[k]}" aria-label="${k*25}–${(k+1)*25} % · ${seconds(v)}" title="${k*25}–${(k+1)*25} % · ${seconds(v)}" style="width:${v/max*100}%"><span>${fmt(v,2)}</span></button>`).join('')}</div>
  <span>${seconds(a.up)}</span><small>${detail}</small></div>`;
 }).join('')}</div><p class="srHint">${l('Le retard affiché est le plus grand écart par quart face à la référence, au-delà d’une image par tracé. Le premier franchissement est interpolé. Le dernier bloc se termine au repère de fin.','Delay shows the largest quarter difference beyond one frame per track. First crossings are interpolated. The last block ends at the finish marker.')}</p>`;
}

// Loss compares each rep with the fastest eligible rep so far, never across sources.
export function velocityRows(p){
 const best={video:0,sensor:0};
 const trial=concealed(p.meta);
 function sample(source,v){
  if(!finite(v)||v<=0)return null;
  best[source]=Math.max(best[source],v);
  return {v,loss:100*(1-v/best[source])};
 }
 return p.state.segments.map((r,i)=>{
  const a=inspectTrack(p,r),m=a.good?summary(p.state,p.info,r):null;
  const video=sample('video',m?.avg*m?.metric);
  const sensor=sample('sensor',trial?null:reading(p,r)?.avg);
  const delta=video&&sensor?video.v-sensor.v:null;
  return {i,video,sensor,delta};
 });
}
function speeds({p}){
 const rows=velocityRows(p);
 if(tracker(p)==='none')return `<h3>${labelFor('none')}</h3><p>${l('Calibre une longueur dans Mesures pour obtenir des m/s. La perte est relative à la meilleure montée jusque-là.','Calibrate a length in Measurements to get m/s. Loss is relative to the fastest ascent so far.')}</p>
 <div class="srRows">${rows.map(({i,video})=>`<div class="srRow">${jumpBtn(i,p.state.segments[i].push,rep(i))}<span>${fmt(video?.v,3)} m/s</span><span>${l('Perte','Loss')} · ${fmt(video?.loss,1)} %</span></div>`).join('')}</div>`;
 const pairs=rows.filter(q=>finite(q.delta));
 const bias=pairs.reduce((s,q)=>s+q.delta,0)/pairs.length;
 const mae=pairs.reduce((s,q)=>s+Math.abs(q.delta),0)/pairs.length;
 const cell=q=>q?`<strong>${fmt(q.v,3)}</strong><small>${fmt(q.loss,1)} %</small>`:'—';
 return `<h3>${l('Vitesse moyenne et perte','Mean speed and loss')}</h3>
 <p>${l('La perte compare chaque vitesse au meilleur résultat atteint jusque-là dans la même colonne. La vidéo utilise le déplacement mesuré et une échelle connue.','Loss compares each speed to the best so far in its column. Video uses measured displacement and a known scale.')}</p>
 <div class="srLine">${stat(l('Paires','Pairs'),pairs.length)}${stat(l('Vidéo − capteur','Video − sensor'),signed(bias,3)+' m/s')}${stat(l('Écart absolu moyen','Mean absolute difference'),fmt(mae,3)+' m/s')}</div>
 <div class="srTable"><table><thead><tr><th>Rep</th><th>${l('Vidéo','Video')} · m/s</th><th>${labelFor(tracker(p))} · m/s</th><th>Δ m/s</th></tr></thead><tbody>
 ${rows.map(({i,video,sensor,delta})=>`<tr><td>${jumpBtn(i,p.state.segments[i].push,rep(i))}</td><td>${cell(video)}</td><td>${cell(sensor)}</td><td>${signed(delta,3)}</td></tr>`).join('')}</tbody></table></div>
 <p class="srHint">${concealed(p.meta)?l('Essai à l’aveugle. Les données du capteur restent masquées.','Blind trial. Sensor data is hidden.'):l('Dans Mesures, vérifie l’échelle et la série du capteur. Un nombre de répétitions différent empêche le jumelage. Les limites de montée peuvent différer entre les deux sources.','In Measurements, check calibration and the tracker set. Counts must match. Ascent boundaries may differ between sources.')}</p>`;
}

export function signalsFor(p,r){
 const t=p.info.pts;
 const lead=p.state.lift==='squat'?[['Squat','start']]:p.state.lift==='bench'?[['Start','start'],['Press','push']]:[];
 const cues=p.state.lift==='deadlift'?[['Down','top']]:lead.length?[...lead,['Rack','top']]:[];
 const spacing=f=>Math.max(t[f]-(t[f-1]??t[f]),(t[f+1]??t[f])-t[f]);
 return cues.map(([cue,phase])=>{
  const f=r.events?.[cue.toLowerCase()],edge=r[phase],last=phase==='top';
  const valid=Number.isInteger(f)&&finite(t[f])&&finite(t[edge]);
  const gap=valid?(last?1:-1)*(t[f]-t[edge]):null;
  const uncertainty=valid?spacing(f)+spacing(edge):null;
  const status=!valid?'missing':!finite(uncertainty)||uncertainty<=0||Math.abs(gap)<=uncertainty?'near':gap<0?'early':'after';
  return {cue,edge,phase,f:valid?f:null,last,gap,status,uncertainty};
 });
}
function signals({rows,p}){
 const body=rows.flatMap(({r,i})=>!kept(r)?[]:signalsFor(p,r).map(q=>{
  const label=q.last?l('Fin','Finish'):q.phase==='push'?l('Poussée','Press onset'):l('Descente','Descent');
  const state={near:l('Trop proche','Too close'),early:l('Ordre à vérifier','Check order'),missing:l('À placer','Mark cue'),after:l('Ordre attendu','Expected order')}[q.status];
  const cue=q.f===null?jumpBtn(i,q.edge,q.cue,'ipf'):jumpBtn(i,q.f,q.cue+' · '+seconds(p.info.pts[q.f]),'ipf');
  const marker=jumpBtn(i,q.edge,label+' · '+seconds(p.info.pts[q.edge]),'ipf');
  return `<div class="srRow"><b>${rep(i)}</b><div class="srActions">${q.last?marker:cue} → ${q.last?cue:marker}</div><span class="${q.status==='early'?'amber':''}">${state} ${q.gap===null?'':signed(q.gap*1000,0)+' ms'}</span></div>`;
 })).join('');
 return `<h3>${l('Chronologie des signaux','Command timing')}</h3><p>${l('La flèche donne l’ordre attendu. Un écart négatif indique un ordre inversé. Un instant sonore doit avoir été confirmé dans IPF.','Arrows indicate expected order. Negative values indicate reverse order. Confirm the sound marker in IPF first.')}</p>
 <div class="srRows">${body||l('Choisis un mouvement de compétition et une répétition complète.','Select a competition lift and a full rep.')}</div>
 <p class="srHint">${l('La marge utilise une image locale de chaque côté du calcul. Le décalage du son et le pointage manuel ajoutent de l’incertitude. Aucun feu supplémentaire.','The margin uses one local frame at each marker. Audio lag and manual placement add uncertainty. This table assigns no additional lights.')}</p>`;
}

export function queue(p){
 if(!['squat','bench','deadlift'].includes(p.state.lift))return [];
 const rules=checks(p.state.lift),order=['red','check','neutral'];
 return p.state.segments.flatMap((r,i)=>!kept(r)?[]:assess(p,r).rows
  .filter(c=>order.includes(c.level)&&c.reference==null&&finite(p.info.pts[c.frame]))
  .map(c=>({...c,i,rule:rules.find(x=>x.key===c.key)})))
  .sort((a,b)=>order.indexOf(a.level)-order.indexOf(b.level)||a.frame-b.frame||a.i-b.i);
}
function reviewList({p,api}){
 const entries=queue(p),risks=entries.filter(x=>x.level!=='neutral'),unknown=entries.slice(risks.length);
 const line=q=>`<article class="srCase ${q.level}"><div><div class="srActions"><b>${rep(q.i)} · ${textLight(q.level)}</b>${q.level!=='neutral'&&q.rule?card(q.rule.code):''} <span>${api.esc(q.rule?.title??'')}</span></div>
 <p>${api.esc(q.reason)}</p></div><div class="srActions">${jumpBtn(q.i,q.frame,seconds(p.info.pts[q.frame]),'ipf')}${jumpBtn(q.i,q.frame,'▶ 0.25×','slow')}</div></article>`;
 return `<h3>${l('À revoir en priorité','Review first')}</h3>
 <p>${l('Les motifs sont classés par risque, puis par instant. Un feu expérimental ne décide jamais de la validité de l’essai.','Reasons are ranked by risk, then time. An experimental light cannot validate a lift.')}</p>
 ${!p.meta.competition?`<p class="amber">${l('Vérifie si ces critères s’appliquent à cette variante.','Check whether these criteria apply to this variation.')}</p>`:''}
 ${!p.ipfPose&&!p.meta.simulation?`<p class="srHint">${l('Ouvre IPF dans le lecteur et laisse finir la détection pour inclure la posture.','Open IPF in the player and wait for posture detection to finish.')}</p>`:''}
 <div class="srRows">${risks.map(line).join('')||`<p>${l('Aucune alerte prioritaire sur les mesures disponibles.','No priority alerts from the available measurements.')}</p>`}</div>
 ${unknown.length?`<details class="srUnknown" ${!risks.length?'open':''}><summary>${l('Critères à confirmer','Criteria to confirm')} · ${unknown.length}</summary>${unknown.map(line).join('')}</details>`:''}`;
}

export function neighbors(pts,f,step){
 if(!Number.isInteger(f)||!finite(pts[f])||!finite(step)||step<=0)return [];
 const nearest=t=>{
  if(t<pts[0]||t>pts.at(-1))return null;
  const k=frameAt(pts,t);
  const n=pts[k+1]-t<t-pts[k]?k+1:k;
  return n===f||Math.abs(pts[n]-t)>Math.max(.042,.4*step)?null:n;
 };
 return [nearest(pts[f]-step),f,nearest(pts[f]+step)];
}
function strip({p,x}){
 if(!x?.a.good)return unavailable();
 const f=p.state.lift==='deadlift'?'top':'bottom';
 return `<div class="srStrip"><h3>${l('Juste avant et juste après','Just before and after')}</h3>
 <div class="srPick"><label>${l('Instant','Moment')}<select data-moment>${[['start',l('Départ','Start')],['bottom',l('Point bas','Bottom')],['push',l('Poussée','Ascent')],['top',l('Fin','Finish')]].map(([key,name])=>`<option value="${key}" ${key===f?'selected':''}>${name}</option>`).join('')}</select></label>
 <label>± <select data-delay><option value="0.08">80 ms</option><option selected value=".16">160 ms</option><option value=".32">320 ms</option></select></label></div>
 <div class="srFrames"></div><p class="srHint">${l('Les temps indiquent les images les plus proches. Clique sur une image pour la revoir. Les images restent dans ce lecteur.','Timestamps show nearest frames. Select an image to reopen it. Frames stay in this player.')}</p></div>`;
}
async function showFrames({p,x,api},root,signal){
 if(!x?.a.good)return;
 const v=document.createElement('video'),target=root.querySelector('.srFrames');
 const moment=root.querySelector('[data-moment]'),delay=root.querySelector('[data-delay]');
 const unavailable=l('Image indisponible','Frame unavailable');
 v.muted=true;v.preload='auto';v.playsInline=true;
 let request=0;
 const wait=(event,set)=>new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>finish(false),9000);
  const ok=()=>finish(true),bad=()=>finish(false);
  function finish(success){
   clearTimeout(timer);v.removeEventListener(event,ok);v.removeEventListener('error',bad);signal.removeEventListener('abort',bad);
   if(success)resolve();else reject(Error(unavailable));
  }
  v.addEventListener(event,ok);v.addEventListener('error',bad);signal.addEventListener('abort',bad,{once:true});
  try{set()}catch{bad()}
 });
 const dispose=()=>{v.removeAttribute('src');v.load()};
 signal.addEventListener('abort',dispose,{once:true});
 moment.disabled=delay.disabled=true;
 try{await wait('loadeddata',()=>{v.src=p.video.src})}
 catch{if(!signal.aborted)target.textContent=unavailable;return}
 let busy=false;
 async function update(){
  ++request;if(busy)return;
  busy=true;
  try{
   while(!signal.aborted&&root.isConnected){
    const id=request,pts=p.info.pts,center=x.r[moment.value],frames=neighbors(pts,center,+delay.value);
    target.replaceChildren();
    for(const f of frames){
     if(signal.aborted||id!==request)break;
     const b=document.createElement('button');b.disabled=true;target.append(b);b.textContent='…';
     if(f===null){b.textContent=unavailable;continue}
     try{
      await wait('seeked',()=>{v.currentTime=seekTime(pts,f)});
      if(signal.aborted||id!==request)break;
      if(!v.videoWidth||!v.videoHeight||v.readyState<2||Math.abs(v.currentTime-seekTime(pts,f))>.03)throw Error();
      const c=document.createElement('canvas');
      c.width=Math.min(760,v.videoWidth);c.height=Math.round(c.width*v.videoHeight/v.videoWidth);
      c.getContext('2d').drawImage(v,0,0,c.width,c.height);
      b.replaceChildren(c,seconds(pts[f])+' · '+signed((pts[f]-pts[center])*1000,0)+' ms');
      b.disabled=false;b.onclick=()=>api.go(x.i,f,'frame');
     }catch{b.textContent=unavailable}
    }
    if(id===request)break;
   }
  }finally{busy=false}
 }
 moment.disabled=delay.disabled=false;
 moment.onchange=delay.onchange=()=>update().catch(api.problem);
 await update();
}

// An explicit allowlist is the entire renderer input. No video, names, notes, IDs or loads.
export function cardData(ctx){
 const lift=({squat:'SQUAT',bench:'BENCH PRESS',deadlift:'DEADLIFT'})[ctx.p.state.lift];
 return {lift:typeof lift==='string'?lift:'LIFT',simulation:!!ctx.p.meta.simulation,
  lines:series(ctx).map(({i,r,up,line})=>({number:i+1,up,line,quarters:splits(ctx.p,r).dt}))};
}
export const formats={square:[1080,1080],portrait:[1080,1350],story:[1080,1920]};
function share(ctx){
 if(!ctx.x?.a.good)return unavailable();
 return `<div class="srShare"><div class="srProof"><canvas id="setCard"></canvas></div>
 <div><h3>${l('Une carte sans vidéo','A video-free card')}</h3><p>${l('Seuls le mouvement, les numéros des répétitions, les tracés et les durées sont dessinés. La charge, les notes, la date, le son et les images restent privés.','Only lift, rep numbers, paths and durations appear. Load, notes, date, audio and frames stay private.')}</p>
 <label>Format<select id="srSize"><option value="portrait">4:5 · 1080 × 1350</option><option value="story">9:16 · 1080 × 1920</option><option value="square">1:1 · 1080 × 1080</option></select></label>
 <button class="primary" id="srSave">${l('Enregistrer la carte PNG','Save PNG card')} ↓</button><p class="srHint">${l('Vérifie l’aperçu avant de publier. Aucun envoi automatique.','Review the preview before posting. No automatic uploads.')}</p></div></div>`;
}
function wireCard(ctx,root){
 const data=cardData(ctx),size=root.querySelector('#srSize'),canvas=root.querySelector('#setCard');
 const preview=()=>drawCard(canvas,data,size.value);
 size.onchange=preview;preview();
 root.querySelector('#srSave').onclick=()=>{
  const file='M1-'+size.value+'.png';
  canvas.toBlob(blob=>blob?ctx.api.download(blob,file):ctx.api.problem(Error(l('Création impossible.','Export failed.'))),'image/png');
 };
}
function drawCard(canvas,data,form){
 const [w,h]=formats[form];canvas.width=w;canvas.height=h;
 const c=canvas.getContext('2d'),ink='#f6fafc',muted='#b0bec7',green=palette[0];
 const {lines,simulation,lift}=data;
 const text=(s,x,y,font,colour=ink,align='left')=>{
  c.fillStyle=colour;c.font=font+' "Segoe UI",sans-serif';c.textAlign=align;c.fillText(s,x,y);
 };
 const rule=(x,y,u,v,colour,thick=2)=>{
  c.strokeStyle=colour;c.lineWidth=thick;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke();
 };
 const safe=form==='story'?155:0,header=72+safe,top=header+170;
 const bottom=h-332-safe,plotH=bottom-top;
 c.fillStyle='#0e141a';c.fillRect(0,0,w,h);
 c.fillStyle=green;c.fillRect(64,header-24,48,24);
 text('M1   /   '+l('ATELIER VIDÉO','VIDEO WORKSHOP'),135,header,'700 31px',green);
 text(simulation?l('SIMULATION','SIMULATION'):l('MONTÉE  /  2D','ASCENT  /  2D'),1016,header,'600 29px',muted,'right');
 text(lift,58,header+112,'800 94px');
 text(l('Trajectoire','Bar path'),1016,header+107,'500 36px',muted,'right');
 c.fillStyle='#161f28';c.beginPath();c.roundRect(62,top,956,plotH,26);c.fill();
 const projectPath=project(lines,810,plotH-60),xy=q=>{const [a,b]=projectPath(q);return [a+135,b+top+30]};
 for(const v of [0,25,50,75,100]){
  const y=xy([0,v])[1];rule(190,y,970,y,'#344451');text(v+'%',169,y+9,'600 25px',muted,'right');
 }
 rule(540,top+20,540,bottom-20,'#556474');
 lines.forEach(({line},k)=>{
  c.lineJoin='round';c.lineWidth=10;c.strokeStyle=palette[k];c.beginPath();c.setLineDash(k?[14,12]:[]);
  line.forEach((point,n)=>{const [x,y]=xy(point);if(n)c.lineTo(x,y);else c.moveTo(x,y)});
  c.stroke();c.setLineDash([]);c.fillStyle=palette[k];c.beginPath();c.arc(...xy(line.at(-1)),12,0,Math.PI*2);c.fill();
 });
 text(l('Temps par quart de hauteur','Time per height quarter'),64,bottom+55,'500 29px',muted);
 const longest=Math.max(...lines.map(r=>r.up));
 lines.forEach(({up,quarters,number},k)=>{
  const y=bottom+119+70*k;
  text('R'+number,65,y,'700 39px',palette[k]);text(fmt(up,3)+' s',1016,y,'700 40px',ink,'right');
  let x=190;
  quarters.forEach((t,n)=>{const span=600*t/longest;c.fillStyle=palette[k];c.globalAlpha=1-.16*n;c.fillRect(x,y-29,Math.max(0,span-5),29);x+=span});
  c.globalAlpha=1;
 });
 rule(64,bottom+237,1016,bottom+237,'#33414b');
 text(l('Départs alignés   /   Hauteur normalisée','Starts aligned   /   Normalized height'),64,bottom+282,'500 26px',muted);
 const version=document.querySelector('.release')?.textContent.match(/^\d+/)?.[0];
 text(version?'M1   •   '+version:'M1',1016,bottom+282,'700 26px',green,'right');
}
