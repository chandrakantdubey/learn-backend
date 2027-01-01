// Half-close: the client shuts down its write side (sends FIN) and keeps reading.
// The server cannot know the request is complete until it sees end of stream,
// so the reply can only be sent after the FIN.
package main

import (
	"fmt"
	"io"
	"log"
	"net"
	"strings"
)

func main() {
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		log.Fatal(err)
	}
	defer ln.Close()

	sawCh := make(chan string, 1)
	go func() {
		conn, err := ln.Accept()
		if err != nil {
			log.Fatal(err)
		}
		defer conn.Close()
		data, err := io.ReadAll(conn) // returns at the peer's FIN
		if err != nil {
			log.Fatal(err)
		}
		sawCh <- string(data)
		fmt.Fprintf(conn, "%d words, %d bytes\n", len(strings.Fields(string(data))), len(data)) // our direction is still open
	}()

	client, err := net.Dial("tcp", ln.Addr().String())
	if err != nil {
		log.Fatal(err)
	}
	defer client.Close()
	fmt.Fprint(client, "alpha beta\n")
	fmt.Fprint(client, "gamma")
	client.(*net.TCPConn).CloseWrite() // FIN: "I have nothing more to send"

	reply, err := io.ReadAll(client) // read until the server closes too
	if err != nil {
		log.Fatal(err)
	}
	saw := <-sawCh
	fmt.Printf("server received: %q\nclient received: %q\n", saw, reply)
	if saw != "alpha beta\ngamma" || string(reply) != "3 words, 16 bytes\n" {
		log.Fatal("unexpected exchange")
	}
	fmt.Println("ok")
}
