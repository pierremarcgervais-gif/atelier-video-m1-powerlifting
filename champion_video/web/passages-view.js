// SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
// SPDX-License-Identifier: GPL-3.0-only
import {t as ui,formatNumber as fmt} from './language.js';
import {seekTime,names} from './metrics.js';
import {passageMap,crossing,quarters,contrast,signed,reviewText} from './passages.js';

const lime='#c4f765', sky='#74d6ff', amber='#ffc27a';
const label=r=>'R'+(r.index+1);
const ms=n=>Math.round(n*1000)+' ms';
const zone=p=>Math.min(3,Math.floor(p/25));
const middle=i=>[12,37,62,87][i];

const tone=p=>!p.clear?'quiet':p.delta>0?'later':'sooner';
const effort=(row,ref,mode)=>{
  const result=contrast(row,ref,mode);
  if(result.warning)return result.warning;
  if(result.peak===null)return mode==='share'?ui('Aucune zone ne prend une part nettement plus grande de la montée.'):
    ui('Aucun quart nettement plus long à la résolution de la vidéo.');
  const i=result.peak;
  return `${ui("Plus grand écart positif entre")} `+quarters[i].replace('–',` ${ui("et")} `)+' % · '+signed(result.parts[i].delta,mode)+
    (mode==='share'?` ${ui("du temps total.")}`:` ${ui("sur ce passage.")}`);
};

// The rendering context receives only numbers, the lift from a fixed list and
// the simulation flag. Never draw a video, note, name, weight or source path.
export function drawSheet(c,row,ref,lift,simulation){
  const ctx=c.getContext('2d'), absolute=contrast(row,ref), share=contrast(row,ref,'share');
  c.width=1440; c.height=930;
  const box=(x,y,w,h,color)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h)};
  const text=(s,x,y,size,color='#f2f5f7',weight=500)=>{
    ctx.fillStyle=color;ctx.font=weight+' '+size+'px "Segoe UI",sans-serif';ctx.fillText(s,x,y);
  };
  const grey='#b9c2cb';
  box(0,0,1440,930,'#111519');
  box(0,0,1440,9,lime);
  text('M1    /    '+ui('Atelier vidéo').toUpperCase(),64,68,24,lime,700);
  text(ui('Passages').toUpperCase()+'     /     2.1',640,68,24,lime,700);
  const sport=Object.hasOwn(names,lift)?ui(names[lift]):ui('Mouvement');
  text(sport+'    '+label(row)+'   /   '+label(ref)+(simulation?'    ·    Simulation':''),64,151,58,'white',650);
  text(`${ui("Montée complète")}    `+signed(absolute.total)+`  ${ui("par rapport à")} `+label(ref),65,207,30,grey);
  text(ui('Hauteur relative'),65,285,25,grey);
  const maximum=Math.max(...row.parts.concat(ref.parts).map(b=>b.duration));
  for(let i=0;i<4;i++){
    const x=399+249*i;
    text(quarters[i]+' %',x,285,26,grey,650);
    for(const [k,r] of [ref,row].entries()){
      const y=357+100*k, v=r.parts[i].duration, color=k?lime:sky;
      if(i===0)text(label(r)+(k?`  ${ui("·  comparée")}`:`  ${ui("·  référence")}`),65,y,27,color,650);
      text(ms(v),x,y,34,'white',600);
      box(x,y+18,205,9,'#323b43');box(x,y+18,205*v/maximum,9,color);
    }
    for(const [k,[v,mode]] of [[absolute,'ms'],[share,'share']].entries()){
      const y=583+76*k, item=v.parts[i];
      if(i===0)text(k?ui('Part du temps'):ui('Écart de durée'),65,y,26,grey);
      text(signed(item.delta,mode)+(item.clear?'':' *'),x,y,31,item.clear?(item.delta>0?amber:sky):grey,600);
    }
  }
  box(64,524,1312,1,'#39434e');
  text(absolute.warning||ui('Chaque quart couvre 25 % de la hauteur. La part du temps est exprimée en points de pourcentage.'),65,744,24,'white');
  text(ui('* Écart à confirmer. La cadence des images, la course ou le suivi limitent la comparaison.'),65,790,24,grey);
  text(`${ui("Temps vidéo ·")} `+(row.review||ref.review?ui('Repères à vérifier'):ui('Repères choisis'))+` ${ui("· Sans vidéo, charge, nom ni données du capteur")}`,65,872,23,lime,600);
}

export function showPassages(p,{openModal,download,note,message}){
  const root=document.querySelector('#content');
  const rows=passageMap(p.state,p.info), valid=rows.filter(r=>!r.reason);
  const skipped=rows.filter(r=>r.reason);
  const gaps=skipped.length?'<details class="omitted"><summary>'+skipped.length+` ${ui("répétition(s) hors comparaison")}</summary>`+
    skipped.map(r=>'<p>'+label(r)+' · '+r.reason+'</p>').join('')+'</details>':'';
  if(valid.length<2){
    openModal(ui('Passages · Série A'),`<h3>${ui("Deux montées suivies sont nécessaires")}</h3><p>${ui("Utilise une série de squat, de bench ou de deadlift filmée avec une caméra fixe. Suis la barre, puis vérifie les limites de chaque montée dans Repères. Une répétition manque ? Utilise le bouton + Rép.")}</p>`+gaps+
      `<button data-act="pass-repair" class="primary">${ui("Revoir les repères")}</button>`);
    return;
  }
  let ref=valid[0], row=valid.find(r=>r.index===p.index&&r!==ref)||valid.at(-1), mode='ms';
  let pct=middle(contrast(row,ref).peak??1);
  const slot=(n,title)=>`<div class="liftView"><label>${title} <select aria-label="${title}" id="pick${n}"></select><span id="duration${n}"></span></label>
    <div class="passFrame">
      <video muted playsinline preload="auto"></video>
      <svg aria-hidden="true" viewBox="0 0 ${p.info.w} ${p.info.h}"><polyline/><circle r="${Math.max(5,Math.min(p.info.w,p.info.h)*.015)}"/></svg>
      <output></output>
    </div></div>`;
  openModal(ui('Passages · Série A'),`<div class="passages">
    <div class="pair">${slot(0,ui('Référence'))}${slot(1,ui('Comparée'))}</div>
    <div class="heightBar"><label for="passHeight">${ui("Hauteur")} <strong id="passPct"></strong></label>
      <input id="passHeight" type="range" min="0" max="100" step="1" aria-label="${ui("Hauteur relative de la barre")}">
      <button id="passPeak" title="${ui("Rejoindre le plus grand écart positif visible")}">${ui("Voir l’écart")}</button>
    </div>
    <div class="passBody"><div class="passChart">
      <div class="spread"><h3>${ui("Les quatre quarts")}</h3><div class="seg">
        <button id="passMs">${ui("Durée")}</button><button id="passShare">${ui("Part du temps")}</button></div></div>
      <div class="passGrid" id="passGrid"></div>
      <p id="passLegend"></p>${gaps}
    </div><div class="passText">
      <div class="kicker" id="passTitle"></div><strong id="passDelta"></strong>
      <p id="passFocus"></p><p id="passDetail"></p>
      <div class="line"><button class="primary" id="passNote">${ui("Noter cette image")}</button>
      <button id="passSave" title="${ui("Exporter une image sans vidéo ni identité")}">${ui("Fiche PNG")}</button></div>
    </div></div>
    <details class="passHelp"><summary>${ui("Comment lire les écarts ?")}</summary>
      <p>${ui("Choisis une référence et clique sur une case. Les deux images montrent le même pourcentage de course verticale, à l’image disponible la plus proche. Le compteur indique le temps écoulé depuis la poussée. La pause du bench et la descente sont exclues.")}</p>
      <p>${ui("Durée compare les temps de chaque quart à la référence. Part du temps compare la fraction de chaque montée consacrée au quart. Si tous les passages sont deux fois plus longs, les parts restent identiques. Un écart de 20 % à 25 % vaut +5 points.")}</p>
      <p>${ui("Les instants de passage sont interpolés entre les images, à partir du premier franchissement. Le symbole ≈ signale un écart à confirmer avec la cadence disponible, un suivi fragile ou des courses qui diffèrent de plus de 12 %. Ce seuil sert à la relecture. Les repères de départ et de fin restent à vérifier. Aucune cause ni décision arbitrale n’est déduite.")}</p>
      <p>${ui("La fiche PNG contient le mouvement, les numéros de répétition et les durées comparées. Elle exclut images, noms, dates, charges, notes et données RepOne. Elle est enregistrée sur ton PC.")}</p>
    </details></div>`);
  const $=s=>root.querySelector(s), views=[...root.querySelectorAll('.liftView')];
  const slider=$('#passHeight'), grid=$('#passGrid');
  const videos=views.map(v=>v.querySelector('video'));
  const clean=()=>{
    for(const video of videos){video.onloadedmetadata=null;video.onerror=null;video.removeAttribute('src');video.load()}
  };
  root.closest('dialog').addEventListener('close',clean,{once:true});
  function seek(){
    slider.value=pct; $('#passPct').textContent=pct+' %';
    [ref,row].forEach((r,k)=>{
      const v=views[k],video=videos[k],hit=crossing(r,pct);
      const f=hit.frame, point=p.state.points[f], circle=v.querySelector('circle');
      if(video.readyState>=1)video.currentTime=seekTime(p.info.pts,f);
      circle.setAttribute('cx',point[0]);circle.setAttribute('cy',point[1]);
      v.querySelector('output').textContent=fmt(p.info.pts[f]-p.info.pts[r.samples[0].frame],3)+' s';
    });
    for(const b of grid.querySelectorAll('[data-part]')){
      const selected=Number(b.dataset.part)===zone(pct)&&Number(b.dataset.row)===row.index;
      b.setAttribute('aria-pressed',String(selected));
    }
    const i=zone(pct), comp=contrast(row,ref,mode);
    $('#passDetail').textContent=quarters[i]+' % · '+label(ref)+' '+ms(ref.parts[i].duration)+'  /  '+label(row)+' '+ms(row.parts[i].duration)+
      (comp.parts[i].clear?'':` ${ui("· à confirmer")}`);
  }
  function render(){
    [ref,row].forEach((r,k)=>{
      const s=$('#pick'+k);
      s.innerHTML=valid.map(v=>'<option value="'+v.index+'">'+label(v)+'</option>').join('');
      s.value=r.index;
      $('#duration'+k).textContent=fmt(r.total,3)+' s';
      views[k].querySelector('polyline').setAttribute('points',r.samples.map(v=>
        p.state.points[v.frame].slice(0,2).join(',')).join(' '));
    });
    const comp=contrast(row,ref,mode);
    $('#passMs').setAttribute('aria-pressed',String(mode==='ms'));
    $('#passShare').setAttribute('aria-pressed',String(mode==='share'));
    $('#passPeak').disabled=comp.peak===null;
    $('#passTitle').textContent=label(row)+'  /  '+label(ref)+`     ${ui("·     MONTÉE")}`;
    $('#passDelta').textContent=signed(comp.total);
    $('#passFocus').textContent=effort(row,ref,mode);
    $('#passLegend').textContent=(mode==='ms'?ui('Écart en ms'):ui('Écart en points de pourcentage'))+
      ` ${ui("par rapport à")} `+label(ref)+ui('.  ≈ À confirmer.')+((row.review||ref.review)?` ${ui("Vérifie les repères.")}`:'');
    grid.innerHTML='<span></span>'+quarters.map(q=>'<span>'+q+' %</span>').join('')+
      valid.map(v=>{
        const base=v===ref;
        return '<b class="'+(base?'base':v===row?'target':'')+'">'+label(v)+'</b>'+
          contrast(v,ref,mode).parts.map((item,i)=>{
            const score=base?(mode==='ms'?ms(v.parts[i].duration):fmt(100*v.parts[i].duration/v.total,1)+' %'):
              (item.clear?'':'≈ ')+signed(item.delta,mode);
            const description=label(v)+' · '+quarters[i]+' % · '+score;
            return `<button type="button" data-row="${v.index}" data-part="${i}" aria-label="${description}" class="${base?'base':tone(item)}">${score}</button>`;
          }).join('');
      }).join('');
    seek();
  }
  function choose(v,asRef=false){
    if(asRef){if(v===row)row=ref;ref=v}
    else{if(v===ref)ref=row;row=v}
    render();
  }
  slider.oninput=()=>{pct=Number(slider.value);seek()};
  $('#pick0').onchange=e=>choose(rows[Number(e.target.value)],true);
  $('#pick1').onchange=e=>choose(rows[Number(e.target.value)]);
  $('#passMs').onclick=()=>{mode='ms';render()};
  $('#passShare').onclick=()=>{mode='share';render()};
  $('#passPeak').onclick=()=>{const i=contrast(row,ref,mode).peak;if(i!==null){pct=middle(i);seek()}};
  grid.onclick=e=>{
    const b=e.target.closest('button[data-part]');
    if(!b)return;
    pct=middle(Number(b.dataset.part));
    const item=rows[Number(b.dataset.row)];
    if(item!==ref&&row!==item)choose(item);else seek();
    slider.focus({preventScroll:true});
  };
  $('#passNote').onclick=()=>note(row.index,crossing(row,pct).frame,reviewText(row,ref,pct,mode));
  $('#passSave').onclick=()=>{
    const canvas=document.createElement('canvas');
    drawSheet(canvas,row,ref,p.state.lift,p.meta.simulation);
    canvas.toBlob(blob=>blob?download(blob,'M1-Passages-'+label(ref)+'-'+label(row)+'.png'):
      message(ui('Export PNG indisponible.'),true),'image/png');
  };
  render();
  for(const video of videos){
    video.onloadedmetadata=seek;
    video.onerror=()=>{video.closest('.passFrame').querySelector('output').textContent=ui('Vidéo indisponible')};
    video.src=p.video.currentSrc||p.video.src;
  }
}
