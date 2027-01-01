package lesson

import (
	"errors"
	"fmt"
	"reflect"
	"strings"
	"testing"
)

func TestConstructors(t *testing.T) {
	err := NotFound("user", 7)
	var app *AppError
	if !errors.As(err, &app) || app.Status != 404 || app.Code != "not_found" || err.Error() != "user 7 not found" {
		t.Fatalf("NotFound=%#v", err)
	}
	if !errors.Is(err, ErrNotFound) {
		t.Fatal("NotFound must wrap ErrNotFound")
	}
	v := Validation(FieldError{"email", "invalid"})
	if !errors.As(v, &app) || app.Status != 400 || app.Code != "validation_failed" || len(app.Fields) != 1 {
		t.Fatalf("Validation=%#v", v)
	}
	c := Conflict("email taken")
	if !errors.As(c, &app) || app.Status != 409 || app.Code != "conflict" || c.Error() != "email taken" {
		t.Fatalf("Conflict=%#v", c)
	}
}

func TestWrappedErrorsStillMap(t *testing.T) {
	err := fmt.Errorf("handler: %w", fmt.Errorf("load order: %w", NotFound("order", "o1")))
	status, body := ToErrorResponse(err)
	want := map[string]any{"error": map[string]any{"code": "not_found", "message": "order o1 not found"}}
	if status != 404 || !reflect.DeepEqual(body, want) {
		t.Fatalf("status=%d body=%v", status, body)
	}
	if !errors.Is(err, ErrNotFound) {
		t.Fatal("errors.Is must see through the wrapping")
	}
}

func TestValidationBodyIncludesFields(t *testing.T) {
	fields := []FieldError{{"name", "required"}}
	status, body := ToErrorResponse(Validation(fields...))
	want := map[string]any{"error": map[string]any{"code": "validation_failed", "message": "validation failed", "fields": fields}}
	if status != 400 || !reflect.DeepEqual(body, want) {
		t.Fatalf("status=%d body=%v", status, body)
	}
}

func TestUnexpectedErrorsDoNotLeak(t *testing.T) {
	status, body := ToErrorResponse(errors.New("password=hunter2 in SQL"))
	want := map[string]any{"error": map[string]any{"code": "internal", "message": "Internal Server Error"}}
	if status != 500 || !reflect.DeepEqual(body, want) || strings.Contains(fmt.Sprint(body), "hunter2") {
		t.Fatalf("status=%d body=%v", status, body)
	}
}

func TestUnwrapExposesTheCause(t *testing.T) {
	cause := errors.New("db timeout")
	err := &AppError{Code: "unavailable", Status: 503, Message: "try later", Err: cause}
	if !errors.Is(err, cause) || errors.Unwrap(err) != cause {
		t.Fatal("Unwrap must return Err")
	}
}
