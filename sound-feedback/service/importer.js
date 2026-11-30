'use strict';

var crypto = require('crypto');
var fs = require('fs');
var http = require('http');
var os = require('os');
var path = require('path');
var actions = ['MOVE', 'SELECT', 'BACK', 'HOME'];
var limit = 128 * 1024;
var page = fs.readFileSync(path.join(__dirname, 'phone.html'));

function pcmWav(bytes) {
  if (
    bytes.length < 46 ||
    bytes.length > limit ||
    bytes.toString('ascii', 0, 4) !== 'RIFF' ||
    bytes.readUInt32LE(4) + 8 !== bytes.length ||
    bytes.toString('ascii', 8, 12) !== 'WAVE'
  )
    return false;
  var format = null;
  var dataBytes = 0;
  var dataStart = 0;
  var offset = 12;
  while (offset + 8 <= bytes.length) {
    var name = bytes.toString('ascii', offset, offset + 4);
    var length = bytes.readUInt32LE(offset + 4);
    var start = offset + 8;
    offset = start + length + (length % 2);
    if (offset > bytes.length) return false;
    if (name === 'fmt ') {
      if (
        format ||
        length < 16 ||
        bytes.readUInt16LE(start) !== 1 ||
        bytes.readUInt16LE(start + 14) !== 16
      )
        return false;
      var channels = bytes.readUInt16LE(start + 2);
      var rate = bytes.readUInt32LE(start + 4);
      var frame = channels * 2;
      if (
        (channels !== 1 && channels !== 2) ||
        rate < 8000 ||
        rate > 48000 ||
        bytes.readUInt16LE(start + 12) !== frame ||
        bytes.readUInt32LE(start + 8) !== rate * frame
      )
        return false;
      format = { rate: rate, frame: frame };
    } else if (name === 'data') {
      if (!format || dataBytes || !length) return false;
      dataBytes = length;
      dataStart = start;
    }
  }
  if (
    offset !== bytes.length ||
    !format ||
    !dataBytes ||
    dataBytes % format.frame ||
    dataBytes > (format.rate * format.frame) / 2
  )
    return null;
  // Store canonical PCM only, stripping optional metadata and unknown chunks.
  var wav = Buffer.alloc(44 + dataBytes);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + dataBytes, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(format.frame / 2, 22);
  wav.writeUInt32LE(format.rate, 24);
  wav.writeUInt32LE(format.rate * format.frame, 28);
  wav.writeUInt16LE(format.frame, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(dataBytes, 40);
  bytes.copy(wav, 44, dataStart, dataStart + dataBytes);
  return wav;
}

function localAddress() {
  var nets = os.networkInterfaces();
  return Object.keys(nets)
    .reduce(function (addresses, name) {
      return addresses.concat(nets[name]);
    }, [])
    .filter(function (entry) {
      return (
        !entry.internal &&
        (entry.family === 'IPv4' || entry.family === 4) &&
        /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(entry.address)
      );
    })
    .map(function (entry) {
      return entry.address;
    })[0];
}

function create(dir, allow, onChange) {
  var live = null;
  function file(action) {
    return path.join(dir, action + '.wav');
  }
  function available(action) {
    try {
      return fs.lstatSync(file(action)).isFile();
    } catch (_) {
      return false;
    }
  }
  function save(action, bytes) {
    var temp = path.join(
      dir,
      '.upload-' + crypto.randomBytes(8).toString('hex')
    );
    try {
      fs.writeFileSync(temp, bytes, { flag: 'wx', mode: 384 });
      fs.renameSync(temp, file(action));
    } finally {
      try {
        fs.unlinkSync(temp);
      } catch (_) {}
    }
    onChange();
  }
  function close() {
    if (!live) return;
    var session = live;
    live = null;
    clearTimeout(session.timer);
    session.server.close();
    session.sockets.forEach(function (socket) {
      socket.destroy();
    });
  }
  function respond(response, code, body, type) {
    response.writeHead(code, {
      'Content-Type': type || 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy':
        "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; form-action 'none'; frame-ancestors 'none'",
      'Connection': 'close'
    });
    response.end(body);
  }
  function start(address) {
    if (live) return Promise.resolve(live.info);
    if (!address) return Promise.reject(Error('network'));
    try {
      if (!fs.lstatSync(dir).isDirectory()) throw Error('storage');
      fs.accessSync(dir, fs.constants.W_OK);
    } catch (_) {
      return Promise.reject(Error('storage'));
    }
    var session = {
      info: null,
      pin: String(100000 + (crypto.randomBytes(4).readUInt32BE(0) % 900000)),
      attempts: 0,
      busy: false,
      sockets: new Set()
    };
    session.server = http.createServer(function (request, response) {
      var info = session.info;
      if (
        live !== session ||
        !allow() ||
        !info ||
        'http://' + request.headers.host !== info.url
      )
        return respond(response, 403, 'Az importálás zárva van.');
      if (request.method === 'GET' && request.url === '/')
        return respond(response, 200, page, 'text/html; charset=utf-8');
      var action = request.url.slice(1);
      if (
        request.method !== 'POST' ||
        actions.indexOf(action) < 0 ||
        request.headers.origin !== info.url ||
        request.headers['content-type'] !== 'application/octet-stream'
      )
        return respond(response, 404, 'Ismeretlen művelet.');
      if (session.attempts >= 5)
        return respond(
          response,
          429,
          'Nyissa meg újra az importálást a tévén.'
        );
      var pin = request.headers['x-feedback-pin'];
      if (
        typeof pin !== 'string' ||
        !/^\d{6}$/.test(pin) ||
        !crypto.timingSafeEqual(Buffer.from(pin), Buffer.from(session.pin))
      ) {
        session.attempts++;
        return respond(response, 403, 'Hibás PIN.');
      }
      if (session.busy)
        return respond(response, 409, 'Egy másik feltöltés folyamatban van.');
      var length = Number(request.headers['content-length']);
      if (!Number.isInteger(length) || length < 46 || length > limit)
        return respond(response, 413, 'Túl nagy vagy üres fájl.');
      session.busy = true;
      var bytes = Buffer.alloc(length);
      var received = 0;
      response.on('close', function () {
        session.busy = false;
      });
      request.on('error', function () {
        session.busy = false;
      });
      request.on('data', function (chunk) {
        if (received + chunk.length > length) {
          request.destroy();
          return;
        }
        chunk.copy(bytes, received);
        received += chunk.length;
      });
      request.on('end', function () {
        session.busy = false;
        if (live !== session || !allow())
          return respond(response, 403, 'Az importálás zárva van.');
        var wav = received === length && pcmWav(bytes);
        if (!wav)
          return respond(
            response,
            422,
            '16 bites PCM WAV szükséges, legfeljebb 0,5 másodperc.'
          );
        try {
          save(action, wav);
          return respond(
            response,
            200,
            'Mentve. A tévén válassza a Saját WAV lehetőséget.'
          );
        } catch (_) {
          return respond(response, 500, 'A tévé nem tudta menteni a fájlt.');
        }
      });
    });
    live = session;
    session.server.maxConnections = 8;
    session.server.setTimeout(5000, function (socket) {
      socket.destroy();
    });
    session.server.on('connection', function (socket) {
      session.sockets.add(socket);
      socket.on('close', function () {
        session.sockets.delete(socket);
      });
    });
    return new Promise(function (resolve, reject) {
      session.server.on('error', function () {
        if (live === session) close();
        reject(Error('network'));
      });
      session.server.listen(0, address, function () {
        if (live !== session) return reject(Error('network'));
        session.info = {
          url: 'http://' + address + ':' + session.server.address().port,
          pin: session.pin
        };
        session.timer = setTimeout(close, 180000);
        resolve(session.info);
      });
    });
  }
  return {
    start: start,
    close: close,
    file: file,
    available: available,
    info: function () {
      return live && live.info;
    }
  };
}

module.exports = {
  create: create,
  pcmWav: pcmWav,
  actions: actions,
  localAddress: localAddress
};
