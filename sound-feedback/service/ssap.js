'use strict';

const fs = require('fs');
const crypto = require('crypto');
const FOREGROUND = 'ssap://com.webos.applicationManager/getForegroundAppInfo';
const HOME = 'com.webos.app.home';
const KEY = /^[a-zA-Z0-9._-]{1,256}$/;
const FINGERPRINT = /^(?:[A-F0-9]{2}:){31}[A-F0-9]{2}$/;

function credentials(file) {
  return {
    load() {
      let data;
      try {
        data = JSON.parse(fs.readFileSync(file, 'utf8'));
      } catch (error) {
        if (error.code === 'ENOENT') return null;
        throw error;
      }
      if (
        !data ||
        typeof data.key !== 'string' ||
        !KEY.test(data.key) ||
        typeof data.fingerprint !== 'string' ||
        !FINGERPRINT.test(data.fingerprint)
      )
        throw Error('credential-format');
      return data;
    },
    save(data) {
      const temp = file + '.' + crypto.randomBytes(8).toString('hex');
      try {
        fs.writeFileSync(temp, JSON.stringify(data), {
          mode: 0o600,
          flag: 'wx'
        });
        fs.renameSync(temp, file);
      } finally {
        try {
          fs.unlinkSync(temp);
        } catch (_) {}
      }
    }
  };
}

function create(WebSocket, address, store, onChange) {
  let link = null,
    sequence = 0,
    retryAt = 0,
    status = 'inactive';
  function report(value) {
    if (value === status) return;
    status = value;
    onChange(value);
  }

  function settle(session, reason, appId) {
    const pending = session.pending;
    if (!pending) return;
    session.pending = null;
    clearTimeout(pending.timer);
    pending.waiters.forEach((done) => done(reason, appId));
  }

  function close(reason = 'inactive') {
    const session = link;
    link = null;
    report(reason);
    if (!session) return;
    clearTimeout(session.timer);
    clearInterval(session.pulse);
    settle(session, reason);
    session.socket.terminate();
  }

  function connect(pair) {
    if (link && !pair) return;
    if (pair) close('connecting');
    if (!pair && Date.now() < retryAt) return;
    let saved;
    try {
      saved = pair ? null : store.load();
    } catch (_) {
      report('credential-error');
      return;
    }
    if (!pair && !saved) {
      report('needs-pair');
      return;
    }
    const host = address();
    if (!host) {
      report('no-local-address');
      return;
    }

    let socket;
    try {
      // Both ends are bound to this TV's own interface. Keep the certificate
      // seen at the user-approved first pairing and check it before sending a key.
      socket = new WebSocket('wss://' + host + ':3001', {
        localAddress: host,
        rejectUnauthorized: false,
        handshakeTimeout: 2500,
        maxPayload: 65536,
        perMessageDeflate: false
      });
    } catch (_) {
      report('socket-error');
      return;
    }
    const session = { socket, saved, pairing: pair, ready: false, alive: true };
    link = session;
    report('connecting');
    function failed(reason) {
      if (link !== session) return;
      retryAt = Date.now() + (reason === 'socket-error' ? 3500 : 12000);
      close(reason);
    }
    session.timer = setTimeout(
      () => failed(pair ? 'pair-timeout' : 'registration-timeout'),
      pair ? 60000 : 4500
    );
    socket.on('error', () => failed('socket-error'));
    socket.on('close', () => failed('socket-error'));
    socket.on('pong', () => {
      session.alive = true;
    });
    socket.on('upgrade', (response) => {
      const peer = response.socket.getPeerCertificate();
      session.fingerprint = peer && peer.fingerprint256;
    });
    socket.on('open', () => {
      if (link !== session) return;
      if (
        !FINGERPRINT.test(session.fingerprint) ||
        (saved && saved.fingerprint !== session.fingerprint)
      ) {
        failed('certificate-changed');
        return;
      }
      const payload = {
        forcePairing: false,
        pairingType: 'PROMPT',
        manifest: {
          manifestVersion: 1,
          appVersion: '1.0',
          permissions: ['READ_RUNNING_APPS', 'READ_APP_STATUS']
        }
      };
      if (saved) payload['client-key'] = saved.key;
      report(pair ? 'pair-prompt' : 'registering');
      try {
        socket.send(
          JSON.stringify({ id: 'register', type: 'register', payload })
        );
      } catch (_) {
        failed('socket-error');
      }
    });
    socket.on('message', (bytes) => {
      if (link !== session) return;
      let frame;
      try {
        frame = JSON.parse(String(bytes));
      } catch (_) {
        failed('invalid-response');
        return;
      }
      if (!frame || typeof frame !== 'object') {
        failed('invalid-response');
        return;
      }
      const payload = frame.payload || {};
      if (frame.id === 'register' && !session.ready) {
        if (frame.type === 'error' || payload.returnValue === false) {
          failed(pair ? 'pair-rejected' : 'key-rejected');
          return;
        }
        if (frame.type !== 'registered') {
          if (!pair && payload.pairingType) failed('key-rejected');
          return;
        }
        const key = payload['client-key'] || (saved && saved.key);
        if (typeof key !== 'string' || !KEY.test(key)) {
          failed('key-missing');
          return;
        }
        if (!saved || saved.key !== key) {
          try {
            store.save({ key, fingerprint: session.fingerprint });
          } catch (_) {
            failed('credential-error');
            return;
          }
        }
        clearTimeout(session.timer);
        session.ready = true;
        retryAt = 0;
        report('connected');
        session.pulse = setInterval(() => {
          if (!session.alive) {
            failed('socket-error');
            return;
          }
          session.alive = false;
          try {
            socket.ping((error) => {
              if (error) failed('socket-error');
            });
          } catch (_) {
            failed('socket-error');
          }
        }, 5000);
        return;
      }
      if (!session.pending || frame.id !== session.pending.id) return;
      if (frame.type === 'error' || payload.returnValue === false)
        settle(session, 'foreground-denied');
      else if (
        frame.type !== 'response' ||
        typeof payload.appId !== 'string' ||
        !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,255}$/.test(payload.appId)
      )
        settle(session, 'foreground-invalid');
      else
        settle(
          session,
          payload.appId === HOME ? 'guarded' : 'other-app',
          payload.appId
        );
    });
  }

  function query(done) {
    if (!link || !link.ready) {
      connect(false);
      done(status);
      return;
    }
    const session = link;
    if (session.pending) {
      session.pending.waiters.push(done);
      return;
    }
    const id = 'foreground-' + ++sequence;
    session.pending = {
      id,
      waiters: [done],
      timer: setTimeout(() => settle(session, 'foreground-timeout'), 550)
    };
    try {
      session.socket.send(
        JSON.stringify({ id, type: 'request', uri: FOREGROUND, payload: {} })
      );
    } catch (_) {
      close('socket-error');
    }
  }

  return {
    connect,
    query,
    close,
    status: () => status,
    pairing: () => !!(link && link.pairing && !link.ready)
  };
}

module.exports = { create, credentials };
