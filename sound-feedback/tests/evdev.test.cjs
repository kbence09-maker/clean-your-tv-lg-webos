const { test } = require('node:test');
const assert = require('node:assert/strict');
const { decode, inspect, start } = require('../service/evdev');
const { identity, pulse } = require('../service/access');
function record(size, kind, code, value) {
  const bytes = Buffer.alloc(size);
  bytes.writeUInt16LE(kind, size - 8);
  bytes.writeUInt16LE(code, size - 6);
  bytes.writeInt32LE(value, size - 4);
  return bytes;
}
test('decode 32-bit and 64-bit evdev, with no repeat or unrelated events', () => {
  for (const size of [16, 24]) {
    const data = Buffer.concat(
      [
        [1, 103, 1],
        [1, 352, 1],
        [1, 158, 1],
        [1, 172, 1],
        [1, 108, 2],
        [1, 108, 0],
        [0, 108, 1],
        [1, 116, 1]
      ].map((e) => record(size, ...e))
    );
    const events = [];
    assert.ok(decode(data, size, (event) => events.push(event), true));
    assert.deepEqual(events, ['MOVE', 'SELECT', 'BACK', 'HOME']);
    assert.equal(
      decode(data.subarray(1), size, () => assert.fail(), true),
      false
    );
  }
});
test('device facts and actual permission errors are visible independently', () => {
  const details = inspect({
    lstatSync() {
      return { uid: 0, gid: 505, mode: 0o660 };
    },
    openSync() {
      throw Object.assign(Error('denied'), { code: 'EACCES' });
    }
  });
  assert.deepEqual(details, {
    path: '/dev/input/event0',
    uid: 0,
    gid: 505,
    mode: '660',
    access: 'INPUT_EACCES'
  });
  assert.deepEqual(
    identity({
      getuid: () => 5135,
      getgid: () => 5000,
      geteuid: () => 5135,
      getegid: () => 5000,
      getgroups: () => [777, 44, 5000]
    }).groups,
    [44, 777, 5000]
  );
  assert.equal(pulse(null, '', 'warning'), 'clear-warning');
  assert.equal(
    pulse(Object.assign(Error(), { killed: true }), '', ''),
    'pactl-timeout'
  );
});
test('stopping during a read closes exactly once and discards the late result', async () => {
  let reply,
    closes = 0;
  const io = {
    openSync: () => 5,
    fstatSync: () => ({ isCharacterDevice: () => true }),
    closeSync: () => {
      closes++;
    },
    read(fd, bytes, start, size, pos, cb) {
      reply = cb;
    }
  };
  await new Promise((resolve) => {
    const handle = start(
      () => assert.fail(),
      () => assert.fail(),
      io
    );
    setTimeout(() => {
      handle.stop();
      assert.equal(closes, 0);
      reply(null, 0);
      handle.stop();
      assert.equal(closes, 1);
      resolve();
    }, 15);
  });
});
