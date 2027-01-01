# Install handlers for SIGHUP, SIGINT and SIGTERM, send each to this process, and check delivery.
# In Python the C-level handler only sets a flag. The Python function runs between bytecodes in the main thread.
import os
import signal
import time

received = []
for sig in (signal.SIGHUP, signal.SIGINT, signal.SIGTERM):
    signal.signal(sig, lambda signum, frame: received.append(signal.Signals(signum).name))

for sig in (signal.SIGHUP, signal.SIGINT, signal.SIGTERM):
    os.kill(os.getpid(), sig)  # kill(2) to ourselves
    time.sleep(0.02)
print("received in order:", received)
assert received == ["SIGHUP", "SIGINT", "SIGTERM"]

# SIGKILL and SIGSTOP cannot be caught.
try:
    signal.signal(signal.SIGKILL, lambda *a: None)
except OSError as e:
    print("SIGKILL:", e)
else:
    raise AssertionError("SIGKILL must not be catchable")
