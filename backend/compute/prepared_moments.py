"""Review moments from saved full-body audits; no solver or technique inference.

Source: CIS5810 Beta_Translator @ ff85726da2fbbd2616c409b01d6c03833ab62ce9,
body_pipeline.py (native trajectory/metrics), body_constraints.py (0.1 cm
contact tolerance), body_report.py and body_personalized.py (audit flags).
BetaLab groups these existing measurements for playback; thresholds and
scientific results are not changed. Historical Trial2 geometry is separate.
"""
import csv
import json
import math
from pathlib import Path

from .moments import LIMBS, runs
from .prepare_trial2 import SOURCE_COMMIT
from .storage import digest

VERSION = 'prepared-moments-v1'
CONTACT_CM = 0.1  # Pinned BodyModel tolerance, not the older geometry preview's 5 cm.
INPUTS = ('trajectory.npz', 'metrics.csv', 'diagnostics.json', 'provenance.json', 'video.mp4')

# Keep each flag's meaning; these are model assumptions, not observed techniques.
# Optional score selects the worst frame, otherwise the first failing frame.
CHECKS = (
    ('anatomy_bounds_failed', 'arm_rom', 'Arm model range exceeded', None),
    ('lower_limb_rom_failed', 'lower_limb_rom', 'Leg model range exceeded', None),
    ('rate_failed', 'coordinate_rates', 'Model movement rate exceeded', 'max_rate_ratio'),
    ('angular_acceleration_failed', 'coordinate_acceleration', 'Model acceleration exceeded', 'max_acceleration_ratio'),
    ('shoulder_envelope_failed', 'shoulder_envelope', 'Assumed shoulder range exceeded', None),
    ('self_collision_failed', 'self_collision', 'Model body overlap', 'minimum_collision_margin_cm'),
    ('dynamic_balance_failed', 'centroidal_dynamics', 'Model balance check failed', 'dynamic_force_residual_bw'),
    ('torque_capacity_failed', 'torque_capacity', 'Assumed joint capacity exceeded', 'max_joint_moment_utilization'),
    ('fatigue_failed', 'fatigue', 'Model fatigue check failed', 'max_fatigue_utilization'),
    ('optimized_friction_failed', 'friction_and_support', 'Model friction check failed', 'max_optimized_friction_violation_bw'),
    ('optimized_force_bound_failed', 'force_bounds', 'Assumed contact force exceeded', None),
    ('free_force_failed', 'free_contact_force', 'Model force without contact', None),
    ('departing_force_failed', 'release', 'Model force remains during release', 'departing_force_bw'),
)


def build_report(directory, frame_count, fps, video_id):
    """Validate native timelines and derive a bounded selection from real audits."""
    import numpy as np
    directory = Path(directory)
    if frame_count < 1 or not math.isfinite(fps) or fps <= 0:
        raise ValueError('A finite native video timeline is required')
    inputs = {name: digest(directory/name) for name in INPUTS}
    provenance = json.loads((directory/'provenance.json').read_text())
    if (provenance.get('source_commit') != SOURCE_COMMIT or not provenance.get('algorithm_run')
            or provenance.get('precomputed') is not False):
        raise ValueError('Moments require an identified real prepared-case solve')
    with (directory/'metrics.csv').open() as stream:
        rows = list(csv.DictReader(stream))
    if len(rows) != frame_count or [int(r['frame']) for r in rows] != list(range(frame_count)):
        raise ValueError('Audit rows do not match the native video timeline')
    with np.load(directory/'trajectory.npz', allow_pickle=False) as data:
        if not np.array_equal(data['frames'], np.arange(frame_count)):
            raise ValueError('Trajectory does not match the native video timeline')
        known, ground, labels, gaps = (data[k] for k in ('known', 'ground', 'labels', 'contact_gaps_cm'))
        if any(a.shape != (frame_count, 4) for a in (known, ground, labels, gaps)):
            raise ValueError('Contact arrays must identify four limbs at every frame')
        if known.dtype != bool or ground.dtype != bool:
            raise ValueError('Contact masks must be boolean')
        points, targets = data['contact_points'], data['contact_targets']
        if points.shape != (frame_count, 4, 3) or targets.shape != points.shape:
            raise ValueError('Physical contact points are required')
        actual = np.linalg.norm(points-targets, axis=-1)
        if (not np.isfinite(gaps[known]).all() or np.any(gaps[known] < 0)
                or not np.allclose(gaps[known], actual[known], rtol=1e-6, atol=1e-6)):
            raise ValueError('Saved gaps disagree with the actual model contact points')
        wall = known & ~ground
        contacts = []
        for limb, name in enumerate(LIMBS):
            for first, last in runs(wall[:, limb] & (gaps[:, limb] > CONTACT_CM)):
                # A change of hold begins a different diagnostic episode.
                cuts = [first, *(f for f in range(first+1, last+1) if labels[f, limb] != labels[f-1, limb]), last+1]
                for start, stop in zip(cuts, cuts[1:]):
                    peak = max(range(start, stop), key=lambda f: gaps[f, limb])
                    gap = float(gaps[peak, limb])
                    contacts.append(dict(id=f'prepared-gap-{name}-{start}', kind='contact_gap',
                        start_frame=start, frame=peak, end_frame=stop-1, at_seconds=peak/fps,
                        limb=name, check_id='physical_patch_contact', media='video', gap_cm=gap,
                        title='Skeleton contact offset', explanation=f'The generated {name.replace("_", " ")} contact is '
                        f'{gap:.2f} cm from its assigned hold ({labels[peak, limb]}), above the model\'s '
                        f'{CONTACT_CM:g} cm tolerance. This is a model mismatch, not a mistake by the original climber.'))
        moments = sorted(contacts, key=lambda m: (-m['gap_cm'], m['frame'], m['limb']))[:8]

    counts = {'physical_patch_contact': len(contacts)}
    for flag, check, title, score in CHECKS:
        values = [row[flag] for row in rows]
        if any(v not in ('True', 'False') for v in values):
            raise ValueError('Missing or invalid audit flag: ' + flag)
        intervals = list(runs(v == 'True' for v in values))
        counts[check] = len(intervals)
        if not intervals:
            continue
        # One representative interval per check keeps the review panel readable.
        start, end = max(intervals, key=lambda pair: (pair[1]-pair[0], -pair[0]))
        peak = start
        if score:
            scores = [float(row[score]) for row in rows[start:end+1]]
            if not all(math.isfinite(v) for v in scores):
                raise ValueError('Non-finite audit score: ' + score)
            choose = min if check == 'self_collision' else max
            peak = choose(range(start, end+1), key=lambda f: float(rows[f][score]))
        moments.append(dict(id=f'prepared-{check}-{start}', kind='model_constraint', check_id=check,
            start_frame=start, frame=peak, end_frame=end, at_seconds=peak/fps,
            limb=None, media='video', gap_cm=None, title=title,
            explanation='The saved solver audit flags this interval in the generated motion. '
            'Body, force and scene parameters include assumptions; this does not establish the original climber\'s '
            'balance, strength, fatigue or technique. Review the synchronized video; no technique is recommended.'))
    if inputs != {name: digest(directory/name) for name in INPUTS}:
        raise ValueError('Diagnostic evidence changed during extraction')
    return dict(schema_version=1, version=VERSION, builder_sha256=digest(__file__),
        source_video_id=video_id, source_commit=SOURCE_COMMIT, case=provenance['case'],
        source_analysis_version=provenance['input_version'], frame_count=frame_count, fps=fps,
        input_sha256=inputs, postprocessing_only=True, technique_comparison=False,
        contact_threshold_cm=CONTACT_CM, contact_scope='assigned wall contacts; ground and free limbs excluded',
        selection='Largest eight wall-contact episodes; longest interval per exported model failure flag. '
                  'Jump to its worst measured frame, or first failing frame when no severity score exists. '
                  'Unselected intervals remain in the full trajectory and metrics; absence is not a pass.',
        episode_counts=counts, moments=sorted(moments, key=lambda m: (m['frame'], m['id'])))
