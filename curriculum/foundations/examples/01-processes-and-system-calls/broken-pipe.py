# Write to a pipe whose reader has gone away. Because Python ignores SIGPIPE, the write fails with EPIPE
# and the process lives on. A named pipe (FIFO) is used so all three languages can run the same test.
import errno
import os
import tempfile

with tempfile.TemporaryDirectory() as d:
    path = os.path.join(d, "p")
    os.mkfifo(path)
    reader = os.open(path, os.O_RDONLY | os.O_NONBLOCK)  # must exist before the writer opens
    writer = os.open(path, os.O_WRONLY)
    os.close(reader)  # nobody can read any more

    try:
        os.write(writer, b"hello")
    except BrokenPipeError as e:
        print("write error:", errno.errorcode[e.errno])
        assert e.errno == errno.EPIPE
    else:
        raise AssertionError("expected EPIPE")
    print("the process is still running")
    os.close(writer)
