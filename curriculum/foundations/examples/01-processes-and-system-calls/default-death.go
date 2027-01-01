// Send SIGHUP, SIGINT and SIGTERM to a copy of this same runtime that installed no handlers,
// and report how each copy ended. The child is this binary started again with the argument "child".
package main

import (
	"bufio"
	"fmt"
	"log"
	"os"
	"os/exec"
	"syscall"
	"time"
)

func main() {
	if len(os.Args) > 1 && os.Args[1] == "child" {
		fmt.Println("ready")
		time.Sleep(30 * time.Second) // no signal.Notify call anywhere
		return
	}
	self, err := os.Executable()
	if err != nil {
		log.Fatal(err)
	}
	for _, sig := range []syscall.Signal{syscall.SIGHUP, syscall.SIGINT, syscall.SIGTERM} {
		cmd := exec.Command(self, "child")
		out, _ := cmd.StdoutPipe()
		if err := cmd.Start(); err != nil {
			log.Fatal(err)
		}
		bufio.NewReader(out).ReadString('\n') // wait for "ready"
		cmd.Process.Signal(sig)
		_ = cmd.Wait()
		ws := cmd.ProcessState.Sys().(syscall.WaitStatus)
		fmt.Printf("%-8v signaled=%v signal=%v\n", sig, ws.Signaled(), ws.Signal())
		if !ws.Signaled() || ws.Signal() != sig {
			log.Fatalf("%v should end Go by the same signal", sig)
		}
	}
}
