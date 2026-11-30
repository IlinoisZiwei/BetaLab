"""Attach-only transaction, immutable evidence and existing media permissions."""
import json
import os
from pathlib import Path
import unittest
from unittest.mock import patch
from uuid import uuid4

from psycopg.types.json import Jsonb
from fastapi import HTTPException
from support import database as support
from backend.database import database
from backend.compute.contracts import Result
from backend.compute import refresh_moments, storage


@unittest.skipUnless(os.getenv('BETALAB_TEST_DB') == '1', 'Requires isolated PostgreSQL schema')
class RefreshMomentsTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls): support.setup_database(cls)
    @classmethod
    def tearDownClass(cls): support.teardown_database(cls)

    def setUp(self):
        support.upload_sample(self)
        self.task = str(uuid4())
        self.directory = Path(self.directory.name)/'published'/self.task
        self.directory.mkdir(parents=True)
        self.storage_patch = patch.dict(os.environ, {'COMPUTE_STORAGE_DIR': str(self.directory.parent.parent)})
        self.storage_patch.start(); self.addCleanup(self.storage_patch.stop)
        artifacts = {}
        for name in refresh_moments.INPUTS:
            (self.directory/name).write_text('Explicit synthetic fixture: '+name)
            artifacts[Path(name).stem] = dict(storage_key=f'published/{self.task}/{name}',
                media_type='application/octet-stream', sha256=storage.digest(self.directory/name))
        self.result = Result(kind='generate', is_mock=False, algorithm_version='prepared-body-v1',
            source_analysis_version='fixture', calibration_version='fixture', source_video_id=self.video_id,
            frame_count=30, fps=30, target_body=dict(height_cm=165,arm_span_cm=168,provenance='user_input'),
            quality=dict(evidence='low_confidence',geometry_status='assumed',check_scope='full_model'),
            baseline_status='failed', technique_status='not_requested', artifacts=artifacts).model_dump(mode='json')
        self.report = dict(case='trial1', source_analysis_version='fixture', moments=[dict(id='test-check',
            kind='model_constraint',check_id='self_collision',start_frame=1,frame=2,end_frame=3,at_seconds=2/30,
            limb=None,media='video',gap_cm=None,title='Synthetic model check',explanation='Test fixture only')])
        with database() as db:
            db.execute("INSERT INTO compute_tasks(id,owner_id,source_video_id,kind,request,request_hash,idempotency_key,state,is_mock) "
                "VALUES (%s,%s,%s,'generate','{}','test',%s,'succeeded',false)",
                (self.task,self.bob_id,self.video_id,self.task))
            db.execute('INSERT INTO compute_results(task_id,payload) VALUES (%s,%s)', (self.task,Jsonb(self.result)))

    def test_refresh_is_idempotent_and_preserves_original_artifacts_and_result_fields(self):
        with patch.object(refresh_moments, 'build_report', return_value=self.report):
            self.assertTrue(refresh_moments.refresh(self.task)['changed'])
            self.assertFalse(refresh_moments.refresh(self.task)['changed'])
        with database() as db:
            result = db.execute('SELECT payload FROM compute_results WHERE task_id=%s',(self.task,)).fetchone()['payload']
        self.assertEqual({k:v for k,v in result.items() if k not in ('moments','artifacts')},
                         {k:v for k,v in self.result.items() if k not in ('moments','artifacts')})
        for key, artifact in self.result['artifacts'].items():
            self.assertEqual(result['artifacts'][key], artifact)
            self.assertEqual(storage.digest(storage.resolve(artifact['storage_key'])), artifact['sha256'])
        snapshots = list(self.directory.glob('result-before-moments-*.json'))
        self.assertEqual(len(snapshots), 1)
        self.assertEqual(json.loads(snapshots[0].read_text()), self.result)
        self.assertEqual(self.bob.get(f'/api/tasks/{self.task}/artifacts/moments').status_code, 200)
        self.assertEqual(self.alice.get(f'/api/tasks/{self.task}/artifacts/moments').status_code, 404)
        self.alice.patch('/api/videos/'+self.video_id,json={'visibility':'private'})
        self.assertEqual(self.bob.get(f'/api/tasks/{self.task}/artifacts/moments').status_code, 404)
        with self.assertRaises(HTTPException) as error: refresh_moments.refresh(self.task)
        self.assertEqual(error.exception.status_code, 404)

    def test_corrupt_evidence_and_wrong_engine_are_rejected_without_updates(self):
        (self.directory/'metrics.csv').write_text('tampered')
        with self.assertRaisesRegex(ValueError, 'integrity'): refresh_moments.refresh(self.task)
        with database() as db:
            result = db.execute('SELECT payload FROM compute_results WHERE task_id=%s',(self.task,)).fetchone()['payload']
            self.assertEqual(result, self.result)
            result['algorithm_version'] = 'trial2-source-fit-v5'
            db.execute('UPDATE compute_results SET payload=%s WHERE task_id=%s',(Jsonb(result),self.task))
        with self.assertRaisesRegex(ValueError, 'Only full-body'): refresh_moments.refresh(self.task)
        self.assertFalse(list(self.directory.glob('moments-*.json')))
