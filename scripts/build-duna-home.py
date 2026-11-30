#!/usr/bin/env python3
"""Package the two No-root Home resolutions without rebuilding Home Helper."""
import argparse
import hashlib
import json
from pathlib import Path
import runpy

ROOT = Path(__file__).resolve().parents[1]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, required=True)
    output = parser.parse_args().output
    output.mkdir(parents=True, exist_ok=True)

    builder = runpy.run_path(str(ROOT / 'scripts/build-cytv.py'))
    tracked_files = builder['tracked_files']
    launcher = {
        name: raw for name, raw in tracked_files('launcher').items()
        if name != 'apps.js' and not name.startswith('icons/')
    }
    launcher['apps.js'] = b'window.TV_APPS = {apps:[],inputs:[]};\n'
    info = json.loads(launcher['appinfo.json'])
    # The package stays compatible with the existing Helper and profile.
    launcher['resources/hu/appinfo.json'] = json.dumps(
        {'title': 'Kezdőképernyő'}, ensure_ascii=False
    ).encode('utf-8')
    service = {
        name: raw for name, raw in tracked_files('renewal-service').items()
        if not name.startswith('state/')
    }

    sums = []
    for height, resolution in (('720p', '1280x720'), ('1080p', '1920x1080')):
        app = dict(launcher)
        app['appinfo.json'] = json.dumps(dict(info, resolution=resolution)).encode()
        name = f"{info['id']}_{info['version']}_duna_{height}_all.ipk"
        raw = builder['pack_app'](app, service)
        (output / name).write_bytes(raw)
        sums.append(f'{hashlib.sha256(raw).hexdigest()}  {name}\n')
        print(output / name)

    (output / 'SHA256SUMS').write_text(''.join(sums), encoding='utf-8')


if __name__ == '__main__':
    main()
