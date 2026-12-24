// SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
// SPDX-License-Identifier: GPL-3.0-only
import {language} from './language.js';
import {assess,textLight} from './referee.js';
import {checks,card} from './platform.js';
const l=(fr,en)=>language()==='en'?en:fr;
const root='https://github.com/pierremarcgervais-gif/atelier-video-m1-powerlifting';
const stamp='atelier:tour-v21';
const $=s=>document.querySelector(s);
const link=(href,title)=>`<a href="${href}" target="_blank" rel="noopener noreferrer">${title} ↗</a>`;
const record=()=>{try{localStorage.setItem(stamp,'seen')}catch{}};
const logo=()=>$('.brand svg').outerHTML;
const slides=()=>[
 [l('Bienvenue dans l’atelier','Welcome to the workshop'),l('De la barre aux progrès','From bar path to progress'),l('Revois une série, compare les répétitions et découvre comment ta force évolue. Les vidéos et le carnet restent sur ce PC.','Review a set, compare reps and follow your strength over time. Videos and notes stay on this PC.'),l('Tu peux commencer avec un disque simulé, sans importer de vidéo.','You can start with a simulated plate before importing a video.')],
 [l('Bibliothèque','Library'),l('Retrouve la bonne série','Find the right set'),l('Ajoute une vidéo. Dans la fiche de série, choisis le mouvement, la variante et le contexte. Entre la date, la charge, les répétitions et ton RPE.','Add a video. In set details, choose a lift, variation and context. Enter the date, weight, reps and your RPE.'),l('Dans le menu, choisis Vidéo seule ou ton capteur. Dans Mesures, associe la série filmée.','In the menu, choose Video only or your tracker. Link the filmed set in Measurements.')],
 [l('Lecteur et repères','Player and markers'),l('Vérifie chaque montée','Check every ascent'),l('Le suivi cherche le disque et les répétitions. Utilise les flèches pour avancer image par image et R pour ajouter une montée manquante. Vérifie les repères puis calibre la distance.','Tracking looks for the plate and reps. Step frame by frame with the arrows and press R to add a missing rep. Check the markers and calibrate the distance.'),l('Double-clique pour zoomer. Fais glisser l’image pour la déplacer. Maj + molette ajuste le zoom sous le pointeur.','Double-click to zoom, drag to pan. Shift + scroll zooms around the pointer.')],
 ['IPF · '+l('Expérimental','Experimental'),l('Revois l’image en cause','Review the flagged frame'),l('Ouvre IPF. Choisis une répétition, puis clique sur un motif pour retrouver son image. Rouge indique un risque, ambre un doute et gris des critères non vérifiés.','Open IPF. Select a rep, then a reason to see its frame. Red flags a risk, amber means check and grey means unresolved.'),l('La posture est calculée sur ton PC. Écoute et place toi-même les commandes. Le feu blanc exige ta revue complète.','Pose runs locally. Listen and mark the commands yourself. Only a complete manual review can light white.')],
 [l('Outils IPF','IPF tools'),l('Écoute et recoupe les images','Listen and compare angles'),l('Repère les sons dans la vidéo A. Confirme seulement ce que tu entends. Pour deux caméras, aligne les vues au même instant puis lie la tentative.','Find sounds in video A. Only confirm what you hear. For two cameras, align both views to the same instant and link the attempt.'),l('Inscris une interruption sans décaler RepOne. La validation indépendante exporte une grille vierge pour une seconde lecture.','Log interruptions without shifting RepOne. Independent review exports a blank checklist for a second reading.')],
 ['Performance',l('Apprends de tes séries','Learn from your sets'),l('Note ton RPE avant de consulter son estimation. Performance sépare chaque variante et chaque source. Consulte tes courbes, tes records et tes cibles.','Log your RPE before checking its estimate. Performance separates variations and sources. Explore your charts, bests and goals.'),l('Utilise « Voir un exemple » pour explorer le profil sans données personnelles.','Choose “See example” to explore a profile without personal data.')],
 [l('Studio de série','Set studio'),l('Trouve le quart qui ralentit','Find the slowest quarter'),l('Ouvre Studio au-dessus du lecteur. Choisis deux répétitions et déplace le curseur pour voir la hauteur atteinte au même instant. Dans Rythme, clique sur la partie où tu perds du temps. La Loupe montre trois images autour du repère.','Open Studio above the player. Choose two reps and drag the slider to compare height at the same instant. Under Pace, select the part where you lose time. Frame strip shows three images around a marker.'),l('Partager crée une carte PNG avec le tracé et les durées, sans tes vidéos ni tes notes.','Share creates a PNG of paths and times without your videos or notes.')],
 [l('Carnet et export','Notebook and export'),l('Garde une trace utile','Keep what matters'),l('Dans Notes, écris ton observation au bon instant. Exporte un extrait cadré pour le partage. Vérifie qui est visible avant de le diffuser.','In Notes, write down an observation at the right frame. Export a clip for sharing. Check who is visible before posting.'),l('Sauvegardes dans Validation. Copies de lecture dans Performance → Stockage. Retrouve cette visite dans le menu d’aide.','Backups are in Validation. Find playback copies in Performance → Storage. Replay this tour from the help menu.')]
];
function illustration(i){
 const shapes=[
  '<circle cx="160" cy="83" r="66" fill="#171e24"/><circle cx="160" cy="83" r="53"/><circle cx="160" cy="83" r="14"/><path d="M42 147C68 127 58 68 104 23m-23 2 23-2-1 21" class="green"/><path d="M260 16C241 63 273 97 254 141" stroke-dasharray="4 6" stroke="#ffac62"/>',
  [0,1,2].map(n=>`<g transform="translate(40 ${18+n*46})"><rect width="232" height="35" rx="7" fill="#1a2229"/><path d="M18 10v15m6-19v23m6-12h42M78 6v23m6-19v15" class="${n===1?'green':''}"/><path d="M112 12h83m-83 11h45"/></g>`).join(''),
  '<path d="M37 140H281M38 85H280M38 28H280" stroke-dasharray="4 6"/><path d="M76 140Q116 75 80 25" class="green"/><path d="M222 140Q246 47 208 25" stroke="#79d8ff"/><circle cx="91" cy="85" r="16" class="green"/><circle cx="230" cy="85" r="16" stroke="#79d8ff"/>',
  '<circle cx="160" cy="62" r="38" fill="#eff6ff" stroke="#eff6ff"/><path d="M148 60l9 10 17-20" stroke="#18262c"/><rect x="92" y="119" width="36" height="25" rx="4" fill="#ff828b"/><rect x="142" y="119" width="36" height="25" rx="4" fill="#79d8ff"/><rect x="192" y="119" width="36" height="25" rx="4" fill="#ffdc62"/>',
  '<rect x="20" y="21" width="132" height="98" rx="10"/><rect x="168" y="21" width="132" height="98" rx="10"/><path class="green" d="M50 46L82 88L124 39M197 42L238 88L274 48M82 85V140H238V85"/><circle class="green" cx="82" cy="88" r="7"/><circle class="green" cx="238" cy="88" r="7"/>',
  '<path d="M30 135H290M30 83H290M30 30H290" stroke-dasharray="4 6"/><path d="M34 125L79 81 127 98 184 49 225 65 277 27" class="green"/><circle cx="277" cy="27" r="8" fill="#c4f765"/><path d="M34 152L79 134 127 140 184 107 225 117 277 76" stroke="#79d8ff"/>',
  '<path d="M40 138H280M40 86H280M40 34H280" stroke-dasharray="5 5"/><path d="M144 142Q166 110 142 82T169 17" class="green"/><path d="M144 142Q102 86 144 61T135 17" stroke="#74d6ff"/><circle cx="169" cy="17" r="6" fill="#c4f765"/>',
  '<rect x="97" y="16" width="126" height="136" rx="10" fill="#1a232a"/><path d="M120 52H200M120 76H184M120 100H155"/><path d="M179 120H249V59m-21 21 21-21 21 21" class="green"/>'
 ];
 return `<svg viewBox="0 0 320 168" aria-hidden="true"><g fill="none" stroke="#566871" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${shapes[i]}</g></svg>`;
}
let pending=false,result=null;
export function renderUpdateStatus(){
 const current=$('#updateStatus'),toggle=$('#automaticCheck'),manual=$('#checkVersion');
 const newer=result?.available;
 $('#menuBtn')?.classList.toggle('hasUpdate',!!newer);
 const badge=$('#releaseNotice');
 if(badge){
  badge.hidden=!newer;
  if(newer)badge.textContent=l('Nouvelle version','New release')+' · '+result.latest;
 }
 if(!current)return;
 toggle.disabled=manual.disabled=pending;
 toggle.checked=!!result?.enabled;
 if(pending){current.textContent=l('Vérification…','Checking…');return}
 if(!result){current.textContent=l('Vérification locale indisponible.','Local check unavailable.');return}
 const stamp=result.checked?new Date(result.checked*1000).toLocaleString(l('fr-CA','en-CA'),{dateStyle:'medium',timeStyle:'short'}):'';
 const seen=result.latest?'GitHub · '+result.latest:'';
 const note=result.failed?l('Vérification impossible. Réessaie quand tu seras en ligne.','Unable to check. Try again when online.'):
   !result.checked?l('Aucune vérification pour le moment.','No checks yet.'):
   newer?l('Mise à jour disponible.','An update is available.'):
   result.current===result.latest?l('Tu as la dernière version.','You have the latest release.'):
   l('Ta version locale est plus récente.','Your local version is newer.');
 current.textContent=[note,result.failed&&seen?l('Dernière version connue · ','Last known release · ')+result.latest:seen,stamp].filter(Boolean).join('  ·  ');
 current.classList.toggle('green',!!newer&&!result.failed);
}
export async function checkVersion(action){
 if(pending)return;
 pending=true;renderUpdateStatus();
 try{
  const response=await fetch('/api/release-check',{method:'POST',headers:{'X-Atelier':'m1','Content-Type':'application/json'},body:JSON.stringify({action})});
  if(!response.ok)throw Error();
  result=await response.json();
 }catch{
  result=result?{...result,failed:true}:null;
 }finally{pending=false;renderUpdateStatus()}
}

export function guide({openModal,btn,close,personal}){
 const tour=(i=0)=>{
  const deck=slides(),[chapter,name,body,tip]=deck[i],last=i===deck.length-1;
  openModal(l('Visite guidée','Guided tour')+'   ·   '+(i+1)+' / '+deck.length,`<div id="tour">
   <div class="tourTop"><span>${logo()} 1.2.0</span><button id="tourLanguage">${l('English','Français')}</button></div>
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
 const menu=()=>{openModal(l('Aide et à propos','Help and about'),`<div class="about">
  <div class="aboutTitle">${logo()}<div><strong>${l('Atelier vidéo M1','M1 Video Workshop')}</strong><small>Version 1.2.0 · Windows x64</small></div></div>
  ${btn('devices',l('Paramètres · Capteur de vélocité','Settings · Velocity tracker'),'','deviceSettings')}
  <div class="menuList">${btn('tour',l('Visite guidée','Guided tour')+' ↗','','primary')}${btn('manual',l('Aide et raccourcis','Help and shortcuts'))}
   ${btn('readme',l('README · Mode d’emploi','README · User guide'))}${btn('whatsnew',l('Nouveautés de la 1.2.0','What’s new in 1.2.0'))}</div>
  ${btn('ipf-example',l('Essayer les feux IPF · Exemple fictif','Try the IPF lights · Practice case'))}
  <h3>${l('À propos','About')}</h3>
  <section class="releasePanel">
   <div class="spread"><b>${l('Mises à jour','Updates')}</b>${link(root+'/releases/latest',l('Dernière version sur GitHub','Latest release on GitHub'))}</div>
   <p id="updateStatus" role="status"></p>
   <div class="line"><button id="checkVersion">${l('Vérifier maintenant','Check now')}</button>
    <label class="vbtCheck"><input type="checkbox" id="automaticCheck">${l('Vérifier à l’ouverture','Check on startup')}</label></div>
   <p>${l('Sur ce PC, au plus une fois par 24 h à l’ouverture. GitHub reçoit une requête publique avec ton adresse IP, sans tes données d’entraînement. Aucune installation automatique.','On this PC, at most once every 24 hours on startup. GitHub sees a public request with your IP address and no training data. Nothing is installed automatically.')}</p>
  </section>
  <div class="feedbackLink"><span>${l('Une suggestion ou un commentaire ?','Feedback or suggestions?')}</span>${link('https://www.instagram.com/pmgervais/','Instagram · @pmgervais')}</div>
  <p>${l('Un atelier gratuit pour les powerlifters. Les analyses et le carnet restent sur ton ordinateur. Aucun compte requis.','A free workshop for powerlifters. Analysis and notes stay on your computer. No account required.')}</p>
  <p>Copyright © 2026 pierremarcgervais-gif · GPL-3.0-only<br>${l('Versions officielles gratuites. Logiciel fourni sans garantie.','Free official releases. Software supplied without warranty.')}</p>
  <div class="line">${link('/license',l('Licence','License'))}${link('/engagement',l('Engagement','Free releases'))}${link('/tiers',l('Crédits','Credits'))}${link(root,l('Code sur GitHub','Source on GitHub'))}</div></div>`);
  $('#checkVersion').onclick=()=>checkVersion('manual');
  $('#automaticCheck').onchange=e=>checkVersion(e.target.checked?'enable':'disable');
  renderUpdateStatus();
  if(!result&&!pending)checkVersion('status');
 };
 const page=changes=>{
  const blocks=changes?[
   [l('1.2.0 · Début et fin de la poussée','1.2.0 · Press start and end'),l('Dans Mesures, sélectionne une répétition de bench. Début et Fin ouvrent les images qui bornent sa durée. Le suivi distingue un départ progressif, un ralentissement et le maintien en haut. Le tracé doit être continu.','In Measurements, select a bench rep. Start and End open the two frames used for its duration. Tracking distinguishes a gradual start, a sticking point and a top hold. A continuous path is required.')],
   [l('Durée et RepOne','Duration and RepOne'),l('Dans Toutes les montées, ouvre RepOne · Écarts de vitesse. Le bouton du plus grand écart de durée te ramène à la répétition à revoir. Une durée peut être comparée même sans échelle. Pour une fiche déjà enregistrée, utilise Retester le comptage sans enregistrer.','Under All ascents, open RepOne · Velocity differences. Select the largest duration gap to revisit that press. Comparing durations requires no scale. For a saved review, use Recheck count without saving.')],
   [l('1.1.0 · Pauses en haut au bench','1.1.0 · Bench top holds'),l('Dans Mesures, clique sur la durée pour revoir une pause, puis sur Revoir la descente. Le disque doit rester visible près du sommet au moins une seconde entre deux montées. Vérifie toi-même la position des coudes.','In Measurements, select the duration to revisit a hold, then Review descent. The plate must stay visible near the top for at least one second between presses. Check elbow position yourself.')],
   [l('Suivi du disque','Plate tracking'),l('Le suivi vérifie le centre du disque de part et d’autre des changements de direction. Sur barre vide, le compteur recherche aussi une montée après un long arrêt en haut. Utilise les repères pour vérifier la reprise.','Tracking checks the plate center on both sides of a change in direction. For empty bars, the counter also looks for a press after a long top hold. Review the cues to check the restart.')],
   [l('RepOne · Écarts de vitesse','RepOne · Velocity differences'),l('Dans Mesures, sous Toutes les montées, compare les moyennes et les pics. Clique sur le plus grand écart pour revoir la répétition. La vidéo étalonnée et les estimations avec les autres répétitions sont présentées séparément.','In Measurements, under All ascents, compare means and peaks. Select the largest difference to review that rep. Scaled video and estimates based on other reps are shown separately.')],
   [l('Bench · Séries longues','Bench · Long sets'),l('Dans Mesures, vérifie les montées courtes et les reprises. Les repères du manchon sur barre vide servent à retrouver les passages. Reteste le comptage sans modifier une fiche existante.','In Measurements, check short presses and second efforts. Empty-bar sleeve cues help locate each press. Recheck the count without changing an existing review.')],
   [l('21.0.4 · Manchon et cadrage','21.0.4 · Sleeve and framing'),l('Sur une barre sans disque, cherche le cercle ambré près du sommet. Dans Mesures, retrouve les images où le manchon réapparaît. Si le centre sort du cadre au deadlift, le bord supérieur peut aider à repérer la montée. Vérifie les temps proposés. Ces indices ne donnent aucune vitesse vidéo.','With an empty bar, look for the amber ring near the top. In Measurements, jump to frames where the sleeve is visible again. If the hub leaves the frame on deadlift, the upper rim can help locate the pull. Check the suggested times. These cues do not provide video velocity.')],
   [l('21.0.3 · Vue de profil','21.0.3 · Side view'),l('Si le centre du disque disparaît ou si la barre est vide, vérifie les passages proposés. Un repérage approximatif sert uniquement à naviguer dans la série.','If the hub leaves the frame or the bar is empty, check the suggested intervals. Approximate cues are for navigation only.')],
   [l('Estimer la charge · essai','Estimate load · experimental'),l('Dans Mesures, trace une ligne sur les tranches des disques. Vérifie les masses, la barre et les collets avant de reporter le total dans la fiche.','In Measurements, draw a line across the plate edges. Verify each weight, the bar and the collars before transferring the total to set details.')],
   [l('Un MP4 pour les réseaux','Social video export'),l('Ouvre Exporter et vérifie le cadrage. Garde toute l’image ou déplace le cadre. Tu peux empiler les vues et masquer les titres et les tracés. Le fichier est muet et reste sur ton PC.','Open Export and check the framing. Keep the full image or move the crop. You can stack views and hide titles and drawings. The silent file stays on your PC.')],
   [l('Rester en contact','Keep in touch'),l('Dans À propos, ouvre Instagram pour proposer une idée. Tu peux aussi vérifier la dernière version sur GitHub et activer un contrôle facultatif à l’ouverture.','In About, open Instagram to share feedback. You can also check the latest GitHub release or turn on optional startup checks.')],
   [l('21.0.2 · Capteurs','21.0.2 · Trackers'),l('Choisis ton appareil dans Paramètres. Dans Mesures, importe les répétitions ou colle deux colonnes, moyenne puis pic. Chaque capteur conserve ses propres associations.','Choose your device in Settings. In Measurements, import rep data or paste two columns, mean then peak. Each device keeps its own links.')],
   [l('Suivi de face','Front view'),l('Dans Ajuster le suivi, choisis Vue de face. Vérifie les repères proposés ou place un point à la jonction de la barre et du disque. De profil, vérifie le contour dans la loupe. Avec plusieurs disques, utilise Pointer le disque.','Under Adjust tracking, choose Front view. Check the markers or place a point where the bar meets a plate. For side views, verify the outline in the close-up. Use Point to a plate to narrow the search.')],
   [l('21.0.1 · Disque et échelle','21.0.1 · Plate and scale'),l('Vérifie le bord du grand disque dans la loupe. Déplace le centre et ajuste le diamètre en pixels au besoin. Tu peux étalonner sans modifier le suivi. Une vue oblique reste approximative. Les distances tracées passent en cm après calibration.','Check the full plate edge in the close-up. Drag the centre and adjust its diameter in pixels. You can calibrate without replacing your track. Oblique views remain approximate. Calibrated lines display in cm.')],
   [l('Carnet et corbeille','Notebook and trash'),l('Modifie une note sans perdre son instant. Supprimer la déplace dans Carnet → Corbeille, où tu peux la restaurer.','Edit a note without changing its timestamp. Delete moves it to Notebook → Trash, where you can restore it.')],
   [l('Posture et visibilité','Pose and visibility'),l('Les points incertains sont masqués. Dans Repères → Corriger les points, place ou masque une articulation sur l’image en cours. Les corrections manuelles ne déterminent aucun feu IPF.','Uncertain points are hidden. In Markers → Correct landmarks, place or hide a joint for the current frame. Manual edits do not determine IPF lights.')],
   [l('Zoom déplaçable','Pan while zoomed'),l('Double-clique sur un détail, puis fais glisser la vidéo. Maj ou Ctrl + molette ajuste le zoom sous le pointeur. Chaque vue a ses propres commandes. Un second double-clic ramène à 1×.','Double-click a detail and drag to pan. Shift or Ctrl + scroll zooms around the pointer. Each view has its own controls. Double-click again to reset to 1×.')],
   [l('Avec ou sans capteur','With or without a tracker'),l('Menu → Paramètres → Capteur de vélocité. Dans Mesures, garde le CSV RepOne ou associe les vitesses d’un autre appareil par fichier, collage ou saisie. Vérifie la série et les unités.','Menu → Settings → Velocity tracker. In Measurements, use a RepOne CSV or link speeds from another device by file, paste or quick entry. Check the set and units.')],
   [l('Studio de série','Set studio'),l('Trajectoires superpose les montées. Rythme montre les quarts les plus longs. Vitesses compare les moyennes vidéo et celles du capteur en gardant les essais à l’aveugle masqués.','Bar paths overlays the ascents. Pace shows where time adds up. Speeds compares video with your tracker and keeps blind trials hidden.')],
   [l('Commandes, loupe et ralenti','Timing, frame strip and slow motion'),l('Retrouve une commande, revois un motif à 0,25× ou examine le point bas sur trois images. Suivi te ramène à la première rupture du tracé.','Locate a cue, replay a warning at 0.25× or review the bottom across three frames. Tracking takes you to the first break in a path.')],
   [l('Cartes de partage','Share cards'),l('Crée un PNG carré, portrait ou vertical dans Studio → Partager. Les images, la charge, les fichiers et les notes restent privés.','Create a square, portrait or vertical PNG under Studio → Share. Video frames, weight, filenames and notes stay private.')],
   [l('Cadrage et son','Framing and sound'),l('Vérifie les côtés visibles à chaque phase. Dans la vue A, écoute les indices sonores avant de placer une commande. Un bruit seul ne déclenche aucun feu.','See which sides are visible in each phase. In A, listen to suggested sounds before marking a command. Noise alone cannot trigger a light.')],
   [l('Tentatives et caméras','Attempts and cameras'),l('Consigne les tentatives interrompues à part. Aligne deux angles sur le même instant. Retrouve le repère à la réouverture des deux vidéos.','Record interrupted attempts separately. Align two angles at the same instant. Find the saved anchor when both videos are reopened.')],
   [l('Lecture indépendante','Independent review'),l('Fige la prédiction sur une séance de test. La grille vierge ne contient aucune vidéo. Les réponses importées permettent de voir les erreurs et les cas indéterminés par critère.','Freeze a prediction on a test session. The blank form contains no video. Import answers to see errors and abstentions by criterion.')],
   [l('Un feu par répétition','One light per rep'),l('IPF analyse la trajectoire et recherche les articulations visibles autour du départ, du point bas et de la fin. La couleur du feu résume le risque. Le numéro et la couleur de la carte indiquent la règle concernée.','IPF checks the bar path and looks for visible joints near the start, bottom and finish. The light summarizes risk. The card number and colour identify the relevant rule.')],
   [l('Du motif à l’image','From a reason to its frame'),l('Clique sur le motif. Vérifie le tracé du disque ou la position estimée des articulations. Un corps masqué, une seule extrémité de barre ou un mauvais angle limitent la mesure.','Select a reason to review the plate path or the estimated joints. Occlusion, a single plate or a poor angle limit the measurement.')],
   [l('Ta revue reste séparée','Your own review'),l('Place les commandes entendues. L’outil compare ces repères aux mouvements détectés. Tes choix, tes notes et RepOne restent indépendants et le compte rendu distingue les deux lectures.','Mark the commands you hear. The app checks their timing against the detected movements. Your choices, notes and RepOne remain separate and the report distinguishes both reviews.')]
  ]:slides().map(([ch,name,body,tip])=>[ch+' · '+name,body+' '+tip]);
  openModal(changes?l('Nouveautés · 1.2.0','What’s new · 1.2.0'):'README · '+l('Atelier vidéo M1','M1 Video Workshop'),`<div class="stack helpText">${blocks.map(([name,text])=>`<div><h3>${name}</h3><p>${text}</p></div>`).join('')}
  ${changes?'':`<p>${l('Pour protéger tes données, fais une sauvegarde dans Validation avant une mise à jour et garde tes originaux séparément. La sauvegarde ne contient pas les vidéos.','Back up in Validation before upgrading and keep originals separately. Backups do not contain videos.')}</p>${link(language()==='en'?root+'/blob/main/ENGLISH.md':root,l('Guide public sur GitHub','Public guide on GitHub'))}`}
  ${btn('help',l('Retour au menu','Back to menu'))}</div>`);
 };
 return {menu,tour,page,first(){try{if(localStorage.getItem(stamp))return}catch{}tour()}};
}

// A synthetic trajectory exercises the same rules as the reader, without editing a film.
export function practice(lift='squat',mode='dip'){
 const t=Array.from({length:121},(_,i)=>i/30);
 const points=t.map((_,i)=>[35,360-i*2,1]);
 const r={start:10,bottom:40,push:52,top:95,status:'complete',events:{}};
 if(mode!=='smooth')for(const [i,y] of [4,9,14,18,15].entries())points[68+i][1]=points[67][1]+y;
 if(mode==='lost')points[70]=null;
 const p={info:{pts:t,h:720},state:{lift,points,segments:[r],marks:[]},index:0,meta:{simulation:true}};
 const result=assess(p,r);
 const motion=result.rows[0];
 return {points,result,motion,code:checks(lift).find(c=>c.key===motion.key)?.code};
}
export function exampleWindow(openModal,lift='squat',mode='dip'){
 const {points,result,motion,code}=practice(lift,mode);
 const menu=(options,choice,type)=>`<div class="toolLine">${options.map(([id,label])=>`<button data-act="ipf-example" data-lift="${type==='lift'?id:lift}" data-mode="${type==='mode'?id:mode}" aria-pressed="${choice===id}">${label}</button>`).join('')}</div>`;
 let path='',move=true;
 for(let i=52;i<=95;i++){
  const q=points[i];if(!q){move=true;continue}
  path+=(move?'M':'L')+(16+(i-52)*8)+' '+(q[1]-154)*1.45;move=false;
 }
 const reason=mode==='lost'?l('Il manque une image de suivi. L’atelier suspend son avis.','A tracking sample is missing. The tool withholds a verdict.'):
 mode==='smooth'?l('Le disque monte sans recul visible. La posture et les commandes restent inconnues.','No visible plate reversal. Posture and cues remain unknown.'):
 lift==='bench'?l('Au bench, la règle vise la barre entière. Un disque ne permet pas de vérifier l’autre côté.','At the bench, the rule concerns the whole bar. One plate cannot establish what happened on the other side.'):
 l('Un recul net en pleine montée mérite une relecture. Le feu représente le risque. La carte précise la règle.','A sustained downward movement in mid-ascent merits review. The light signals risk and the card identifies the rule.');
 const flag=['check','red'].includes(motion.level);
 openModal(l('Essayer les feux IPF','Try the IPF lights'),`<div class="ipfLab stack">
 <div class="kicker">${l('EXEMPLE FICTIF · AUCUN ENREGISTREMENT','PRACTICE CASE · NOTHING SAVED')}</div>
 <p>${l('Compare le même tracé sur trois mouvements. Change ensuite la qualité du suivi.','Compare one path across the three lifts. Then change the track quality.')}</p>
 ${menu([['squat','Squat'],['bench','Bench'],['deadlift','Deadlift']],lift,'lift')}
 ${menu([['dip',l('Recul','Reversal')],['smooth',l('Montée régulière','Steady ascent')],['lost',l('Suivi perdu','Tracking lost')]],mode,'mode')}
 <svg viewBox="0 0 376 170" role="img" aria-label="${l('Hauteur du disque simulé','Simulated plate height')}"><path d="M16 24H360M16 80H360M16 136H360" stroke="#384853" stroke-dasharray="4 5"/><path d="${path}" fill="none" stroke="#c0ef76" stroke-width="3.5" stroke-linejoin="round"/>
 ${flag?`<circle cx="${16+(motion.frame-52)*8}" cy="${(points[motion.frame][1]-154)*1.45}" r="6" fill="#ffbd72" stroke="#171c21" stroke-width="2"/>`:''}</svg>
 <div class="autoTitle"><span class="autoLight ${result.status}"></span><strong>${textLight(result.status)}</strong>${flag?card(code):''}</div>
 <p>${motion.reason}</p><p>${reason}</p></div>`);
}
