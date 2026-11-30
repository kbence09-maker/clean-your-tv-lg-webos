(function () {
  'use strict';
  var id = 'io.github.kbence09.soundfeedback';
  var actions = {
    MOVE: 'Mozgás',
    SELECT: 'Kiválasztás',
    BACK: 'Vissza',
    HOME: 'Kezdőlap'
  };
  var labels = {
    soft: 'Lágy',
    warm: 'Meleg',
    bright: 'Élénk',
    custom: 'Saját WAV',
    off: 'Néma'
  };
  var choices = { MOVE: 'soft', SELECT: 'soft', BACK: 'soft', HOME: 'soft' };
  var config = { volume: 30, scope: 'app', choices: choices };
  var feedback = {};
  var isVisible = !document.hidden;
  var queue = Promise.resolve();
  var session = false;
  var appOpened = false;
  var heartbeatPending = false;
  var navigationPending = false;
  var navKeys = {
    37: 'MOVE',
    38: 'MOVE',
    39: 'MOVE',
    40: 'MOVE',
    13: 'SELECT',
    461: 'BACK',
    27: 'BACK',
    36: 'HOME'
  };
  var byId = document.getElementById.bind(document);
  var key = id + '.preferences';

  try {
    var saved = JSON.parse(localStorage.getItem(key));
    if (saved) {
      if (
        Number.isInteger(saved.volume) &&
        saved.volume >= 0 &&
        saved.volume <= 100
      )
        config.volume = saved.volume;
      if (saved.scope === 'home') config.scope = 'home';
      Object.keys(actions).forEach(function (name) {
        var choice = saved.choices && saved.choices[name];
        if (Object.prototype.hasOwnProperty.call(labels, choice))
          choices[name] = choice;
      });
    }
  } catch (_) {}

  function request(method, payload) {
    return new Promise(function (resolve, reject) {
      var bridge;
      var timer = setTimeout(function () {
        if (bridge && bridge.cancel) bridge.cancel();
        reject(Error('service'));
      }, 2500);
      try {
        bridge = new PalmServiceBridge();
        bridge.onservicecallback = function (raw) {
          clearTimeout(timer);
          try {
            var data = JSON.parse(raw);
            if (data.returnValue === true) resolve(data);
            else reject(Error(data.reason || 'service'));
          } catch (_) {
            reject(Error('service'));
          }
        };
        bridge.call(
          'luna://' + id + '.service/' + method,
          JSON.stringify(payload || {})
        );
      } catch (_) {
        clearTimeout(timer);
        reject(Error('service'));
      }
    });
  }

  function save() {
    try {
      localStorage.setItem(key, JSON.stringify(config));
    } catch (_) {}
  }

  var diagnosticsOpen = false;
  var diagnosticsOpener;
  var diagnosticsRows = '';
  var hardwareMessage = '';
  var codes = {
    inactive: 'Inaktív',
    'held-library': 'A szolgáltatáskönyvtár helyi aktivitása él',
    disabled: 'A háttérmód ki van kapcsolva',
    'no-activity': 'A szolgáltatás háttéraktivitása nem él',
    'waiting-home': 'Az SSAP még nem igazolta az LG Home előterét',
    'reader-armed': 'Az SSAP igazolta az LG Home előterét',
    'awaiting-input': 'Az event0 nyitva van, távirányító-eseményre vár',
    'pactl-timeout': 'A pactl időtúllépéssel állt le',
    available: 'Elindítható',
    INPUT_ENODEV: 'Az event0 nem használható karaktereszköz',
    INPUT_EOF: 'Az event0 olvasása véget ért',
    INPUT_LAYOUT: 'Váratlan Linux bemeneti rekordméret',
    idle: 'Még nem történt ellenőrzés',
    requesting: 'A szolgáltatás háttérfutási engedélyt kér',
    held: 'A munkamenet háttéraktivitása él',
    denied: 'A webOS elutasította a háttéraktivitást',
    'activity-timeout': 'A háttéraktivitás nem válaszolt',
    stopped: 'Leállítva',
    starting: 'Indul',
    ready: 'Az event0 megnyitva',
    INPUT_EACCES: 'Az event0 olvasása tiltott (EACCES)',
    INPUT_EPERM: 'Az event0 megnyitása tiltott (EPERM)',
    INPUT_ENOENT: 'Az event0 nem érhető el (ENOENT)',
    INPUT_EIO: 'Az event0 olvasási hibát adott (EIO)',
    'python-missing': 'A szolgáltatás nem találja a Python 3-at',
    'worker-exited': 'Az eseményolvasó kilépett',
    'needs-pair': 'Párosítás szükséges',
    connecting: 'Kapcsolódás a tévéhez',
    'pair-prompt': 'Hagyd jóvá a párosítást a tévén',
    registering: 'Regisztráció mentett kulccsal',
    connected: 'A párosított SSAP-kapcsolat él',
    'key-rejected': 'A mentett párosítás elutasítva',
    'pair-rejected': 'A tévé elutasította a párosítást',
    'key-missing': 'A tévé nem adott párosítási kulcsot',
    'pair-timeout': 'Lejárt a párosítás ideje',
    'registration-timeout': 'Az SSAP-regisztráció nem válaszolt',
    'certificate-changed':
      'A TV tanúsítványa megváltozott vagy nem olvasható. Párosíts újra.',
    'credential-error': 'A párosítás adatai nem olvashatók vagy nem menthetők',
    'no-local-address': 'A tévének nincs használható helyi IPv4-címe',
    'socket-error': 'A tévé saját hálózati címén az SSAP nem érhető el',
    'invalid-response': 'Érvénytelen SSAP-válasz',
    guarded: 'Az LG Home van előtérben',
    'other-app': 'Másik alkalmazás vagy bemenet van előtérben',
    'foreground-denied': 'Az SSAP nem engedte az előtér lekérdezését',
    'foreground-invalid': 'Az SSAP nem adott érvényes előtér-azonosítót',
    'foreground-timeout': 'Az előtér lekérdezése nem válaszolt',
    'foreground-busy': 'Már fut egy előtérlekérdezés',
    'pactl-missing': 'A szolgáltatás nem találja a pactl parancsot',
    'media-unavailable': 'A pactl sikertelen. A lejátszás állapota ismeretlen.',
    'media-active': 'Másik hangfolyam miatt némítva',
    clear: 'Nincs aktív hangfolyam',
    'clear-warning': 'Nincs aktív hangfolyam. A pactl figyelmeztetést adott.',
    played: 'A paplay sikeresen lefutott',
    'paplay-missing': 'A szolgáltatás nem találja a paplay parancsot',
    'audio-timeout': 'A paplay időtúllépéssel leállt',
    'audio-failed': 'A paplay hibával lépett ki',
    'zero-volume': 'A visszajelzés hangereje 0%',
    'action-muted': 'A kiválasztott művelet néma',
    'sample-missing': 'A kiválasztott saját WAV hiányzik'
  };
  function describe(code) {
    return codes[code] || code || codes.idle;
  }

  function renderDiagnostics() {
    var data = feedback.diagnostics || {};
    byId('pair-status').textContent = data.ssap
      ? describe(data.ssap)
      : 'A párosításhoz hagyd jóvá a tévén megjelenő kérést.';
    if (!diagnosticsOpen) return;
    var progress = byId('diagnostics-progress');
    progress.textContent =
      hardwareMessage ||
      (data.checkingHardware ? 'Az eszközök ellenőrzése folyamatban van…' : '');
    progress.hidden = !progress.textContent;
    var list = byId('diagnostics');
    var rows = [
      ['Háttéraktivitás', data.activity],
      ['Olvasó indítási feltétele', data.readerGate],
      ['Távirányító-olvasó utolsó állapota', data.input],
      ['SSAP-kapcsolat', data.ssap],
      ['Előtér', data.foreground],
      ['Előtér alkalmazásazonosítója', data.foregroundApp || '—'],
      ['PulseAudio védelem', data.pulse],
      ['Hanglejátszás', data.audio],
      ['Utolsó háttérkísérlet', data.background],
      ['Utolsó hangdöntés', data.last]
    ];
    var who = data.identity;
    if (who) {
      rows.push(['Szolgáltatás UID / GID', who.uid + ' / ' + who.gid]);
      rows.push(['Tényleges UID / GID', who.euid + ' / ' + who.egid]);
      rows.push(['Csoportazonosítók', who.groups.join(', ')]);
    }
    var hardware = data.hardware;
    if (hardware) {
      var device = hardware.device;
      rows.push(['event0 olvasási próba', device.access]);
      rows.push([
        'event0 tulajdonos / csoport / mód',
        device.statError ||
          device.uid + ' / ' + device.gid + ' / ' + device.mode
      ]);
      rows.push(['paplay futtatható', hardware.paplay]);
      rows.push(['PulseAudio próba', hardware.pulse]);
      rows.push(['Python 3 (az 1.0.1 régi olvasója)', hardware.python]);
    }
    if (data.previous)
      rows.push([
        'Előző szolgáltatáspéldány',
        describe(data.previous.activity) +
          ' · ' +
          describe(data.previous.input) +
          ' · ' +
          describe(data.previous.background)
      ]);
    var signature = JSON.stringify(rows);
    if (signature === diagnosticsRows) return;
    diagnosticsRows = signature;
    var scroll = byId('diagnostics-scroll');
    var offset = scroll.scrollTop;
    var fragment = document.createDocumentFragment();
    rows.forEach(function (row) {
      var title = document.createElement('dt'),
        value = document.createElement('dd');
      title.textContent = row[0];
      value.textContent = describe(row[1]);
      fragment.appendChild(title);
      fragment.appendChild(value);
    });
    list.textContent = '';
    list.appendChild(fragment);
    scroll.scrollTop = offset;
  }

  function openDiagnostics(button) {
    diagnosticsOpener = button;
    diagnosticsOpen = true;
    hardwareMessage =
      button.dataset.command === 'hardware'
        ? 'Az eszközök ellenőrzése folyamatban van…'
        : '';
    byId('diagnostics-view').hidden = false;
    byId('diagnostics-back').focus();
    byId('main-view').setAttribute('aria-hidden', 'true');
    renderDiagnostics();
    byId('diagnostics-scroll').scrollTop = 0;
  }

  function closeDiagnostics() {
    diagnosticsOpen = false;
    byId('diagnostics-view').hidden = true;
    byId('main-view').removeAttribute('aria-hidden');
    diagnosticsOpener.focus();
  }

  byId('diagnostics-back').addEventListener('click', closeDiagnostics);

  function render() {
    var toggle = byId('toggle');
    toggle.textContent = session ? 'Kikapcsolás' : 'Bekapcsolás';
    toggle.setAttribute('aria-pressed', String(session));
    byId('scope').textContent =
      config.scope === 'home' ? 'LG Home mód' : 'Csak ebben az alkalmazásban';
    byId('scope').setAttribute('aria-pressed', String(config.scope === 'home'));
    byId('volume').textContent = config.volume + '%';
    Object.keys(actions).forEach(function (name) {
      var imported = feedback.imported && feedback.imported.indexOf(name) >= 0;
      var suffix = choices[name] === 'custom' && !imported ? ' (hiányzik)' : '';
      byId('choice-' + name).textContent = labels[choices[name]] + suffix;
      byId('choice-' + name).setAttribute(
        'aria-label',
        actions[name] + ': ' + labels[choices[name]] + suffix
      );
    });
    var info = feedback.importInfo;
    byId('import').textContent = info
      ? 'Telefonos feltöltés lezárása'
      : 'Telefonos feltöltés megnyitása';
    byId('upload-address').hidden = !info;
    byId('upload-address').textContent = info
      ? info.url + '  ·  PIN ' + info.pin + '  ·  legfeljebb 3 perc'
      : '';
    var notes = {
      'media-active':
        'Aktív hangfolyam miatt az LG Home visszajelzése szünetel.',
      'media-unavailable':
        'A hanglejátszás állapota ismeretlen. Az LG Home néma.',
      'foreground-unavailable': 'Az előtér nem ellenőrizhető. Az LG Home néma.',
      'other-app': 'Másik alkalmazás van előtérben. Nincs visszajelzés.',
      'activity-denied': 'A tévé nem engedte a háttérben futást.',
      'guarded': 'Az LG Home hangvédelme aktív.',
      'starting': 'A háttérszolgáltatás indul.'
    };
    var status = session
      ? 'Hangvisszajelzés bekapcsolva.'
      : 'Hangvisszajelzés kikapcsolva.';
    if (session && feedback.listener === 'unavailable')
      status =
        'Az LG Home mód nem éri el a távirányítót. Az alkalmazás menüjében a hangok használhatók.';
    else if (feedback.sound === 'audio-unavailable')
      status = 'A hangszolgáltatás nem tudta lejátszani a WAV-fájlt.';
    else if (session && notes[feedback.guard]) status = notes[feedback.guard];
    byId('status').textContent = status;
    renderDiagnostics();
  }

  function apply(state) {
    feedback = state;
    session = state.enabled === true;
    render();
  }

  function report(error) {
    var errors = {
      network: 'A helyi feltöltéshez nem érhető el használható hálózati cím.',
      storage: 'A szolgáltatás saját tárhelye nem írható.',
      hidden: 'Nyisd meg az alkalmazást a feltöltéshez.'
    };
    byId('status').textContent =
      errors[error.message] || 'A webOS hangszolgáltatás nem érhető el.';
  }

  function enqueue(operation) {
    queue = queue.then(operation).catch(report);
    return queue;
  }

  function setEnabled(enabled) {
    return request('configure', {
      enabled: enabled,
      volume: config.volume,
      scope: config.scope,
      choices: choices
    }).then(apply);
  }

  function command(button) {
    if (!isVisible) return;
    var name = button.dataset.action;
    switch (button.dataset.command) {
      case 'toggle':
        return setEnabled(!session);
      case 'scope':
        config.scope = config.scope === 'app' ? 'home' : 'app';
        break;
      case 'quieter':
        config.volume = Math.max(0, config.volume - 5);
        break;
      case 'louder':
        config.volume = Math.min(100, config.volume + 5);
        break;
      case 'choice':
        var list = Object.keys(labels);
        choices[name] = list[(list.indexOf(choices[name]) + 1) % list.length];
        break;
      case 'preview':
        return request('preview', { action: name }).then(apply);
      case 'pair':
        return request('pair').then(apply);
      case 'probe':
        return request('probeForeground').then(apply);
      case 'hardware':
        return request('probeHardware').then(
          function (state) {
            hardwareMessage = '';
            apply(state);
          },
          function () {
            hardwareMessage =
              'Az eszközök ellenőrzése sikertelen. A korábbi eredmények továbbra is láthatók.';
            renderDiagnostics();
          }
        );
      case 'import':
        return request(feedback.importInfo ? 'closeImport' : 'openImport').then(
          apply
        );
      default:
        return;
    }
    save();
    render();
    return setEnabled(session);
  }

  Object.keys(actions).forEach(function (name) {
    var row = document.createElement('div');
    row.className = 'sound';
    var title = document.createElement('div');
    title.textContent = actions[name];
    var code = document.createElement('small');
    code.textContent = name;
    title.appendChild(code);
    row.appendChild(title);
    ['choice', 'preview'].forEach(function (kind) {
      var button = document.createElement('button');
      button.id = kind + '-' + name;
      button.dataset.command = kind;
      button.dataset.action = name;
      if (kind === 'preview') {
        button.textContent = 'Próba';
        button.setAttribute('aria-label', actions[name] + ' hangpróba');
      }
      row.appendChild(button);
    });
    byId('sounds').appendChild(row);
  });

  document.addEventListener('click', function (event) {
    var button = event.target.closest('button[data-command]');
    if (!button || diagnosticsOpen) return;
    var kind = button.dataset.command;
    if (kind === 'hardware' || kind === 'diagnostics') {
      openDiagnostics(button);
      if (kind === 'diagnostics') return;
    }
    enqueue(function () {
      return command(button);
    });
  });

  document.addEventListener('keydown', function (event) {
    var keyCode = event.keyCode;
    var action = navKeys[keyCode];
    if (action && isVisible && session && !event.repeat && !navigationPending) {
      navigationPending = true;
      request('navigate', { action: action })
        .then(function () {}, report)
        .then(function () {
          navigationPending = false;
        });
    }
    if (diagnosticsOpen) {
      if (
        keyCode === 461 ||
        keyCode === 27 ||
        event.key === 'GoBack' ||
        event.key === 'BrowserBack'
      ) {
        event.preventDefault();
        closeDiagnostics();
      } else if (keyCode === 38 || keyCode === 40) {
        event.preventDefault();
        var scroll = byId('diagnostics-scroll');
        var step = Math.max(44, Math.round(scroll.clientHeight * 0.14));
        scroll.scrollTop += keyCode === 38 ? -step : step;
      } else if (keyCode === 9) {
        event.preventDefault();
        byId('diagnostics-back').focus();
      }
      return;
    }
    if (keyCode === 461 || keyCode === 27) {
      if (feedback.importInfo) {
        event.preventDefault();
        enqueue(function () {
          return request('closeImport').then(apply);
        });
      }
      return;
    }
    if ([37, 38, 39, 40].indexOf(keyCode) < 0) return;
    var current = document.activeElement;
    var horizontal = keyCode === 37 || keyCode === 39;
    var forward = keyCode === 39 || keyCode === 40;
    var bounds = current.getBoundingClientRect();
    var target = null,
      best = Infinity;
    Array.prototype.forEach.call(
      document.querySelectorAll('#main-view button'),
      function (button) {
        if (button === current) return;
        var box = button.getBoundingClientRect();
        var x = (box.left + box.right - bounds.left - bounds.right) / 2;
        var y = (box.top + box.bottom - bounds.top - bounds.bottom) / 2;
        var distance = (horizontal ? x : y) * (forward ? 1 : -1);
        var offset = Math.abs(horizontal ? y : x);
        if (distance < 4 || (horizontal && offset > 25)) return;
        var score = distance + 3 * offset;
        if (score < best) {
          best = score;
          target = button;
        }
      }
    );
    event.preventDefault();
    (
      target || (current.tagName === 'BUTTON' ? current : byId('toggle'))
    ).focus();
  });

  function heartbeat() {
    return request('visible', { visible: isVisible }).then(function (state) {
      apply(state);
      if (!appOpened && isVisible) {
        appOpened = true;
        return setEnabled(state.enabled);
      }
    });
  }

  document.addEventListener('visibilitychange', function () {
    isVisible = !document.hidden;
    if (!isVisible) {
      // Revoke the foreground lease promptly, even if another request is pending.
      request('visible', { visible: false }).catch(function () {});
    } else scheduleHeartbeat();
  });
  window.addEventListener('pagehide', function () {
    isVisible = false;
    request('visible', { visible: false }).catch(function () {});
  });

  render();
  byId('toggle').focus();
  function scheduleHeartbeat() {
    if (!isVisible || heartbeatPending) return;
    heartbeatPending = true;
    enqueue(heartbeat).then(function () {
      heartbeatPending = false;
    });
  }
  scheduleHeartbeat();
  setInterval(scheduleHeartbeat, 850);
})();
