package lesson

import "net/http"

type CORSConfig struct {
	AllowedOrigins   []string
	AllowCredentials bool
	AllowedMethods   []string
	AllowedHeaders   []string
	MaxAge           int
	ExposeHeaders    []string
}

func BuildCORSHeaders(origin, method string, cfg CORSConfig) (map[string]string, error) {
	panic("TODO: BuildCORSHeaders")
}

func SecurityHeaders(hsts bool) map[string]string { panic("TODO: SecurityHeaders") }

func IsSameOriginRequest(r *http.Request, allowedOrigins []string) bool {
	panic("TODO: IsSameOriginRequest")
}
