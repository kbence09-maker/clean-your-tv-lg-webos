"""Read Linux evdev without grabbing it; emit only navigation action names."""
import errno
import os
import selectors
import stat
import struct
import sys

EVENT = struct.Struct('@llHHi')
KEYS = {
    103: b'MOVE\n', 105: b'MOVE\n', 106: b'MOVE\n', 108: b'MOVE\n',
    28: b'SELECT\n', 352: b'SELECT\n',
    102: b'HOME\n', 172: b'HOME\n',
    1: b'BACK\n', 158: b'BACK\n', 174: b'BACK\n',
}


def actions(records):
    for _, _, kind, key, value in EVENT.iter_unpack(records):
        if kind == 1 and value == 1 and key in KEYS:
            yield KEYS[key]


def main():
    fd = os.open('/dev/input/event0', os.O_RDONLY | os.O_NONBLOCK | os.O_NOFOLLOW)
    try:
        if not stat.S_ISCHR(os.fstat(fd).st_mode):
            raise OSError('Expected evdev character device')
        with selectors.DefaultSelector() as sel:
            sel.register(fd, selectors.EVENT_READ)
            sel.register(sys.stdin.fileno(), selectors.EVENT_READ)
            os.write(1, b'READY\n')
            while True:
                readable = sel.select()
                if any(key.fd != fd for key, _ in readable):
                    # Parent closes its pipe when it exits or stops monitoring.
                    return
                try:
                    data = os.read(fd, EVENT.size * 32)
                except BlockingIOError:
                    continue
                if not data:
                    return
                if len(data) % EVENT.size:
                    raise OSError('Unexpected evdev record size')
                for name in actions(data):
                    os.write(1, name)
    finally:
        os.close(fd)


if __name__ == '__main__':
    try:
        main()
    except OSError as error:
        code = errno.errorcode.get(error.errno, 'EIO')
        print('INPUT_' + code, flush=True)
        sys.exit(1)
    except ValueError:
        print('INPUT_EINVAL', flush=True)
        sys.exit(1)
