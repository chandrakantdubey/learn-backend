// Install handlers for SIGHUP, SIGINT and SIGTERM, send each to this process, and check delivery.
// In Go, signal.Notify forwards the signal to a channel. The runtime's handler does the delivery.
package main

import (
	"fmt"
	"log"
	"os"
	"os/signal"
	"syscall"
	"time"
)

func main() {
	ch := make(chan os.Signal, 3)
	signal.Notify(ch, syscall.SIGHUP, syscall.SIGINT, syscall.SIGTERM)

	want := []syscall.Signal{syscall.SIGHUP, syscall.SIGINT, syscall.SIGTERM}
	var got []os.Signal
	for _, sig := range want {
		if err := syscall.Kill(os.Getpid(), sig); err != nil { // kill(2) to ourselves
			log.Fatal(err)
		}
		select {
		case s := <-ch:
			got = append(got, s)
		case <-time.After(time.Second):
			log.Fatalf("no delivery for %v", sig)
		}
	}
	fmt.Println("received in order:", got)
	for i, sig := range want {
		if got[i] != sig {
			log.Fatalf("got %v at position %d, want %v", got[i], i, sig)
		}
	}
}
