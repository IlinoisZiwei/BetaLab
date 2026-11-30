"""Prepared capabilities cannot bypass source access, versions or real execution."""
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from fastapi import HTTPException
from backend.compute import live_cases
from support import database as support


class LiveCaseTests(unittest.TestCase):
    def test_version_pins_measurement_independent_inputs_and_budget(self):
        a = dict(trial='trial1', iterations=2, input_sha256={'video':'abc'})
        self.assertNotEqual(live_cases.version(a), live_cases.version({**a,'iterations':3}))
        self.assertNotEqual(live_cases.version(a), live_cases.version({**a,'input_sha256':{'video':'changed'}}))

    def test_stale_and_techniques_rejected(self):
        spec = dict(trial='trial1')
        request = dict(source_analysis_id='prepared:trial1',source_analysis_version=live_cases.version(spec))
        live_cases.validate(request,spec)
        for changed in ({'source_analysis_version':'old'}, {'compare_techniques':True}, {'source_analysis_id':'prepared:trial3'}):
            with self.assertRaises(HTTPException):live_cases.validate({**request,**changed},spec)

    def test_disabled_registry_never_opens_source(self):
        with patch.dict(os.environ, {'BETALAB_DEMO_COMPUTE_ENABLED':'0'}):
            self.assertIsNone(live_cases.lookup({'source_sha256':live_cases.VIDEOS['trial1']}))

    def test_changed_file_rejected(self):
        with tempfile.TemporaryDirectory() as directory:
            source=Path(directory);(source/'input').write_text('changed')
            with self.assertRaises(ValueError):
                live_cases.verify_files(source,dict(input_sha256={'input':'0'*64}))


@unittest.skipUnless(os.getenv('BETALAB_TEST_DB')=='1','Requires isolated PostgreSQL schema')
class LiveCaseApiTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):support.setup_database(cls)
    @classmethod
    def tearDownClass(cls):support.teardown_database(cls)

    def setUp(self):
        support.upload_sample(self)
        self.spec=dict(engine=live_cases.ENGINE,trial='trial1',video_sha256=live_cases.storage.digest(self.video),iterations=2)
        self.request=dict(kind='generate',video_id=self.video_id,
            source_analysis_id='prepared:trial1',source_analysis_version=live_cases.version(self.spec),
            target_body=dict(height_cm=165,arm_span_cm=168,provenance='user_input'))

    def test_enqueue_idempotent_private_and_revoke(self):
        from backend.database import database
        with patch('backend.compute.live_cases.prepared',return_value=self.spec), patch('backend.compute.storage.video_path',return_value=self.video):
            response=self.bob.post('/api/tasks/generate',json=self.request,headers={'Idempotency-Key':'live-test'})
            self.assertEqual(response.status_code,202,response.text)
            task=response.json();self.assertFalse(task['is_mock'])
            repeat=self.bob.post('/api/tasks/generate',json=self.request,headers={'Idempotency-Key':'live-test'})
            self.assertEqual(repeat.json()['id'],task['id'])
            with database() as db:
                row=db.execute('SELECT request,execution FROM compute_tasks WHERE id=%s',(task['id'],)).fetchone()
                self.assertEqual(row['execution']['engine'],live_cases.ENGINE)
                self.assertEqual(row['request']['target_body']['arm_span_cm'],168)
            self.assertEqual(self.alice.get('/api/tasks/'+task['id']).status_code,404)
            self.alice.patch('/api/videos/'+self.video_id,json={'visibility':'private'})
            self.assertEqual(self.bob.get('/api/tasks/'+task['id']).status_code,404)
            self.assertEqual(self.bob.post('/api/tasks/generate',json=self.request,headers={'Idempotency-Key':'revoked'}).status_code,404)

    def test_stale_unsupported_and_csrf(self):
        with patch('backend.compute.live_cases.prepared',return_value=self.spec):
            self.request['source_analysis_version']='stale'
            self.assertEqual(self.bob.post('/api/tasks/generate',json=self.request,headers={'Idempotency-Key':'stale'}).status_code,409)
        with patch('backend.compute.live_cases.prepared',return_value=None):
            self.assertEqual(self.bob.post('/api/tasks/generate',json=self.request,headers={'Idempotency-Key':'unsupported'}).status_code,409)
        token=self.bob.headers.pop('x-csrf-token')
        try:self.assertEqual(self.bob.post('/api/tasks/generate',json=self.request).status_code,403)
        finally:self.bob.headers['x-csrf-token']=token
