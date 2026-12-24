# Atelier vidéo M1 · 21.0

**Revois tes séries de squat, bench et deadlift sur ton PC.** Compare deux répétitions au même instant, retrouve où ta barre ralentit et partage le tracé sans publier ta vidéo.

**[Télécharger le ZIP complet pour Windows x64](https://github.com/pierremarcgervais-gif/atelier-video-m1-powerlifting/releases/download/v21.0.0/Cadeau-de-Noel-Atelier-Video-M1-21.0.0.zip)**　·　[Version 21.0.0 et empreintes](https://github.com/pierremarcgervais-gif/atelier-video-m1-powerlifting/releases/tag/v21.0.0)　·　[English guide](ENGLISH.md)

Gratuit · Français et anglais · Sans compte · Analyse locale · GPL-3.0-only

![Deux montées fictives. À 0,620 seconde, la première a atteint 68 % de sa hauteur et la seconde 40 %.](docs/Studio.png)

## Essayer en deux minutes

1. Télécharge le **ZIP complet** ci-dessus. Dans Windows, choisis **Extraire tout**. Ouvre **BIENVENUE.html** puis lance **Atelier-Video-M1-21.0.0-Windows-x64.exe** depuis le dossier extrait. Le premier démarrage requiert Internet pour télécharger et vérifier les composants, environ 150 Mo. Utilise Chrome ou Edge.
2. L’installateur 21.0.0 est **non signé sous Windows**. Si Windows affiche un avertissement, garde les protections actives et [vérifie le fichier et son origine](docs/SIGNATURE.md). Les archives « Source code » de GitHub sont destinées aux développeurs.
3. Dans la bibliothèque, choisis **Essayer la simulation**. Ouvre **Studio → Trajectoires**. Déplace le curseur à 0,620 s. Les deux disques suivent le même chemin, mais l’un monte plus vite. Clique sur son pourcentage pour retrouver l’image.
4. Ouvre **Rythme**. Chaque bloc correspond à un quart de la hauteur. Un bloc plus large signifie que tu y as passé plus de temps. Choisis ensuite **Loupe** pour examiner trois images autour du point bas.

Tu mets à jour une ancienne version ? Avant l’installation, fais une sauvegarde dans **Validation**, garde tes vidéos séparément et ferme l’atelier. Relance le raccourci après la mise à jour.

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

Les vidéos et données personnelles restent sur ton ordinateur. Les autres exports, notamment les extraits du lecteur et les rapports, peuvent contenir des images ou des notes. Vérifie-les avant de les transmettre. Pour signaler un problème, [utilise un exemple fictif](https://github.com/pierremarcgervais-gif/atelier-video-m1-powerlifting/issues/new/choose).

[Guide d’utilisation et compilation](champion_video/windows/README.md) · [Méthodes et limites](docs/METHODES.md) · [Nouveautés](docs/NOTES-DE-VERSION.md) · [Vérifier le téléchargement](docs/SIGNATURE.md) · [Licence](LICENSE) · [Engagement de gratuité](ENGAGEMENT.md) · [Crédits](TIERS.md)

© 2026 pierremarcgervais-gif. Versions officielles gratuites. Logiciel fourni sans garantie.
