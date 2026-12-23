# Atelier vidéo M1 · 3.0.0

## La vidéo rejoint ton carnet de force

- Visite guidée en six étapes, français et anglais. **Menu** donne accès à l’aide, au README, aux nouveautés et aux mentions légales.
- **Performance** regroupe un calculateur RPE autonome, la progression du maximum estimé, la relation charge-vitesse et des objectifs de compétition. Un exemple fictif est fourni.
- **IPF** relie les commandes que tu places aux images, aux indices de mouvement et aux motifs de refus. Revue expérimentale sur un seul angle.
- Variantes libres et suggérées, filtres par contexte et archivage des mesures. Les copies de lecture peuvent être retirées séparément.
- Quatre formats sociaux et une copie légère. Aucun envoi automatique.

Avant de mettre à jour, sauvegarde tes données dans Validation et conserve tes vidéos à part. Ferme la console avant d’installer. Les calculs de vitesse du lecteur restent ceux de la 2.0. Les nouveaux profils ne modifient pas les essais de validation à l’aveugle.

## Étapes envisagées après la 3.0

- Comparer les estimations figées aux prochaines séances et publier les écarts par mouvement, variante et qualité du suivi.
- Étudier la synchronisation de deux angles d’une même tentative et l’identification audio des commandes avec confirmation.
- Évaluer le remplacement volontaire d’un original par une copie compressée seulement si la correspondance image par image et la récupération sont garanties.

## Historique

# Atelier vidéo M1 · 2.1.0

## 2.1.0 · Passages

Le 23 décembre 2026, la vue Passages ajoute une comparaison à hauteur relative égale dans la série A. Pour le squat, le bench et le deadlift, tu peux comparer les durées par quart et la répartition du temps entre deux montées. Les images incertaines sont signalées. La simulation est intégrée pour démarrer sans se filmer.

Tu peux préparer une observation à l’image sélectionnée et enregistrer un graphique sans vidéo ni renseignements personnels. Le choix RepOne, les calculs de vélocité et le format du carnet restent ceux de la 2.0. Avant une mise à jour, sauvegarde tes données, ferme la console, puis réinstalle au même emplacement. L’installateur Windows x64 est non signé.

## 2.0.1 · Diffusion communautaire

Cette édition du 23 décembre 2026 ajoute la licence GNU GPL version 3 uniquement, l’engagement de gratuité des versions officielles, l’accès hors ligne à ces informations et les liens vers le nouveau dépôt. Les calculs de vélocité, la détection, la lecture et le format des données restent ceux de la 2.0.0. La démonstration illustre cette série 2.0.

Le paquet Windows contient le texte complet de la licence, les sources et les notices. Ces mentions ne changent pas les licences des composants tiers. Ton dossier de travail et tes notes restent sur ton PC.

## De la vidéo à la validation

Dans **Validation**, tu peux réserver tes prochaines séances pour vérifier l’accord entre la vidéo et ton capteur. Sans capteur, tu peux suivre la barre, calibrer une distance, comparer des séries et tenir ton carnet normalement. L’édition Windows indépendante n’utilise aucune donnée d’un autre athlète.

- **1.4** · Le sumo utilise le passage de 15 à 90 % de la course pour limiter l’effet du décollage. Si le résultat dépend trop du repère choisi, l’atelier revient au calcul précédent. Le CSV conserve la comparaison avec la version 1.3.
- **1.5** · Sur une montée de squat particulièrement rapide et sans pics comparables, le calcul pondère davantage les images proches du pic dans une fenêtre de ±68 ms. Le pic original et le pic estimé restent distincts.
- **1.6** · Le volet Validation réserve les prochaines séances. Vérifie et fige ta mesure vidéo avant de choisir la série RepOne. Les vitesses restent masquées jusqu’à la confirmation. Tu peux aussi choisir une revue libre qui reste hors du bilan.
- **1.7** · Dans Validation, consulte l’erreur absolue moyenne, le biais, le maximum et la couverture. Les mesures figées sont distinctes des estimations fondées sur les autres répétitions. Les groupes et l’export CSV conservent les choix de série.
- **1.8** · Importe un export RepOne par répétition dans Validation. Le CSV UTF-8 à en-têtes anglais est lu localement. Le dernier import par date complète les séries sans correspondance. Les sources existantes restent intactes.
- **1.9** · Dans Validation, crée une sauvegarde locale des mesures, du carnet, des imports et du suivi. La restauration vérifie les fichiers, récupère uniquement ceux qui manquent et s’arrête en cas de différence.
- **2.0** · Le suivi des prochaines séances réunit la prévision vidéo, le choix RepOne, la comparaison des versions et la récupération des données locales. Le calcul du sumo et des pics rapides au squat est révisé. Les mesures brutes restent disponibles.

Un écart de vitesse peut venir du point suivi, de l’échelle, de l’angle de caméra ou des limites de la montée. Vérifie la correspondance de ta série avant de valider. Le premier résultat figé reste visible dans le bilan.

## Installation et mise à jour

Choisis **Extraire tout**, puis ouvre **BIENVENUE.html**. L’installateur `Atelier-Video-M1-2.0.1-Windows-x64.exe` est non signé. Vérifie son origine et son empreinte avec `SHA256SUMS.txt`. Garde les protections Windows actives.

Lance l’installateur, clique sur **Installer**, puis **Ouvrir**. Environ 150 Mo sont téléchargés lors de la première installation. Chrome ou Edge et une console locale assurent le fonctionnement sur ton PC. L’atelier fonctionne ensuite hors ligne. Aucun compte n’est requis.

Si tu as déjà une version précédente, ferme la console et sauvegarde tes dossiers `videos`, `data` et `outputs` dans `%LOCALAPPDATA%\AtelierVideoM1`. La mise à jour utilise le même emplacement et conserve les données. Les analyses déjà corrigées restent prioritaires.

Les mesures restent des estimations en deux dimensions. Vérifie toujours le point suivi et les bornes de la montée, surtout au deadlift. La grille IPF est une aide à ta revue personnelle. Elle n’établit aucun verdict officiel.

Le guide complet se trouve dans `README.md` et les sources dans `Atelier-Video-M1-2.0.1-Sources.zip`. Bonnes séances !
