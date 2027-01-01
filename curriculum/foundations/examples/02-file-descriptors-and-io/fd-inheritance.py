# A child does not get our descriptors unless we pass them: Python opens files non-inheritable (PEP 446).
# 1. A file we opened is invisible to a child started normally.
# 2. Passing it explicitly (pass_fds) is how a parent hands a listening socket to a child.
import os
import subprocess
import tempfile

with tempfile.TemporaryDirectory() as d:
    path = os.path.join(d, "secret-file.txt")
    with open(path, "w") as f:
        f.write("contents of the file\n")
    fd = os.open(path, os.O_RDONLY)
    assert os.get_inheritable(fd) is False

    listing = subprocess.run(["sh", "-c", "ls -l /proc/self/fd"], capture_output=True, text=True).stdout
    print(f"child sees secret-file.txt by default: {'secret-file.txt' in listing}")
    assert "secret-file.txt" not in listing

    passed = subprocess.run(["sh", "-c", f"cat <&{fd}"], pass_fds=(fd,), capture_output=True, text=True)
    print(f"child read through the passed descriptor: {passed.stdout!r}")
    assert passed.stdout == "contents of the file\n"

    os.close(fd)
