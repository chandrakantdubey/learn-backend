# What does this runtime do with each signal before the program asks for anything?
# Linux reports it in /proc/self/status: SigIgn is the mask of ignored signals, SigCgt the mask of
# signals with a handler installed. A signal in neither mask has the kernel default (terminate).
import os
import re
import sys

if not os.path.exists("/proc/self/status"):
    print("skipped: needs /proc (Linux)")
    sys.exit(0)

NUMBERS = {"SIGHUP": 1, "SIGINT": 2, "SIGPIPE": 13, "SIGTERM": 15, "SIGUSR1": 10}
status = open("/proc/self/status").read()


def mask(name):
    return int(re.search(rf"^{name}:\s*([0-9a-f]+)", status, re.M).group(1), 16)


ign, cgt = mask("SigIgn"), mask("SigCgt")
disposition = {}
for name, n in NUMBERS.items():
    bit = 1 << (n - 1)
    disposition[name] = "ignored" if ign & bit else "handler" if cgt & bit else "default"
print("Python", sys.version.split()[0], disposition)

assert disposition["SIGPIPE"] == "ignored", "Python ignores SIGPIPE, so a broken pipe is BrokenPipeError"
assert disposition["SIGINT"] == "handler", "Python installs a SIGINT handler that raises KeyboardInterrupt"
assert disposition["SIGTERM"] == "default", "without a handler SIGTERM kills the process"
assert disposition["SIGHUP"] == "default"
