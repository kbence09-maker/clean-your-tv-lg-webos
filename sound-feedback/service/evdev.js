'use strict';

const fs = require('fs');
const os = require('os');
const DEVICE = '/dev/input/event0';
const KEYS = {
  103: 'MOVE',
  105: 'MOVE',
  106: 'MOVE',
  108: 'MOVE',
  28: 'SELECT',
  352: 'SELECT',
  1: 'BACK',
  158: 'BACK',
  174: 'BACK',
  102: 'HOME',
  172: 'HOME'
};
const SIZE = ['arm', 'ia32'].includes(process.arch) ? 16 : 24;

function errno(error) {
  return error && /^E[A-Z0-9]{1,15}$/.test(error.code) ? error.code : 'EIO';
}

function decode(bytes, size, emit, littleEndian = os.endianness() === 'LE') {
  // The final eight bytes of linux/input_event are common to the 32/64-bit ABIs.
  const word = littleEndian ? 'readUInt16LE' : 'readUInt16BE';
  const dword = littleEndian ? 'readInt32LE' : 'readInt32BE';
  if (bytes.length % size) return false;
  for (let offset = size - 8; offset + 8 <= bytes.length; offset += size) {
    if (bytes[word](offset) !== 1 || bytes[dword](offset + 4) !== 1) continue;
    const action = KEYS[bytes[word](offset + 2)];
    if (action) emit(action);
  }
  return true;
}

function open(io, path) {
  const fd = io.openSync(
    path,
    fs.constants.O_RDONLY | fs.constants.O_NONBLOCK | fs.constants.O_NOFOLLOW
  );
  try {
    if (!io.fstatSync(fd).isCharacterDevice()) {
      const error = Error('Expected a character device');
      error.code = 'ENODEV';
      throw error;
    }
  } catch (error) {
    io.closeSync(fd);
    throw error;
  }
  return fd;
}

function inspect(io = fs, device = DEVICE) {
  const result = { path: device };
  try {
    const info = io.lstatSync(device);
    result.uid = info.uid;
    result.gid = info.gid;
    result.mode = (info.mode & 0o777).toString(8);
  } catch (error) {
    result.statError = errno(error);
  }
  try {
    const fd = open(io, device);
    io.closeSync(fd);
    result.access = 'ready';
  } catch (error) {
    result.access = 'INPUT_' + errno(error);
  }
  return result;
}

function start(onAction, onFailure, io = fs, device = DEVICE) {
  const fd = open(io, device);
  const bytes = Buffer.allocUnsafe(SIZE * 32);
  let closing = false,
    pending = false,
    closed = false,
    timer;
  function stop() {
    closing = true;
    clearTimeout(timer);
    if (!pending && !closed) {
      closed = true;
      try {
        io.closeSync(fd);
      } catch (_) {}
    }
  }
  function fail(reason) {
    stop();
    onFailure(reason);
  }
  function read() {
    if (closing) return;
    pending = true;
    io.read(fd, bytes, 0, bytes.length, null, (error, count) => {
      pending = false;
      if (closing) {
        stop();
        return;
      }
      if (error && ['EAGAIN', 'EWOULDBLOCK', 'EINTR'].includes(error.code)) {
        timer = setTimeout(read, 40);
        return;
      }
      if (error) {
        fail('INPUT_' + errno(error));
        return;
      }
      if (!count) {
        fail('INPUT_EOF');
        return;
      }
      if (
        !decode(bytes.subarray(0, count), SIZE, (action) => {
          if (!closing) onAction(action);
        })
      ) {
        fail('INPUT_LAYOUT');
        return;
      }
      if (!closing) timer = setTimeout(read, 0);
    });
  }
  timer = setTimeout(read, 0);
  return { stop };
}

module.exports = { decode, inspect, start, errno, DEVICE };
