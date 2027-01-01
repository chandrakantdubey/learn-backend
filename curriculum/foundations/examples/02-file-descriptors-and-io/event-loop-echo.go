// 300 concurrent connections, one goroutine each. The goroutines look like blocking code, but the Go runtime
// parks them and waits for all sockets in one epoll_wait (the "netpoller"), so few threads are needed.
package main

import (
	"fmt"
	"io"
	"log"
	"net"
	"sync"
	"sync/atomic"
	"time"
)

func main() {
	const clients = 300
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		log.Fatal(err)
	}
	defer ln.Close()

	var accepted atomic.Int64
	go func() {
		for {
			conn, err := ln.Accept()
			if err != nil {
				return
			}
			accepted.Add(1)
			go func() {
				defer conn.Close()
				io.Copy(conn, conn) // echo until the client closes its write side
			}()
		}
	}()

	replies := make([]string, clients)
	var wg sync.WaitGroup
	t0 := time.Now()
	for i := 0; i < clients; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			c, err := net.Dial("tcp", ln.Addr().String())
			if err != nil {
				log.Print(err)
				return
			}
			defer c.Close()
			fmt.Fprintf(c, "client-%d", i)
			c.(*net.TCPConn).CloseWrite()
			b, _ := io.ReadAll(c)
			replies[i] = string(b)
		}()
	}
	wg.Wait()
	fmt.Printf("%d echoes in %d ms, %d connections accepted\n", clients, time.Since(t0).Milliseconds(), accepted.Load())
	for i, r := range replies {
		if r != fmt.Sprintf("client-%d", i) {
			log.Fatalf("reply %d = %q", i, r)
		}
	}
	if accepted.Load() != clients {
		log.Fatalf("accepted %d", accepted.Load())
	}
}
