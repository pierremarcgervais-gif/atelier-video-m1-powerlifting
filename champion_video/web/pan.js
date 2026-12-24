// SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
// SPDX-License-Identifier: GPL-3.0-only
// View transforms stay on each pane. Video, landmarks and drawings share one stage.
import {clamp} from './metrics.js';
import {language,formatNumber} from './language.js';
const l=(fr,en)=>language()==='en'?en:fr;

export function axis(view,size,center=.5){
 if(size<=view)return {offset:(view-size)/2,center:.5};
 const offset=clamp(view/2-size*center,view-size,0);
 return {offset,center:(view/2-offset)/size};
}
export function anchored(view,size,center,pixel,ratio){
 const fraction=(pixel-axis(view,size,center).offset)/size;
 return axis(view,size*ratio,fraction+(view/2-pixel)/(size*ratio)).center;
}
export function zoomFit(p){
 const {width,height}=p.media.getBoundingClientRect();
 if(!width||!height)return;
 const scale=Math.min(width/p.info.w,height/p.info.h)*p.zoom;
 const w=p.info.w*scale,h=p.info.h*scale;
 const x=axis(width,w,p.cx),y=axis(height,h,p.cy);
 Object.assign(p.stage.style,{left:x.offset+'px',top:y.offset+'px',width:w+'px',height:h+'px'});
 p.scale=scale;p.cx=x.center;p.cy=y.center;
 p.media.classList.toggle('pannable',p.zoom>1);
 if(!p.panBar)return;
 p.panBar.hidden=p.zoom<=1;
 p.canvas.title=p.zoom>1?l('Glisse pour déplacer la vidéo. Double-clic pour revenir à 1×.','Drag to pan. Double-click to return to 1×.'):l('Double-clic pour agrandir','Double-click to zoom in');
 p.panBar.querySelector('output').textContent=formatNumber(p.zoom,1)+'×';
 p.panBar.querySelector('[data-zoom=in]').disabled=p.zoom>=5;
 const titles=[l('Réduire','Zoom out'),l('Agrandir','Zoom in'),l('Recentrer','Recenter'),l('Taille originale','Reset zoom')];
 p.panBar.querySelectorAll('button').forEach((b,i)=>{b.title=titles[i];b.setAttribute('aria-label',titles[i]+' · '+p.id)});
}
export function attachPan(p,drawing,tap,redraw){
 const canvas=p.canvas;
 const bar=p.panBar=document.createElement('div');bar.hidden=true;bar.className='panBar';
 bar.innerHTML='<output></output><button data-zoom="out">−</button><button data-zoom="in">+</button><button data-zoom="center">◎</button><button data-zoom="reset">1×</button>';
 p.root.append(bar);
 let drag=null;
 function scale(z,e,center=false){
  const rect=p.media.getBoundingClientRect(),next=clamp(z,1,5);
  if(!rect.width||!rect.height||!p.scale)return;
  const x=e?e.clientX-rect.left:rect.width/2,y=e?e.clientY-rect.top:rect.height/2;
  const w=p.info.w*p.scale,h=p.info.h*p.scale;
  p.cx=center?(x-axis(rect.width,w,p.cx).offset)/w:anchored(rect.width,w,p.cx,x,next/p.zoom);
  p.cy=center?(y-axis(rect.height,h,p.cy).offset)/h:anchored(rect.height,h,p.cy,y,next/p.zoom);
  p.zoom=next;zoomFit(p);redraw();
 }
 bar.onclick=e=>{
  const cmd=e.target.dataset.zoom;
  if(cmd==='center'){p.cx=p.cy=.5;zoomFit(p)}
  if(cmd==='reset')scale(1);
  if(cmd==='in'||cmd==='out')scale(p.zoom*(cmd==='in'?1.25:.8));
 };
 canvas.addEventListener('pointerdown',e=>{
  if(e.button!==0||!e.isPrimary)return;
  if(drawing()||p.zoom<=1)return tap(e);
  e.preventDefault();
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,cx:p.cx,cy:p.cy,moved:false};
  canvas.setPointerCapture(e.pointerId);
 });
 canvas.addEventListener('pointermove',e=>{
  if(!drag||drag.id!==e.pointerId||drawing())return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(!drag.moved&&Math.hypot(dx,dy)<3)return;
  drag.moved=true;canvas.classList.add('moving');
  p.cx=drag.cx-dx/(p.info.w*p.scale);p.cy=drag.cy-dy/(p.info.h*p.scale);
  zoomFit(p);
 });
 function finish(e){
  if(!drag||drag.id!==e.pointerId)return;
  const click=!drag.moved&&e.type==='pointerup'&&!drawing();drag=null;
  canvas.classList.remove('moving');
  if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);
  if(click)tap(e);
 }
 for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,finish);
 canvas.addEventListener('dblclick',e=>{if(!drawing())scale(p.zoom>1?1:2,e,true)});
 canvas.addEventListener('wheel',e=>{
  if(!(e.ctrlKey||e.shiftKey))return;
  e.preventDefault();
  if(!drag&&e.deltaY!==0)scale(p.zoom*(e.deltaY>0?.8:1.25),e);
 },{passive:false});
}
