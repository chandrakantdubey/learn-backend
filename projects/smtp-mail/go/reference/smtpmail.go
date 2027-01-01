// Package smtpmail builds MIME messages, delivers them over a raw SMTP
// conversation and retries failed deliveries. Do not use net/smtp or
// mime/multipart: writing the bytes is the exercise.
package smtpmail

import (
	"bufio"
	"crypto/rand"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"net"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"
	"unicode/utf8"
)

// Category classifies a MailError.
type Category string

const (
	Temporary Category = "temporary" // 4xx reply: try again later
	Permanent Category = "permanent" // 5xx reply: do not retry
	Network   Category = "network"   // connect, read, write, timeout, unexpected close
	Protocol  Category = "protocol"  // the server sent something that is not a reply
	Invalid   Category = "invalid"   // bad input, detected before any connection
)

// MailError is the only error type this package returns.
type MailError struct {
	Category Category
	Message  string
	Code     int // SMTP reply code, or 0 when there is none
}

func (e *MailError) Error() string { return e.Message }

// Retryable reports whether trying again later can succeed.
func (e *MailError) Retryable() bool { return e.Category == Temporary || e.Category == Network }

func mailErr(c Category, code int, format string, args ...any) *MailError {
	return &MailError{Category: c, Code: code, Message: fmt.Sprintf(format, args...)}
}

func invalid(format string, args ...any) *MailError { return mailErr(Invalid, 0, format, args...) }

// Address is a mailbox with an optional display name.
type Address struct {
	Name    string
	Address string
}

// Attachment is a file attached to a message. An empty ContentType means
// application/octet-stream.
type Attachment struct {
	Filename    string
	Content     []byte
	ContentType string
}

// Auth holds AUTH PLAIN credentials.
type Auth struct{ User, Pass string }

// Rejection is a recipient the server refused, or a recipient that could not
// be delivered. Code is 0 when no SMTP code applies.
type Rejection struct {
	Address string
	Code    int
	Message string
}

// SendResult is what SendMail returns on success.
type SendResult struct {
	Accepted []string
	Rejected []Rejection
	Response string // the final reply to the end of DATA, for example "250 OK queued"
}

// BuildOptions describes a message for BuildMessage. Text and HTML are
// pointers so that an empty body ("") can be told apart from a missing one.
// A zero Date means time.Now(); an empty MessageID means "generate one".
type BuildOptions struct {
	From        Address
	To          []Address
	Cc          []Address
	Subject     string
	Text        *string
	HTML        *string
	Attachments []Attachment
	Date        time.Time
	MessageID   string
}

// Ptr returns a pointer to s, for BuildOptions.Text and BuildOptions.HTML.
func Ptr(s string) *string { return &s }

// SendOptions describes one SMTP delivery. From and To are bare envelope
// addresses. An empty HeloName means "localhost", a zero Timeout means 5s.
type SendOptions struct {
	Host     string
	Port     int
	From     string
	To       []string
	Message  string
	Auth     *Auth
	HeloName string
	Timeout  time.Duration // per awaited reply
}

// Job is one message for the queue.
type Job struct {
	From    string
	To      []string
	Message string
}

// DeliveryResult is the outcome of MailQueue.Deliver. Status is "sent",
// "partial" or "failed". Delivered and Failed are never nil.
type DeliveryResult struct {
	Status    string
	Attempts  int
	Delivered []string
	Failed    []Rejection
}

// Stats counts finished deliveries by status.
type Stats struct{ Sent, Partial, Failed int }

// QueueOptions configures NewMailQueue. Zero values mean: MaxAttempts 5,
// Backoff 1s * 2^(attempt-1), Sleep time.Sleep.
type QueueOptions struct {
	Send        func(Job) (SendResult, error)
	MaxAttempts int
	Backoff     func(attempt int) time.Duration
	Sleep       func(time.Duration)
}

// MailQueue retries deliveries. It is safe for concurrent use.
type MailQueue struct {
	send        func(Job) (SendResult, error)
	maxAttempts int
	backoff     func(int) time.Duration
	sleep       func(time.Duration)

	mu    sync.Mutex
	stats Stats
}

// NewMailQueue applies the defaults described on QueueOptions.
func NewMailQueue(o QueueOptions) *MailQueue {
	q := &MailQueue{send: o.Send, maxAttempts: o.MaxAttempts, backoff: o.Backoff, sleep: o.Sleep}
	if q.maxAttempts <= 0 {
		q.maxAttempts = 5
	}
	if q.backoff == nil {
		q.backoff = func(attempt int) time.Duration { return time.Second << (attempt - 1) }
	}
	if q.sleep == nil {
		q.sleep = time.Sleep
	}
	return q
}

// FormatDate renders t in UTC as an RFC 5322 date: Tue, 14 Nov 2023 22:13:20 +0000.
func FormatDate(t time.Time) string {
	return t.UTC().Format("Mon, 02 Jan 2006 15:04:05 +0000")
}

func hasLineBreak(s string) bool { return strings.ContainsAny(s, "\r\n") }

func isASCII(s string) bool {
	for i := 0; i < len(s); i++ {
		if s[i] < 0x20 || s[i] > 0x7e {
			return false
		}
	}
	return true
}

func randomHex(n int) string {
	b := make([]byte, n)
	if _, err := rand.Read(b); err != nil {
		panic(err)
	}
	return hex.EncodeToString(b)
}

// EncodeHeader returns ASCII text unchanged. Other text becomes RFC 2047
// words joined with "\r\n ", each word at most 75 characters. A CR or LF is
// an Invalid error.
func EncodeHeader(value string) (string, error) {
	if hasLineBreak(value) {
		return "", invalid("header value contains a line break")
	}
	if isASCII(value) {
		return value, nil
	}
	var words []string
	var chunk []byte
	flush := func() {
		if len(chunk) > 0 {
			words = append(words, "=?UTF-8?B?"+base64.StdEncoding.EncodeToString(chunk)+"?=")
		}
		chunk = chunk[:0]
	}
	// 45 bytes encode to 60 base64 characters; with the 12 characters of
	// "=?UTF-8?B?" and "?=" that is 72, under the limit of 75.
	for _, r := range value {
		var buf [utf8.UTFMax]byte
		n := utf8.EncodeRune(buf[:], r)
		if len(chunk)+n > 45 {
			flush()
		}
		chunk = append(chunk, buf[:n]...)
	}
	flush()
	return strings.Join(words, "\r\n "), nil
}

var addressPattern = regexp.MustCompile(`^[^\s<>@"\\,;:()\[\]]+@[^\s<>@"\\,;:()\[\]]+$`)
var plainName = regexp.MustCompile(`^[A-Za-z0-9 ]+$`)

func checkAddress(address string) error {
	if !addressPattern.MatchString(address) || !isASCII(address) {
		return invalid("invalid address: %q", address)
	}
	return nil
}

// FormatAddress returns `Name <address>` or just the address. It validates
// the address and returns an Invalid *MailError for anything unsafe.
func FormatAddress(a Address) (string, error) {
	if err := checkAddress(a.Address); err != nil {
		return "", err
	}
	name := a.Name
	if name == "" {
		return a.Address, nil
	}
	if hasLineBreak(name) {
		return "", invalid("name contains a line break")
	}
	if !isASCII(name) {
		enc, err := EncodeHeader(name)
		if err != nil {
			return "", err
		}
		return enc + " <" + a.Address + ">", nil
	}
	if plainName.MatchString(name) {
		return name + " <" + a.Address + ">", nil
	}
	escaped := strings.NewReplacer(`"`, `\"`, `\`, `\\`).Replace(name)
	return `"` + escaped + `" <` + a.Address + ">", nil
}

func formatList(list []Address) (string, error) {
	parts := make([]string, len(list))
	for i, a := range list {
		s, err := FormatAddress(a)
		if err != nil {
			return "", err
		}
		parts[i] = s
	}
	return strings.Join(parts, ",\r\n "), nil
}

func wrap76(data []byte) string {
	enc := base64.StdEncoding.EncodeToString(data)
	var lines []string
	for len(enc) > 76 {
		lines = append(lines, enc[:76])
		enc = enc[76:]
	}
	if enc != "" {
		lines = append(lines, enc)
	}
	return strings.Join(lines, "\r\n")
}

func part(contentType string, body []byte, extra ...string) string {
	lines := []string{"Content-Type: " + contentType, "Content-Transfer-Encoding: base64"}
	lines = append(lines, extra...)
	lines = append(lines, "", wrap76(body))
	return strings.Join(lines, "\r\n")
}

// multipart joins parts with a fresh boundary. Base64 text never contains
// "--", and the boundary is random, so it cannot occur inside a part.
func multipart(kind string, parts []string) (contentType, body string) {
	boundary := "=_b_" + randomHex(12)
	var sb strings.Builder
	for i, p := range parts {
		if i > 0 {
			sb.WriteString("\r\n")
		}
		sb.WriteString("--" + boundary + "\r\n" + p)
	}
	sb.WriteString("\r\n--" + boundary + "--")
	return fmt.Sprintf("multipart/%s; boundary=%q", kind, boundary), sb.String()
}

// percentEncode matches JavaScript's encodeURIComponent.
func percentEncode(s string) string {
	const keep = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_.!~*'()"
	var sb strings.Builder
	for i := 0; i < len(s); i++ {
		if strings.IndexByte(keep, s[i]) >= 0 {
			sb.WriteByte(s[i])
		} else {
			fmt.Fprintf(&sb, "%%%02X", s[i])
		}
	}
	return sb.String()
}

func attachmentPart(a Attachment) (string, error) {
	name := a.Filename
	if name == "" || strings.ContainsAny(name, "\r\n\"/\\") {
		return "", invalid("invalid attachment filename %q", name)
	}
	ctype := a.ContentType
	if ctype == "" {
		ctype = "application/octet-stream"
	}
	if hasLineBreak(ctype) {
		return "", invalid("invalid content type")
	}
	fallback := strings.Map(func(r rune) rune {
		if r < 0x20 || r > 0x7e {
			return '_'
		}
		return r
	}, name)
	disposition := fmt.Sprintf(`Content-Disposition: attachment; filename="%s"`, fallback)
	if !isASCII(name) {
		disposition += "; filename*=UTF-8''" + percentEncode(name)
	}
	return part(fmt.Sprintf(`%s; name="%s"`, ctype, fallback), a.Content, disposition), nil
}

var messageIDPattern = regexp.MustCompile(`^<[^<>\s@]+@[^<>\s@]+>$`)

// BuildMessage returns the complete message with CRLF line endings.
func BuildMessage(o BuildOptions) (string, error) {
	if len(o.To) == 0 {
		return "", invalid("at least one recipient is required")
	}
	if o.Text == nil && o.HTML == nil {
		return "", invalid("text or html is required")
	}
	from, err := FormatAddress(o.From)
	if err != nil {
		return "", err
	}
	if o.MessageID != "" && !messageIDPattern.MatchString(o.MessageID) {
		return "", invalid("invalid message id")
	}
	id := o.MessageID
	if id == "" {
		id = "<" + randomHex(12) + "@" + strings.Split(o.From.Address, "@")[1] + ">"
	}

	// tail is everything after the header block: either a single part, or a
	// Content-Type header, a blank line and a multipart body.
	var single, ctype, body string
	switch {
	case o.Text != nil && o.HTML != nil:
		ctype, body = multipart("alternative", []string{
			part("text/plain; charset=utf-8", []byte(*o.Text)),
			part("text/html; charset=utf-8", []byte(*o.HTML)),
		})
	case o.Text != nil:
		single = part("text/plain; charset=utf-8", []byte(*o.Text))
	default:
		single = part("text/html; charset=utf-8", []byte(*o.HTML))
	}
	if len(o.Attachments) > 0 {
		inner := single
		if inner == "" {
			inner = "Content-Type: " + ctype + "\r\n\r\n" + body
		}
		parts := []string{inner}
		for _, a := range o.Attachments {
			p, err := attachmentPart(a)
			if err != nil {
				return "", err
			}
			parts = append(parts, p)
		}
		ctype, body = multipart("mixed", parts)
		single = ""
	}

	to, err := formatList(o.To)
	if err != nil {
		return "", err
	}
	headers := []string{"From: " + from, "To: " + to}
	if len(o.Cc) > 0 {
		cc, err := formatList(o.Cc)
		if err != nil {
			return "", err
		}
		headers = append(headers, "Cc: "+cc)
	}
	subject, err := EncodeHeader(o.Subject)
	if err != nil {
		return "", err
	}
	date := o.Date
	if date.IsZero() {
		date = time.Now()
	}
	headers = append(headers, "Subject: "+subject, "Date: "+FormatDate(date), "Message-ID: "+id, "MIME-Version: 1.0")
	tail := single
	if tail == "" {
		tail = "Content-Type: " + ctype + "\r\n\r\n" + body
	}
	return strings.Join(headers, "\r\n") + "\r\n" + tail + "\r\n", nil
}

var lineBreaks = strings.NewReplacer("\r\n", "\r\n", "\r", "\r\n", "\n", "\r\n")

// DotStuff normalizes line endings to CRLF, doubles a leading "." on every
// line and makes sure the result ends with CRLF.
func DotStuff(message string) string {
	s := lineBreaks.Replace(message)
	s = strings.ReplaceAll(s, "\r\n.", "\r\n..")
	if strings.HasPrefix(s, ".") {
		s = "." + s
	}
	if !strings.HasSuffix(s, "\r\n") {
		s += "\r\n"
	}
	return s
}

// ------------------------------------------------------------------ SMTP client

func categoryFor(code int) Category {
	switch {
	case code >= 400 && code < 500:
		return Temporary
	case code >= 500:
		return Permanent
	}
	return Protocol
}

type reply struct {
	code  int
	lines []string
}

func (r reply) text() string { return strings.Join(r.lines, "\n") }

func fail(r reply, what string) *MailError {
	return mailErr(categoryFor(r.code), r.code, "%s: %d %s", what, r.code, r.text())
}

type session struct {
	conn    net.Conn
	r       *bufio.Reader
	timeout time.Duration
}

var replyLine = regexp.MustCompile(`^(\d{3})([ -])(.*)$`)

func (s *session) send(line string) error {
	_ = s.conn.SetWriteDeadline(time.Now().Add(s.timeout))
	if _, err := io.WriteString(s.conn, line); err != nil {
		return mailErr(Network, 0, "socket error: %v", err)
	}
	return nil
}

// readReply reads one complete, possibly multi-line, reply.
func (s *session) readReply() (reply, error) {
	_ = s.conn.SetReadDeadline(time.Now().Add(s.timeout))
	var rep reply
	for {
		line, err := s.r.ReadString('\n')
		if err != nil {
			var ne net.Error
			switch {
			case errors.As(err, &ne) && ne.Timeout():
				return rep, mailErr(Network, 0, "timed out waiting for the server")
			case errors.Is(err, io.EOF):
				return rep, mailErr(Network, 0, "connection closed unexpectedly")
			}
			return rep, mailErr(Network, 0, "socket error: %v", err)
		}
		line = strings.TrimSuffix(strings.TrimSuffix(line, "\n"), "\r")
		m := replyLine.FindStringSubmatch(line)
		if m == nil {
			return rep, mailErr(Protocol, 0, "malformed reply: %q", line)
		}
		code, _ := strconv.Atoi(m[1])
		if len(rep.lines) == 0 {
			rep.code = code
		}
		rep.lines = append(rep.lines, m[3])
		if m[2] == " " {
			return rep, nil
		}
	}
}

func (s *session) command(line string, ok []int, what string) (reply, error) {
	if err := s.send(line + "\r\n"); err != nil {
		return reply{}, err
	}
	rep, err := s.readReply()
	if err != nil {
		return rep, err
	}
	for _, c := range ok {
		if rep.code == c {
			return rep, nil
		}
	}
	return rep, fail(rep, what)
}

var (
	sizePattern = regexp.MustCompile(`^SIZE (\d+)`)
	authPattern = regexp.MustCompile(`^AUTH\b.*\bPLAIN\b`)
)

// SendMail delivers one message over SMTP and always tries to send QUIT and
// close the connection.
func SendMail(o SendOptions) (SendResult, error) {
	if err := checkAddress(o.From); err != nil {
		return SendResult{}, err
	}
	for _, a := range o.To {
		if err := checkAddress(a); err != nil {
			return SendResult{}, err
		}
	}
	if len(o.To) == 0 {
		return SendResult{}, invalid("at least one recipient is required")
	}
	helo := o.HeloName
	if helo == "" {
		helo = "localhost"
	}
	timeout := o.Timeout
	if timeout <= 0 {
		timeout = 5 * time.Second
	}

	conn, err := net.DialTimeout("tcp", net.JoinHostPort(o.Host, strconv.Itoa(o.Port)), timeout)
	if err != nil {
		return SendResult{}, mailErr(Network, 0, "connect failed: %v", err)
	}
	s := &session{conn: conn, r: bufio.NewReader(conn), timeout: timeout}
	defer s.quit()

	res, err := s.deliver(o, helo)
	if err != nil {
		var me *MailError
		if !errors.As(err, &me) {
			err = mailErr(Network, 0, "%v", err)
		}
		return SendResult{}, err
	}
	return res, nil
}

// quit says goodbye, half-closes, gives the server a moment to hang up and
// closes the socket. Closing with unread data would send a reset that can
// discard the QUIT before the server reads it.
func (s *session) quit() {
	_ = s.conn.SetWriteDeadline(time.Now().Add(200 * time.Millisecond))
	if _, err := io.WriteString(s.conn, "QUIT\r\n"); err == nil {
		if tc, ok := s.conn.(*net.TCPConn); ok {
			_ = tc.CloseWrite()
		}
		_ = s.conn.SetReadDeadline(time.Now().Add(200 * time.Millisecond))
		_, _ = io.Copy(io.Discard, s.r)
	}
	_ = s.conn.Close()
}

func (s *session) deliver(o SendOptions, helo string) (SendResult, error) {
	greeting, err := s.readReply()
	if err != nil {
		return SendResult{}, err
	}
	if greeting.code != 220 {
		return SendResult{}, fail(greeting, "greeting")
	}

	if err := s.send("EHLO " + helo + "\r\n"); err != nil {
		return SendResult{}, err
	}
	ehlo, err := s.readReply()
	if err != nil {
		return SendResult{}, err
	}
	if ehlo.code >= 500 {
		if err := s.send("HELO " + helo + "\r\n"); err != nil {
			return SendResult{}, err
		}
		if ehlo, err = s.readReply(); err != nil {
			return SendResult{}, err
		}
	}
	if ehlo.code != 250 {
		return SendResult{}, fail(ehlo, "EHLO")
	}
	hasAuth := false
	sizeLimit := -1
	for _, l := range ehlo.lines[1:] {
		l = strings.ToUpper(l)
		if m := sizePattern.FindStringSubmatch(l); m != nil && sizeLimit < 0 {
			sizeLimit, _ = strconv.Atoi(m[1])
		}
		if authPattern.MatchString(l) {
			hasAuth = true
		}
	}

	if o.Auth != nil {
		if !hasAuth {
			return SendResult{}, mailErr(Permanent, 0, "server does not offer AUTH PLAIN")
		}
		token := base64.StdEncoding.EncodeToString([]byte("\x00" + o.Auth.User + "\x00" + o.Auth.Pass))
		if _, err := s.command("AUTH PLAIN "+token, []int{235}, "AUTH"); err != nil {
			return SendResult{}, err
		}
	}
	if sizeLimit >= 0 && len(o.Message) > sizeLimit {
		return SendResult{}, mailErr(Permanent, 552, "message exceeds the server size limit of %d bytes", sizeLimit)
	}

	if _, err := s.command("MAIL FROM:<"+o.From+">", []int{250}, "MAIL FROM"); err != nil {
		return SendResult{}, err
	}
	res := SendResult{Accepted: []string{}, Rejected: []Rejection{}}
	var first *reply
	for _, addr := range o.To {
		if err := s.send("RCPT TO:<" + addr + ">\r\n"); err != nil {
			return SendResult{}, err
		}
		rep, err := s.readReply()
		if err != nil {
			return SendResult{}, err
		}
		if rep.code == 250 || rep.code == 251 {
			res.Accepted = append(res.Accepted, addr)
			continue
		}
		res.Rejected = append(res.Rejected, Rejection{Address: addr, Code: rep.code, Message: rep.text()})
		if first == nil {
			r := rep
			first = &r
		}
	}
	if len(res.Accepted) == 0 {
		return SendResult{}, fail(*first, "RCPT TO")
	}

	if _, err := s.command("DATA", []int{354}, "DATA"); err != nil {
		return SendResult{}, err
	}
	if err := s.send(DotStuff(o.Message) + ".\r\n"); err != nil {
		return SendResult{}, err
	}
	final, err := s.readReply()
	if err != nil {
		return SendResult{}, err
	}
	if final.code != 250 {
		return SendResult{}, fail(final, "message")
	}
	res.Response = fmt.Sprintf("%d %s", final.code, final.text())
	return res, nil
}

// ------------------------------------------------------------------ queue

// Deliver sends the job, retrying temporary failures. It never returns an
// error: delivery problems are reported in the result.
func (q *MailQueue) Deliver(job Job) DeliveryResult {
	todo := append([]string{}, job.To...)
	delivered := []string{}
	failed := []Rejection{}
	attempts := 0
	for len(todo) > 0 && attempts < q.maxAttempts {
		attempts++
		var again []Rejection
		res, err := q.send(Job{From: job.From, To: todo, Message: job.Message})
		if err == nil {
			delivered = append(delivered, res.Accepted...)
			for _, r := range res.Rejected {
				if r.Code >= 400 && r.Code < 500 {
					again = append(again, r)
				} else {
					failed = append(failed, r)
				}
			}
		} else {
			var me *MailError
			code := 0
			retryable := false
			if errors.As(err, &me) {
				code, retryable = me.Code, me.Retryable()
			}
			for _, addr := range todo {
				r := Rejection{Address: addr, Code: code, Message: err.Error()}
				if retryable {
					again = append(again, r)
				} else {
					failed = append(failed, r)
				}
			}
		}
		todo = todo[:0:0]
		for _, r := range again {
			todo = append(todo, r.Address)
		}
		if len(todo) > 0 && attempts >= q.maxAttempts {
			failed = append(failed, again...)
		}
		if len(todo) > 0 && attempts < q.maxAttempts {
			q.sleep(q.backoff(attempts))
		}
	}

	status := "partial"
	switch {
	case len(failed) == 0:
		status = "sent"
	case len(delivered) == 0:
		status = "failed"
	}
	q.mu.Lock()
	switch status {
	case "sent":
		q.stats.Sent++
	case "partial":
		q.stats.Partial++
	default:
		q.stats.Failed++
	}
	q.mu.Unlock()
	return DeliveryResult{Status: status, Attempts: attempts, Delivered: delivered, Failed: failed}
}

// Stats returns a snapshot of the counters.
func (q *MailQueue) Stats() Stats {
	q.mu.Lock()
	defer q.mu.Unlock()
	return q.stats
}
