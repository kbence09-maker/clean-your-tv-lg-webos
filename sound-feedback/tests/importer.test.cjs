const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { create, pcmWav } = require('../service/importer.js');

function wav(frames = 1200) {
  const bytes = Buffer.alloc(44 + frames * 2);
  bytes.write('RIFF', 0);
  bytes.writeUInt32LE(bytes.length - 8, 4);
  bytes.write('WAVEfmt ', 8);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(24000, 24);
  bytes.writeUInt32LE(48000, 28);
  bytes.writeUInt16LE(2, 32);
  bytes.writeUInt16LE(16, 34);
  bytes.write('data', 36);
  bytes.writeUInt32LE(frames * 2, 40);
  return bytes;
}

test('WAV only, canonical PCM body and bounded duration', () => {
  const original = wav();
  const tagged = Buffer.concat([
    original,
    Buffer.from('JUNK\u0004\u0000\u0000\u0000hide')
  ]);
  tagged.writeUInt32LE(tagged.length - 8, 4);
  assert.deepEqual(pcmWav(tagged), original);
  assert.ok(!pcmWav(wav(12001)));
  assert.ok(!pcmWav(original.subarray(0, -1)));
  original.writeUInt16LE(3, 20);
  assert.ok(!pcmWav(original));
});

test('phone upload is local, scoped, validated and persisted under its action', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'feedback-test-'));
  let allowed = true;
  let changes = 0;
  const importer = create(
    dir,
    () => allowed,
    () => changes++
  );
  try {
    const { url, pin } = await importer.start('127.0.0.1');
    assert.match(await (await fetch(url)).text(), /Feltöltés a tévére/);
    const post = (name, offeredPin, origin, body = wav()) =>
      fetch(url + '/' + name, {
        method: 'POST',
        headers: {
          origin,
          'content-type': 'application/octet-stream',
          'x-feedback-pin': offeredPin
        },
        body
      });
    const wrong = pin === '123456' ? '654321' : '123456';
    assert.equal((await post('MOVE', wrong, url)).status, 403);
    assert.equal(
      (await post('MOVE', pin, 'https://invalid.example')).status,
      404
    );
    assert.equal((await post('MOVE', pin, url, wav(12001))).status, 422);
    assert.equal((await post('MOVE', pin, url)).status, 200);
    assert.equal((await post('HOME', pin, url)).status, 200);
    assert.equal(changes, 2);
    assert.deepEqual(fs.readdirSync(dir).sort(), ['HOME.wav', 'MOVE.wav']);
    assert.equal(fs.statSync(importer.file('HOME')).mode & 0o777, 0o600);
    assert.equal((await fetch(url + '/HOME.wav')).status, 404);
    allowed = false;
    assert.equal((await post('BACK', pin, url)).status, 403);
    assert.equal(importer.available('BACK'), false);
    importer.close();
    assert.equal(importer.info(), null);
    assert.equal(
      create(
        dir,
        () => true,
        () => {}
      ).available('HOME'),
      true
    );
  } finally {
    importer.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
