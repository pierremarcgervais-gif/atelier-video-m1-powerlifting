# Atelier vidéo M1 · 1.0.0

**1.0.0 · Première version de production.** La numérotation repart à 1 après la série de développement V21. Cette version réunit les améliorations des éditions intermédiaires. Garde ton installation actuelle. Avant de lancer le nouvel installateur, sauvegarde tes fiches dans **Validation** et mets tes originaux et tes exports à part.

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
