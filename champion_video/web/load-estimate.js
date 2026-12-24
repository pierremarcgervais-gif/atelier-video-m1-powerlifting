// SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
// SPDX-License-Identifier: GPL-3.0-only
// The proposed bands below are observations along a line, not plate counts.
// This module only reads a paused frame. It has no persistence or network layer.
import {language,locale} from './language.js';
import {rulebook} from './metrics.js';

const l=(fr,en)=>language()==='en'?en:fr;
const num=n=>n.toLocaleString(locale(),{maximumFractionDigits:3,useGrouping:false});
const colours=()=>({
 red:l('Rouge','Red'),blue:l('Bleu','Blue'),yellow:l('Jaune','Yellow'),
 green:l('Vert','Green'),other:l('Autre teinte','Other colour')
});
const trim3=n=>Math.round(n*1000)/1000;
const mass=n=>Number.isFinite(n)&&n>0&&n<=1500&&trim3(n)===n;
const quantity=n=>Number.isInteger(n)&&n>0&&n<=100;

export function parseMass(raw){
 const text=String(raw).trim().replace(',','.');
 if(!/^(?:\d+\.?\d{0,3}|\.\d{1,3})$/.test(text))return null;
 const value=Number(text);
 return mass(value)?value:null;
}

// All discs <= 10 kg may use any colour, even ones associated with large discs.
// Suggestions are never included in a sum until the user enters or accepts them.
export function colourHint(label,unit){
 if(unit!=='kg')return null;
 return ({red:25,blue:20,yellow:15})[label]??null;
}

function classify(r,g,b){
 const hi=Math.max(r,g,b),lo=Math.min(r,g,b),d=hi-lo;
 if(hi<55||d<32||d<.32*hi)return null;
 let hue=hi===r?(g-b)/d:hi===g?2+(b-r)/d:4+(r-g)/d;
 hue=(hue*60+360)%360;
 if(hue<=15||hue>=343)return 'red';
 if(hue>=43&&hue<=72)return 'yellow';
 if(hue>=80&&hue<=159)return 'green';
 if(hue>=193&&hue<=253)return 'blue';
 return 'other';
}

// Vote across seven parallel traces. Keep interruptions visible, since a
// shadow can also be a boundary. Never infer quantity from a band's width.
export function readBands(image,start,end){
 const {width:w,height:h,data}=image;
 const inside=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&p[0]>=0&&p[1]>=0&&p[0]<w&&p[1]<h;
 if(!inside(start)||!inside(end)||data?.length!==w*h*4)return {error:'frame',bands:[]};
 const [x0,y0]=start,dx=end[0]-x0,dy=end[1]-y0,size=Math.hypot(dx,dy);
 if(size<10)return {error:'short',bands:[]};
 const count=Math.min(2048,Math.ceil(size)),step=Math.max(1,Math.min(3,size/120));
 const samples=[];
 for(let i=0;i<count;i++){
  const f=(i+.5)/count;
  let best=null,score=0;
  const votes={};
  for(let k=-3;k<=3;k++){
   const x=Math.round(x0+dx*f-dy/size*k*step),y=Math.round(y0+dy*f+dx/size*k*step);
   if(x<0||y<0||x>=w||y>=h)continue;
   const j=4*(x+y*w);
   if(data[j+3]<200)continue;
   const label=classify(data[j],data[j+1],data[j+2]);
   if(label){
    const n=votes[label]=(votes[label]||0)+1;
    if(n>score){score=n;best=label}
   }
  }
  samples.push(score>=4?best:null);
 }
 // Bridge isolated pixels but do not split adjacent plates of the same hue.
 const smooth=samples.map((label,i)=>i&&samples[i-1]===samples[i+1]?samples[i-1]:label);
 const bands=[];
 for(let i=0;i<count;){
  const label=smooth[i];
  const first=i++;
  while(i<count&&smooth[i]===label)i++;
  if(label&&i-first>=Math.max(3,count*.012))bands.push({label,start:first/count,end:i/count});
 }
 return bands.length>16?{error:'noisy',bands:[]}:{bands,error:null};
}

export function sideMass(side){
 if(!side||!Array.isArray(side.plates))return null;
 if(!side.plates.length)return side.empty===true?0:null;
 if(side.empty||!side.plates.every(p=>mass(p.mass)&&quantity(p.qty)))return null;
 return trim3(side.plates.reduce((s,p)=>s+p.mass*p.qty,0));
}

function collarMass(state){
 if(state.collar==='none')return 0;
 if(state.collar==='ipf'&&state.unit==='kg')return 5;
 if(['clips','pair'].includes(state.collar)&&mass(state.collarValue))return trim3(state.collarValue*(state.collar==='clips'?2:1));
 return null;
}

export function loadBreakdown(state){
 const unit=state.unit,bar=mass(state.bar)?state.bar:null,collars=collarMass(state);
 const first=sideMass(state.sides[0]),second=state.same===true?first:sideMass(state.sides[1]);
 const issues=[];
 if(!['kg','lb'].includes(unit))issues.push('unit');
 if(bar===null)issues.push('bar');
 if(collars===null)issues.push('collars');
 if(first===null)issues.push('first');
 if(!state.same&&second===null)issues.push('second');
 // Never silently discard an already inventoried second side.
 if(state.same&&state.sides[1]&&(state.sides[1].plates.length||state.sides[1].empty))issues.push('conflict');
 const total=issues.length?null:trim3(bar+collars+first+second);
 if(total!==null&&!mass(total))issues.push('range');
 return {bar,collars,first,second,issues,total:issues.length?null:total};
}

const fresh=unit=>({unit,bar:null,collar:'',collarValue:null,same:false,
 sides:[{plates:[],empty:false},{plates:[],empty:false}]});

export function showLoadEstimate(p,{pause,existing,stage}){
 if(document.getElementById('barInventory'))return;
 pause();
 const dialog=document.createElement('dialog');
 dialog.id='barInventory';
 dialog.setAttribute('aria-labelledby','loadHeading');
 const closeLabel=l('Fermer','Close');
 dialog.innerHTML=`
  <div class="modalHead"><h2 id="loadHeading">${l('Estimer la charge','Estimate load')} · ${p.id}</h2>
   <span class="loadBeta">${l('Expérimental','Experimental')}</span>
   <button class="icon" id="loadClose" aria-label="${closeLabel}" title="${closeLabel}">✕</button></div>
  <div class="loadLayout">
   <div class="loadPhoto">
    <div class="loadLine"><strong>${l('Lire les couleurs','Read colours')}</strong>
     <small>${num(p.info.pts[p.f])} s</small>
     <button id="loadClear">${l('Effacer le trait','Clear line')}</button></div>
    <p>${l('Clique aux deux bouts de la pile de disques, en traversant les tranches. Évite le collet. Tu peux aussi saisir les masses directement.','Click both ends of a stack, crossing the edges of the plates. Skip the collar. You can also enter weights directly.')}</p>
    <canvas id="loadFrame" aria-label="${l('Image en pause. Les masses peuvent aussi être saisies au clavier.','Paused frame. Weights can also be entered by keyboard.')}"></canvas>
    <div id="loadSignal" role="status"></div>
    <div id="loadSwatches"></div>
    <details><summary>${l('Comment lire les couleurs ?','How to read colours')}</summary>
     <p>${l('Chaque bande peut couvrir plusieurs disques. La lumière et les ombres changent les couleurs. Vérifie les inscriptions et le nombre de disques avant de confirmer.','A band may cover several plates. Lighting and shadows affect colour. Check the markings and plate counts before confirming.')}</p>
     <p>${l('Le code IPF associe le rouge à 25 kg, le bleu à 20 kg et le jaune à 15 kg. Les disques de 10 kg ou moins peuvent avoir toute couleur. Aucune masse n’est proposée en livres.','The IPF colour code uses red for 25 kg, blue for 20 kg and yellow for 15 kg. Plates of 10 kg or less may be any colour. No weight is suggested in pounds.')}</p>
     <a href="${rulebook}#page=9" target="_blank" rel="noopener noreferrer">${l('Règlement IPF · p. 8 et 9','IPF rulebook · pp. 8–9')} ↗</a>
    </details>
   </div>
   <div class="loadInputs">
    <div class="loadLine"><strong>${l('Matériel','Equipment')}</strong>
     <label class="loadUnitLabel">${l('Unité','Unit')}
     <select id="loadUnit"><option value="">${l('Choisir','Choose')}</option><option value="kg">kg</option><option value="lb">lb</option></select></label>
    </div>
    <p>${l('Utilise la même unité pour la barre, les disques et les collets.','Use the same unit for the bar, plates and collars.')}</p>
    <fieldset id="loadKit" disabled>
     <div class="loadGear">
      <label>${l('Barre seule','Bar only')}<input id="loadBar" inputmode="decimal" maxlength="9" autocomplete="off" placeholder="${l('Masse','Weight')}"></label>
      <label>${l('Collets ou pinces','Collars or clips')}<select id="loadCollars"></select></label>
     </div>
     <label id="loadPair" hidden><span></span><input id="loadPairValue" inputmode="decimal" maxlength="9" autocomplete="off"></label>
     <div class="loadLine loadSides"><strong>${l('Disques','Plates')}</strong>
      <button data-end="0">${l('Côté 1','Side 1')}</button><button data-end="1">${l('Côté 2','Side 2')}</button>
     </div>
     <div id="loadQuick"></div>
     <div id="loadPlates"></div>
     <label class="loadCheck"><input type="checkbox" id="loadBare">${l('Aucun disque de ce côté','No plates on this side')}</label>
     <label class="loadCheck"><input type="checkbox" id="loadSame">${l('Je confirme que les deux côtés sont identiques.','I confirm both sides are identical.')}</label>
     <small id="loadMirrorNote"></small>
    </fieldset>
    <div class="loadTotals" id="loadBreakdown"></div>
    <p id="loadExisting"></p>
   </div>
  </div>
  <div class="loadBottom">
   <div class="loadLine"><strong id="loadTotal" role="status"></strong>
    <button id="loadStage" class="primary" disabled>${l('Reporter dans la fiche','Fill set details')}</button>
   </div>
   <label class="loadCheck"><input id="loadAck" type="checkbox" disabled>${l('J’ai vérifié le matériel, les deux côtés et les masses.','I checked the equipment, both sides and all weights.')}</label>
   <small>${l('La fiche restera à enregistrer. Une nouvelle charge peut suspendre le lien avec le capteur.','Save the set details separately. A new load may suspend the tracker link.')}</small>
  </div>`;
 document.body.append(dialog);
 const el=sel=>dialog.querySelector(sel);
 let state=fresh(''),active=0;
 const reading=[{line:[],bands:[]},{line:[],bands:[]}];
 const chosen=()=>state.sides[active];
 const qtyLabel=l('Quantité','Quantity'),massLabel=l('Masse par disque','Weight per plate');
 const label=i=>l('Côté ','Side ')+(i+1);
 const ack=el('#loadAck'),apply=el('#loadStage');
 const frame=el('#loadFrame'),ctx=frame.getContext('2d');
 const source=document.createElement('canvas');
 const natural=source.getContext('2d',{willReadFrequently:true});
 source.width=frame.width=p.info.w;
 source.height=frame.height=p.info.h;
 let pixels;
 function capture(){
  if(!dialog.open)return;
  try{
   natural.drawImage(p.video,0,0,source.width,source.height);
   pixels=natural.getImageData(0,0,source.width,source.height);
  }catch{pixels=null}
  frame.hidden=!pixels;
  draw();
 }
 function draw(){
  const {line,bands,error}=reading[active];
  const status=el('#loadSignal'),chips=el('#loadSwatches');
  const note={
   short:l('Écarte davantage les deux points.','Place the two points further apart.'),
   noisy:l('Trop de couleurs. Vise une zone plus étroite.','Too many colours. Try a smaller area.'),
   frame:l('Image indisponible. Utilise la saisie manuelle.','Frame unavailable. Enter the weights by hand.')
  };
  status.textContent=!pixels?note.frame:error?note[error]:!line.length?
   l('Lecture facultative · Clique sur le premier bord.','Optional scan · Click the first edge.'):
   line.length===1?l('Clique sur le bord opposé.','Click the opposite edge.'):
   !bands.length?l('Aucune couleur nette. Saisis les disques à la main.','No clear colour. Enter the plates by hand.'):
   !state.unit?l('Choisis ton unité avant d’ajouter les disques.','Choose your unit before adding plates.'):
   label(active)+' · '+l('Clique pour ajouter. Une bande peut cacher plusieurs disques.','Click to add. One band may hide several plates.');
  el('#loadClear').disabled=!line.length;
  chips.innerHTML=bands.map(({label:key},i)=>{
   const hint=colourHint(key,state.unit);
   return `<button data-band="${i}" ${state.unit?'':'disabled'}><i class="sw-${key}"></i>${i+1} · ${colours()[key]} ${hint?'+'+num(hint)+' kg ?':'+ ?'}</button>`;
  }).join('');
  if(!pixels)return;
  ctx.drawImage(source,0,0);
  if(!line.length)return;
  const radius=Math.max(5,Math.round(Math.max(frame.width,frame.height)*.008));
  const dot=(x,y,colour)=>{
   ctx.beginPath();ctx.arc(x,y,radius,0,2*Math.PI);
   ctx.fillStyle=colour;ctx.fill();ctx.strokeStyle='#121b22';ctx.lineWidth=Math.max(1,radius*.25);ctx.stroke();
  };
  if(line.length===2){
   ctx.beginPath();ctx.moveTo(...line[0]);ctx.lineTo(...line[1]);
   ctx.strokeStyle='#121b22';ctx.lineWidth=radius*.75;ctx.stroke();
   ctx.strokeStyle='#f5f8ff';ctx.lineWidth=radius*.36;ctx.stroke();
  }
  for(const pt of line)dot(...pt,'#c4f765');
 }
 const describe=value=>value===null?'—':num(value)+' '+state.unit;
 const issues={
  unit:l('Choisis une unité.','Choose a unit.'),
  bar:l('Indique la masse de la barre seule.','Enter the weight of the bar alone.'),
  collars:l('Précise les collets ou les pinces.','Specify collars or clips.'),
  first:l('Vérifie les disques du côté 1.','Check side 1.'),
  second:l('Décris le côté 2 ou confirme la symétrie.','Enter side 2 or confirm symmetry.'),
  conflict:l('Vérifie les deux côtés.','Check both sides.'),
  range:l('Charge hors des limites de la fiche.','Load outside the range of set details.')
 };
 function recalc(){
  const result=loadBreakdown(state);
  ack.checked=false;
  ack.disabled=result.total===null;
  apply.disabled=true;
  el('#loadBreakdown').innerHTML=[
   [l('Barre','Bar'),result.bar],[l('Collets · paire','Collars · pair'),result.collars],
   [label(0),result.first],[label(1)+(state.same?' = 1':''),result.second]
  ].map(([name,n])=>`<div><small>${name}</small><b>${describe(n)}</b></div>`).join('');
  el('#loadTotal').textContent=result.total===null?issues[result.issues[0]]:
   l('Charge estimée','Estimated load')+' · '+describe(result.total);
  el('#loadTotal').classList.toggle('loadReady',result.total!==null);
 }
 function list(){
  const side=chosen();
  el('#loadPlates').innerHTML=side.plates.map((row,i)=>`
    <div class="loadRow">
     <input inputmode="decimal" maxlength="9" data-key="mass" data-row="${i}" aria-label="${massLabel} ${i+1}" placeholder="${massLabel}" value="${row.mass===null?'':num(row.mass)}">
     <span>${state.unit} ×</span>
     <input type="number" min="1" step="1" max="100" data-key="qty" data-row="${i}" aria-label="${qtyLabel} ${i+1}" value="${row.qty??''}">
     <button data-remove="${i}" aria-label="${l('Retirer','Remove')} ${i+1}">×</button>
    </div>`).join('');
  const other=state.sides[1];
  el('#loadBare').checked=side.empty;
  el('#loadBare').disabled=side.plates.length!==0;
  el('#loadSame').disabled=Boolean(other.plates.length||other.empty);
  el('#loadSame').checked=state.same;
  el('#loadMirrorNote').textContent=state.same?l('Le côté 2 reprend les disques du côté 1.','Side 2 mirrors side 1.'):
   el('#loadSame').disabled?l('Les deux côtés sont saisis séparément.','Both sides are entered separately.'):'';
  for(const button of dialog.querySelectorAll('[data-end]')){
   const n=Number(button.dataset.end);
   button.setAttribute('aria-pressed',String(active===n));
   button.classList.toggle('on',active===n);
   button.disabled=state.same&&n===1;
  }
  draw();recalc();
 }
 function setup(){
  const enabled=Boolean(state.unit);
  el('#loadKit').disabled=!enabled;
  el('#loadBar').value='';
  el('#loadPair').hidden=true;
  el('#loadPairValue').value='';
  el('#loadCollars').innerHTML=[
   ['',l('À préciser','Choose')],
   ['none',l('Aucun','None')],
   ...(state.unit==='kg'?[['ipf',l('IPF · 2 × 2,5 kg','IPF · 2 × 2.5 kg')]]:[]),
   ['clips',l('Deux pinces identiques','Two matching clips')],
   ['pair',l('Masse totale connue','Known total weight')]
  ].map(([key,name])=>`<option value="${key}">${name}</option>`).join('');
  const sizes=state.unit==='kg'?[25,20,15,10,5,2.5,1.25]:[55,45,35,25,10,5,2.5];
  el('#loadQuick').innerHTML=enabled?sizes.map(n=>`<button data-add="${n}">+${num(n)}</button>`).join('')+
   `<button data-add="">${l('+ Autre','+ Other')}</button>`:'';
  list();
 }
 function add(value){
  if(!state.unit)return;
  const side=chosen();
  side.empty=false;
  const same=value!==null&&side.plates.find(r=>r.mass===value&&quantity(r.qty)&&r.qty<100);
  if(same)same.qty++;
  else side.plates.push({mass:value,qty:1});
  list();
  if(value===null)el(`[data-row="${side.plates.length-1}"][data-key="mass"]`)?.focus();
 }
 dialog.addEventListener('click',e=>{
  const b=e.target.closest('button');
  if(!b||b.disabled)return;
  const d=b.dataset;
  if(b.id==='loadClose')return dialog.close();
  if(b.id==='loadClear'){reading[active]={line:[],bands:[]};draw();recalc()}
  if(d.end!==undefined){active=Number(d.end);list()}
  if(d.remove!==undefined){chosen().plates.splice(+d.remove,1);list()}
  if(d.add!==undefined)add(parseMass(d.add));
  if(d.band!==undefined)add(colourHint(reading[active].bands[+d.band].label,state.unit));
 });
 el('#loadUnit').onchange=e=>{
  const previous=state.unit,next=e.target.value;
  if(previous===next)return;
  if(previous&&(el('#loadBar').value||state.collar||state.same||state.sides.some(s=>s.empty||s.plates.length))&&
   !confirm(l('Changer d’unité efface le matériel de cet essai. Continuer ?','Switching units clears the equipment in this estimate. Continue?'))){
   e.target.value=previous;return;
  }
  state=fresh(next);active=0;setup();
 };
 el('#loadBar').oninput=e=>{state.bar=parseMass(e.target.value);recalc()};
 el('#loadCollars').onchange=e=>{
  state.collar=e.target.value;state.collarValue=null;
  el('#loadPairValue').value='';
  el('#loadPair').hidden=!['pair','clips'].includes(state.collar);
  el('#loadPair span').textContent=(state.collar==='clips'?l('Masse par pince','Weight per clip'):
   l('Masse de tous les collets réunis','Weight of all collars combined'))+' · '+state.unit;
  recalc();
 };
 el('#loadPairValue').oninput=e=>{state.collarValue=parseMass(e.target.value);recalc()};
 el('#loadSame').onchange=e=>{state.same=e.target.checked;active=0;list()};
 el('#loadBare').onchange=e=>{chosen().empty=e.target.checked;list()};
 el('#loadPlates').oninput=e=>{
  const {row,key}=e.target.dataset;
  if(row===undefined)return;
  const value=key==='qty'?Number(e.target.value):parseMass(e.target.value);
  chosen().plates[row][key]=key==='qty'&&!quantity(value)?null:value;
  recalc();
 };
 frame.onclick=e=>{
  if(!pixels)return;
  const rect=frame.getBoundingClientRect();
  const point=[Math.min(frame.width-1,Math.max(0,(e.clientX-rect.left)*frame.width/rect.width)),
   Math.min(frame.height-1,Math.max(0,(e.clientY-rect.top)*frame.height/rect.height))];
  const line=reading[active].line;
  reading[active]=line.length===1?{line:[line[0],point],...readBands(pixels,line[0],point)}:{line:[point],bands:[]};
  draw();recalc();
 };
 ack.onchange=()=>{apply.disabled=!ack.checked||loadBreakdown(state).total===null};
 apply.onclick=()=>{
  const {total}=loadBreakdown(state);
  if(!ack.checked||total===null||apply.disabled)return;
  dialog.close();
  stage(total,state.unit);
 };
 el('#loadExisting').textContent=existing?
  l('Charge dans la fiche','Load in set details')+' · '+existing:'';
 const controller=new AbortController();
 dialog.addEventListener('keydown',e=>e.stopPropagation());
 dialog.addEventListener('close',()=>{controller.abort();dialog.remove()},{once:true});
 dialog.showModal();
 setup();
 if(p.video.seeking||p.video.readyState<2){
  const options={once:true,signal:controller.signal};
  p.video.addEventListener(p.video.seeking?'seeked':'loadeddata',capture,options);
 }else capture();
}
