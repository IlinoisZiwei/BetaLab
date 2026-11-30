"""Local prepared-case capabilities; no synthetic source-analysis tasks.

Source: CIS5810 Beta_Translator BodyModel/body_pipeline at SOURCE_COMMIT.
BetaLab owns request authorization, evidence snapshots and task orchestration.
"""
import hashlib
import json
import os
from pathlib import Path
from fastapi import HTTPException
from . import storage
from .prepare_trial2 import SOURCE_COMMIT

ENGINE = 'prepared-body-v1'
VIDEOS = {
    'trial1': 'db656ed38a93a619f6df7dbd65804718860aa9191e650a1a92952ab6063a007a',
    'trial2': storage.TRIAL2_SHA256,
    'trial3': '8b5f96c2cd634c82e28d09eba62ba9bf6939bea34cbafe15be1388d831b6eff4',
}


def version(spec):
    return hashlib.sha256(json.dumps(spec, sort_keys=True).encode()).hexdigest()


def lookup(payload):
    if os.getenv('BETALAB_DEMO_COMPUTE_ENABLED') != '1' or os.getenv('COMPUTE_MODE', 'real') != 'real':
        return None
    path = storage.root() / 'live-cases.json'
    if not path.is_file():
        return None
    registry = json.loads(path.read_text())
    for trial, sha in VIDEOS.items():
        if payload.get('source_sha256') == sha:
            spec = registry.get(trial)
            if spec and spec.get('engine') == ENGINE and spec.get('source_commit') == SOURCE_COMMIT and spec.get('video_sha256') == sha:
                return spec
    return None


def prepared(db, video_id):
    row = db.execute('SELECT payload FROM demo_previews WHERE video_id=%s', (video_id,)).fetchone()
    return lookup(row['payload']) if row else None


def reference(spec):
    return dict(source_analysis_id='prepared:' + spec['trial'], source_analysis_version=version(spec),
                calibration_version=spec['calibration'], is_mock=False, baseline_status='not_checked',
                original_body=None, algorithm_version=ENGINE,
                quality=dict(warnings=['Prepared observations; scene and body proportions include assumptions.']))


def validate(request, spec):
    if request['source_analysis_id'] != 'prepared:' + spec['trial'] or request['source_analysis_version'] != version(spec):
        raise HTTPException(409, 'Prepared inputs changed; reopen Generate before submitting again')
    if request.get('compare_techniques'):
        raise HTTPException(422, 'Prepared generation does not compare techniques')


def verify_files(source, spec):
    for name, expected in spec['input_sha256'].items():
        path = (source / name).resolve()
        if not path.is_relative_to(source.resolve()) or storage.digest(path) != expected:
            raise ValueError('Prepared source evidence changed: ' + name)


def prepare(source, destination, iterations=15):
    """Validate all three input loaders, pin hashes; never run a solver."""
    import subprocess
    import sys
    source = Path(source).resolve()
    if subprocess.check_output(['git', '-C', str(source), 'rev-parse', 'HEAD'], text=True).strip() != SOURCE_COMMIT:
        raise ValueError('Review the source revision before enabling computation')
    if subprocess.check_output(['git', '-C', str(source), 'diff', 'HEAD', '--', 'beta_translator', 'configs', 'data'], text=True):
        raise ValueError('Source code/configuration has uncommitted changes')
    if not 1 <= iterations <= 300:
        raise ValueError('Iterations must be between 1 and 300')
    sys.path.insert(0, str(source))
    from beta_translator.body_pipeline import input_hashes
    from beta_translator.trials import load_config, load_trial
    registry = {}
    for trial, sha in VIDEOS.items():
        cfg = load_config(source, trial)
        if trial == 'trial2':
            from .prepared_trial2 import load_trial as load_calibrated
            load_calibrated(source, {**cfg, 'scene': {**cfg['scene'], 'middle_deg':62., 'upper_deg':20., 'spacing_cm':14.3}}, 175.)
        else:
            load_trial(source, cfg, 175.)
        hashes = input_hashes(source, cfg)
        for name in (f'configs/trials/{trial}.json', 'configs/users/trial_user_175.json'):
            hashes[name] = storage.digest(source / name)
        if hashes[cfg['video']] != sha:
            raise ValueError('Video identity mismatch: ' + trial)
        registry[trial] = dict(engine=ENGINE, trial=trial, source_commit=SOURCE_COMMIT,
            video_sha256=sha, input_sha256=hashes, iterations=iterations,
            calibration='grid143-horizontal28-70' if trial == 'trial2' else 'upstream-assumed-scene',
            frames=cfg['frame_count'], fps=cfg['fps'])
    destination = Path(destination)
    destination.parent.mkdir(parents=True, exist_ok=True)
    temporary = destination.with_suffix('.tmp')
    temporary.write_text(json.dumps(registry, indent=2) + '\n')
    temporary.replace(destination)
    print('Verified Trial1, Corner Study and Trial3. No solver run. Registry:', destination)


if __name__ == '__main__':
    import argparse
    from dotenv import load_dotenv
    load_dotenv(Path(__file__).resolve().parents[2] / '.env')
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', type=Path, required=True)
    parser.add_argument('--output', type=Path, default=storage.root() / 'live-cases.json')
    parser.add_argument('--iterations', type=int, default=15)
    args = parser.parse_args()
    prepare(args.source, args.output, args.iterations)
