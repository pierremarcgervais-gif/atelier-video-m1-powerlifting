// SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
// SPDX-License-Identifier: GPL-3.0-only
import {language} from './language.js';
const l=(fr,en)=>language()==='en'?en:fr;
const root='https://github.com/pierremarcgervais-gif/atelier-video-m1-powerlifting';
const stamp='atelier:tour-v3';
const $=s=>document.querySelector(s);
const link=(href,title)=>`<a href="${href}" target="_blank" rel="noopener noreferrer">${title} ↗</a>`;
const record=()=>{try{localStorage.setItem(stamp,'seen')}catch{}};
const logo=()=>$('.brand svg').outerHTML;
const slides=()=>[
 [l('Bienvenue dans l’atelier','Welcome to the workshop'),l('De la barre aux progrès','From bar path to progress'),l('Revois une série, compare les répétitions et découvre comment ta force évolue. Les vidéos et le carnet restent sur ce PC.','Review a set, compare reps and follow your strength over time. Videos and notes stay on this PC.'),l('Tu peux commencer avec un disque simulé, sans importer de vidéo.','You can start with a simulated plate before importing a video.')],
 [l('Bibliothèque','Library'),l('Retrouve la bonne série','Find the right set'),l('Ajoute une vidéo. Dans la fiche de série, choisis le mouvement, la variante et le contexte. Entre la date, la charge, les répétitions et ton RPE.','Add a video. In set details, choose a lift, variation and context. Enter the date, weight, reps and your RPE.'),l('Plusieurs séries RepOne à la même charge ? Choisis celle filmée dans Mesures.','Several RepOne sets at one load? Pick the filmed set in Measurements.')],
 [l('Lecteur et repères','Player and markers'),l('Vérifie chaque montée','Check every ascent'),l('Le suivi cherche le disque et les répétitions. Utilise les flèches pour avancer image par image et R pour ajouter une montée manquante. Vérifie les repères puis calibre la distance.','Tracking looks for the plate and reps. Step frame by frame with the arrows and press R to add a missing rep. Check the markers and calibrate the distance.'),l('Compare deux ou trois vidéos. Passages aligne les montées à hauteur égale.','Compare two or three videos. Splits lines up ascents at the same height.')],
 ['IPF · '+l('Expérimental','Experimental'),l('Reviens au signal','Go back to the cue'),l('Active le son. Dans IPF, place les commandes entendues, trace les repères visibles et vérifie les alertes. Clique sur un temps pour revoir une image.','Enable sound. In IPF, mark the commands you hear, draw visible landmarks and check alerts. Click a timestamp to review the frame.'),l('Un seul angle. Un feu résume ta grille. Une carte précise la raison. Laisse les points cachés indéterminés.','One angle. A light reflects your checklist. A card explains why. Leave hidden points unresolved.')],
 ['Performance',l('Apprends de tes séries','Learn from your sets'),l('Note ton RPE avant de consulter son estimation. Performance sépare chaque variante et chaque source. Consulte tes courbes, tes records et tes cibles.','Log your RPE before checking its estimate. Performance separates variations and sources. Explore your charts, bests and goals.'),l('Utilise « Voir un exemple » pour explorer le profil sans données personnelles.','Choose “See example” to explore a profile without personal data.')],
 [l('Carnet et export','Notebook and export'),l('Garde une trace utile','Keep what matters'),l('Dans Notes, écris ton observation au bon instant. Exporte un extrait cadré pour le partage. Vérifie qui est visible avant de le diffuser.','In Notes, write down an observation at the right frame. Export a clip for sharing. Check who is visible before posting.'),l('Sauvegardes dans Validation. Copies de lecture dans Performance → Stockage. Retrouve cette visite dans le menu d’aide.','Backups are in Validation. Find playback copies in Performance → Storage. Replay this tour from the help menu.')]
];
function illustration(i){
 const shapes=[
  '<circle cx="160" cy="83" r="66" fill="#171e24"/><circle cx="160" cy="83" r="53"/><circle cx="160" cy="83" r="14"/><path d="M42 147C68 127 58 68 104 23m-23 2 23-2-1 21" class="green"/><path d="M260 16C241 63 273 97 254 141" stroke-dasharray="4 6" stroke="#ffac62"/>',
  [0,1,2].map(n=>`<g transform="translate(40 ${18+n*46})"><rect width="232" height="35" rx="7" fill="#1a2229"/><path d="M18 10v15m6-19v23m6-12h42M78 6v23m6-19v15" class="${n===1?'green':''}"/><path d="M112 12h83m-83 11h45"/></g>`).join(''),
  '<path d="M37 140H281M38 85H280M38 28H280" stroke-dasharray="4 6"/><path d="M76 140Q116 75 80 25" class="green"/><path d="M222 140Q246 47 208 25" stroke="#79d8ff"/><circle cx="91" cy="85" r="16" class="green"/><circle cx="230" cy="85" r="16" stroke="#79d8ff"/>',
  '<circle cx="160" cy="62" r="38" fill="#eff6ff" stroke="#eff6ff"/><path d="M148 60l9 10 17-20" stroke="#18262c"/><rect x="92" y="119" width="36" height="25" rx="4" fill="#ff828b"/><rect x="142" y="119" width="36" height="25" rx="4" fill="#79d8ff"/><rect x="192" y="119" width="36" height="25" rx="4" fill="#ffdc62"/>',
  '<path d="M30 135H290M30 83H290M30 30H290" stroke-dasharray="4 6"/><path d="M34 125L79 81 127 98 184 49 225 65 277 27" class="green"/><circle cx="277" cy="27" r="8" fill="#c4f765"/><path d="M34 152L79 134 127 140 184 107 225 117 277 76" stroke="#79d8ff"/>',
  '<rect x="97" y="16" width="126" height="136" rx="10" fill="#1a232a"/><path d="M120 52H200M120 76H184M120 100H155"/><path d="M179 120H249V59m-21 21 21-21 21 21" class="green"/>'
 ];
 return `<svg viewBox="0 0 320 168" aria-hidden="true"><g fill="none" stroke="#566871" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${shapes[i]}</g></svg>`;
}
export function guide({openModal,btn,close,personal}){
 const tour=(i=0)=>{
  const deck=slides(),[chapter,name,body,tip]=deck[i],last=i===deck.length-1;
  openModal(l('Visite guidée','Guided tour')+'   ·   '+(i+1)+' / '+deck.length,`<div id="tour">
   <div class="tourTop"><span>${logo()} 3.0</span><button id="tourLanguage">${l('English','Français')}</button></div>
   ${illustration(i)}<div class="kicker">${chapter}</div><h2>${name}</h2><p>${body}</p><div class="tip">${tip}</div>
   <div class="tourProgress">${deck.map(([ch],n)=>`<button title="${ch}" aria-label="${ch}" data-page="${n}" class="${i===n?'activeStep':''}"></button>`).join('')}</div>
   <div class="tourFoot">${last&&!personal?btn('demo',l('Essayer la simulation','Try the simulation')):btn('close',l('Passer','Skip'),'','quiet')}
   <span></span>${i?`<button id="backStep">${l('Retour','Back')}</button>`:''}
   <button id="nextStep" class="primary">${last?l('Terminer','Finish'):l('Suivant →','Next →')}</button></div></div>`);
  const next=$('#nextStep');
  next.onclick=()=>last?close():tour(i+1);
  if(i)$('#backStep').onclick=()=>tour(i-1);
  $('#tourLanguage').onclick=()=>{
   const picker=$('#language');picker.value=l('en','fr');picker.dispatchEvent(new Event('change'));tour(i);
  };
  for(const el of document.querySelectorAll('[data-page]'))el.onclick=()=>tour(+el.dataset.page);
  next.focus({preventScroll:true});record();
 };
 const menu=()=>openModal(l('Aide et à propos','Help and about'),`<div class="about">
  <div class="aboutTitle">${logo()}<div><strong>${l('Atelier vidéo M1','M1 Video Workshop')}</strong><small>Version 3.0.0 · Windows x64</small></div></div>
  <div class="menuList">${btn('tour',l('Visite guidée','Guided tour')+' ↗','','primary')}${btn('manual',l('Aide et raccourcis','Help and shortcuts'))}
   ${btn('readme',l('README · Mode d’emploi','README · User guide'))}${btn('whatsnew',l('Nouveautés de la 3.0','What’s new in 3.0'))}</div>
  <h3>${l('À propos','About')}</h3>
  <p>${l('Un atelier gratuit pour les powerlifters. Les analyses et le carnet restent sur ton ordinateur. Aucun compte requis.','A free workshop for powerlifters. Analysis and notes stay on your computer. No account required.')}</p>
  <p>Copyright © 2026 pierremarcgervais-gif · GPL-3.0-only<br>${l('Versions officielles gratuites. Logiciel fourni sans garantie.','Free official releases. Software supplied without warranty.')}</p>
  <div class="line">${link('/license',l('Licence','License'))}${link('/engagement',l('Engagement','Free releases'))}${link('/tiers',l('Crédits','Credits'))}${link(root,'GitHub')}${link(root+'/releases/latest',l('Dernière version','Latest release'))}</div></div>`);
 const page=changes=>{
  const blocks=changes?[
   [l('Performance','Performance'),l('Courbes de force, estimation de charge, comparaison du RPE et objectifs en kg ou lb. Les profils de démonstration sont fictifs.','Strength trends, load estimates, RPE comparison and goals in kg or lb. Example profiles use fictional data.')],
   ['IPF',l('Signaux horodatés, contrôles de trajectoire, carte de motif et feu indicatif. Une seule vue ne permet pas un arbitrage officiel.','Timestamped commands, path checks, reason cards and an advisory light. A single view cannot produce an official ruling.')],
   [l('Bibliothèque et partage','Library and sharing'),l('Variantes personnalisées, entraînement ou compétition, archivage des mesures et exports en quatre formats sociaux.','Custom variations, training or meet filters, measurement archives and four social layouts.')],
   [l('Français ou anglais','French or English'),l('La langue de l’interface et la visite sont modifiables sans toucher aux notes, aux données RepOne ou au moteur de vitesse 2.0.','Switch the interface and tour without changing notes, RepOne data or the 2.0 velocity engine.')]
  ]:slides().map(([ch,name,body,tip])=>[ch+' · '+name,body+' '+tip]);
  openModal(changes?l('Nouveautés · 3.0.0','What’s new · 3.0.0'):'README · '+l('Atelier vidéo M1','M1 Video Workshop'),`<div class="stack helpText">${blocks.map(([name,text])=>`<div><h3>${name}</h3><p>${text}</p></div>`).join('')}
  ${changes?'':`<p>${l('Pour protéger tes données, fais une sauvegarde dans Validation avant une mise à jour et garde tes originaux séparément. La sauvegarde ne contient pas les vidéos.','Back up in Validation before upgrading and keep originals separately. Backups do not contain videos.')}</p>${link(language()==='en'?root+'/blob/v3.0.0/ENGLISH.md':root+'/tree/v3.0.0',l('README complet sur GitHub','Full README on GitHub'))}`}
  ${btn('help',l('Retour au menu','Back to menu'))}</div>`);
 };
 return {menu,tour,page,first(){try{if(localStorage.getItem(stamp))return}catch{}tour()}};
}
