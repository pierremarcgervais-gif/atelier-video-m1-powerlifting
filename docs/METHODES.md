# Comment lire les mesures de M1

[English summary](#english-summary)

## Vérifier le compte et le suivi

Le compteur propose des passages à partir de la vidéo. Vérifie le début de la poussée et le sommet de chaque montée, surtout près du décrochage et du retour aux supports. Le total exclut les passages courts. Un compte exact ne garantit pas que chaque repère est placé à la bonne image.

Quand une barre vide ou un cadrage serré empêche un suivi fiable du centre, un cercle ambré ou le bord du disque peut aider à parcourir la vidéo. Ces repères n’alimentent ni la distance ni la vitesse. Une vitesse exige un tracé vérifié et une échelle adaptée.

## Départ et fin de la poussée au bench

L’atelier utilise les positions du disque et les horodatages de la vidéo pour affiner les limites de chaque poussée proposée. Il cherche la fin de l’arrêt en bas et le premier sommet en haut. Si le suivi manque de continuité ou de confiance, les limites initiales restent en place. L’affinage ne consulte aucune mesure RepOne et ne change pas le nombre de répétitions.

Vérifie sur la vidéo le moment où la barre quitte la poitrine et celui où elle cesse de monter. Un maintien bras tendus peut durer plusieurs secondes avant la descente suivante. Inclus seulement la montée dans le temps de poussée. Pour une même hauteur parcourue, inclure une partie de cette attente réduit la vitesse moyenne calculée.

Si le disque disparaît, si la caméra bouge ou si le passage commence hors cadre, laisse la mesure en attente. Le mouvement observé à une extrémité de la barre ne permet pas de conclure que les deux coudes étaient verrouillés. Pour comparer avec un capteur, vérifie d’abord la série, l’ordre des répétitions et l’échelle. Même avec une durée voisine, les appareils peuvent avoir repéré des images de départ et de fin différentes.

## Exporter les vitesses

- [Vitruve Athlete](https://support.vitruve.fit/how-to-export-the-training-history-1) propose un CSV par exercice et par journée. [Vitruve Teams](https://support.vitruve.fit/export-training-history-vitruve-teams) propose CSV ou Excel selon la formule.
- Dans [GymAware Cloud](https://gymaware.zendesk.com/hc/en-us/articles/115001477352-Exporting-data-from-the-GymAware-Cloud), sélectionne les séries de la séance et les mesures à exporter par répétition.
- La [FAQ de STANCE](https://stancefitness.co/pages/faq-frequently-asked-questions) indique que l’export est prévu pour 2027. La saisie rapide permet déjà d’utiliser les valeurs affichées dans l’application.

Le lecteur générique fonctionne localement. Il ne se connecte à aucun compte de capteur. Les exemples de tableaux tiers utilisés pour les tests sont synthétiques. Vérifie les en-têtes proposés, notamment si ton logiciel change de version. Pour un fichier XLS ou un rapport par série, copie les valeurs individuelles et les en-têtes depuis le tableur. Une moyenne de série seule ne permet pas de retrouver les vitesses individuelles.

1. Choisis un tableau d’au plus 8 Mo et 20 000 lignes. Les CSV peuvent utiliser la virgule, le point-virgule ou la tabulation. Dans un classeur XLSX, choisis une feuille visible. Remplace les formules par leurs valeurs avant l’import.
2. Choisis la ligne d’en-tête et vérifie les colonnes. Chaque ligne doit décrire une répétition. Les numéros individuels doivent se suivre à partir de 0 ou 1. Sans numéros, l’ordre des lignes fait foi. Si les séries ne sont pas identifiables, colle une seule série à la fois.
3. Vérifie que la vitesse correspond à la moyenne concentrique ou au pic. L’unité choisie s’applique aux deux colonnes. Le lecteur convertit m/s, cm/s, mm/s, ft/s et km/h en m/s. La vitesse moyenne propulsive mesure une phase différente.
4. Sépare les athlètes, séances, charges, exercices et séries dans l’aperçu. Vérifie le nombre et l’ordre des répétitions, puis confirme. L’atelier conserve les valeurs liées, les repères et l’identité de la vidéo. Le tableau d’origine et les autres lignes restent hors de la bibliothèque. Le CSV natif RepOne suit son propre processus local.
5. Une modification du mouvement, des bornes de montée ou de la fiche peut suspendre l’association. Vérifie avant de remplacer les mesures. Un capteur et la vidéo peuvent découper la montée différemment. Leurs écarts ne prouvent pas à eux seuls une erreur de mesure.

## Studio de série

Les courbes représentent le centre du disque suivi dans l’image. La poussée est l’origine. Chaque montée est divisée par sa hauteur verticale et les deux axes utilisent la même échelle. À un instant donné, le point suit l’image disponible la plus proche. La courbe terminée n’est pas extrapolée. La largeur est l’écart horizontal extrême. La dérive est la différence entre les extrémités.

Un tracé exploitable nécessite au moins cinq images, des points présents, une confiance de suivi suffisante, des instants strictement croissants et aucun intervalle de plus de 120 ms. Les sauts de position et les montées trop courtes suspendent la comparaison. Ces conditions sont des choix de mesure. La visibilité d’une articulation doit être vérifiée séparément.

Rythme interpole les premiers passages à 25 %, 50 % et 75 % de la hauteur. Le dernier intervalle se termine au repère de fin. Le plus grand retard est signalé si la différence dépasse la somme des deux plus longs intervalles d’image locaux des montées comparées. Un déplacement de caméra fausse ces comparaisons.

Vitesses utilise la hauteur vidéo étalonnée divisée par la durée de poussée. La vitesse estimée du modèle reste disponible dans Mesures. La perte est 100 × (1 − moyenne actuelle / meilleure moyenne observée jusque-là pour la même source). L’écart est la vidéo moins le capteur, sur des paires complètes. Une différence de comptage supprime les paires. L’analyse des commandes compare les repères confirmés et garde une marge d’une image à chaque extrémité.

## Estimation du 1RM par l’effort

Dans **Performance → Calculateur RPE**, décris une série terminée et sa difficulté. Tu peux ensuite changer la cible sans toucher à tes enregistrements. Pour une série de 3 répétitions à 100 kg, RPE 8, on suppose qu’il restait 2 répétitions. Quatre répétitions séparent cet effort d’un single maximal. Le scénario central donne 112 kg, avec une plage illustrative de 108 à 116 kg.

- Réserve estimée = 10 − RPE.
- 1RM estimé = charge × [1 + coefficient × (répétitions − 1 + réserve)].
- Le coefficient central est 3 %. Les bornes de 2 et 4 % montrent la sensibilité du résultat à ce choix. Ce sont des hypothèses de calcul. Cette plage ne mesure aucune probabilité.
- La plage pour une charge cible combine les extrêmes du 1RM et du coefficient. Une série notée 10 ne suppose aucune réserve.
- Limites de calcul dans la version 3.0 · RPE de 5 à 10, 1 à 10 répétitions, 12 au plus en incluant la réserve. La tendance utilise la médiane de chaque journée puis la médiane des trois dernières journées disponibles. La variation compare les deux dernières journées.

Les records et objectifs de compétition se saisissent séparément. Additionner trois records personnels ne constitue pas un total officiel réalisé le même jour. Les estimations dépendent du jugement de l’athlète. Garde ton programme comme référence.

## Charge et vitesse

Une bibliothèque correspond à un athlète. Dans la fiche, indique la variante précise. Par exemple, distingue un sumo classique d’un sumo avec pause sous le genou. Le champ de variante et le contexte ne modifient pas le libellé d’association RepOne. Si tu regroupes plusieurs personnes ou variantes, la courbe perd son sens.

1. Choisis une source. **RepOne** retient uniquement une correspondance unique ou la série choisie, avec le bon nombre de répétitions. Une même série de capteur ne sert qu’une fois à la courbe. **Vidéo calibrée** exige des montées confirmées complètes, une échelle et un suivi continu. M1 prend le déplacement vertical du point suivi divisé par la durée entre le début et la fin de la montée. Les estimations corrigées avec un capteur restent à part. Les essais en aveugle et les simulations du lecteur sont exclus.
2. Le premier mouvement de chaque série donne la vitesse concentrique moyenne. La perte compare la dernière répétition à la plus rapide de la série. Une dernière répétition aussi rapide que la meilleure donne 0 %.
3. À chaque charge, la courbe retient la médiane des vitesses. M1 prend la médiane des pentes entre les points, puis celle des ordonnées à l’origine. Le calcul inverse propose la charge correspondant à une vitesse située dans la plage ajustée. Il faut au moins quatre charges sur trois jours, une étendue de charge d’au moins 10 % de la plus lourde, une baisse ajustée d’au moins 0,06 m/s et R² ≥ 0,60. Ces garde-fous sont propres au logiciel. Un bon ajustement ne garantit pas la précision de la prochaine estimation.
4. Pour l’estimation du 1RM par vitesse, il faut aussi des singles réellement cotés RPE 10 sur deux journées distinctes ou plus. La vitesse terminale est la médiane des médianes journalières de ces singles. Le résultat reste masqué s’il s’écarte de plus de 10 % de la charge la plus lourde observée. N’organise pas de test maximal pour remplir un champ.
5. Le diagnostic d’erreur retire chaque journée à tour de rôle. Il faut au moins trois charges restantes, R² ≥ 0,50 et trois prédictions situées dans la plage des charges restantes pour afficher la médiane des erreurs absolues. Cette vérification rétrospective peut employer des séances plus récentes. Elle reste distincte de **Validation**, qui fige des prévisions avant de dévoiler RepOne.

## Estimation du RPE

Donne ton propre RPE en premier, puis choisis la date dans le tableau. L’estimation rapproche la vitesse moyenne de la dernière répétition de tes cotations antérieures, à deux répétitions près en longueur de série. Elle demande quatre journées antérieures, trois niveaux de RPE, une variation de vitesse d’au moins 0,06 m/s et une relation décroissante de R² ≥ 0,50. M1 arrondit au demi-point et garde la plage déjà observée de vitesse. Si les conditions manquent, un tiret apparaît. Un repère historique peut montrer une série antérieure de même longueur à moins de 0,05 m/s environ. C’est une observation distincte de la prédiction.

## Revue IPF expérimentale

Un seul disque ne représente pas les deux extrémités de la barre. Le suivi repose sur les horodatages et la continuité de la trajectoire. Les articulations sont des projections estimées en deux dimensions. Au moins trois images stables sont nécessaires. Les seuils logiciels ne sont pas des normes IPF.

Les sons sont mesurés sur la piste locale et rapprochés des phases du geste. Aucun échantillon n’est transmis. Les interruptions possibles restent des hypothèses. Deux vues liées utilisent un décalage constant, sans correction de la dérive des horloges.

Dans la validation indépendante, les alertes regroupent les feux rouges et ambre. La couverture est la part des critères lisibles par la personne sur lesquels le logiciel se prononce. Les omissions incluent les fautes constatées lors d’une abstention. Les séances utilisées pour les réglages ne doivent pas servir à donner un taux de précision indépendante.


Le [règlement technique officiel IPF applicable au 1er mars 2026, v3](https://www.powerlifting.sport/fileadmin/ipf/data/rules/technical-rules/english/2026_IPF_Technical_Rulebook__effective_01_March_2026__v3.pdf) décrit les signaux et les cartes aux pages 10 à 12 et les mouvements à partir de la page 20. Vérifie la [version en vigueur pour ta compétition](https://www.powerlifting.sport/rules/codes/info/technical-rules).

| Mouvement | Signaux à écouter | Carte 1 rouge | Carte 2 bleue | Carte 3 jaune |
| --- | --- | --- | --- | --- |
| Squat | Squat → Rack | Profondeur insuffisante | Départ ou fin non verrouillés, redescente ou double rebond | Commandes, déplacement des pieds, assistance ou perte de contrôle |
| Bench | Start → Press → Rack | Contact de barre ou profondeur des deux coudes | Verrouillage ou redescente de la barre entière | Signaux, position et contacts, élan ou aide |
| Deadlift | Down, sans commande de départ | Position finale, épaules ou genoux | Redescente pendant le tirage, appui sur les cuisses | Signaux, pieds ou retour au sol sans contrôle des deux mains |

Clique sur **Commandes et immobilité** et place chaque signal audible sur son image. L’atelier ne reconnaît pas la voix de l’arbitre. La durée près du bas au bench n’établit ni le contact ni l’immobilité. Le règlement ne fixe pas une durée minimale de pause. Vérifie la profondeur des deux côtés et la barre entière. Au deadlift, distingue le tassement permis en fin de tirage d’une redescente.

Les alertes de tracé, de temps, d’angle apparent et de hauteur reposent sur des tolérances logicielles. Par exemple, la revue signale une flexion apparente sous 158° sur les repères articulaires disponibles ou un décalage de commande de plus de 60 ms. Ce ne sont pas des limites IPF. Les estimations de posture ne localisent pas avec certitude le pli de hanche ou les surfaces articulaires réglementaires.

L’analyse signale automatiquement un risque possible. Le second feu rouge reprend un risque que tu as coché. Le blanc demande une répétition confirmée, les signaux placés, une chronologie cohérente et tous les critères visibles cochés conformes. Un doute ou une partie masquée laisse la revue ouverte. La carte précise le motif à examiner. Une seule caméra fournit un seul point de vue. L’application indépendante n’est pas un système d’arbitrage officiel et ne reproduit pas tous les motifs de refus.

## Repères de conception et limites

Les comparaisons s’appuient sur les fonctions décrites par [Stance](https://stancefitness.co/products/stance), [RepOne Personal](https://play.google.com/store/apps/details?id=com.reponestrength.personal), [Vitruve](https://support.vitruve.fit/how-to-estimate-the-1rm) et [GymAware](https://gymaware.com/predictive-1rm-report/). Seul l’import CSV RepOne est intégré. Les calculs de M1 sont indépendants de ceux de ces produits.

Les différences entre athlètes et mouvements justifient un profil individuel. Voir [Helms et coll. sur le RPE et la vitesse des trois mouvements](https://pubmed.ncbi.nlm.nih.gov/27243918/) et [la revue des prédictions de 1RM par la relation charge-vitesse](https://pubmed.ncbi.nlm.nih.gov/37493929/). Ces publications ne valident pas les coefficients de cette application.

## English summary

### Bench press timing

The app uses plate positions and video timestamps to refine each proposed press. It looks for the end of the pause at the bottom and the first crest at the top. Gaps or low tracking confidence can leave the original markers in place. This refinement uses no RepOne readings and does not change the rep count.

Review the frame where the bar leaves the chest and the frame where it stops rising. A top hold may last several seconds before the next descent. Count only the ascent when timing the press. For the same bar travel, including part of that hold lowers the measured mean velocity.

If the plate disappears, the camera moves or the rep starts out of frame, leave the measurement unconfirmed. Following one end of the bar cannot establish lockout at both elbows. For a tracker comparison, check the set, rep order and scale first. Similar durations can still correspond to different start and end frames.

Check each suggested start and top, especially around unracking and reracking. Short intervals do not count as complete reps. An accurate total does not guarantee accurate timing. The amber sleeve ring and upper rim cues support navigation only. Use a verified centre trace and scale for video speed.

Use per-rep CSV, TSV or XLSX with headers, up to 8 MB and 20,000 rows. Paste the values of spreadsheet formulas. Map a mean concentric velocity or peak column and check the units. Choose one set. Rep numbers start at zero or one. Without rep numbers, file order is used. Each retained ascent needs one reading. Propulsive velocity and set summaries cannot stand in for per-rep means. External tracker profiles use a configurable table reader tested with synthetic examples. RepOne retains its native import. Only confirmed readings and their video association are saved for other devices.

Select a single athlete, lift, variation and source. Video means require calibration and confirmed reps. RepOne sets must be uniquely matched or selected. The effort calculator uses load × [1 + 0.03 × (reps − 1 + 10 − RPE)]. A 2–4% range shows sensitivity to that assumption. The load curve uses median first-rep velocities and median pairwise slopes. At least four loads across three days are required. A velocity-based 1RM also needs rated maximal singles on two days. RPE comparison uses last-rep velocity and prior days only, after your rating. Missing estimates are intentional.

Mark the commands that you heard. Motion alerts and angles invite a closer look. Automatic red flags a possible risk. The manual light reflects your own review and a card identifies the reason. White requires a confirmed rep, cues and all checks passed. With an obstructed view leave the check open. The app cannot rule on a lift or prescribe training.
