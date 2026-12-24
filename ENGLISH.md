# M1 Video Workshop · 21.0

**[Download the complete Windows x64 ZIP](https://github.com/pierremarcgervais-gif/atelier-video-m1-powerlifting/releases/download/v21.0.0/Cadeau-de-Noel-Atelier-Video-M1-21.0.0.zip)** · [Release files and checksums](https://github.com/pierremarcgervais-gif/atelier-video-m1-powerlifting/releases/tag/v21.0.0) · [Français](README.md)

Review squats, bench presses and deadlifts on your own computer. Official releases are free. No sign-in is needed.

## Getting started

1. Updating? Back up your records under **Validation**, save the original videos separately and close the app first.
2. Extract the full ZIP, open **BIENVENUE.html** and run **Atelier-Video-M1-21.0.0-Windows-x64.exe**. The installer is in French. Choose **Installer**, then **Ouvrir**. The unsigned Windows installer downloads and checks about 150 MB of components. Keep Windows protections enabled and [verify the download](docs/SIGNATURE.md). Choose English in the app header.
3. Try the simulated plate in the library. Open **Studio → Bar paths**. At 0.620 seconds the first rep has reached about 68% of its rise and the second about 40%. Click a percentage to see the closest frame.
4. **Pace** shows the time spent in each quarter of the rise. **Frame strip** shows the moment before and after a marker. **Tracking** flags gaps. **Share** creates square, portrait or vertical PNG cards without source frames, notes or loads.

![A simulated comparison](docs/Studio.png)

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

[Methods](docs/METHODES.md#english-summary) · [Source and license](LICENSE) · [Release history](https://github.com/pierremarcgervais-gif/atelier-video-m1-powerlifting/releases) · [Report an issue with synthetic data](https://github.com/pierremarcgervais-gif/atelier-video-m1-powerlifting/issues/new/choose)

© 2026 pierremarcgervais-gif · GPL-3.0-only · No warranty.
