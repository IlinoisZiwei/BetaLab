"""Prepare packaged demos for the existing authenticated catalog seed command.

Copies only verified public preview media into private storage; never runs a
solver, changes an account, or publishes anything. Beta Translator attribution
is recorded in each preview's provenance.
"""
import argparse
import json
import os
from pathlib import Path
import shutil
from backend.compute import runtime, storage
from backend.db.demo_accounts import load


def prepare(accounts_path, config_path):
    config_path = Path(config_path).resolve()
    if not config_path.name.endswith('.local.json'):
        raise ValueError('Use a Git-ignored *.local.json config in demo/')
    repo = Path(__file__).resolve().parents[2]
    if config_path.is_relative_to(repo) and config_path.parent != repo/'demo':
        raise ValueError('Keep account configs in demo/*.local.json or outside the repository')
    if config_path.exists():
        raise FileExistsError('Existing account config is never overwritten')
    accounts = load(accounts_path)
    source = runtime.BUNDLED
    runtime.verify_source(source)
    runtime.verify_group(source, 'cases')
    cases = []
    metadata = json.loads((source/'showcase/cases.json').read_text())
    if len(metadata) != 3 or {case['id'] for case in metadata} != {'trial1', 'trial2', 'trial3'}:
        raise ValueError('Expected exactly three prepared cases')
    for case in metadata:
        trial = case['id']
        key = f'demo/portable-{runtime.SOURCE_COMMIT[:8]}/{trial}'
        destination = storage.root()/key
        if destination.resolve() != destination or any(p.is_symlink() for p in (destination, *destination.parents)):
            raise ValueError('Demo storage must not follow symlinks')
        destination.mkdir(parents=True, exist_ok=True)
        files = {'video.mp4': source/f'showcase/{trial}.mp4', 'wall.jpg': source/f'showcase/{trial}-wall.jpg'}
        for name, path in files.items():
            target = destination/name
            if target.exists() and runtime.digest(target) != runtime.digest(path):
                raise ValueError('Local preview changed; choose a clean private storage directory')
            if not target.exists():
                shutil.copyfile(path, target)
        provenance = dict(source_url=runtime.SOURCE_URL, source_commit=runtime.SOURCE_COMMIT,
            precomputed=True, algorithm_run=False, physical_validation=False,
            original_sha256=runtime.digest(source/f'videos/{trial}.mp4'), video_sha256=case['sha256'],
            target_height_cm=case['height'], target_arm_span_cm=case['span'],
            scope='Packaged historical public preview; original solver outputs are unchanged')
        content = json.dumps(provenance, indent=2)+'\n'
        target = destination/'provenance.json'
        if target.exists() and target.read_text() != content:
            raise ValueError('Local preview provenance changed')
        target.write_text(content)
        cases.append(dict(route_id='r1' if trial=='trial2' else 'demo-'+trial,
            title=case['name']+(' · Demo' if trial=='trial2' else ' · Demo Study'),
            original=str(source/f'videos/{trial}.mp4'),
            target_height_cm=case['height'], target_arm_span_cm=case['span'],
            frame_count={'trial1':417,'trial2':976,'trial3':503}[trial],
            artifacts={name:f'{key}/{filename}' for name, filename in
                       (('video','video.mp4'),('wall','wall.jpg'),('provenance','provenance.json'))},
            limitations=['Historical pre-generated diagnostic, not a new computation or a validated climbing recommendation.',
                         'Scene and body proportions include assumptions. No technique comparison.',
                         'Original recording venue is unverified; catalog placement is for demonstration.']))
    config_path.parent.mkdir(parents=True, exist_ok=True)
    descriptor = os.open(config_path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(descriptor, 'w') as output:
        json.dump(dict(accounts=accounts, cases=cases), output, indent=2)
    print('Prepared three private preview copies and local catalog config; no account or database was changed.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('accounts', type=Path, help='Your local accounts JSON; never distribute passwords')
    parser.add_argument('--output', type=Path, default=Path('demo/portable-showcase.local.json'))
    args = parser.parse_args()
    prepare(args.accounts, args.output)
