# Vérifier le téléchargement · Verify the download

La version de production 1.0.0 est distribuée **sans signature Windows Authenticode**. Garde les protections de Windows actives. Si l’origine du fichier reste incertaine, ne le lance pas.

Le fichier de référence est celui publié pour [la version 1.0.0 de production](https://github.com/pierremarcgervais-gif/atelier-video-m1-powerlifting/releases/tag/v1.0.0). Si tu as gardé un ancien fichier du même nom, extrait des versions de développement, retélécharge le ZIP dans un nouveau dossier et vérifie l’empreinte avant de continuer.

## Vérifier le ZIP avant installation

1. Télécharge le ZIP et son fichier `.zip.sha256` depuis [la version officielle](https://github.com/pierremarcgervais-gif/atelier-video-m1-powerlifting/releases/tag/v1.0.0).
2. Dans PowerShell, depuis le dossier contenant les deux fichiers, exécute la commande suivante.

```powershell
Get-FileHash -Algorithm SHA256 -LiteralPath .\Cadeau-de-Noel-Atelier-Video-M1-1.0.0.zip
```

Compare la totalité des 64 caractères avec l’empreinte publiée. Pour l’EXE et les sources, les valeurs figurent dans `SHA256SUMS.txt`. Une empreinte permet de contrôler le contenu reçu. Pour vérifier aussi le dépôt et le processus de construction avec [GitHub CLI](https://cli.github.com/), utilise les commandes ci-dessous.

```powershell
gh attestation verify .\Cadeau-de-Noel-Atelier-Video-M1-1.0.0.zip --repo pierremarcgervais-gif/atelier-video-m1-powerlifting --signer-workflow pierremarcgervais-gif/atelier-video-m1-powerlifting/.github/workflows/windows.yml
gh attestation verify .\Atelier-Video-M1-1.0.0-Windows-x64.exe --repo pierremarcgervais-gif/atelier-video-m1-powerlifting --signer-workflow pierremarcgervais-gif/atelier-video-m1-powerlifting/.github/workflows/windows.yml
```

En cas d’échec, vérifie la version et les informations de publication avant de poursuivre. [Fonctionnement des attestations GitHub](https://docs.github.com/en/actions/how-tos/secure-your-work/use-artifact-attestations/use-artifact-attestations).

**English.** The Windows installer is unsigned. Keep Windows protections enabled. Compare all 64 SHA-256 characters against the official release. The GitHub CLI commands above check the artifact’s origin. Windows publisher verification is a separate process. If verification fails or the origin is uncertain, stop before running the file.

## Pour la personne qui publie une prochaine version

Une signature d’éditeur publique est facultative pour ce projet. Elle suppose un prestataire, une identité vérifiée et éventuellement des frais. Le profil peut rendre visibles des informations d’identité. Examine-les avant toute diffusion.

1. Dans Azure, [crée le compte Artifact Signing](https://learn.microsoft.com/en-us/azure/artifact-signing/quickstart), termine la validation Public Trust et crée le profil de certificat. Donne le rôle de signataire uniquement sur ce profil à l’identité de construction.
2. Suis les [instructions d’intégration Microsoft](https://learn.microsoft.com/en-us/azure/artifact-signing/how-to-signing-integrations). Installe SignTool x64, le runtime requis et la bibliothèque de signature correspondante. Conserve le fichier de paramètres JSON et l’authentification en dehors du dépôt. Aucune clé privée ne doit être incluse dans le code ou les archives.
3. Configure dans la session locale les chemins absolus `M1_SIGNTOOL`, `M1_DLIB`, `M1_METADATA` ainsi que le sujet exact attendu du certificat dans `M1_EXPECTED_SUBJECT`. Utilise un nouveau numéro de version et actualise les mentions de signature pour cette édition.
4. Sur Windows, lance `python champion_video/windows/build.py --sign-azure`. La signature SHA-256 et l’horodatage passent avant le calcul des empreintes. Le constructeur vérifie le certificat, son sujet et l’horodatage. Le dossier de sortie porte le suffixe `-signed`. Une erreur arrête cette construction.
5. Vérifie le résultat sur un autre PC, les empreintes, l’installation et la mise à jour avant de publier. Une nouvelle version signée doit recevoir sa propre attestation de provenance. Ne remplace pas les fichiers d’une version déjà diffusée.

Le flux GitHub actuel construit l’édition sans Authenticode. Une signature d’éditeur ne garantit pas la disparition immédiate des avertissements [SmartScreen](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/code-signing-options).
