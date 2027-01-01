# Send SIGHUP, SIGINT and SIGTERM to a copy of this same runtime that installed no handlers,
# and report how each copy ended. The child is this file started again with the argument "child".
import signal
import subprocess
import sys
import time

if len(sys.argv) > 1 and sys.argv[1] == "child":
    print("ready", flush=True)
    time.sleep(30)  # no handlers installed by this program
else:
    results = {}
    for sig in (signal.SIGHUP, signal.SIGINT, signal.SIGTERM):
        child = subprocess.Popen([sys.executable, __file__, "child"], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
        child.stdout.readline()  # wait for "ready"
        child.send_signal(sig)
        child.wait()
        child.stdout.close()
        results[sig.name] = child.returncode  # negative: ended by that signal number
    print(results)
    for sig in (signal.SIGHUP, signal.SIGINT, signal.SIGTERM):
        # Since Python 3.8 an unhandled KeyboardInterrupt re-raises SIGINT, so the parent sees the signal too.
        assert results[sig.name] == -sig, f"{sig.name} ends Python by the same signal, got {results[sig.name]}"
