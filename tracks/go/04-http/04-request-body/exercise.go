package lesson

import "net/http"

type HTTPError struct {
	Status int
	Code   string
}

func (e *HTTPError) Error() string { return e.Code }

func ReadJSONBody(w http.ResponseWriter, r *http.Request, limit int64, dst any) error {
	panic("TODO: ReadJSONBody")
}
