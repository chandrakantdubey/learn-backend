package lesson

import (
	"net/http/httptest"
	"reflect"
	"testing"
)

var cfg = CORSConfig{AllowedOrigins: []string{"https://app.example.com"}, AllowCredentials: true}

func cors(t *testing.T, origin, method string, c CORSConfig) map[string]string {
	t.Helper()
	h, err := BuildCORSHeaders(origin, method, c)
	if err != nil {
		t.Fatal(err)
	}
	return h
}

func TestNotACORSRequest(t *testing.T) {
	if h := cors(t, "", "GET", cfg); h == nil || len(h) != 0 {
		t.Fatalf("h=%#v", h)
	}
}

func TestDisallowedOriginsOnlyGetVary(t *testing.T) {
	for _, o := range []string{"https://evil.com", "https://app.example.com.evil.com", "null", "http://app.example.com"} {
		if h := cors(t, o, "GET", cfg); !reflect.DeepEqual(h, map[string]string{"Vary": "Origin"}) {
			t.Fatalf("%s: %v", o, h)
		}
	}
}

func TestAllowedOrigin(t *testing.T) {
	want := map[string]string{"Access-Control-Allow-Origin": "https://app.example.com", "Vary": "Origin", "Access-Control-Allow-Credentials": "true"}
	if h := cors(t, "https://app.example.com", "GET", cfg); !reflect.DeepEqual(h, want) {
		t.Fatalf("h=%v", h)
	}
}

func TestPreflight(t *testing.T) {
	c := cfg
	c.MaxAge = 60
	c.ExposeHeaders = []string{"x-request-id", "etag"}
	h := cors(t, "https://app.example.com", "OPTIONS", c)
	if h["Access-Control-Allow-Methods"] != "GET, POST, PUT, PATCH, DELETE" || h["Access-Control-Allow-Headers"] != "content-type, authorization" ||
		h["Access-Control-Max-Age"] != "60" || h["Access-Control-Expose-Headers"] != "x-request-id, etag" {
		t.Fatalf("h=%v", h)
	}
}

func TestWildcard(t *testing.T) {
	if h := cors(t, "https://any.dev", "GET", CORSConfig{AllowedOrigins: []string{"*"}}); !reflect.DeepEqual(h, map[string]string{"Access-Control-Allow-Origin": "*"}) {
		t.Fatalf("h=%v", h)
	}
	if _, err := BuildCORSHeaders("", "GET", CORSConfig{AllowedOrigins: []string{"*"}, AllowCredentials: true}); err == nil {
		t.Fatal("wildcard with credentials must be an error")
	}
}

func TestSecurityHeaders(t *testing.T) {
	h := SecurityHeaders(false)
	if h["X-Content-Type-Options"] != "nosniff" || h["X-Frame-Options"] != "DENY" || h["Referrer-Policy"] != "no-referrer" ||
		h["Content-Security-Policy"] != "default-src 'none'; frame-ancestors 'none'" || h["Cross-Origin-Resource-Policy"] != "same-origin" {
		t.Fatalf("h=%v", h)
	}
	if _, ok := h["Strict-Transport-Security"]; ok {
		t.Fatal("no HSTS by default")
	}
	if SecurityHeaders(true)["Strict-Transport-Security"] != "max-age=31536000; includeSubDomains" {
		t.Fatal("HSTS value wrong")
	}
}

func TestCSRFCheck(t *testing.T) {
	allowed := []string{"https://app.example.com"}
	req := func(method string, headers map[string]string) bool {
		r := httptest.NewRequest(method, "/", nil)
		for k, v := range headers {
			r.Header.Set(k, v)
		}
		return IsSameOriginRequest(r, allowed)
	}
	if !req("GET", map[string]string{"Sec-Fetch-Site": "cross-site"}) || !req("OPTIONS", nil) {
		t.Fatal("safe methods are always allowed")
	}
	if !req("POST", map[string]string{"Sec-Fetch-Site": "same-origin"}) || !req("POST", map[string]string{"Sec-Fetch-Site": "none"}) {
		t.Fatal("same-origin fetch metadata must pass")
	}
	if req("POST", map[string]string{"Sec-Fetch-Site": "same-site", "Origin": "https://app.example.com"}) || req("DELETE", map[string]string{"Sec-Fetch-Site": "cross-site"}) {
		t.Fatal("fetch metadata wins over Origin")
	}
	if !req("POST", map[string]string{"Origin": "https://app.example.com"}) || req("POST", map[string]string{"Origin": "https://evil.com"}) || req("PUT", nil) {
		t.Fatal("Origin fallback or missing headers wrong")
	}
}
