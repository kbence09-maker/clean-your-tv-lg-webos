import io
import json
from pathlib import Path
import sys
import tarfile
import wave

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from cytv.package import read_ar


def verify(filename):
    app_id = 'io.github.kbence09.soundfeedback'
    service_id = app_id + '.service'
    app = 'usr/palm/applications/' + app_id
    service = 'usr/palm/services/' + service_id
    parts = read_ar(Path(filename).read_bytes())
    assert parts['debian-binary'] == b'2.0\n'
    with tarfile.open(fileobj=io.BytesIO(parts['data.tar.gz']), mode='r:gz') as archive:
        files = {member.name.removeprefix('./').rstrip('/'): member for member in archive.getmembers()}

        def read(name):
            return archive.extractfile(files[name]).read()

        appinfo = json.loads(read(app + '/appinfo.json'))
        package = json.loads(read('usr/palm/packages/' + app_id + '/packageinfo.json'))
        assert appinfo['id'] == app_id and appinfo['title'] == 'Samsung Sound Feedback'
        assert service_id in package['services']
        assert json.loads(read(service + '/services.json'))['id'] == service_id
        assert all(service + '/' + file in files for file in ['service.js', 'evdev.js', 'access.js', 'importer.js', 'phone.html', 'ssap.js', 'vendor/ws/index.js', 'vendor/ws/LICENSE'])
        state = files[service + '/state']
        assert state.isdir() and (state.uid, state.gid, state.mode) == (5999, 5000, 0o2770)
        assert [name for name in files if name.startswith(service + '/state/')] == [service + '/state/README.txt']
        tones = [name for name in files if name.endswith('.wav')]
        assert len(tones) == 12
        for name in tones:
            assert name.startswith(service + '/sounds/')
            with wave.open(io.BytesIO(read(name))) as clip:
                assert (clip.getnchannels(), clip.getsampwidth(), clip.getframerate()) == (1, 2, 24000)
                assert clip.getnframes() < .1 * clip.getframerate()
        assert all(name.startswith((app, service, 'usr/palm/packages/' + app_id))
                   for name, entry in files.items() if entry.isfile())
    print('PASS IPK manifest, service, state permissions, original PCM samples and no user audio')


if __name__ == '__main__':
    verify(sys.argv[1])
