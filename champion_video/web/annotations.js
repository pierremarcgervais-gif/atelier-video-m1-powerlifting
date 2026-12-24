// SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
// SPDX-License-Identifier: GPL-3.0-only
import {dist,scaleOf,bodyAngles,angle,vertical} from './metrics.js';
import {language,formatNumber as fmt,t as ui} from './language.js';
const l=(fr,en)=>language()==='en'?en:fr;
const $=sel=>document.querySelector(sel);
export function distanceText(px,state){
 const scale=scaleOf(state);
 return scale>0?fmt(px*scale*100,1)+' cm':fmt(px,1)+' px';
}
export function markText(m,state){
 const [a,b,c]=m.pts;
 if(m.type==='angle')return fmt(angle(a,b,c),1)+'°';
 if(m.type==='trunk')return fmt(vertical(a,b),1)+ui('° / verticale');
 if(m.type==='line')return distanceText(dist(a,b),state);
 if(['depth','elbow'].includes(m.type)){
  const dy=b[1]-a[1];
  return distanceText(Math.abs(dy),state)+' '+(Math.abs(dy)<.5?ui('≈ même niveau'):dy>0?ui('plus bas'):ui('plus haut'));
 }
 if(m.type==='shoulder')return distanceText(Math.abs(b[0]-a[0]),state)+' · '+(b[0]<a[0]?l('gauche','left'):l('droite','right'));
 return m.type==='vertical'?ui('Verticale'):ui('Horizontale');
}

// Prefer the near side of the endpoint. When marks share an endpoint,
// keep the measurement and the millimetre reference legible together.
export function labelPosition(x,y,width,unit,w,h,placed){
 const clamp=(a,b)=>Math.max(0,Math.min(a,b));
 let fallback;
 for(const shift of [-14,14,-40,40,-66,66]){
  for(const left of [x+9*unit,x-width-9*unit]){
   const box={x:clamp(left,w-width),y:12*unit+clamp(y+(shift-12)*unit,h-24*unit),width};
   fallback??=box;
   if(!placed.some(b=>Math.abs(box.y-b.y)<24*unit&&box.x<b.x+b.width+3*unit&&b.x<box.x+width+3*unit))return box;
  }
 }
 return fallback;
}

export function diameterPoints({x,y,radius,tilt=0}){
 const a=tilt*Math.PI/180;
 return [-1,1].map(side=>[x-side*radius*Math.sin(a),y+side*radius*Math.cos(a)]);
}
export function fitsImage({x,y,radius,rx=radius,tilt=0},{w,h}){
 const a=tilt*Math.PI/180;
 const dx=Math.hypot(rx*Math.cos(a),radius*Math.sin(a));
 const dy=Math.hypot(rx*Math.sin(a),radius*Math.cos(a));
 return radius>=6&&x>=dx&&x<=w-dx&&y>=dy&&y<=h-dy;
}
// A patch half as wide as the visible short axis includes contrast around
// the hub as the sleeve rotates. Keep its corners inside the plate.
export const patchRadius=({rx,radius})=>Math.min(60,Math.max(9,Math.round((rx??radius)/2)));
export function losesTrack(old,result){
 const coverage=points=>points.reduce((n,p)=>n+Number(!!p),0);
 const before=coverage(old.points);
 return before>0&&(coverage(result.points)<before*.75||(!result.segments.length&&old.segments.length>0));
}
export function chooseRim(p,circles,{openModal,btn,apply}){
 const {w,h}=p.info,hasTrack=p.state.points.some(Boolean);
 openModal(ui('Vérifier le disque ·')+' '+p.id,`<div class="stack rim">
 <div class="rimViews"><canvas id="circlePreview" width="${w}" height="${h}" aria-label="${l('Déplacer le centre du contour','Move the rim centre')}"></canvas>
 <canvas id="rimDetail" aria-label="${l('Détail du contour','Rim detail')}"></canvas></div>
 <div class="rimList">${circles.map((v,i)=>btn('candidate',ui('Cercle')+' '+(i+1)+' · '+fmt(v.radius*2,0)+' px',`data-i="${i}"`)).join('')}</div>
 <div class="line rimControls"><button id="rimMinus" type="button">−1 px</button><output id="rimSize"></output><button id="rimPlus" type="button">+1 px</button>
 <button id="rimReset" type="button">${l('Rétablir','Reset')}</button></div>
 <p>${l('Fais glisser le centre sur le moyeu. Ajuste le trait plein au bord extérieur du grand disque. Les pointillés indiquent le diamètre mesuré.','Drag the centre onto the hub. Adjust the solid outline to the outside edge of the full plate. The dashed line is the measured diameter.')}</p>
 <p id="rimAlert" class="amber" role="status"></p>
 <label>${ui('Diamètre réel du disque en mm')}<input type="number" min="10" max="5000" id="diameter" value="450"></label>
 ${hasTrack?btn('scaleCircle',l('Étalonner sans modifier le suivi','Calibrate and keep the current track'),'','primary'):''}
 ${btn('acceptCircle',ui('Confirmer le diamètre et suivre le centre'),'',hasTrack?'':'primary')}
 <div class="line">${btn('onlyCircle',ui('Suivre sans étalonner'))}${btn('track',ui('Placer à la main'))}</div>
 ${hasTrack?`<p>${l('Suivre le centre remplace le tracé. Étalonner seul conserve tes points et tes passages.','Tracking replaces the path. Calibration alone keeps your points and reps.')}</p>`:''}</div>`);
 const c=$('#circlePreview'),ctx=c.getContext('2d');
 const buttons=[...document.querySelectorAll('#modal [data-act="candidate"]')];
 const accept=$('#modal [data-act="acceptCircle"]');
 const detail=$('#rimDetail');
 let index=0,rim,drag,crop;
 function focusRim(){
  const side=Math.round(Math.min(w,h,Math.max(100,rim.radius*2.52)));
  crop=[Math.max(0,Math.min(w-side,Math.round(rim.x-side/2))),Math.max(0,Math.min(h-side,Math.round(rim.y-side/2)))];
  detail.width=detail.height=side;
 }
 function paint(){
  const {x,y,radius,rx,tilt}=rim;
  ctx.drawImage(p.video,0,0,w,h);
  const [[a,b],[d,e]]=diameterPoints(rim);
  const line=Math.max(1,Math.min(w,h)/370);
  for(const stroke of [false,true]){
   ctx.strokeStyle=stroke?'#d6ff75':'#101820';
   ctx.lineWidth=stroke?line:line*2.25;ctx.setLineDash([]);
   ctx.beginPath();ctx.ellipse(x,y,rx,radius,tilt*Math.PI/180,0,2*Math.PI);ctx.stroke();
   ctx.beginPath();ctx.moveTo(x-10*line,y);ctx.lineTo(x+10*line,y);ctx.moveTo(x,y-10*line);ctx.lineTo(x,y+10*line);ctx.stroke();
   ctx.setLineDash([5*line,4*line]);ctx.beginPath();ctx.moveTo(a,b);ctx.lineTo(d,e);ctx.stroke();
  }
  detail.getContext('2d').drawImage(c,-crop[0],-crop[1]);
  buttons.forEach((el,i)=>{el.classList.toggle('on',i===index);el.setAttribute('aria-pressed',String(i===index))});
  $('#rimSize').textContent='Ø '+fmt(radius*2,1)+' px';
  const ok=fitsImage(rim,p.info);
  accept.disabled=!ok||rim.inner;
  if(hasTrack)$('#modal [data-act="scaleCircle"]').disabled=accept.disabled;
  $('#rimAlert').textContent=!ok?l('Le contour dépasse du cadre. Repositionne-le.','Outline outside the frame. Adjust the centre or diameter.'):
   rim.inner?l('Anneau intérieur possible. Choisis le grand disque pour étalonner ou suis le centre sans échelle.','Possible inner ring. Choose the outer plate to calibrate or track without scale.'):
   rx/radius<.94?l('Vue oblique. L’échelle du grand axe est approximative. Pour plus de précision, calibre une distance connue dans le plan de la barre.','Oblique view. Major-axis scale is approximate. For better accuracy, calibrate a known distance in the bar plane.'):
   rim.support<.75?l('Bord partiellement visible. Vérifie le contour avant de confirmer.','Partly visible edge. Verify before confirming.'):'';
 }
 function select(i){index=i;rim={...circles[i]};focusRim();paint()}
 function resize(step){
  const r=rim.radius+step*.5;
  if(r<6||r>Math.max(w,h))return;
  rim.rx*=r/rim.radius;rim.radius=r;paint();
 }
 $('#rimMinus').onclick=()=>resize(-1);$('#rimPlus').onclick=()=>resize(1);
 $('#rimReset').onclick=()=>select(index);
 for(const surface of [c,detail]){
 surface.onpointerdown=e=>{
  if(e.button!==0||!e.isPrimary)return;
  const rect=surface.getBoundingClientRect();
  drag={x:e.clientX,y:e.clientY,ox:rim.x,oy:rim.y,id:e.pointerId,scale:Math.min(rect.width/surface.width,rect.height/surface.height)};
  surface.setPointerCapture(e.pointerId);
 };
 surface.onpointermove=e=>{
  if(!drag||drag.id!==e.pointerId)return;
  rim.x=Math.max(0,Math.min(w,drag.ox+(e.clientX-drag.x)/drag.scale));
  rim.y=Math.max(0,Math.min(h,drag.oy+(e.clientY-drag.y)/drag.scale));paint();
 };
 surface.onlostpointercapture=surface.onpointercancel=surface.onpointerup=()=>{drag=null};
 }
 select(0);
 return {select,use(withScale,keepTrack=false){
  if(withScale&&accept.disabled)return;
  const mm=$('#diameter').valueAsNumber;
  if(withScale&&!(mm>=10&&mm<=5000))throw Error(ui('Vérifie le diamètre.'));
  return apply(rim,withScale?{pts:diameterPoints(rim),mm,frame:p.f}:null,keepTrack);
 }};
}

// Only the frame being reviewed receives manual edits. Automatic IPF checks
// retain their own model observations and never consume these user points.
export const jointLabel=i=>[l('Épaule','Shoulder'),ui('Coude'),l('Poignet','Wrist'),ui('Hanche'),ui('Genou'),l('Cheville','Ankle'),l('Pointe du pied','Toe')][i%7]+' · '+(i<7?ui('Gauche'):ui('Droite'));
export function poseReview(p,f){
 const edits=p.state.poseEdits?.[f]||{}, source=p.pose?.lift===p.state.lift?p.pose:null;
 let key=null;
 if(source)for(let n=0;n<=Math.floor(source.step/2);n++){
  if(source.rows[f+n]){key=f+n;break}
  if(source.rows[f-n]){key=f-n;break}
 }
 const row=key===null?Array(14).fill(null):source.rows[key].slice();
 for(const [i,point] of Object.entries(edits))row[i]=point;
 return {row,key,edits,why:source?.reasons?.[key],count:row.filter(Boolean).length};
}
const joints={Coude:[0,1,2],Tronc:[0,3],Hanche:[0,3,4],Genou:[3,4,5]};
export function poseReport(p,active){
 if(!active)return '<p>'+ui('Active la posture pour estimer les angles visibles.')+'</p>';
 const {row,key,edits,why,count}=poseReview(p,p.f);
 const corrections=Object.keys(edits).length;
 const warning=why==='shape'?l('Posture incohérente. Points incertains masqués.','Inconsistent pose. Uncertain points hidden.'):
  why==='visibility'?l('Visibilité insuffisante. Points incertains masqués.','Low visibility. Uncertain points hidden.'):
  key===null?l('Aucun point automatique à cet instant.','No automatic points at this time.'):'';
 const sample=key!==null&&key!==p.f?l('Image analysée','Sampled frame')+' · '+fmt(p.info.pts[key],3)+' s':'';
 const status=`<p class="poseQuality">${count} / 14 ${l('points visibles','visible points')}${corrections?' · '+corrections+' '+l('corrigés','edited'):''}</p>${sample?'<small>'+sample+'</small>':''}${warning?'<p class="amber">'+warning+'</p>':''}`;
 if(!count)return status+'<p>'+l('Angles masqués. Place uniquement les points que tu distingues.','Angles hidden. Place only landmarks you can see.')+'</p>';
 const sides=[bodyAngles(row),bodyAngles(row,7)];
 const cell=(k,i)=>{
  const value=sides[i][k];
  if(!Number.isFinite(value))return '<td>—</td>';
  const pts=joints[k].map(j=>row[j+7*i]);
  const scores=pts.filter(pt=>pt.length===3).map(pt=>pt[2]);
  const label=!scores.length?l('Manuel','Manual'):(scores.length<pts.length?l('Mixte · ','Mixed · '):'')+fmt(Math.min(...scores)*100,0)+'/100';
  return `<td>${fmt(value,0)}°<small>${label}</small></td>`;
 };
 return status+`<table><thead><tr><th>${ui("Estimation 2D")}</th><th class="blue">${ui("Gauche")}</th><th class="amber">${ui("Droite")}</th></tr></thead><tbody>${Object.keys(joints).map(k=>`<tr><td>${ui(k)}${k==='Tronc'?' '+ui('/ verticale'):''}</td>${cell(k,0)}${cell(k,1)}</tr>`).join('')}</tbody></table>
 <p>${l('Le score indique la visibilité du point automatique le moins visible, sans garantir la précision de l’angle. Seuil de 80/100.','The lowest automatic landmark visibility score is shown. Threshold 80/100. It does not guarantee angle accuracy.')}</p>`;
}
export function pointEditor(p,{openModal,place,update,problem}){
 const frame=p.f,{edits,row}=poseReview(p,frame);
 openModal(l('Corriger les points','Correct landmarks')+' · '+p.id+' · '+fmt(p.info.pts[frame],3)+' s',`<div class="stack">
  <p>${l('Choisis une articulation, puis clique sur sa position dans la vidéo. Chaque correction concerne cette image seulement et reste séparée de l’analyse IPF automatique.','Choose a landmark and click its location in the video. Edits apply only to this frame and are kept separate from automatic IPF analysis.')}</p>
  <label>${l('Articulation','Landmark')}<select id="pointChoice">${row.map((pt,i)=>`<option value="${i}">${jointLabel(i)} · ${!pt?'—':pt.length===2?l('Manuel','Manual'):fmt(pt[2]*100,0)+'/100'}</option>`).join('')}</select></label>
  <div class="line"><button id="positionPoint" class="primary">${l('Placer sur la vidéo','Place on video')}</button>
  <button id="hidePoint">${l('Masquer','Hide')}</button><button id="resetPoint">${l('Rétablir','Reset')}</button></div>
  <p>${l('Si le disque cache l’articulation, masque le point. Rétablir retire uniquement ta correction.','If the plate blocks the joint, hide the point. Reset removes your edit only.')}</p></div>`);
 const select=$('#pointChoice');select.value=String(p.lastPoint??0);
 function refresh(){
  p.lastPoint=+select.value;
  $('#hidePoint').disabled=Object.hasOwn(edits,select.value)&&edits[select.value]===null;
  $('#resetPoint').disabled=!Object.hasOwn(edits,select.value);
 }
 select.onchange=refresh;refresh();
 $('#positionPoint').onclick=()=>place(+select.value,frame);
 $('#hidePoint').onclick=()=>update(+select.value,frame,null).catch(problem);
 $('#resetPoint').onclick=()=>update(+select.value,frame,undefined).catch(problem);
}
