package smtpmail

import (
	"bytes"
	"encoding/base64"
	"errors"
	"fmt"
	"net"
	"reflect"
	"regexp"
	"strings"
	"sync"
	"testing"
	"time"
)

// ---- independent MIME reader used by the tests ------------------------------------------

type mimePart struct {
	headers map[string]string
	parts   []*mimePart
	body    []byte
}

var (
	foldedLine  = regexp.MustCompile(`\r\n[ \t]+`)
	bareLF      = regexp.MustCompile(`(^|[^\r])\n`)
	boundaryRe  = regexp.MustCompile(`boundary="([^"]+)"`)
	wordGap     = regexp.MustCompile(`(\?=)\s+(=\?)`)
	encodedWord = regexp.MustCompile(`=\?UTF-8\?B\?([^?]*)\?=`)
)

func parseHeaders(block string) map[string]string {
	headers := map[string]string{}
	for _, line := range strings.Split(foldedLine.ReplaceAllString(block, " "), "\r\n") {
		i := strings.Index(line, ":")
		headers[strings.ToLower(line[:i])] = strings.TrimSpace(line[i+1:])
	}
	return headers
}

func parseMime(t *testing.T, raw string) *mimePart {
	t.Helper()
	if bareLF.MatchString(raw) {
		t.Fatalf("every line ending must be CRLF: %q", raw)
	}
	split := strings.Index(raw, "\r\n\r\n")
	if split < 0 {
		t.Fatalf("no blank line between headers and body: %q", raw)
	}
	m := &mimePart{headers: parseHeaders(raw[:split])}
	body := raw[split+4:]
	if b := boundaryRe.FindStringSubmatch(m.headers["content-type"]); b != nil {
		chunks := strings.Split(body, "--"+b[1])
		if strings.TrimSpace(chunks[len(chunks)-1]) != "--" {
			t.Fatalf("missing closing boundary: %q", chunks[len(chunks)-1])
		}
		for _, c := range chunks[1 : len(chunks)-1] {
			c = strings.TrimSuffix(strings.TrimPrefix(c, "\r\n"), "\r\n")
			m.parts = append(m.parts, parseMime(t, c))
		}
		return m
	}
	if m.headers["content-transfer-encoding"] == "base64" {
		for _, line := range strings.Split(body, "\r\n") {
			if len(line) > 76 {
				t.Fatalf("base64 lines are at most 76 characters, got %d", len(line))
			}
		}
		dec, err := base64.StdEncoding.DecodeString(strings.ReplaceAll(body, "\r\n", ""))
		if err != nil {
			t.Fatalf("invalid base64 body: %v", err)
		}
		m.body = dec
	} else {
		m.body = []byte(body)
	}
	return m
}

func decodeWords(s string) string {
	s = wordGap.ReplaceAllString(s, "$1$2")
	return encodedWord.ReplaceAllStringFunc(s, func(w string) string {
		b, _ := base64.StdEncoding.DecodeString(encodedWord.FindStringSubmatch(w)[1])
		return string(b)
	})
}

func addr(address string) Address { return Address{Address: address} }

func addrs(list ...string) []Address {
	out := make([]Address, len(list))
	for i, a := range list {
		out[i] = addr(a)
	}
	return out
}

var baseDate = time.Date(2023, 11, 14, 22, 13, 20, 0, time.UTC)

func base() BuildOptions {
	return BuildOptions{From: addr("alice@example.org"), To: addrs("bob@example.com"), Subject: "Hello", MessageID: "<fixed@example.org>", Date: baseDate}
}

func mustBuild(t *testing.T, o BuildOptions) string {
	t.Helper()
	raw, err := BuildMessage(o)
	if err != nil {
		t.Fatalf("BuildMessage: %v", err)
	}
	return raw
}

func hasCategory(err error, c Category) bool {
	var me *MailError
	return errors.As(err, &me) && me.Category == c
}

func wantCategory(t *testing.T, err error, c Category, code int) *MailError {
	t.Helper()
	var me *MailError
	if !errors.As(err, &me) {
		t.Fatalf("want *MailError %s, got %v", c, err)
	}
	if me.Category != c || (code != 0 && me.Code != code) {
		t.Fatalf("want category %s code %d, got %s code %d (%s)", c, code, me.Category, me.Code, me.Message)
	}
	return me
}

// ------------------------------------------------------------------ headers and addresses

func TestMailErrorRetryable(t *testing.T) {
	defer guard(t)
	cases := []struct {
		c    Category
		want bool
	}{{Temporary, true}, {Network, true}, {Permanent, false}, {Invalid, false}, {Protocol, false}}
	for _, tc := range cases {
		e := &MailError{Category: tc.c, Message: "x"}
		if e.Retryable() != tc.want {
			t.Errorf("%s: Retryable() = %v", tc.c, e.Retryable())
		}
	}
	var err error = &MailError{Category: Temporary, Message: "busy", Code: 451}
	if err.Error() != "busy" {
		t.Errorf("Error() = %q", err.Error())
	}
}

func TestEncodeHeaderASCIIPassesThroughOtherTextBecomesWords(t *testing.T) {
	defer guard(t)
	got, err := EncodeHeader("Plain subject")
	if err != nil || got != "Plain subject" {
		t.Fatalf("got %q, %v", got, err)
	}
	encoded, err := EncodeHeader("Ünïcödé ✓")
	if err != nil {
		t.Fatal(err)
	}
	if !regexp.MustCompile(`^=\?UTF-8\?B\?[A-Za-z0-9+/=]+\?=$`).MatchString(encoded) {
		t.Fatalf("not an encoded word: %q", encoded)
	}
	if decodeWords(encoded) != "Ünïcödé ✓" {
		t.Fatalf("round trip gave %q", decodeWords(encoded))
	}
}

func TestEncodeHeaderLongTextIsSplitWithoutBreakingCharacters(t *testing.T) {
	defer guard(t)
	text := strings.Repeat("データ", 40) + strings.Repeat(" 🙂", 20)
	encoded, err := EncodeHeader(text)
	if err != nil {
		t.Fatal(err)
	}
	words := strings.Split(encoded, "\r\n ")
	if len(words) <= 3 {
		t.Fatalf("expected several words, got %d", len(words))
	}
	for _, w := range words {
		if len(w) > 75 {
			t.Errorf("word of %d characters", len(w))
		}
		m := regexp.MustCompile(`\?B\?(.*)\?=`).FindStringSubmatch(w)
		if m == nil {
			t.Fatalf("not an encoded word: %q", w)
		}
		b, err := base64.StdEncoding.DecodeString(m[1])
		if err != nil || strings.ContainsRune(string(b), '\uFFFD') || !isValidUTF8(b) {
			t.Errorf("a character was cut in half in %q", w)
		}
	}
	if decodeWords(encoded) != text {
		t.Error("round trip differs")
	}
}

func isValidUTF8(b []byte) bool { return strings.ToValidUTF8(string(b), "\uFFFD") == string(b) }

func TestEncodeHeaderRejectsLineBreaks(t *testing.T) {
	defer guard(t)
	for _, bad := range []string{"hi\r\nBcc: evil@example.com", "hi\nBcc: x", "a\rb", "ünï\r\nBcc: x"} {
		_, err := EncodeHeader(bad)
		if !hasCategory(err, Invalid) {
			t.Errorf("%q: got %v", bad, err)
		}
	}
}

func TestFormatAddress(t *testing.T) {
	defer guard(t)
	cases := []struct {
		in   Address
		want string
	}{
		{Address{Address: "bob@example.com"}, "bob@example.com"},
		{Address{Name: "Bob Smith", Address: "bob@example.com"}, "Bob Smith <bob@example.com>"},
		{Address{Name: `Smith, Bob "B"`, Address: "bob@example.com"}, `"Smith, Bob \"B\"" <bob@example.com>`},
	}
	for _, tc := range cases {
		got, err := FormatAddress(tc.in)
		if err != nil || got != tc.want {
			t.Errorf("FormatAddress(%+v) = %q, %v; want %q", tc.in, got, err, tc.want)
		}
	}
	got, err := FormatAddress(Address{Name: "Zoë Müller", Address: "zoe@example.com"})
	if err != nil || decodeWords(got) != "Zoë Müller <zoe@example.com>" {
		t.Errorf("unicode name: %q, %v", got, err)
	}
}

func TestFormatAddressRejectsMalformedAddressesAndInjection(t *testing.T) {
	defer guard(t)
	bad := []string{"", "nobody", "a@b@c", "@example.com", "a@", "a b@example.com", "a@example.com\r\nBcc: x@y.z", "<a@b.c>", "a@b.c, d@e.f", `"quoted"@example.com`, "ünï@example.com"}
	for _, b := range bad {
		if _, err := FormatAddress(Address{Address: b}); !hasCategory(err, Invalid) {
			t.Errorf("%q: got %v", b, err)
		}
	}
	if _, err := FormatAddress(Address{Name: "Bob\r\nBcc: x", Address: "b@c.d"}); !hasCategory(err, Invalid) {
		t.Errorf("name with line break: got %v", err)
	}
}

// ------------------------------------------------------------------ message builder

func TestBuildMessagePlainTextAndHeaderBlock(t *testing.T) {
	defer guard(t)
	o := base()
	o.Text = Ptr("Hello Bob,\nThis is a test.\n")
	raw := mustBuild(t, o)
	m := parseMime(t, raw)
	want := map[string]string{
		"from": "alice@example.org", "to": "bob@example.com", "subject": "Hello",
		"date": "Tue, 14 Nov 2023 22:13:20 +0000", "message-id": "<fixed@example.org>",
		"mime-version": "1.0", "content-type": "text/plain; charset=utf-8",
	}
	for k, v := range want {
		if m.headers[k] != v {
			t.Errorf("header %s = %q, want %q", k, m.headers[k], v)
		}
	}
	if string(m.body) != "Hello Bob,\nThis is a test.\n" {
		t.Errorf("body = %q", m.body)
	}
	var order []string
	for _, l := range strings.Split(raw, "\r\n") {
		if regexp.MustCompile(`^[A-Z][A-Za-z-]+:`).MatchString(l) {
			order = append(order, strings.SplitN(l, ":", 2)[0])
		}
	}
	if !reflect.DeepEqual(order[:6], []string{"From", "To", "Subject", "Date", "Message-ID", "MIME-Version"}) {
		t.Errorf("header order = %v", order)
	}
}

func TestBuildMessageHTMLOnlyUnicodeBodiesEmptyText(t *testing.T) {
	defer guard(t)
	o := base()
	o.HTML = Ptr("<p>héllo ✓</p>")
	m := parseMime(t, mustBuild(t, o))
	if m.headers["content-type"] != "text/html; charset=utf-8" || string(m.body) != "<p>héllo ✓</p>" {
		t.Errorf("got %q %q", m.headers["content-type"], m.body)
	}
	o = base()
	o.Text = Ptr("")
	if m := parseMime(t, mustBuild(t, o)); len(m.body) != 0 {
		t.Errorf("empty text produced %q", m.body)
	}
}

func TestBuildMessageUnicodeNamesAndFoldedRecipients(t *testing.T) {
	defer guard(t)
	o := base()
	o.Subject = "Résumé ✓"
	o.From = Address{Name: "Zoë", Address: "zoe@example.org"}
	o.To = []Address{addr("a@example.com"), {Name: "B", Address: "b@example.com"}}
	o.Cc = addrs("c@example.com")
	o.Text = Ptr("x")
	raw := mustBuild(t, o)
	m := parseMime(t, raw)
	if decodeWords(m.headers["subject"]) != "Résumé ✓" {
		t.Errorf("subject = %q", m.headers["subject"])
	}
	if decodeWords(m.headers["from"]) != "Zoë <zoe@example.org>" {
		t.Errorf("from = %q", m.headers["from"])
	}
	if m.headers["to"] != "a@example.com, B <b@example.com>" {
		t.Errorf("to = %q", m.headers["to"])
	}
	if m.headers["cc"] != "c@example.com" {
		t.Errorf("cc = %q", m.headers["cc"])
	}
	for _, line := range strings.Split(raw, "\r\n") {
		if len(line) > 998 {
			t.Errorf("line of %d characters", len(line))
		}
	}
	if regexp.MustCompile(`[^\x20-\x7e\r\n]`).MatchString(strings.SplitN(raw, "\r\n\r\n", 2)[0]) {
		t.Error("headers must be pure ASCII")
	}
}

func TestBuildMessageTextPlusHTMLIsAlternative(t *testing.T) {
	defer guard(t)
	o := base()
	o.Text, o.HTML = Ptr("plain"), Ptr("<b>rich</b>")
	m := parseMime(t, mustBuild(t, o))
	if !regexp.MustCompile(`^multipart/alternative; boundary="[^"]+"$`).MatchString(m.headers["content-type"]) {
		t.Fatalf("content-type = %q", m.headers["content-type"])
	}
	if len(m.parts) != 2 {
		t.Fatalf("%d parts", len(m.parts))
	}
	if m.parts[0].headers["content-type"] != "text/plain; charset=utf-8" || string(m.parts[0].body) != "plain" {
		t.Errorf("first part: %v %q", m.parts[0].headers, m.parts[0].body)
	}
	if m.parts[1].headers["content-type"] != "text/html; charset=utf-8" || string(m.parts[1].body) != "<b>rich</b>" {
		t.Errorf("second part: %v %q", m.parts[1].headers, m.parts[1].body)
	}
}

func TestBuildMessageAttachments(t *testing.T) {
	defer guard(t)
	bytesIn := make([]byte, 5000)
	for i := range bytesIn {
		bytesIn[i] = byte(i * 7 % 256)
	}
	o := base()
	o.Text, o.HTML = Ptr("see attached"), Ptr("<p>see attached</p>")
	o.Attachments = []Attachment{
		{Filename: "data.bin", Content: bytesIn, ContentType: "application/x-test"},
		{Filename: "notes.txt", Content: []byte("plain notes")},
		{Filename: "réport.pdf", Content: []byte("pdf"), ContentType: "application/pdf"},
	}
	m := parseMime(t, mustBuild(t, o))
	if !strings.HasPrefix(m.headers["content-type"], "multipart/mixed") {
		t.Fatalf("content-type = %q", m.headers["content-type"])
	}
	if len(m.parts) != 4 {
		t.Fatalf("%d parts", len(m.parts))
	}
	if !strings.HasPrefix(m.parts[0].headers["content-type"], "multipart/alternative") || len(m.parts[0].parts) != 2 {
		t.Errorf("first part should be the alternative body")
	}
	bin, notes, pdf := m.parts[1], m.parts[2], m.parts[3]
	if bin.headers["content-type"] != `application/x-test; name="data.bin"` {
		t.Errorf("bin type = %q", bin.headers["content-type"])
	}
	if bin.headers["content-disposition"] != `attachment; filename="data.bin"` {
		t.Errorf("bin disposition = %q", bin.headers["content-disposition"])
	}
	if !bytes.Equal(bin.body, bytesIn) {
		t.Error("binary content changed")
	}
	if !strings.HasPrefix(notes.headers["content-type"], "application/octet-stream") || string(notes.body) != "plain notes" {
		t.Errorf("notes: %v %q", notes.headers, notes.body)
	}
	if pdf.headers["content-disposition"] != `attachment; filename="r_port.pdf"; filename*=UTF-8''r%C3%A9port.pdf` {
		t.Errorf("pdf disposition = %q", pdf.headers["content-disposition"])
	}
}

func TestBuildMessageBoundaryNeverAppearsInsidePartContent(t *testing.T) {
	defer guard(t)
	o := base()
	o.Text, o.HTML = Ptr("--=_b_ fake boundary lines\r\n--"), Ptr("--x")
	o.Attachments = []Attachment{{Filename: "a.txt", Content: []byte("--a--")}}
	m := parseMime(t, mustBuild(t, o))
	if len(m.parts) != 2 {
		t.Fatalf("%d parts", len(m.parts))
	}
}

func TestBuildMessageGeneratedIDsAndDates(t *testing.T) {
	defer guard(t)
	o := BuildOptions{From: addr("alice@example.org"), To: addrs("bob@example.com"), Subject: "s", Text: Ptr("t")}
	m := parseMime(t, mustBuild(t, o))
	if !regexp.MustCompile(`^<[^<>\s@]+@example\.org>$`).MatchString(m.headers["message-id"]) {
		t.Errorf("message-id = %q", m.headers["message-id"])
	}
	if _, err := time.Parse(time.RFC1123Z, m.headers["date"]); err != nil {
		t.Errorf("date %q: %v", m.headers["date"], err)
	}
	if m2 := parseMime(t, mustBuild(t, o)); m2.headers["message-id"] == m.headers["message-id"] {
		t.Error("message ids must be unique")
	}
}

func TestBuildMessageValidatesInput(t *testing.T) {
	defer guard(t)
	type tweak struct {
		name string
		fn   func(*BuildOptions)
	}
	withText := func(o *BuildOptions) { o.Text = Ptr("t") }
	tweaks := []tweak{
		{"no recipients", func(o *BuildOptions) { withText(o); o.To = nil }},
		{"empty recipients", func(o *BuildOptions) { withText(o); o.To = []Address{} }},
		{"no body", func(o *BuildOptions) {}},
		{"subject injection", func(o *BuildOptions) { withText(o); o.Subject = "x\r\nBcc: evil@example.com" }},
		{"bad from", func(o *BuildOptions) { withText(o); o.From = addr("bad") }},
		{"bad recipient", func(o *BuildOptions) { withText(o); o.To = addrs("ok@example.com", "bad address") }},
		{"bad cc", func(o *BuildOptions) { withText(o); o.Cc = addrs("bad") }},
		{"message id without brackets", func(o *BuildOptions) { withText(o); o.MessageID = "no-brackets" }},
		{"message id injection", func(o *BuildOptions) { withText(o); o.MessageID = "<a@b>\r\nX: y" }},
	}
	for _, f := range []string{"", "a\r\nb.txt", `a"b.txt`, "../x", "dir/file", `back\slash`} {
		f := f
		tweaks = append(tweaks, tweak{fmt.Sprintf("filename %q", f), func(o *BuildOptions) {
			withText(o)
			o.Attachments = []Attachment{{Filename: f, Content: []byte("x")}}
		}})
	}
	for _, tw := range tweaks {
		o := base()
		tw.fn(&o)
		if _, err := BuildMessage(o); !hasCategory(err, Invalid) {
			t.Errorf("%s: got %v", tw.name, err)
		}
	}
}

// ------------------------------------------------------------------ dot stuffing

func TestDotStuff(t *testing.T) {
	defer guard(t)
	cases := [][2]string{
		{"hello\r\n.hidden\r\n..two\r\nend.\r\n", "hello\r\n..hidden\r\n...two\r\nend.\r\n"},
		{".first", "..first\r\n"},
		{"a\nb\rc\r\nd", "a\r\nb\r\nc\r\nd\r\n"},
		{"", "\r\n"},
		{"x\r\n.\r\n", "x\r\n..\r\n"},
	}
	for _, tc := range cases {
		if got := DotStuff(tc[0]); got != tc[1] {
			t.Errorf("DotStuff(%q) = %q, want %q", tc[0], got, tc[1])
		}
	}
}

// ------------------------------------------------------------------ SMTP client

const stubMessage = "From: alice@example.org\r\nTo: bob@example.com\r\nSubject: hi\r\n\r\nbody\r\n"

func mail(s *fakeSMTP, tweak ...func(*SendOptions)) SendOptions {
	o := SendOptions{Host: "127.0.0.1", Port: s.port, From: "alice@example.org", To: []string{"bob@example.com"}, Message: stubMessage, Timeout: time.Second}
	for _, f := range tweak {
		f(&o)
	}
	return o
}

func TestSendMailFullConversationInOrder(t *testing.T) {
	defer guard(t)
	s := startFakeSMTP(t, fakeOptions{})
	res, err := SendMail(mail(s, func(o *SendOptions) { o.HeloName = "client.example.org" }))
	if err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(res.Accepted, []string{"bob@example.com"}) || len(res.Rejected) != 0 {
		t.Errorf("result = %+v", res)
	}
	if !regexp.MustCompile(`^250 .*ABC123`).MatchString(res.Response) {
		t.Errorf("response = %q", res.Response)
	}
	until(t, "QUIT", func() bool { c := s.snapshotCommands(); return len(c) > 4 && c[len(c)-1] == "QUIT" })
	cmds := s.snapshotCommands()
	want := []string{"EHLO client.example.org", "MAIL FROM:<alice@example.org>", "RCPT TO:<bob@example.com>", "DATA"}
	if !reflect.DeepEqual(cmds[:4], want) {
		t.Errorf("commands = %v", cmds)
	}
	msgs := s.snapshotMessages()
	if len(msgs) != 1 || msgs[0].from != "alice@example.org" || !reflect.DeepEqual(msgs[0].to, []string{"bob@example.com"}) || msgs[0].data != stubMessage {
		t.Errorf("stored = %+v", msgs)
	}
}

func TestSendMailDeliversBuiltMessageIntactIncludingDotLines(t *testing.T) {
	defer guard(t)
	s := startFakeSMTP(t, fakeOptions{})
	o := base()
	o.Text = Ptr("line\n.dot line\n..two dots\n.")
	o.Attachments = []Attachment{{Filename: "x.txt", Content: []byte(".\n.leading")}}
	message := mustBuild(t, o)
	if _, err := SendMail(mail(s, func(o *SendOptions) { o.Message = message })); err != nil {
		t.Fatal(err)
	}
	msgs := s.snapshotMessages()
	if len(msgs) != 1 || msgs[0].data != DotStuff(message) {
		t.Fatalf("stored message differs from the dot-stuffed input")
	}
	m := parseMime(t, msgs[0].data)
	if string(m.parts[0].body) != "line\n.dot line\n..two dots\n." {
		t.Errorf("body = %q", m.parts[0].body)
	}
}

func TestSendMailLoneDotLineDoesNotEndDataEarly(t *testing.T) {
	defer guard(t)
	s := startFakeSMTP(t, fakeOptions{})
	message := "Subject: x\r\n\r\nbefore\r\n.\r\nafter\r\n"
	if _, err := SendMail(mail(s, func(o *SendOptions) { o.Message = message })); err != nil {
		t.Fatal(err)
	}
	msgs := s.snapshotMessages()
	if len(msgs) != 1 || msgs[0].data != message {
		t.Fatalf("stored = %+v", msgs)
	}
}

func TestSendMailMultiLineRepliesSplitIntoSingleBytes(t *testing.T) {
	defer guard(t)
	s := startFakeSMTP(t, fakeOptions{chunked: true, ehlo: []string{"fake.local", "PIPELINING", "SIZE 5000000", "AUTH PLAIN", "ENHANCEDSTATUSCODES"}})
	res, err := SendMail(mail(s))
	if err != nil || !reflect.DeepEqual(res.Accepted, []string{"bob@example.com"}) {
		t.Fatalf("%+v, %v", res, err)
	}
}

func TestSendMailAuthPlain(t *testing.T) {
	defer guard(t)
	s := startFakeSMTP(t, fakeOptions{credentials: &Auth{User: "alice", Pass: "s3cret"}})
	if _, err := SendMail(mail(s, func(o *SendOptions) { o.Auth = &Auth{User: "alice", Pass: "s3cret"} })); err != nil {
		t.Fatal(err)
	}
	var authLine string
	for _, c := range s.snapshotCommands() {
		if strings.HasPrefix(c, "AUTH") {
			authLine = c
			break
		}
	}
	if want := "AUTH PLAIN " + base64.StdEncoding.EncodeToString([]byte("\x00alice\x00s3cret")); authLine != want {
		t.Errorf("auth line = %q, want %q", authLine, want)
	}
	_, err := SendMail(mail(s, func(o *SendOptions) { o.Auth = &Auth{User: "alice", Pass: "wrong"} }))
	me := wantCategory(t, err, Permanent, 535)
	if me.Retryable() {
		t.Error("535 must not be retryable")
	}
	mails := 0
	for _, c := range s.snapshotCommands() {
		if strings.HasPrefix(c, "MAIL") {
			mails++
		}
	}
	if mails != 1 {
		t.Errorf("%d MAIL FROM commands, want 1 (none after the failed auth)", mails)
	}
}

func TestSendMailAuthNotOfferedIsPermanent(t *testing.T) {
	defer guard(t)
	s := startFakeSMTP(t, fakeOptions{ehlo: []string{"fake.local", "8BITMIME"}})
	_, err := SendMail(mail(s, func(o *SendOptions) { o.Auth = &Auth{User: "a", Pass: "b"} }))
	wantCategory(t, err, Permanent, 0)
}

func TestSendMailFallsBackToHELO(t *testing.T) {
	defer guard(t)
	s := startFakeSMTP(t, fakeOptions{ehloReply: "502 5.5.1 command not implemented"})
	res, err := SendMail(mail(s))
	if err != nil || !reflect.DeepEqual(res.Accepted, []string{"bob@example.com"}) {
		t.Fatalf("%+v, %v", res, err)
	}
	found := false
	for _, c := range s.snapshotCommands() {
		found = found || strings.HasPrefix(c, "HELO")
	}
	if !found {
		t.Error("no HELO was sent")
	}
}

func TestSendMailPartiallyRejectedRecipients(t *testing.T) {
	defer guard(t)
	s := startFakeSMTP(t, fakeOptions{rcptReplies: map[string]string{"ghost@example.com": "550 5.1.1 No such user", "full@example.com": "452 4.2.2 Mailbox full"}})
	res, err := SendMail(mail(s, func(o *SendOptions) {
		o.To = []string{"bob@example.com", "ghost@example.com", "full@example.com", "amy@example.com"}
	}))
	if err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(res.Accepted, []string{"bob@example.com", "amy@example.com"}) {
		t.Errorf("accepted = %v", res.Accepted)
	}
	if len(res.Rejected) != 2 || res.Rejected[0].Address != "ghost@example.com" || res.Rejected[0].Code != 550 || res.Rejected[1].Address != "full@example.com" || res.Rejected[1].Code != 452 {
		t.Errorf("rejected = %+v", res.Rejected)
	}
	if !strings.Contains(res.Rejected[0].Message, "No such user") {
		t.Errorf("message = %q", res.Rejected[0].Message)
	}
	msgs := s.snapshotMessages()
	if len(msgs) != 1 || !reflect.DeepEqual(msgs[0].to, []string{"bob@example.com", "amy@example.com"}) {
		t.Errorf("stored = %+v", msgs)
	}
}

func TestSendMailAllRecipientsRejected(t *testing.T) {
	defer guard(t)
	perm := startFakeSMTP(t, fakeOptions{rcptReplies: map[string]string{"bob@example.com": "550 no such user"}})
	_, err := SendMail(mail(perm))
	wantCategory(t, err, Permanent, 550)
	temp := startFakeSMTP(t, fakeOptions{rcptReplies: map[string]string{"bob@example.com": "451 try later"}})
	_, err = SendMail(mail(temp))
	if me := wantCategory(t, err, Temporary, 451); !me.Retryable() {
		t.Error("451 must be retryable")
	}
	if len(perm.snapshotMessages())+len(temp.snapshotMessages()) != 0 {
		t.Error("no message should be stored")
	}
}

func TestSendMailFailuresAtEachStage(t *testing.T) {
	defer guard(t)
	cases := []struct {
		name string
		opts fakeOptions
		cat  Category
		code int
	}{
		{"greeting 421", fakeOptions{greeting: "421 4.3.2 shutting down"}, Temporary, 421},
		{"greeting 554", fakeOptions{greeting: "554 no service"}, Permanent, 554},
		{"MAIL 550", fakeOptions{mailReply: "550 sender rejected"}, Permanent, 550},
		{"MAIL 452", fakeOptions{mailReply: "452 too many"}, Temporary, 0},
		{"DATA 554", fakeOptions{dataReply: "554 transaction failed"}, Permanent, 0},
		{"final 451", fakeOptions{finalReply: "451 4.3.0 local error in processing"}, Temporary, 451},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			defer guard(t)
			s := startFakeSMTP(t, tc.opts)
			_, err := SendMail(mail(s))
			wantCategory(t, err, tc.cat, tc.code)
		})
	}
}

func TestSendMailOversizeMessagesAreRefusedLocally(t *testing.T) {
	defer guard(t)
	s := startFakeSMTP(t, fakeOptions{ehlo: []string{"fake.local", "SIZE 100"}})
	_, err := SendMail(mail(s, func(o *SendOptions) { o.Message = strings.Repeat("x", 500) }))
	wantCategory(t, err, Permanent, 0)
	until(t, "QUIT", func() bool { c := s.snapshotCommands(); return c[len(c)-1] == "QUIT" })
	for _, c := range s.snapshotCommands() {
		if strings.HasPrefix(c, "MAIL") {
			t.Fatal("MAIL FROM must not be sent for an oversize message")
		}
	}
}

func TestSendMailInvalidAddressesFailBeforeConnecting(t *testing.T) {
	defer guard(t)
	s := startFakeSMTP(t, fakeOptions{})
	tweaks := []func(*SendOptions){
		func(o *SendOptions) { o.To = []string{"bad"} },
		func(o *SendOptions) { o.From = "x\r\nRCPT TO:<evil@example.com>" },
		func(o *SendOptions) { o.To = []string{"ok@example.com", "a b@example.com"} },
		func(o *SendOptions) { o.To = []string{"a@b.c>\r\nDATA"} },
		func(o *SendOptions) { o.To = nil },
	}
	for i, tw := range tweaks {
		if _, err := SendMail(mail(s, tw)); !hasCategory(err, Invalid) {
			t.Errorf("case %d: got %v", i, err)
		}
	}
	if conns, _ := s.counts(); conns != 0 {
		t.Errorf("%d connections were made", conns)
	}
}

func TestSendMailNetworkFailuresAreRetryableNetworkErrors(t *testing.T) {
	defer guard(t)
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	port := ln.Addr().(*net.TCPAddr).Port
	ln.Close()
	_, err = SendMail(SendOptions{Host: "127.0.0.1", Port: port, From: "a@b.c", To: []string{"d@e.f"}, Message: "x", Timeout: 500 * time.Millisecond})
	if me := wantCategory(t, err, Network, 0); !me.Retryable() {
		t.Error("network errors must be retryable")
	}

	silent := startFakeSMTP(t, fakeOptions{silent: true})
	started := time.Now()
	_, err = SendMail(mail(silent, func(o *SendOptions) { o.Timeout = 150 * time.Millisecond }))
	me := wantCategory(t, err, Network, 0)
	if !strings.Contains(me.Message, "timed out") {
		t.Errorf("message = %q", me.Message)
	}
	if time.Since(started) > 1500*time.Millisecond {
		t.Errorf("took %v", time.Since(started))
	}

	drops := startFakeSMTP(t, fakeOptions{dropOn: "RCPT"})
	_, err = SendMail(mail(drops))
	if me := wantCategory(t, err, Network, 0); !me.Retryable() {
		t.Error("an unexpected close must be retryable")
	}
}

func TestSendMailGarbageIsAProtocolError(t *testing.T) {
	defer guard(t)
	s := startFakeSMTP(t, fakeOptions{greeting: "hello there, I am not SMTP"})
	_, err := SendMail(mail(s))
	wantCategory(t, err, Protocol, 0)
}

func TestSendMailClosesTheConnectionAfterSuccessAndFailure(t *testing.T) {
	defer guard(t)
	ok := startFakeSMTP(t, fakeOptions{})
	if _, err := SendMail(mail(ok)); err != nil {
		t.Fatal(err)
	}
	bad := startFakeSMTP(t, fakeOptions{mailReply: "550 no"})
	if _, err := SendMail(mail(bad)); err == nil {
		t.Fatal("expected an error")
	}
	for _, s := range []*fakeSMTP{ok, bad} {
		s := s
		until(t, "the connection to close", func() bool { _, open := s.counts(); return open == 0 })
	}
	cmds := bad.snapshotCommands()
	if cmds[len(cmds)-1] != "QUIT" {
		t.Errorf("last command = %q, want QUIT", cmds[len(cmds)-1])
	}
}

// ------------------------------------------------------------------ queue

type scripted struct {
	mu    sync.Mutex
	steps []func(Job) (SendResult, error)
	calls [][]string
}

func (s *scripted) send(job Job) (SendResult, error) {
	s.mu.Lock()
	s.calls = append(s.calls, append([]string(nil), job.To...))
	i := len(s.calls) - 1
	if i >= len(s.steps) {
		i = len(s.steps) - 1
	}
	step := s.steps[i]
	s.mu.Unlock()
	return step(job)
}

func okStep(job Job) (SendResult, error) {
	return SendResult{Accepted: job.To, Rejected: []Rejection{}, Response: "250 ok"}, nil
}

func errStep(err error) func(Job) (SendResult, error) {
	return func(Job) (SendResult, error) { return SendResult{}, err }
}

type sleeps struct {
	mu    sync.Mutex
	waits []time.Duration
}

func (s *sleeps) sleep(d time.Duration) {
	s.mu.Lock()
	s.waits = append(s.waits, d)
	s.mu.Unlock()
}

func noSleep(time.Duration) {}

var queueJob = Job{From: "a@b.c", To: []string{"x@y.z"}, Message: "m"}

func TestQueueSuccessOnFirstAttempt(t *testing.T) {
	defer guard(t)
	s := &scripted{steps: []func(Job) (SendResult, error){okStep}}
	q := NewMailQueue(QueueOptions{Send: s.send, Sleep: noSleep})
	r := q.Deliver(queueJob)
	want := DeliveryResult{Status: "sent", Attempts: 1, Delivered: []string{"x@y.z"}, Failed: []Rejection{}}
	if !reflect.DeepEqual(r, want) {
		t.Errorf("got %+v", r)
	}
	if q.Stats() != (Stats{Sent: 1}) {
		t.Errorf("stats = %+v", q.Stats())
	}
}

func TestQueueRetriesWithExponentialBackoff(t *testing.T) {
	defer guard(t)
	s := &scripted{steps: []func(Job) (SendResult, error){
		errStep(&MailError{Category: Temporary, Message: "greylisted", Code: 451}),
		errStep(&MailError{Category: Network, Message: "reset"}),
		okStep,
	}}
	clock := &sleeps{}
	q := NewMailQueue(QueueOptions{Send: s.send, Sleep: clock.sleep})
	r := q.Deliver(queueJob)
	if r.Status != "sent" || r.Attempts != 3 {
		t.Errorf("got %+v", r)
	}
	if !reflect.DeepEqual(clock.waits, []time.Duration{time.Second, 2 * time.Second}) {
		t.Errorf("waits = %v", clock.waits)
	}
}

func TestQueueGivesUpAfterMaxAttemptsWithoutFinalSleep(t *testing.T) {
	defer guard(t)
	s := &scripted{steps: []func(Job) (SendResult, error){errStep(&MailError{Category: Temporary, Message: "busy", Code: 421})}}
	clock := &sleeps{}
	q := NewMailQueue(QueueOptions{Send: s.send, Sleep: clock.sleep, MaxAttempts: 3, Backoff: func(n int) time.Duration { return time.Duration(n) * 10 * time.Millisecond }})
	r := q.Deliver(queueJob)
	if r.Status != "failed" || r.Attempts != 3 {
		t.Errorf("got %+v", r)
	}
	if !reflect.DeepEqual(clock.waits, []time.Duration{10 * time.Millisecond, 20 * time.Millisecond}) {
		t.Errorf("waits = %v", clock.waits)
	}
	if len(r.Failed) != 1 || r.Failed[0].Address != "x@y.z" || r.Failed[0].Code != 421 {
		t.Errorf("failed = %+v", r.Failed)
	}
}

func TestQueuePermanentErrorsAreNotRetried(t *testing.T) {
	defer guard(t)
	s := &scripted{steps: []func(Job) (SendResult, error){errStep(&MailError{Category: Permanent, Message: "no such domain", Code: 550})}}
	clock := &sleeps{}
	q := NewMailQueue(QueueOptions{Send: s.send, Sleep: clock.sleep})
	r := q.Deliver(queueJob)
	if r.Status != "failed" || r.Attempts != 1 || len(clock.waits) != 0 || len(s.calls) != 1 {
		t.Errorf("got %+v, waits %v, calls %d", r, clock.waits, len(s.calls))
	}
}

func TestQueueRetriesOnlyUndeliveredRecipients(t *testing.T) {
	defer guard(t)
	s := &scripted{steps: []func(Job) (SendResult, error){
		func(Job) (SendResult, error) {
			return SendResult{Accepted: []string{"a@x.com"}, Rejected: []Rejection{
				{Address: "b@x.com", Code: 451, Message: "try later"},
				{Address: "c@x.com", Code: 550, Message: "no such user"},
			}, Response: "250"}, nil
		},
		okStep,
	}}
	q := NewMailQueue(QueueOptions{Send: s.send, Sleep: noSleep})
	r := q.Deliver(Job{From: "f@x.com", To: []string{"a@x.com", "b@x.com", "c@x.com"}, Message: "m"})
	if !reflect.DeepEqual(s.calls, [][]string{{"a@x.com", "b@x.com", "c@x.com"}, {"b@x.com"}}) {
		t.Errorf("calls = %v", s.calls)
	}
	if r.Status != "partial" || r.Attempts != 2 || !reflect.DeepEqual(r.Delivered, []string{"a@x.com", "b@x.com"}) {
		t.Errorf("got %+v", r)
	}
	if len(r.Failed) != 1 || r.Failed[0].Address != "c@x.com" || r.Failed[0].Code != 550 {
		t.Errorf("failed = %+v", r.Failed)
	}
	if q.Stats() != (Stats{Partial: 1}) {
		t.Errorf("stats = %+v", q.Stats())
	}
}

func TestQueueRecipientsThatKeepGetting4xxFailAfterLastAttempt(t *testing.T) {
	defer guard(t)
	s := &scripted{steps: []func(Job) (SendResult, error){func(job Job) (SendResult, error) {
		var rej []Rejection
		for _, a := range job.To {
			rej = append(rej, Rejection{Address: a, Code: 452, Message: "mailbox full"})
		}
		return SendResult{Rejected: rej}, nil
	}}}
	q := NewMailQueue(QueueOptions{Send: s.send, Sleep: noSleep, MaxAttempts: 2})
	r := q.Deliver(Job{From: "f@x.com", To: []string{"a@x.com"}, Message: "m"})
	if r.Status != "failed" || r.Attempts != 2 || len(r.Failed) != 1 || r.Failed[0].Address != "a@x.com" {
		t.Errorf("got %+v", r)
	}
}

func TestQueueUnexpectedErrorsAreFinalFailures(t *testing.T) {
	defer guard(t)
	s := &scripted{steps: []func(Job) (SendResult, error){errStep(errors.New("bug"))}}
	q := NewMailQueue(QueueOptions{Send: s.send, Sleep: noSleep})
	r := q.Deliver(queueJob)
	if r.Status != "failed" || r.Attempts != 1 {
		t.Errorf("got %+v", r)
	}
}

func TestQueueEndToEndWithFlakyFirstAttempt(t *testing.T) {
	defer guard(t)
	s := startFakeSMTP(t, fakeOptions{})
	first := true
	q := NewMailQueue(QueueOptions{Sleep: noSleep, Send: func(job Job) (SendResult, error) {
		if first {
			first = false
			return SendResult{}, &MailError{Category: Temporary, Message: "greylisted", Code: 450}
		}
		return SendMail(SendOptions{Host: "127.0.0.1", Port: s.port, From: job.From, To: job.To, Message: job.Message, Timeout: time.Second})
	}})
	r := q.Deliver(Job{From: "alice@example.org", To: []string{"bob@example.com"}, Message: stubMessage})
	if r.Status != "sent" || r.Attempts != 2 {
		t.Errorf("got %+v", r)
	}
	if len(s.snapshotMessages()) != 1 {
		t.Errorf("%d messages stored", len(s.snapshotMessages()))
	}
}
