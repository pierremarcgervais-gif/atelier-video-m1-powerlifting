// SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
// SPDX-License-Identifier: GPL-3.0-only
import {language,formatNumber as fmt} from './language.js';
import {frameAt,kept} from './metrics.js';
const l=(fr,en)=>language()==='en'?en:fr;
const targets={squat:[['squat','start'],['rack','top']],bench:[['start','start'],['press','push'],['rack','top']],deadlift:[['down','top']]};

export function suggestedCues(p,r){
 if(!r||!kept(r))return [];
 const t=p.info.pts, idx=p.state.segments.indexOf(r);
 const previous=p.state.segments[idx-1],next=p.state.segments[idx+1];
 const candidates=p.sound?.candidates||[];
 const used=new Set();
 return (targets[p.state.lift]||[]).map(([name,phase])=>{
  const at=t[r[phase]],closing=phase==='top';
  // Stay inside this attempt's neighbourhood. Avoid using the same onset twice.
  const lo=Math.max(0,at-(closing?.25:1.5),previous?t[previous.top]:0,phase==='push'?t[r.bottom]-.20:0);
  const hi=Math.min(t.at(-1),at+(closing?1.65:.55),next?t[next.start]:Infinity);
  const near=candidates.filter(([s])=>s>=lo&&s<=hi&&!used.has(s))
   .map(([s,d,contrast])=>({s,d,contrast,cost:Math.abs(s-at)-(Math.min(18,contrast)*.009)})).sort((a,b)=>a.cost-b.cost);
  const pick=near[0],ambiguous=near.length>1&&near[1].cost-pick.cost<.18;
  const confirmed=r.events?.[name];
  const f=Number.isInteger(confirmed)?confirmed:pick&&!ambiguous?frameAt(t,pick.s+.0001):null;
  if(pick&&!ambiguous)used.add(pick.s);
  return {name,frame:f,confirmed:Number.isInteger(confirmed),ambiguous,anchor:r[phase]};
 });
}
export function soundPanel(p,r){
 if(p.id!=='A'||!kept(r))return '';
 const choices=suggestedCues(p,r);
 const reason={absent:l('Aucune piste audio.','No audio track.'),silent:l('Aucun son assez net.','No clear sound.'),
  unreadable:l('Piste illisible.','Cannot read this track.')};
 const rows=choices.map(({name,frame,confirmed,ambiguous,anchor})=>{
  const command=name[0].toUpperCase()+name.slice(1),time=frame==null?
   (ambiguous?l('Plusieurs sons','Several sounds'):l('Aucun indice','No cue found')):fmt(p.info.pts[frame],3)+' s';
  const to=frame??anchor;
  return `<div class="cueItem"><strong>${command}</strong><span>${confirmed?'✓ ':''}${time}</span>
   <div class="toolLine"><button data-act="listen-audio" data-f="${to}">▷ ${l('Écouter','Listen')}</button>
   <button data-act="jump" data-f="${to}" data-slot="A">${l('Voir','View')}</button>
   ${!confirmed&&frame!=null?`<button class="acceptCue" data-act="accept-cue" data-f="${frame}" data-key="${name}">${l('Confirmer','Confirm')}</button>`:''}</div></div>`;
 }).join('');
 return `<details class="ipfBox" id="soundBox"><summary>${l('Commandes audio','Audio cues')} <b>${choices.filter(a=>a.confirmed).length} / ${choices.length}</b></summary>
 <p>${l('Les sons proches du mouvement sont des pistes à écouter. Le nom vient de la phase attendue. Confirme seulement la commande entendue.','Listen for sounds near each phase. Labels come from the expected sequence. Only confirm the words you hear.')}</p>
 ${!p.sound?`<div class="toolLine"><button data-act="find-cues">${l('Repérer les sons sur ce PC','Find sounds on this PC')}</button></div>`:
 p.sound.status==='ok'?rows:`<p class="toolHint">${reason[p.sound.status]}</p>`}
 <div class="toolLine"><button data-act="signals">${l('Placer ou corriger à la main','Set or adjust manually')}</button></div></details>`;
}
