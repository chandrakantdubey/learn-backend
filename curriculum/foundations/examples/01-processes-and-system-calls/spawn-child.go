// Start a child process and look at everything the kernel gives it: arguments, environment,
// three standard streams and an exit status. os/exec starts a child with fork() + exec().
package main

import (
	"bytes"
	"errors"
	"fmt"
	"log"
	"os"
	"os/exec"
	"strings"
)

func main() {
	script := `echo "arg=$1 env=$GREETING"; cat; echo oops >&2; exit 3`
	cmd := exec.Command("sh", "-c", script, "sh", "alpha")
	cmd.Env = []string{"GREETING=hello", "PATH=" + os.Getenv("PATH")} // the child sees only what we pass
	cmd.Stdin = strings.NewReader("from the parent\n")                // Go copies this into a pipe and closes it
	var stdout, stderr bytes.Buffer
	cmd.Stdout, cmd.Stderr = &stdout, &stderr

	err := cmd.Run() // Start + Wait
	var exitErr *exec.ExitError
	if !errors.As(err, &exitErr) {
		log.Fatalf("expected an ExitError, got %v", err)
	}
	fmt.Printf("pid=%d code=%d stdout=%q stderr=%q\n", cmd.Process.Pid, exitErr.ExitCode(), stdout.String(), stderr.String())

	if stdout.String() != "arg=alpha env=hello\nfrom the parent\n" {
		log.Fatalf("stdout = %q", stdout.String())
	}
	if stderr.String() != "oops\n" {
		log.Fatalf("stderr = %q", stderr.String())
	}
	if exitErr.ExitCode() != 3 {
		log.Fatalf("exit code = %d", exitErr.ExitCode())
	}
}
