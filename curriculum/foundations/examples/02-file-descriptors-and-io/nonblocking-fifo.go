// Non-blocking I/O on a pipe: a read with no data and a write into a full pipe both fail at once with EAGAIN
// instead of sleeping. The write test also measures the pipe's capacity. A FIFO is used so that
// all three languages can make the same test.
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
	reader, err := syscall.Open(path, syscall.O_RDONLY|syscall.O_NONBLOCK, 0)
	if err != nil {
		log.Fatal(err)
	}
	writer, err := syscall.Open(path, syscall.O_WRONLY|syscall.O_NONBLOCK, 0)
	if err != nil {
		log.Fatal(err)
	}
	defer syscall.Close(reader)
	defer syscall.Close(writer)

	// 1. Empty pipe, writer still open: a blocking read would sleep, a non-blocking read says EAGAIN.
	buf := make([]byte, 4096)
	if _, err := syscall.Read(reader, buf); !errors.Is(err, syscall.EAGAIN) {
		log.Fatalf("expected EAGAIN, got %v", err)
	}
	fmt.Println("read on empty pipe  -> EAGAIN")

	// 2. Fill the pipe 1 KiB at a time until the kernel says it is full.
	chunk := make([]byte, 1024)
	capacity := 0
	for {
		n, err := syscall.Write(writer, chunk)
		if err != nil {
			if !errors.Is(err, syscall.EAGAIN) {
				log.Fatal(err)
			}
			break
		}
		capacity += n
	}
	fmt.Printf("write on full pipe  -> EAGAIN after %d bytes\n", capacity)
	if capacity < 4096 || capacity%4096 != 0 {
		log.Fatal("capacity should be a whole number of 4 KiB pages")
	}

	// 3. Reading frees space, so the writer can continue: this is backpressure.
	if n, _ := syscall.Read(reader, buf); n != 4096 {
		log.Fatalf("read %d bytes", n)
	}
	if n, err := syscall.Write(writer, chunk); err != nil || n != 1024 {
		log.Fatalf("write after read: %d, %v", n, err)
	}
	fmt.Println("after one read      -> the next write succeeds")
}
