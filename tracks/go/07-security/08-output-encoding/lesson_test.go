package lesson

import (
	"bytes"
	"fmt"
	"regexp"
	"strconv"
	"strings"
	"testing"
)

var payloads = []string{
	"<script>alert(1)</script>",
	"\"><script>alert(1)</script>",
	"'><img src=x onerror=alert(1)>",
	"<svg/onload=alert(1)>",
	"\" onmouseover=\"alert(1)",
	"' onfocus='alert(1)' autofocus='",
	"</script><script>alert(1)</script>",
	"<!--<script>",
	"</textarea><script>alert(1)</script>",
	"\\\"; alert(1); //",
	"${alert(1)}",
	"`-alert(1)-`",
	"<img src=x onerror=alert(1)//",
	"a\u2028b\u2029c\nd\re",
}

func eq(t *testing.T, got, want string) {
	t.Helper()
	if got != want {
		t.Fatalf("got  %q\nwant %q", got, want)
	}
}

func TestEscapeHTML(t *testing.T) {
	eq(t, EscapeHTML(`<a href="x" title='y'>&</a>`), "&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;&amp;&lt;/a&gt;")
	eq(t, EscapeHTML("plain text 123"), "plain text 123")
	eq(t, EscapeHTML("&lt;"), "&amp;lt;")
	eq(t, EscapeHTML("héllo ✓"), "héllo ✓")
}

var entityRe = regexp.MustCompile(`&(amp|lt|gt|quot|#39);`)

func TestEscapeHTMLPayloads(t *testing.T) {
	for _, p := range payloads {
		rest := entityRe.ReplaceAllString(EscapeHTML(p), "")
		if strings.ContainsAny(rest, `&<>"'`) {
			t.Fatalf("markup left for %q: %q", p, rest)
		}
	}
}

func TestEscapeAttr(t *testing.T) {
	eq(t, EscapeAttr("abcXYZ019,._-"), "abcXYZ019,._-")
	eq(t, EscapeAttr("a b"), "a&#x20;b")
	eq(t, EscapeAttr(`" onmouseover="x`), "&#x22;&#x20;onmouseover&#x3D;&#x22;x")
	eq(t, EscapeAttr("'`=<>&/:"), "&#x27;&#x60;&#x3D;&#x3C;&#x3E;&#x26;&#x2F;&#x3A;")
	eq(t, EscapeAttr("a\tb\nc"), "a&#x9;b&#xA;c")
	eq(t, EscapeAttr("héllo ✓"), "héllo&#x20;✓")
	eq(t, EscapeAttr("\x7f"), "&#x7F;")
}

var safeAttrRe = regexp.MustCompile(`^[A-Za-z0-9,._\-\x{80}-\x{10FFFF}]*$`)
var attrEntityRe = regexp.MustCompile(`&#x[0-9A-F]+;`)

func TestEscapeAttrPayloads(t *testing.T) {
	for _, p := range payloads {
		rest := attrEntityRe.ReplaceAllString(EscapeAttr(p), "")
		if !safeAttrRe.MatchString(rest) {
			t.Fatalf("unsafe attribute output for %q: %q", p, rest)
		}
	}
}

func TestEscapeJSString(t *testing.T) {
	eq(t, EscapeJSString("a'b\"c`d"), `a\u0027b\u0022c\u0060d`)
	eq(t, EscapeJSString(`a\b`), `a\\b`)
	eq(t, EscapeJSString("<&>"), `\u003C\u0026\u003E`)
	eq(t, EscapeJSString("${x}"), `\u0024{x}`)
	eq(t, EscapeJSString("plain / text"), "plain / text")
	eq(t, EscapeJSString("</script><script>alert(1)</script>"), `\u003C/script\u003E\u003Cscript\u003Ealert(1)\u003C/script\u003E`)
	eq(t, EscapeJSString("<!--"), `\u003C!--`)
	if strings.Contains(strings.ToLower(EscapeJSString("</SCRIPT >")), "</script") {
		t.Fatal("closing script tag survived")
	}
	eq(t, EscapeJSString("a\nb\rc\td"), `a\u000Ab\u000Dc\u0009d`)
	eq(t, EscapeJSString("\u2028\u2029"), `\u2028\u2029`)
	eq(t, EscapeJSString("\x00\x7f"), `\u0000\u007F`)
	eq(t, EscapeJSString("héllo ✓"), "héllo ✓")
}

// unescapeJS decodes the subset of JavaScript string escapes the encoder may emit.
func unescapeJS(t *testing.T, s string) string {
	t.Helper()
	var b strings.Builder
	for i := 0; i < len(s); {
		if s[i] != '\\' {
			b.WriteByte(s[i])
			i++
			continue
		}
		if i+1 < len(s) && s[i+1] == '\\' {
			b.WriteByte('\\')
			i += 2
			continue
		}
		if i+6 > len(s) || s[i+1] != 'u' {
			t.Fatalf("bad escape in %q", s)
		}
		n, err := strconv.ParseUint(s[i+2:i+6], 16, 32)
		if err != nil {
			t.Fatalf("bad escape in %q", s)
		}
		b.WriteRune(rune(n))
		i += 6
	}
	return b.String()
}

func TestEscapeJSStringRoundTrip(t *testing.T) {
	for _, p := range payloads {
		out := EscapeJSString(p)
		if strings.ContainsAny(out, "<>&$'\"`\n\r\u2028\u2029") {
			t.Fatalf("unsafe character left for %q: %q", p, out)
		}
		eq(t, unescapeJS(t, out), p)
	}
}

func TestSafeURLAllowed(t *testing.T) {
	for _, u := range []string{
		"https://example.com/a?b=1&c=2#x",
		"http://example.com",
		"HTTPS://EXAMPLE.COM",
		"mailto:user@example.com",
		"MailTo:user@example.com?subject=Hi",
		"/path/to/page",
		"../up",
		"./here",
		"?q=1",
		"#section",
		"page.html",
		"a/b:c",
		"//cdn.example.com/x.js",
	} {
		got, ok := SafeURL(u)
		if !ok || got != u {
			t.Fatalf("SafeURL(%q) = %q, %v", u, got, ok)
		}
	}
}

func TestSafeURLCleans(t *testing.T) {
	for in, want := range map[string]string{
		"  https://example.com  ":    "https://example.com",
		"\x01 https://example.com":   "https://example.com",
		"ht\ttps://exa\nmple.com":    "https://example.com",
		"https://example.com/a\r\nb": "https://example.com/ab",
	} {
		got, ok := SafeURL(in)
		if !ok || got != want {
			t.Fatalf("SafeURL(%q) = %q, %v; want %q", in, got, ok, want)
		}
	}
}

func TestSafeURLRejects(t *testing.T) {
	for _, u := range []string{
		"javascript:alert(1)",
		"JAVASCRIPT:alert(1)",
		"JaVaScRiPt:alert(1)",
		"  javascript:alert(1)",
		"\tjavascript:alert(1)",
		"\x01javascript:alert(1)",
		"java\tscript:alert(1)",
		"java\nscript:alert(1)",
		"java\r\nscript:alert(1)",
		"javascript\t:alert(1)",
		"jav&#x09;ascript:alert(1)",
		"jav&#9;ascript:alert(1)",
		"&#106;avascript:alert(1)",
		"&#x6A;avascript:alert(1)",
		"&#0000106avascript:alert(1)",
		"javascript&colon;alert(1)",
		"javascript&#58;alert(1)",
		"java&Tab;script:alert(1)",
		"java&NewLine;script:alert(1)",
		"javascript:/*https://example.com*/alert(1)",
		"javascript://%0aalert(1)",
		"\u00a0javascript:alert(1)",
		"java\x00script:alert(1)",
		"data:text/html,<script>alert(1)</script>",
		"vbscript:msgbox(1)",
		"file:///etc/passwd",
		"ftp://example.com",
		"blob:https://example.com/x",
		"about:blank",
		"tel:+123",
		"x:y",
		"",
		"   ",
		"\t\n",
		"https://exa\x01mple.com",
	} {
		if got, ok := SafeURL(u); ok || got != "" {
			t.Fatalf("SafeURL(%q) = %q, %v; want rejection", u, got, ok)
		}
	}
}

func render(t *testing.T, tmpl string, data map[string]any) string {
	t.Helper()
	out, err := RenderTemplate(tmpl, data)
	if err != nil {
		t.Fatalf("RenderTemplate(%q): %v", tmpl, err)
	}
	return out
}

func TestRenderTemplateContexts(t *testing.T) {
	data := map[string]any{"name": `<b>"O'Neil"</b>`, "url": "https://example.com/?a=1&b=2", "n": 7}
	eq(t, render(t, "<p>{{name}}</p>", data), "<p>&lt;b&gt;&quot;O&#39;Neil&quot;&lt;/b&gt;</p>")
	eq(t, render(t, "<p>{{ html : name }}</p>", data), "<p>&lt;b&gt;&quot;O&#39;Neil&quot;&lt;/b&gt;</p>")
	eq(t, render(t, `<input value="{{attr:name}}">`, data), `<input value="&#x3C;b&#x3E;&#x22;O&#x27;Neil&#x22;&#x3C;&#x2F;b&#x3E;">`)
	eq(t, render(t, `<script>var n = "{{js:name}}";</script>`, data), `<script>var n = "\u003Cb\u003E\u0022O\u0027Neil\u0022\u003C/b\u003E";</script>`)
	eq(t, render(t, `<a href="{{url:url}}">x</a>`, data), `<a href="https&#x3A;&#x2F;&#x2F;example.com&#x2F;&#x3F;a&#x3D;1&#x26;b&#x3D;2">x</a>`)
	eq(t, render(t, "{{n}}", data), "7")
}

func TestRenderTemplateURLsAndPaths(t *testing.T) {
	eq(t, render(t, `<a href="{{url:u}}">`, map[string]any{"u": "javascript:alert(1)"}), `<a href="&#x23;">`)
	eq(t, render(t, `<a href="{{url:u}}">`, map[string]any{"u": "java\tscript:alert(1)"}), `<a href="&#x23;">`)
	eq(t, render(t, `<a href="{{url:missing}}">`, map[string]any{}), `<a href="&#x23;">`)
	nested := map[string]any{"user": map[string]any{"profile": map[string]any{"name": "A&B"}}}
	eq(t, render(t, "{{user.profile.name}}", nested), "A&amp;B")
}

func TestRenderTemplateMissingValues(t *testing.T) {
	eq(t, render(t, "[{{a}}][{{a.b}}][{{x.y.z}}]", map[string]any{"a": nil, "x": map[string]any{"y": 1}}), "[][][]")
	eq(t, render(t, "[{{constructor}}][{{toString}}][{{__proto__}}]", map[string]any{}), "[][][]")
	eq(t, render(t, "[{{a.length}}]", map[string]any{"a": "abc"}), "[]")
}

func TestRenderTemplateNoReexpansion(t *testing.T) {
	eq(t, render(t, `<i>{{a}}</i> & "{ok}"`, map[string]any{"a": "{{b}}", "b": "X"}), `<i>{{b}}</i> & "{ok}"`)
	eq(t, render(t, "no tags", nil), "no tags")
	eq(t, render(t, "{{a}}{{a}}", map[string]any{"a": "<"}), "&lt;&lt;")
}

func TestRenderTemplatePayloads(t *testing.T) {
	for _, p := range payloads {
		data := map[string]any{"p": p}
		html := render(t, "<div>{{p}}</div>", data)
		if strings.ContainsAny(html[5:len(html)-6], `<>"'`) {
			t.Fatalf("html context leaks markup for %q: %q", p, html)
		}
		attr := render(t, "<div title={{attr:p}}>", data)
		inner := attrEntityRe.ReplaceAllString(attr[len("<div title="):len(attr)-1], "")
		if !safeAttrRe.MatchString(inner) {
			t.Fatalf("attr context unsafe for %q: %q", p, attr)
		}
		script := render(t, `<script>x = "{{js:p}}"</script>`, data)
		if n := len(regexp.MustCompile(`(?i)</?script`).FindAllString(script, -1)); n != 2 {
			t.Fatalf("js context changed script tags for %q: %q", p, script)
		}
		literal := script[len(`<script>x = "`) : len(script)-len(`"</script>`)]
		eq(t, unescapeJS(t, literal), p)
		url := render(t, "<a href={{url:p}}>", data)
		if strings.Contains(strings.ToLower(url), "javascript") {
			t.Fatalf("url context kept javascript for %q: %q", p, url)
		}
	}
}

func TestRenderTemplateErrors(t *testing.T) {
	for tmpl, want := range map[string]string{
		"{{a":               "",
		"{{raw:a}}":         "unknown context",
		"{{ }}":             "invalid path",
		"{{a b}}":           "invalid path",
		"{{a..b}}":          "invalid path",
		"{{js:a:b}}":        "invalid path",
		"{{constructor:a}}": "unknown context",
	} {
		_, err := RenderTemplate(tmpl, map[string]any{"a": 1})
		if err == nil || !strings.Contains(err.Error(), want) {
			t.Fatalf("RenderTemplate(%q) error = %v, want %q", tmpl, err, want)
		}
	}
}

type countingReader struct {
	reads []int
}

func (c *countingReader) Read(p []byte) (int, error) {
	c.reads = append(c.reads, len(p))
	for i := range p {
		p[i] = byte(i)
	}
	return len(p), nil
}

func TestGenerateNonce(t *testing.T) {
	r := &countingReader{}
	got, err := GenerateNonce(r)
	if err != nil {
		t.Fatal(err)
	}
	eq(t, got, "AAECAwQFBgcICQoLDA0ODw==")
	total := 0
	for _, n := range r.reads {
		total += n
	}
	if total != 16 {
		t.Fatalf("read %d bytes, want exactly 16", total)
	}
}

func TestGenerateNonceShortSourceAndDefault(t *testing.T) {
	if _, err := GenerateNonce(bytes.NewReader(make([]byte, 8))); err == nil {
		t.Fatal("expected error for a short source")
	}
	if _, err := GenerateNonce(bytes.NewReader(nil)); err == nil {
		t.Fatal("expected error for an empty source")
	}
	a, err := GenerateNonce(nil)
	if err != nil {
		t.Fatal(err)
	}
	b, _ := GenerateNonce(nil)
	if !regexp.MustCompile(`^[A-Za-z0-9+/]{22}==$`).MatchString(a) || a == b {
		t.Fatalf("default source gave %q and %q", a, b)
	}
}

const testNonce = "AAECAwQFBgcICQoLDA0ODw=="

func TestBuildCSP(t *testing.T) {
	got, err := BuildCSP(testNonce, CSPOptions{})
	if err != nil {
		t.Fatal(err)
	}
	eq(t, got, "default-src 'self'; script-src 'nonce-AAECAwQFBgcICQoLDA0ODw==' 'strict-dynamic'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'")

	got, err = BuildCSP(testNonce, CSPOptions{
		ImgSrc:     []string{"https://img.example.com", "data:"},
		ConnectSrc: []string{"https://api.example.com"},
		ReportURI:  "/csp-report",
	})
	if err != nil {
		t.Fatal(err)
	}
	eq(t, got, "default-src 'self'; script-src 'nonce-AAECAwQFBgcICQoLDA0ODw==' 'strict-dynamic'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; img-src 'self' https://img.example.com data:; connect-src 'self' https://api.example.com; report-uri /csp-report")

	got, err = BuildCSP(testNonce, CSPOptions{ImgSrc: []string{}, ConnectSrc: []string{}})
	if err != nil || strings.Contains(got, "img-src") || strings.Contains(got, "connect-src") {
		t.Fatalf("empty lists must add nothing: %q, %v", got, err)
	}
}

func TestBuildCSPRejectsBadNonce(t *testing.T) {
	for _, n := range []string{"", "abc", "AAECAwQFBgcICQoLDA0ODw'; script-src *", "AAECAwQFBgcICQoLDA0ODw==\n", "AAECAwQFBgcICQoLDA0ODw===", `"AAECAwQFBgcICQoLDA0ODw`} {
		if _, err := BuildCSP(n, CSPOptions{}); err == nil {
			t.Fatalf("nonce %q accepted", n)
		}
	}
}

func TestBuildCSPRejectsBadSources(t *testing.T) {
	for _, bad := range []string{"https://a.com; script-src *", "a,b", "a b", "a\r\nSet-Cookie: x=1", ""} {
		if _, err := BuildCSP(testNonce, CSPOptions{ImgSrc: []string{bad}}); err == nil {
			t.Fatalf("img-src %q accepted", bad)
		}
		if _, err := BuildCSP(testNonce, CSPOptions{ConnectSrc: []string{bad}}); err == nil {
			t.Fatalf("connect-src %q accepted", bad)
		}
		if bad == "" {
			continue // an empty report URI means "none"
		}
		if _, err := BuildCSP(testNonce, CSPOptions{ReportURI: bad}); err == nil {
			t.Fatalf("report-uri %q accepted", bad)
		}
	}
}

func TestNonceInTemplateMatchesHeader(t *testing.T) {
	nonce, err := GenerateNonce(nil)
	if err != nil {
		t.Fatal(err)
	}
	page := render(t, `<script nonce="{{attr:nonce}}">run()</script>`, map[string]any{"nonce": nonce})
	csp, err := BuildCSP(nonce, CSPOptions{})
	if err != nil {
		t.Fatal(err)
	}
	m := regexp.MustCompile(`nonce="([^"]*)"`).FindStringSubmatch(page)
	value := regexp.MustCompile(`&#x([0-9A-F]+);`).ReplaceAllStringFunc(m[1], func(s string) string {
		n, _ := strconv.ParseInt(s[3:len(s)-1], 16, 32)
		return string(rune(n))
	})
	eq(t, value, nonce)
	if !strings.Contains(csp, fmt.Sprintf("'nonce-%s'", nonce)) {
		t.Fatal("header does not contain the nonce")
	}
}
