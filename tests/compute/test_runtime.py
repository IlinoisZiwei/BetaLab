"""Portable install, integrity and external-checkout compatibility regressions."""
import hashlib
import json
import os
from pathlib import Path
import stat
import tempfile
import unittest
from unittest.mock import patch
import warnings
import zipfile
from backend.compute import runtime, runtime_assets


class RuntimeTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name) / 'runtime'
        self.root.mkdir()
        self.data = dict(schema_version=1, source_url=runtime.SOURCE_URL,
                         source_commit=runtime.SOURCE_COMMIT, groups={})
        self.contents = {'source': {'beta_translator/__init__.py': b'# upstream fixture\n'},
                         'cases': {'videos/trial1.mp4': b'fixture only'},
                         'models': {'models/weight.bin': b'model fixture'}}
        for group, files in self.contents.items():
            self.data['groups'][group] = {n: dict(bytes=len(b), sha256=hashlib.sha256(b).hexdigest()) for n, b in files.items()}
        self.write_manifest()
        for name, content in self.contents['source'].items():
            path = self.root / name
            path.parent.mkdir(parents=True)
            path.write_bytes(content)

    def write_manifest(self):
        (self.root/'manifest.json').write_text(json.dumps(self.data))

    def archive(self, entries=None):
        path = Path(self.temp.name)/'cases.zip'
        with warnings.catch_warnings(), zipfile.ZipFile(path, 'w') as archive:
            warnings.simplefilter('ignore', UserWarning)
            for name, content in entries or list(self.contents['cases'].items()):
                archive.writestr(name, content)
        return path

    def test_default_and_explicit_paths(self):
        with patch.dict(os.environ, {'BETA_TRANSLATOR_ROOT': '', 'BETA_TRANSLATOR_PYTHON': ''}):
            self.assertEqual(runtime.resolve_source(), runtime.BUNDLED.resolve())
            self.assertEqual(runtime.scientific_python(), runtime.BUNDLED/'.venv/bin/python')
        with patch.dict(os.environ, {'BETA_TRANSLATOR_ROOT': str(self.root), 'BETA_TRANSLATOR_PYTHON': '/custom/python'}):
            self.assertEqual(runtime.resolve_source(), self.root.resolve())
            self.assertEqual(runtime.scientific_python(), Path('/custom/python'))
            self.assertEqual(runtime.resolve_source('/tmp/explicit'), Path('/tmp/explicit').resolve())

    def test_bundle_works_without_git_and_rejects_source_changes(self):
        with patch.object(runtime.subprocess, 'check_output', side_effect=AssertionError('Git must not be used')):
            self.assertEqual(runtime.verify_source(self.root), runtime.SOURCE_COMMIT)
        (self.root/'beta_translator/__init__.py').write_text('changed')
        with self.assertRaisesRegex(ValueError, 'changed source'):
            runtime.verify_source(self.root)

    def test_extra_modules_and_wrong_revision_are_rejected(self):
        (self.root/'beta_translator/extra.py').write_text('')
        with self.assertRaisesRegex(ValueError, 'inventory'):
            runtime.verify_source(self.root)
        self.data['source_commit'] = 'other'
        self.write_manifest()
        with self.assertRaisesRegex(ValueError, 'revision'):
            runtime.manifest(self.root)

    def test_external_checkout_pin_and_dirty_checks_remain(self):
        (self.root/'manifest.json').unlink()
        with patch.object(runtime.subprocess, 'check_output', side_effect=[runtime.SOURCE_COMMIT+'\n', '']):
            self.assertEqual(runtime.verify_source(self.root), runtime.SOURCE_COMMIT)
        with patch.object(runtime.subprocess, 'check_output', return_value='wrong'):
            with self.assertRaisesRegex(ValueError, 'revision'):
                runtime.verify_source(self.root)
        with patch.object(runtime.subprocess, 'check_output', side_effect=[runtime.SOURCE_COMMIT, 'diff']):
            with self.assertRaisesRegex(ValueError, 'uncommitted'):
                runtime.verify_source(self.root)

    def test_install_and_repeat_are_idempotent(self):
        archive = self.archive()
        for _ in range(2):
            self.assertEqual(runtime_assets.install(archive, 'cases', self.root), 1)
        self.assertEqual((self.root/'videos/trial1.mp4').read_bytes(), b'fixture only')

    def test_corrupt_pack_is_not_partly_installed(self):
        with self.assertRaisesRegex(ValueError, 'checksum'):
            runtime_assets.install(self.archive([('videos/trial1.mp4', b'xxxxxxxxxxxx')]), 'cases', self.root)
        self.assertFalse((self.root/'videos').exists())

    def test_wrong_size_missing_extra_and_duplicate_entries(self):
        for entries in ([('videos/trial1.mp4', b'wrong size')], [('other', b'x')],
                        [('videos/trial1.mp4', b'fixture only')]*2):
            with self.subTest(entries=entries), self.assertRaises(ValueError):
                runtime_assets.install(self.archive(entries), 'cases', self.root)
        self.assertFalse((self.root/'videos').exists())

    def test_local_edits_are_never_overwritten(self):
        archive = self.archive()
        runtime_assets.install(archive, 'cases', self.root)
        target = self.root/'videos/trial1.mp4'
        target.write_bytes(b'local edit')
        with self.assertRaisesRegex(ValueError, 'overwrite'):
            runtime_assets.install(archive, 'cases', self.root)
        self.assertEqual(target.read_bytes(), b'local edit')

    def test_archive_symlinks_and_existing_parent_symlinks_rejected(self):
        info = zipfile.ZipInfo('videos/trial1.mp4')
        info.create_system = 3
        info.external_attr = (stat.S_IFLNK | 0o777) << 16
        with self.assertRaisesRegex(ValueError, 'Invalid archive'):
            runtime_assets.install(self.archive([(info, b'fixture only')]), 'cases', self.root)
        (self.root/'videos').symlink_to(Path(self.temp.name), target_is_directory=True)
        with self.assertRaisesRegex(ValueError, 'symlinks'):
            runtime_assets.install(self.archive(), 'cases', self.root)

    def test_unsafe_manifest_paths_rejected(self):
        for name in ('../escape', '/tmp/escape', 'a/../escape', 'a\\escape', 'C:/escape', 'a//b', './a'):
            with self.subTest(name=name), self.assertRaises(ValueError):
                runtime.member_path(self.root, name)

    def test_missing_resource_group_fails_clearly(self):
        with self.assertRaisesRegex(ValueError, 'matching models archive'):
            runtime.verify_group(self.root, 'models')


if __name__ == '__main__':
    unittest.main()
