# A file descriptor is an index into the process's descriptor table. Open a file, a FIFO and a listening
# socket and watch what /proc/self/fd shows for each, then see the "lowest free number" rule and EBADF.
import errno
import os
import socket
import sys
import tempfile

if not os.path.exists("/proc/self/fd"):
    print("skipped: needs /proc (Linux)")
    sys.exit(0)


def table():
    """Map of descriptor number -> what it points to, read from /proc/self/fd."""
    out = {}
    for name in os.listdir("/proc/self/fd"):
        try:
            out[int(name)] = os.readlink(f"/proc/self/fd/{name}")
        except OSError:
            pass  # the directory handle used by listdir itself
    return out


def fresh(before, after):
    return {n: t for n, t in after.items() if n not in before}


with tempfile.TemporaryDirectory() as d:
    fifo = os.path.join(d, "queue")
    os.mkfifo(fifo)

    before = table()
    file = os.open(os.path.join(d, "data.txt"), os.O_CREAT | os.O_WRONLY)
    (file_fd, file_target), = fresh(before, table()).items()
    print(f"file   -> fd {file_fd}: {file_target}")
    assert file_fd == file and file_target.endswith("data.txt")

    before = table()
    pipe = os.open(fifo, os.O_RDWR | os.O_NONBLOCK)
    (pipe_fd, pipe_target), = fresh(before, table()).items()
    print(f"fifo   -> fd {pipe_fd}: {pipe_target}")
    assert pipe_fd == pipe

    before = table()
    server = socket.socket()
    server.bind(("127.0.0.1", 0))
    server.listen()
    sockets = {n: t for n, t in fresh(before, table()).items() if t.startswith("socket:")}
    (sock_fd, sock_target), = sockets.items()
    print(f"socket -> fd {sock_fd}: {sock_target}")
    assert sock_fd == server.fileno()

    # The kernel hands out the lowest unused number.
    os.close(file)
    again = os.open(os.path.join(d, "data.txt"), os.O_RDONLY)
    print(f"closed {file}, next open returns {again}")
    assert again == file
    os.close(again)

    # A closed number is invalid: EBADF.
    try:
        os.close(again)
    except OSError as e:
        assert e.errno == errno.EBADF
    else:
        raise AssertionError("expected EBADF")

    os.close(pipe)
    server.close()
