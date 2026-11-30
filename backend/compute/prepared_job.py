"""Run new personalized trajectories, preserving historical demo outputs.

Calls CIS5810 Beta_Translator BodyModel/body_pipeline/trials at ff85726da2fbbd2616c409b01d6c03833ab62ce9.
Body dimensions reuse BetaLab's cited fit_trial2.profile_for adapter. This module
only orchestrates, renders and publishes; it does not alter the source solver.
"""
import json
from pathlib import Path
import shutil
import sys
import numpy as np
from . import live_cases, storage
from .contracts import Result
from .fit_trial2 import profile_for, fit as fit_trial2
from .prepare_trial2 import write
from .render_video import render
from .prepared_moments import build_report


def execute(job):
    source, directory = Path(job['source']), Path(job['directory'])
    spec, request = job['prepared'], job['request']
    def progress(stage, message='', **_):
        print(stage, message, flush=True)
        path = directory / 'progress.tmp'
        write(path, dict(stage=stage, message=message))
        path.replace(directory / 'progress.json')
    progress('validating', 'Verifying pinned observations and source code')
    live_cases.verify_files(source, spec)
    sys.path.insert(0, str(source))
    from beta_translator.body_model import BodyModel
    from beta_translator.body_pipeline import verified_run
    from beta_translator.trials import load_config, load_trial
    body = request['target_body']
    progress('adapting', 'New full-sequence solve; no technique comparison')
    if spec['trial'] == 'trial2':
        # Confirmed angles are relative to horizontal; source scene uses vertical.
        result = fit_trial2(source, directory/'calibrated', body['height_cm'], body['arm_span_cm'],
                            'all', spec['iterations'], scene_angles=(62., 20.))
        project = directory/'calibrated/project'
    else:
        project = source
        profile = profile_for(source, body['height_cm'], body['arm_span_cm'])
        result = BodyModel(user_profile=profile).fit(spec['trial'], project=project, frames='all',
            iterations=spec['iterations'], candidates=('steady',), output_root=directory/'solve',
            render=False, progress=lambda message, **_: progress('adapting', message))
    run = Path(result['output_dir'])
    verified_run(run)
    candidate = result['selected_candidate']
    output = directory/'output'
    output.mkdir()
    cfg = load_config(project, spec['trial'])
    if spec['trial'] == 'trial2':
        from .prepared_trial2 import load_trial as load_scene
    else:
        load_scene = load_trial
    _, _, scene, _, _ = load_scene(project, cfg, body['height_cm'])
    with np.load(run/candidate/'trajectory.npz', allow_pickle=False) as trajectory:
        if not np.array_equal(trajectory['frames'], np.arange(spec['frames'])):
            raise ValueError('Full native timeline required')
        uv = scene.pixels(trajectory['joints'])
        xyz = np.concatenate((uv, np.ones(uv.shape[:-1]+(1,))), axis=-1)
        labels, known = trajectory['labels'], trajectory['known'] & ~trajectory['ground']
        contact_px = scene.pixels(trajectory['contacts'])
        holds = [dict(id=label, center_px=np.median(contact_px[(labels==label)&known], axis=0).tolist())
                 for label in sorted(set(str(x) for x in labels[known]))]
        screen = dict(camera=dict(R=np.eye(3), K=np.eye(3), t_cm=[0,0,0]), assumptions=dict(wall_polygons_px={}))
        progress('rendering', 'Rendering newly solved trajectory above original recording')
        render(job['video'], xyz, screen, holds, labels, known, output/'video.mp4',
               f"Computed {body['height_cm']:g} cm / span {body['arm_span_cm']:g} cm | diagnostic only",
               progress, geometry_failed=result['specification_status']=='fail',
               diagnostic_label='MODEL DIAGNOSTIC - physical feasibility not validated')
    for src, name in ((run/candidate/'trajectory.npz','trajectory.npz'),
                      (run/candidate/'constraints.csv','constraints.csv'),
                      (run/candidate/'metrics.csv','metrics.csv'),
                      (run/'user_profile.json','body-profile.json')):
        shutil.copyfile(src, output/name)
    write(output/'diagnostics.json', dict(summary=result['ranking'][0],
        solver=json.loads((run/candidate/'summary.json').read_text())['solver'],
        physical_validation=False, technique_comparison=False))
    live_cases.verify_files(source, spec)
    write(output/'provenance.json', dict(source_commit=spec['source_commit'], case=spec['trial'],
        input_version=live_cases.version(spec), input_sha256=spec['input_sha256'],
        algorithm_run=True, precomputed=False, target_body=body, iterations=spec['iterations'],
        scene=json.loads((run/'scene.json').read_text()),
        source_provenance=result['provenance'],
        adapter_sha256={name:storage.digest(Path(__file__).with_name(name)) for name in
                        ('prepared_job.py','prepared_trial2.py','prepared_moments.py','live_cases.py','fit_trial2.py','calibration.py','render_video.py')}))
    report = build_report(output, spec['frames'], spec['fps'], request['video_id'])
    write(output/'moments.json', report)
    artifacts = {}
    for path in output.iterdir():
        mime = {'.mp4':'video/mp4','.png':'image/png','.json':'application/json','.csv':'text/csv'}.get(path.suffix,'application/octet-stream')
        name = {'video.mp4':'video','video.png':'poster','diagnostics.json':'diagnostics','provenance.json':'provenance'}.get(path.name,path.stem)
        artifacts[name] = dict(storage_key=f"published/{job['id']}/{path.name}", media_type=mime, sha256=storage.digest(path))
    value = Result(kind='generate', is_mock=False, algorithm_version=live_cases.ENGINE,
        source_analysis_version=live_cases.version(spec), calibration_version=spec['calibration'],
        source_video_id=request['video_id'], frame_count=spec['frames'], fps=spec['fps'],
        target_body=body, original_body=None, artifacts=artifacts,
        quality=dict(evidence='low_confidence', geometry_status='assumed', check_scope='full_model',
                     warnings=['New numerical trajectory; template body proportions and scene assumptions remain.',
                               'Process completion does not imply convergence or physical feasibility.']),
        baseline_status='failed' if result['specification_status']=='fail' else 'insufficient_evidence',
        technique_status='not_requested', moments=report['moments'])
    write(directory/'result.json', value.model_dump(mode='json'))
    progress('publishing', 'Validated video and diagnostics ready')


if __name__ == '__main__':
    execute(json.loads(Path(sys.argv[1]).read_text()))
