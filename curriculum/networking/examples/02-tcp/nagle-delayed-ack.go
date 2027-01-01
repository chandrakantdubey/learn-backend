// Write-write-read with small writes, Nagle's algorithm on and off (TCP_NODELAY).
// The client sends a 5-byte header and a 5-byte body with two writes, then waits for a reply.
// With Nagle on, the second write waits for the ACK of the first, and the server delays that ACK.
// Whether the stall shows depends on the kernel, so the example asserts the option and the data and prints the timings.
// Go sets TCP_NODELAY on every new TCP connection, so the "off" case turns it off explicitly.
package main

import (
	"fmt"
	"io"
	"log"
	"net"
	"syscall"
	"time"
)

const rounds = 5

// noDelay reads TCP_NODELAY back from the kernel (Unix only).
func noDelay(c *net.TCPConn) bool {
	raw, err := c.SyscallConn()
	if err != nil {
		log.Fatal(err)
	}
	var v int
	raw.Control(func(fd uintptr) {
		v, err = syscall.GetsockoptInt(int(fd), syscall.IPPROTO_TCP, syscall.TCP_NODELAY)
	})
	if err != nil {
		log.Fatal(err)
	}
	return v != 0
}

func measure(nodelay bool) []float64 {
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		log.Fatal(err)
	}
	defer ln.Close()
	go func() {
		conn, err := ln.Accept()
		if err != nil {
			return
		}
		defer conn.Close()
		buf := make([]byte, 10)
		for {
			if _, err := io.ReadFull(conn, buf); err != nil {
				return
			}
			conn.Write([]byte("ok"))
		}
	}()
	c, err := net.Dial("tcp", ln.Addr().String())
	if err != nil {
		log.Fatal(err)
	}
	defer c.Close()
	client := c.(*net.TCPConn)
	if !noDelay(client) {
		log.Fatal("Go should enable TCP_NODELAY by default")
	}
	client.SetNoDelay(nodelay)
	if noDelay(client) != nodelay {
		log.Fatal("TCP_NODELAY was not applied")
	}
	var times []float64
	reply := make([]byte, 2)
	for i := 0; i < rounds; i++ {
		start := time.Now()
		client.Write([]byte("hdr-1"))
		client.Write([]byte("body1"))
		if _, err := io.ReadFull(client, reply); err != nil || string(reply) != "ok" {
			log.Fatal("bad reply: ", err)
		}
		times = append(times, float64(time.Since(start).Microseconds())/1000)
	}
	return times
}

func main() {
	for _, nodelay := range []bool{false, true} {
		label := "off"
		if nodelay {
			label = "on "
		}
		fmt.Printf("TCP_NODELAY %s:", label)
		for _, t := range measure(nodelay) {
			fmt.Printf(" %6.2f", t)
		}
		fmt.Println(" ms per round trip")
	}
	fmt.Println("ok")
}
