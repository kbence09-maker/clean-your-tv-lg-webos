const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { create } = require('../service/ssap');
const fingerprint = Array(32).fill('A0').join(':');
const otherCert = Array(32).fill('11').join(':');
let socket;
class FakeSocket extends EventEmitter {
  constructor(url, options) {
    super();
    socket = this;
    this.sent = [];
    assert.equal(url, 'wss://192.168.1.4:3001');
    assert.equal(options.localAddress, '192.168.1.4');
  }
  open(cert = fingerprint) {
    this.emit('upgrade', {
      socket: { getPeerCertificate: () => ({ fingerprint256: cert }) }
    });
    this.emit('open');
  }
  send(text) {
    this.sent.push(JSON.parse(text));
  }
  message(frame) {
    this.emit('message', JSON.stringify(frame));
  }
  terminate() {
    this.emit('close');
  }
}
function mock() {
  let saved = null;
  const states = [];
  const client = create(
    FakeSocket,
    () => '192.168.1.4',
    {
      load: () => saved,
      save: (entry) => {
        saved = entry;
      }
    },
    (state) => states.push(state)
  );
  return { client, states, saved: () => saved };
}
test('explicit prompt, separate key and certificate, then read-only foreground request', () => {
  const { client, states, saved } = mock();
  try {
    client.connect(false);
    assert.equal(client.status(), 'needs-pair');
    client.connect(true);
    socket.open();
    const register = socket.sent[0];
    assert.equal(register.payload.pairingType, 'PROMPT');
    assert.equal(register.payload['client-key'], undefined);
    assert.deepEqual(register.payload.manifest.permissions, [
      'READ_RUNNING_APPS',
      'READ_APP_STATUS'
    ]);
    socket.message({
      id: 'register',
      type: 'registered',
      payload: { 'client-key': 'test-123' }
    });
    assert.deepEqual(saved(), { key: 'test-123', fingerprint });
    let result;
    client.query((...args) => {
      result = args;
    });
    const query = socket.sent[1];
    assert.match(query.uri, /^ssap:\/\/.*getForegroundAppInfo$/);
    socket.message({
      id: 'old-reply',
      type: 'response',
      payload: { appId: 'com.webos.app.home' }
    });
    assert.equal(result, undefined);
    socket.message({
      id: query.id,
      type: 'response',
      payload: { appId: 'com.webos.app.home' }
    });
    assert.deepEqual(result, ['guarded', 'com.webos.app.home']);
    client.query((reason) => {
      result = reason;
    });
    socket.message({ id: socket.sent[2].id, type: 'error' });
    assert.equal(result, 'foreground-denied');
    client.close();
    client.connect(false);
    socket.open(otherCert);
    assert.deepEqual(socket.sent, []);
    assert.equal(client.status(), 'certificate-changed');
    assert.ok(!states.includes('test-123'));
  } finally {
    client.close();
  }
});
test('unattended pairing requests are refused and pending decisions clear on disconnect', () => {
  const client = create(
    FakeSocket,
    () => '192.168.1.4',
    {
      load: () => ({ key: 'saved', fingerprint }),
      save: (entry) => assert.deepEqual(entry, { key: 'saved', fingerprint })
    },
    () => {}
  );
  try {
    client.connect(false);
    socket.open();
    socket.message({
      id: 'register',
      type: 'response',
      payload: { pairingType: 'PROMPT' }
    });
    assert.equal(client.status(), 'key-rejected');
    client.connect(true);
    socket.open();
    socket.message({
      id: 'register',
      type: 'registered',
      payload: { 'client-key': 'saved' }
    });
    let result;
    client.query((reason) => {
      result = reason;
    });
    client.close();
    assert.equal(result, 'inactive');
    client.connect(true);
    socket.open();
    socket.message({ id: 'register', type: 'error' });
    assert.equal(client.status(), 'pair-rejected');
  } finally {
    client.close();
  }
});
