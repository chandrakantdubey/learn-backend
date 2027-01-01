package lesson

import "io"

func EscapeHTML(s string) string {
	panic("TODO: EscapeHTML")
}

func EscapeAttr(s string) string {
	panic("TODO: EscapeAttr")
}

func EscapeJSString(s string) string {
	panic("TODO: EscapeJSString")
}

// SafeURL returns the cleaned URL and true when it is allowed.
func SafeURL(url string) (string, bool) {
	panic("TODO: SafeURL")
}

func RenderTemplate(tmpl string, data map[string]any) (string, error) {
	panic("TODO: RenderTemplate")
}

// GenerateNonce reads 16 bytes from r (crypto/rand.Reader when r is nil)
// and returns them Base64-encoded.
func GenerateNonce(r io.Reader) (string, error) {
	panic("TODO: GenerateNonce")
}

type CSPOptions struct {
	ImgSrc     []string
	ConnectSrc []string
	ReportURI  string // empty means no report-uri
}

func BuildCSP(nonce string, opts CSPOptions) (string, error) {
	panic("TODO: BuildCSP")
}
