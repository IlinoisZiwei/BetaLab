"""Create an independent Python 3.12 runtime; never borrow another project's venv."""
import argparse
import os
from pathlib import Path
import subprocess
import sys
import venv

ROOT = Path(__file__).resolve().parents[1]
DETECTRON = 'git+https://github.com/facebookresearch/detectron2.git@1e3e13bbf607b54f62205c4c33922521822fb298'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--vision', action='store_true', help='Also install fresh-video inference dependencies (requires a C++ compiler)')
    args = parser.parse_args()
    if sys.version_info[:2] != (3, 12):
        parser.error('Run this installer using Python 3.12')
    if os.name != 'posix':
        parser.error('The current worker needs POSIX process controls. Native Windows is not supported; confirm a WSL2 setup separately.')
    target = ROOT / 'algorithm_runtime/.venv'
    if not target.exists():
        venv.EnvBuilder(with_pip=True).create(target)
    python = target / 'bin/python'
    version = subprocess.check_output([str(python), '-c', 'import sys; print("%s.%s" % sys.version_info[:2])'], text=True).strip()
    if version != '3.12':
        parser.error('Existing runtime is not Python 3.12; choose a fresh installation')
    requirements = ROOT / 'algorithm_runtime' / ('requirements-vision.txt' if args.vision else 'requirements-core.txt')
    subprocess.run([str(python), '-m', 'pip', 'install', '-r', str(requirements)], check=True)
    if args.vision:
        env = {**os.environ, 'MAX_JOBS': '1', 'CFLAGS': '-O0 -g0', 'CXXFLAGS': '-O0 -g0'}
        subprocess.run([str(python), '-m', 'pip', 'install', '--no-build-isolation', DETECTRON], check=True, env=env)
    subprocess.run([str(python), '-m', 'pip', 'check'], check=True)
    print('Runtime installed. Install both resource archives, prepare live-cases.json and run preflight; see README §16.')


if __name__ == '__main__':
    main()
