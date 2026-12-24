# M1 Video Workshop · 1.2.0

**Review squats, bench presses and deadlifts on your PC.** Compare two reps at the same point in time, see where the bar slows down and leave notes for your next session.

**[Download 1.2.0 for Windows x64](https://github.com/pierremarcgervais-gif/atelier-video-m1-powerlifting/releases/download/v1.2.0/Cadeau-de-Noel-Atelier-Video-M1-1.2.0.zip)** · [Release files and checksums](https://github.com/pierremarcgervais-gif/atelier-video-m1-powerlifting/releases/tag/v1.2.0) · [Français](README.md)

Free official releases · English and French · No account · Local analysis · GPL-3.0-only

## What’s new in 1.2.0

For bench presses, the app looks for the last steady frame before the bar starts rising and the first crest of the press. If the bar drifts during a long hold at arm’s length, the press may end before the highest point of that hold.

In **Measurements**, choose a rep. Under **Press**, select **Start** and **End** to see the two frames used to calculate the duration. In **Bench · Counted presses**, select a top hold duration, then **Review descent** to move to the next rep. On a saved review, use **Recheck count without saving** to inspect the suggestions while keeping your markers.

Using RepOne? Choose the matching set and check the rep order. Find **Press duration** under **All ascents → RepOne · Velocity differences**. Select the largest gap to review that rep. You can compare durations without a scale. RepOne gives you a duration without identifying the individual start and end frames in your video.

## Install this copy

1. **Already using the app?** Keep your installation. Create and verify a backup under **Validation**. Save copies of the private backup, original videos and exports separately. Wait for saving to finish, then close the app and console.
2. Download the ZIP `Cadeau-de-Noel-Atelier-Video-M1-1.2.0.zip`. The Windows x64 installer is **unsigned**. Keep Windows protections enabled and [verify the file](docs/SIGNATURE.md) first. If you are unsure where it came from, stop before opening it.
3. Select **Extract all**. Open **BIENVENUE.html** in the extracted folder and select **English**. Run `Atelier-Video-M1-1.2.0-Windows-x64.exe`. The installer is in French. Choose **Installer** (Install) or **Mettre à jour** (Update), then **Ouvrir** (Open). A first installation downloads and checks about 150 MB of components.
4. Use the same Windows account to keep your library in `%LOCALAPPDATA%\AtelierVideoM1`. Open your usual shortcut and choose **English** in the app header. Check **1.2.0** under **Menu → About**. Review a familiar set, its notes and any tracker readings.

The optional update check in **Menu → About** uses public GitHub releases. Startup checks are off by default. The app never installs updates automatically.

Try the simulated plate in your library. Open **Studio → Bar paths** and move the slider to 0.620 seconds to compare the ascents.

![Two simulated bar paths](docs/Studio.png)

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
