// Measure what one system call costs next to one ordinary function call.
// getppid() is the classic probe: it does almost no work in the kernel, so the time is the cost of crossing.
package main

import (
	"fmt"
	"log"
	"syscall"
	"time"
)

const n = 2_000_000

//go:noinline
func noop(x int) int { return x + 1 }

func main() {
	sink := 0
	t0 := time.Now()
	for i := 0; i < n; i++ {
		sink += syscall.Getppid() // a raw getppid(2) per iteration
	}
	syscallNs := float64(time.Since(t0).Nanoseconds()) / n

	t0 = time.Now()
	for i := 0; i < n; i++ {
		sink = noop(sink)
	}
	callNs := float64(time.Since(t0).Nanoseconds()) / n

	fmt.Printf("getppid() via syscall.Getppid: %.0f ns per call\n", syscallNs)
	fmt.Printf("plain function call          : %.2f ns per call\n", callNs)
	if sink == 0 {
		log.Fatal("unexpected sink")
	}
	if syscallNs <= 0 || syscallNs > 100_000 {
		log.Fatalf("a system call should take well under 100 microseconds, got %.0f ns", syscallNs)
	}
	if syscallNs <= callNs {
		log.Fatal("crossing into the kernel should cost more than a function call")
	}
}
