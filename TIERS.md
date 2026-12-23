# Composants téléchargés à l’installation

L’installateur Windows contient l’atelier et ses guides. Pour une installation neuve, il récupère séparément les composants suivants auprès des fournisseurs et vérifie leurs empreintes SHA‑256. Les sept URL et les empreintes de cette version figurent dans `champion_video/windows/packages.tsv` dans les sources et dans `packages.tsv` dans le dossier installé.

| Composant | Version ou modèle | Rôle |
| --- | --- | --- |
| [Python](https://www.python.org/downloads/release/python-31210/) | 3.12.10, embarqué x64 | Exécution du service local |
| [PyAV](https://pypi.org/project/av/16.1.0/) | 16.1.0 | Lecture des images et horodatages |
| [NumPy](https://pypi.org/project/numpy/2.3.5/) | 2.3.5 | Calculs numériques |
| [OpenCV](https://pypi.org/project/opencv-python-headless/4.13.0.92/) | opencv-python-headless 4.13.0.92 | Suivi de la barre |
| [imageio-ffmpeg](https://pypi.org/project/imageio-ffmpeg/0.6.0/) | 0.6.0 | Accès à FFmpeg pour la conversion et l’export |
| [MediaPipe Pose Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker) | Full, float16, version 1 | Estimation de la posture |
| [MediaPipe Tasks Vision](https://www.npmjs.com/package/@mediapipe/tasks-vision/v/0.10.35) | 0.10.35 | Exécution du modèle dans le navigateur |

Chaque composant et ses dépendances conservent leurs propres conditions de licence. Les mentions des fournisseurs peuvent être consultées dans leurs distributions et sur les pages ci-dessus. La mention GPL-3.0-only concerne le code original de l’atelier. Les téléchargements de composants n’incluent aucune vidéo d’athlète.

Pour partager l’outil, utilise le paquet officiel ou les sources. Ton dossier d’installation peut contenir tes vidéos, tes notes, tes relevés et les composants téléchargés.
