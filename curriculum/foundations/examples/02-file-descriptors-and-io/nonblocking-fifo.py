# Non-blocking I/O on a pipe: a read with no data and a write into a full pipe both fail at once with EAGAIN
# instead of sleeping. The write test also measures the pipe's capacity. A FIFO is used so that
# all three languages can make the same test.
import errno
import os
import tempfile

with tempfile.TemporaryDirectory() as d:
    path = os.path.join(d, "p")
    os.mkfifo(path)
    reader = os.open(path, os.O_RDONLY | os.O_NONBLOCK)
    writer = os.open(path, os.O_WRONLY | os.O_NONBLOCK)

    # 1. Empty pipe, writer still open: a blocking read would sleep, a non-blocking read says EAGAIN.
    try:
        os.read(reader, 4096)
    except BlockingIOError as e:
        assert e.errno == errno.EAGAIN
    else:
        raise AssertionError("expected EAGAIN")
    print("read on empty pipe  -> EAGAIN")

    # 2. Fill the pipe 1 KiB at a time until the kernel says it is full.
    chunk = b"x" * 1024
    capacity = 0
    while True:
        try:
            capacity += os.write(writer, chunk)
        except BlockingIOError as e:
            assert e.errno == errno.EAGAIN
            break
    print(f"write on full pipe  -> EAGAIN after {capacity} bytes")
    assert capacity >= 4096 and capacity % 4096 == 0, "capacity is a whole number of 4 KiB pages"

    # 3. Reading frees space, so the writer can continue: this is backpressure.
    assert len(os.read(reader, 4096)) == 4096
    assert os.write(writer, chunk) == 1024
    print("after one read      -> the next write succeeds")

    os.close(reader)
    os.close(writer)
