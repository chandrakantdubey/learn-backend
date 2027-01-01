// Three ways for a server to end a connection, and what the client sees:
//
//	fin     close after reading everything: FIN, the client reads end of stream
//	linger0 close with SO_LINGER {on, 0 s}: RST, the client gets ECONNRESET
//	unread  close while received data is unread: the kernel sends RST
package main

import (
	"errors"
	"fmt"
	"io"
	"log"
	"net"
	"syscall"
	"time"
)

func scenario(kind string) string {
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		log.Fatal(err)
	}
	defer ln.Close()
	done := make(chan struct{})
	go func() {
		defer close(done)
		conn, err := ln.Accept()
		if err != nil {
			log.Fatal(err)
		}
		if kind == "unread" {
			time.Sleep(50 * time.Millisecond) // the client's bytes are in our receive buffer, and we never read them
		} else {
			buf := make([]byte, 5)
			if _, err := io.ReadFull(conn, buf); err != nil || string(buf) != "hello" {
				log.Fatal("server read failed: ", err)
			}
		}
		if kind == "linger0" {
			conn.(*net.TCPConn).SetLinger(0) // discard unsent data and reset on close
		}
		conn.Close()
	}()
	client, err := net.Dial("tcp", ln.Addr().String())
	if err != nil {
		log.Fatal(err)
	}
	defer client.Close()
	client.Write([]byte("hello"))
	_, err = client.Read(make([]byte, 100))
	<-done
	switch {
	case err == io.EOF:
		return "EOF"
	case errors.Is(err, syscall.ECONNRESET):
		return "ECONNRESET"
	default:
		return fmt.Sprint("other: ", err)
	}
}

func main() {
	results := map[string]string{}
	for _, kind := range []string{"fin", "linger0", "unread"} {
		results[kind] = scenario(kind)
		fmt.Printf("%-8s -> client read: %s\n", kind, results[kind])
	}
	if results["fin"] != "EOF" || results["linger0"] != "ECONNRESET" || results["unread"] != "ECONNRESET" {
		log.Fatalf("unexpected results: %v", results)
	}
	fmt.Println("ok")
}
