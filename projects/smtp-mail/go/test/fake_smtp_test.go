package smtpmail

// A scriptable SMTP server for tests. It is test infrastructure, not part of
// the exercise.

import (
	"bufio"
	"encoding/base64"
	"io"
	"net"
	"regexp"
	"strings"
	"sync"
	"testing"
	"time"
)

type fakeOptions struct {
	greeting    string
	ehlo        []string
	ehloReply   string // overrides the whole EHLO reply, e.g. "502 not implemented"
	credentials *Auth  // AUTH must match these
	mailReply   string
	rcptReplies map[string]string // address -> reply line
	dataReply   string
	finalReply  string
	silent      bool   // never send the greeting
	dropOn      string // close the connection when this command verb arrives
	chunked     bool   // write replies one byte at a time
}

type storedMessage struct {
	from string
	to   []string
	data string // after removing dot-stuffing
	raw  string
}

type fakeSMTP struct {
	port int
	ln   net.Listener
	opts fakeOptions

	mu          sync.Mutex
	commands    []string
	messages    []storedMessage
	connections int
	open        map[net.Conn]bool
	wg          sync.WaitGroup
}

func startFakeSMTP(t *testing.T, o fakeOptions) *fakeSMTP {
	t.Helper()
	if o.greeting == "" {
		o.greeting = "220 fake.local ESMTP ready"
	}
	if o.ehlo == nil {
		o.ehlo = []string{"fake.local at your service", "SIZE 100000", "AUTH PLAIN LOGIN", "8BITMIME"}
	}
	if o.mailReply == "" {
		o.mailReply = "250 OK"
	}
	if o.dataReply == "" {
		o.dataReply = "354 go ahead"
	}
	if o.finalReply == "" {
		o.finalReply = "250 OK queued as ABC123"
	}
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	s := &fakeSMTP{ln: ln, port: ln.Addr().(*net.TCPAddr).Port, opts: o, open: map[net.Conn]bool{}}
	t.Cleanup(s.close)
	s.wg.Add(1)
	go func() {
		defer s.wg.Done()
		for {
			c, err := ln.Accept()
			if err != nil {
				return
			}
			s.mu.Lock()
			s.connections++
			s.open[c] = true
			s.mu.Unlock()
			s.wg.Add(1)
			go func() {
				defer s.wg.Done()
				s.serve(c)
				c.Close()
				s.mu.Lock()
				delete(s.open, c)
				s.mu.Unlock()
			}()
		}
	}()
	return s
}

func (s *fakeSMTP) close() {
	s.ln.Close()
	s.mu.Lock()
	for c := range s.open {
		c.Close()
	}
	s.mu.Unlock()
	s.wg.Wait()
}

func (s *fakeSMTP) snapshotCommands() []string {
	s.mu.Lock()
	defer s.mu.Unlock()
	return append([]string(nil), s.commands...)
}

func (s *fakeSMTP) snapshotMessages() []storedMessage {
	s.mu.Lock()
	defer s.mu.Unlock()
	return append([]storedMessage(nil), s.messages...)
}

func (s *fakeSMTP) counts() (connections, open int) {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.connections, len(s.open)
}

var (
	mailFrom = regexp.MustCompile(`(?i)^MAIL FROM:<([^>]*)>`)
	rcptTo   = regexp.MustCompile(`(?i)^RCPT TO:<([^>]*)>`)
)

func (s *fakeSMTP) serve(c net.Conn) {
	o := s.opts
	write := func(text string) {
		if o.chunked {
			for i := 0; i < len(text); i++ {
				c.Write([]byte{text[i]})
			}
			return
		}
		c.Write([]byte(text))
	}
	reply := func(line string) { write(line + "\r\n") }
	if !o.silent {
		reply(o.greeting)
	}
	r := bufio.NewReader(c)
	var from string
	var rcpts []string
	reset := func() { from, rcpts = "", nil }

	for {
		c.SetReadDeadline(time.Now().Add(10 * time.Second))
		line, err := r.ReadString('\n')
		if err != nil {
			return
		}
		line = strings.TrimRight(line, "\r\n")
		s.mu.Lock()
		s.commands = append(s.commands, line)
		s.mu.Unlock()
		verb := strings.ToUpper(regexp.MustCompile(`[ :]`).Split(line, 2)[0])
		if o.dropOn != "" && verb == o.dropOn {
			return
		}
		switch verb {
		case "EHLO":
			if o.ehloReply != "" {
				reply(o.ehloReply)
				continue
			}
			for i, text := range o.ehlo {
				sep := "-"
				if i == len(o.ehlo)-1 {
					sep = " "
				}
				reply("250" + sep + text)
			}
		case "HELO":
			reply("250 fake.local")
		case "AUTH":
			f := strings.Split(line, " ")
			if len(f) < 3 || f[1] != "PLAIN" {
				reply("504 unsupported mechanism")
				continue
			}
			raw, _ := base64.StdEncoding.DecodeString(f[2])
			p := strings.Split(string(raw), "\x00")
			if o.credentials != nil && (len(p) != 3 || p[1] != o.credentials.User || p[2] != o.credentials.Pass) {
				reply("535 5.7.8 Authentication credentials invalid")
				continue
			}
			reply("235 2.7.0 Authentication successful")
		case "MAIL":
			m := mailFrom.FindStringSubmatch(line)
			if m == nil {
				reply("501 syntax error")
				continue
			}
			if strings.HasPrefix(o.mailReply, "250") {
				from = m[1]
			}
			reply(o.mailReply)
		case "RCPT":
			m := rcptTo.FindStringSubmatch(line)
			if m == nil {
				reply("501 syntax error")
				continue
			}
			if from == "" {
				reply("503 need MAIL first")
				continue
			}
			rep, ok := o.rcptReplies[m[1]]
			if !ok {
				rep = "250 OK"
			}
			if strings.HasPrefix(rep, "250") || strings.HasPrefix(rep, "251") {
				rcpts = append(rcpts, m[1])
			}
			reply(rep)
		case "DATA":
			if from == "" || len(rcpts) == 0 {
				reply("503 need RCPT first")
				continue
			}
			reply(o.dataReply)
			if !strings.HasPrefix(o.dataReply, "354") {
				continue
			}
			var raw, data strings.Builder
			for {
				l, err := r.ReadString('\n')
				if err != nil {
					return
				}
				l = strings.TrimRight(l, "\r\n")
				if l == "." {
					break
				}
				raw.WriteString(l + "\r\n")
				if strings.HasPrefix(l, "..") {
					l = l[1:] // remove the stuffed dot
				}
				data.WriteString(l + "\r\n")
			}
			s.mu.Lock()
			s.messages = append(s.messages, storedMessage{from: from, to: append([]string(nil), rcpts...), data: data.String(), raw: raw.String()})
			s.mu.Unlock()
			reset()
			reply(o.finalReply)
		case "RSET":
			reset()
			reply("250 OK")
		case "NOOP":
			reply("250 OK")
		case "QUIT":
			reply("221 bye")
			if tc, ok := c.(*net.TCPConn); ok {
				tc.CloseWrite()
			}
			io.Copy(io.Discard, r)
			return
		default:
			reply("500 command not recognized")
		}
	}
}

// until polls cond for up to two seconds.
func until(t *testing.T, what string, cond func() bool) {
	t.Helper()
	deadline := time.Now().Add(2 * time.Second)
	for !cond() {
		if time.Now().After(deadline) {
			t.Fatalf("timed out waiting for %s", what)
		}
		time.Sleep(5 * time.Millisecond)
	}
}
