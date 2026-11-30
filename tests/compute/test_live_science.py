"""Opt-in actual CIS5810 solves; never substitutes mock trajectories."""
import os
from pathlib import Path
import sys
import tempfile
import unittest

@unittest.skipUnless(os.getenv('BETALAB_TEST_LIVE_SCIENCE')=='1','Requires verified scientific environment')
class LiveScienceTest(unittest.TestCase):
    def test_independent_height_and_span_reach_the_solver(self):
        import numpy as np
        from backend.compute.fit_trial2 import profile_for
        source=Path(os.environ['BETA_TRANSLATOR_ROOT'])
        sys.path.insert(0,str(source))
        from beta_translator.body_model import BodyModel
        from beta_translator.body_user import validate_user
        models=[];trajectories=[]
        with tempfile.TemporaryDirectory() as directory:
            for height,span in ((165.,168.),(165.,180.),(175.,180.)):
                profile=profile_for(source,height,span);validate_user(profile)
                model=BodyModel(user_profile=profile);models.append(model)
                result=model.fit('trial1',project=source,frames=[113,115],iterations=2,
                    candidates=('steady',),output_root=Path(directory),render=False)
                with np.load(Path(result['output_dir'])/'steady/trajectory.npz') as data:
                    trajectories.append(data['joints'].copy())
            a,b,c=[m.user_profile['dimensions_cm'] for m in models]
            self.assertEqual(a['thigh'],b['thigh'])
            self.assertGreater(b['upper_arm'],a['upper_arm'])
            self.assertGreater(c['thigh'],b['thigh'])
            self.assertFalse(np.allclose(trajectories[0],trajectories[1]))
            self.assertFalse(np.allclose(trajectories[1],trajectories[2]))
            for model,joints in zip(models,trajectories):
                lengths=np.linalg.norm(joints[:,:2,1]-joints[:,:2,0],axis=-1)
                np.testing.assert_allclose(lengths,model.user_profile['dimensions_cm']['upper_arm'],atol=1e-6)

    def test_trial2_confirmed_scene_and_native_contacts(self):
        import numpy as np
        from backend.compute.prepared_trial2 import load_trial
        from backend.compute.storage import digest
        source=Path(os.environ['BETA_TRANSLATOR_ROOT'])
        sys.path.insert(0,str(source))
        from beta_translator.trials import load_config
        cfg=load_config(source,'trial2')
        before=digest(source/'configs/trials/trial2.json')
        cfg['scene'].update(middle_deg=62.,upper_deg=20.,spacing_cm=14.3)
        _,data,scene,regions,legacy=load_trial(source,cfg,165.)
        self.assertEqual(scene.angles,(62.,20.))
        self.assertEqual(scene.spacing,14.3)
        np.testing.assert_array_equal(data['frames'],np.arange(976))
        self.assertEqual(len(legacy['joints']),976)
        self.assertEqual(before,digest(source/'configs/trials/trial2.json'))
        self.assertEqual(regions['mapping'].shape,(976,4))
