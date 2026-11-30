'use strict';

var Service = require('webos-service');
var child = require('child_process');
var path = require('path');
var reader = require('./evdev');
var access = require('./access');
var appId = 'io.github.kbence09.soundfeedback';
var service = new Service(appId + '.service');
var fs = require('fs');
var crypto = require('crypto');
var stateDir = path.join(__dirname, 'state');
var traceFile = path.join(stateDir, 'diagnostics.json');
var fields = [
  'activity',
  'input',
  'ssap',
  'foreground',
  'pulse',
  'audio',
  'last',
  'background',
  'readerGate'
];
var diagnostic = {
  activity: 'inactive',
  input: 'stopped',
  ssap: 'inactive',
  foreground: 'idle',
  pulse: 'idle',
  audio: 'idle',
  last: 'idle',
  background: 'idle',
  readerGate: 'disabled'
};
var sessionId = crypto.randomBytes(8).toString('hex');
var history = null;
var foregroundApp = null;
var traceTimer;
try {
  var snapshot = JSON.parse(fs.readFileSync(traceFile, 'utf8'));
  if (snapshot && /^[a-f0-9]{16}$/.test(snapshot.sessionId)) {
    history = {};
    fields.forEach(function (field) {
      if (snapshot[field] && /^[a-zA-Z0-9_-]{1,48}$/.test(snapshot[field]))
        history[field] = snapshot[field];
    });
  }
} catch (_) {}
function trace(field, value) {
  if (diagnostic[field] === value) return;
  diagnostic[field] = value;
  if (traceTimer) return;
  traceTimer = setTimeout(function () {
    traceTimer = null;
    var temp = traceFile + '.' + sessionId;
    try {
      fs.writeFileSync(
        temp,
        JSON.stringify(Object.assign({ sessionId: sessionId }, diagnostic)),
        { mode: 384 }
      );
      fs.renameSync(temp, traceFile);
    } catch (_) {
      try {
        fs.unlinkSync(temp);
      } catch (_) {}
    }
  }, 650);
}
var serviceIdentity = access.identity();
var hardware = null;
var checkingHardware = false;
var homeForeground = false;
var foregroundTimer = null;
var foregroundEpoch = 0;
var pairingActivity = null;
var pairingPending = false;
var ssapApi = require('./ssap');
var ssap = ssapApi.create(
  require('./vendor/ws'),
  function () {
    return imports.localAddress();
  },
  ssapApi.credentials(path.join(stateDir, 'ssap.json')),
  function (reason) {
    trace('ssap', reason);
    if (reason !== 'connected') {
      foregroundApp = null;
      homeForeground = false;
      updateListener();
    }
    if (
      reason !== 'connecting' &&
      reason !== 'pair-prompt' &&
      pairingActivity
    ) {
      completeActivity(pairingActivity);
      pairingActivity = null;
    }
  }
);
var profiles = ['soft', 'warm', 'bright'];
var imports = require('./importer');
var actions = imports.actions;
var settings = {
  volume: 30,
  choices: { MOVE: 'soft', SELECT: 'soft', BACK: 'soft', HOME: 'soft' },
  scope: 'app'
};
var receiver = imports.create(
  path.join(__dirname, 'state'),
  visible,
  stopSound
);
var enabled = false;
var visibleUntil = 0;
var leaseTimer;
var activity = null;
var activityPending = false;
var worker = null;
var listenerState = 'stopped';
var guardState = 'idle';
var soundState = 'idle';
var playing = null;
var checking = false;
var generation = 0;
var lastSound = -Infinity;
function now() {
  var time = process.hrtime();
  return time[0] * 1000 + time[1] / 1000000;
}

function stopSound() {
  generation++;
  if (playing) playing.kill();
}

function completeActivity(item) {
  if (!item) return;
  try {
    service.activityManager.complete(item, {}, function () {});
  } catch (_) {}
}

function clearActivity() {
  var item = activity;
  activity = null;
  foregroundEpoch++;
  clearTimeout(foregroundTimer);
  foregroundTimer = null;
  homeForeground = false;
  trace('activity', 'inactive');
  completeActivity(item);
}

function requestActivity() {
  if (activity || activityPending) return;
  activityPending = true;
  trace('activity', 'requesting');
  guardState = 'starting';
  var settled = false;
  function receive(item) {
    var usable =
      item &&
      item.returnValue !== false &&
      ((typeof item.activityId === 'number' && item.activityId >= 0) ||
        (typeof item.activityId === 'string' && item.activityId.length > 0));
    if (settled) {
      if (usable) completeActivity(item);
      return;
    }
    settled = true;
    clearTimeout(deadline);
    activityPending = false;
    if (!usable || !enabled || settings.scope !== 'home') {
      if (usable) completeActivity(item);
      guardState = usable ? 'idle' : 'activity-denied';
      trace(
        'activity',
        usable ? 'inactive' : item ? 'denied' : 'activity-timeout'
      );
      if (enabled && settings.scope === 'home')
        trace('background', diagnostic.activity);
      updateListener();
      return;
    }
    activity = item;
    trace('activity', item.isDummyActivity ? 'held-library' : 'held');
    trace('background', 'waiting-home');
    guardState = 'waiting-home';
    watchForeground(++foregroundEpoch);
  }
  var deadline = setTimeout(function () {
    receive(null);
  }, 3000);
  try {
    service.activityManager.create(appId + '.listening', receive);
  } catch (_) {
    receive(null);
  }
}

function visible() {
  return now() < visibleUntil;
}

function stopListener() {
  if (worker) {
    worker.stop();
    worker = null;
  }
  listenerState = 'stopped';
}

function updateListener() {
  var gate =
    !enabled || settings.scope !== 'home'
      ? 'disabled'
      : !activity
        ? activityPending
          ? 'requesting'
          : 'no-activity'
        : !homeForeground
          ? 'waiting-home'
          : 'reader-armed';
  trace('readerGate', gate);
  if (gate !== 'reader-armed') {
    stopListener();
    return;
  }
  if (worker || listenerState === 'unavailable') return;
  listenerState = 'starting';
  trace('input', 'starting');
  function failed(result) {
    worker = null;
    listenerState = 'unavailable';
    trace('input', result);
    trace('background', result);
  }
  try {
    worker = reader.start(function (action) {
      feedback(action, 'worker');
    }, failed);
    listenerState = 'ready';
    trace('input', 'ready');
    trace('background', 'awaiting-input');
  } catch (error) {
    failed('INPUT_' + reader.errno(error));
  }
}

function observeForeground(state, app) {
  foregroundApp = app || null;
  homeForeground = state === 'guarded';
  trace('foreground', state);
  updateListener();
  if (!homeForeground && playing && playing.background) stopSound();
}

function watchForeground(epoch) {
  if (epoch !== foregroundEpoch || !activity) return;
  ssap.query(function (state, app) {
    if (epoch !== foregroundEpoch || !activity) return;
    observeForeground(state, app);
    if (
      !homeForeground &&
      state !== 'other-app' &&
      (diagnostic.background === 'waiting-home' ||
        diagnostic.background === 'idle')
    )
      trace('background', state);
    foregroundTimer = setTimeout(function () {
      watchForeground(epoch);
    }, 900);
  });
}

function heartbeat(isVisible) {
  clearTimeout(leaseTimer);
  visibleUntil = isVisible ? now() + 1800 : 0;
  if (isVisible) {
    leaseTimer = setTimeout(function () {
      receiver.close();
      stopSound();
      if (!activity && !ssap.pairing()) ssap.close();
      updateListener();
    }, 1800);
  } else {
    receiver.close();
    stopSound();
    if (!activity && !ssap.pairing()) ssap.close();
  }
  updateListener();
}

function play(action, inBackground) {
  if (playing || !settings.volume) return;
  lastSound = now();
  var volume = String(Math.round((settings.volume * 65536) / 100));
  var choice = settings.choices[action];
  if (choice === 'custom' && !receiver.available(action)) {
    trace('last', 'sample-missing');
    if (inBackground) trace('background', 'sample-missing');
    return;
  }
  var sample =
    choice === 'custom'
      ? receiver.file(action)
      : path.join(__dirname, 'sounds', choice + '-' + action + '.wav');
  var options = {
    timeout: 900,
    maxBuffer: 4096,
    env: Object.assign({}, process.env, {
      PULSE_PROP: 'media.role=event'
    })
  };
  var started = generation;
  var current = child.execFile(
    'paplay',
    ['--volume=' + volume, sample],
    options,
    function (error) {
      if (playing !== current) return;
      playing = null;
      if (started === generation) {
        soundState = error ? 'audio-unavailable' : 'ready';
        trace(
          'audio',
          !error
            ? 'played'
            : error.code === 'ENOENT'
              ? 'paplay-missing'
              : error.killed
                ? 'audio-timeout'
                : 'audio-failed'
        );
        trace('last', diagnostic.audio);
        if (inBackground) trace('background', diagnostic.audio);
      }
    }
  );
  current.background = inBackground === true;
  playing = current;
}

function feedback(action, source) {
  if (actions.indexOf(action) < 0) return;
  if (!settings.volume || settings.choices[action] === 'off') {
    trace('last', !settings.volume ? 'zero-volume' : 'action-muted');
    if (source === 'worker') trace('background', diagnostic.last);
    return;
  }
  if (playing || checking || now() - lastSound < 120) return;
  if (source !== 'worker') {
    if (!homeForeground && visible() && (enabled || source === 'preview'))
      play(action);
    return;
  }
  if (!homeForeground || !enabled || !activity || settings.scope !== 'home')
    return;
  checking = true;
  var token = generation;
  lastSound = now();
  // Active or unknown PulseAudio streams and any foreground mismatch stay silent.
  child.execFile(
    'pactl',
    ['list', 'short', 'sink-inputs'],
    { timeout: 350, maxBuffer: 4096 },
    function (error, stdout, stderr) {
      if (token !== generation || !homeForeground) {
        checking = false;
        return;
      }
      var result = access.pulse(error, stdout, stderr);
      trace('pulse', result);
      if (result !== 'clear' && result !== 'clear-warning') {
        checking = false;
        guardState = result;
        trace('last', result);
        trace('background', result);
        return;
      }
      ssap.query(function (state, app) {
        checking = false;
        if (
          token !== generation ||
          !enabled ||
          !activity ||
          settings.scope !== 'home'
        )
          return;
        guardState = state;
        observeForeground(state, app);
        if (state === 'guarded') play(action, true);
        else {
          trace('last', state);
          trace('background', state);
        }
      });
    }
  );
}

function state() {
  return {
    returnValue: true,
    enabled: enabled,
    listener: listenerState,
    guard: guardState,
    sound: soundState,
    importInfo: receiver.info(),
    imported: actions.filter(receiver.available),
    diagnostics: Object.assign(
      {
        sessionId: sessionId,
        previous: history,
        foregroundApp: foregroundApp,
        identity: serviceIdentity,
        hardware: hardware,
        checkingHardware: checkingHardware
      },
      diagnostic
    )
  };
}

function ownApp(message) {
  try {
    var raw = message.ls2Message;
    var sender =
      raw && typeof raw.applicationID === 'function'
        ? raw.applicationID()
        : message.sender;
    return typeof sender === 'string' && sender.split(' ')[0] === appId;
  } catch (_) {
    return false;
  }
}

function register(method, handler) {
  service.register(method, function (message) {
    if (!ownApp(message)) {
      message.respond({ returnValue: false, reason: 'caller' });
      return;
    }
    var result = handler(message.payload || {});
    if (result && typeof result.then === 'function') {
      result.then(
        function () {
          message.respond(state());
        },
        function (error) {
          message.respond({ returnValue: false, reason: error.message });
        }
      );
    } else message.respond(result || state());
  });
}

register('status', function () {});
register('visible', function (payload) {
  heartbeat(payload.visible === true);
});
register('configure', function (payload) {
  if (
    typeof payload.enabled !== 'boolean' ||
    typeof payload.volume !== 'number' ||
    !Number.isInteger(payload.volume) ||
    payload.volume < 0 ||
    payload.volume > 100 ||
    !payload.choices ||
    !actions.every(function (action) {
      return (
        profiles.concat(['custom', 'off']).indexOf(payload.choices[action]) >= 0
      );
    }) ||
    ['app', 'home'].indexOf(payload.scope) < 0
  ) {
    return { returnValue: false, reason: 'settings' };
  }
  stopSound();
  enabled = payload.enabled;
  var choices = {};
  actions.forEach(function (action) {
    choices[action] = payload.choices[action];
  });
  settings = { volume: payload.volume, choices: choices, scope: payload.scope };
  if (listenerState === 'unavailable') listenerState = 'stopped';
  if (enabled && settings.scope === 'home') requestActivity();
  else {
    clearActivity();
    if (
      !visible() ||
      (ssap.status() !== 'pair-prompt' && ssap.status() !== 'connecting')
    )
      ssap.close();
    guardState = 'idle';
  }
  updateListener();
});
register('preview', function (payload) {
  feedback(payload.action, 'preview');
});
register('navigate', function (payload) {
  feedback(payload.action, 'app');
});

register('openImport', function () {
  if (!visible()) return { returnValue: false, reason: 'hidden' };
  return receiver.start(imports.localAddress());
});
register('closeImport', function () {
  receiver.close();
});

register('pair', function () {
  if (!visible()) return { returnValue: false, reason: 'hidden' };
  if (ssap.pairing() || pairingPending) return;
  if (activity) {
    ssap.connect(true);
    return;
  }
  pairingPending = true;
  var settled = false;
  function received(item) {
    var usable = item && item.activityId && item.returnValue !== false;
    if (settled || !visible()) {
      pairingPending = false;
      settled = true;
      clearTimeout(deadline);
      if (usable) completeActivity(item);
      return;
    }
    settled = true;
    clearTimeout(deadline);
    pairingPending = false;
    // Still allow the foreground UI to pair while its heartbeat is present.
    ssap.connect(true);
    if (usable && ssap.pairing()) pairingActivity = item;
    else if (usable) completeActivity(item);
  }
  var deadline = setTimeout(function () {
    received(null);
  }, 1000);
  try {
    service.activityManager.create('sound-feedback-pairing', received);
  } catch (_) {
    received(null);
  }
});
register('probeForeground', function () {
  ssap.query(function (result, app) {
    foregroundApp = app || null;
    trace('foreground', result);
  });
});

register('probeHardware', function () {
  if (!visible()) return { returnValue: false, reason: 'hidden' };
  if (checkingHardware) return;
  checkingHardware = true;
  return access.check(child.execFile).then(
    function (result) {
      hardware = result;
      checkingHardware = false;
    },
    function (error) {
      checkingHardware = false;
      throw error;
    }
  );
});
