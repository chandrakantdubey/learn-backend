// A file descriptor is an index into the process's descriptor table. Open a file, a FIFO and a listening
// socket and watch what /proc/self/fd shows for each, then see the "lowest free number" rule and EBADF.
package main

import (
	"errors"
	"fmt"
	"log"
	"net"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"syscall"
)

// table maps descriptor number -> what it points to, read from /proc/self/fd.
func table() map[int]string {
	out := map[int]string{}
	entries, _ := os.ReadDir("/proc/self/fd")
	for _, e := range entries {
		n, _ := strconv.Atoi(e.Name())
		if target, err := os.Readlink("/proc/self/fd/" + e.Name()); err == nil {
			out[n] = target
		}
	}
	return out
}

func fresh(before, after map[int]string) map[int]string {
	out := map[int]string{}
	for n, t := range after {
		if _, ok := before[n]; !ok {
			out[n] = t
		}
	}
	return out
}

func main() {
	if _, err := os.Stat("/proc/self/fd"); err != nil {
		fmt.Println("skipped: needs /proc (Linux)")
		return
	}
	dir, err := os.MkdirTemp("", "fd-")
	if err != nil {
		log.Fatal(err)
	}
	defer os.RemoveAll(dir)
	fifo := filepath.Join(dir, "queue")
	if err := syscall.Mkfifo(fifo, 0o600); err != nil {
		log.Fatal(err)
	}

	before := table()
	file, err := syscall.Open(filepath.Join(dir, "data.txt"), syscall.O_CREAT|syscall.O_WRONLY, 0o600)
	if err != nil {
		log.Fatal(err)
	}
	for n, t := range fresh(before, table()) {
		fmt.Printf("file   -> fd %d: %s\n", n, t)
		if n != file || !strings.HasSuffix(t, "data.txt") {
			log.Fatal("file descriptor not found in /proc/self/fd")
		}
	}

	before = table()
	pipe, err := syscall.Open(fifo, syscall.O_RDWR|syscall.O_NONBLOCK, 0)
	if err != nil {
		log.Fatal(err)
	}
	for n, t := range fresh(before, table()) {
		fmt.Printf("fifo   -> fd %d: %s\n", n, t)
		if n != pipe {
			log.Fatal("fifo descriptor not found")
		}
	}

	before = table()
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		log.Fatal(err)
	}
	sockets := 0
	for n, t := range fresh(before, table()) {
		if strings.HasPrefix(t, "socket:") {
			fmt.Printf("socket -> fd %d: %s\n", n, t)
			sockets++
		}
	}
	if sockets != 1 {
		log.Fatalf("expected one socket descriptor, got %d", sockets)
	}

	// The kernel hands out the lowest unused number.
	syscall.Close(file)
	again, _ := syscall.Open(filepath.Join(dir, "data.txt"), syscall.O_RDONLY, 0)
	fmt.Printf("closed %d, next open returns %d\n", file, again)
	if again != file {
		log.Fatal("expected the lowest free number to be reused")
	}
	syscall.Close(again)

	// A closed number is invalid: EBADF.
	if err := syscall.Close(again); !errors.Is(err, syscall.EBADF) {
		log.Fatalf("expected EBADF, got %v", err)
	}
	syscall.Close(pipe)
	ln.Close()
}
