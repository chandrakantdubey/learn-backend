# Start a child process and look at everything the kernel gives it: arguments, environment,
# three standard streams and an exit status. subprocess.Popen is fork() + exec() in one call.
import os
import subprocess

script = 'echo "arg=$1 env=$GREETING"; cat; echo oops >&2; exit 3'
child = subprocess.Popen(
    ["sh", "-c", script, "sh", "alpha"],
    env={"GREETING": "hello", "PATH": os.environ["PATH"]},  # the child sees only what we pass
    stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE,  # fd 0, 1, 2 become pipes
    text=True,
)
# communicate() writes stdin, closes it (so cat sees end of file), reads both outputs, then waits.
stdout, stderr = child.communicate("from the parent\n")
print({"pid": child.pid, "returncode": child.returncode, "stdout": stdout, "stderr": stderr})

assert stdout == "arg=alpha env=hello\nfrom the parent\n"
assert stderr == "oops\n"
assert child.returncode == 3
