// SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
// SPDX-License-Identifier: GPL-3.0-only
import {showPassages} from './passages-view.js';
import {velocityEstimate,frameSensitivity,intervalCheck,profileEstimate} from './model.js';
import {trialInterface,concealed} from './validation.js';
const release='2.0'; // Version du calcul de vitesse, indépendante du numéro de distribution.
import {kept,missingReps,manualRep,clamp,fmt,dist,angle,vertical,bodyAngles,frameAt,seekTime,poseAt,scaleOf,speed,summary,sensorSet,sensorRep,comparisonSuggestions,criteria,rulePage,rulebook,names,statuses,votes,phases} from './metrics.js';
const $=sel=>document.querySelector(sel), $$=sel=>[...document.querySelectorAll(sel)];
const colors={A:'#c4f765',B:'#74d6ff',C:'#ffb378'}, labels={start:'Départ',bottom:'Point bas',push:'Montée',top:'Fin'};
const icons={
 library:'M3 4h7v7H3z M14 4h7v7h-7z M3 15h7v6H3z M14 15h7v6h-7z',
 book:'M5 3h15v18H5z M8 3v18 M11 8h6m-6 4h5',
 download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2l-2 2v1m0 3h.01',
 film:'M3 4h18v16H3zM7 4v16M17 4v16M3 9h4m-4 6h4m10-6h4m-4 6h4',split:'M2 4h8v16H2zM14 4h8v16h-8z',
 trail:'M5 19C16 21 16 11 10 12S1 1 18 5m-3-3 4 3-4 3M4 19h1',
 body:'M14 4a2 2 0 1 1-4 0 2 2 0 1 1 4 0M3 8l9 2 9-2m-9 2v4l-5 7m5-7 5 7',
 angle:'M18 3 4 20h17m-9-10q5 3 5 10',zoom:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6M6 10h8m-4-4v8',
 link:'M10 13a5 5 0 0 1 1-6l3-3a5 5 0 0 1 7 7l-3 3M14 11a5 5 0 0 1-1 6l-3 3a5 5 0 0 1-7-7l3-3',
 full:'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6',mute:'M3 9h4l5-5v16l-5-5H3zM16 9l6 6m0-6-6 6',
 volume:'M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8m3-11q7 7 0 14',
 loop:'M4 10V8q0-3 3-3h13l-3-3m0 6 3-3M20 14v2q0 3-3 3H4l3 3m0-6-3 3',
 prev:'M6 5v14l12-7L6 5',next:'M18 5v14L6 12l12-7',play:'M7 4v16l13-8z',pause:'M7 5v14h3V5zM14 5v14h3V5z',
 rewind:'M5 5v14M18 5 8 12l10 7z',end:'M19 5v14M6 5l10 7-10 7z',
 close:'M6 6l12 12M6 18 18 6',swap:'M4 7h16l-4-4m4 14H4l4 4',plus:'M12 4v16M4 12h16',refresh:'M20 6v6h-6M4 18v-6h6M4 8a9 9 0 0 1 16 4M20 16a9 9 0 0 1-16-4'
};
const icon=k=>`<svg viewBox="0 0 24 24" fill="${['play','pause'].includes(k)?'currentColor':'none'}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[k]}"/></svg>`;
function iconsInit(){for(const el of $$('[data-icon]')){el.insertAdjacentHTML('afterbegin',icon(el.dataset.icon));if(el.title)el.setAttribute('aria-label',el.title)}}
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'>':'&gt;','<':'&lt;','"':'&quot;',"'":'&#39;','&':'&amp;'}[c]));
const opt=(v,label,selected)=>`<option value="${esc(v)}" ${selected?'selected':''}>${esc(label)}</option>`;
const btn=(act,label,extra='',cls='')=>`<button data-act="${act}" class="${cls}" ${extra}>${label}</button>`;
const act=id=>$('[data-act="'+id+'"]');
const badge=id=>`<span class="badge ${id}">${id}</span>`;
const weight=m=>m.weight?String(m.weight).replace('.',',')+' '+m.unit:m.simulation?'Disque virtuel':'Charge à préciser';
const dated=m=>m.date?new Date(m.date+'T12:00:00').toLocaleDateString('fr-CA',{day:'numeric',month:'short',year:'numeric'}):m.simulation?'Démonstration':'Date à vérifier';
const liftLabel=m=>m.competition?names[m.lift]:m.exercise.charAt(0).toUpperCase()+m.exercise.slice(1);
const setLabel=m=>weight(m)+(m.reps?' × '+m.reps:'');
const modal=$('#modal'), panel=$('#panel');
let all=[],book=[],canPose=false,personal=false,initial, A,B,C, focus='A', tab='measures', drawing, trail=true, pose=false, loop=false, muted=true, single=false, chart='height', sync='bottom', playing=false, raf=0, msgTimer, requestId=0;
let draft='', kind='Observation', bound, bookFilter='', videoFilter='', liftFilter='', pendingSensor=false, dirty=false;
const screens=()=>[A,B,C].filter(Boolean);
const pane=id=>screens().find(p=>p.id===id);
const chosen=()=>pane(focus)||A;
const offset=p=>p===A?0:p.offset??0;
const rep=p=>p.state.segments[p.index];
const sec=p=>p.info.pts[p.f];
const timeOf=(p,f)=>p.info.pts[f];
const fixedFrame=(p,f)=>clamp(f,0,p.info.frames-1);
const segmentMetrics=p=>summary(p.state,p.info,rep(p));
const sensor=p=>sensorRep(p.state,p.meta,rep(p));
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function message(text,err=false){
 const el=$('#toast');clearTimeout(msgTimer);el.hidden=false;el.textContent=text;el.className=err?'amber':'';
 if(modal.open)modal.append(el);else if(document.fullscreenElement)$('#lab').append(el);else document.body.append(el);
 msgTimer=setTimeout(()=>el.hidden=true,err?8500:3600);
}
function problem(err){if(err?.name!=='AbortError')message(err?.message||String(err),true)}
async function api(path,data){
 const headers={'X-Atelier':'m1'};
 const params={headers};
 if(data!==undefined){headers['Content-Type']='application/json';params.method='POST';params.body=JSON.stringify(data)}
 const res=await fetch('/api/'+path,params),answer=await res.json();
 if(!res.ok)throw Error(answer.error||'Réponse inattendue du serveur local.');
 return answer;
}
function openModal(title,html){
 pause();$('#modal h2').textContent=title;$('#content').innerHTML=html;
 if(!modal.open)modal.showModal();modal.scrollTop=0;
}
function close(){modal.close()}
function progress(name,value,detail=''){
 $('#busy').hidden=false;$('#job').textContent=name;$('#busy progress').value=value;$('#jobDetail').textContent=detail||'Traitement sur ce PC · '+value+' %';
}
async function job(path,data,name){
 close();pause();const id=++requestId;
 progress(name,0,'Traitement sur ce PC. Les originaux restent intacts.');
 try{
  const {job}=await api(path,data);
  while(id===requestId){
   await wait(220);
   const row=await api('jobs/'+job);
   if(id!==requestId)break;
   if(row.error)throw Error(row.error);
   if(row.done)return row.result;
   progress(name,row.progress);
  }
  throw new DOMException('Annulé','AbortError');
 }finally{if(id===requestId)$('#busy').hidden=true}
}
function saved(text,error=false){$('#saved').textContent=text;$('#saved').classList.toggle('error',error)}
async function commit(p,mutate){
 if(dirty)throw Error('Enregistrement en cours.');
 dirty=true;saved('Enregistrement…');
 const before=structuredClone(p.state),idx=p.index;
 try{
  mutate(p.state);
  const response=await api('save/'+p.meta.id,p.state);
  p.state.rev=response.rev;
  p.meta.paired=!!sensorSet(p.state,p.meta);
  if(getItem(p.meta.id))getItem(p.meta.id).paired=p.meta.paired;
  saved('Enregistré sur ce PC');drawAll();renderPanel();
 }catch(err){
  Object.assign(p.state,before);p.index=idx;drawAll();renderPanel();
  saved('Modification non enregistrée',true);throw err;
 }finally{dirty=false}
}
window.addEventListener('beforeunload',e=>{if(dirty||draft.trim()){e.preventDefault();e.returnValue=''}});
async function refresh(rescan=false){
 if(rescan)await api('refresh',{});
 const data=await api('catalog');
 all=data.items;book=data.notes;canPose=data.pose;personal=data.personal;initial=data.opening;
 $('#count').textContent=all.length;
 $('#pending').textContent=all.filter(concealed).length||'';
}
const getItem=id=>all.find(m=>m.id===id);
const remember=()=>{
 if(!A)return;
 localStorage.setItem('atelier:last',JSON.stringify({a:A.meta.id,b:B?.meta.id,c:C?.meta.id,ai:A.index,bi:B?.index,ci:C?.index,sync}));
};
function pause(){
 playing=false;cancelAnimationFrame(raf);screens().forEach(p=>p.video.pause());
 $('#play').innerHTML=icon('play');
}
function bounds(){
 let lo=0,hi=A.info.pts.at(-1);
 if(single&&rep(A)){
  lo=Math.max(0,timeOf(A,rep(A).start)-.55);
  hi=Math.min(hi,timeOf(A,rep(A).top)+.70);
 }
 return [lo,hi];
}
function position(p,frame,seek=true){
 p.f=fixedFrame(p,frame);
 if(seek)p.video.currentTime=seekTime(p.info.pts,p.f);
}
function jump(frame,p=A,stay=false){
 pause();cancelDraw();position(p,frame);
 if(B&&!stay){
  const t=sec(p)-offset(p);
  for(const other of screens())if(p!==other)position(other,frameAt(other.info.pts,t+offset(other)));
 }
 if(single&&(sec(A)<bounds()[0]-.02||sec(A)>bounds()[1]+.02)){single=false;updateHeaders()}
 drawAll();
}
function phaseIndex(p,k){
 if(!rep(p))return p.f;
 return k==='peak'?(segmentMetrics(p).peakFrame??rep(p).push):rep(p)[k];
}
function align(k=sync,go=true){
 if(!A)return;pause();
 const panes=screens();
 if(k==='manual'||!panes.every(rep)){
  for(const p of panes)p.offset=sec(p)-sec(A);
  sync='manual';
 }else{
  sync=k;
  const anchor=timeOf(A,phaseIndex(A,k));
  for(const p of panes){
   p.offset=timeOf(p,phaseIndex(p,k))-anchor;
   if(go)position(p,phaseIndex(p,k));
   else if(p!==A)position(p,frameAt(p.info.pts,sec(A)+offset(p)));
  }
 }
 drawAll();remember();
}
function selectRep(p,index){
 if(adding)cancelAdding();
 if(!p.state.segments[index])return;
 p.index=index;single=!!rep(A);cancelDraw();
 const k=sync==='manual'?'bottom':sync;
 position(p,phaseIndex(p,k));
 align(k);updateHeaders();renderPanel();drawAll();
}
function syncFollowers(force=false){
 for(const p of screens().slice(1)){
  const t=A.video.currentTime+offset(p);
  if(t<0||t>p.info.pts.at(-1)){
   p.video.pause();const f=t<0?0:p.info.frames-1;if(f!==p.f)position(p,f);
  }else{
   if(force||Math.abs(p.video.currentTime-t)>.035)p.video.currentTime=t;
   if(playing&&p.video.paused)p.video.play().catch(()=>{});
   position(p,frameAt(p.info.pts,p.video.currentTime),false);
  }
 }
}
async function play(){
 if(!A)return;
 if(playing){pause();return}
 cancelDraw();const [lo,hi]=bounds();
 if(sec(A)<lo||sec(A)>=hi-.025)position(A,frameAt(A.info.pts,lo));
 for(const p of screens()){p.video.playbackRate=+$('#speed').value;p.video.muted=p!==A||muted}
 playing=true;$('#play').innerHTML=icon('pause');
 syncFollowers(true);
 try{await A.video.play()}catch(e){pause();throw e}
 const tick=()=>{
  if(!playing)return;
  const t=A.video.currentTime;
  if(t>=hi||A.video.ended){
   if(!loop){pause();jump(frameAt(A.info.pts,hi));return}
   position(A,frameAt(A.info.pts,lo));A.video.play().catch(problem);syncFollowers(true);
  }
  position(A,frameAt(A.info.pts,A.video.currentTime),false);
  syncFollowers();drawAll();raf=requestAnimationFrame(tick);
 };
 tick();
}
function setToolbar(){
 for(const [id,val] of Object.entries({trail,pose,loop,compare:!!B,height:chart==='height',velocity:chart==='velocity',mode:!single})){
  const el=act(id);el.classList.toggle('on',val);el.setAttribute('aria-pressed',String(val));
 }
 act('mute').innerHTML=icon(muted?'mute':'volume');
 act('sync').hidden=!B;act('third').hidden=!B;
 act('third').textContent=C?'Retirer C':'+ Vue C';
 document.body.classList.toggle('triple',!!C);
 act('sync').innerHTML=icon('link')+esc(labels[sync]||({manual:'Manuel',peak:'Pic de vitesse'})[sync]);
 $('#mode').disabled=!A;
}
function fit(p){
 const outer=p.media.getBoundingClientRect();
 const s=Math.min(outer.width/p.info.w,outer.height/p.info.h)*p.zoom;
 const w=p.info.w*s,h=p.info.h*s;
 const x=w<=outer.width?(outer.width-w)/2:clamp(outer.width/2-w*p.cx,outer.width-w,0);
 const y=h<=outer.height?(outer.height-h)/2:clamp(outer.height/2-h*p.cy,outer.height-h,0);
 Object.assign(p.stage.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'});
 p.scale=s;
}
function makePane(id,data,index){
 const root=$('#'+id);root.hidden=false;
 root.innerHTML=`<div class="media"><div><video playsinline muted preload="auto"></video><canvas></canvas></div></div><div class="screenHead"></div><div class="screenFoot"></div>`;
 const media=root.querySelector('.media'),stage=media.firstElementChild,video=stage.querySelector('video'),canvas=stage.querySelector('canvas');
 const p={...data,id,root,media,stage,video,canvas,zoom:1,cx:.5,cy:.5,f:0,index:clamp(index||0,0,Math.max(0,data.state.segments.length-1))};
 canvas.width=p.info.w;canvas.height=p.info.h;
 video.muted=true;
 video.addEventListener('error',()=>message('Lecture H.264 impossible. Essaie Microsoft Edge ou Chrome.',true));
 video.addEventListener('loadedmetadata',()=>{fit(p);position(p,p.f);drawAll()});
 video.src='/movie/'+p.meta.id;
 video.addEventListener('seeked',()=>draw(p));
 canvas.addEventListener('pointerdown',e=>tap(e,p).catch(problem));
 canvas.addEventListener('pointermove',e=>{if(drawing&&drawing.slot===p.id){drawing.hover=coord(p,e);draw(p)}});
 canvas.addEventListener('pointerleave',()=>{if(drawing){drawing.hover=null;draw(p)}});
 canvas.addEventListener('dblclick',e=>{if(!drawing){const [x,y]=coord(p,e);zoomAt(p,p.zoom===1?2:1,x,y)}});
 canvas.addEventListener('wheel',e=>{if(e.ctrlKey||e.shiftKey){e.preventDefault();const [x,y]=coord(p,e);zoomAt(p,p.zoom*(e.deltaY>0?.8:1.25),x,y)}},{passive:false});
 fit(p);return p;
}
function dispose(p){
 if(p){p.video.pause();p.video.removeAttribute('src');p.video.load();p.root.innerHTML='';p.root.hidden=true}
}
function updateHeaders(){
 if(!A)return;
 document.body.classList.remove('welcome');
 const m=A.meta;
 $('#title').innerHTML=esc(m.competition||m.lift!==A.state.lift?names[A.state.lift]:liftLabel(m))+` <span>${esc(setLabel(m))}</span>`;
 $('#context').textContent=[dated(m),m.week,m.rpe?'RPE '+fmt(m.rpe,m.rpe%1?1:0):'',fmt(A.info.fps,2)+' i/s'].filter(Boolean).join('   ·   ');
 for(const p of screens()){
  const {id,root,state,meta}=p;
  root.querySelector('.screenHead').innerHTML=btn('library',badge(id)+`<span>${esc((p!==A&&A.meta.id!==meta.id?liftLabel(meta)+' · ':'')+weight(meta)+' · '+dated(meta))}</span>`,`data-slot="${id}" title="Choisir une série ${id}"`,'series')+
  `<select data-replist="${id}" aria-label="Répétition ${id}">${state.segments.map((r,i)=>opt(i,'R'+(i+1)+(['short','partial'].includes(r.status)?' ?':''),i===p.index)).join('')||opt(0,'Série',true)}</select>`;
  root.querySelector('.screenFoot').innerHTML=`<span class="stamp"></span>${id!=='A'?btn('swap',icon('swap')+(C?'':' Inverser'),`data-slot="${id}" title="Faire de ${id} la série principale"`):''}<span class="phase"></span>`;
  fit(p);
 }
 $('#reps').innerHTML=A.state.segments.map((r,i)=>btn('rep','R'+(i+1)+(!kept(r)?' ?':''),`data-i="${i}" title="${statuses[r.status]} · ${fmt(timeOf(A,r.push),2)} s"`,i===A.index&&single?'on':'')).join('');
 statusBar();
 setToolbar();remember();
}
const automaticLift=s=>['squat','bench','deadlift'].includes(s.lift);
const running=new WeakMap();
let adding=null;
function total(p){return p.state.segments.filter(kept).length}
function countHint(p){
 const n=total(p),wanted=p.meta.reps;
 return wanted?n+' / '+wanted:n+(n===1?' montée':' montées');
}
function statusBar(){
 const s=A.state,work=running.get(s),expected=A.meta.reps;
 const discrepancy=expected&&expected!==total(A);
 const detectButton=$('#detection');
 detectButton.disabled=!!work;
 detectButton.className=work?'loading':discrepancy?'warning':'';
 detectButton.textContent=work?'Détection · '+work.progress+' %':
  !automaticLift(s)?'Mouvement ?':s.segments.length?countHint(A)+' · Vérifier':s.points.length?'Redétecter':A.scanned?'Revoir le suivi':'Détecter';
 detectButton.title=work?'Lecture disponible pendant la recherche des répétitions':
  !automaticLift(s)?'Choisir le mouvement':'Vérifier les montées de la vidéo entière · '+countHint(A);
 $('#addRep').textContent='+ Rép.';
 $('#addRep').classList.toggle('warning',!!(expected&&total(A)<expected));
 $('#addRep').disabled=!!adding;
 $('#bands').innerHTML=single?'':s.segments.map((r,i)=>{
  const duration=A.info.pts.at(-1),x=timeOf(A,r.start)/duration*100;
  return `<span class="${!kept(r)?'flag':A.index===i?'active':''}" style="left:${x}%;width:${Math.max(.3,timeOf(A,r.top)/duration*100-x)}%"></span>`;
 }).join('');
}
function refreshPassages(p){
 for(const v of screens().filter(v=>v.state===p.state)){
  const active=v.state.segments.findIndex(r=>r.start<=v.f&&r.top>=v.f);
  v.index=active>=0?active:clamp(v.index,0,Math.max(v.state.segments.length-1,0));
  v.meta.analysed=!!v.state.points.length;
 }
 if(getItem(p.meta.id))getItem(p.meta.id).analysed=p.meta.analysed;
 updateHeaders();drawAll();if(tab!=='notes')renderPanel();
}
async function findAutomatic(p,explicit=false){
 const s=p.state;
 if(!automaticLift(s)||running.has(s)||s.points.length||s.segments.length||(!explicit&&p.scanned))return;
 const work={progress:0},rev=s.rev;
 running.set(s,work);
 if(A)statusBar();
 try{
  const {job:id}=await api('suggest/'+p.meta.id,{lift:s.lift,sha:p.info.sha});
  let result;
  while(true){
   await wait(300);
   const row=await api('jobs/'+id);
   if(row.error)throw Error(row.error);
   if(row.done){result=row.result;break}
   work.progress=row.progress;
   if(A?.state===s)statusBar();
  }
  const pane=screens().find(v=>v.state===s);
  if(!pane||s.rev!==rev||s.points.length||s.segments.length||adding||dirty||drawing)return;
  pane.scanned=true;
  if(!result.segments.length){
   message('Aucune montée fiable. Choisis « Suivre la barre » ou ajoute une répétition.',true);return;
  }
  const apply=v=>{v.anchors=result.anchors;v.points=result.points;v.segments=result.segments;v.automatic=true};
  if(s.rev)await commit(pane,apply);else apply(s);
  refreshPassages(pane);
  message('Vidéo '+pane.id+' · '+countHint(pane)+' · Vérifie le point suivi et chaque montée.');
 }catch(err){if(screens().some(v=>v.state===s))problem(err)}
 finally{running.delete(s);if(A)statusBar()}
}
function cancelAdding(){
 adding=null;$('#finder').hidden=true;
 if(A)statusBar();
}
function fullVideo(rewind=true){
 pause();single=false;cancelDraw();
 if(rewind){A.index=0;jump(0);updateHeaders();if(tab!=='notes')renderPanel()}
 statusBar();drawAll();
}
async function lookForMissing(p){
 if(!p.state.points.length||!automaticLift(p.state))return [];
 const result=await api('recover/'+p.meta.id,{sha:p.info.sha,rev:p.state.rev});
 const row=await pollForReps(result.job);
 return missingReps(p.state.segments,row.segments,p.info.pts);
}
async function pollForReps(id){
 for(;;){
  await wait(100);
  const data=await api('jobs/'+id);
  if(data.error)throw Error(data.error);
  if(data.done)return data.result;
 }
}
function atFrame(p,f){
 if(p===A)jump(f);
 else{pause();position(p,f);align('manual')}
}
async function startAdding(p){
 if(adding)return;
 if(p.state.segments.length>=80)return message('Maximum de 80 passages par vidéo.',true);
 if(draft.trim())return message('Enregistre ta note avant de modifier le découpage.');
 focus=p.id;fullVideo(false);
 const action=adding={p,extra:[]};
 const finder=$('#finder');finder.hidden=false;
 finder.innerHTML=`<span id="guidance">Place la vidéo au début de la montée manquante.</span>${btn('placeRep','Marquer la montée','','primary')}${btn('cancelRep','Annuler')}`;
 statusBar();
 const original=p.f;
 try{action.extra=await lookForMissing(p)}catch(err){problem(err)}
 if(adding!==action||!screens().includes(p)||playing||p.f!==original)return;
 let next=action.extra.find(c=>c.push>p.f)??action.extra[0];
 if(next)atFrame(p,next.push);
 else if(p.state.segments.some(r=>p.f>=r.start&&p.f<=r.top)){
  const end=p.state.segments.find(r=>p.f>=r.start&&p.f<=r.top).top;
  if(end<p.info.frames-1)atFrame(p,frameAt(p.info.pts,timeOf(p,end)+.3));
 }
 guideAdding();
}
function guideAdding(){
 if(!adding)return;
 const {p,extra}=adding;
 const match=extra.find(c=>Math.abs(timeOf(p,c.push)-sec(p))<.1);
 $('#guidance').textContent=p.id+' · '+fmt(sec(p),2)+' s · '+(match?'Montée retrouvée. Vérifie le départ.':'Place le curseur au début de la montée.');
 act('placeRep').textContent=match?'Ajouter cette rép.':'Marquer la montée';
}
async function placeRep(){
 if(!adding)return;
 const {p,extra}=adding;
 pause();
 const item=extra.find(c=>Math.abs(timeOf(p,c.push)-sec(p))<.1)??manualRep(p.state.segments,p.info,p.f);
 if(!item||p.state.segments.some(r=>p.f>=r.start&&p.f<=r.top))
  return message('Choisis une montée distincte des passages existants, avant la fin de la vidéo.',true);
 const old=screens().map(v=>[v,rep(v)]);
 await commit(p,s=>{s.segments.push({...item,edited:true});s.segments.sort((a,b)=>a.push-b.push)});
 for(const [v,r] of old)if(r)v.index=Math.max(0,v.state.segments.indexOf(r));
 cancelAdding();const index=p.state.segments.findIndex(r=>r.push===item.push);
 selectRep(p,index);switchTab('markers');
 message('R'+(index+1)+' ajoutée. Vérifie le départ, la montée et la fin dans Repères.');
}
async function verifyReps(p){
 pause();focus=p.id;cancelAdding();
 if(!automaticLift(p.state))return changeMeta();
 if(!p.state.points.length){
  if(p.state.segments.length||p.scanned)return trackModal();
  return findAutomatic(p,true);
 }
 const extras=await lookForMissing(p);
 if(!screens().includes(p))return;
 if(extras.length)return startAdding(p);
 fullVideo(false);switchTab('markers');
 message('Aucune autre montée trouvée sur ce tracé. Utilise « + Rép. » ou corrige le suivi du disque.');
}
async function removeRep(p){
 const item=rep(p);
 if(!item||draft.trim())return message('Enregistre ta note avant de retirer un passage.');
 if(!confirm('Retirer R'+(p.index+1)+' avec ses repères et sa grille IPF ? Les notes et la vidéo restent intactes.'))return;
 pause();cancelAdding();
 const old=screens().map(v=>[v,rep(v)]);
 await commit(p,s=>s.segments.splice(s.segments.indexOf(item),1));
 for(const [v,r] of old)if(r&&r!==item)v.index=v.state.segments.indexOf(r);
 single=false;refreshPassages(p);message('Passage retiré. Vérifie la numérotation et RepOne.');
}

async function openVideo(id,slot='A',index=0,keep=false){
 if(dirty)return;
 if(draft.trim()&&slot==='A'&&A?.meta.id!==id&&!confirm('Abandonner la note non enregistrée de cette vidéo ?'))return;
 const old=pane(slot),other=screens().find(view=>view!==old&&view.meta.id===id);
 close();cancelAdding();cancelDraw();pause();
 const data=other?.meta.id===id?other:await job('open/'+id,{},'Préparation de la série');
 if(slot==='A'){if(A?.meta.id!==id)draft='';bound=null;focus='A'}
 dispose(old);
 if(slot==='A'&&!keep&&B&&B.state.lift!==data.state.lift){dispose(B);dispose(C);B=C=null}
 const p=makePane(slot,{state:data.state,info:data.info,pose:data.pose,meta:data.meta,scanned:data.scanned},index);
 if(slot==='C')C=p;else if(slot==='B')B=p;else A=p;
 Object.assign(getItem(id)||{},data.meta);
 single=!!B&&screens().every(rep);
 if(B)align(sync==='manual'?'bottom':sync);
 else{position(p,0)}
 updateHeaders();renderPanel();drawAll();
 findAutomatic(p);
}
function removeC(){
 cancelAdding();pause();dispose(C);C=null;if(focus==='C')focus='A';
 cancelDraw();updateHeaders();drawAll();renderPanel();
}
function removeB(){
 cancelAdding();pause();dispose(C);dispose(B);B=C=null;focus='A';cancelDraw();updateHeaders();drawAll();renderPanel();
}
function swap(p){
 if(!p||p===A)return;
 cancelAdding();pause();if(draft.trim())return message('Enregistre ta note avant d’inverser les séries.');
 const shift=offset(p);
 for(const view of screens())view.offset=offset(view)-shift;
 if(p===B)[A,B]=[B,A];else [A,C]=[C,A];
 screens().forEach((view,i)=>{
  view.id='ABC'[i];view.root.id=view.id;view.root.dataset.id=view.id;
  view.video.muted=view!==A||muted;$('#screens').insertBefore(view.root,$('#prompt'));
 });
 focus='A';bound=null;cancelDraw();updateHeaders();drawAll();renderPanel();
}


function markText(m){
 const [a,b,c]=m.pts;
 if(m.type==='angle')return fmt(angle(a,b,c),1)+'°';
 if(m.type==='trunk')return fmt(vertical(a,b),1)+'° / verticale';
 if(m.type==='line')return fmt(dist(a,b),1)+' px';
 if(['depth','elbow'].includes(m.type)){
  const dy=b[1]-a[1];
  return fmt(Math.abs(dy),1)+' px '+(Math.abs(dy)<.5?'≈ même niveau':dy>0?'plus bas':'plus haut');
 }
 if(m.type==='shoulder')return fmt(Math.abs(b[0]-a[0]),1)+' px · '+(b[0]<a[0]?'gauche':'droite');
 return m.type==='vertical'?'Verticale':'Horizontale';
}
function draw(p){
 const {canvas,info,state,f}=p,ctx=canvas.getContext('2d'),{w,h}=info;
 const unit=Math.max(1,1/(p.scale||1)),color=colors[p.id];
 ctx.clearRect(0,0,w,h);ctx.lineJoin='round';ctx.lineCap='round';
 function path(pts,c,width=2,pattern=[]){
  ctx.beginPath();let open=false;
  for(const a of pts){if(a){if(open)ctx.lineTo(a[0],a[1]);else ctx.moveTo(a[0],a[1]);open=true}else open=false}
  ctx.lineWidth=(width+1.7)*unit;ctx.setLineDash(pattern.map(n=>n*unit));ctx.strokeStyle='#0009';ctx.stroke();
  ctx.lineWidth=width*unit;ctx.strokeStyle=c;ctx.stroke();ctx.setLineDash([]);
 }
 function dot([x,y],c,r=3){
  ctx.beginPath();ctx.arc(x,y,r*unit,0,2*Math.PI);ctx.fillStyle=c;ctx.fill();ctx.strokeStyle='#101519';ctx.lineWidth=1.2*unit;ctx.stroke();
 }
 function tag([x,y],text,c){
  ctx.font=`600 ${12*unit}px Segoe UI,sans-serif`;
  const width=ctx.measureText(text).width+12*unit;
  x=clamp(x+9*unit,0,w-width);y=clamp(y-14*unit,12*unit,h-12*unit);
  ctx.fillStyle='#0b1014ec';ctx.beginPath();ctx.roundRect(x,y-11*unit,width,21*unit,4*unit);ctx.fill();
  ctx.fillStyle=c;ctx.fillText(text,x+6*unit,y+4*unit);
 }
 const points=state.points;
 const r=(single&&rep(p))||state.segments.find(s=>s.start<=f&&s.top+.5*info.fps>=f);
 if(trail&&points.length){
  if(r){
   if(points[r.push])path([[points[r.push][0],0],[points[r.push][0],h]],'#fafbfcb0',1,[3,6]);
   path(points.slice(r.start,r.push+1),'#ffab62',1.7,[4,4]);
   path(points.slice(r.push,r.top+1),color,2.6);
   if(points[r.push])dot(points[r.push],color);
  }else path(points.slice(Math.max(0,f-Math.round(info.fps*1.5)),f+1),color);
  const q=points[f];
  if(q){
   ctx.beginPath();ctx.arc(q[0],q[1],9*unit,0,Math.PI*2);
   ctx.lineWidth=3.5*unit;ctx.strokeStyle='#121417';ctx.stroke();ctx.lineWidth=2*unit;ctx.strokeStyle=color;ctx.stroke();
   dot(q,color,2.7);
  }
 }
 const row=pose&&poseAt(p.pose,f);
 if(row){
  for(const off of [0,7]){
   const col=off?'#ffcf79':'#70ebf5',pts=row.slice(off,off+7);
   path([pts[2],pts[1],pts[0],...pts.slice(3)],col,1.8);
   pts.forEach(q=>q&&dot(q,col));
   const angles=bodyAngles(row,off);
   if(!B||p.zoom>1)for(const [k,i] of [['Coude',1],['Genou',4]])if(Number.isFinite(angles[k]))tag(pts[i],fmt(angles[k],0)+'°',col);
  }
 }
 const marks=state.marks.filter(m=>m.frame===f);
 if(state.scale?.frame===f)marks.push({...state.scale,type:'scale'});
 if(drawing?.slot===p.id){
  const pts=drawing.pts.slice();if(drawing.hover)pts.push(drawing.hover);
  if(pts.length)marks.push({type:drawing.type,pts,temp:true});
 }
 for(const m of marks){
  const [a,b,c]=m.pts,cc=m.type==='scale'?'#ffb45c':'#ffdc62';
  if(['vertical','shoulder'].includes(m.type))path([[a[0],0],[a[0],h]],cc,1.5,[6,4]);
  if(['horizontal','depth','elbow'].includes(m.type))path([[0,a[1]],[w,a[1]]],cc,1.5,[6,4]);
  if(m.type==='trunk')path([a,[a[0],0]],cc,1,[4,4]);
  if(b&&['depth','elbow'].includes(m.type))path([b,[b[0],a[1]]],cc);
  else if(b&&m.type==='shoulder')path([b,[a[0],b[1]]],cc);
  else if(b)path(m.pts,cc);
  m.pts.forEach(q=>dot(q,cc,3.5));
  if(!m.temp&&b)tag(b,m.type==='scale'?fmt(m.mm,1)+' mm':markText(m),cc);
 }
 const stamp=p.root.querySelector('.stamp'),phase=p.root.querySelector('.phase');
 if(!stamp)return;
 stamp.textContent=fmt(sec(p),3)+' s  ·  '+(p.f+1);
 let word=!r?'':f<r.start?'Départ':f<r.bottom?(state.lift==='deadlift'?'Au sol':'Descente'):f<r.push?'Bas':f<r.top?'Montée':r.status==='short'||r.status==='partial'?'Fin à revoir':'Fin';
 if(p!==A&&(sec(A)+offset(p)<0||sec(A)+offset(p)>p.info.pts.at(-1)))word='Hors plage';
 else if(trail&&points.length&&!points[f])word='Suivi perdu';
 phase.hidden=!word;phase.textContent=word;phase.classList.toggle('lost',word==='Suivi perdu');
}
// Only the isolated repetition can borrow the distance scale of its peers.
// Keep the physical timeline and local slope, without time or peak adjustment.
function plotScale(p){
 const own=scaleOf(p.state);
 if(own||!single||!rep(p))return own;
 const {state:s}=p,key=[s.rev,s.sensor,s.lift,p.index,rep(p).push,rep(p).top].join('/');
 const prev=p.plotReference;
 if(!dirty&&prev&&prev.key===key&&prev.points===s.points&&prev.segments===s.segments)return prev.scale;
 const scale=velocityEstimate(s,p.info,p.meta,rep(p))?.scale;
 p.plotReference={key,points:s.points,segments:s.segments,scale};
 return scale;
}
function plot(){
 const canvas=$('#plot'),dpr=window.devicePixelRatio||1,w=canvas.clientWidth,h=canvas.clientHeight;
 if(w<50||h<20)return;
 if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
  canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
 }
 const g=canvas.getContext('2d');g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,w,h);
 const [start,end]=bounds(),scales=new Map(screens().map(p=>[p,plotScale(p)]));
 const metric=[...scales.values()].every(Boolean),vel=chart==='velocity';
 const unit=(metric?vel?'m/s':'cm':'px'+(vel?'/s':'')),done=[];
 let low=0,high=0;
 const x=t=>46+(w-54)*(t-start)/(end-start);
 for(const p of screens()){
  const {state:s,info:{pts}}=p,off=offset(p);
  const factor=metric?scales.get(p)*(vel?1:100):1;
  const f0=frameAt(pts,start+off),f1=frameAt(pts,end+off);
  const base=s.points[rep(p)?.push]?.[1]??s.points.find(Boolean)?.[1]??0;
  const seq=[];
  if(s.points.length)for(let i=f0;i<=f1;i++){
   const t=pts[i]-off;
   if(t<start||t>end)continue;
   const raw=vel?speed(s.points,pts,i):s.points[i]?base-s.points[i][1]:null;
   if(!Number.isFinite(raw)){seq.push(null);continue}
   const val=raw*factor;low=Math.min(low,val);high=Math.max(high,val);
   seq.push([t,val,i]);
  }
  done.push({p,seq});
 }
 if(high-low<.0001)high=low+1;
 const y=v=>10+(h-28)*(high-v)/(high-low);
 g.font='11px Consolas,monospace';g.textAlign='right';
 for(const v of [low,(high+low)/2,high]){
  g.beginPath();g.moveTo(46,y(v));g.lineTo(w-8,y(v));g.strokeStyle='#32373e';g.stroke();
  g.fillStyle='#a1abb8';g.fillText(fmt(v,metric&&vel?2:0),39,y(v)+3);
 }
 for(let i=0;i<=5;i++){
  const t=start+(end-start)*i/5;
  g.textAlign=i===5?'right':i===0?'left':'center';g.fillStyle='#9da5b0';g.fillText(fmt(t,1)+' s',x(t),h-2);
 }
 if(!single)for(const [i,s] of A.state.segments.entries()){
  g.fillStyle=i===A.index?'#c4f76519':'#ffffff08';g.fillRect(x(timeOf(A,s.start)),6,x(timeOf(A,s.top))-x(timeOf(A,s.start)),h-21);
 }
 const read=[];
 for(const {p,seq} of done.reverse()){
  let open=false;g.beginPath();g.strokeStyle=colors[p.id];g.lineWidth=1.8;
  if(p===B)g.setLineDash([5,3]);else if(p===C)g.setLineDash([2,3]);
  for(const row of seq){
   if(!row){open=false;continue}
   if(open)g.lineTo(x(row[0]),y(row[1]));else g.moveTo(x(row[0]),y(row[1]));open=true;
  }
  g.stroke();g.setLineDash([]);
  const now=seq.find(row=>row&&row[2]===p.f);
  if(now){g.beginPath();g.arc(x(now[0]),y(now[1]),3.5,0,Math.PI*2);g.fillStyle=colors[p.id];g.fill()}
  read.unshift(`<span class="${p.id}">${p.id} ${fmt(now?.[1],metric?2:0)}${now?' '+unit:''}${metric&&!scaleOf(p.state)?'¹':''}</span>`);
 }
 g.beginPath();g.moveTo(x(sec(A)),4);g.lineTo(x(sec(A)),h-15);g.lineWidth=1.1;g.strokeStyle='#e6ebee';g.stroke();
 $('#readout').title=metric&&screens().some(p=>!scaleOf(p.state))?'¹ Échelle des autres répétitions. Temps vidéo et pente locale sans ajustement.':'';
 $('#readout').innerHTML=A.state.points.length?read.join(' · '):btn('track','Suivre la barre','', 'quiet');
}
function drawAll(){
 if(!A)return;
 if(!single&&!adding&&!drawing&&!dirty&&(tab!=='markers'||playing)&&!draft){
  let changed=false;
  for(const p of screens()){
   const i=p.state.segments.findIndex(r=>p.f>=r.start&&p.f<=r.top);
   if(i>=0&&i!==p.index){p.index=i;changed=true}
  }
  if(changed){updateHeaders();renderPanel()}
 }
 for(const p of screens())draw(p);
 const bar=$('#scrub'),[lo,hi]=bounds();
 bar.min=frameAt(A.info.pts,lo);bar.max=frameAt(A.info.pts,hi);bar.value=A.f;
 bar.style.setProperty('--pct',clamp((sec(A)-lo)/(hi-lo)*100,0,100)+'%');
 $('#clock').textContent=fmt(sec(A),3);$('#end').textContent=fmt(hi,2)+' s';
 if(!playing)setToolbar();
 if(adding)guideAdding();
 if(tab==='markers'&&$('#poseInfo'))$('#poseInfo').innerHTML=poseInfo(chosen());
 if(tab==='notes'&&$('#at')&&!bound)$('#at').textContent=fmt(sec(A),3)+' s';
 plot();
}
function coord(p,e){
 const r=p.canvas.getBoundingClientRect();
 return [clamp(Math.round((e.clientX-r.left)*p.info.w/r.width),0,p.info.w-1),clamp(Math.round((e.clientY-r.top)*p.info.h/r.height),0,p.info.h-1)];
}
function zoomAt(p,z,x,y){
 p.zoom=clamp(z,1,5);p.cx=x/p.info.w;p.cy=y/p.info.h;fit(p);draw(p);
}
const hints={
 track:['Vise le centre du manchon ou du disque.'],zoom:['Clique sur la zone à agrandir.'],
 scale:['Premier bord de la longueur connue.','Second bord, dans le plan du point suivi.'],
 angle:['Premier segment','Sommet de l’angle','Fin du second segment'],
 vertical:['Place la verticale.'],horizontal:['Place l’horizontale.'],line:['Premier point','Second point'],
 trunk:['Centre de la hanche','Centre de l’épaule'],
 depth:['Sommet du genou','Dessus de la cuisse à la hanche, même côté'],
 elbow:['Sommet de l’épaule','Dessous du coude, même côté'],
 shoulder:['Centre de la barre','Avant du deltoïde']
};
function cancelDraw(){drawing=null;$('#prompt').hidden=true;$('#screens').classList.remove('drawing');screens().forEach(draw)}
function promptDraw(){
 $('#prompt').hidden=false;$('#prompt').textContent=drawing.slot+'  ·  '+hints[drawing.type][drawing.pts.length]+'   (Échap pour annuler)';
}
function begin(type,slot=focus,extra={}){
 close();pause();cancelDraw();drawing={type,slot,pts:[],...extra};
 if(type==='track')trail=true;
 $('#screens').classList.add('drawing');promptDraw();
}
async function tap(e,p){
 if(!drawing){if(playing)pause();return}
 if(p.id!==drawing.slot)return message('Place le point sur la vidéo '+drawing.slot+'.');
 const q=coord(p,e);drawing.pts.push(q);
 if(drawing.pts.length<hints[drawing.type].length){promptDraw();draw(p);return}
 const {type,pts,mm,reset,radius,calibration}=drawing;cancelDraw();
 if(type==='zoom')return zoomAt(p,p.zoom>1?1:2.3,...q);
 if(type==='track'){
  const hadTrack=p.state.anchors.length>0;
  const anchors=(reset?[]:p.state.anchors.filter(a=>a.frame!==p.f)).concat([{frame:p.f,x:q[0],y:q[1],r:radius||21}]);
  const data=await job('track/'+p.meta.id,{sha:p.info.sha,lift:p.state.lift,anchors},'Suivi de la barre · '+p.id);
  const old=p.state.segments;
  let keep=old.length>0&&old.some(s=>s.edited||Object.keys(s.assess||{}).length||Object.keys(s.events||{}).length);
  if(old.length&&!keep)keep=!confirm(data.segments.length+' passages repérés. Remplacer les '+old.length+' découpages précédents ? Annuler conserve le découpage et applique le tracé.');
  await commit(p,s=>{
   s.points=data.points;s.anchors=anchors;s.automatic=false;
   if(calibration||reset&&hadTrack)s.scale=calibration||null;
   if(!keep)s.segments=data.segments;
  });
  for(const v of screens().filter(v=>v.state===p.state))v.index=clamp(v.index,0,Math.max(0,v.state.segments.length-1));
  p.meta.analysed=true;getItem(p.meta.id).analysed=true;
  single=false;
  updateHeaders();drawAll();renderPanel();
  return message(keep?'Tracé actualisé. Repères conservés.':data.segments.length+' passages proposés. Vérifie le découpage.');
 }
 if(type==='scale'&&dist(...pts)<12)return message('Référence trop courte. Éloigne les deux points.',true);
 if(type==='angle'&&angle(...pts)===null)return message('Les trois points doivent former deux segments.',true);
 await commit(p,s=>{
  if(type==='scale')s.scale={pts,mm,frame:p.f};
  else s.marks.push({pts,type,frame:p.f});
 });
}


const pill=(text)=>`<span class="subtitle">${esc(text)}</span>`;
const group=(h,body)=>`<section>${h?'<h3>'+h+'</h3>':''}${body}</section>`;
const spread=(a,b)=>`<div class="spread">${a}${b}</div>`;
const seg=(acts)=>`<div class="seg">${acts}</div>`;
const slotControl=()=>B?seg(screens().map(p=>btn('focus','Vidéo '+p.id,`data-slot="${p.id}"`,focus===p.id?'on':'')).join('')):'';
const timeLink=(p,f,label)=>btn('jump',label||fmt(timeOf(p,f),3)+' s',`data-slot="${p.id}" data-f="${f}"`,'quiet');
function mismatch(p,e){
 const q=sensor(p);
 return !!e&&((q?.avg>0&&Math.abs(e.avg-q.avg)>.05)||(q?.rom>0&&Math.abs(1000*e.height/q.rom-1)>.12));
}
function estimateDetails(p,estimate,profile){
 const s=p.state,r=rep(p),q=sensor(p),v=segmentMetrics(p);
 let html='';
 if(r&&s.lift==='deadlift'&&v.height){
  const before=frameAt(p.info.pts,timeOf(p,r.push)-.35);
  html+=group('Revoir le tirage',seg([timeLink(p,before,'Avant'),timeLink(p,r.push,'Décollage'),
   timeLink(p,v.peakFrame,'Pic'),timeLink(p,r.top,'Sommet')].join(''))+
   '<p>Vérifie la prise de tension avant que le disque quitte le sol. Le sommet du tracé aide à revoir le verrouillage.</p>');
 }
 if(estimate){
  const e=estimate,diff=q?.avg>0?e.avg-q.avg:null;
  const gap=q?.rom>0&&Math.abs(1000*e.height/q.rom-1)>.12;
  const warn=mismatch(p,e);
  const detail=e.central?'Sumo · Le passage de '+(e.central.lower||10)+' à 90 % de la course prend '+fmt(e.central.span,3)+' s. Les '+e.timingN+' autres montées retenues ajoutent '+fmt(e.central.margin,3)+' s pour les extrémités. Durée estimée de '+fmt(e.central.duration,3)+' s.':e.shift?'Décalage de durée de +'+fmt(e.shift,3)+' s d’après '+e.timingN+' autres montées. La moyenne sans ce décalage est de '+fmt(e.rawAvg,3)+' m/s.':'La moyenne utilise la durée vidéo sans correction.';
  const policy={outside:'Il y a moins de deux autres pics comparables à 25 % près.',mixed:'Les corrections des autres montées se contredisent.',small:'La correction est trop faible ou trop variable.'}[e.peakPolicy];
  html+=group('Estimation avec RepOne',spread('<strong>'+fmt(e.avg,3)+' m/s</strong>',pill('R'+(p.index+1)+' · '+e.n+' autres montées'))+
   (diff!==null?'<p class="'+(warn?'amber':'')+'">Écart avec RepOne · '+(diff>0?'+':'')+fmt(diff,3)+' m/s</p>':'')+
   (warn?'<div class="cell amber">'+(gap?'Les courses diffèrent de plus de 12 %. ':'')+'Revérifie la série et les deux bornes. RepOne reste la référence.</div>':'')+
   '<p>'+detail+' Les repères vidéo restent inchangés.</p>'+
   '<details><summary>Détail du calcul</summary><p>Course estimée de '+fmt(e.height*1000,0)+' mm. L’échelle vient des courses RepOne des autres répétitions. Les mesures du capteur sur cette répétition sont exclues du calcul.</p>'+
   '<p>Pic à l’échelle de la série · '+fmt(e.rawPeak,3)+' m/s. '+(e.peakPolicy==='tapered'?'Le pic est nettement plus rapide que les autres. Les images proches du pic ont plus de poids sur ±68 ms. Le pic de la 1.3 était de '+fmt(e.peak13,3)+' m/s.':e.peakPolicy==='local'?'Le pic utilise les écarts médians de '+e.peakN+' autres montées de vitesse comparable. La correction est réduite pour tenir compte du nombre de références.':e.peakN?'Le pic ajusté utilise aussi les pics de '+e.peakN+' autres montées.':'Aucun ajustement supplémentaire du pic.')+'</p>'+(e.peakPolicy==='tapered'?timeLink(p,e.peakFrame,'Revoir le pic estimé'):'')+(policy?'<p>Squat · '+policy+' Pic conservé à l’échelle de la série. En 1.2, le pic aurait été de '+fmt(e.previousPeak,3)+' m/s.</p>':'')+'</details>');
  const d=intervalCheck(s,p.info,p.meta,r,e);
  if(d)html+=group('RepOne · course et durée plus courtes',
   '<p>RepOne mesure '+fmt(q.rom,0)+' mm en '+fmt(q.duration,3)+' s. La montée vidéo complète dure '+fmt(v.up,3)+' s.</p>'+
   seg([timeLink(p,r.push,'Décollage'),timeLink(p,d.frame,'Test à '+fmt(d.ts,3)+' s'),timeLink(p,r.top,'Sommet')].join(''))+
   '<p>Si RepOne finit au sommet filmé, sa mesure commence après '+fmt(100*d.skipped,0)+' % de la course. Sur cet intervalle, la vidéo donne '+fmt(d.height*1000,0)+' mm et '+fmt(d.avg,3)+' m/s. À départ commun, elle donne '+fmt(d.earlyHeight*1000,0)+' mm.</p>'+
   '<p class="amber">'+(d.consistent?'Un début plus tardif est plausible. ':'Les bornes restent incertaines. ')+'Ce test réutilise la durée du capteur. Il ne change ni la vitesse estimée ni les repères.</p>');
 }else if(r&&q&&s.points.length){
  html+=group('Estimation avec RepOne','<p>Il faut un suivi net et deux autres montées avec des échelles cohérentes. Vérifie les repères ou calibre une distance.</p>');
 }
 const range=frameSensitivity(s,p.info,r,estimate);
 if(range)html+=`<details><summary>Sensibilité à une image</summary>
  <p>${estimate?'Estimation avec RepOne':'Moyenne vidéo'} · ${fmt(range.low,3)} à ${fmt(range.high,3)} m/s en déplaçant chaque borne d’une image dans les deux sens.</p>
  <p>Les neuf combinaisons utilisent les positions et les temps réels, à échelle et correction constantes. Cette plage ne mesure pas les erreurs de suivi, de perspective ou du capteur.</p></details>`;
 if(profile){
  html+=group('Profil personnel · autres dates',spread('<strong>'+fmt(profile.avg,3)+' m/s</strong>',pill(profile.days+' séances · '+profile.n+' rép.'))+
   '<p>Estimation pour une montée complète. '+(profile.measured?'Course mesurée avec ton échelle':'Course habituelle supposée')+' de '+fmt(profile.distance*1000,0)+' mm et décalage de '+(profile.shift>0?'+':'')+fmt(profile.shift,3)+' s. Les mesures RepOne du jour sont exclues.</p>'+
   (profile.combined?'<p>Sumo · Durée combinée à parts égales entre la montée complète corrigée et le passage de 15 à 90 % extrapolé selon les autres dates. Profil 1.3 · '+fmt(profile.avg13,3)+' m/s.</p>':'')+
   '<details><summary>Séances du même exercice</summary><p>'+p.meta.profile.dates.map(d=>esc(d)).join(' · ')+'</p><p>Une prise de tension ou une amplitude différente peut changer la vitesse réelle. Le profil se recalcule à la réouverture.</p></details>');
 }
 return html;
}
function measures(){
 const ps=screens(),p=chosen(),s=p.state,r=rep(p),m=p.meta,values=ps.map(v=>segmentMetrics(v)),sens=sensorSet(s,m);
 const estimated=ps.map(v=>velocityEstimate(v.state,v.info,v.meta,rep(v)));
 const profiles=ps.map(v=>profileEstimate(v.state,v.info,v.meta,rep(v)));
 const estimateRow=(label,key)=>row(label,(_,v,i)=>estimated[i]?fmt(estimated[i][key],3)+' m/s':'—');
 const row=(label,make)=>`<tr><td>${label}</td>${ps.map((v,i)=>`<td class="num ${v.id}">${make(values[i],v,i)}</td>`).join('')}</tr>`;
 const metric=(x,key,suffix)=>Number.isFinite(x[key])?(x.metric?fmt(x[key]*x.metric*(suffix?1:100),suffix?2:1)+(suffix?' m/s':' cm'):fmt(x[key],0)+(suffix?' px/s':' px')):'—';
 const table=`<table><thead>${row('Répétition',(_,v)=>badge(v.id)+' '+(rep(v)?'R'+(v.index+1):'Série'))}</thead><tbody>
  ${row('Durée de montée',x=>x.up?fmt(x.up)+' s':'—')}
  ${ps.some(v=>sensor(v)?.duration)?row('Durée RepOne',(_,v)=>sensor(v)?.duration?fmt(sensor(v).duration)+' s':'—'):''}
  ${row('Moy. vidéo',x=>metric(x,'avg',true))}
  ${estimated.some(Boolean)?estimateRow('Moy. estimée¹','avg'):''}
  ${profiles.some(Boolean)?row('Profil personnel²',(_,v,i)=>profiles[i]?fmt(profiles[i].avg,3)+' m/s':'—'):''}
  ${row('Moy. RepOne',(_,v)=>sensor(v)?.avg!=null?fmt(sensor(v).avg)+' m/s':'—')}
  ${row('Pic vidéo',x=>metric(x,'peak',true))}
  ${estimated.some(Boolean)?estimateRow('Pic estimé¹','peak'):''}
  ${ps.some(v=>sensor(v)?.peak)?row('Pic RepOne',(_,v)=>sensor(v)?.peak?fmt(sensor(v).peak)+' m/s':'—'):''}
  ${row('Course verticale',x=>metric(x,'height'))}
  ${row('Écart horizontal',x=>metric(x,'rangeX'))}
  ${row('Milieu · 30 à 70 %',x=>Number.isFinite(x.mid)?fmt(x.mid)+' s':'—')}
  ${ps.some(v=>v.state.lift==='bench')?row('Bas → poussée',(x,v)=>v.state.lift==='bench'&&x.up?fmt(x.pause)+' s':'—'):''}
 </tbody></table>`;
 const stateText=!s.points.length?'Choisis le centre de la barre sur une image nette. L’outil cherchera les répétitions.':
  !r?'Aucun passage sélectionné. Ajoute une répétition depuis Repères.':
  !segmentMetrics(p).avg?'Montée incomplètement suivie ou repères inversés. Corrige le suivi.':
  segmentMetrics(p).weak?'Suivi fragile sur cette montée. Vérifie le point image par image.':
  'Montée du point suivi, vue en 2D. Δ horizontal = largeur totale du tracé.';
 const check=ps.filter((v,i)=>mismatch(v,estimated[i])).map(v=>v.id+' · R'+(v.index+1));
 let html=group('',spread('<h3>Phase concentrique</h3>',slotControl())+
 (check.length?'<div class="cell amber">Écart à vérifier · '+check.join(' et ')+'</div>':'')+(ps.some(rep)?table:'')+
 `${estimated.some(Boolean)?'<p>¹ Avec les autres répétitions de la série RepOne. Sur la courbe, seule l’échelle de distance change.</p>':''}${profiles.some(Boolean)?'<p>² D’après les autres dates du même exercice.</p>':''}<p>${stateText}</p>`+
 (r&&['short','partial'].includes(r.status)?'<p class="amber">Course partielle ou courte. Les chiffres décrivent uniquement ce passage.</p>':'')+
 (ps.some(v=>rep(v)&&!v.state.scale)?'<p>Calibre une distance pour mesurer directement la vidéo en m/s.</p>':'')+
 `<div class="line">${btn('track',icon('trail')+(s.points.length?'Ajuster le suivi':'Suivre la barre'),'',s.points.length?'':'primary')}${btn('calibrate',s.scale?'Échelle ✓':'Calibrer')}</div>`);
 if(running.has(s))html=group('Détection en cours','<p>Tu peux lire la vidéo entière pendant la recherche du disque et des montées.</p>')+html;
 else if(!s.points.length)html=group('Démarrage rapide',btn('circle',icon('zoom')+' Détecter le disque','','primary')+'<p>Choisis une image où le disque est entièrement visible. Confirme son contour pour proposer une échelle et suivre le centre.</p>')+html;
 else if(s.scale&&sensor(p)?.avg&&segmentMetrics(p).avg){
  const x=segmentMetrics(p),ratio=x.avg*x.metric/sensor(p).avg;
  if(Math.abs(1-ratio)>.15)html+=group('Écart entre les sources',`<p class="amber">Vidéo ${ratio>1?'+':''}${fmt((ratio-1)*100,0)} % par rapport à RepOne. Vérifie la série, le plan de l’échelle et les instants de départ et de fin. Le capteur reste la référence de cette série.</p>`);
 }
 const explanation=estimateDetails(p,estimated[ps.indexOf(p)],profiles[ps.indexOf(p)]);
 if(sens||!m.sensors.length||m.lift!==s.lift)html+=explanation;
 if(s.automatic)html+=group('Suivi automatique','<p>Vérifie que le point reste au centre du disque sur toutes les répétitions. Corrige le suivi si nécessaire.</p>');
 let body='';
 if(sensor(p)?.duration&&r&&Math.abs(segmentMetrics(p).up-sensor(p).duration)>.2)html+=`<div class="cell"><p class="amber">Écart de durée · ${fmt(Math.abs(segmentMetrics(p).up-sensor(p).duration))} s</p><p>La vidéo suit un point du disque ou du manchon. Vérifie les bornes de montée dans Repères. Le capteur peut retenir un autre intervalle.</p></div>`;
 if(m.sensors.length&&m.lift===s.lift){
  body=`<select id="sensor" aria-label="Série RepOne">${opt('none',m.sensors.length>1?'Choisir parmi '+m.sensors.length+' séries':'Dissocier la série',!sens)}
   ${m.sensors.map(candidate=>opt(candidate.id,'Série '+candidate.number+(m.sensors.some(c=>c!==candidate&&c.number===candidate.number)?' · '+candidate.time.slice(11,22):'')+'  ·  '+candidate.values.map(t=>fmt(t.avg)).join(' / ')+' m/s',candidate===sens)).join('')}</select>`;
  if(sens){
   const current=sensor(p),avgs=sens.values.map(q=>q.avg).filter(n=>n>0);
   body+=`<table><thead><tr><th>Rép.</th><th>Moy.</th><th>Pic</th><th>Course</th></tr></thead><tbody>${sens.values.map(q=>`<tr class="${q===current?'selected':''}"><td>R${q.rep}</td><td>${fmt(q.avg)}</td><td>${fmt(q.peak)}</td><td>${fmt(q.rom,0)} mm</td></tr>`).join('')}</tbody></table>
   <p>Vitesses en m/s · ${s.sensor?'Série choisie':'Correspondance unique'}${avgs.length>1&&avgs.length===sens.values.length?' · Perte du meilleur au dernier effort '+fmt(100*(1-avgs.at(-1)/Math.max(...avgs)),1)+' %':''}.</p>`;
   if(!current)body+='<p class="amber">Aucune vitesse attribuée à ce passage. Vérifie le nombre et l’ordre des répétitions.</p>';
  }else body+='<p>Choisis la série filmée pour associer ses mesures.</p>';
 }else if(concealed(m))body='<p>Les mesures resteront masquées jusqu’au choix de la série.</p>';
 else body=`<p>Pas de série identique trouvée pour cette date, cet exercice, cette charge et ce nombre de répétitions.</p>`;
 if(m.sensorWeek==='CSV local')body+='<p>Export RepOne importé sur ce PC.</p>';
 else if(m.sensors.length&&m.sensorWeek&&m.sensorWeek!==m.week)body+='<p>Export cumulatif de '+esc(m.sensorWeek)+'.</p>';
 if(!sens&&m.sensors.length&&m.lift===s.lift)html=group('Choisir la série RepOne · '+p.id,body)+html+explanation;
 else html+=group('RepOne · '+p.id,body);
 if(s.segments.length){
  const derived=s.segments.map(a=>velocityEstimate(s,p.info,m,a)),show=derived.some(Boolean);
  const errors=derived.flatMap((e,i)=>{
   const q=sensorRep(s,m,s.segments[i]);
   return e&&q?.avg>0?[{i,err:Math.abs(e.avg-q.avg)}]:[];
  });
  const worst=errors.slice().sort((a,b)=>b.err-a.err)[0];
  const agreement=errors.length?`<div class="cell"><strong>Écart absolu moyen · ${fmt(errors.reduce((a,e)=>a+e.err,0)/errors.length,3)} m/s</strong>
   <p>${errors.length} sur ${s.segments.filter(kept).length} montées comparées à RepOne.</p>
   ${spread('Écart maximal',btn('rep','R'+(worst.i+1)+' · '+fmt(worst.err,3)+' m/s',`data-i="${worst.i}" data-slot="${p.id}"`,'quiet'))}</div>`:'';
  html+=group('Toutes les montées · '+p.id,`<table><thead><tr><th>Rép.</th><th>Durée</th><th>Vidéo</th>${show?'<th>Est.¹</th>':''}<th>RepOne</th></tr></thead><tbody>${s.segments.map((a,i)=>{
   const v=summary(s,p.info,a),q=sensorRep(s,m,a);
   return `<tr class="${i===p.index?'selected':''}"><td>${btn('rep','R'+(i+1)+(['short','partial'].includes(a.status)?' ?':''),`data-i="${i}" data-slot="${p.id}"`,'quiet')}</td><td>${fmt(v.up)} s</td><td>${metric(v,'avg',true)}</td>${show?'<td>'+fmt(derived[i]?.avg,3)+'</td>':''}<td>${q?fmt(q.avg)+(show?'':' m/s'):'—'}</td></tr>`;
  }).join('')}</tbody></table>${show?'<p>¹ Estimation avec les autres répétitions et moyenne RepOne en m/s.</p>':''}${agreement}`);
 }
 return (concealed(m)?studies.strip(m):'')+html+source(p);
}
function source(p){
 const m=p.meta;
 return group('Vidéo source',`<p style="overflow-wrap:anywhere">${esc(m.file)}</p><p>${p.info.w} × ${p.info.h} · ${p.info.frames} images · ${fmt(p.info.fps)} i/s</p>${m.dateWarning?'<p class="amber">Date du nom incohérente avec la semaine. Vérification nécessaire.</p>':''}${btn('metadata','Décrire la série')}`);
}
function poseInfo(p){
 const row=poseAt(p.pose,p.f);
 if(!pose||!row)return '<p>'+(pose?'Articulations non détectées à cet instant. Utilise les angles manuels.':'Active la posture pour estimer les angles visibles.')+'</p>';
 const l=bodyAngles(row),r=bodyAngles(row,7);
 const show=v=>v===null?'—':fmt(v,0)+'°';
 return `<table><thead><tr><th>Estimation 2D</th><th class="blue">Gauche</th><th class="amber">Droite</th></tr></thead><tbody>${Object.keys(l).map(k=>`<tr><td>${k}${k==='Tronc'?' / verticale':''}</td><td>${show(l[k])}</td><td>${show(r[k])}</td></tr>`).join('')}</tbody></table>`;
}
function markers(){
 const p=chosen(),r=rep(p),s=p.state;
 const tr=(k)=>`<tr><td>${labels[k]}</td><td>${timeLink(p,r[k])}</td><td>${btn('setphase','Placer ici',`data-key="${k}"`)}</td></tr>`;
 return group('',spread('<h3>Découpage '+(r?'· R'+(p.index+1):'')+'</h3>',slotControl())+
 (r?`<select id="status" aria-label="Statut du passage">${Object.entries(statuses).map(([k,v])=>opt(k,v,k===r.status)).join('')}</select>
 <table>${phases.map(tr).join('')}</table><p>Les temps sont proposés d’après le tracé. Positionne la vidéo, puis choisis « Placer ici » pour les corriger.</p>`:'<p>Repère la barre ou définis les phases manuellement.</p>')+
 `<div class="line">${btn('newrep','+ Répétition',`data-slot="${p.id}"`)}${btn('track','Suivre la barre')}</div>`)+
 group('Revoir la série',`<div class="line">${btn('rescan','Chercher les montées',`data-slot="${p.id}"`)}${r?btn('removeRep','Retirer R'+(p.index+1),`data-slot="${p.id}"`,'quiet'):''}</div><p>Lecture entière avec V. Pour ajouter une répétition, appuie sur R puis place le curseur au début de la montée.</p>`)+
 group('Position du corps',`<div id="poseInfo">${poseInfo(p)}</div>${btn('detect','Analyser '+(r?'cette répétition':'les 4 s autour de l’image'))}<p>Angles projetés. Les disques, vêtements et montants peuvent masquer ou déplacer les articulations estimées.</p>`)+
 group('Tracés sur image',`<div class="line">${btn('draw','+ Tracer')}${btn('calibrate','Échelle')}</div>`+
 s.marks.map((m,i)=>spread(timeLink(p,m.frame),`<span>${markText(m)}</span>`+btn('erase',icon('close'),`data-i="${i}" title="Retirer ce tracé"`,'icon'))).join(''))+source(p);
}
const events={
 squat:{squat:'Squat',rack:'Rack'},
 bench:{start:'Start',still:'Arrêt observé',press:'Press',rack:'Rack'},
 deadlift:{locked:'Position tenue',down:'Down'}
};
function eventRows(p,r){
 const times=r.events||{};
 const interval=(a,b)=>Number.isInteger(times[a])&&Number.isInteger(times[b])?timeOf(p,times[b])-timeOf(p,times[a]):null;
 const stop=interval('still','press');
 return `<details id="signals"><summary>Commandes et immobilité</summary>
 <p>Active le son de A pour retrouver les commandes. Place chaque repère sur son image. Laisse les commandes absentes sans horodatage.</p>
 <table>${Object.entries(events[p.state.lift]).map(([key,name])=>`<tr><td>${name}</td><td>${times[key]!=null?timeLink(p,times[key]):'—'}</td><td>${btn('event',times[key]===p.f?'Effacer':'Placer ici',`data-key="${key}"`)}</td></tr>`).join('')}</table>
 ${stop==null?'':`<p class="lime">Arrêt observé → Press · ${fmt(stop,3)} s</p>`}</details>`;
}
function ipf(){
 const p=chosen(),s=p.state,r=rep(p),items=criteria[s.lift],marks=r?.assess||{};
 const flags=Object.values(marks).map(a=>a.value);
 const title=flags.includes('risk')?'Point à revoir':flags.length&&flags.filter(v=>v==='visible').length===items.length?'Critères cochés par toi':'Examen incomplet';
 const t=s.lift==='bench'?'elbow':s.lift==='squat'?'depth':'shoulder';
 return group('',spread('<h3>Grille IPF'+(r?' · R'+(p.index+1):'')+'</h3>',slotControl())+
  `<p>Observation personnelle, sans décision arbitrale. Si un côté ou une commande manque, choisis « Masqué » ou « Incertain ».</p>${!p.meta.competition?'<p class="amber">Variante ou mouvement à préciser. Vérifie la pertinence de ces critères.</p>':''}`+
  (!r?btn('newrep','Définir une répétition',`data-slot="${p.id}"`):!items.length?btn('metadata','Choisir le mouvement'):
  `<div class="cell">${spread('<strong>'+title+'</strong>',pill(flags.length+' / '+items.length))}
  ${s.lift==='bench'?'<p>Bas → montée '+fmt(segmentMetrics(p).pause,3)+' s. Vérifie séparément le contact, l’immobilité et le signal.</p>':''}
  <p>${s.lift==='squat'?'Hanche et genou du même côté. Un niveau égal ne suffit pas.':s.lift==='bench'?'Mesure chaque côté séparément si visible.':'Utilise une vue de profil à la fin du tirage.'}</p></div>
  ${btn('tool',t==='depth'?'Tracer genou → hanche':t==='elbow'?'Tracer épaule → coude':'Tracer barre → deltoïde',`data-type="${t}"`)}
  ${eventRows(p,r)}
  ${items.map(([phase,name,detail],i)=>{
   const key=s.lift+i,v=marks[key];
   return `<div class="criterion">${spread('<strong>'+name+'</strong>',timeLink(p,v?.frame??r[phase]))}
   <p>${detail}</p>${seg(Object.entries(votes).map(([code,label])=>btn('vote',label,`data-key="${key}" data-value="${code}" aria-pressed="${v?.value===code}"`,code+(v?.value===code?' on':''))).join(''))}</div>`;
  }).join('')}<p>Chaque réponse mémorise l’image affichée. Reclique pour l’effacer. La grille couvre les principaux points techniques.</p>
  <a target="_blank" rel="noopener noreferrer" href="${rulebook}#page=${rulePage[s.lift]}">Règlement IPF · mars 2026, v3 ↗</a>`));
}
function noteContext(n){
 return [n.date,n.exercise||names[n.lift],n.weight?n.weight+' '+(n.unit||''):'',n.rpe!=null?'RPE '+n.rpe:'',
  n.avg!=null?'RepOne '+fmt(n.avg)+' m/s (série '+n.number+')':'',...(n.angles||[]).map(a=>fmt(a,1)+'°')].filter(Boolean).join(' · ');
}
function noteBox(n,lookup=false){
 return `<div class="cell stack">${spread('<strong>'+esc(n.kind)+'</strong>',btn('revisit',(n.rep?'R'+n.rep+' · ':'')+fmt(n.time,3)+' s',`data-id="${n.id}"`,'quiet'))}
 ${lookup?pill(n.source.split('/').at(-1)):''}${pill(noteContext(n))}<div class="note">${esc(n.text)}</div>
 ${lookup&&A&&n.sha!==A.info.sha&&getItem(n.video)?btn('revisit','Comparer dans B',`data-id="${n.id}" data-slot="B"`,'quiet'):''}</div>`;
}
const ownNotes=p=>book.filter(n=>n.sha===p.info.sha);
const kinds=['Observation','Sensation','Hypothèse','Question au coach','Commentaire'];
function notesPanel(){
 const rows=ownNotes(A);
 const linked=book.filter(n=>n.sha!==A.info.sha&&n.lift===A.state.lift&&(!n.exercise||!A.meta.exercise||n.exercise===A.meta.exercise));
 return group('Annoter la vidéo A',`<select id="noteKind" aria-label="Type de note">${kinds.map(k=>opt(k,k,k===kind)).join('')}</select>
 <textarea id="noteText" maxlength="4000" placeholder="Ce que tu vois, ce que tu as senti ou ce que tu veux vérifier…" aria-label="Nouvelle note">${esc(draft)}</textarea>
 ${spread(`<span id="at" class="subtitle">${fmt(bound?.time??sec(A),3)} s</span>`,btn('saveNote','Enregistrer la note','','primary'))}
 <p>La première frappe fixe l’image. Les notes restent sur ce PC. Aucune question n’est envoyée.</p>`)+
 (A.meta.fact?group('Revue du projet',`<p>${esc(A.meta.fact)}</p>`):'')+
 group('Notes de la série · '+rows.length,rows.map(n=>noteBox(n)).join('')||'<p>Les notes horodatées apparaîtront ici et dans le carnet.</p>')+
 (linked.length?group('Même mouvement · autres séries',linked.slice(0,6).map(n=>noteBox(n,true)).join('')+btn('book','Tout le carnet')):'');
}
function renderPanel(){
 const showSignals=$('#signals')?.open;
 $$('[data-tab]').forEach(b=>b.classList.toggle('on',b.dataset.tab===tab));
 if(!A){panel.innerHTML=group('Première série','<p>Ajoute une vidéo et indique le mouvement pour détecter les montées. Tu pourras isoler les répétitions, les comparer et garder des notes sur chaque image.</p>');return}
 const pos=panel.scrollTop;
 panel.innerHTML=({measures,ipf,markers,notes:notesPanel})[tab]();panel.scrollTop=pos;
 if(showSignals&&$('#signals'))$('#signals').open=true;
}
function switchTab(v){tab=v;renderPanel();panel.scrollTop=0;drawAll()}


function library(slot='A'){
 liftFilter=slot!=='A'?A.state.lift:'';videoFilter='';pendingSensor=false;
 openModal(slot!=='A'?'Comparer avec la vidéo '+slot:'Bibliothèque',
 `<div class="stack"><div class="line">
 ${btn('import',icon('plus')+' Ajouter une vidéo','','primary')}
 ${personal?'':btn('demo','Essayer la simulation')}
 ${btn('refresh',icon('refresh')+' Actualiser',`data-slot="${slot}"`)}
 </div><input type="file" id="files" accept="video/mp4,video/quicktime,video/webm,.m4v,.mkv,.mov" hidden>
 <p>${personal?'Dépose tes fichiers dans A_DEPOSER_ICI ou choisis une vidéo à y copier. Les vidéos classées restent à leur emplacement.':'Une copie de la vidéo est conservée dans ta bibliothèque locale.'}</p>
 <input type="search" id="search" aria-label="Rechercher une vidéo" placeholder="Rechercher une charge, une date, une variante…" autocomplete="off">
 <div id="filter" class="line" data-slot="${slot}"></div>
 <div class="list" id="list"></div></div>`);filterVideos(slot);
}
const needsSensor=m=>m.sensors.length>1&&!m.paired;
function filterVideos(slot){
 const matchLift=m=>!liftFilter||(liftFilter==='ready'?m.suggested||m.analysed:m.lift===liftFilter);
 const remaining=all.filter(m=>matchLift(m)&&needsSensor(m)).length;
 $('#filter').innerHTML=seg([['','Tous'],['squat','Squat'],['bench','Bench'],['deadlift','Deadlift'],['ready','Tracés']].map(([k,l])=>btn('filter',l,`data-lift="${k}" data-slot="${slot}"`,k===liftFilter?'on':'')).join(''))+
  (remaining||pendingSensor?btn('pendingSensor','RepOne à choisir · '+remaining,`aria-pressed="${pendingSensor}" data-slot="${slot}"`,pendingSensor?'on':'quiet'):'');
 const opts=slot!=='A'?comparisonSuggestions(all,A.meta):[];
 const ids=opts.map(m=>m.id), order=slot!=='A'?[A.meta,...opts,...all.filter(m=>!ids.includes(m.id)&&m.id!==A.meta.id)]:all;
 const rows=order.filter(m=>matchLift(m)&&(!pendingSensor||needsSensor(m))&&
 videoFilter.toLowerCase().split(' ').every(t=>[m.week,m.file,weight(m),m.exercise,dated(m),names[m.lift]].join(' ').toLowerCase().includes(t)));
 $('#list').innerHTML=rows.map(m=>{
  const flag=slot!=='A'&&m.id===A.meta.id?'Même série':ids.includes(m.id)?'Comparable':m.suggested||m.analysed?'Tracé':m.ready?'Prête':'';
  return btn('open',`<span><strong>${esc(liftLabel(m))} · ${esc(setLabel(m))}</strong><small>${esc(dated(m))}${m.rpe?' · RPE '+esc(m.rpe):''}${m.week?' · '+esc(m.week):''}${needsSensor(m)?' · '+m.sensors.length+' choix RepOne':m.sensors.length>1?' · RepOne associé':''}</small></span><span class="${flag?'lime':''}">${flag} ›</span>`,`data-id="${m.id}" data-slot="${slot}" title="${esc(m.file)}"`,'row');
 }).join('')||'<p>Aucune vidéo pour cette recherche.</p>';
}
function openBook(){
 openModal('Carnet technique',`<div class="stack"><input type="search" id="bookSearch" placeholder="Rechercher un mouvement, une note ou une date" aria-label="Rechercher dans le carnet">
 <div class="list" id="bookList"></div><p>Notes privées stockées dans des fichiers Markdown sur ce PC.</p></div>`);
 bookFilter='';filterBook();
}
function filterBook(){
 const norm=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replaceAll(',','.');
 const terms=norm(bookFilter.trim()).split(/\s+/);
 const rows=book.filter(n=>{
  const haystack=norm([n.date,n.week,n.source,n.lift,n.kind,n.text,noteContext(n)].join(' '));
  return terms.every(t=>haystack.includes(t));
 });
 $('#bookList').innerHTML=rows.map(n=>noteBox(n,true)).join('')||'<p>Aucune note ici pour le moment.</p>';
}
function changeMeta(){
 const p=chosen(),m=p.meta;
 openModal('Décrire la série '+p.id,`<div class="stack">
 <label>Mouvement<select id="lift">${Object.entries(names).map(([k,v])=>opt(k,v,k===p.state.lift)).join('')}</select></label>
 <label>Variante ou exercice<input id="exercise" maxlength="80" value="${esc(m.exercise===m.file.slice(0,m.file.lastIndexOf('.'))?'':m.exercise)}" placeholder="Ex. low bar squat"></label>
 <label>Date de la séance<input type="date" id="date" value="${esc(m.date||'')}"></label>
 <div class="line"><label>Charge<input type="number" min="0" id="load" step="any" value="${m.weight||''}"></label>
 <label>Unité<select id="unit">${opt('kg','kg',m.unit==='kg'||!m.weight)}${opt('lb','lb',m.weight&&m.unit==='lb')}</select></label>
 <label>Rép.<input type="number" min="1" max="80" id="qty" value="${m.reps||''}"></label>
 <label>RPE<input type="number" min="0" max="10" id="effort" step=".5" value="${m.rpe||''}"></label></div>
 <p>Ces indications restent dans l’atelier. Elles ne renomment pas l’original. Une modification des critères d’association peut dissocier RepOne.</p>
 ${btn('saveMeta','Enregistrer','','primary')}</div>`);
}
const toolNames={angle:'Angle · 3 points',trunk:'Tronc / verticale',line:'Segment',vertical:'Verticale',horizontal:'Horizontale',depth:'Profondeur squat',elbow:'Coude au bench',shoulder:'Épaule au deadlift'};
function drawModal(){
 openModal('Tracer sur l’image '+focus,`<div class="stack">${slotControl()}<div class="choice">${Object.entries(toolNames).map(([type,label])=>btn('tool',label,`data-type="${type}"`)).join('')}</div>
 <p>Utilise le zoom pour placer chaque point. Les tracés restent sur l’image choisie et se retrouvent dans Repères.</p>${btn('calibrate','Calibrer une distance')}</div>`);
}
let circles=[],circleIndex=0;
async function detectPlate(){
 const p=chosen();pause();close();
 circles=await api('plates/'+p.meta.id,{frame:p.f});circleIndex=0;
 if(!circles.length){trackModal();return message('Aucun contour complet trouvé. Choisis un point à la main ou change d’image.')}
 openModal('Vérifier le disque · '+p.id,`<div class="stack">
  <canvas id="circlePreview" width="${p.info.w}" height="${p.info.h}" style="width:100%;height:35vh;object-fit:contain;background:#090b0d"></canvas>
  <div class="line">${circles.map((v,i)=>btn('candidate','Cercle '+(i+1),`data-i="${i}"`)).join('')}</div>
  <p>Vérifie le contour extérieur et le centre. Si le cercle est déformé par la perspective ou décalé, utilise le placement manuel.</p>
  <label>Diamètre réel du disque en mm<input type="number" min="10" max="5000" id="diameter" value="450"></label>
  ${btn('acceptCircle','Confirmer le diamètre et suivre le centre','','primary')}
  <div class="line">${btn('onlyCircle','Suivre sans étalonner')}${btn('track','Placer à la main')}</div>
  ${p.state.points.length?'<p>Le suivi sera recalculé avec le nouveau point. Les repères corrigés seront conservés.</p>':''}</div>`);
 previewCircle();
}
function previewCircle(){
 const {x,y,radius}=circles[circleIndex],p=chosen(),c=$('#circlePreview'),ctx=c.getContext('2d');
 ctx.drawImage(p.video,0,0);ctx.strokeStyle=colors[p.id];ctx.lineWidth=5;
 ctx.beginPath();ctx.arc(x,y,radius,0,2*Math.PI);ctx.stroke();
 ctx.beginPath();ctx.moveTo(x-22,y);ctx.lineTo(x+22,y);ctx.moveTo(x,y-22);ctx.lineTo(x,y+22);ctx.stroke();
 $('[data-act="candidate"]').forEach((b,i)=>b.classList.toggle('on',i===circleIndex));
}
async function useCircle(withScale){
 const {x,y,radius}=circles[circleIndex],p=chosen(),r=p.canvas.getBoundingClientRect(),mm=+$('#diameter').value;
 if(withScale&&(mm<10||mm>5000))return message('Vérifie le diamètre.',true);
 const calibration=withScale?{pts:[[x,y-radius],[x,y+radius]],mm,frame:p.f}:null;
 begin('track',p.id,{radius:clamp(Math.round(radius*.29),15,46),reset:true,calibration});
 await tap({clientX:r.x+x*r.width/p.info.w,clientY:r.y+y*r.height/p.info.h},p);
}
function trackModal(){
 const p=chosen();
 openModal('Suivre la barre · '+p.id,`<div class="stack">
 <p>Arrête la vidéo sur une image nette. Clique ensuite au centre du bout du manchon ou du moyeu du disque le plus proche. Choisis un détail contrasté qui reste dans le cadre.</p>
 ${btn('circle',icon('zoom')+' Détecter le disque sur cette image')}
 <label>Taille du détail<select id="radius"><option value="21">Manchon · moyen</option><option value="15">Petit détail</option><option value="35">Moyeu du disque</option><option value="50">Grand détail</option></select></label>
 ${p.state.anchors.length?`<p>Pour corriger une dérive, place le même point physique sur une autre image. Les ${p.state.anchors.length} repères existants seront conservés.</p>${btn('anchor','Ajouter ou corriger un point','','primary')}`:''}
 ${btn('anchor',p.state.anchors.length?'Repartir avec un autre point':'Placer le point','data-reset="1"',p.state.anchors.length?'':'primary')}
 <p>Le tracé s’arrête en cas de perte prolongée. Vérifie les portions avant et après une correction. Les phases déjà corrigées manuellement sont conservées.</p></div>`);
}
function calibration(){
 const s=chosen().state;
 openModal('Étalonner la vidéo '+focus,`<div class="stack">
 <p>Utilise un objet de longueur connue dans le plan du point suivi, caméra fixe et de niveau. Pour un disque, vérifie le diamètre réel, puis clique sur ses bords haut et bas.</p>
 <label>Longueur en millimètres<input id="mm" type="number" min="10" max="5000" value="${s.scale?.mm??450}"></label>
 <p>La perspective, le déplacement du téléphone et un montage au ralenti faussent la vitesse. Le bout du manchon peut être plus proche de la caméra que le disque.</p>
 ${btn('scale','Placer les deux extrémités','','primary')}
 ${s.scale?btn('unscale','Retirer l’échelle et revenir aux pixels'):''}</div>`);
}
function syncModal(){
 openModal('Alignement des vidéos',`<div class="stack"><p>Choisis le même instant du geste. La durée de chaque montée reste visible.</p>
 <div class="choice">${Object.entries({...labels,peak:'Pic de vitesse'}).map(([key,label])=>btn('align',label,`data-key="${key}"`,key===sync?'on':'')).join('')}</div>
 <p>La vidéo A reste fixe pendant un ajustement manuel.</p>
 ${screens().slice(1).map(p=>`<div class="cell stack"><strong id="shift${p.id}">Décalage de ${p.id} · ${fmt(offset(p),3)} s</strong>
 <div class="line">${[-10,-1,1,10].map(i=>btn('shift',(i>0?'+':'')+i+' img',`data-slot="${p.id}" data-i="${i}"`)).join('')}</div></div>`).join('')}
 ${btn('close','Terminé','','primary')}</div>`);
}
function help(){
 openModal('Prise en main · 2.1.0',`<div class="stack">
 ${group('1 · Ouvrir une série','<p>Choisis une vidéo dans la bibliothèque. Avec un téléphone fixe, préfère une vue latérale de niveau, assez loin pour dégager la barre et les articulations. Filme l’effort en temps réel. Évite les montages.</p>')}
 ${group('2 · Suivre puis contrôler','<p>La détection démarre automatiquement pour les trois mouvements. La vidéo entière reste accessible avec V. R permet de retrouver une montée absente. Dans Mesures, Suivre la barre permet de placer le point manuellement. Vérifie la descente en orange et la montée en couleur. Utilise Repères pour corriger les phases ou tracer un angle. Calibre chaque vidéo séparément avant de comparer en m/s.</p>')}
 ${group('3 · Vérifier les vitesses','<p>Dans Bibliothèque, le filtre RepOne à choisir réunit les séries ambiguës. Dans Mesures, sélectionne la série RepOne filmée. La moyenne et le pic estimés utilisent les autres répétitions. Au deadlift, revois le décollage et le sommet. Un décalage stable entre vidéo et capteur peut ajuster la moyenne. Le pic reste lié à la vitesse locale du tracé.</p>')}
 ${group('4 · Comparer et annoter','<p>Comparer ouvre B, puis + Vue C permet d’aligner trois séries ou trois répétitions. Pour le coach, sélectionne deux passages dans Exporter. Aligne-les avec le bouton de liaison. La grille IPF mémorise tes observations. Notes rattache un commentaire à l’image de A.</p>')}
 ${group('Passages · Revoir la montée à hauteur égale','<p>Ouvre Passages sur une série avec deux montées suivies. Clique sur un quart de la montée et déplace le curseur de hauteur. Durée compare les temps. Part du temps distingue un changement de rythme local d’une montée globalement plus lente. Garde une note à l’image choisie ou exporte une fiche PNG sans vidéo ni nom.</p>')}
 ${group('5 · Valider la précision','<p>Validation masque les vitesses des futures séances. Dans Mesures, vérifie la charge, les montées et la calibration. Fige ta prévision. Choisis ensuite la série RepOne par son numéro. Le bilan distingue la prévision et les calculs qui utilisent les autres répétitions de la série. L’import CSV et les sauvegardes privées se trouvent dans Validation.</p>')}
 ${group('Commandes','<p><kbd>Espace</kbd> Lecture · <kbd>←</kbd> <kbd>→</kbd> Une image · <kbd>Maj</kbd> + flèche Dix images · <kbd>B</kbd> Boucle · <kbd>N</kbd> Note · <kbd>Échap</kbd> Annuler le tracé</p><p>Double-clic pour zoomer. Maj + molette pour ajuster. Clique sur la courbe pour revoir un instant.</p>')}
 <div class="group">
 <strong>Licence et gratuité</strong>
 <p>© 2026 pierremarcgervais-gif · GPL-3.0-only · Sans garantie dans les limites prévues par la loi. Tu peux modifier et redistribuer ce logiciel selon la GPL. Les versions officielles resteront gratuites, avec leur code source.</p>
 <p><a href="/license" target="_blank" rel="noopener">Licence complète</a> · <a href="/engagement" target="_blank" rel="noopener">Engagement de gratuité</a> · <a href="/tiers" target="_blank" rel="noopener">Composants tiers</a> · <a href="https://github.com/pierremarcgervais-gif/atelier-video-m1-powerlifting/releases/tag/v2.1.0" target="_blank" rel="noopener noreferrer">Sources sur GitHub</a></p>
 </div>
 <p>Le suivi 2D et la posture sont des estimations. Une vue masquée ne permet pas de valider une répétition. Aucune donnée n’est publiée par l’atelier.</p></div>`);
}
async function detect(){
 if(!canPose)throw Error('Modèle local manquant. Relance l’installation.');
 const p=chosen(),r=rep(p),{info}=p,pts=info.pts,id=++requestId;
 pause();close();progress('Estimation de la posture',0);
 let detector,v;
 try{
  const {FilesetResolver,PoseLandmarker}=await import('/vision/vision_bundle.mjs');
  const engine=await FilesetResolver.forVisionTasks('/vision');
  detector=await PoseLandmarker.createFromOptions(engine,{baseOptions:{modelAssetPath:'/vision/pose.task',delegate:'CPU'},runningMode:'VIDEO',minPoseDetectionConfidence:.45});
  v=document.createElement('video');v.muted=true;v.preload='auto';
  await new Promise((resolve,reject)=>{v.onloadeddata=resolve;v.onerror=()=>reject(Error('Lecture impossible.'));v.src=p.video.src});
  const first=r?frameAt(pts,pts[r.start]-.3):frameAt(pts,sec(p)-2),last=r?frameAt(pts,pts[r.top]+.5):frameAt(pts,sec(p)+2);
  const step=Math.max(1,Math.round(info.fps/15)),rows={};
  for(let i=first;i<=last;i+=step){
   if(id!==requestId)return;
   await new Promise((resolve,reject)=>{v.onseeked=resolve;v.onerror=()=>reject(Error('Image inaccessible.'));v.currentTime=seekTime(pts,i)});
   const row=detector.detectForVideo(v,pts[i]*1000).landmarks[0];
   if(row){
    const mapped=[11,13,15,23,25,27,31,12,14,16,24,26,28,32].map(j=>{
     const a=row[j],score=Math.min(1,a.visibility??0,a.presence??1);
     return score>=.65&&a.x>=0&&a.x<=1&&a.y>=0&&a.y<=1?[a.x*info.w,a.y*info.h,score]:null;
    });
    if(mapped.some(Boolean))rows[i]=mapped;
   }
   progress('Estimation locale de la posture',Math.round(100*(i-first)/Math.max(1,last-first)));
  }
  if(!Object.keys(rows).length)throw Error('Aucune articulation fiable. Utilise les repères manuels.');
  if(id!==requestId)return;
  const data=await job('pose/'+p.meta.id,{first,last,step,rows,sha:info.sha},'Conservation des repères');
  for(const v of screens())if(v.meta.id===p.meta.id)v.pose=data;
  pose=true;switchTab('markers');drawAll();
 }finally{
  detector?.close();if(v){v.removeAttribute('src');v.load()}
  if(id===requestId)$('#busy').hidden=true;
 }
}


function coachOptions(){
 const ready=screens().filter(p=>rep(p)&&kept(rep(p)));
 const choices=ready.flatMap((a,i)=>ready.slice(i+1).filter(b=>a.info.sha!==b.info.sha||a.index!==b.index).map(b=>
  opt(a.id+b.id,[a,b].map(v=>v.id+' · '+weight(v.meta)+' · R'+(v.index+1)).join('  /  '))));
 if(!choices.length)return '<p>Pour préparer deux extraits pour le coach, compare deux répétitions distinctes et complètes.</p>';
 return group('Sélection privée pour le coach',`<select id="coachViews" aria-label="Extraits à joindre">${choices.join('')}</select>
 <textarea id="coachQuestion" aria-label="Question au coach" maxlength="1000" placeholder="Quelle question veux-tu poser sur ces deux passages ?"></textarea>
 <p>Deux MP4 silencieux sans tracés et ta question avec la date, le mouvement, la charge, le RPE et la moyenne RepOne disponibles. Les visages restent visibles. Le carnet reste privé.</p>
 ${btn('coach','Créer le ZIP local')}<p>Vérifie le ZIP avant de le partager. Aucun envoi automatique.</p>`);
}
async function exportCoach(){
 const question=$('#coachQuestion').value.trim();
 if(!question)return message('Écris la question à joindre aux deux passages.');
 const pair=[...$('#coachViews').value].map(pane);
 const views=pair.map(v=>({id:v.meta.id,rev:v.state.rev,index:v.index}));
 const result=await job('coach/'+pair[0].meta.id,{sha:pair[0].info.sha,question,views},'Création des deux extraits');
 const a=document.createElement('a');a.href='/exports/'+result.file;a.download=result.file;a.click();
 message('ZIP prêt · deux extraits et une question. Aucun envoi.');
}
function exportDialog(){
 openModal('Exporter la revue',`<div class="stack">
 <p>Choisis le passage à l’écran avant l’export. Les fichiers sont créés sur ce PC.</p>
 ${btn('movie','Vidéo MP4 · '+(B?'comparaison':'une vue')+' · '+(single?'répétition':'série'),'','primary')}
 <p>Vidéo silencieuse à la vitesse choisie, cadrage complet, sans notes ni métadonnées de localisation. Les personnes et le décor restent visibles.</p>
 <div class="choice">${btn('png','Image avec tracés')}${btn('csv','Mesures CSV')}${btn('md','Fiche Markdown · A')}</div>
 <p>La fiche inclut tes notes et observations. Vérifie le contenu avant de le partager.</p>${coachOptions()}</div>`);
}
function download(blob,name){
 const a=document.createElement('a');a.download=name;a.href=URL.createObjectURL(blob);a.click();setTimeout(()=>URL.revokeObjectURL(a.href),15000);
}
function exportNow(action){
 const name='atelier-'+A.state.lift+'-'+(A.meta.date||'serie');
 close();
 if(action==='png'){
  const out=document.createElement('canvas');out.width=screens().reduce((n,p)=>n+p.info.w,0);out.height=Math.max(...screens().map(p=>p.info.h))+56;
  const ctx=out.getContext('2d');ctx.fillStyle='#0d1013';ctx.fillRect(0,0,out.width,out.height);
  let x=0;for(const p of screens()){
   const y=56+Math.floor((out.height-56-p.info.h)/2);
   ctx.drawImage(p.video,x,y);ctx.drawImage(p.canvas,x,y);ctx.fillStyle=colors[p.id];ctx.font='bold 23px sans-serif';
   ctx.fillText(p.id+'   '+names[p.state.lift]+'   '+setLabel(p.meta)+'   ·   '+fmt(sec(p),3)+' s',x+18,35);
   x+=p.info.w;
  }
  out.toBlob(blob=>download(blob,name+'.png'));return;
 }
 if(action==='csv'){
  const rows=[['Vue','Date','Mouvement','Charge','Unité','Rép.','Statut','Départ s','Bas s','Montée s','Fin s','Durée montée s','Moy. vidéo px/s','Moy. vidéo m/s','Pic vidéo m/s','Course mm','Écart horizontal mm','RepOne série','RepOne moy. m/s','RepOne pic m/s','RepOne course mm','RepOne durée s','Estimation vidéo avec échelle RepOne des autres répétitions m/s','Autres répétitions utilisées','Moyenne estimée '+release+' m/s','Écart estimation moins RepOne m/s','Décalage de durée s','Références de durée','Pic à l’échelle de la série m/s','Pic estimé '+release+' m/s','Références de pic','Profil autres dates m/s','Nombre de dates du profil','Course supposée du profil mm','Décalage du profil s','Export RepOne','Sensibilité ±1 image min m/s','Sensibilité ±1 image max m/s','Moyenne 1.2 m/s','Pic 1.2 m/s','Intervalle central s','Durée ajoutée à l’intervalle s','Diagnostic avec durée RepOne - départ hypothétique s','Diagnostic - course au sommet mm','Diagnostic - moyenne non indépendante m/s','Début intervalle %','Moyenne 1.3 m/s','Pic 1.3 m/s','Instant du pic pondéré s']];
  for(const p of screens())p.state.segments.forEach((r,i)=>{
   const x=summary(p.state,p.info,r),v=sensorRep(p.state,p.meta,r);
   const estimate=velocityEstimate(p.state,p.info,p.meta,r),profile=profileEstimate(p.state,p.info,p.meta,r);
   const range=frameSensitivity(p.state,p.info,r,estimate);
   const d=intervalCheck(p.state,p.info,p.meta,r,estimate);
   rows.push([p.id,p.meta.date,names[p.state.lift],p.meta.weight,p.meta.unit,i+1,statuses[r.status],...phases.map(k=>timeOf(p,r[k])),x.up,x.avg,x.metric?x.avg*x.metric:null,x.metric?x.peak*x.metric:null,x.metric?x.height*x.metric*1000:null,x.metric?x.rangeX*x.metric*1000:null,v?Number(sensorSet(p.state,p.meta).number):null,v?.avg,v?.peak,v?.rom,v?.duration,estimate?.rawAvg,estimate?.n,
    estimate?.avg,estimate&&v?.avg>0?estimate.avg-v.avg:null,estimate?.shift,estimate?.timingN,estimate?.rawPeak,estimate?.peak,estimate?.peakN,profile?.avg,profile?.days,profile&&!profile.measured?profile.distance*1000:null,profile?.shift,v?p.meta.sensorWeek:null,range?.low,range?.high,estimate?.previousAvg,estimate?.previousPeak,estimate?.central?.span,estimate?.central?.margin,d?.ts,d?1000*d.height:null,d?.avg,estimate?.central?(estimate.central.lower||10):null,estimate?.avg13,estimate?.peak13,estimate?.peakFrame!=null?timeOf(p,estimate.peakFrame):null]);
  });
  const raw=rows.map(row=>row.map(v=>typeof v==='number'?(Number.isFinite(v)?String(+v.toFixed(4)).replace('.',','):''):String(v??'').replaceAll(';',',')).join(';')).join('\r\n');
  download(new Blob(['\ufeff',raw],{type:'text/csv;charset=utf-8'}),name+'.csv');return;
 }
 const lines=['# '+names[A.state.lift]+' · '+setLabel(A.meta),'',dated(A.meta)+' · '+A.meta.file,'','Source SHA-256 `'+A.info.sha+'`','',
  'Mesures en projection 2D. Repères provisoires et avis personnels, sans décision arbitrale.',''];
 A.state.segments.forEach((r,i)=>{
  const m=summary(A.state,A.info,r),v=sensorRep(A.state,A.meta,r);
  lines.push('## R'+(i+1)+' · '+statuses[r.status],'',phases.map(k=>labels[k]+' '+fmt(timeOf(A,r[k]),3)+' s').join(' · '),'',
   'Montée '+fmt(m.up,3)+' s · Moyenne vidéo '+(m.metric?fmt(m.avg*m.metric)+' m/s':fmt(m.avg,0)+' px/s')+' · RepOne '+fmt(v?.avg)+' m/s','');
  const approx=velocityEstimate(A.state,A.info,A.meta,r),profile=profileEstimate(A.state,A.info,A.meta,r);
  if(approx)lines.push('Estimation '+release+' selon '+approx.n+' autres montées · '+fmt(approx.avg,3)+' m/s · Avec la seule échelle de la série '+fmt(approx.rawAvg,3)+' m/s · Décalage '+fmt(approx.shift,3)+' s · Pic estimé '+fmt(approx.peak,3)+' m/s · Pic RepOne '+fmt(v?.peak)+' m/s','');
  const d=intervalCheck(A.state,A.info,A.meta,r,approx);
  if(d)lines.push('Hypothèse avec la durée RepOne et une fin au sommet · Départ à '+fmt(d.ts,3)+' s · '+fmt(d.height*1000,0)+' mm · '+fmt(d.avg,3)+' m/s. Ce contrôle dépend du capteur et reste exclu de l’estimation.','');
  if(profile)lines.push('Profil personnel hors séance · '+fmt(profile.avg,3)+' m/s · '+profile.days+' autres dates · Course '+(profile.measured?'mesurée':'supposée')+' de '+fmt(profile.distance*1000,0)+' mm · Décalage '+fmt(profile.shift,3)+' s','');
  for(const [key,label] of Object.entries(events[A.state.lift]||{}))if(r.events?.[key]!=null)lines.push('- '+label+' · '+fmt(timeOf(A,r.events[key]),3)+' s');
  criteria[A.state.lift].forEach(([,label],j)=>{const vote=r.assess?.[A.state.lift+j];if(vote)lines.push('- '+label+' · '+votes[vote.value]+' · '+fmt(timeOf(A,vote.frame),3)+' s')});lines.push('');
 });
 for(const mark of A.state.marks)lines.push('- '+toolNames[mark.type]+' · '+markText(mark)+' · '+fmt(timeOf(A,mark.frame),3)+' s');
 lines.push('','## Notes','');
 for(const n of ownNotes(A))lines.push('### '+n.kind+' · '+fmt(n.time,3)+' s','',...n.text.split('\n').map(l=>'> '+l.replaceAll('<','&lt;').replaceAll('[','&#91;')),'');
 lines.push('[Règlement IPF]('+rulebook+')');
 download(new Blob([lines.join('\n')],{type:'text/markdown;charset=utf-8'}),name+'.md');
}
async function saveNote(){
 if(!draft.trim())return message('Écris une note avant de l’enregistrer.');
 const point=bound||{f:A.f};const i=A.state.segments.findIndex(r=>point.f>=r.start-3&&point.f<=r.top+4);
 if(dirty)return;dirty=true;
 try{
  const row=await api('note/'+A.meta.id,{id:point.id||crypto.randomUUID().replaceAll('-',''),frame:point.f,rev:A.state.rev,
   rep:point.rep??(i===-1?null:i+1),kind,text:draft});
  book.unshift(row);draft='';bound=null;renderPanel();message('Note conservée dans le carnet local.');
 }finally{dirty=false}
}
const studies=trialInterface({api,esc,fmt,btn,opt,openModal,close,refresh,message,items:()=>all,
 updated:()=>{
  for(const p of screens()){
   const m=getItem(p.meta.id);
   if(m)Object.assign(p.meta,{sensors:m.sensors,sensorWeek:m.sensorWeek,trial:m.trial,paired:m.paired});
  }
  renderPanel();drawAll();
 },
 focus:id=>screens().find(v=>v.meta.id===id),
 go:async id=>{await openVideo(id,'A');switchTab('measures')},
 reload:async p=>{
  close();await refresh();
  const data=await job('open/'+p.meta.id,{},'Lecture de la série');
  for(const v of screens())if(v.meta.id===p.meta.id){v.meta=data.meta;v.state=data.state}
  updateHeaders();renderPanel();drawAll();
 }
});
async function handle(actName,d){
 const p=d.slot?pane(d.slot):chosen();
 if(actName==='close')return close();
 if(adding&&['draw','track','calibrate','circle','sync','metadata','removeRep','rescan','compare','third','export','library','book','pose','detect','swap','focus'].includes(actName))cancelAdding();
 if(actName==='cancel'){requestId++;$('#busy').hidden=true;message('Retour au lecteur. Un traitement déjà lancé peut se terminer en arrière-plan.');return}
 if(dirty)return;
 if(actName==='validation'||actName.startsWith('study-'))return studies.action(actName,d);
 switch(actName){
 case 'help':return help();
 case 'book':return openBook();
 case 'library':return library(d.slot||'A');
 case 'refresh':await refresh(true);return library(d.slot);
 case 'filter':liftFilter=d.lift;return filterVideos(d.slot);
 case 'pendingSensor':pendingSensor=!pendingSensor;return filterVideos(d.slot);
 case 'import':return $('#files').click();
 case 'demo':{
  close();progress('Préparation du disque simulé',30);
  try{
   const result=await api('demo',{});await refresh();await openVideo(result.id);
   message('Simulation · Après la détection, ouvre Passages pour comparer les deux montées.');
  }finally{$('#busy').hidden=true}
  return;
 }
 case 'open':{
  const siblings=screens().filter(v=>v.meta.id===d.id&&v.id!==d.slot);
  const segments=siblings[0]?.state.segments||[];
  const candidate=segments.findLastIndex((r,i)=>kept(r)&&!siblings.some(p=>p.index===i));
  return openVideo(d.id,d.slot,d.slot!=='A'&&candidate>=0?candidate:0);
 }
 case 'revisit':{
  const n=book.find(t=>t.id===d.id);
  if(!getItem(n.video))return message('Source absente. La note reste lisible dans le carnet.',true);
  const slot=d.slot||'A';
  await openVideo(n.video,slot,Math.max(0,(n.rep||1)-1),slot!=='A');
  const v=pane(slot);if(v?.info.sha!==n.sha)return;
  single=false;jump(n.frame,v);updateHeaders();switchTab('notes');return;
 }
 }
 if(!A)return library('A');
 const r=rep(p);
 switch(actName){
 case 'passages':{
  cancelAdding();cancelDraw();
  const key=A.meta.id,revision=A.state.rev;
  return showPassages(A,{openModal,download,message,note:(index,frame,text)=>{
   if(draft.trim()){close();switchTab('notes');message('Enregistre la note en cours avant d’en créer une autre.');return}
   if(A.meta.id!==key||A.state.rev!==revision||dirty){close();message('La série a changé. Rouvre Passages.',true);return}
   close();selectRep(A,index);jump(frame,A);
   kind='Observation';draft=text;bound={f:frame,time:sec(A),id:crypto.randomUUID().replaceAll('-',''),rep:index+1};
   switchTab('notes');const field=$('#noteText');field.focus();field.setSelectionRange(text.length,text.length);
  }});
 }
 case 'pass-repair':close();focus='A';return switchTab('markers');
 case 'export':return exportDialog();
 case 'coach':return exportCoach();
 case 'png':case 'md':case 'csv':return exportNow(actName);
 case 'movie':{
  const result=await job('render/'+A.meta.id,{sha:A.info.sha,start:bounds()[0],end:bounds()[1],rate:+$('#speed').value,trail,pose,
   single,views:screens().map(v=>({id:v.meta.id,rev:v.state.rev,index:v.index,offset:offset(v)}))},'Création du MP4');
  const a=document.createElement('a');a.href='/exports/'+result.file;a.download=result.file;a.click();
  return message('MP4 prêt · '+fmt(result.duration,1)+' s');
 }
 case 'play':return play();
 case 'loop':loop=!loop;break;
 case 'mute':muted=!muted;A.video.muted=muted;break;
 case 'mode':cancelAdding();fullVideo();return;
 case 'rescan':return verifyReps(d.slot?p:A);
 case 'placeRep':return placeRep();
 case 'cancelRep':cancelAdding();return;
 case 'removeRep':return removeRep(p);
 case 'rep':return selectRep(d.slot?p:A,+d.i);
 case 'prev':return jump(A.f-1);
 case 'next':return jump(A.f+1);
 case 'rewind':return jump(frameAt(A.info.pts,bounds()[0]));
 case 'end':return jump(frameAt(A.info.pts,bounds()[1]));
 case 'jump':return jump(+d.f,p);
 case 'height':case 'velocity':chart=actName;break;
 case 'trail':if(!p.state.points.length)return trackModal();trail=!trail;break;
 case 'pose':if(!pose&&!p.pose)return detect();pose=!pose;if(pose)switchTab('markers');break;
 case 'detect':return detect();
 case 'full':if(document.fullscreenElement)await document.exitFullscreen();else await $('#lab').requestFullscreen();return;
 case 'focus':focus=d.slot;renderPanel();if(modal.open)drawModal();return;
 case 'swap':return swap(p);
 case 'third':if(C)return removeC();if(B)return library('C');return;
 case 'compare':if(B)return removeB();return library('B');
 case 'sync':return syncModal();
 case 'shift':position(p,p.f+Number(d.i));p.offset=sec(p)-sec(A);sync='manual';drawAll();remember();
  $('#shift'+p.id).textContent='Décalage de '+p.id+' · '+fmt(offset(p),3)+' s';return;
 case 'align':close();cancelAdding();single=!!rep(A);align(d.key);updateHeaders();break;
 case 'draw':return drawModal();
 case 'tool':return begin(d.type);
 case 'zoom':if(screens().some(v=>v.zoom>1)){screens().forEach(v=>zoomAt(v,1,0,0));break}return begin('zoom');
 case 'track':return trackModal();
 case 'circle':return detectPlate();
 case 'candidate':circleIndex=+d.i;return previewCircle();
 case 'acceptCircle':return useCircle(true);
 case 'onlyCircle':return useCircle(false);
 case 'anchor':return begin('track',focus,{radius:+$('#radius').value,reset:d.reset==='1'});
 case 'calibrate':return calibration();
 case 'scale':{
  const mm=+$('#mm').value;if(mm<10||mm>5000)return message('Indique une longueur de 10 à 5 000 mm.',true);
  return begin('scale',focus,{mm});
 }
 case 'unscale':close();return commit(p,s=>s.scale=null);
 case 'erase':return commit(p,s=>s.marks.splice(+d.i,1));
 case 'newrep':return startAdding(d.slot?p:A);
 case 'setphase':{
  if(!r)return;pause();
  const updated={...r,[d.key]:p.f};
  if(['start','bottom'].includes(d.key)&&updated.bottom>updated.push&&r.bottom===r.push)updated.push=updated.bottom;
  if(updated.push<updated.bottom&&d.key==='push'&&r.push===r.bottom)updated.bottom=updated.push;
  if(updated.start>updated.bottom||updated.bottom>updated.push||updated.push>=updated.top)return message('Garde l’ordre départ, bas, montée, fin. Ajuste le repère voisin au besoin.',true);
  if((p.index>0&&updated.push<=p.state.segments[p.index-1].push)||(p.index+1<p.state.segments.length&&updated.push>=p.state.segments[p.index+1].push))return message('La montée doit rester entre celles des répétitions voisines.',true);
  await commit(p,()=>Object.assign(r,updated,{edited:true}));if(B)align('manual');break;
 }
 case 'event':{
  pause();const sequence=Object.keys(events[p.state.lift]),times={...r.events};
  if(times[d.key]===p.f)delete times[d.key];else times[d.key]=p.f;
  const placed=sequence.map(k=>times[k]).filter(Number.isInteger);
  if(placed.some((f,i)=>i>0&&f<placed[i-1]))return message('Les commandes doivent respecter l’ordre du geste. Corrige le repère voisin.',true);
  await commit(p,()=>{r.events=times;r.edited=true});
  $('#signals').open=true;return;
 }
 case 'vote':pause();return commit(p,()=>{
  r.assess??={};if(r.assess[d.key]?.value===d.value)delete r.assess[d.key];else r.assess[d.key]={value:d.value,frame:p.f};
 });
 case 'saveNote':return saveNote();
 case 'metadata':return changeMeta();
 case 'saveMeta':{
  const payload={rev:p.state.rev,lift:$('#lift').value,exercise:$('#exercise').value.trim(),date:$('#date').value||null,weight:+$('#load').value||null,unit:$('#unit').value,reps:+$('#qty').value||null,rpe:+$('#effort').value||null};
  if(p.state.lift!==payload.lift&&p.state.segments.some(r=>Object.keys(r.assess||{}).length)&&!confirm('Changer de mouvement réinitialisera la grille IPF. Continuer ?'))return;
  const data=await api('metadata/'+p.meta.id,payload);
  screens().filter(v=>v.meta.id===p.meta.id).forEach(v=>{v.meta=data.meta;v.state=data.state});
  Object.assign(getItem(p.meta.id),data.meta);close();updateHeaders();renderPanel();p.scanned=false;findAutomatic(p);break;
 }
 }
 drawAll();
}
async function importMovie(file){
 if(!file)return;
 close();pause();progress('Copie dans la bibliothèque',0);
 try{
  const id=await new Promise((resolve,reject)=>{
   const req=new XMLHttpRequest();req.open('POST','/api/import');
   req.setRequestHeader('X-Atelier','m1');req.setRequestHeader('X-Filename',encodeURIComponent(file.name));
   req.upload.onprogress=e=>progress('Copie dans la bibliothèque',Math.round(e.loaded/file.size*100));
   req.onerror=()=>reject(Error('Copie interrompue.'));
   req.onload=()=>{try{const res=JSON.parse(req.responseText);if(res.id)resolve(res.id);else reject(Error(res.error))}catch(e){reject(e)}};
   req.send(file);
  });
  await refresh();await openVideo(id);
  if(A?.meta.id===id&&(!A.meta.date||A.meta.lift==='other'||!A.meta.weight))changeMeta();
 }finally{$('#busy').hidden=true}
}
document.addEventListener('click',e=>{
 const el=e.target.closest('button');
 if(!el)return;
 if(el.dataset.tab){switchTab(el.dataset.tab);return}
 if(el.dataset.act)handle(el.dataset.act,el.dataset).catch(problem);
});
document.addEventListener('input',e=>{
 const el=e.target;
 if(el.id==='scrub'&&A)jump(+el.value);
 if(el.id==='search'){videoFilter=el.value;filterVideos($('#filter').dataset.slot)}
 if(el.id==='bookSearch'){bookFilter=el.value;filterBook()}
 if(el.id==='noteText'){
  if(!draft){pause();bound={f:A.f,time:sec(A),id:crypto.randomUUID().replaceAll('-',''),rep:single&&rep(A)?A.index+1:null}}
  draft=el.value;if(!draft)bound=null;
 }
});
document.addEventListener('change',e=>{
 const el=e.target,p=chosen();
 if(el.dataset.replist)selectRep(pane(el.dataset.replist),+el.value);
 if(el.id==='speed')screens().forEach(v=>v.video.playbackRate=+el.value);
 if(el.id==='noteKind')kind=el.value;
 if(el.id==='status')commit(p,()=>{rep(p).status=el.value;rep(p).edited=true}).then(updateHeaders).catch(problem);
 if(el.id==='sensor')commit(p,s=>s.sensor=el.value).catch(problem);
 if(el.id==='files')importMovie(el.files[0]).catch(problem);
});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&adding&&!modal.open){cancelAdding();return}
 if(e.key==='Escape'&&drawing){cancelDraw();return}
 if(modal.open||!$('#busy').hidden||!A||e.target.matches('textarea,input:not([type=range]),select')||e.ctrlKey||e.altKey||e.metaKey)return;
 if([' ','ArrowRight','ArrowLeft','b','n'].includes(e.key))e.preventDefault();
 if(e.key===' ')play().catch(problem);
 if(e.key.startsWith('Arrow')&&['Right','Left'].includes(e.key.slice(5)))jump(A.f+(e.shiftKey?10:1)*(e.key==='ArrowLeft'?-1:1));
 if(e.key==='v'){cancelAdding();fullVideo()}
 if(e.key==='r'&&!adding&&!e.repeat)startAdding(A).catch(problem);
 if(e.key==='Enter'&&adding&&!e.target.matches('button'))placeRep().catch(problem);
 if(e.key==='b'){loop=!loop;setToolbar()}
 if(e.key==='n'){pause();switchTab('notes');$('#noteText').focus()}
});
function plotSeek(e){
 if(!A)return;const rect=$('#plot').getBoundingClientRect(),[lo,hi]=bounds();
 jump(frameAt(A.info.pts,lo+clamp((e.clientX-rect.left-46)/(rect.width-54),0,1)*(hi-lo)));
}
$('#plot').onpointerdown=e=>{$('#plot').setPointerCapture(e.pointerId);plotSeek(e)};
$('#plot').onpointermove=e=>{if($('#plot').hasPointerCapture(e.pointerId))plotSeek(e)};
new ResizeObserver(()=>{screens().forEach(fit);drawAll()}).observe($('#screens'));
modal.addEventListener('click',e=>{if(e.target===modal)close()});
async function start(){
 iconsInit();setToolbar();await refresh();
 setInterval(()=>api('ping').catch(()=>saved('Session interrompue',true)),60000);
 if(!all.length){
  $('#title').textContent='Ta première analyse';
  document.body.classList.add('welcome');
  $('#A').innerHTML=`<div class="empty">
   <div class="intro"><div class="kicker">SQUAT &nbsp; / &nbsp; BENCH PRESS &nbsp; / &nbsp; DEADLIFT</div>
   <h2>Ta première<br>analyse vidéo.</h2>
   <p>Observe la trajectoire de la barre. Compare tes répétitions et garde tes notes sur ce PC.</p>
   ${btn('library',icon('plus')+' Ajouter une vidéo','','primary')}
   ${personal?'':btn('demo',icon('play')+' Essayer la simulation','','quiet')}
   <p class="legal">© 2026 pierremarcgervais-gif · <a href="/license" target="_blank" rel="noopener">GPL-3.0-only</a><br>Logiciel sans garantie · <a href="/engagement" target="_blank" rel="noopener">Versions officielles gratuites</a></p></div>
   <svg viewBox="0 0 450 440" class="guide" aria-label="Schéma du suivi d’un disque">
    <defs><pattern id="grid" width="36" height="36" patternUnits="userSpaceOnUse"><path d="M36 0H0V36" stroke="#343b41" stroke-width="1" fill="none"/></pattern></defs>
    <rect width="450" height="440" fill="url(#grid)"/>
    <g fill="none" stroke="#515b64"><path d="M64 75H410M64 348H410" stroke-dasharray="6 6"/><path d="M60 75H38V348H60"/><circle cx="235" cy="90" r="73"/><circle cx="235" cy="90" r="19"/></g>
    <g stroke="#b5c4cc" stroke-width="2"><circle cx="248" cy="319" r="101" fill="#20272d"/><circle cx="248" cy="319" r="85" fill="#171c20"/><circle cx="248" cy="319" r="36" fill="#292f34"/></g>
    <path d="M235 90Q295 186 248 319" stroke="#ffad64" stroke-width="3.5" stroke-dasharray="6 7" fill="none"/>
    <path d="M248 319C202 220 206 207 235 90M220 102L235 90L242 109" stroke="#c4f765" stroke-width="5" stroke-linecap="round" fill="none"/>
    <circle cx="248" cy="319" r="14" fill="#12181b" stroke="#c4f765" stroke-width="5"/>
    <circle cx="248" cy="319" r="5" fill="#c4f765"/>
    <text x="57" y="181" fill="#c4f765" font-family="Consolas" font-size="15">Montée</text>
    <text x="301" y="181" fill="#ffad64" font-family="Consolas" font-size="15">Descente</text>
   </svg></div>`;
  renderPanel();return;
 }
 let last;
 try{last=JSON.parse(localStorage.getItem('atelier:last'))}catch{}
 const opening=getItem(last?.a)?last:initial;
 const first=getItem(opening?.a)||all.find(m=>m.analysed||m.suggested)||all[0];
 sync=opening?.sync||'bottom';await openVideo(first.id,'A',opening?.ai||0);
 if(last&&getItem(opening?.b)){
  await openVideo(opening.b,'B',opening.bi||0);
  if(getItem(opening.c))await openVideo(opening.c,'C',opening.ci||0);
  fullVideo();
 }
}
start().catch(err=>{problem(err);$('#title').textContent='Choisir une série';renderPanel()});
