"""Packaged preview import preserves profiles and local account boundaries."""
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from backend.db import portable_demo


class PortableDemoTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.base = Path(self.temp.name).resolve()
        self.source = self.base/'runtime'
        self.storage = self.base/'private'
        (self.source/'showcase').mkdir(parents=True)
        (self.source/'videos').mkdir()
        cases = []
        for index in range(1,4):
            trial = f'trial{index}'
            (self.source/f'showcase/{trial}.mp4').write_bytes(b'preview fixture')
            (self.source/f'showcase/{trial}-wall.jpg').write_bytes(b'wall fixture')
            (self.source/f'videos/{trial}.mp4').write_bytes(b'original fixture')
            cases.append(dict(id=trial, name='Corner Study' if index==2 else f'Trial {index}', height=170 if index==2 else 180,
                              span=175 if index==2 else None, sha256='fixture'))
        (self.source/'showcase/cases.json').write_text(json.dumps(cases))
        self.accounts = self.base/'accounts.local.json'
        self.accounts.write_text(json.dumps(dict(accounts=[dict(username='test_demo', password='local-fixture-only') ])))
        self.config = self.base/'showcase.local.json'
        for item in (patch.object(portable_demo.runtime, 'BUNDLED', self.source),
                     patch.object(portable_demo.runtime, 'verify_source'),
                     patch.object(portable_demo.runtime, 'verify_group'),
                     patch.object(portable_demo.storage, 'root', return_value=self.storage)):
            item.start(); self.addCleanup(item.stop)

    def test_profiles_provenance_and_private_copy(self):
        portable_demo.prepare(self.accounts, self.config)
        data = json.loads(self.config.read_text())
        self.assertEqual(len(data['cases']), 3)
        self.assertEqual(data['cases'][1]['target_arm_span_cm'], 175)
        self.assertIsNone(data['cases'][0]['target_arm_span_cm'])
        self.assertEqual(self.config.stat().st_mode & 0o777, 0o600)
        for case in data['cases']:
            provenance = json.loads((self.storage/case['artifacts']['provenance']).read_text())
            self.assertFalse(provenance['algorithm_run'])
            self.assertTrue(provenance['precomputed'])
            self.assertFalse(provenance['physical_validation'])
            self.assertEqual((self.storage/case['artifacts']['video']).read_bytes(), b'preview fixture')
        self.assertEqual(data['accounts'], json.loads(self.accounts.read_text())['accounts'])

    def test_existing_config_and_changed_media_remain_untouched(self):
        portable_demo.prepare(self.accounts, self.config)
        before = self.config.read_bytes()
        with self.assertRaises(FileExistsError):
            portable_demo.prepare(self.accounts, self.config)
        self.assertEqual(self.config.read_bytes(), before)
        target = next(self.storage.rglob('video.mp4'))
        target.write_bytes(b'local edit')
        with self.assertRaisesRegex(ValueError, 'changed'):
            portable_demo.prepare(self.accounts, self.base/'second.local.json')
        self.assertEqual(target.read_bytes(), b'local edit')

    def test_titles_match_existing_demo_catalog(self):
        portable_demo.prepare(self.accounts, self.config)
        template = Path(__file__).resolve().parents[2]/'demo/showcase.example.json'
        expected = {c['route_id']: c['title'] for c in json.loads(template.read_text())['cases']}
        actual = {c['route_id']: c['title'] for c in json.loads(self.config.read_text())['cases']}
        # demo_catalog.seed reuses existing videos by owner and title.
        self.assertEqual(actual, expected)

    def test_in_repository_account_configs_require_the_ignored_directory(self):
        repo = Path(__file__).resolve().parents[2]
        for relative in ('portable-review.local.json', 'demo/nested/portable-review.local.json'):
            destination = repo/relative
            self.assertFalse(destination.exists())
            with self.subTest(path=relative), self.assertRaisesRegex(ValueError, 'outside the repository'):
                portable_demo.prepare(self.accounts, destination)
            self.assertFalse(destination.exists())

    def test_resource_verification_failure_prevents_writes(self):
        with patch.object(portable_demo.runtime, 'verify_group', side_effect=ValueError('Missing cases archive')):
            with self.assertRaisesRegex(ValueError, 'Missing cases'):
                portable_demo.prepare(self.accounts, self.config)
        self.assertFalse(self.config.exists())
        self.assertFalse(self.storage.exists())

    def test_wrong_case_inventory_rejected(self):
        (self.source/'showcase/cases.json').write_text('[{"id":"../escape"}]')
        with self.assertRaisesRegex(ValueError, 'three prepared'):
            portable_demo.prepare(self.accounts, self.config)
