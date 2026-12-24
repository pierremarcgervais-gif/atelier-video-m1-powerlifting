// SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
// SPDX-License-Identifier: GPL-3.0-only
import {language,formatNumber as fmt} from './language.js';
import {variant,variantLabel,convert,series,profile,weightAt,trends,recentRange,targetLoad,effort,estimate,neighbour} from './strength.js';
const l=(fr,en)=>language()==='en'?en:fr;
const $=s=>document.querySelector(s);
const lifts=['squat','bench','deadlift'],names={squat:'Squat',bench:'Bench press',deadlift:'Deadlift'};
const num=n=>fmt(n,1),speed=v=>fmt(v,2);
const range=(r,u)=>r?num(r[0])+' – '+num(r[2])+' '+u:'—';
const size=bytes=>fmt(bytes/1e6,1)+' MB';
const title=(small,big)=>`<div class="kicker">${small}</div><h3>${big}</h3>`;
const field=(id,label,value='',min=0,max=2000,step='any')=>`<label>${label}<input type="number" id="${id}" min="${min}" max="${max}" step="${step}" value="${value??''}"></label>`;
const option=(v,n,s)=>`<option value="${v}" ${v===s?'selected':''}>${n}</option>`;
const radio=(key,val,label,on)=>`<button data-choice="${key}" data-value="${val}" aria-pressed="${on}" class="${on?'on':''}">${label}</button>`;
const chip=(label,big,sub)=>`<div class="stat"><small>${label}</small><b>${big}</b><small>${sub}</small></div>`;
const demo=()=>lifts.flatMap((lift,k)=>[5,6,7,8,7,8,9,10,8,9,10,8].map((n,i)=>{
 const load=[150,95,185][k]+(n-5)*5+Math.floor(i/4)*2.5;
 const v=.54-(load-[150,95,185][k])*.012+(i%3)*.008;
 return {id:'demo'+lift+i,sensor:'s'+lift+i,date:new Date(Date.UTC(2026,8,i*6+1)).toISOString().slice(0,10),
  rpe:n,weight:load,reps:1,unit:'kg',exercise:['low bar squat','comp bench','sumo deadlift'][k],lift,repone:[v],occasion:'training'};
}));
function plot(pts,unit,type,line){
 if(!pts.length)return `<p class="emptyChart">${l('Courbe disponible après la première mesure.','The chart appears after your first reading.')}</p>`;
 const vel=type==='speed',xv=pts.map(p=>p.x),yv=pts.map(p=>p.y);
 const min=Math.min(...xv),max=Math.max(...xv),lo=Math.min(...yv),hi=Math.max(...yv);
 const x=v=>max===min?212:48+338*(v-min)/(max-min);
 const y=v=>hi===lo?78:132-104*(v-lo)/(hi-lo);
 const path=pts.map(p=>x(p.x)+','+y(p.y)).join(' ');
 const color=vel?'#79d8ff':'#c5f769';
 const axis=v=>vel?num(v):new Date(v).toISOString().slice(5,10);
 return `<svg class="perfPlot" viewBox="0 0 414 171" role="img" aria-label="${vel?l('Charge et vitesse','Load and speed'):l('Maximum estimé','Estimated max')}">
  ${(hi===lo?[hi]:[hi,(hi+lo)/2,lo]).map(v=>`<path d="M44 ${y(v)}H400" stroke="#37414a" stroke-dasharray="3 4"/><text x="37" y="${y(v)+4}" text-anchor="end">${vel?speed(v):num(v)}</text>`).join('')}
  ${!vel?`<path d="M${x(min)},143 L${path} L${x(max)},143 Z" fill="#bbf4690d"/><polyline points="${path}" stroke="${color}" stroke-width="2.4" fill="none"/>`:line?`<path d="M${x(min)},${y(line.predict(min))} L${x(max)},${y(line.predict(max))}" stroke="${color}" stroke-width="1.8" stroke-dasharray="5 4"/>`:''}
  ${pts.map(p=>`<circle cx="${x(p.x)}" cy="${y(p.y)}" r="4.7" stroke="#14191e" stroke-width="1.8" fill="${color}"><title>${axis(p.x)} · ${vel?speed(p.y)+' m/s':num(p.y)+' '+unit}</title></circle>`).join('')}
  ${(min===max?[min]:[min,max]).map(v=>`<text x="${x(v)}" y="161" text-anchor="middle">${axis(v)}</text>`).join('')}</svg>`;
}
import {labelFor} from './tracker.js';
export async function performanceView(ctx){
 const {api,job,openModal,esc,opt,btn,message,problem,refresh,all,screens,chosen}=ctx;
 const data=await api('strength');
 let profileData=data.profile,unit=profileData.unit,tab='profile',sample=false,source=data.tracker==='none'?'video':data.tracker||'repone';
 let lift=lifts.includes(chosen?.lift)?chosen.lift:'squat',key=chosen?variant(chosen):'',context='',focus=chosen?.id;
 const open=new Set(screens.map(p=>p.meta.id));
 const app=()=>$('#perf');
 function paint(){
  const rows=sample?demo():data.rows;
  const subset=rows.filter(m=>m.lift===lift);
  const vars=new Map(subset.map(m=>[variant(m),variantLabel(m)]));
  const ordered=[...vars].sort(([a],[b])=>subset.filter(m=>variant(m)===b).length-subset.filter(m=>variant(m)===a).length);
  if(!vars.has(key))key=ordered[0]?.[0]||'';
  app().innerHTML=`<div class="perfNav">
   <div class="line">${radio('tab','profile',l('Profil de force','Strength profile'),tab==='profile')}${radio('tab','calculator',l('Calculateur RPE','RPE calculator'),tab==='calculator')}${radio('tab','goals',l('Maxima et cibles','Bests and goals'),tab==='goals')}${radio('tab','storage',l('Stockage','Storage'),tab==='storage')}</div>
   ${tab==='profile'?radio('sample','toggle',sample?l('Revenir à mes données','Back to my data'):l('Voir un exemple','See example'),sample):''}
   </div><div id="view"></div>`;
  if(tab==='calculator')return calculator();
  if(tab==='goals')return goals();
  if(tab==='storage')return storage();
  const filtered=subset.filter(m=>variant(m)===key&&(!context||m.occasion===context));
  const rs=series(filtered,unit,source);
  const times=trends(rs),range3=recentRange(times),fit=profile(rs);
  const latest=times[0]?.range,previous=times[1]?.range;
  const delta=latest&&previous?latest[1]-previous[1]:null;
  const g=sample?{best:convert([175,120,210][lifts.indexOf(lift)],'kg',profileData.unit),target:convert([185,130,220][lifts.indexOf(lift)],'kg',profileData.unit)}:profileData.goals[lift]||{};
  const explain={few:l('Il faut 4 charges et 3 jours au minimum.','At least 4 loads and 3 days are needed.'),span:l('Étendue de charge trop faible (< 10 %).','Load range too narrow (< 10%).'),scatter:l('Relation trop dispersée ou pente insuffisante.','Too much scatter or too little decline.')};
  const c=fit.line;
  $('#view').innerHTML=`${sample?`<p class="sampleBar">${l('EXEMPLE · Données fictives, aucune sauvegarde','EXAMPLE · Fictional data, nothing saved')}</p>`:''}
  <div class="toolbar3">
  <div>${lifts.map(k=>radio('lift',k,names[k],k===lift)).join('')}</div>
  <select aria-label="${l('Variante','Variation')}" id="perfVariant">${ordered.map(([k,name])=>opt(k,name,k===key)).join('')||opt('',l('Aucune variante','No variation'),true)}</select>
  <select id="perfContext" aria-label="${l('Contexte','Context')}">${option('',l('Tout contexte','All contexts'),context)}${option('training',l('Entraînement','Training'),context)}${option('meet',l('Compétition','Meet'),context)}</select>
  <select id="perfSource" aria-label="Source">${sample?option('repone','RepOne',source):data.tracker!=='none'?option(data.tracker||'repone',labelFor(data.tracker),source):''}${option('video',l('Vidéo calibrée','Calibrated video'),source)}</select>
  <select id="perfUnit" aria-label="${l('Unité','Unit')}">${option('kg','kg',unit)}${option('lb','lb',unit)}</select></div>
  ${!rs.length?`<p class="sampleBar">${l('Ajoute une vidéo et saisis la date, la charge, les répétitions et ton RPE dans la fiche de série. Tu peux aussi explorer un exemple.','Add a video and enter the date, load, reps and your RPE in the set details. You can also explore an example.')}</p>`:''}
  <div class="statLine">
   ${chip(l('1RM estimé · RPE','Estimated 1RM · RPE'),range3?num(range3[1])+' '+unit:'—',range(range3,unit))}
   ${chip(l('Évolution du 1RM estimé','Estimated 1RM change'),delta==null?'—':(delta>0?'+':'')+num(delta)+' '+unit,l('Deux dernières séances','Last two sessions'))}
   ${chip(l('1RM estimé · vitesse','Estimated 1RM · speed'),fit.max?num(fit.max)+' '+unit:'—',fit.mvt?l('Seuil personnel','Personal threshold')+' · '+speed(fit.mvt)+' m/s':l('2 jours avec 1 rep @10 requis','Needs 2 days with 1 rep @10'))}
   ${chip(l('Cible en compétition','Meet goal'),g.target?num(convert(g.target,profileData.unit,unit))+' '+unit:'—',g.best?l('Record','Best')+' · '+num(convert(g.best,profileData.unit,unit))+' '+unit:l('À saisir dans Maxima et cibles','Set in Bests and goals'))}
  </div>
  <div class="duo">
  <article>${title('01 / '+l('TRAJECTOIRE','TREND'),l('Force estimée','Estimated strength')+' · '+unit)}
   ${plot(times.slice(0,24).reverse().map(p=>({x:Date.parse(p.date),y:p.range[1]})),unit,'time')}
   <p>${times.length} ${l('séances cotées · médiane des 3 dernières disponibles','rated sessions · median of up to 3 latest sessions')}</p>
   <div class="calc">${field('nTarget',l('Rép.','Reps'),3,1,10,1)}${field('rTarget','RPE',8,5,10,.5)}<output id="target"></output></div>
  </article>
  <article>${title('02 / '+l('VITESSE','VELOCITY'),l('Charge et vitesse','Load and velocity')+' · '+unit+' / m/s')}
   ${plot(fit.pts,unit,'speed',c)}
   <p>${fit.count} ${l('séries','sets')} · ${fit.pts.length} ${l('charges','loads')} · ${fit.days} ${l('jours','days')} · ${c?'R² '+speed(c.r2):explain[fit.reason]}</p>
   <div class="calc">${field('vTarget',l('Cible en m/s','Target m/s'),c?Number(c.predict((fit.low+fit.high)/2).toFixed(2)):'',.01,3,.01)}<output id="loadTarget"></output></div>
  </article></div>
  <article class="history">
   ${title('03 / '+l('RESSENTI','EFFORT'),l('Ton RPE et la dernière répétition','Your RPE and the last rep'))}
   <div id="effort"></div>
   <div class="past"><table><thead><tr>${[l('Séance','Session'),l('Charge','Load')+' · '+unit,'RPE','e1RM',l('1re','First')+' m/s',l('Dern.','Last')+' m/s',l('Perte','Loss'),''].map(v=>`<th>${v}</th>`).join('')}</tr></thead><tbody>${rs.map((r,i)=>`<tr><td><button class="quiet" data-row="${i}">${esc(r.date)}</button></td><td>${num(r.load)} × ${r.reps}</td><td>${num(r.rpe)}</td><td>${num(r.range?.[1])}</td><td>${speed(r.first)}</td><td>${speed(r.last)}</td><td>${r.loss==null?'—':num(r.loss)+' %'}</td><td>${r.offline?l('Archivée','Archived'):sample?'':btn('open',l('Revoir','Review')+' ↗',`data-id="${esc(r.id)}" data-slot="A"`,'quiet')}</td></tr>`).join('')}</tbody></table></div></article>
  <details id="methods"><summary>${l('Comprendre les estimations et leurs limites','How estimates work and when they stop')}</summary>
  <p>${l('Charge × [1 + 3 % × (répétitions − 1 + 10 − RPE)]. La plage teste 2 à 4 %, sans valeur de probabilité. RPE 5 à 10, jusqu’à 10 répétitions et 12 avec la réserve. La charge calculée inverse cette relation. Ces scénarios ne prescrivent pas une séance.','Load × [1 + 3% × (reps − 1 + 10 − RPE)]. The range tests 2 to 4% and has no probability attached. RPE 5–10, up to 10 reps and 12 with reserve. The load calculator inverts this relation. These scenarios are not a training plan.')}</p>
  <p>${l('La première répétition donne la vitesse concentrique moyenne par charge. La perte compare la dernière à la plus rapide. La vidéo demande une échelle et des répétitions confirmées complètes. Un capteur exige une série associée. Une courbe par source et variante, pour un seul athlète.','First-rep mean concentric velocity by load. Loss compares the last rep with the fastest one. Video needs calibration and confirmed complete reps. A tracker needs a linked set. One curve per source and variation, for one athlete.')}</p>
  <p>${l('Le modèle de vitesse utilise les pentes médianes. Le 1RM demande une vitesse personnelle sur deux jours avec un single @10 et reste à ±10 % de la charge la plus lourde. Erreur absolue médiane en retirant un jour à la fois','The velocity model uses median slopes. A 1RM needs personal single @10 speeds on two days and stays within 10% of the heaviest load. Median absolute error leaving one day out')} · ${fit.error==null?'—':num(fit.error)+' '+unit} (n = ${fit.n}).</p>
  <p>${filtered.length-rs.length} ${l('séries incomplètes dans ce filtre','incomplete sets in this view')} · ${sample?0:data.hidden} ${l('masquées pour validation','held for validation')} · ${sample?0:data.errors} ${l('fichiers à vérifier','files to check')}</p></details>`;
  function calc(){
   const target=targetLoad(range3,+$('#nTarget').value,+$('#rTarget').value);
   $('#target').innerHTML=`<small>${l('Charge estimée','Estimated load')}</small><b>${target?num(target[1])+' '+unit:'—'}</b><small>${range(target,unit)}</small>`;
   const load=weightAt(fit,+$('#vTarget').value);
   $('#loadTarget').innerHTML=`<small>${l('Charge à cette vitesse','Load at this velocity')}</small><b>${load?num(load)+' '+unit:'—'}</b><small>${c?speed(c.predict(fit.high))+' – '+speed(c.predict(fit.low))+' m/s':l('Profil incomplet','Incomplete profile')}</small>`;
  }
  function compare(i){
   const r=rs[i];if(!r)return;
   focus=r.id;
   const value=effort(r,rs),near=neighbour(r,rs);
   for(const button of document.querySelectorAll('[data-row]'))button.closest('tr').classList.toggle('selected',+button.dataset.row===i);
   const msg=!r.rpe?l('Donne d’abord ton RPE.','Rate this set first.'):!r.last?l('Il manque une vitesse pour cette série.','This set needs a velocity.'):l('Il faut au moins 4 jours antérieurs comparables et une relation stable.','Needs at least 4 comparable prior days with a stable trend.');
   $('#effort').innerHTML=`<span>${esc(r.date)} · ${l('RPE déclaré','Your RPE')} <b>${num(r.rpe)}</b></span> <span>${l('RPE estimé','Estimated RPE')} <b>${num(value?.value)}</b></span><small>${value?value.n+' '+l('jours antérieurs · vitesse finale','prior days · last-rep speed'):msg}</small>${near?`<small>${l('Repère historique','Historical reference')} · ${esc(near.date)} · ${num(near.load)} ${unit} × ${near.reps} · ${speed(near.last)} m/s · RPE ${num(near.rpe)}</small>`:''}`;
  }
  for(const el of document.querySelectorAll('.calc input'))el.oninput=calc;
  for(const el of document.querySelectorAll('[data-row]'))el.onclick=()=>compare(+el.dataset.row);
  $('#perfVariant').onchange=e=>{key=e.target.value;paint()};
  $('#perfContext').onchange=e=>{context=e.target.value;paint()};
  $('#perfUnit').onchange=e=>{unit=e.target.value;paint()};
  $('#perfSource').onchange=e=>{source=e.target.value;paint()};
  calc();compare(Math.max(0,rs.findIndex(r=>r.id===focus)));
 }
 function calculator(){
  const r=chosen&&!['blind','sealed'].includes(chosen.trial)&&!chosen.simulation?chosen:null;
  const u=r?.unit||unit;
  $('#view').innerHTML=`<div class="duo"><article>${title(l('EFFORT OBSERVÉ','OBSERVED EFFORT'),l('Estimer ton 1RM','Estimate your 1RM'))}
   <div class="line">${field('rpeLoad',l('Charge','Load'),r?.weight,.01)}
   <label>${l('Unité','Unit')}<select id="calcUnit">${option('kg','kg',u)}${option('lb','lb',u)}</select></label>
   ${field('rpeReps',l('Rép.','Reps'),r?.reps||1,1,10,1)}${field('rpeAt','RPE',r?.rpe??'',5,10,.5)}</div><div id="rpeCalc"></div>
   <p>${l('Entre ta charge, 1 à 10 répétitions et un RPE de 5 à 10. Maximum de 12 répétitions en incluant la réserve.','Enter your load, 1 to 10 reps and RPE 5 to 10. Limit of 12 reps including reserve.')}</p></article>
   <article>${title(l('SCÉNARIO','SCENARIO'),l('Changer le nombre de répétitions','Try a different rep count'))}
   <div class="line">${field('rpePlan',l('Rép. visées','Target reps'),3,1,10,1)}${field('rpeGoal',l('RPE cible','Target RPE'),8,5,10,.5)}</div>
   <div id="rpeScenario"></div><p>${l('Estimation indicative. Le calculateur ne modifie ni la série ni le programme.','A rough estimate. This calculator never changes a saved set or a training plan.')}</p></article></div>
   <p>${l('Charge × [1 + 3 % × (répétitions − 1 + 10 − RPE)]. La plage montre l’effet d’une hypothèse de 2 à 4 %.','Load × [1 + 3% × (reps − 1 + 10 − RPE)]. The range shows the effect of using 2 to 4%.')}</p>`;
  let previous=u;
  const update=()=>{
   const now=$('#calcUnit').value;
   if(now!==previous&&$('#rpeLoad').value)$('#rpeLoad').value=Number(convert(+$('#rpeLoad').value,previous,now).toFixed(3));
   previous=now;
   const base=estimate(+$('#rpeLoad').value,+$('#rpeReps').value,+$('#rpeAt').value);
   const other=targetLoad(base,+$('#rpePlan').value,+$('#rpeGoal').value);
   $('#rpeCalc').innerHTML=chip('1RM',base?num(base[1])+' '+now:'—',range(base,now));
   $('#rpeScenario').innerHTML=chip(l('Charge estimée','Estimated load'),other?num(other[1])+' '+now:'—',range(other,now));
  };
  $('#view').oninput=update;update();
 }
 function goals(){
  const g=profileData.goals;
  let old=profileData.unit;
  $('#view').innerHTML=`<article>${title('S / B / D',l('Ta prochaine compétition','Your next meet'))}
  <p>${l('Entre tes meilleures barres validées et tes cibles. Un total apparaît lorsque les trois valeurs sont connues.','Enter your best accepted lifts and goals. A total appears when all three are known.')}</p>
  <form id="goalForm"><select id="goalUnit" aria-label="${l('Unité','Unit')}">${option('kg','kg',old)}${option('lb','lb',old)}</select>
  ${lifts.map(k=>`<div class="goalRow"><strong>${names[k]}</strong>${field(k+'Best',l('Record','Best'),g[k]?.best,.01)}${field(k+'Target',l('Cible','Goal'),g[k]?.target,.01)}<output id="gap${k}"></output></div>`).join('')}
  <div id="totals"></div><button class="primary">${l('Enregistrer mes objectifs','Save goals')}</button></form></article>`;
  const read=()=>Object.fromEntries(lifts.map(k=>[k,{best:+$('#'+k+'Best').value||null,target:+$('#'+k+'Target').value||null}]));
  function update(){
   const goals=read();
   for(const k of lifts){
    const {target,best}=goals[k];
    $('#gap'+k).textContent=target&&best?(target>best?'+':'')+num(target-best)+' '+old:'—';
   }
   const total=k=>lifts.every(m=>goals[m][k])?num(lifts.reduce((a,m)=>a+goals[m][k],0))+' '+old:'—';
   $('#totals').textContent=l('Somme des records','Sum of bests')+'   '+total('best')+'   /   '+l('Cible','Goal')+'   '+total('target');
  }
  $('#goalUnit').onchange=e=>{
   for(const el of document.querySelectorAll('#goalForm input'))if(el.value)el.value=Number(convert(+el.value,old,e.target.value).toFixed(3));
   old=e.target.value;update();
  };
  $('#goalForm').oninput=update;update();
  $('#goalForm').onsubmit=async e=>{
   e.preventDefault();
   try{profileData=await api('strength',{rev:profileData.rev,unit:old,goals:read()});unit=old;message(l('Objectifs enregistrés sur ce PC.','Goals saved on this PC.'))}catch(err){problem(err)}
  };
 }
 function storage(){
  const files=data.storage.filter(x=>!open.has(x.id)).sort((a,b)=>b.size-a.size);
  const sum=rs=>rs.reduce((n,r)=>n+r.size,0);
  const lookup=new Map(all.map(m=>[m.id,m]));
  $('#view').innerHTML=`<article>${title('M1 / '+size(sum(files)),l('Libérer des copies de lecture','Release playback copies'))}
  <p>${l('Chaque vidéo cochée garde son original, ses notes, ses tracés et une fiche de mesures. Seul le MP4 temporaire est retiré. Il sera recréé à la prochaine ouverture. Les vidéos ouvertes ou en validation sont exclues.','Each checked video keeps its original, notes, paths and a measurement record. Only the temporary MP4 is removed. It is rebuilt on reopening. Open videos and validation trials are excluded.')}</p>
  <p>${l('Pour une copie plus petite, utilise Exporter → Copie légère. Ne remplace pas la source par un export.','For a smaller copy, use Export → Small copy. Never replace a source with an export.')}</p>
  <div class="past">${files.map((f,i)=>{const m=lookup.get(f.id);return `<label class="fileRow"><input type="checkbox" value="${i}">${esc(m?.date)} · ${esc(m?.file)} <b>${size(f.size)}</b></label>`}).join('')||l('Aucune copie disponible.','No available copies.')}</div>
  <button id="releaseFiles" disabled></button></article>`;
  const selected=()=>[...document.querySelectorAll('.fileRow input:checked')].map(el=>files[+el.value]);
  const change=()=>{const s=selected();$('#releaseFiles').textContent=l('Libérer','Free')+' '+size(sum(s));$('#releaseFiles').disabled=!s.length};
  $('#view').onchange=change;change();
  $('#releaseFiles').onclick=async()=>{
   const items=selected();
   if(!items.length||!confirm(l('Supprimer uniquement les copies de lecture sélectionnées ?','Delete only the selected playback copies?')+' ('+items.length+' · '+size(sum(items))+')'))return;
   try{
    const result=await job('archive',{items},l('Archivage','Archiving'));
    await refresh();message(size(result.released)+l(' libérés · ignorées ',' freed · skipped ')+result.skipped);
   }catch(err){problem(err)}
  };
 }
 openModal('Performance',`<div id="perf"></div>`);
 app().onclick=e=>{
  const b=e.target.closest('[data-choice]');if(!b)return;
  const {choice,value}=b.dataset;
  if(choice==='lift'){lift=value;key=''}
  if(choice==='tab'){tab=value;sample=false}
  if(choice==='sample'){sample=!sample;context='';source=sample?'repone':data.tracker==='none'?'video':data.tracker||'repone';focus='';key=sample?'':variant(chosen||{})}
  paint();
 };
 paint();
}
