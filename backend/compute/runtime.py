"""Locate and verify the portable CIS5810 Beta Translator runtime.

BetaLab owns this packaging adapter; scientific files retain their upstream bytes.
An explicitly configured external checkout remains supported.
"""
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import subprocess

SOURCE_COMMIT = 'ff85726da2fbbd2616c409b01d6c03833ab62ce9'
SOURCE_URL = 'https://github.com/IlinoisZiwei/Beta_Translator'
BUNDLED = Path(__file__).resolve().parents[2] / 'algorithm_runtime'


def resolve_source(source=None):
    return Path(source or os.getenv('BETA_TRANSLATOR_ROOT') or BUNDLED).resolve()


def scientific_python(source=None):
    return Path(os.getenv('BETA_TRANSLATOR_PYTHON') or resolve_source(source) / '.venv/bin/python')


def digest(path):
    with Path(path).open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def member_path(root, name):
    """Portable archive paths; refuse traversal and symlinks, including parents."""
    parts = PurePosixPath(name).parts
    if not parts or '\\' in name or ':' in name or name != '/'.join(parts) or any(p in ('.', '..', '/') for p in parts):
        raise ValueError('Invalid runtime path: ' + name)
    path = Path(root)
    for part in parts:
        path /= part
        if path.is_symlink():
            raise ValueError('Runtime symlinks are not allowed: ' + name)
    if not path.resolve().is_relative_to(Path(root).resolve()):
        raise ValueError('Runtime path escapes its directory')
    return path


def manifest(source=None):
    source = resolve_source(source)
    data = json.loads((source / 'manifest.json').read_text())
    if data.get('schema_version') != 1 or data.get('source_commit') != SOURCE_COMMIT or data.get('source_url') != SOURCE_URL:
        raise ValueError('Unsupported runtime manifest/source revision')
    seen = set()
    if set(data['groups']) != {'source', 'cases', 'models'}:
        raise ValueError('Runtime manifest must describe source, cases and models')
    for files in data['groups'].values():
        if not files:
            raise ValueError('Empty runtime group')
        for name, info in files.items():
            member_path(source, name)
            if name in seen or len(info['sha256']) != 64 or info['bytes'] < 0:
                raise ValueError('Invalid/duplicate runtime manifest entry')
            seen.add(name)
    return data


def verify_group(source, group):
    source = resolve_source(source)
    files = manifest(source)['groups'][group]
    for name, info in files.items():
        path = member_path(source, name)
        if not path.is_file() or path.stat().st_size != info['bytes'] or digest(path) != info['sha256']:
            raise ValueError(f'Missing or changed {group} resource: {name}. Install the matching {group} archive.')
    return len(files)


def verify_source(source=None):
    source = resolve_source(source)
    if (source / 'manifest.json').is_file():
        files = manifest(source)['groups']['source']
        verify_group(source, 'source')
        actual = {p.relative_to(source).as_posix() for p in (source / 'beta_translator').rglob('*.py')}
        expected = {n for n in files if n.startswith('beta_translator/') and n.endswith('.py')}
        if actual != expected or not expected:
            raise ValueError('Algorithm module inventory changed')
    else:
        commit = subprocess.check_output(['git', '-C', str(source), 'rev-parse', 'HEAD'], text=True, stderr=subprocess.DEVNULL, timeout=10).strip()
        if commit != SOURCE_COMMIT:
            raise ValueError('Review changed Beta Translator revision first')
        changed = subprocess.check_output(['git', '-C', str(source), 'diff', 'HEAD', '--', 'beta_translator', 'configs', 'data'], text=True, timeout=10)
        if changed:
            raise ValueError('Scientific code/configuration has uncommitted changes')
    return SOURCE_COMMIT
