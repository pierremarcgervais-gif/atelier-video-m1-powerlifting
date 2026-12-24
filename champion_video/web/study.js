// SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
// SPDX-License-Identifier: GPL-3.0-only
// Frozen IPF evidence. The blank sheet contains no path, name, votes or predictions.
import {language,formatNumber as fmt} from './language.js';
import {kept} from './metrics.js';
import {checks} from './platform.js';
import {assess} from './referee.js';
const l=(fr,en)=>language()==='en'?en:fr;
const levels=['red','check','clear','neutral'];
const safe=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
export function forecast(p){
 const criteria=checks(p.state.lift);
 return p.state.segments.filter(kept).map(r=>{
  const evidence=assess(p,r).rows.filter(x=>x.reference==null);
  return {frame:r.push,codes:Object.fromEntries(criteria.map(c=>[c.key,
   levels.find(level=>evidence.some(x=>x.key===c.key&&x.level===level))||'neutral']))};
 });
}
export function summarize(study){
 if(!study?.labels)return [];
 return checks(study.lift).map(({key,title})=>{
  const out={key,title,tp:0,fp:0,fn:0,tn:0,abstain:0,hidden:0,missedOnAbstention:0};
  study.rows.forEach(({codes},i)=>{
   const truth=study.labels[i][key],v=codes[key];
   if(truth==='hidden'){out.hidden++;return}
   if(v==='neutral'){
    out.abstain++;if(truth==='fault')out.missedOnAbstention++;return;
   }
   if(v==='clear')out[truth==='fault'?'fn':'tn']++;
   else out[truth==='fault'?'tp':'fp']++;
  });
  const rated=out.tp+out.fp+out.fn+out.tn;
  out.coverage=rated+out.abstain?rated/(rated+out.abstain):null;
  return out;
 });
}
export function blankSheet(study,pts){
 const criteria=checks(study.lift);
 if(!/^[a-f0-9]{24}$/.test(study.id))throw Error('ID');
 const items=study.rows.map(({frame},i)=>`<fieldset><legend>R${i+1} · ${fmt(pts[frame],3)} s</legend>
 ${criteria.map(({title,key,detail})=>`<label><span><strong>${safe(title)}</strong><small>${safe(detail)}</small></span>
 <select name="${key}" required><option value="">—</option><option value="ok">${l('Conforme','Pass')}</option>
 <option value="fault">${l('Infraction','Fault')}</option><option value="hidden">${l('Indéterminé','Unclear')}</option></select></label>`).join('')}</fieldset>`).join('');
 return `<!doctype html><html lang="${language()}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; form-action 'none'">
 <title>M1 · IPF · ${study.lift}</title><style>body{max-width:790px;margin:32px auto;padding:0 16px;background:#111920;color:#f5f7fa;font:16px/1.5 system-ui}
 fieldset{margin:24px 0;border:1px solid #486071;border-radius:12px}legend,h1{color:#c2f27e}
 label{display:flex;gap:12px;align-items:center;justify-content:space-between;border-bottom:1px solid #354655;padding:14px 0}
 small{display:block;color:#b6cbd8}input,button,select{padding:10px;border:0;border-radius:5px}button{background:#c2f27e;font-size:16px}</style>
 <h1>M1 · IPF · ${study.lift}</h1><form>
 <p>${l('Visionne la vidéo entière sans consulter les prédictions. Compte aussi les tentatives interrompues. Les repères indiquent les montées à revoir. En cas de doute, choisis « Indéterminé ».','Review the entire video without consulting predictions. Count interrupted attempts too. The timestamps locate each ascent. When unsure, select “Unclear”.')}</p>
 <label>${l('Tentatives observées','Observed attempts')}<input required id="count" type="number" min="0" max="1000" step="1"></label>${items}
 <label><input id="independent" type="checkbox" required>${l('Je confirme une lecture indépendante sans avoir consulté les résultats automatiques.','I confirm an independent review without seeing automatic results.')}</label>
 <button>${l('Enregistrer les réponses JSON','Save JSON answers')}</button></form>
 <script>document.querySelector('form').onsubmit=e=>{
 e.preventDefault();const form={id:'${study.id}',count:Number(document.getElementById('count').value),independent:true,
 labels:Array.from(document.querySelectorAll('fieldset'),fs=>Object.fromEntries(Array.from(fs.querySelectorAll('select'),s=>[s.name,s.value])))};
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(form)],{type:'application/json'}));
 a.download='M1-IPF-${study.id}.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
 };</script></html>`;
}
function scoreTable(study){
 const rows=summarize(study);
 const delta=study.count-study.rows.length;
 return `<p>${l('Tentatives comptées','Attempts counted')} · ${study.count} &nbsp; / &nbsp; ${l('Montées figées','Frozen ascents')} · ${study.rows.length}</p>
 ${delta?`<p class="amber">${l('Écart de comptage. Vérifie que les tentatives correspondent avant d’interpréter le tableau.','Counts differ. Check attempt matching before interpreting the results.')}</p>`:''}
 <div style="overflow:auto"><table><thead><tr><th>${l('Critère','Criterion')}</th>${l(['Justes','Fausses','Omises','Abst.','Masqués','Couv.'],['Hits','False','Missed','Abst.','Hidden','Coverage']).map(s=>`<th>${s}</th>`).join('')}</tr></thead>
 <tbody>${rows.map(r=>`<tr><td>${safe(r.title)}</td><td>${r.tp}</td><td>${r.fp}</td><td>${r.fn+r.missedOnAbstention}</td><td>${r.abstain}</td><td>${r.hidden}</td><td>${r.coverage==null?'—':fmt(100*r.coverage,0)+' %'}</td></tr>`).join('')}</tbody></table></div>
 <p>${l('Rouge et ambre comptent comme alertes. Les omissions incluent les fautes sur lesquelles le modèle s’est abstenu. Les points masqués par le lecteur humain sont hors du dénominateur de couverture.','Red and amber count as alerts. Missed faults include abstentions on faults. Criteria hidden from the human reviewer are excluded from coverage.')}</p>`;
}
export async function studyWindow(p,{api,openModal,download,problem}){
 const request=(action,extra={})=>api('ipfreview/'+p.meta.id,{sha:p.info.sha,action,...extra});
 const title=l('IPF · Validation indépendante','IPF · Independent review');
 const show=study=>{
  const context=study?.context==='training'?l('Entraînement','Training'):study?.context==='meet'?l('Compétition','Meet'):l('Non classée','Unclassified');
  openModal(title,`<div class="stack review">
   ${!study?`<h3>${l('Figer cette série','Freeze this set')}</h3>
   <p>${l('Vérifie les repères et le contexte. Une seule prédiction est conservée par fichier. Les modifications ultérieures de ta grille ne changeront pas ce relevé. Utilise une séance réservée au test.','Check the markers and context. One prediction is preserved per file. Future checklist edits cannot change it. Use a held-out session.')}</p>
   <button id="freezeIPF">${l('Figer les prédictions','Freeze predictions')}</button>`:
   `<h3>${context} · ${study.rows.length} ${l('montées','ascents')}</h3>
    <small>IPF 9.0 · ${safe(study.frozen)}</small>
    ${study.labels?scoreTable(study)+`<button id="scoreDownload">${l('Exporter les résultats','Export results')}</button>`:
    `<p>${l('Le formulaire hors ligne ne contient ni prédictions ni vidéo. La personne qui juge visionne une copie sans indices. Importe son fichier JSON une seule fois. Aucun envoi automatique.','The offline form includes no predictions or video. The reviewer watches an unmarked copy. Import their JSON file once. Nothing is sent automatically.')}</p>
    <button id="blankIPF">${l('Télécharger la grille vierge','Download blank form')}</button>
    <label>${l('Importer la lecture indépendante','Import independent review')}<input id="answerIPF" type="file" accept=".json"></label>`}`}
    <p>${l('La grille IPF et le protocole de vitesse RepOne restent distincts. Une lecture isolée ne suffit pas pour mesurer la précision sportive.','The IPF review is separate from RepOne velocity validation. A single review cannot establish accuracy.')}</p>
   </div>`);
  const get=id=>document.getElementById(id);
  if(get('freezeIPF'))get('freezeIPF').onclick=async e=>{
   const button=e.currentTarget;button.disabled=true;
   try{show((await request('freeze',{rev:p.state.rev,rows:forecast(p)})).study)}
   catch(err){button.disabled=false;problem(err)}
  };
  if(get('blankIPF'))get('blankIPF').onclick=()=>download(new Blob([blankSheet(study,p.info.pts)],{type:'text/html'}),'M1-IPF-'+study.id+'.html');
  if(get('answerIPF'))get('answerIPF').onchange=async e=>{
   const file=e.target.files[0];if(!file)return;
   try{
    if(file.size>256000)throw Error();
    const form=JSON.parse(await file.text());
    if(!confirm(l('Enregistrer définitivement cette lecture indépendante pour la vidéo ?','Save this independent review permanently for this video?')))return;
    show((await request('answer',{form})).study);
   }catch{problem(Error(l('Lecture non enregistrée. Vérifie le fichier et la vidéo.','Review not saved. Check the file and video.')))}
  };
  if(get('scoreDownload'))get('scoreDownload').onclick=()=>download(new Blob([JSON.stringify({context:study.context,lift:study.lift,model:study.model,
    attempts:study.count,ascents:study.rows.length,criteria:summarize(study)},null,2)],{type:'application/json'}),'M1-IPF-'+study.id+'-scores.json');
 };
 show((await request('read')).study);
}
