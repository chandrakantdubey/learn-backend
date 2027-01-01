// What does this runtime do with each signal before the program asks for anything?
// Linux reports it in /proc/self/status: SigIgn is the mask of ignored signals, SigCgt the mask of
// signals with a handler installed. A signal in neither mask has the kernel default (terminate).
package main

import (
	"fmt"
	"log"
	"os"
	"regexp"
	"runtime"
	"strconv"
)

func main() {
	b, err := os.ReadFile("/proc/self/status")
	if err != nil {
		fmt.Println("skipped: needs /proc (Linux)")
		return
	}
	mask := func(name string) uint64 {
		m := regexp.MustCompile(`(?m)^` + name + `:\s*([0-9a-f]+)`).FindSubmatch(b)
		v, _ := strconv.ParseUint(string(m[1]), 16, 64)
		return v
	}
	ign, cgt := mask("SigIgn"), mask("SigCgt")
	numbers := []struct {
		name string
		n    uint
	}{{"SIGHUP", 1}, {"SIGINT", 2}, {"SIGPIPE", 13}, {"SIGTERM", 15}, {"SIGUSR1", 10}}
	disposition := map[string]string{}
	for _, s := range numbers {
		bit := uint64(1) << (s.n - 1)
		switch {
		case ign&bit != 0:
			disposition[s.name] = "ignored"
		case cgt&bit != 0:
			disposition[s.name] = "handler"
		default:
			disposition[s.name] = "default"
		}
	}
	fmt.Println("Go", runtime.Version(), disposition)

	// The Go runtime installs a handler for every signal. It then emulates the default action itself.
	for _, name := range []string{"SIGHUP", "SIGINT", "SIGPIPE", "SIGTERM"} {
		if disposition[name] != "handler" {
			log.Fatalf("%s: expected the Go runtime's handler, got %s", name, disposition[name])
		}
	}
}
