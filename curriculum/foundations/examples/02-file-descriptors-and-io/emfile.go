// Run out of descriptors on purpose: lower the soft limit to 64 and open files until open() fails with EMFILE.
package main

import (
	"errors"
	"fmt"
	"log"
	"syscall"
)

func main() {
	var lim syscall.Rlimit
	if err := syscall.Getrlimit(syscall.RLIMIT_NOFILE, &lim); err != nil {
		log.Fatal(err)
	}
	fmt.Printf("limits before: soft=%d hard=%d\n", lim.Cur, lim.Max)
	lim.Cur = 64 // lowering the soft limit needs no privilege
	if err := syscall.Setrlimit(syscall.RLIMIT_NOFILE, &lim); err != nil {
		log.Fatal(err)
	}

	var fds []int
	var err error
	for {
		var fd int
		if fd, err = syscall.Open("/dev/null", syscall.O_RDONLY, 0); err != nil {
			break
		}
		fds = append(fds, fd)
	}
	fmt.Printf("opened %d files, then: %v\n", len(fds), err)
	if !errors.Is(err, syscall.EMFILE) {
		log.Fatalf("expected EMFILE, got %v", err)
	}

	// Closing one descriptor makes room for exactly one more.
	syscall.Close(fds[len(fds)-1])
	if _, err := syscall.Open("/dev/null", syscall.O_RDONLY, 0); err != nil {
		log.Fatal(err)
	}
	fmt.Println("after close(), open() works again")
}
