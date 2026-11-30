"""Attach review moments to explicit existing local tasks without rerunning a solve.

Original videos, trajectories, diagnostics and provenance remain byte-identical.
The previous result manifest and each report version are retained privately.
"""
import argparse
import hashlib
import json
from pathlib import Path
from uuid import UUID

from psycopg.types.json import Jsonb
from backend.database import database
from . import live_cases, service, storage
from .contracts import Result
from .prepared_moments import build_report, INPUTS


def write_once(path, data):
    if path.exists():
        if path.read_bytes() != data:
            raise ValueError('Existing review evidence differs')
    else:
        with path.open('xb') as stream:
            stream.write(data)


def refresh(task_id):
    task_id = str(UUID(str(task_id)))
    with database() as db:
        row = db.execute('SELECT t.*, r.payload FROM compute_tasks t JOIN compute_results r ON r.task_id=t.id '
                         'WHERE t.id=%s FOR UPDATE OF t,r', (task_id,)).fetchone()
        if not row or row['state'] != 'succeeded' or row['is_mock']:
            raise ValueError('An existing successful real task is required')
        service.source(db, row['source_video_id'], row['owner_id'], lock=True)
        result = row['payload']
        if result['algorithm_version'] != live_cases.ENGINE or result['kind'] != 'generate':
            raise ValueError('Only full-body prepared cases can receive these review moments')
        directory = storage.root()/'published'/task_id
        for filename in INPUTS:
            artifact = result['artifacts'][Path(filename).stem]
            if (artifact['storage_key'] != f'published/{task_id}/{filename}'
                    or storage.digest(storage.resolve(artifact['storage_key'])) != artifact['sha256']):
                raise ValueError('Original evidence failed integrity verification: ' + filename)
        report = build_report(directory, result['frame_count'], result['fps'], result['source_video_id'])
        if report['source_analysis_version'] != result['source_analysis_version']:
            raise ValueError('Report provenance does not match the task')
        data = (json.dumps(report, indent=2, sort_keys=True)+'\n').encode()
        sha = hashlib.sha256(data).hexdigest()
        name = f'moments-{sha}.json'
        artifact = dict(storage_key=f'published/{task_id}/{name}', media_type='application/json', sha256=sha)
        if result['moments'] == report['moments'] and result['artifacts'].get('moments') == artifact:
            write_once(directory/name, data)
            return dict(task_id=task_id, case=report['case'], changed=False, moments=len(report['moments']))
        updated = {**result, 'moments': report['moments'], 'artifacts': {**result['artifacts'], 'moments': artifact}}
        Result.model_validate(updated)
        previous = (json.dumps(result, indent=2, sort_keys=True)+'\n').encode()
        write_once(directory/f'result-before-moments-{hashlib.sha256(previous).hexdigest()}.json', previous)
        write_once(directory/name, data)
        db.execute('UPDATE compute_results SET payload=%s WHERE task_id=%s', (Jsonb(updated), task_id))
        return dict(task_id=task_id, case=report['case'], changed=True, moments=len(report['moments']))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('task_ids', nargs='+', type=UUID)
    args = parser.parse_args()
    for task in args.task_ids:
        print(json.dumps(refresh(task)))
