# Atelier vidéo M1 · 1.2.0

**Analyse tes séries de squat, de bench et de deadlift sur ton PC.** Compare deux répétitions au même instant, revois le passage où la barre ralentit et note ce que tu veux vérifier à la prochaine séance.

**[Télécharger la version 1.2.0 pour Windows x64](https://github.com/pierremarcgervais-gif/atelier-video-m1-powerlifting/releases/download/v1.2.0/Cadeau-de-Noel-Atelier-Video-M1-1.2.0.zip)** · [Fichiers et empreintes](https://github.com/pierremarcgervais-gif/atelier-video-m1-powerlifting/releases/tag/v1.2.0) · [English guide](ENGLISH.md)

Gratuit · Français et anglais · Sans compte · Analyse locale · GPL-3.0-only

## Ce qui change en 1.2.0

Au bench, l’atelier cherche la dernière image stable avant que la barre remonte et le premier sommet de la poussée. Si la barre bouge légèrement pendant une longue pause bras tendus, la fin de la poussée peut précéder le point le plus haut de la pause.

Dans **Mesures**, choisis une répétition. Sous **Poussée**, clique sur **Début** puis sur **Fin** pour voir les deux images utilisées pour calculer la durée. Dans **Bench · Montées retenues**, clique sur la durée d’une pause en haut, puis sur **Revoir la descente** pour passer à la répétition suivante. Sur une fiche existante, utilise **Retester le comptage sans enregistrer** pour vérifier les propositions en conservant tes repères.

Tu utilises RepOne ? Choisis la bonne série et vérifie l’ordre des répétitions. Dans **Toutes les montées → RepOne · Écarts de vitesse**, repère **Durée de poussée**. Clique sur l’écart maximal pour revoir la répétition concernée. Cette comparaison fonctionne même sans échelle. RepOne fournit une durée, sans situer séparément les deux images dans ta vidéo.

## Installer cette édition

1. **Si tu as déjà installé l’atelier**, garde ton installation. Dans **Validation → Sauvegardes privées**, crée et vérifie une sauvegarde des fiches. Conserve une copie séparée du ZIP privé, de tes originaux et de tes exports. Attends la fin des enregistrements, puis ferme l’atelier et sa fenêtre de commande.
2. Télécharge le ZIP `Cadeau-de-Noel-Atelier-Video-M1-1.2.0.zip`. L’installateur Windows x64 est **non signé**. Garde tes protections Windows actives et vérifie le fichier avant de le lancer. Si son origine est incertaine, arrête-toi.
3. Dans Windows, choisis **Extraire tout** puis ouvre **BIENVENUE.html**. Lance `Atelier-Video-M1-1.2.0-Windows-x64.exe` depuis le dossier extrait. Clique sur **Installer** ou **Mettre à jour**. La première installation télécharge et vérifie environ 150 Mo de composants.
4. Utilise le même compte Windows pour retrouver tes données dans `%LOCALAPPDATA%\AtelierVideoM1`. Rouvre le raccourci et vérifie **1.2.0** dans **Menu → À propos**. Contrôle une fiche connue, ses notes et ses relevés de capteur.

La vérification des mises à jour dans **Menu → À propos** consulte les versions publiques de GitHub. Elle est facultative et désactivée par défaut. Aucun fichier ne s’installe automatiquement.

Essaie la simulation dans la bibliothèque. Dans **Studio → Trajectoires**, avance à 0,620 s pour comparer les deux montées. [Vérifier le téléchargement](docs/SIGNATURE.md).

![Deux trajectoires simulées](docs/Studio.png)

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
