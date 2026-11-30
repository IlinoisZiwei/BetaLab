"""Prepared full-body Trial2 loader using the existing confirmed-angle adapter.

Adapted from CIS5810 Beta_Translator.trials.load_trial (joined_panels branch)
at ff85726da2fbbd2616c409b01d6c03833ab62ce9. Only scene construction differs:
BetaLab calibration.scene_for supports the confirmed 62°/20° vertical angles.
The upstream source files and historical source-fit diagnostics are untouched.
"""
from pathlib import Path
import numpy as np
from .calibration import scene_for


def load_trial(project, config, height_cm=180.):
    from beta_translator.trials import load_config, unload_weights
    from beta_translator.trial2_spatial_data import load_trial2
    from beta_translator.body_regions import episode_regions
    project = Path(project)
    cfg = load_config(project, config) if isinstance(config, (str, Path)) else config
    if cfg['trial'] != 'trial2':
        raise ValueError('Calibrated loader is only for Trial2')
    data = load_trial2(project)
    scene = scene_for(project, cfg['scene']['middle_deg'], cfg['scene']['upper_deg'])
    with np.load(project/cfg['baseline'], allow_pickle=False) as arrays:
        legacy = {name: arrays[name].copy() for name in arrays.files}
    n = cfg['frame_count']
    if data['fps'] != cfg['fps'] or not np.array_equal(data['frames'], np.arange(n)) or len(legacy['joints']) != n:
        raise ValueError('Native frame timeline mismatch')
    data['unload'] = unload_weights(data['known'], data['labels'])
    regions = episode_regions(data, scene, height_cm)
    boxes = np.array([e['rectangle_px'] for e in regions['episodes']])
    anchors = np.array([e['anchor_px'] for e in regions['episodes']])
    legacy['episode_uv'] = np.divide(anchors-boxes[:,:2], boxes[:,2:]-boxes[:,:2],
        out=np.full_like(anchors,.5), where=boxes[:,2:]!=boxes[:,:2])
    return cfg, data, scene, regions, legacy
