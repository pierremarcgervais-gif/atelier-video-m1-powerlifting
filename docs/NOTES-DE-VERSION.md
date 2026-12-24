# Atelier vidéo M1 · 1.2.0

La 1.2.0 inclut les améliorations de la 1.1.0, diffusée uniquement en essai local.

## 1.2.0 · Chronométrage des poussées au bench

Au bench, l’atelier cherche la dernière image stable avant que la barre remonte et le premier sommet de la poussée. Si la barre bouge légèrement pendant une longue pause bras tendus, la fin de la poussée peut précéder le point le plus haut de la pause.

Dans **Mesures**, choisis une répétition. Sous **Poussée**, clique sur **Début** puis sur **Fin** pour voir les deux images utilisées pour calculer la durée. Dans **Bench · Montées retenues**, clique sur la durée d’une pause en haut, puis sur **Revoir la descente** pour passer à la répétition suivante. Sur une fiche existante, utilise **Retester le comptage sans enregistrer** pour vérifier les propositions en conservant tes repères.

Tu utilises RepOne ? Choisis la bonne série et vérifie l’ordre des répétitions. Dans **Toutes les montées → RepOne · Écarts de vitesse**, repère **Durée de poussée**. Clique sur l’écart maximal pour revoir la répétition concernée. Cette comparaison fonctionne même sans échelle. RepOne fournit une durée, sans situer séparément les deux images dans ta vidéo.

### English 1.2.0

Version 1.2.0 includes the changes from the local 1.1.0 preview.

For bench presses, the app looks for the last steady frame before the bar starts rising and the first crest of the press. If the bar drifts during a long hold at arm’s length, the press may end before the highest point of that hold.

In **Measurements**, choose a rep. Under **Press**, select **Start** and **End** to see the two frames used to calculate the duration. In **Bench · Counted presses**, select a top hold duration, then **Review descent** to move to the next rep. On a saved review, use **Recheck count without saving** to inspect the suggestions while keeping your markers.

Using RepOne? Choose the matching set and check the rep order. Find **Press duration** under **All ascents → RepOne · Velocity differences**. Select the largest gap to review that rep. You can compare durations without a scale. RepOne gives you a duration without identifying the individual start and end frames in your video.

## 1.1.0 · Édition locale

Dans **Mesures → Bench · Montées retenues**, **Pauses en haut** signale les moments où la barre reste près du sommet pendant au moins une seconde avant de redescendre. Choisis une durée pour revoir le début de la pause, puis **Revoir la descente** pour retrouver la répétition suivante.

L’atelier cherche ces pauses entre deux montées retenues, avec un disque visible et un suivi continu. Le temps affiché concerne la barre en haut du mouvement. Il ne mesure pas la pause sur la poitrine et ne confirme pas le verrouillage des coudes. Une perte de suivi peut empêcher l’affichage d’une pause.

Sur les séries longues, l’atelier compare les images entre deux vues nettes du disque. S’il perd la barre, il peut reprendre le suivi en gardant une taille de disque plus constante. Sur barre vide, après une pause en haut, le compteur vérifie aussi dans quel ordre la barre est passée par les points bas et les points hauts. Si la barre sort du cadre ou disparaît derrière le rack, vérifie le nombre de répétitions sur la vidéo complète. Quand le suivi dans les deux sens confirme le mouvement sur un passage court, l’atelier peut rétablir le comptage. Si des points manquent, la vitesse de cette répétition reste indisponible.

Dans **Mesures → Toutes les montées → RepOne · Écarts de vitesse**, compare la vitesse moyenne et le pic indiqués par RepOne avec les valeurs de la vidéo étalonnée. L’atelier présente à part les estimations fondées sur les autres répétitions. Pour chaque mesure, tu peux consulter l’écart absolu moyen, le biais et l’écart maximal. Clique sur ce dernier pour revoir la répétition concernée. La comparaison exige un suivi sans fragilité signalée, la bonne série RepOne et un nombre de répétitions identique.

### English 1.1.0

This local build is based on the 1.0.0 public release.

In **Measurements → Bench · Counted presses**, **Top holds** highlights intervals when the bar stays near the top for at least one second before coming back down. Choose a duration to review the start of the hold, then **Review descent** to jump to the next rep.

The app looks for holds between two counted presses when it can track the visible plate continuously. The time shown applies to the bar near the top. It does not measure the pause on the chest or confirm elbow lockout. A tracking gap can prevent a hold from appearing.

During long sets, the app compares frames between two clear views of the plate. If it loses the bar, it can retry tracking with a more consistent plate size. After a top hold on an empty bar, the counter also checks the order of the low and high points between reps. If the bar leaves the frame or disappears behind the rack, check the count against the full video. If tracking a short segment forward and backward confirms the direction of motion, the app can restore the rep count. If tracking points are missing, velocity remains unavailable for that rep.

Open **Measurements → All ascents → RepOne · Velocity differences** to compare mean and peak velocities from RepOne with those from calibrated video. Estimates based on the other reps appear separately. Each metric shows the mean absolute difference, bias and largest difference. Click the largest difference to revisit that rep. Comparison requires a track with no reliability warnings, a matching RepOne set and the same rep count.

## 1.0.0 · Bench

Sur une série longue de bench, un retour vers le haut peut passer inaperçu quand le mouvement devient moins net. L’atelier compare les positions basses et hautes à celles des autres répétitions de la même vidéo. Il recherche les passages courts et les montées oubliées entre deux répétitions. Une pause seule ne suffit pas à créer une répétition.

Dans **Mesures**, choisis **Retester le comptage sans enregistrer**. Revois les passages proposés, puis vérifie le décrochage et le retour aux supports. Le cercle ambré près du manchon reste un repère visuel. Il ne suffit pas pour calculer une vitesse.

Dans **Mesures → Bench · Montées retenues**, passe au premier passage, à chaque cinquième passage et au dernier. Les boutons avec un point d’interrogation signalent un passage court ou partiel. Si la barre redescend avant une nouvelle poussée, compare **Reprise possible** et **Retour en haut** quand ces repères apparaissent. La reprise reste séparée du temps mesuré.

### English

A slow or less visible press can be missed during a long bench set. The app compares low and high positions with other reps in the same video. It rechecks short intervals and looks for missed presses between reps. A pause alone cannot add a rep.

In **Measurements**, choose **Recheck count without saving**. Inspect the suggested intervals, then check the unrack and rerack. An amber ring near the sleeve is a visual cue. It cannot establish bar velocity on its own.

In **Measurements → Bench · Counted presses**, jump to the first interval, every fifth interval or the last one. A question mark flags a short or partial press. If the bar dips before a second effort, compare **Possible second effort** and **Return to top** when these markers appear. The extra time stays separate.

## Versions de développement

## 21.0.4 · Suivi du manchon

Quand le centre du disque quitte le cadre au deadlift, le haut du disque peut aider à retrouver les montées. Sur une barre sans disque, le cercle ambré indique un manchon probable. Dans Mesures, revois le départ, le sommet et les images où le repère réapparaît. Ces indices servent au découpage uniquement. Pour mesurer une vitesse, filme le centre de la barre sur toute la course et vérifie ton étalonnage. Tu peux aussi retester le comptage sans modifier la fiche.

## 21.0.3 · Détection de profil

Le suivi de profil cherche aussi le bord supérieur du disque ou un repère près du manchon. Quand le centre est incertain, seuls des passages à vérifier sont proposés. Dans Mesures, estime la charge en vérifiant la barre, les disques et les collets. Dans Exporter, vérifie le MP4 muet avant de le créer. Tu peux recadrer, empiler les vues et masquer les tracés.

## 21.0.2 · Capteurs et vue de face

- Dans Menu → Paramètres, choisis le capteur. Dans Mesures, ouvre Associer des vitesses. Sélectionne le fichier par répétition et confirme la série filmée. Vérifie les unités et l’ordre.
- Les profils GymAware, Vitruve, FLEX et Enode acceptent les tableaux CSV, TSV et XLSX compatibles. Les en-têtes peuvent varier selon la version et le fabricant. Évite les résumés, les données excentriques et la vitesse propulsive.
- STANCE ouvre la saisie rapide. Une ligne par répétition permet de saisir une moyenne, un pic ou les deux. Les autres profils proposent aussi la saisie rapide.
- Les fichiers JSON de répétitions GymAware et les séances détaillées Vitruve accompagnées de leurs catalogues de métriques et d’unités peuvent se lire localement. Aucune clé API requise dans l’atelier. Aucune synchronisation avec un compte externe.
- Dans Ajuster le suivi, Pointer le disque limite la recherche à la cible choisie quand plusieurs disques sont visibles. Vue de face propose deux points à vérifier sur la barre. Choisis le côté le plus net ou place un point à la main. Vérifie ensuite que le point reste sur la barre.
- Menu → À propos offre un lien pour les suggestions sur Instagram et un autre vers les versions GitHub. Le bouton de vérification consulte la dernière version stable. La vérification à l’ouverture est facultative, désactivée par défaut et limitée à une fois par jour. GitHub voit ton adresse IP, sans tes données d’entraînement. Aucune installation automatique.

## 21.0.1 · Mesures et annotations

- Vérifie le bord extérieur du disque et ajuste son diamètre en pixels avant de confirmer l’échelle. Tu peux aussi étalonner sans modifier la trajectoire. Un disque oblique reste une approximation.
- Les segments utilisent les centimètres dès que la vue est étalonnée. Sans étalonnage, la mesure reste en pixels.
- Le carnet permet de modifier une note et de la restaurer depuis la corbeille. Une recherche vide propose de retirer le filtre.
- Dans Repères, les angles incertains sont masqués. Place, masque ou réinitialise les points sur une image. La visibilité estimée ne garantit pas la précision.
- Un rappel près du zoom indique comment revenir à 1× par double-clic.

## V21 · Zoom et capteurs

- Fais glisser la vidéo agrandie et utilise la molette avec Maj ou Ctrl. Reviens au centre ou au cadre entier dans chaque vue.
- Choisis Vidéo seule, RepOne, Vitruve, GymAware, STANCE ou Autre capteur. Le réglage reste sur le PC.
- Associe un tableau par répétition ou des valeurs saisies à la main. Les colonnes, les unités, l’ordre et le nombre de répétitions sont vérifiables avant l’enregistrement.
- Retrouve les mesures dans Mesures, Studio, Performance et les exports. Les moyennes des différents profils restent séparées. Le calcul historique étalonné sur RepOne est inchangé.
- Sauvegarde ton profil dans Validation avant la mise à jour. L’installateur Windows est non signé. La distribution officielle reste gratuite sur GitHub.

## Studio de série

- V11 · Repère les images de suivi manquantes, les sauts et les interruptions de temps.
- V12 · Superpose les trajectoires après alignement des départs de montée.
- V13 · Compare le temps passé dans chaque quart de hauteur.
- V14 · Mesure la perte de vitesse par source et les écarts vidéo et RepOne.
- V15 · Consulte les commandes confirmées et les marges des repères.
- V16 · Revois les alertes IPF prioritaires à 0,25×.
- V17 · Examine le point bas ou le verrouillage sur trois images avec la loupe.
- V18 · Crée un PNG de tes trajectoires en 1:1, 4:5 ou 9:16.
- V19 · L’installateur vérifie les composants avant de remplacer les fichiers de l’application. Le constructeur accepte un profil de signature optionnel.
- V20 · Déplace le curseur des trajectoires pour comparer deux hauteurs au même instant. Visite guidée en huit étapes. Les sources incluent le processus de construction sur GitHub.

La V20.0.0 regroupe ces étapes locales dans une seule version publique. La version 2.0 du calcul de vitesse reste inchangée. L’installateur Windows est non signé.

## English

V21 adds per-view panning and pointer-centered zoom. Choose Video only or your tracker. Use the native RepOne CSV or map per-rep files, paste a table or enter speeds for other devices. Check units and rep order before linking. Sources are kept separate.

The Set studio compares bar positions at a shared elapsed time, breaks down each ascent by height quarter and separates video from sensor values. Review cue timing, open a slow-motion alert or use the three-frame strip. Export a video-free PNG. The Windows installer is unsigned. Back up your profile before updating.

## Depuis la V3


### Relecture IPF

1. Dans **Menu → Essayer les feux IPF**, change de mouvement, puis simule une perte du suivi. Cette démonstration n’ouvre aucun fichier personnel.
2. Choisis une vidéo, sa variante, son contexte et sa charge. Vérifie la répétition et le tracé. L’onglet **IPF** repère les risques possibles. Clique sur un motif, revois le passage à 0,25× et prépare une note.
3. Consulte **Qualité du cadrage**. Un côté masqué reste incertain. Dans **Audio**, écoute les passages proposés sur la piste de A avant de confirmer la commande. Un signal sonore peut être un bruit de salle. Le logiciel ne reconnaît pas les mots.
4. Ajoute une tentative interrompue dans **Tentatives**. Le choix de la série RepOne et les numéros des répétitions complètes restent en place.
5. Pour deux caméras, ouvre **Deux angles**. Sélectionne le même essai dans A et B, puis le même instant dans chaque vue. Lie les images et vérifie le décalage. Les deux appréciations restent distinctes.
6. **Validation indépendante** fige une seule prédiction par vidéo. Utilise une séance tenue à part. Une autre personne doit lire la vidéo sans les résultats, remplir la grille HTML et enregistrer les réponses JSON. Importe ce fichier dans l’atelier. L’import définitif se fait une seule fois.

L’aide IPF est expérimentale. Rouge indique un risque, ambre un point à vérifier et gris des critères ouverts. Le blanc exige ta revue complète. L’absence d’alerte ne garantit pas la conformité. La précision sportive reste à établir indépendamment.
