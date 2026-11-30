'use strict';

const reader = require('./evdev');

function identity(proc = process) {
  return {
    uid: proc.getuid(),
    gid: proc.getgid(),
    euid: proc.geteuid(),
    egid: proc.getegid(),
    groups: proc
      .getgroups()
      .slice()
      .sort((a, b) => a - b)
  };
}

function pulse(error, stdout, stderr) {
  if (error)
    return error.code === 'ENOENT'
      ? 'pactl-missing'
      : error.killed
        ? 'pactl-timeout'
        : 'media-unavailable';
  if (stdout.trim()) return 'media-active';
  return stderr && stderr.trim() ? 'clear-warning' : 'clear';
}

function check(execFile) {
  function run(name, args, classify) {
    return new Promise((resolve) => {
      execFile(
        name,
        args,
        { timeout: 900, maxBuffer: 4096 },
        (error, stdout, stderr) => {
          resolve(classify(error, stdout, stderr));
        }
      );
    });
  }
  const device = reader.inspect();
  const executable = (err) => (err ? reader.errno(err) : 'available');
  return Promise.all([
    run('python3', ['--version'], executable),
    run('paplay', ['--version'], executable),
    run('pactl', ['list', 'short', 'sink-inputs'], pulse)
  ]).then(([python, paplay, audio]) => ({
    device,
    python,
    paplay,
    pulse: audio
  }));
}

module.exports = { identity, pulse, check };
