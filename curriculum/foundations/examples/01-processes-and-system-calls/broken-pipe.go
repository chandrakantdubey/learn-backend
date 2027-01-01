// Write to a pipe whose reader has gone away. For descriptors other than 1 and 2, the Go runtime
// lets the write fail with EPIPE and the process lives on. (A broken pipe on stdout or stderr kills the program.)
// A named pipe (FIFO) is used so all three languages can run the same test.
package main

import (
	"errors"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"syscall"
)

func main() {
	dir, err := os.MkdirTemp("", "fifo-")
	if err != nil {
		log.Fatal(err)
	}
	defer os.RemoveAll(dir)
	path := filepath.Join(dir, "p")
	if err := syscall.Mkfifo(path, 0o600); err != nil {
		log.Fatal(err)
	}
	reader, err := syscall.Open(path, syscall.O_RDONLY|syscall.O_NONBLOCK, 0) // must exist before the writer opens
	if err != nil {
		log.Fatal(err)
	}
	writer, err := syscall.Open(path, syscall.O_WRONLY, 0)
	if err != nil {
		log.Fatal(err)
	}
	syscall.Close(reader) // nobody can read any more

	_, err = syscall.Write(writer, []byte("hello"))
	fmt.Println("write error:", err)
	if !errors.Is(err, syscall.EPIPE) {
		log.Fatalf("expected EPIPE, got %v", err)
	}
	fmt.Println("the process is still running")
	syscall.Close(writer)
}
