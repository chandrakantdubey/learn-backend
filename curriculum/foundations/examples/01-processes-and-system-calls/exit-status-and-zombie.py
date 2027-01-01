# A child that exits stays in the process table as a zombie until its parent calls wait().
# Also shows the two ways a process ends: an exit code, or a signal.
import os
import signal
import subprocess
import time


def state(pid):
    """Return the state letter from /proc/<pid>/stat, or None if the process is gone."""
    try:
        with open(f"/proc/{pid}/stat") as f:
            return f.read().rsplit(")", 1)[1].split()[0]
    except FileNotFoundError:
        return None


# 1. Killed by a signal: Python reports it as a negative return code.
sleeper = subprocess.Popen(["sleep", "30"])
sleeper.kill()  # SIGKILL
sleeper.wait()
print(f"killed child: returncode={sleeper.returncode}")
assert sleeper.returncode == -signal.SIGKILL

# 2. Exited normally, but not yet waited for: a zombie.
quick = subprocess.Popen(["sh", "-c", "exit 7"])
if os.path.exists("/proc/self/stat"):
    deadline = time.monotonic() + 2
    while state(quick.pid) != "Z" and time.monotonic() < deadline:
        time.sleep(0.005)
    print(f"before wait(): state={state(quick.pid)}")
    assert state(quick.pid) == "Z", "an exited, unwaited child is a zombie"
quick.wait()  # waitpid(2): the kernel frees the process table entry
print(f"after wait(): returncode={quick.returncode} state={state(quick.pid)}")
assert quick.returncode == 7
if os.path.exists("/proc/self/stat"):
    assert state(quick.pid) is None
