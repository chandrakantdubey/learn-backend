// Walk one connection through LISTEN, ESTABLISHED, FIN_WAIT2, CLOSE_WAIT and TIME_WAIT
// and read each state from the kernel's table in /proc/net/tcp (Linux only).
package main

import (
	"fmt"
	"io"
	"log"
	"net"
	"os"
	"strconv"
	"strings"
	"time"
)

var names = map[string]string{"01": "ESTABLISHED", "02": "SYN_SENT", "03": "SYN_RECV", "04": "FIN_WAIT1", "05": "FIN_WAIT2",
	"06": "TIME_WAIT", "07": "CLOSE", "08": "CLOSE_WAIT", "09": "LAST_ACK", "0A": "LISTEN", "0B": "CLOSING"}

func port(hostPort string) int {
	p, _ := strconv.ParseInt(hostPort[strings.Index(hostPort, ":")+1:], 16, 32)
	return int(p)
}

// state returns the state of the socket with this local and remote port, or "no socket".
func state(local, remote int) string {
	data, err := os.ReadFile("/proc/net/tcp")
	if err != nil {
		log.Fatal(err)
	}
	for _, line := range strings.Split(string(data), "\n")[1:] {
		cols := strings.Fields(line)
		if len(cols) >= 4 && port(cols[1]) == local && port(cols[2]) == remote {
			return names[cols[3]]
		}
	}
	return "no socket"
}

func expect(local, remote int, want string) {
	if _, err := os.Stat("/proc/net/tcp"); err != nil {
		return
	}
	for i := 0; i < 200 && state(local, remote) != want; i++ {
		time.Sleep(5 * time.Millisecond) // state changes are immediate on loopback, this absorbs scheduling noise
	}
	got := state(local, remote)
	fmt.Printf("  %5d -> %-5d %s\n", local, remote, got)
	if got != want {
		log.Fatalf("expected %s, got %s", want, got)
	}
}

func main() {
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		log.Fatal(err)
	}
	defer ln.Close()
	sport := ln.Addr().(*net.TCPAddr).Port
	fmt.Println("listening")
	expect(sport, 0, "LISTEN")

	client, err := net.Dial("tcp", ln.Addr().String())
	if err != nil {
		log.Fatal(err)
	}
	defer client.Close()
	cport := client.LocalAddr().(*net.TCPAddr).Port
	conn, err := ln.Accept()
	if err != nil {
		log.Fatal(err)
	}
	fmt.Println("connected")
	expect(cport, sport, "ESTABLISHED")
	expect(sport, cport, "ESTABLISHED")

	client.(*net.TCPConn).CloseWrite() // client sends FIN
	if n, err := conn.Read(make([]byte, 10)); n != 0 || err != io.EOF {
		log.Fatalf("expected end of stream, got %d %v", n, err)
	}
	fmt.Println("client sent FIN, server has not closed")
	expect(cport, sport, "FIN_WAIT2")
	expect(sport, cport, "CLOSE_WAIT")

	conn.Close() // server sends FIN
	fmt.Println("server sent FIN")
	expect(cport, sport, "TIME_WAIT") // the side that closed first keeps the state
	expect(sport, cport, "no socket") // the server's socket is gone
	fmt.Println("ok")
}
