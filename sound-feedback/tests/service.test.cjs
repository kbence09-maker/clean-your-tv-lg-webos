const { test } = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const child = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

test('authorized session and per-action sound; background stays silent without both checks', async () => {
  const handlers = new Map();
  const played = [];
  let worker,
    media,
    foreground = {
      returnValue: true,
      appId: 'io.github.kbence09.soundfeedback'
    },
    openError = null,
    stopped = 0;
  const join = path.join;
  const dir = fs.mkdtempSync(join(os.tmpdir(), 'feedback-service-'));
  const originalService = join(__dirname, '../service');
  path.join = (first, ...rest) =>
    first === originalService && rest[0] === 'state'
      ? dir
      : join(first, ...rest);
  const original = [Module._load, child.execFile];
  class MockService {
    register(name, fn) {
      handlers.set(name, fn);
    }
    call(uri, payload, cb) {
      setImmediate(() => cb({ payload: foreground }));
    }
    activityManager = {
      create(name, cb) {
        assert.equal(name, 'io.github.kbence09.soundfeedback.listening');
        setImmediate(() => cb({ activityId: 42 }));
      },
      complete() {}
    };
  }
  Module._load = function (name, ...args) {
    if (name === 'webos-service') return MockService;
    if (name === './vendor/ws') return {};
    if (name === './evdev')
      return {
        errno: (error) => error.code,
        start(onAction) {
          if (openError) throw Object.assign(Error(), { code: openError });
          worker = onAction;
          return {
            stop() {
              worker = null;
              stopped++;
            }
          };
        }
      };
    if (name === './ssap')
      return {
        credentials() {},
        create() {
          return {
            connect() {},
            close() {},
            status: () => 'connected',
            pairing: () => false,
            query(callback) {
              setImmediate(() =>
                callback(
                  !foreground.returnValue
                    ? 'foreground-denied'
                    : foreground.appId === 'com.webos.app.home'
                      ? 'guarded'
                      : 'other-app'
                )
              );
            }
          };
        }
      };
    return original[0].call(this, name, ...args);
  };
  child.execFile = (program, args, options, cb) => {
    if (program === 'pactl')
      setImmediate(() =>
        cb(media instanceof Error ? media : null, media, 'Pulse warning')
      );
    else {
      assert.equal(program, 'paplay');
      played.push(args);
      setImmediate(() => cb(null));
    }
    return { kill() {} };
  };
  const own = 'io.github.kbence09.soundfeedback';
  const request = (method, payload, sender = own) =>
    new Promise((resolve) =>
      handlers.get(method)({
        ls2Message: { applicationID: () => sender },
        payload,
        respond: resolve
      })
    );
  function pause(ms = 35) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
  const config = {
    enabled: true,
    volume: 50,
    scope: 'home',
    choices: { MOVE: 'soft', BACK: 'off', SELECT: 'warm', HOME: 'bright' }
  };
  try {
    require('../service/service.js');
    assert.equal(
      (await request('configure', config, 'other.app')).returnValue,
      false
    );
    assert.equal(
      (await request('configure', { ...config, volume: 101 })).returnValue,
      false
    );
    await request('visible', { visible: true });
    await request('configure', config);
    assert.equal(worker, undefined);
    await request('navigate', { action: 'BACK' });
    await request('navigate', { action: 'HOME' });
    await request('navigate', { action: 'SELECT' });
    await pause();
    assert.equal(played.length, 1);
    assert.equal(played[0][0], '--volume=32768');
    assert.match(played[0][1], /bright-HOME\.wav$/);
    // Some TV Home overlays leave the application visibility flag true.
    foreground = { returnValue: true, appId: 'com.webos.app.home' };
    await pause(950);
    assert.equal(typeof worker, 'function');
    assert.equal(
      (await request('status')).diagnostics.readerGate,
      'reader-armed'
    );

    for (const [answer, streams, guard] of [
      [
        { returnValue: true, appId: 'com.webos.app.home' },
        'player',
        'media-active'
      ],
      [
        { returnValue: true, appId: 'com.webos.app.home' },
        Error('denied'),
        'media-unavailable'
      ],
      [{ returnValue: false }, '', 'foreground-denied'],
      [{ returnValue: true, appId: 'hdmi.app' }, '', 'other-app']
    ]) {
      if (!worker) {
        foreground = { returnValue: true, appId: 'com.webos.app.home' };
        await pause(950);
      }
      foreground = answer;
      media = streams;
      await pause(135);
      worker('MOVE');
      await pause();
      assert.equal((await request('status')).guard, guard);
      assert.equal(played.length, 1);
    }
    media = '';
    foreground = { returnValue: true, appId: 'com.webos.app.home' };
    await pause(950);
    await pause(135);
    worker('SELECT');
    await pause();
    assert.match(played[1][1], /warm-SELECT\.wav$/);
    const diag = (await request('status')).diagnostics;
    assert.equal(diag.pulse, 'clear-warning');
    assert.equal(diag.background, 'played');
    assert.equal(diag.activity, 'held');
    await request('configure', { ...config, enabled: false });
    assert.equal(worker, null);
    assert.ok(stopped >= 1);
    assert.equal(played.length, 2);
    openError = 'EACCES';
    await request('configure', config);
    await pause();
    const denied = (await request('status')).diagnostics;
    assert.equal(denied.input, 'INPUT_EACCES');
    assert.equal(denied.background, 'INPUT_EACCES');
    assert.equal(denied.identity.uid, process.getuid());
    await request('configure', { ...config, enabled: false });
  } finally {
    if (handlers.has('configure'))
      await request('configure', { ...config, enabled: false });
    [Module._load, child.execFile] = original;
    path.join = join;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
