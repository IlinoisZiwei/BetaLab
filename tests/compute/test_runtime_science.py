"""Opt-in real three-case solves using ONLY the installed BetaLab runtime."""
import os
from pathlib import Path
import sys
import tempfile
import unittest
from backend.compute import runtime


@unittest.skipUnless(os.getenv('BETALAB_RUNTIME_SCIENCE') == '1', 'Requires installed portable scientific runtime')
class PortableScienceTest(unittest.TestCase):
    def test_three_cases_and_independent_measurements(self):
        import numpy as np
        from backend.compute.fit_trial2 import profile_for, fit
        source = runtime.BUNDLED
        runtime.verify_source(source)
        for group in ('cases', 'models'):
            runtime.verify_group(source, group)
        sys.path.insert(0, str(source))
        from beta_translator.body_model import BodyModel
        import beta_translator.body_model as module
        self.assertTrue(Path(module.__file__).is_relative_to(source))
        self.assertEqual(Path(sys.prefix).resolve(), source/'.venv')
        self.assertFalse(any('CIS 5810' in p for p in sys.path))
        for trial, frames in (('trial1', [113, 115]), ('trial2', [550, 552]), ('trial3', [296, 298])):
            with self.subTest(trial=trial), tempfile.TemporaryDirectory() as directory:
                trajectories = []
                profiles = []
                for index, (height, span) in enumerate(((165.,168.), (165.,180.), (175.,180.))):
                    profile = profile_for(source, height, span)
                    profiles.append(profile['dimensions_cm'])
                    out = Path(directory)/str(index)
                    if trial == 'trial2':
                        result = fit(source, out, height, span, frames, 2, scene_angles=(62.,20.))
                    else:
                        result = BodyModel(user_profile=profile).fit(trial, project=source, frames=frames,
                            iterations=2, candidates=('steady',), output_root=out, render=False)
                    with np.load(Path(result['output_dir'])/'steady/trajectory.npz', allow_pickle=False) as saved:
                        joints = saved['joints'].copy()
                        np.testing.assert_array_equal(saved['frames'], np.arange(frames[0], frames[1]+1))
                        lengths = np.linalg.norm(joints[:,:2,1]-joints[:,:2,0], axis=-1)
                        np.testing.assert_allclose(lengths, profile['dimensions_cm']['upper_arm'], atol=1e-6)
                        trajectories.append(joints)
                    self.assertFalse(result['physical_validation'])
                self.assertEqual(profiles[0]['thigh'], profiles[1]['thigh'])
                self.assertGreater(profiles[1]['upper_arm'], profiles[0]['upper_arm'])
                self.assertGreater(profiles[2]['thigh'], profiles[1]['thigh'])
                self.assertFalse(np.allclose(trajectories[0], trajectories[1]))
                self.assertFalse(np.allclose(trajectories[1], trajectories[2]))
