# Algorithm provenance

The `beta_translator/` Python files, `data/`, trial/user configurations and
`requirements.txt` are copied byte for byte from Ziwei's CIS5810
[Beta_Translator](https://github.com/IlinoisZiwei/Beta_Translator/tree/ff85726da2fbbd2616c409b01d6c03833ab62ce9),
commit `ff85726da2fbbd2616c409b01d6c03833ab62ce9`.

BetaLab's adapters in `backend/compute/` manage installation, profiles, requests,
diagnostics and playback. They do not replace or claim authorship of the original
solver. The small shared Python library is kept intact because its entry points
use dynamic imports and verify source-file hashes. Notebooks, training datasets,
Git history, virtual environments and unrelated experiment outputs are excluded.

`manifest.json` records every included source/resource file and its SHA-256.
Resources are distributed separately as cases and models archives. The cases
include original recordings, reviewed observations and baseline initializers;
their presence does not certify biomechanical feasibility. The offline viewer's
skeleton videos are historical, pre-generated demonstrations, not new solves.

External models retain their original origins: MediaPipe Pose Landmarker,
Detectron2 hold detector, RTMPose/RTMW, YOLOX and the Beta Translator contact model.
The contact model's original MODEL_CARD.md accompanies the model pack. These are
third-party model dependencies, not newly authored BetaLab assets; no new license
is granted here. Public redistribution remains a separate release step.

Use `requirements-core.txt` and optional `requirements-vision.txt` for this
runtime. `requirements.txt` preserves the upstream environment record, including
notebook/training extras; it is not the BetaLab installation command.
