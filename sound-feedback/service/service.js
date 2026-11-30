'use strict';

var Service = require('webos-service');
var child = require('child_process');
var path = require('path');
var readline = require('readline');
var appId = 'io.github.kbence09.soundfeedback';
var service = new Service(appId + '.service');
var foregroundUri = 'luna://com.webos.applicationManager/getForegroundAppInfo';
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
  completeActivity(item);
}

function requestActivity() {
  if (activity || activityPending) return;
  activityPending = true;
  guardState = 'starting';
  var settled = false;
  function receive(item) {
    var usable = item && item.returnValue !== false && !(item instanceof Error);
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
      return;
    }
    activity = item;
    guardState = 'guarded';
    updateListener();
  }
  var deadline = setTimeout(function () {
    receive(null);
  }, 1000);
  try {
    service.activityManager.create('sound-feedback-session', receive);
  } catch (_) {
    receive(null);
  }
}

function visible() {
  return now() < visibleUntil;
}

function stopListener() {
  if (worker) {
    var current = worker;
    worker = null;
    current.stdin.end();
    current.kill();
  }
  listenerState = 'stopped';
}

function updateListener() {
  var active = enabled && !visible() && settings.scope === 'home' && activity;
  if (!active) {
    stopListener();
    return;
  }
  if (worker || listenerState === 'unavailable') return;
  listenerState = 'starting';
  var current = child.spawn(
    'python3',
    ['-I', path.join(__dirname, 'input.py')],
    {
      stdio: ['pipe', 'pipe', 'ignore']
    }
  );
  worker = current;
  current.stdin.on('error', function () {});
  function lost() {
    if (worker !== current) return;
    worker = null;
    listenerState = 'unavailable';
  }
  current.on('exit', lost);
  current.on('error', lost);
  var lines = readline.createInterface({
    input: current.stdout,
    crlfDelay: Infinity
  });
  lines.on('line', function (action) {
    if (worker !== current) return;
    if (action === 'READY') listenerState = 'ready';
    else if (listenerState === 'ready') feedback(action, 'worker');
  });
}

function heartbeat(isVisible) {
  clearTimeout(leaseTimer);
  visibleUntil = isVisible ? now() + 1800 : 0;
  if (isVisible) {
    leaseTimer = setTimeout(function () {
      receiver.close();
      stopSound();
      updateListener();
    }, 1800);
  } else {
    receiver.close();
    stopSound();
  }
  updateListener();
}

function play(action) {
  if (playing || !settings.volume) return;
  lastSound = now();
  var volume = String(Math.round((settings.volume * 65536) / 100));
  var choice = settings.choices[action];
  if (choice === 'off' || (choice === 'custom' && !receiver.available(action)))
    return;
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
      if (started === generation)
        soundState = error ? 'audio-unavailable' : 'ready';
    }
  );
  playing = current;
}

function confirmHome(done) {
  var finished = false;
  var request;
  var timer = setTimeout(function () {
    if (request && typeof request.cancel === 'function') request.cancel();
    finish('foreground-unavailable');
  }, 300);
  function finish(state) {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    done(state);
  }
  try {
    request = service.call(foregroundUri, {}, function (message) {
      var reply = message && message.payload;
      if (
        !reply ||
        reply.returnValue !== true ||
        typeof reply.appId !== 'string'
      )
        finish('foreground-unavailable');
      else
        finish(reply.appId === 'com.webos.app.home' ? 'guarded' : 'other-app');
    });
  } catch (_) {
    finish('foreground-unavailable');
  }
}

function feedback(action, source) {
  if (
    actions.indexOf(action) < 0 ||
    playing ||
    checking ||
    !settings.volume ||
    settings.choices[action] === 'off' ||
    now() - lastSound < 120
  )
    return;
  if (source !== 'worker') {
    if (visible() && (enabled || source === 'preview')) play(action);
    return;
  }
  if (visible() || !enabled || !activity || settings.scope !== 'home') return;
  checking = true;
  var token = generation;
  lastSound = now();
  // Active or unknown PulseAudio streams and any foreground mismatch stay silent.
  child.execFile(
    'pactl',
    ['list', 'short', 'sink-inputs'],
    { timeout: 350, maxBuffer: 4096 },
    function (error, stdout) {
      if (token !== generation) {
        checking = false;
        return;
      }
      if (error || stdout.trim()) {
        checking = false;
        guardState = error ? 'media-unavailable' : 'media-active';
        return;
      }
      confirmHome(function (state) {
        checking = false;
        if (token !== generation || !enabled || !activity) return;
        guardState = state;
        if (state === 'guarded') play(action);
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
    imported: actions.filter(receiver.available)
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
