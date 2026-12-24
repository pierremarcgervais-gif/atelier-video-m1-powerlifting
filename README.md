# Atelier vidéo M1 · 1.0.0

**Revois ton squat, ton bench et ton deadlift sur Windows.** Aligne deux répétitions au départ de la poussée, repère où la barre ralentit et note ce que tu veux vérifier à ta prochaine séance.

**[Télécharger la version 1.0.0 pour Windows x64](https://github.com/pierremarcgervais-gif/atelier-video-m1-powerlifting/releases/download/v1.0.0/Cadeau-de-Noel-Atelier-Video-M1-1.0.0.zip)** · [Fichiers et empreintes](https://github.com/pierremarcgervais-gif/atelier-video-m1-powerlifting/releases/tag/v1.0.0) · [English guide](ENGLISH.md)

Gratuit · Français et anglais · Sans compte · Analyse locale · GPL-3.0-only

> **Tu utilises la V21 ?** La 1.0.0 est la première version de production. Elle prend la suite des versions de développement. [Mettre à jour en conservant sa bibliothèque](#depuis-la-v21).

![Deux montées simulées à 0,620 seconde. La première a atteint 68 % de sa hauteur et la seconde 40 %.](docs/Studio.png)

## Installer et essayer la simulation

1. Télécharge le **ZIP complet** ci-dessus. Les liens « Source code » de GitHub servent à reconstruire l’application.
2. L’installateur Windows est **non signé**. Garde les protections de Windows actives et [vérifie le fichier et son origine](docs/SIGNATURE.md). N’ouvre pas l’exécutable en cas de doute.
3. Choisis **Extraire tout** dans Windows. Ouvre **BIENVENUE.html** dans le dossier extrait, puis lance **Atelier-Video-M1-1.0.0-Windows-x64.exe**. Clique sur **Installer**, puis **Ouvrir**. La première installation télécharge et vérifie environ 150 Mo de composants.
4. Utilise Chrome ou Edge. Dans la bibliothèque, choisis **Essayer la simulation**, puis **Studio → Trajectoires**. Déplace le curseur à 0,620 s. Clique sur un pourcentage pour retrouver l’image de cette répétition. Ouvre **Rythme** pour voir combien de temps prend chaque quart de la montée.

## Depuis la V21

**Pourquoi 1.0.0 après 21.0.0 ?** Le numéro repart à 1 pour la première édition de production. Cette édition réunit les améliorations de la V21 et les [nouveautés des versions intermédiaires](docs/NOTES-DE-VERSION.md). Télécharge-la depuis cette page. La V21 publique ne signale pas cette transition.

**Dois-je désinstaller l’ancienne version ?** Garde ton installation. Dans **Validation**, crée une sauvegarde de tes fiches. Conserve une copie de tes originaux et exports à part. Attends la fin de l’enregistrement, ferme l’atelier et sa fenêtre de commande, puis lance le nouvel installateur depuis le ZIP extrait. Depuis le même compte Windows, choisis **Mettre à jour**. L’installation réutilise `%LOCALAPPDATA%\AtelierVideoM1`.

**Comment vérifier la mise à jour ?** Relance ton raccourci habituel et vérifie **1.0.0** dans **Menu → À propos**. Ouvre une fiche connue et vérifie tes notes et les données de ton capteur. Si une autre version apparaît, ferme l’ancienne fenêtre de commande avant de rouvrir l’atelier. Garde tes sauvegardes.

**Comment suivre les prochaines versions ?** **Menu → À propos** propose un lien vers GitHub et une vérification facultative. Celle-ci est désactivée par défaut. Si tu l’actives au démarrage, l’atelier consulte GitHub au plus une fois par 24 h. GitHub reçoit ton adresse IP. Tes données d’entraînement restent sur ton PC. Tu choisis quand télécharger et installer chaque mise à jour.

## Revoir une longue série de bench

Filme de profil avec une caméra stable. Laisse une marge autour du disque et du manchon, surtout quand tu décroches puis raccroches la barre.

Dans **Mesures → Bench · Montées retenues**, passe au premier passage, à chaque cinquième passage et au dernier. Les boutons avec un point d’interrogation signalent un passage court ou partiel. Si la barre redescend avant une nouvelle poussée, compare **Reprise possible** et **Retour en haut** quand ces repères apparaissent. La reprise reste séparée du temps mesuré.

- Dans **Mesures**, vérifie que la première et la dernière montée correspondent à des répétitions. Revois les passages courts et les pauses.
- Sur une fiche existante, utilise **Retester le comptage sans enregistrer**. Choisis un passage, puis **Voir le départ** ou **Voir le sommet**. Fermer le test laisse tes repères et tes notes intacts.
- Sur une barre vide, le cercle ambré signale un manchon probable. Au deadlift, le bord du disque peut encore indiquer une montée si le centre sort du cadre. Ces repères servent à naviguer. Pour mesurer une vitesse vidéo, vérifie le tracé du centre sur toute la course et étalonne une distance connue dans le même plan.

## Déplacer le zoom

Double-clique sur le disque ou sur une articulation. Maintiens le bouton gauche et fais glisser l’image, même pendant la lecture. **Maj ou Ctrl + molette** ajuste le zoom autour du pointeur. En haut de la vue, **◎** recentre et **1×** rétablit le cadre entier. Chaque vidéo a son propre cadrage. Termine ton tracé ou appuie sur **Échap** pour reprendre le déplacement.

## Avec ou sans capteur

Dans **Menu → Paramètres · Capteur de vélocité**, choisis ta source. Une nouvelle installation démarre en **Vidéo seule**. Les bibliothèques avec des données RepOne gardent RepOne par défaut.

| Source | Dans Mesures |
| --- | --- |
| Vidéo seule | Calibre une longueur connue dans le plan de la barre pour obtenir des m/s. |
| RepOne | Importe le CSV par répétition et choisis la série filmée si plusieurs correspondent. |
| Vitruve, GymAware ou autre capteur | Ouvre **Associer des vitesses**. Choisis un fichier CSV, TSV ou XLSX, colle des cellules avec en-têtes ou utilise **Saisie rapide**. |
| STANCE | Entre les vitesses dans l’ordre avec **Saisie rapide**. Par exemple, pour trois répétitions, écris `0,48 0,43 0,37`. |

Vérifie les répétitions de la vidéo. Dans l’aperçu, choisis la feuille, les colonnes, l’unité et la **série filmée**. Vérifie chaque ligne avant de confirmer. L’atelier garde une association par vidéo et par profil de capteur. Seules les moyennes concentriques alimentent les tendances. Un pic ou une vitesse propulsive ne remplace pas une moyenne.

Le lecteur de tableaux est configurable. Les formats tiers ont été testés avec des exemples synthétiques. [Formats et aide à l’export](docs/METHODES.md#exporter-les-vitesses).

## Après ta séance

| Ce que tu cherches | Où regarder |
|---|---|
| Ta série de compétition ou une variante précise | **Bibliothèque** regroupe tes vidéos par mouvement, variante et contexte. |
| Une répétition oubliée | Vérifie les repères sur la vidéo complète. Ajoute un passage oublié ou signale une tentative interrompue séparément. |
| La perte de vitesse au fil de la série | Dans **Mesures**, vérifie l’échelle et associe la série de ton capteur si nécessaire. **Studio → Vitesses** sépare les moyennes vidéo et capteur. |
| Une différence technique | Compare jusqu’à trois vues, trace tes angles et ajoute une note à l’image. **Studio → Suivi** indique les interruptions du tracé. |
| Une tendance sur plusieurs séances | **Performance** affiche les profils de force, les objectifs et des estimations liées à tes données de vitesse et de RPE. |
| Une estimation du poids | Dans **Mesures**, vérifie la barre, les disques et les collets. Confirme chaque élément avant d’utiliser le total. |
| Une vidéo pour les réseaux | Dans **Exporter**, ajuste le cadre et les tracés, puis prévisualise le MP4 muet. Vérifie les visages et toute information visible avant de le partager. |
| Un graphique à partager | **Studio → Partager** prépare un PNG carré, portrait ou vertical. Aucun envoi automatique. |

![Carte de partage créée avec la simulation, sans vidéo ni note](docs/Carte.png)

## Relecture IPF expérimentale

Ouvre **IPF** pour lancer la recherche des articulations visibles. Chaque alerte précise son motif, la carte possible et l’image à revoir. Écoute les sons proposés avant de placer une commande. Tu peux aligner une deuxième prise de vue de la même tentative.

**Rouge** indique une infraction possible. **Ambre** invite à vérifier un passage. **Gris** signale une incertitude. Le blanc exige une revue manuelle complète. Un seul angle ne montre pas toujours les articulations ni les deux côtés de la barre. Une absence d’alerte ne valide jamais un essai. L’application est indépendante de l’IPF.

<details><summary>Voir l’exemple fictif des feux</summary>

![Exemple fictif d’une redescente pendant un squat](docs/Feux.png)

Dans **Menu → Essayer les feux IPF**, passe du squat au bench sur le même tracé puis choisis **Suivi perdu**.

</details>

## Confidentialité, documentation et entraide

Les vidéos et données personnelles restent sur ton ordinateur. Les autres exports, notamment les extraits du lecteur et les rapports, peuvent contenir des images ou des notes. Vérifie-les avant de les transmettre. Retrouve le lien Instagram pour tes suggestions dans **Menu → À propos**. Pour signaler un problème, [utilise un exemple fictif](https://github.com/pierremarcgervais-gif/atelier-video-m1-powerlifting/issues/new/choose).

[Guide d’utilisation et compilation](champion_video/windows/README.md) · [Méthodes et limites](docs/METHODES.md) · [Nouveautés](docs/NOTES-DE-VERSION.md) · [Vérifier le téléchargement](docs/SIGNATURE.md) · [Licence](LICENSE) · [Engagement de gratuité](ENGAGEMENT.md) · [Crédits](TIERS.md)

© 2026 pierremarcgervais-gif. Versions officielles gratuites. Logiciel fourni sans garantie.
