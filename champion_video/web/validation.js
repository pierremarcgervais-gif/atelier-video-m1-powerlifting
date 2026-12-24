// SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
// SPDX-License-Identifier: GPL-3.0-only
import {t as ui,localMessage} from './language.js';
import {replay,stats,paired,csvData} from './benchmarks.js';
// Study controls are separate from the ordinary measurement panel.
export const concealed=m=>['blind','sealed'].includes(m.trial);

export function trialInterface({api,esc,fmt,btn,opt,openModal,close,refresh,items,focus,go,reload,message,updated}){
 let processing=false;
 const show=(title,body)=>openModal(title,'<div class="stack review">'+body+'</div>');
 const label=m=>[m.date,m.exercise,m.weight?m.weight+' '+m.unit:'',m.reps?'× '+m.reps:''].filter(Boolean).map(esc).join(' · ');
 const cell=(v,d=3)=>Number.isFinite(v)?fmt(v,d):'—';
 const next=(m)=>btn('study-open',m.trial==='sealed'?ui('Associer'):ui('Examiner'),'data-id="'+m.id+'"','quiet');
 const strip=m=>'<section class="trial cell"><strong>'+(m.trial==='sealed'?ui('Prévision figée'):ui('Mesure à l’aveugle'))+'</strong><p>'+
  (m.trial==='sealed'?ui('Actualise pour charger ton export. Choisis la série par son numéro.'):ui('RepOne est masqué. Vérifie la trajectoire, les répétitions et l’échelle avant de figer.'))+
  '</p>'+btn('study-inspect',m.trial==='sealed'?ui('Choisir la série RepOne'):ui('Vérifier ma prévision'),'data-id="'+m.id+'"','primary')+'</section>';
 const prep=r=>'<tr><td>R'+r.rep+'</td><td>'+cell(r.avg)+'</td><td>'+cell(r.peak)+'</td><td>'+esc(localMessage(r.reason)||(r.method==='prior'?ui('Autres dates'):r.method==='calibratedPrior'?ui('Échelle + profil'):ui('Échelle vidéo')))+'</td></tr>';
 function importReadings(d){
  const input=document.createElement('input');input.type='file';input.accept='.csv,text/csv';
  input.onchange=async()=>{
   const file=input.files[0];if(!file)return;
   try{
    if(!file.size||file.size>8*1024*1024)throw Error(ui('Choisis un export CSV de 8 Mo ou moins.'));
    const response=await fetch('/api/repone',{method:'POST',headers:{'X-Atelier':'m1','Content-Type':'text/csv'},body:file});
    const result=await response.json();if(!response.ok)throw Error(result.error||ui('Import refusé.'));
    await refresh();updated();
    if(d.id)await action('study-inspect',d);else if(!d.direct)await dashboard();
    message(result.count+` ${ui("répétitions ·")} `+result.days+' dates · '+result.found+` ${ui("vidéos complétées par ce CSV.")}`);
   }catch(e){message(e.message,true)}
  };
  input.click();
 }
 async function backups(cmd,d){
  let result;
  if(cmd==='study-restore'&&!confirm(ui('Récupérer les fichiers absents de cette sauvegarde privée ?')))return;
  if(cmd!=='study-copies'){
   result=await api('snapshots',{cmd:cmd.slice(6),name:d.name});
   if(result.restored)await refresh();
  }
  const {files}=await api('snapshots',{cmd:'list'});
  let html=`<p>${ui("Les copies contiennent tes analyses, tes notes, les CSV importés et la validation locale. Conserve à part tes vidéos originales et les exports de tes dossiers de séances.")}</p>`+
   btn('study-create',ui('Créer et vérifier une sauvegarde'),'','primary');
  if(result){
   html+='<div class="cell trial"><strong>'+result.total+` ${ui("fichiers vérifiés")}</strong><p>`+
    (result.restored?result.restored+` ${ui("fichiers récupérés. Recharge la page pour rouvrir les analyses.")}`:
     result.missing+` ${ui("absents ·")} `+result.different+` ${ui("différents sur ce PC.")}`)+'</p>'+
     (result.missing&&!result.different&&!result.restored?btn('study-restore',ui('Récupérer les fichiers absents'),'data-name="'+result.file+'"'):'')+
     (result.different?`<p>${ui("Aucune restauration sur des données différentes. Elles restent intactes.")}</p>`:'')+
     '<p><a download href="/copies/'+result.file+`">${ui("Télécharger la copie privée")}</a></p></div>`;
  }
  html+=`<strong>${ui("Copies sur ce PC")}</strong>`+files.map(name=>'<div class="spread cell">'+esc(name.slice(14,22).replace(/(....)(..)(..)/,'$1-$2-$3')+' · '+name.slice(23,29).replace(/(..)(..)(..)/,'$1 h $2 min $3 s'))+
    btn('study-check',ui('Vérifier'),'data-name="'+name+'"','quiet')+'</div>').join('')+
    `<p>${ui("Ces ZIP ne sont pas chiffrés. Garde-les dans un endroit privé. Pour retrouver une copie téléchargée, replace ton propre fichier ZIP dans le dossier sauvegardes de tes données locales, sans le renommer.")}</p>`+btn('validation',ui('Revenir au bilan'));
  show(ui('Sauvegardes privées'),html);
 }
 async function dashboard(){
  const data=await api('validation'),pending=items().filter(concealed);
  const recent=data.results.slice().sort((a,b)=>b.labels.date.localeCompare(a.labels.date));
  let html=`<div class="studyFlow"><span>${ui("1 · Vérifier")}</span><i></i><span>${ui("2 · Figer")}</span><i></i><span>${ui("3 · Associer")}</span></div><p>${ui("Compare ta prévision à RepOne après l’avoir enregistrée sur ce PC. La mesure de la séance reste cachée jusqu’au choix du numéro de série.")}</p>`;
  if(!data.active){
   html+=`<div class="cell"><strong>${ui("Démarrer un suivi")}</strong><p>${ui("Les vidéos déjà présentes et les séances datées d’aujourd’hui ou avant restent en revue libre. Les nouvelles séances datées à partir de demain seront masquées jusqu’à ta décision. Tu peux exclure une série pour la revoir librement.")}</p>`+btn('study-start',ui('Préparer les prochaines séances'),'','primary')+'</div>';
  }else{
   html+=`<div class="trial cell"><strong>${ui("Suivi actif · après le")} `+esc(data.cutoff)+'</strong><p>'+data.existing+` ${ui("vidéos déjà présentes au démarrage. Seules les nouvelles séances datées de squat, bench et deadlift sont retenues.")}</p></div>`+
    `<div class="spread"><strong>${ui("En attente ·")} `+pending.length+'</strong>'+btn('study-refresh',ui('Actualiser'))+'</div>'+
    (pending.map(m=>'<div class="spread cell"><div>'+label(m)+'<p>'+(m.trial==='sealed'?ui('Prévision enregistrée'):ui('RepOne masqué'))+'</p></div>'+next(m)+'</div>').join('')||`<p>${ui("Ajoute ta prochaine vidéo dans la bibliothèque. Vérifie sa date et les informations de la série. Tu peux charger le CSV avant ou après la vidéo.")}</p>`);
  }
  html+='<div class="cell">'+btn('study-import',ui('Importer un CSV RepOne'))+
   `<p>${ui("Les séries déjà classées restent prioritaires. Le dernier CSV importé pour chaque date complète les vidéos sans correspondance. Les données restent sur ce PC.")}</p></div>`+history(recent);
  show(ui('Validation avec RepOne'),html+btn('study-copies',ui('Sauvegardes privées')));
 }
 let mode='sumo',field='avg',allRows=[];
 const match=(row,key)=>key==='sumo'?row.lift==='deadlift'&&/^(sumo (deadlift|dl)|deadlift sumo)$/i.test(row.exercise):
  key==='other'?row.lift==='deadlift'&&!match(row,'sumo'):key==='competition'?row.lift==='squat'&&row.exercise==='low bar squat':
  key==='variants'?row.lift==='squat'&&!match(row,'competition'):row.lift===key;
 const groups=()=>[['sumo','Sumo'],['competition','Low bar'],['variants',ui('Autres squats')],['bench','Bench'],['other',ui('Autres tirages')]];
 const choose=()=>allRows.filter(r=>match(r,mode));
 function trend(rows){
  const days=[...new Set(rows.map(r=>r.date))].sort();
  const values=days.map(day=>({day,...stats(rows.filter(r=>r.date===day),field+'Blind',field)})).filter(v=>v.n);
  if(!values.length)return '';
  const max=Math.max(.02,...values.map(v=>v.mae));
  return `<details class="seriesTrend"><summary>${ui("Erreur par date ·")} `+values.length+` ${ui("séance")}`+(values.length>1?'s':'')+'</summary>'+
  values.map(v=>'<div><span>'+esc(v.day)+'</span><div class="rail"><i style="width:'+Math.min(100,100*v.mae/max)+'%"></i></div><span>'+cell(v.mae,4)+' · '+v.n+` ${ui("rép.")}</span></div>`).join('')+
  `<p>${ui("Une barre courte correspond à un meilleur accord avec RepOne. Les répétitions sans valeur comparable restent dans le total des répétitions.")}</p></details>`;
 }
 function performance(){
  const rows=choose(),blind=stats(rows,field+'Blind',field);
  const line=(label,s)=>'<tr><td>'+label+'</td><td>'+s.n+'</td><td>'+cell(s.mae,4)+'</td><td>'+cell(s.bias,4)+'</td><td>'+cell(s.worst,4)+'</td></tr>';
  const counts=paired(rows,field);
  const choices=groups().filter(([k])=>allRows.some(r=>match(r,k)));
  const versions=['1.1','1.3','2.0'];
  return '<div class="spread">'+choices.map(([k,name])=>btn('study-group',name,'data-group="'+k+'"',mode===k?'on':'')).join('')+'</div>'+
   `<div class="spread"><strong>${ui("Écart avec RepOne · m/s")}</strong><div class="seg">`+['avg','peak'].map(k=>btn('study-field',k==='peak'?ui('Pic'):ui('Moyenne'),'data-field="'+k+'"',field===k?'on':'')).join('')+'</div></div>'+
   `<div class="studyKpi"><div><small>${ui("Erreur avant RepOne")}</small><b>`+cell(blind.mae,4)+`</b></div><div><small>${ui("Prévisions évaluées")}</small><b>`+blind.n+' / '+rows.length+`</b></div><div><small>${ui("Écarts ≤ 0,02")}</small><b>`+(blind.n?blind.within+' / '+blind.n:'—')+'</b></div></div>'+
   `<table><thead><tr><th>${ui("Calcul")}</th><th>${ui("Rép.")}</th><th>${ui("Err. abs.")}</th><th>${ui("Biais")}</th><th>Max.</th></tr></thead><tbody>`+
    line(ui('Avant RepOne'),blind)+counts.map((s,i)=>line(`${ui("Avec série ·")} `+versions[i],s)).join('')+'</tbody></table>'+
   `<p>${ui("La première ligne utilise les prévisions figées (")}`+rows.filter(r=>['scale','calibratedPrior'].includes(r.method)).length+` ${ui("avec étalonnage et")} `+rows.filter(r=>r.method==='prior').length+` ${ui("avec profil seul). Les trois autres utilisent les autres répétitions de la série après association, sur les mêmes passages calculables dans les trois versions. Un biais positif indique une surestimation.")}</p>`+
   (!counts[0].n?`<p>${ui("Pour comparer les versions, il faut notamment deux autres montées cohérentes. Les singles et doubles restent dans la première ligne si une mesure est disponible.")}</p>`:'')+
   trend(rows)+`<details><summary>${ui("Détail par répétition ·")} `+rows.length+`</summary><div class="scroll"><table><thead><tr><th>${ui("Séance")}</th><th>${ui("Série")}</th><th>${ui("Rép.")}</th><th>${ui("Avant")}</th><th>RepOne</th><th>${ui("Avec série")}</th></tr></thead><tbody>`+
    rows.map(r=>'<tr><td>'+esc(r.date)+'</td><td>'+esc(r.set)+'</td><td>'+r.rep+'</td><td>'+cell(r[field+'Blind'])+'</td><td>'+cell(r[field])+'</td><td>'+cell(r[field+'Now'])+'</td></tr>').join('')+
    '</tbody></table></div></details>'+btn('study-csv',ui('Exporter toutes les mesures CSV'));
 }
 function history(rows){
  allRows=rows.flatMap(replay);
  if(allRows.length&&!choose().length)mode=groups().find(([k])=>allRows.some(r=>match(r,k)))[0];
  return (allRows.length?'<section class="stack" id="trialResults">'+performance()+'</section>':'')+
   `<strong>${ui("Historique ·")} `+rows.length+'</strong>'+rows.map(r=>'<div class="cell"><b>'+label(r.labels)+'</b><p>'+
    ({sealed:ui('Mesure figée'),skipped:ui('Revue libre'),paired:`${ui("Série RepOne")} `+esc(r.reading?.number)}[r.phase])+'</p></div>').join('');
 }
 async function action(cmd,d){
  if(processing)return;
  processing=true;
  try{
   if(cmd==='study-group'||cmd==='study-field'){
    if(d.group)mode=d.group;if(d.field)field=d.field;
    document.getElementById('trialResults').innerHTML=performance();return;
   }
   if(cmd==='study-csv'){
    const a=document.createElement('a');a.download='validation-repone.csv';
    a.href=URL.createObjectURL(new Blob([csvData(allRows)],{type:'text/csv;charset=utf-8'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),15000);return;
   }
   if(['study-copies','study-check','study-create','study-restore'].includes(cmd))return await backups(cmd,d);
   if(cmd==='study-import')return importReadings(d);
   if(cmd==='validation')return await dashboard();
   if(cmd==='study-start'){await api('validation/start',{});await refresh();return await dashboard()}
   if(cmd==='study-refresh'){await refresh(true);return await dashboard()}
   if(cmd==='study-open'){await go(d.id);return}
   const p=focus(d.id);if(!p)throw Error(ui('Rouvre cette série dans la bibliothèque.'));
   const send=(cmd,rest={})=>api('trial/'+d.id,{sha:p.info.sha,rev:p.state.rev,cmd,...rest});
   if(cmd==='study-skip'||cmd==='study-reveal'){
    const skip=cmd==='study-skip',choice=document.getElementById('blindChoice')?.value;
    if(skip&&!confirm(ui('Afficher RepOne et exclure définitivement cette vidéo du bilan prospectif ?')))return;
    if(!skip&&!choice)return message(ui('Choisis le numéro noté pendant la séance.'),true);
    await send(skip?'skip':'reveal',{choice});await reload(p);
    message(skip?ui('Revue libre · vidéo exclue du bilan.'):ui('Série associée. La prévision d’origine est conservée.'));
    if(!skip)await dashboard();
    return;
   }
   if(cmd==='study-rescan')await refresh(true);
   const row=cmd==='study-seal'?await send('seal',{token:d.token}):await send('inspect');
   const sealed=row.phase==='sealed';
   if(sealed){p.meta.trial='sealed';await refresh()}
   const arg='data-id="'+d.id+'"';
   let html='<div class="spread"><strong>'+label(row.labels)+'</strong><span class="tag">'+(sealed?ui('Figée'):ui('Avant RepOne'))+'</span></div>'+
    `<table><thead><tr><th>${ui("Rép.")}</th><th>${ui("Moy. m/s")}</th><th>${ui("Pic m/s")}</th><th>${ui("Source")}</th></tr></thead><tbody>`+row.forecasts.map(prep).join('')+'</tbody></table>';
   if(row.history)html+=`<p>${ui("Profil disponible sur")} `+row.history.days+` ${ui("dates antérieures. Course supposée de")} `+cell(row.history.rom,0)+` ${ui("mm. Pour la moyenne, le profil estime la durée et privilégie la distance calibrée quand elle est cohérente. Le pic exige une échelle vidéo.")}</p>`;
   if(!sealed){
    const ok=row.forecasts.some(r=>r.avg!=null)&&row.labels.reps===row.forecasts.length&&row.labels.weight;
    html+=`<p>${ui("Vérifie la montée, la fin, la charge et le nombre de répétitions. Pour une mesure en mètres, utilise une distance connue dans le plan du disque. Une fois figé, le résultat reste inchangé même si tu modifies les repères.")}</p>`+
     (ok?btn('study-seal',ui('Figer avant de voir RepOne'),arg+' data-token="'+row.token+'"','primary'):`<p class="amber">${ui("Vérifie la fiche de série, le suivi et la calibration dans Mesures.")}</p>`)+
     btn('close',ui('Retour aux mesures'));
   }else{
    html+=`<p>${ui("Enregistrée le")} `+esc(row.sealed.slice(0,16).replace('T',` ${ui("à")} `))+`${ui(". Les résultats seront comparés à ce tracé.")}</p>`;
    if(row.changed)html+=`<p class="amber">${ui("Les repères ont été modifiés depuis la prévision. Le bilan utilise les repères figés.")}</p>`;
    if(!row.same)html+=`<p class="amber">${ui("La fiche de la série a changé. Rétablis ses données d’origine pour la comparer.")}</p>`;
    else if(row.choices.length){
     html+=`<label>${ui("Numéro de série noté à la séance")}<select id="blindChoice">`+opt('',ui('Choisir sans voir les vitesses'),true)+row.choices.map(q=>opt(q.id,`${ui("Série")} `+q.number+` ${ui("· séance")} `+q.time,false)).join('')+`</select></label><p>${ui("Ce choix sera conservé dans le bilan. Si le numéro est incertain, attends de pouvoir le vérifier.")}</p>`+btn('study-reveal',ui('Associer et voir les vitesses'),arg,'primary');
    }else html+=`<p>${ui("En attente de l’export RepOne. Il faut la même date, le même exercice, la même charge, la même unité et le même nombre de répétitions.")}</p>`;
    html+='<div class="choice">'+btn('study-import',ui('Importer un CSV RepOne'),arg)+btn('study-rescan',ui('Relire l’export RepOne'),arg)+'</div>';
   }
   show(sealed?ui('2 · Choisir la série RepOne'):ui('1 · Vérifier la prévision'),html+btn('study-skip',ui('Exclure cette vidéo et passer en revue libre'),arg,'quiet'));
  }finally{processing=false}
 }
 return {action,strip};
}
