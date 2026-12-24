// SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
// SPDX-License-Identifier: GPL-3.0-only
import {language,formatNumber as fmt} from './language.js';
import {frameAt,kept} from './metrics.js';
import {assess} from './referee.js';
import {checks} from './platform.js';
const l=(fr,en)=>language()==='en'?en:fr;
const rep=p=>p?.state.segments[p.index];
const near=(p,r)=>p.info.pts[p.f]>=p.info.pts[r.start]-.55&&p.info.pts[p.f]<=p.info.pts[r.top]+.7;
export function eligible(a,b){
 return Boolean(rep(a)&&rep(b)&&a.info.sha&&b.info.sha&&a.info.sha!==b.info.sha&&
  a.state.lift===b.state.lift&&a.state.lift!=='other'&&kept(rep(a))&&kept(rep(b)));
}
export function pairOf(a,b){
 if(!eligible(a,b))return null;
 return (a.state.anglePairs||[]).find(pair=>pair.sha===b.info.sha&&pair.left===rep(a).push&&pair.right===rep(b).push&&
   Number.isFinite(b.info.pts[pair.b])&&Number.isFinite(a.info.pts[pair.a]))||null;
}
export function linkPair(a,b){
 if(!eligible(a,b)||!near(a,rep(a))||!near(b,rep(b)))return false;
 const list=(a.state.anglePairs||[]).filter(x=>x!==pairOf(a,b));
 if(list.length>=80)return false;
 list.push({sha:b.info.sha,left:rep(a).push,right:rep(b).push,a:a.f,b:b.f});
 a.state.anglePairs=list;return true;
}
export function projectFrame(source,target,pair,frame,reverse=false){
 const t=source.info.pts,u=target.info.pts;
 const dt=u[reverse?pair.a:pair.b]-t[reverse?pair.b:pair.a];
 const wanted=t[frame]+dt;
 if(!Number.isFinite(wanted)||wanted<-.001||wanted>u.at(-1)+.001)return {status:'outside',dt};
 let f=frameAt(u,wanted);
 if(wanted-u[f]>.001&&u[f+1]-u[f]>.12&&u[f+1]-wanted>.001)return {status:'gap',dt};
 if(u[f+1]-wanted<wanted-u[f])f++;
 return {frame:f,dt,status:'ok',error:u[f]-wanted};
}
function signal(p,key,rows){
 const vote=rep(p).assess?.[key]?.value;
 if(vote)return {visible:'pass',risk:'risk'}[vote]||'unknown';
 const relevant=rows.filter(x=>x.key===key&&x.reference==null);
 if(relevant.some(x=>x.level==='red'||x.level==='check'))return 'alert';
 return relevant.some(x=>x.level==='clear')?'clear':'unknown';
}
export function compareViews(a,b){
 const link=pairOf(a,b);
 if(!link)return [];
 const left=assess(a,rep(a)).rows,right=assess(b,rep(b)).rows;
 return checks(a.state.lift).map(c=>{
  const A=signal(a,c.key,left),B=signal(b,c.key,right);
  const positive=x=>['risk','alert'].includes(x);
  const negative=x=>['pass','clear'].includes(x);
  const different=positive(A)&&negative(B)||positive(B)&&negative(A);
  return {title:c.title,A,B,different,key:c.key};
 });
}
export function anglesPanel(a,b){
 const link=pairOf(a,b);
 const box=html=>`<details class="ipfBox" id="anglesBox"><summary>${l('Deux angles','Two angles')}<b>${link?'A ↔ B':'A + B'}</b></summary>${html}</details>`;
 if(!b)return box(`<p>${l('Une deuxième caméra a filmé cet essai ? Ouvre la vidéo en B et choisis la même répétition.','Have another recording? Open it in B and select the same attempt.')}</p><div class="toolLine"><button data-act="library" data-slot="B">${l('Ouvrir la vue B','Open view B')}</button></div>`);
 if(!eligible(a,b))return box(`<p>${l('Sélectionne deux vidéos différentes du même mouvement avec une répétition active dans chacune.','Choose two different videos of the same lift with an active rep in each.')}</p>`);
 const buttons=['A','B'].map(id=>`<div class="toolLine"><b>${id} · R${(id==='A'?a:b).index+1}</b>${[-1,1].map(n=>`<button data-act="angle-step" data-step="${n}" data-slot="${id}">${n<0?'−1':'+1'} ${l('image','frame')}</button>`).join('')}</div>`).join('');
 const names={alert:l('Indice','Flag'),risk:l('Risque noté','Marked risk'),clear:l('Rien de net','No flag'),pass:l('Confirmé','Confirmed'),unknown:'—'};
 const diff=compareViews(a,b).filter(x=>x.A!=='unknown'||x.B!=='unknown');
 return box(`<p>${l('Choisis le même instant dans A et B, par exemple le décollage. Ajuste chaque caméra image par image. La liaison est enregistrée sur A.','Find the same event in A and B, for example lift-off. Adjust each camera by frame. The link is saved on A.')}</p>
 ${buttons}<p id="angleReadout"></p>
 <div class="toolLine"><button data-act="angle-bind">${link?l('Recaler ici','Realign here'):l('Même tentative · Lier ici','Same attempt · Link here')}</button>
 ${link?`<button data-act="angle-restore">${l('Revenir au repère','Return to anchor')}</button><button data-act="angle-unlink">${l('Délier','Unlink')}</button>`:''}</div>
 ${link?`<p class="toolHint">${l('Les deux vues restent indépendantes. Un désaccord demande une relecture.','Each view is independent. Review any disagreements.')}</p>
 <table><thead><tr><th>${l('Critère','Check')}</th><th>A</th><th>B</th></tr></thead><tbody>
 ${diff.map(x=>`<tr class="${x.different?'amber':''}"><td>${x.different?'⚠ ':''}${x.title}</td><td>${names[x.A]}</td><td>${names[x.B]}</td></tr>`).join('')}</tbody></table>
 <p>${l('Les réponses manuelles ont priorité. Le tiret indique un critère indéterminé.','Manual reviews take precedence. A dash means unresolved.')}</p>`:''}`);
}
export function angleReadout(el,a,b){
 if(!el||!eligible(a,b))return;
 const link=pairOf(a,b),actual=b.info.pts[b.f]-a.info.pts[a.f];
 const report=link?projectFrame(a,b,link,a.f):null;
 const problem=report?.status==='gap'?l('Images manquantes','Missing frames'):report?.status==='outside'?l('Hors plage commune','Outside overlap'):'';
 const dt=report?.dt??actual;
 el.textContent=l('Décalage B − A','Offset B − A')+' · '+fmt(dt,3)+' s'+(link?' · '+
  (problem||l('Écart actuel ','Current difference ')+fmt((actual-dt)*1000,0)+' ms'):'');
 el.classList.toggle('toolHint',!!problem||Math.abs(actual-dt)>.08);
}
