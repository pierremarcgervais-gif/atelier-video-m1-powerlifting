# M1 Video Workshop · 1.0.0

**Review squats, bench presses and deadlifts on your Windows PC.** Align two reps at the start of the drive, see where the bar slows down and leave a note for your next session.

**[Download 1.0.0 for Windows x64](https://github.com/pierremarcgervais-gif/atelier-video-m1-powerlifting/releases/download/v1.0.0/Cadeau-de-Noel-Atelier-Video-M1-1.0.0.zip)** · [Release files and checksums](https://github.com/pierremarcgervais-gif/atelier-video-m1-powerlifting/releases/tag/v1.0.0) · [Français](README.md)

Free official releases · English and French · No account · Local analysis · GPL-3.0-only

> **Already on V21?** The first production release, 1.0.0, follows the development versions. [Upgrade in place](#upgrading-from-v21).

![A simulated comparison. At 0.620 seconds one rep has reached 68% of its rise and the other 40%.](docs/Studio.png)

## Getting started

1. Download the full ZIP above. The GitHub “Source code” downloads are for rebuilding the app.
2. The Windows installer is **unsigned**. Keep Windows protections enabled and [verify the download](docs/SIGNATURE.md). If you are unsure where the file came from, stop before running it.
3. Choose **Extract all**, open **BIENVENUE.html** and run **Atelier-Video-M1-1.0.0-Windows-x64.exe** from the extracted folder. The installer is in French. Choose **Installer**, then **Ouvrir**. The first installation downloads and checks about 150 MB of components.
4. In Chrome or Edge, choose **English** in the app header. Try the simulated plate in the library, then open **Studio → Bar paths**. Move the slider to 0.620 seconds and click a percentage to see the corresponding frame. **Pace** shows time spent in each quarter of the rise.

## Upgrading from V21

**Why 1.0.0 after 21.0.0?** Production numbering starts at 1. This release builds on V21 and includes the changes made since that release. The public V21 app cannot notify you of the switch. Download the new installer from this page.

**Do I need to uninstall V21?** Keep your existing installation. Back up your records under **Validation**, copy your original videos and exports separately, wait for saving to finish and close the app and its console. Run the installer from the newly extracted ZIP using the same Windows account. Choose **Mettre à jour** (Update). It reuses `%LOCALAPPDATA%\AtelierVideoM1`.

**How do I check the upgrade?** Reopen your usual shortcut, check **1.0.0** in **Menu → About** and review a familiar set, its notes and any tracker readings. If you still see the previous version, make sure its console has closed before reopening the app.

**How do I check for future releases?** Open **Menu → About**. Startup checks are optional and off by default. If enabled, the app checks GitHub at most once every 24 hours. GitHub sees your IP address. Training data stays on your computer. You decide when to download and install each update.

## Long bench sets

Record from the side with a stable camera. Leave room around the plate and sleeve, including at unracking and reracking.

In **Measurements → Bench · Counted presses**, jump to the first interval, every fifth interval or the last one. A question mark flags a short or partial press. If the bar dips before a second effort, compare **Possible second effort** and **Return to top** when these markers appear. The extra time stays separate.

- In **Measurements**, check the first and last ascent, any short intervals and pauses.
- Use **Recheck count without saving** on an existing review. Choose an interval, then **View start** or **View top**. Closing the check keeps your markers and notes intact.
- An amber ring marks a possible sleeve on an empty bar. On deadlifts, the upper rim may help locate a pull when the hub goes out of frame. These cues are for navigation only. To measure video velocity, check the centre trace throughout the lift and calibrate a known distance in the same plane.

## Zoom and pan

Double-click a detail, then drag the video with the left mouse button. Hold **Shift or Ctrl** while scrolling to zoom around the pointer. Use **◎** to recenter and **1×** to reset that view. Finish a drawing or press **Esc** before dragging.

## With or without a tracker

Go to **Menu → Settings · Velocity tracker**. New libraries start in **Video only**. Calibrate a known length for m/s. Existing RepOne libraries keep RepOne by default.

- **RepOne** uses its native per-rep CSV. Pick the filmed set in Measurements.
- **Vitruve, GymAware or Other tracker** use **Measurements → Link velocities**. Choose CSV, TSV or XLSX, paste cells with headers, or enter the speeds manually.
- **STANCE** opens **Quick entry**. For example, type `0.48 0.43 0.37` for three reps.

Review the sheet, columns, units, set and rep order before linking. Each included rep needs one reading. Peak-only data stays separate from mean concentric velocity. Changed ascent markers suspend a link. Each source keeps its own readings and history. Use Other tracker for one device. Third-party formats were tested with synthetic fixtures. [File import details](docs/METHODES.md#english-summary).

## Your first session

Classify each set by lift, variation and context. Check the plate trace, rep boundaries and scale. If applicable, link the filmed set in Measurements. **Speeds** keeps video and sensor results separate. **Performance** tracks goals and estimates strength from your history. These estimates depend on the available data.

Open **IPF** for posture detection. Check acoustic suggestions by ear. **Studio → IPF review** lists possible issues and offers slow motion. Red indicates possible risk, amber needs review and grey means insufficient evidence. White requires manual review. One angle may hide critical details. This is an experimental aid independent of the IPF.

Align two views at the same instant and record interrupted attempts separately. You can freeze predictions and collect independent ratings for evaluation. Your videos and notes stay local. Review clips and reports for identifying information before sharing.

For a load estimate, verify the bar, plates and collars in **Measurements**. In **Export**, adjust framing and annotations before creating a silent MP4. For feedback, open the Instagram link in **Menu → About**.

[Methods](docs/METHODES.md#english-summary) · [Source and license](LICENSE) · [Release history](https://github.com/pierremarcgervais-gif/atelier-video-m1-powerlifting/releases) · [Report an issue with synthetic data](https://github.com/pierremarcgervais-gif/atelier-video-m1-powerlifting/issues/new/choose)

© 2026 pierremarcgervais-gif · GPL-3.0-only · No warranty.
