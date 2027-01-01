// A child that exits stays in the process table as a zombie until its parent calls wait().
// Also shows the two ways a process ends: an exit code, or a signal.
package main

import (
	"fmt"
	"log"
	"os"
	"os/exec"
	"strings"
	"syscall"
	"time"
)

// state returns the state letter from /proc/<pid>/stat, or "" if the process is gone.
func state(pid int) string {
	b, err := os.ReadFile(fmt.Sprintf("/proc/%d/stat", pid))
	if err != nil {
		return ""
	}
	s := string(b)
	return strings.Fields(s[strings.LastIndex(s, ")")+1:])[0]
}

func main() {
	// 1. Killed by a signal: the wait status carries the signal, there is no exit code.
	sleeper := exec.Command("sleep", "30")
	if err := sleeper.Start(); err != nil {
		log.Fatal(err)
	}
	sleeper.Process.Kill() // SIGKILL
	_ = sleeper.Wait()
	ws := sleeper.ProcessState.Sys().(syscall.WaitStatus)
	fmt.Printf("killed child: signaled=%v signal=%v exitcode=%d\n", ws.Signaled(), ws.Signal(), sleeper.ProcessState.ExitCode())
	if !ws.Signaled() || ws.Signal() != syscall.SIGKILL {
		log.Fatal("expected SIGKILL")
	}

	// 2. Exited normally, but not yet waited for: a zombie.
	quick := exec.Command("sh", "-c", "exit 7")
	if err := quick.Start(); err != nil {
		log.Fatal(err)
	}
	_, procfs := os.Stat("/proc/self/stat")
	if procfs == nil {
		deadline := time.Now().Add(2 * time.Second)
		for state(quick.Process.Pid) != "Z" && time.Now().Before(deadline) {
			time.Sleep(5 * time.Millisecond)
		}
		fmt.Printf("before Wait(): state=%s\n", state(quick.Process.Pid))
		if state(quick.Process.Pid) != "Z" {
			log.Fatal("an exited, unwaited child is a zombie")
		}
	}
	_ = quick.Wait() // wait4(2): the kernel frees the process table entry
	fmt.Printf("after Wait(): exitcode=%d state=%q\n", quick.ProcessState.ExitCode(), state(quick.Process.Pid))
	if quick.ProcessState.ExitCode() != 7 {
		log.Fatal("expected exit code 7")
	}
	if procfs == nil && state(quick.Process.Pid) != "" {
		log.Fatal("the process entry should be gone after Wait")
	}
}
