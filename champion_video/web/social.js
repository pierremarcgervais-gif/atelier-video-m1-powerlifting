// SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
// SPDX-License-Identifier: GPL-3.0-only
// The server returns the exact composed MP4 frame at a chosen timeline index.
// This dialog keeps transient preferences only. No changes to the athlete's review.
import {language,formatNumber as fmt,localMessage} from './language.js';

const l=(fr,en)=>language()==='en'?en:fr;
const options=()=>[
 ['native',l('Cadrage original','Original frame')],
 ['reel','9∶16 · Reels / Shorts'],
 ['portrait','4∶5 · Portrait'],
 ['square',l('1∶1 · Carré','1∶1 · Square')],
 ['wide',l('16∶9 · Paysage','16∶9 · Landscape')],
 ['compact',l('Copie légère · 720 px max.','Small copy · up to 720 px')]
];

export function socialPanel(compare,button){
 return `<div class="socialPanel" id="socialExport">
  <div class="socialMedia">
   <div class="socialCanvas" aria-busy="true">
    <img id="socialFrame" hidden alt="${l('Aperçu du MP4','MP4 preview')}">
    <span id="socialWait">${l('Aperçu…','Preview…')}</span>
   </div>
   <div class="spread"><label for="socialIndex">${l('Aperçu du MP4','MP4 preview')}</label><output id="socialTime" for="socialIndex"></output></div>
   <input type="range" min="0" max="0" value="0" id="socialIndex">
   <div id="socialInfo" class="muted"></div>
  </div>
  <div class="socialSettings">
   <label>${l('Format vidéo','Video format')}
    <select id="exportFormat">${options().map(([id,name])=>`<option value="${id}">${name}</option>`).join('')}</select>
   </label>
   <label id="socialMode" hidden>${l('Cadrage','Framing')}
    <select id="socialFit">
     <option value="fit">${compare?l('Vues côte à côte','Side by side'):l('Garder toute l’image','Keep full frame')}</option>
     ${compare?`<option value="stack">${l('Vues superposées en colonne','Stack vertically')}</option>`:`<option value="crop">${l('Remplir et recadrer','Fill and crop')}</option>`}
    </select>
   </label>
   <div id="socialPan" hidden>
    <div class="spread"><label for="socialPosition" id="socialDirection"></label>
     <button id="socialCenter" type="button" class="quiet">${l('Recentrer','Centre')}</button></div>
    <input type="range" id="socialPosition" min="0" max="100" value="50">
   </div>
   <div class="socialToggles">
    <label><input id="socialHeader" type="checkbox" checked> ${l('Titre, charge et temps','Title, load and time')}</label>
    <label><input id="socialAnnotations" type="checkbox" checked> ${l('Tracés et repères','Paths and markers')}</label>
   </div>
   <div class="socialHint" id="socialHint"></div>
   <div id="socialError" role="alert" hidden></div>
   <button type="button" class="quiet" id="socialRetry" hidden>${l('Réessayer','Retry')}</button>
   ${button}
  </div>
 </div>
 <p class="socialPrivacy">${l('MP4 muet, créé sur ce PC, sans notes ni géolocalisation. Les personnes et le décor restent visibles. Aucun envoi automatique.','Silent MP4 created on this PC without notes or location data. People and surroundings remain visible. Nothing is uploaded.')}</p>`;
}

export function bindSocialPanel(api,key,base,sourceTime){
 const root=document.getElementById('socialExport');
 const get=id=>root.querySelector('#'+id);
 const format=get('exportFormat'),mode=get('socialFit'),position=get('socialPosition');
 const slider=get('socialIndex'),frame=get('socialFrame'),wait=get('socialWait');
 const button=root.querySelector('[data-act=movie]');
 const error=get('socialError'),retry=get('socialRetry');
 const payload=()=>({...base,language:language(),format:format.value,
  framing:get('socialMode').hidden?'fit':mode.value,
  position:+position.value,header:get('socialHeader').checked,
  annotations:get('socialAnnotations').checked});
 const active=()=>root.isConnected && root.closest('dialog')?.open;
 let version=0, pending=false, timer, ready=null;
 const count=Math.max(1,Math.ceil((base.end-base.start)*30/base.rate));
 slider.max=count-1;slider.value=Math.max(0,Math.min(count-1,Math.round((sourceTime-base.start)*30/base.rate)));
 const showTime=()=>get('socialTime').textContent=fmt(+slider.value/30,2)+' / '+fmt(count/30,2)+' s';
 async function refresh(){
  if(!active() || pending)return;
  const seq=version, data=payload();
  pending=true;
  try{
   const pic=await api('preview/'+key,{...data,previewIndex:+slider.value});
   if(!active() || seq!==version)return;
   const image=new Image();
   image.src='data:image/jpeg;base64,'+pic.jpeg;
   await image.decode();
   if(!active() || seq!==version)return;
   frame.src=image.src;frame.hidden=false;
   get('socialPan').hidden=!pic.axis;
   get('socialDirection').textContent=pic.axis==='x'?l('Gauche ↔ droite','Left ↔ right'):l('Haut ↔ bas','Top ↔ bottom');
   get('socialInfo').textContent=pic.size.join(' × ')+' px · '+fmt(base.rate,2)+'× · '+l('30 i/s','30 fps');
   button.disabled=false;ready=data;
  }catch(e){
   if(active() && seq===version){
    retry.hidden=error.hidden=false;
    error.textContent=l('Aperçu indisponible. ','Preview unavailable. ')+localMessage(e.message);
    frame.hidden=true;
   }
  }finally{
   pending=false;
   if(active()){
    if(seq!==version)queue();
    else {wait.hidden=true;frame.parentElement.setAttribute('aria-busy','false')}
   }
  }
 }
 function queue(){
  clearTimeout(timer);
  timer=setTimeout(refresh,120);
 }
 function update(){
  version++;ready=null;button.disabled=true;retry.hidden=error.hidden=true;
  get('socialMode').hidden=['native','compact'].includes(format.value);
  const crop=payload().framing==='crop';
  if(!crop)get('socialPan').hidden=true;
  get('socialHint').textContent=crop?
    l('Le cadrage reste fixe. Vérifie le bas et le haut du mouvement avec le curseur.','The crop stays fixed. Use the slider to check the bottom and top of the lift.'):
    l('L’image entière reste visible. Des marges peuvent apparaître.','The entire frame stays visible. Margins may appear.');
  wait.hidden=false;frame.parentElement.setAttribute('aria-busy','true');
  for(const r of [slider,position]){
   const percent=100*Number(r.value)/Math.max(1,Number(r.max));
   r.style.setProperty('--pct',percent+'%');
  }
  slider.setAttribute('aria-valuetext',fmt(+slider.value/30,2)+' s');
  get('socialInfo').textContent='';showTime();queue();
 }
 root.oninput=update;
 get('socialCenter').onclick=()=>{position.value=50;update()};
 retry.onclick=update;
 update();
 return ()=>ready;
}
