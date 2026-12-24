// SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
// SPDX-License-Identifier: GPL-3.0-only
// Named sources remain disjoint. Only RepOne may feed the frozen prediction model.
import {kept,sensorRep} from './metrics.js';
import {language,formatNumber as fmt} from './language.js';
const l=(fr,en)=>language()==='en'?en:fr;
const names=()=>({none:l('Vidéo seule','Video only'),repone:'RepOne',vitruve:'Vitruve',gymaware:'GymAware',stance:'STANCE',other:l('Autre capteur','Other tracker')});
export const labelFor=key=>names()[key]||'RepOne';
export const tracker=p=>p?.meta?.tracker||'repone';
export const hidden=p=>['blind','sealed'].includes(p.meta.trial);
export const boundaries=p=>p.state.segments.filter(kept).map(r=>[r.push,r.top]);
const identity=p=>[p.info.sha,...['lift','date','weight','unit','exercise','variant','reps'].map(k=>p.meta[k]??null)];
export const linked=p=>!hidden(p)&&p.state.lift===p.meta.lift&&p.meta.external?.values&&
 JSON.stringify(boundaries(p))===JSON.stringify(p.meta.external.markers);
export function reading(p,r){
 if(hidden(p)||tracker(p)==='none'||!r)return null;
 if(tracker(p)==='repone')return sensorRep(p.state,p.meta,r);
 return linked(p)?p.meta.external.values[p.state.segments.filter(kept).indexOf(r)]??null:null;
}
const normalize=s=>String(s??'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
const forbidden=s=>/\b(propulsion|propulsive|propulsif|mpv|mpp|eccentric|excentrique|loss|perte|power|puissance|rpe|acceleration|force|percent|best|fastest|target|cible|duration|duree)\b/.test(normalize(s))||/%/.test(s);
const peakName=s=>/\b(peak|max|maximal|maximale|maximum|pic|pv|vmax|pcv)\b/.test(normalize(s));
const meanName=s=>/\b(mean|average|avg|moy|moyenne|mcv|mv|vmean|vmoy)\b/.test(normalize(s));
const speedName=s=>/\b(velocity|speed|vitesse|velocite|vel|mcv|mv|vmean|vmoy|pv|pcv|vmax)\b/.test(normalize(s));
const factors={'m/s':1,'cm/s':.01,'mm/s':.001,'ft/s':.3048,'km/h':1/3.6};
export function unitOf(text){
 const s=normalize(text);
 const code=s.match(/\b(cm|mm|ft|m) (?:s|sec|s1|seconds)\b/);
 return code?code[1]+'/s':/\bkm h\b/.test(s)?'km/h':null;
}
export function guess(head){
 const pick=fn=>{const hits=head.flatMap((h,i)=>fn(normalize(h),h)?[i]:[]);return hits.length===1?hits[0]:-1};
 const eq=re=>pick(h=>re.test(h));
 return {
  avg:pick((h,s)=>!forbidden(s)&&!peakName(s)&&speedName(s)&&meanName(s)),
  peak:pick((h,s)=>!forbidden(s)&&!meanName(s)&&speedName(s)&&peakName(s)),
  rep:eq(/^(rep|reps|repetition|rep number|rep no|rep index|repetition number|rep in set|rep num|rep id|repetition no|rep n|no rep|n rep|numero de repetition)$/),
  set:eq(/^(set|set no|set number|set index|set id|set num|set n|serie|no serie|numero de serie|n serie)$/),
  exercise:eq(/^(exercise|exercise name|exercice|mouvement|lift|movement)$/),
  load:eq(/^(load|weight|poids|charge|bar weight|barbell weight|resistance)( kg| lb| lbs)?$/),
  date:eq(/^(date|date de seance|session date|workout date|workout start time|training date|session|session id)$/),
  athlete:eq(/^(athlete|athlete name|lifter|name|nom|user|user name|user id)$/)
 };
}
const keys=['athlete','date','exercise','load','set'];
function numeric(v){
 const s=String(v??'').trim().replace(',','.');
 return /^(?:\d+(?:\.\d+)?|\.\d+)$/.test(s)?Number(s):NaN;
}
export function groups(rows,map){
 const sets=new Map();
 rows.forEach((cells,index)=>{
  const labels=keys.map(k=>map[k]>=0?String(cells[map[k]]??'').trim():'');
  const id=JSON.stringify(labels);
  if(!sets.has(id))sets.set(id,{labels,entries:[]});
  sets.get(id).entries.push({cells,index});
 });
 return [...sets.values()];
}
export function convert(group,head,map,unit,count){
 if(!group||group.entries.length!==count)throw Error('wrongCount');
 const cols=Object.values(map).filter(n=>n>=0);
 if(new Set(cols).size!==cols.length||map.avg<0&&map.peak<0)throw Error('columns');
 for(const k of ['avg','peak']){
  if(map[k]<0)continue;
  const h=head[map[k]];
  if(forbidden(h)||(k==='avg'?peakName(h):meanName(h)))throw Error('metric');
  if(unitOf(h)&&unitOf(h)!==unit)throw Error('unit');
 }
 const result=group.entries.map(({cells,index})=>{
  const rep=map.rep<0?index:numeric(cells[map.rep]);
  if(!Number.isSafeInteger(rep)||rep<0)throw Error('order');
  function read(k){
   if(map[k]<0)return null;
   const n=numeric(cells[map[k]])*factors[unit];
   if(!(n>=.000001&&n<=10))throw Error('speed');
   return +n.toFixed(6);
  }
  const avg=read('avg'),peak=read('peak');
  if(avg&&peak&&peak<avg)throw Error('lower');
  return {rep,avg,peak};
 }).sort((a,b)=>a.rep-b.rep);
 if(map.rep>=0&&(![0,1].includes(result[0].rep)||result.some((r,n)=>r.rep!==result[0].rep+n)))throw Error('order');
 return result.map(({avg,peak})=>({avg,peak}));
}
export function manual(text,unit,count,field='avg'){
 const values=text.trim().split(/[\s;]+/).filter(Boolean);
 if(values.length!==count)throw Error('wrongCount');
 return convert(groups(values.map(v=>[v]),{})[0],[field],{avg:field==='avg'?0:-1,peak:field==='peak'?0:-1,rep:-1},unit,count);
}
const errors=()=>({
 tableSize:l('Tableau trop volumineux. Limite de 8 Mo et 20 000 lignes. Copie uniquement la série utile.','Table too large. Limit 8 MB and 20,000 rows. Copy the relevant set only.'),
 tableFormat:l('Format illisible. Essaie un CSV ou colle les cellules avec les en-têtes.','Cannot read this format. Try CSV or paste cells with headers.'),
 tableEmpty:l('Le tableau est vide.','The table is empty.'),
 wrongCount:l('Il faut exactement une valeur par répétition retenue. Vérifie la série et les repères.','One value per included rep is required. Check the set and markers.'),
 speed:l('Vitesse absente ou invalide. Vérifie les unités, les cellules vides et les formules.','Invalid or missing speed. Check units, blank cells and formulas.'),
 columns:l('Choisis au moins une colonne de vitesse. Chaque colonne doit avoir un seul rôle.','Choose at least one velocity column. Each column can have only one role.'),
 metric:l('Utilise la moyenne concentrique ou le pic correspondant. La vitesse propulsive est une mesure distincte.','Use mean concentric or peak velocity in the matching field. Propulsive velocity is a separate measurement.'),
 order:l('Répétitions manquantes ou en double. Sélectionne une seule série, numérotée à partir de 1 ou 0.','Missing or duplicate reps. Pick a single set numbered from 1 or 0.'),
 lower:l('Un pic est inférieur à la moyenne. Vérifie les colonnes.','A peak is below the mean. Check the mapping.'),
 unit:l('L’unité choisie diffère de l’en-tête. Vérifie les colonnes.','Selected unit differs from the header. Check your columns.'),
 filmChanged:l('La série a changé. Rouvre la vidéo avant de recommencer.','Set changed. Reopen the video and try again.'),
 sourceChanged:l('Le capteur a changé. Actualise la page.','Tracker changed. Refresh the page.'),
 hiddenTrial:l('Les mesures sont masquées pendant cet essai.','Sensor readings are hidden for this trial.')
});
export const problemText=error=>errors()[error.message]||error.message;
const metrics=()=>({avg:l('Vitesse moyenne','Mean velocity'),peak:l('Vitesse de pointe','Peak velocity'),rep:l('Répétition','Rep'),set:l('Série','Set'),exercise:l('Exercice','Exercise'),load:l('Charge','Load'),date:l('Séance','Session'),athlete:l('Athlète','Athlete')});
function formatUnit(selected){
 return `<label>${l('Unité du fichier','Input unit')}<select id="vbtUnit">${Object.keys(factors).map(u=>`<option ${u===selected?'selected':''}>${u}</option>`).join('')}</select></label>`;
}
export function devicePanel(p,{btn}){
 const name=tracker(p),count=boundaries(p).length;
 const tip=hidden(p)?errors().hiddenTrial:(!count&&!['none','repone'].includes(name))?l('Vérifie les répétitions avant de lier le capteur.','Check your reps before linking a tracker.'):
  name==='none'?l('Le suivi, les angles et les vitesses vidéo calibrées fonctionnent sans capteur.','Tracking, angles and calibrated video speeds work without a tracker.'):
  name==='repone'?'':linked(p)?count+' '+l('mesures liées à cette vidéo','readings linked to this video')+' · '+(p.meta.external.method==='manual'?l('saisie','manual'):l('tableau','table')):
  p.meta.external?l('Les repères ou la fiche ont changé. Association suspendue.','Markers or details changed. Link suspended.'):l('Importe une série ou saisis les vitesses.','Import one set or enter speeds.');
 return `<div class="deviceBar"><div class="spread"><b>${labelFor(name)} · ${p.id}</b>${btn('devices',l('Paramètres','Settings'),'','quiet')}</div>
 ${tip?`<p>${tip}</p>`:''}${!hidden(p)&&name!=='none'?btn('device-import',name==='repone'?l('Importer un CSV RepOne','Import RepOne CSV'):linked(p)?l('Remplacer la série','Replace set'):l('Associer des vitesses','Link velocities'),'','quiet'):''}</div>`;
}

const $=sel=>document.querySelector(sel);
const button=(id,text,style='')=>`<button type="button" id="${id}" class="${style}">${text}</button>`;
export function settings(source,{openModal,update,problem}){
 const choices=names();
 openModal(l('Paramètres · Capteur de vélocité','Settings · Velocity tracker'),`<div class="vbt">
  <p>${l('Quel appareil utilises-tu sur ce PC ? Ton choix s’applique à toutes les vues. Tu peux le modifier à tout moment.','Which device do you use on this computer? This choice applies to all views. You can change it anytime.')}</p>
  <div class="deviceChoices">${Object.entries(choices).map(([key,name])=>`<label><input type="radio" name="vbtSource" value="${key}" ${key===source?'checked':''}><b>${name}</b></label>`).join('')}</div>
  <div class="deviceHelp"></div>
  <p>${l('Les séries déjà liées sont conservées séparément. Les mesures des différents appareils ne sont jamais fusionnées.','Linked sets are kept separately. Readings from different devices are never pooled.')}</p>
  <div class="line">${button('useDevice',l('Enregistrer','Save'),'primary')}<button data-act="close">${l('Annuler','Cancel')}</button></div></div>`);
 const choice=()=>$('[name=vbtSource]:checked').value;
 function hint(){
  $('.deviceHelp').textContent={
   none:l('Sans capteur, calibre une longueur connue pour mesurer la vitesse sur la vidéo.','Without a tracker, calibrate a known length to measure speed in the video.'),
   repone:l('Les séries RepOne existantes et l’import CSV natif restent disponibles dans Mesures. Choisis la série si plusieurs correspondent.','Existing RepOne sets and native CSV import are available in Measurements. Choose the filmed set when several match.'),
   other:l('Utilise ce profil pour un seul appareil. Dans Mesures, importe un tableau par répétition ou entre les vitesses.','Use this profile for a single device. In Measurements, import a per-rep table or type the speeds.'),
   stance:l('Saisis les vitesses de ton application dans Mesures, une par répétition. Tu peux aussi coller un tableau.','Enter speeds from the app in Measurements, one per rep. You can also paste a table.')
  }[choice()]||l('Dans Mesures, choisis un fichier CSV, TSV ou XLSX, colle un tableau ou entre les vitesses. Vérifie les colonnes et la série avant de les lier.','In Measurements, select CSV, TSV or XLSX, paste a table or type speeds. Check the columns and set before linking.');
 }
 document.querySelectorAll('[name=vbtSource]').forEach(el=>el.onchange=hint);hint();
 $('#useDevice').onclick=async e=>{
  const b=e.currentTarget;b.disabled=true;
  try{await update(source,choice())}catch(error){b.disabled=false;problem(Error(problemText(error)))}
 };
}

export function wizard(p,{openModal,esc,link,problem,download}){
 const src=tracker(p),count=boundaries(p).length;
 if(hidden(p))throw Error(errors().hiddenTrial);
 if(!count||p.meta.reps&&p.meta.reps!==count||p.state.lift!==p.meta.lift)
  throw Error(l('Vérifie le mouvement et le nombre de répétitions dans la fiche et les repères avant l’import.','Check lift and rep count in set details and markers before importing.'));
 const data={source:src,identity:identity(p),markers:boundaries(p),rev:p.state.rev,linkRev:p.meta.external?.rev??null};
 const title=labelFor(src)+' · '+l('Associer une série','Link a set');
 let manualMode=src==='stance',method='table',rows=[],headers=[],map={},file=null,chosen='',unit='m/s',request=0;
 const summary=[p.id,p.meta.date,p.meta.exercise,p.meta.weight?p.meta.weight+' '+p.meta.unit:'',count+' '+l('répétitions','reps')].filter(Boolean).map(esc).join(' · ');
 const modes=()=>`<div class="vbtModes"><button id="tableMode" aria-pressed="${!manualMode}">${l('Fichier ou tableau','File or table')}</button><button id="manualMode" aria-pressed="${manualMode}">${l('Saisie rapide','Quick entry')}</button></div>`;
 function start(){
  ++request;
  openModal(title,`<div class="vbt"><div class="deviceHelp">${summary}</div>${modes()}
  ${manualMode?`<div class="vbtMap"><label>${l('Mesure','Metric')}<select id="vbtKind"><option value="avg">${metrics().avg}</option><option value="peak">${metrics().peak}</option></select></label>${formatUnit('m/s')}</div>
   <label>${l('Une vitesse par répétition, dans l’ordre','One speed per rep, in order')}<textarea id="vbtEntry" maxlength="3000" placeholder="0,45&#10;0,41&#10;0,37"></textarea></label>
   <p>${l('Sépare les vitesses par un espace, un point-virgule ou un retour à la ligne. Virgule ou point pour les décimales.','Separate values with spaces, semicolons or new lines. Use a dot or comma for decimals.')}</p>`:
   `<p>${l('Une ligne par répétition, avec les en-têtes. Utilise la vitesse moyenne concentrique ou le pic. Laisse vide la colonne que tu n’as pas.','Use one row per rep with column headers. Use mean concentric or peak velocity. Leave the unavailable column empty.')}</p>
   <label class="vbtFile">CSV · TSV · XLSX　≤ 8 ${l('Mo','MB')}<input id="vbtFile" type="file" accept=".csv,.tsv,.txt,.xlsx"></label>
   <label>${l('Ou colle des cellules depuis Excel','Or paste cells from Excel')}<textarea id="vbtPaste" placeholder="Set　Rep　Mean velocity (m/s)&#10;1　　 1　　0.45&#10;1　　 2　　0.41"></textarea></label>
   <div class="line">${button('readTable',l('Lire le tableau','Read table'),'primary')}${button('vbtExample',l('Modèle CSV','CSV template'),'quiet')}</div>
   <p>${l('Lecture locale. Seules les vitesses confirmées et leurs repères sont enregistrés. Aucune formule Excel n’est calculée.','Read locally. Only confirmed readings and matching markers are saved. Excel formulas are never evaluated.')}</p>`}
   <div id="vbtMapArea"></div><div id="vbtPreview" aria-live="polite"></div></div>`);
  $('#tableMode').onclick=()=>{manualMode=false;start()};
  $('#manualMode').onclick=()=>{manualMode=true;start()};
  if(manualMode){
   $('#vbtEntry').oninput=$('#vbtUnit').onchange=$('#vbtKind').onchange=preview;
   $('#vbtEntry').focus();return;
  }
  $('#vbtExample').onclick=()=>{
   const csv='Set;Rep;Mean velocity (m/s);Peak velocity (m/s)\r\n'+Array.from({length:count},(_,i)=>'1;'+(i+1)+';;').join('\r\n');
   download(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}),'M1-VBT.csv');
  };
  $('#vbtPaste').oninput=()=>{++request;$('#vbtFile').value='';$('#vbtMapArea').replaceChildren();$('#vbtPreview').replaceChildren()};
  $('#vbtFile').onchange=e=>{if(e.target.files[0]){$('#vbtPaste').value='';read(e.target.files[0])}};
  $('#readTable').onclick=()=>read($('#vbtFile').files[0]||new Blob([$('#vbtPaste').value]));
 }
 async function read(blob,sheet=0){
  const id=++request,output=$('#vbtMapArea');
  $('#vbtPreview').replaceChildren();output.textContent=l('Lecture…','Reading…');
  try{
   file=blob;
   if(!blob.size||blob.size>8*1024*1024)throw Error(blob.size?'tableSize':'tableEmpty');
   const res=await fetch('/api/tracker-table',{method:'POST',headers:{'X-Atelier':'m1','X-Sheet':String(sheet)},body:blob});
   const result=await res.json();
   if(id!==request||!output.isConnected)return;
   if(!res.ok)throw Error(result.error);
   const table=result.rows;
   output.innerHTML=`<div class="vbtMap">${result.sheets.length>1?`<label>${l('Feuille','Sheet')}<select id="vbtSheet">${options(result.sheets,sheet)}</select></label>`:''}
    <label>${l('En-têtes','Headers')}<select id="vbtHeader">${options(table.slice(0,20).map((r,i)=>(i+1)+' · '+r.join(' ').slice(0,55)),0)}</select></label></div><div id="vbtFields"></div>`;
   if($('#vbtSheet'))$('#vbtSheet').onchange=e=>read(file,+e.target.value);
   $('#vbtHeader').onchange=e=>configure(table,+e.target.value);
   if(table.length)configure(table,0);else $('#vbtFields').textContent=errors().tableEmpty;
   output.scrollIntoView({block:'nearest'});
  }catch(error){if(id===request&&output.isConnected)output.textContent=problemText(error)}
 }
 function options(list,value){
  return list.map((name,i)=>`<option value="${i}" ${value===i?'selected':''}>${esc(name)}</option>`).join('');
 }
 function configure(table,offset){
  rows=table.slice(offset+1);headers=table[offset];map=guess(headers);
  for(const key of ['avg','peak']){
   if(map[key]>=0&&!rows.some(row=>row[map[key]]?.trim()))map[key]=-1;
  }
  const titles=headers.map((n,i)=>(i+1)+' · '+n.slice(0,66));
  chosen='';unit=unitOf(headers[map.avg])||unitOf(headers[map.peak])||'m/s';
  $('#vbtFields').innerHTML=`<div class="vbtMap">${Object.entries(metrics()).map(([k,title])=>`<label>${title}<select data-map="${k}"><option value="-1">—</option>${options(titles,map[k])}</select></label>`).join('')}${formatUnit(unit)}</div><div id="vbtSets"></div>`;
  for(const el of document.querySelectorAll('[data-map]'))el.onchange=()=>{map[el.dataset.map]=+el.value;chosen='';sets()};
  $('#vbtUnit').onchange=preview;
  sets();
 }
 let list=[];
 function sets(){
  list=groups(rows,map);
  const names=list.map(({labels,entries},i)=>{
   const label=labels.map((s,n)=>s?(n===4?l('Série ','Set '):'')+s.slice(0,45):'').filter(Boolean).join(' · ');
   return (label||l('Tableau entier','Whole table'))+'　/　'+entries.length+' '+l('rép.','reps');
  });
  chosen=list.length===1?'0':'';
  if(list.length>1500){$('#vbtSets').textContent=errors().tableSize;$('#vbtPreview').replaceChildren();return}
  $('#vbtSets').innerHTML=`<label>${l('Série filmée','Filmed set')}<select id="vbtSet"><option value="">${l('Choisir parmi','Choose from')} ${list.length}</option>${options(names,chosen===''?-1:+chosen)}</select></label>`;
  $('#vbtSet').onchange=e=>{chosen=e.target.value;preview()};
  preview();
 }
 function preview(){
  const output=$('#vbtPreview');output.replaceChildren();
  const group=list[chosen];
  method=manualMode?'manual':'table';unit=$('#vbtUnit').value;
  if(!manualMode&&!group)return;
  let values;
  try{
   values=manualMode?manual($('#vbtEntry').value,unit,count,$('#vbtKind').value):convert(group,headers,map,unit,count);
  }catch(error){output.innerHTML=`<p class="amber">${esc(problemText(error))}</p>`;return}
  const order=manualMode||map.rep<0?l('Ordre des lignes','Row order'):l('Ordre des numéros de répétition','Rep number order');
  output.innerHTML=`<div class="vbtRead"><b>${order} · m/s</b>
   <div class="vbtScroll"><table><thead><tr><th>Rep</th><th>${l('Moyenne','Mean')}</th><th>${l('Pic','Peak')}</th></tr></thead><tbody>${values.map(({avg,peak},i)=>`<tr><td>R${i+1}</td><td>${fmt(avg,3)}</td><td>${fmt(peak,3)}</td></tr>`).join('')}</tbody></table></div>
   <label class="vbtCheck"><input id="vbtAck" type="checkbox">${l('J’ai vérifié la série filmée, l’ordre et les unités.','I checked the filmed set, rep order and units.')}</label>
   ${button('vbtLink',p.meta.external?l('Remplacer les mesures','Replace readings'):l('Lier à cette vidéo','Link to this video'),'primary')}</div>`;
  const save=$('#vbtLink');save.disabled=true;
  $('#vbtAck').onchange=e=>{save.disabled=!e.target.checked};
  save.onclick=async()=>{
   save.disabled=true;
   try{await link(p,{...data,values,method})}catch(e){save.disabled=false;problem(Error(problemText(e)))}
  };
 }
 start();
}
