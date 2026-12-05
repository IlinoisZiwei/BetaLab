"""Maintainer-only, local build of the pinned source and two resource archives.

Source: CIS5810 Beta_Translator; see algorithm_runtime/NOTICE.md. No network I/O.
Run from the BetaLab root: python -m scripts.package_algorithm SOURCE OUTPUT.
"""
import argparse
import json
from pathlib import Path
import shutil
import zipfile
from backend.compute.runtime import BUNDLED, SOURCE_COMMIT, SOURCE_URL, digest, verify_source

REPO = BUNDLED.parent


def inventory(source):
    code = list((source / 'beta_translator').glob('*.py')) + list((source / 'data').glob('*.json'))
    code += [source / 'requirements.txt', source / 'configs/users/trial_user_175.json']
    cases = []
    for trial in ('trial1', 'trial2', 'trial3'):
        config = source / f'configs/trials/{trial}.json'
        code.append(config)
        cfg = json.loads(config.read_text())
        cases += [source / cfg['video'], source / cfg['baseline']]
        root = source / cfg['input_root']
        for folder in ('state', 'tables', 'automatic/predictions'):
            cases += [p for p in (root / folder).iterdir() if p.is_file() and not p.name.startswith('.')]
        cases.append(root / 'automatic/wholebody.npz')
    # Trial3's calibration verifies these diagnostic images as well as its JSON.
    cases += [source / 'outputs/trial3/images' / name for name in ('white_wall_grid.png', 'white_wall_metric.png')]
    models = [source / f'models/{n}' for n in ('model_final.pth', 'pose_landmarker.task', 'experiment_config.yml')]
    models += [source / f'models/contact_v1/{n}' for n in ('deployment.json', 'MODEL_CARD.md', 'model_1.pt', 'model_2.pt', 'model_3.pt')]
    models += [source / 'training_data/model_cache/hub/checkpoints' / name for name in (
        'rtmw-dw-x-l_simcc-cocktail14_270e-384x288_20231122.onnx',
        'yolox_m_8xb8-300e_humanart-c2c7a14a.onnx')]
    return {group: {p.relative_to(source).as_posix(): p for p in sorted(set(files))}
            for group, files in (('source', code), ('cases', cases), ('models', models))}


def build(source, output):
    source, output = Path(source).resolve(), Path(output).resolve()
    verify_source(source)
    output.mkdir(parents=True, exist_ok=False)
    groups = inventory(source)
    cards = []
    metadata = REPO / 'src/public-demo/cases.json'
    groups['cases']['showcase/cases.json'] = metadata
    for case in json.loads(metadata.read_text()):
        trial = case['id']
        profile = f"{case['height']:g} cm height / {case['span']:g} cm arm span" if case['span'] else f"{case['height']:g} cm height; arm span not recorded"
        if digest(REPO / 'public' / case['video']) != case['sha256']:
            raise ValueError('Public preview identity changed: ' + trial)
        groups['cases'][f'showcase/{trial}.mp4'] = REPO / f'public/demo/{trial}.mp4'
        groups['cases'][f'showcase/{trial}-wall.jpg'] = REPO / 'public' / case['wall']
        cards.append(f'<article><h2>{trial.title()}</h2><p>Pre-generated skeleton: {profile}.</p>'
                     f'<h3>Skeleton</h3><video controls preload="metadata" src="{trial}.mp4"></video>'
                     f'<h3>Original</h3><video controls preload="metadata" src="../videos/{trial}.mp4"></video></article>')
    viewer = output / 'preview.html'
    viewer.write_text('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width">'
        '<title>BetaLab case preview</title><style>body{font:16px system-ui;margin:24px auto;padding:0 16px;max-width:850px;'
        'background:#f0f5fa;color:#21364a}video{display:block;width:100%;max-height:70vh;background:#17232f}'
        'article{padding:20px;margin:24px 0;background:white;border-radius:16px}</style>'
        '<h1>BetaLab · Three cases</h1><p>Offline, pre-generated demonstrations from CIS5810 Beta Translator. '
        'These videos do not run an algorithm or certify feasible climbing. Each original timeline is preserved. '
        'For new body proportions, install the runtime and use BetaLab Generate.</p>' + ''.join(cards) + '</html>')
    groups['cases']['showcase/index.html'] = viewer
    manifest = dict(schema_version=1, source_url=SOURCE_URL, source_commit=SOURCE_COMMIT, groups={})
    for group, files in groups.items():
        manifest['groups'][group] = {}
        for name, path in sorted(files.items()):
            if path.is_symlink() or not path.is_file():
                raise ValueError('Missing/unsafe package input: ' + str(path))
            manifest['groups'][group][name] = dict(bytes=path.stat().st_size, sha256=digest(path))
            if group == 'source':
                destination = BUNDLED / name
                if destination.exists() and digest(destination) != digest(path):
                    raise ValueError('Refusing to overwrite edited scientific source: ' + name)
                destination.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(path, destination)
    (BUNDLED / 'manifest.json').write_text(json.dumps(manifest, indent=2, sort_keys=True) + '\n')
    checksums = []
    for group in ('cases', 'models'):
        archive = output / f'betalab-{group}-{SOURCE_COMMIT[:8]}.zip'
        with zipfile.ZipFile(archive, 'x', compression=zipfile.ZIP_DEFLATED, compresslevel=6) as bundle:
            for name, path in sorted(groups[group].items()):
                info = zipfile.ZipInfo(name, date_time=(2026, 1, 1, 0, 0, 0))
                info.compress_type = zipfile.ZIP_DEFLATED
                info.external_attr = 0o100644 << 16
                with path.open('rb') as incoming, bundle.open(info, 'w', force_zip64=True) as outgoing:
                    shutil.copyfileobj(incoming, outgoing)
        checksums.append(f'{digest(archive)}  {archive.name}')
        print(f'{group}: {len(groups[group])} files, {archive.stat().st_size / 1024**2:.1f} MiB', flush=True)
    (output / 'SHA256SUMS.txt').write_text('\n'.join(checksums) + '\n')
    shutil.copyfile(BUNDLED / 'manifest.json', output / 'manifest.json')
    shutil.copyfile(BUNDLED / 'NOTICE.md', output / 'NOTICE.md')
    viewer.unlink()  # Included only inside the cases archive.
    verify_source(BUNDLED)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    build(args.source, args.output)
