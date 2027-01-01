# Run out of descriptors on purpose: lower the soft limit to 64 and open files until open() fails with EMFILE.
import errno
import os
import resource

soft, hard = resource.getrlimit(resource.RLIMIT_NOFILE)
print(f"limits before: soft={soft} hard={hard}")
resource.setrlimit(resource.RLIMIT_NOFILE, (64, hard))  # lowering the soft limit needs no privilege

fds = []
try:
    while True:
        fds.append(os.open("/dev/null", os.O_RDONLY))
except OSError as e:
    print(f"opened {len(fds)} files, then: {errno.errorcode[e.errno]} ({e.strerror})")
    assert e.errno == errno.EMFILE

# Closing one descriptor makes room for exactly one more.
os.close(fds.pop())
fds.append(os.open("/dev/null", os.O_RDONLY))
print("after close(), open() works again")
