"""Scientific postprocessing tests; no optimization or source files are modified."""
import csv
import json
import os
from pathlib import Path
import tempfile
import unittest

from backend.compute.prepared_moments import build_report, CHECKS, CONTACT_CM, INPUTS
from backend.compute.prepare_trial2 import SOURCE_COMMIT
from backend.compute.contracts import Result
from backend.compute.storage import digest


@unittest.skipUnless(os.getenv('BETALAB_MOMENTS_SCIENCE') == '1', 'Requires NumPy scientific environment')
class PreparedMomentsTest(unittest.TestCase):
    def setUp(self):
        import numpy as np
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.directory = Path(self.temp.name)
        self.arrays = dict(frames=np.arange(6), known=np.zeros((6, 4), dtype=bool),
            ground=np.zeros((6, 4), dtype=bool), labels=np.full((6, 4), 'H1'),
            contact_gaps_cm=np.zeros((6, 4)), contact_points=np.zeros((6, 4, 3)),
            contact_targets=np.zeros((6, 4, 3)))
        self.arrays['known'][:, [0, 3]] = True
        self.arrays['ground'][:, 3] = True
        self.arrays['labels'][3:, 0] = 'H2'
        self.arrays['contact_gaps_cm'][:, 0] = [.05, .2, .6, .7, .4, .05]
        self.arrays['contact_gaps_cm'][:, 3] = 100  # Ground is never presented as a measured hold.
        self.arrays['contact_targets'][:, :, 0] = self.arrays['contact_gaps_cm']
        self.rows = []
        for frame in range(6):
            row = dict(frame=frame)
            for flag, _, _, score in CHECKS:
                row[flag] = 'False'
                if score: row[score] = 0
            if frame in (1, 2, 3, 5): row['self_collision_failed'] = 'True'
            row['minimum_collision_margin_cm'] = -2 if frame == 2 else 0
            self.rows.append(row)
        (self.directory/'video.mp4').write_bytes(b'Synthetic test artifact; never published')
        (self.directory/'diagnostics.json').write_text('{}')
        (self.directory/'provenance.json').write_text(json.dumps(dict(source_commit=SOURCE_COMMIT,
            algorithm_run=True, precomputed=False, input_version='fixture', case='trial1')))
        self.save_inputs()

    def save_inputs(self):
        import numpy as np
        np.savez(self.directory/'trajectory.npz', **self.arrays)
        with (self.directory/'metrics.csv').open('w') as stream:
            writer = csv.DictWriter(stream, fieldnames=self.rows[0])
            writer.writeheader(); writer.writerows(self.rows)

    def test_native_times_hold_changes_and_full_model_flags(self):
        report = build_report(self.directory, 6, 10, 'fixture-video')
        contacts = [m for m in report['moments'] if m['kind'] == 'contact_gap']
        self.assertEqual([(m['start_frame'], m['frame'], m['end_frame']) for m in contacts], [(1, 2, 2), (3, 3, 4)])
        self.assertTrue(all(m['limb'] == 'left_hand' for m in contacts))
        self.assertEqual(contacts[0]['at_seconds'], .2)
        model = next(m for m in report['moments'] if m['kind'] == 'model_constraint')
        self.assertEqual((model['start_frame'], model['frame'], model['end_frame']), (1, 2, 3))
        self.assertEqual(report['episode_counts']['self_collision'], 2)
        self.assertIsNone(model['limb'])
        self.assertFalse(report['technique_comparison'])
        self.assertEqual(report['input_sha256'], {name: digest(self.directory/name) for name in INPUTS})
        self.assertEqual(report, build_report(self.directory, 6, 10, 'fixture-video'))

    def test_clear_result_has_no_invented_moments(self):
        self.arrays['known'][:] = False
        self.arrays['contact_gaps_cm'][:] = float('nan')
        for row in self.rows: row['self_collision_failed'] = 'False'
        self.save_inputs()
        self.assertEqual(build_report(self.directory, 6, 30, 'fixture-video')['moments'], [])

    def test_mismatched_timeline_and_contact_values_rejected(self):
        original = {k: v.copy() for k, v in self.arrays.items()}
        rows = [r.copy() for r in self.rows]
        for change in ('frames', 'metric_frame', 'gap', 'flag'):
            with self.subTest(change=change):
                self.arrays = {k: v.copy() for k, v in original.items()}
                self.rows = [r.copy() for r in rows]
                if change == 'frames': self.arrays['frames'][2] = 3
                if change == 'metric_frame': self.rows[2]['frame'] = 3
                if change == 'gap': self.arrays['contact_gaps_cm'][2, 0] = float('nan')
                if change == 'flag': self.rows[2]['self_collision_failed'] = ''
                self.save_inputs()
                with self.assertRaises(ValueError): build_report(self.directory, 6, 30, 'fixture-video')
        for fps in (0, float('nan')):
            with self.assertRaises(ValueError): build_report(self.directory, 6, fps, 'fixture-video')

    def test_precomputed_and_unknown_source_rejected(self):
        path = self.directory/'provenance.json'
        value = json.loads(path.read_text())
        for change in ({'precomputed': True}, {'source_commit': 'unknown'}, {'algorithm_run': False}):
            path.write_text(json.dumps({**value, **change}))
            with self.assertRaises(ValueError): build_report(self.directory, 6, 30, 'fixture-video')


@unittest.skipUnless(os.getenv('BETALAB_MOMENTS_REAL') == '1', 'Requires three saved real local results')
class ExistingPreparedMomentsTest(unittest.TestCase):
    def test_all_cases_match_original_trajectory_and_exported_audits(self):
        import numpy as np
        seen = set()
        for path in Path('data/compute/work').glob('*/result.json'):
            result = json.loads(path.read_text())
            if result['algorithm_version'] != 'prepared-body-v1': continue
            directory = Path('data/compute/published')/path.parent.name
            before = {name: digest(directory/name) for name in INPUTS}
            report = build_report(directory, result['frame_count'], result['fps'], result['source_video_id'])
            seen.add(report['case'])
            self.assertGreater(len(report['moments']), 0)
            with (directory/'metrics.csv').open() as stream: rows = list(csv.DictReader(stream))
            flags = {check: flag for flag, check, _, _ in CHECKS}
            with np.load(directory/'trajectory.npz', allow_pickle=False) as arrays:
                for moment in report['moments']:
                    f = moment['frame']
                    self.assertEqual(moment['at_seconds'], f/result['fps'])
                    if moment['kind'] == 'contact_gap':
                        from backend.compute.moments import LIMBS
                        limb = LIMBS.index(moment['limb'])
                        self.assertTrue(arrays['known'][f, limb])
                        self.assertFalse(arrays['ground'][f, limb])
                        self.assertEqual(moment['gap_cm'], arrays['contact_gaps_cm'][f, limb])
                    else:
                        self.assertTrue(all(rows[i][flags[moment['check_id']]] == 'True'
                            for i in range(moment['start_frame'], moment['end_frame']+1)))
            validated = Result.model_validate({**result, 'moments': report['moments']})
            self.assertEqual(validated.suggestions, [])
            self.assertEqual(validated.technique_status, 'not_requested')
            self.assertEqual(before, {name: digest(directory/name) for name in INPUTS})
        self.assertEqual(seen, {'trial1', 'trial2', 'trial3'})
        import sys
        sys.path.insert(0, os.environ['BETA_TRANSLATOR_ROOT'])
        from beta_translator.body_constraints import DEFAULT_LIMITS
        self.assertEqual(CONTACT_CM, DEFAULT_LIMITS.contact_cm)
