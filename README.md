# Atelier vidéo M1 · 2.1

**Squat · Bench press · Deadlift** &nbsp; | &nbsp; Windows x64 &nbsp; | &nbsp; Gratuit &nbsp; | &nbsp; [English quick start](ENGLISH.md)

Sur quelle répétition ta barre commence-t-elle à ralentir ? Filme ta série, regarde les montées côte à côte et garde une note à l’image qui t’intéresse. Tu peux commencer avec ton téléphone et ton PC. Le capteur RepOne est facultatif.

## [🎁 Télécharger le cadeau pour Windows x64 · ZIP complet](https://github.com/pierremarcgervais-gif/atelier-video-m1-powerlifting/releases/download/v2.1.0/Cadeau-de-Noel-Atelier-Video-M1-2.1.0.zip)

Ce lien télécharge le fichier complet. Aucun compte GitHub ni outil de programmation n’est nécessaire. Sur Windows, choisis **Extraire tout**, ouvre **BIENVENUE.html** et suis les trois étapes. L’installateur n’est pas signé. Garde tes protections actives.

Tu peux aussi passer par [Releases → v2.1.0](https://github.com/pierremarcgervais-gif/atelier-video-m1-powerlifting/releases/tag/v2.1.0). Sous **Assets**, choisis **`Cadeau-de-Noel-Atelier-Video-M1-2.1.0.zip`**. Les liens *Source code* sont destinés aux développeurs.

## Où la cinquième répétition ralentit-elle ?

Dans **Passages**, sélectionne ta première et ta dernière répétition. Déplace le curseur à 50 % et regarde les deux images au milieu de la montée. Le tableau indique le temps gagné ou perdu à chaque quart de la course. Choisis une case pour revoir les deux images correspondantes.

[![Passages montre deux répétitions simulées à mi-hauteur et les écarts dans quatre zones.](docs/Passages.png)](docs/Passages.png)

*Dans cette simulation, la deuxième montée prend environ 0,42 s de plus. Avec **Part du temps**, on voit que les quatre quarts gardent à peu près les mêmes proportions. La deuxième répétition est plus lente sur l’ensemble de la montée.*

**Noter cette image** prépare une observation modifiable dans ton carnet. **Fiche PNG** enregistre les temps et l’exercice sur une image sans vidéo, nom, charge, date ou notes. Tu décides si tu veux la transmettre.

[Voir le lecteur et les trajectoires](docs/Apercu.png) · [Regarder le ralenti simulé](docs/Simulation.mp4)

## Gratuité et licence

**Toutes les versions officielles resteront gratuites**, avec leur installateur et leur code source. Pas de frais d’accès ni d’abonnement obligatoire. Tu peux aussi l’utiliser pour tes athlètes si tu es entraîneur.

Le logiciel est distribué sous [GNU GPL version 3 uniquement](LICENSE) (`GPL-3.0-only`), sans garantie dans les limites prévues par la loi. Tu peux l’étudier, le modifier et le redistribuer sous les conditions de la GPL. Cet engagement concerne la distribution officielle et ne limite pas les droits des tiers.

[Lire l’engagement de gratuité](ENGAGEMENT.md) · [Composants tiers](TIERS.md) · [Sources de cette version](https://github.com/pierremarcgervais-gif/atelier-video-m1-powerlifting/releases/download/v2.1.0/Atelier-Video-M1-2.1.0-Sources.zip)

## Ta première comparaison

1. **Extrais le ZIP** avec « Extraire tout » et ouvre **BIENVENUE.html**. Vérifie l’origine du téléchargement et son [empreinte SHA‑256](#vérifier-le-téléchargement). L’installateur Windows est non signé. Garde tes protections actives.
2. **Installe et ouvre l’atelier**. Prévois une connexion et environ 150 Mo de téléchargement à l’installation. Utilise Edge ou Chrome et garde la console locale ouverte. Ensuite, tu peux travailler hors ligne, sans compte.
3. **Choisis « Essayer la simulation »**. Attends la détection des deux montées. Ouvre **Passages**. Choisis **R1** comme référence et **R2** comme répétition comparée. Essaie ensuite **Comparer** pour aligner deux vidéos différentes. Avec les flèches, avance image par image. Appuie sur **N** pour noter un détail.

## Ce que tu peux observer

| Pendant ta revue | Dans l’atelier |
| --- | --- |
| Un ralentissement local | Compare les quarts dans **Passages**. Le symbole ≈ invite à revoir le suivi, l’amplitude ou la cadence des images. |
| Une répétition manquante | Relis la vidéo entière, ajuste les limites et ajoute la montée avec **+ Rép.** |
| Une trajectoire qui change | Suis le disque, vérifie le point suivi et compare jusqu’à trois vues synchronisées. |
| Une pause au bench, la profondeur du squat ou la fin du deadlift | Ralentis, place des repères, regarde les angles et remplis la grille IPF. L’appréciation reste la tienne. |
| Une perte de vitesse | Vérifie le diamètre du disque et l’échelle. Compare les vitesses moyennes et les pics. La perspective, le suivi et les limites de la montée influencent les estimations. |
| L’écart avec ton RepOne | Dans **Validation**, fige ta mesure vidéo puis choisis la série de ton CSV. Distingue les mesures vidéo des estimations qui utilisent d’autres répétitions. |

Le suivi automatique peut perdre le disque. Reprends le point manuellement si le tracé suit autre chose. Cet outil indépendant ne rend aucune décision arbitrale.

[Guide complet et reconstruction](champion_video/windows/README.md) · [Nouveautés de la version 2.1.0](docs/NOTES-DE-VERSION.md) · [Extrait simulé](docs/Simulation.mp4)

## Vérifier le téléchargement

Dans PowerShell, depuis le dossier qui contient le ZIP, exécute cette commande.

```powershell
Get-FileHash -Algorithm SHA256 -LiteralPath '.\Cadeau-de-Noel-Atelier-Video-M1-2.1.0.zip'
```

Compare les 64 caractères au [fichier SHA‑256 du cadeau](https://github.com/pierremarcgervais-gif/atelier-video-m1-powerlifting/releases/download/v2.1.0/Cadeau-de-Noel-Atelier-Video-M1-2.1.0.zip.sha256) ou à l’empreinte indiquée dans la fiche de version.

Si l’empreinte diffère ou si tu as un doute sur la provenance, arrête l’installation. L’empreinte permet de comparer les fichiers. Elle ne certifie pas l’identité de l’auteur.

## Tes vidéos et tes commentaires

L’atelier ouvre une bibliothèque locale vide et conserve une copie de tes vidéos sur ton PC. Avant une mise à jour, ferme l’application et sauvegarde ton dossier de données, tes vidéos et tes exports. Réinstalle au même emplacement.

Pour signaler un problème, essaie de le reproduire avec la simulation. Dans **Issues**, indique ta version de Windows, ton navigateur, les étapes et le résultat attendu. Garde tes vidéos, tes exports RepOne, tes notes, tes sauvegardes et les chemins de fichiers privés.

Les composants tiers sont recensés dans [packages.tsv](champion_video/windows/packages.tsv). Chacun conserve sa propre licence.

Copyright © 2026 pierremarcgervais-gif · [GPL-3.0-only](LICENSE)
