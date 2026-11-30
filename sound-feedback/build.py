"""Build with LG's packager and make only the service's private state writable."""
import argparse
import gzip
import hashlib
import io
import json
from pathlib import Path
import runpy
import shutil
import subprocess
import sys
import tarfile
import tempfile

SOURCE = Path(__file__).resolve().parent
sys.path.insert(0, str(SOURCE.parent))
from cytv.package import ar, read_ar, IPK_MTIME

APP = ('appinfo.json', 'app.js', 'index.html', 'style.css', 'icon.png', 'largeIcon.png')
SERVICE = ('services.json', 'package.json', 'service.js', 'evdev.js', 'access.js', 'importer.js', 'phone.html', 'ssap.js')


def writable_state(raw, service_id):
    members = read_ar(raw)
    state = 'usr/palm/services/' + service_id + '/state'
    output = io.BytesIO()
    with (tarfile.open(fileobj=io.BytesIO(members['data.tar.gz']), mode='r:gz') as source,
          tarfile.open(fileobj=output, mode='w', format=tarfile.USTAR_FORMAT) as target):
        found = False
        for entry in source:
            name = entry.name.removeprefix('./').rstrip('/')
            if name == state:
                if not entry.isdir():
                    raise ValueError('Expected state directory')
                entry.uid, entry.gid, entry.mode = 5999, 5000, 0o2770
                entry.uname, entry.gname = 'prisoner', 'jailer'
                found = True
            elif name.startswith(state + '/') and name != state + '/README.txt':
                raise ValueError('Unexpected file in private state')
            entry.mtime = IPK_MTIME
            target.addfile(entry, source.extractfile(entry) if entry.isfile() else None)
        if not found:
            raise ValueError('Private state directory missing from archive')
    members['data.tar.gz'] = gzip.compress(output.getvalue(), mtime=0)
    return ar(members)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    out = args.output.resolve()
    info = json.loads((SOURCE / 'app/appinfo.json').read_text())
    service_id = json.loads((SOURCE / 'service/services.json').read_text())['id']
    filename = f"{info['id']}_{info['version']}_all.ipk"
    with tempfile.TemporaryDirectory(prefix='sound-feedback-') as tmp:
        stage = Path(tmp)
        for folder, names in [('app', APP), ('service', SERVICE)]:
            (stage / folder).mkdir()
            for name in names:
                shutil.copyfile(SOURCE / folder / name, stage / folder / name)
        transport = SOURCE.parent / 'native/app/vendor/ws'
        target = stage / 'service/vendor/ws'
        (target / 'lib').mkdir(parents=True)
        for name in ('index.js', 'package.json', 'LICENSE'):
            shutil.copyfile(transport / name, target / name)
        for source in (transport / 'lib').glob('*.js'):
            shutil.copyfile(source, target / 'lib' / source.name)
        state = stage / 'service/state'
        state.mkdir()
        (state / 'README.txt').write_text('Device-local WAV files are created after installation.\n')
        runpy.run_path(str(SOURCE / 'generate-tones.py'))['generate'](stage / 'service/sounds')
        subprocess.run(['ares-package', str(stage / 'app'), str(stage / 'service'), '-o', tmp], check=True)
        raw = writable_state((stage / filename).read_bytes(), service_id)
    (out / filename).write_bytes(raw)
    (out / 'SHA256SUMS').write_text(f'{hashlib.sha256(raw).hexdigest()}  {filename}\n')
    print(out / filename)


if __name__ == '__main__':
    main()
