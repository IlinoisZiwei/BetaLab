"""Install separately distributed runtime ZIPs. No downloads or uploads."""
import argparse
import os
from pathlib import Path
import shutil
import stat
import tempfile
import zipfile
from .runtime import digest, manifest, member_path, resolve_source, verify_group


def install(archive, group, source=None):
    source = resolve_source(source)
    expected = manifest(source)['groups'][group]
    if group not in ('cases', 'models'):
        raise ValueError('Only resource packs may be installed')
    # Validate every member in staging before touching installed files.
    with tempfile.TemporaryDirectory(prefix='.assets-', dir=source) as staging:
        staged = Path(staging)
        with zipfile.ZipFile(archive) as bundle:
            entries = bundle.infolist()
            if len(entries) != len(expected) or {e.filename for e in entries} != set(expected):
                raise ValueError('Archive inventory differs from the pinned manifest')
            for entry in entries:
                info = expected[entry.filename]
                mode = entry.external_attr >> 16
                if entry.is_dir() or stat.S_ISLNK(mode) or entry.file_size != info['bytes']:
                    raise ValueError('Invalid archive member: ' + entry.filename)
                target = member_path(source, entry.filename)
                if target.exists() and (not target.is_file() or digest(target) != info['sha256']):
                    raise ValueError('Refusing to overwrite changed local resource: ' + entry.filename)
                path = member_path(staged, entry.filename)
                path.parent.mkdir(parents=True, exist_ok=True)
                with bundle.open(entry) as incoming, path.open('wb') as output:
                    shutil.copyfileobj(incoming, output)
                if digest(path) != info['sha256']:
                    raise ValueError('Archive checksum mismatch: ' + entry.filename)
        for name in expected:
            target = member_path(source, name)
            if not target.exists():
                target.parent.mkdir(parents=True, exist_ok=True)
                os.replace(staged / name, target)
    return verify_group(source, group)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('group', choices=('cases', 'models'))
    parser.add_argument('archive', type=Path)
    parser.add_argument('--source', type=Path)
    args = parser.parse_args()
    print(f'Installed and verified {install(args.archive, args.group, args.source)} {args.group} files')


if __name__ == '__main__':
    main()
