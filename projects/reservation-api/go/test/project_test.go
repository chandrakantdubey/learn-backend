package reservationapi

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"reflect"
	"regexp"
	"sort"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

var tokens = map[string]string{"tok_ann": "ann", "tok_bo": "bo"}

var keyCounter atomic.Int64

// resp is a decoded response. body is nil when the payload was not JSON.
type resp struct {
	status  int
	headers http.Header
	body    map[string]any
}

func (r resp) errCode() string {
	e, _ := r.body["error"].(map[string]any)
	code, _ := e["code"].(string)
	return code
}

func (r resp) data() []any {
	d, _ := r.body["data"].([]any)
	return d
}

type api struct {
	t      *testing.T
	app    *App
	server *httptest.Server
	client *http.Client
}

var lamp = []Item{{SKU: "lamp", Name: "Desk lamp", Quantity: 8}}

func boot(t *testing.T, items ...Item) *api {
	t.Helper()
	app := NewApp(tokens)
	for _, it := range items {
		if err := app.AddItem(it); err != nil {
			t.Fatalf("AddItem(%v): %v", it, err)
		}
	}
	srv := httptest.NewServer(app.Handler()) // 127.0.0.1, port 0
	t.Cleanup(srv.Close)
	tr := &http.Transport{}
	t.Cleanup(tr.CloseIdleConnections)
	return &api{t: t, app: app, server: srv, client: &http.Client{Timeout: 10 * time.Second, Transport: tr}}
}

type opts struct {
	token   string // default tok_ann; "none" sends no Authorization header
	body    any    // nil: no body. string: sent as is. otherwise JSON-encoded
	hasBody bool
	key     string
	headers map[string]string
}

func (a *api) call(method, path string, o opts) resp {
	a.t.Helper()
	var reader io.Reader
	if o.hasBody {
		switch b := o.body.(type) {
		case string:
			reader = strings.NewReader(b)
		default:
			raw, err := json.Marshal(b)
			if err != nil {
				a.t.Error(err)
			}
			reader = strings.NewReader(string(raw))
		}
	}
	req, err := http.NewRequest(method, a.server.URL+path, reader)
	if err != nil {
		a.t.Error(err)
		return resp{}
	}
	token := o.token
	if token == "" {
		token = "tok_ann"
	}
	if token != "none" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	if o.hasBody {
		req.Header.Set("Content-Type", "application/json")
	}
	if o.key != "" {
		req.Header.Set("Idempotency-Key", o.key)
	}
	for k, v := range o.headers {
		req.Header.Set(k, v)
	}
	res, err := a.client.Do(req)
	if err != nil {
		a.t.Errorf("%s %s: %v", method, path, err)
		return resp{}
	}
	defer res.Body.Close()
	raw, _ := io.ReadAll(res.Body)
	var parsed map[string]any
	_ = json.Unmarshal(raw, &parsed)
	return resp{status: res.StatusCode, headers: res.Header, body: parsed}
}

func get(a *api, path string) resp { return a.call("GET", path, opts{}) }

func (a *api) reserve(body any, o opts) resp {
	o.body, o.hasBody = body, true
	if o.key == "" {
		o.key = fmt.Sprintf("k%d", keyCounter.Add(1))
	}
	return a.call("POST", "/v1/reservations", o)
}

func (a *api) post(body any, key, token string) resp {
	return a.call("POST", "/v1/reservations", opts{body: body, hasBody: true, key: key, token: token})
}

func (a *api) available(sku string) int {
	a.t.Helper()
	for _, it := range get(a, "/v1/items?limit=100").data() {
		m := it.(map[string]any)
		if m["sku"] == sku {
			return int(m["available"].(float64))
		}
	}
	a.t.Fatalf("no item %s", sku)
	return -1
}

// parallel runs fn n times concurrently and returns the results in start order.
func parallel(n int, fn func() resp) []resp {
	out := make([]resp, n)
	var wg sync.WaitGroup
	for i := 0; i < n; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			out[i] = fn()
		}()
	}
	wg.Wait()
	return out
}

func eq(t *testing.T, got, want any, what string) {
	t.Helper()
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("%s: got %#v, want %#v", what, got, want)
	}
}

func num(v any) int { f, _ := v.(float64); return int(f) }

// ---------------------------------------------------------------- tests

func TestHealthCheckNeedsNoAuthentication(t *testing.T) {
	defer guard(t)
	a := boot(t, lamp...)
	r := a.call("GET", "/healthz", opts{token: "none"})
	eq(t, r.status, 200, "status")
	eq(t, r.body, map[string]any{"status": "ok"}, "body")
}

func TestAuthenticationMissingMalformedAndUnknownTokensAre401(t *testing.T) {
	defer guard(t)
	a := boot(t, lamp...)
	eq(t, a.call("GET", "/v1/items", opts{token: "none"}).status, 401, "missing")
	eq(t, a.call("GET", "/v1/items", opts{token: "nope"}).status, 401, "unknown")
	eq(t, a.call("GET", "/v1/items", opts{token: "none", headers: map[string]string{"Authorization": "Basic abc"}}).status, 401, "basic")
	eq(t, a.call("GET", "/v1/items", opts{token: "__proto__"}).status, 401, "__proto__")
	eq(t, a.call("GET", "/v1/items", opts{token: "none"}).errCode(), "unauthenticated", "code")
}

func TestRoutingUnknownPathIs404WrongMethodIs405WithAllow(t *testing.T) {
	defer guard(t)
	a := boot(t, lamp...)
	eq(t, get(a, "/v1/nothing").status, 404, "unknown path")
	r := a.call("DELETE", "/v1/reservations", opts{})
	eq(t, r.status, 405, "status")
	allow := r.headers.Get("Allow")
	if !strings.Contains(allow, "GET") || !strings.Contains(allow, "POST") {
		t.Fatalf("Allow = %q", allow)
	}
}

func TestReservingReducesAvailabilityAndReturnsTheReservation(t *testing.T) {
	defer guard(t)
	a := boot(t, lamp...)
	r := a.reserve(map[string]any{"sku": "lamp", "quantity": 3}, opts{})
	eq(t, r.status, 201, "status")
	id := num(r.body["id"])
	if id < 1 {
		t.Fatalf("id = %v", r.body["id"])
	}
	eq(t, r.body, map[string]any{"id": float64(id), "sku": "lamp", "quantity": float64(3), "status": "active"}, "body")
	eq(t, r.headers.Get("Location"), fmt.Sprintf("/v1/reservations/%d", id), "Location")
	eq(t, a.available("lamp"), 5, "available")
	got := get(a, fmt.Sprintf("/v1/reservations/%d", id))
	eq(t, got.body, r.body, "GET body")
}

func TestValidationRejectsBadInputWithoutTouchingStock(t *testing.T) {
	defer guard(t)
	a := boot(t, lamp...)
	bad := []any{
		map[string]any{"sku": "lamp", "quantity": 0}, map[string]any{"sku": "lamp", "quantity": -1},
		map[string]any{"sku": "lamp", "quantity": 1.5}, map[string]any{"sku": "lamp", "quantity": "2"},
		map[string]any{"sku": "lamp", "quantity": 11}, map[string]any{"sku": "lamp"},
		map[string]any{"sku": "", "quantity": 1}, map[string]any{"sku": 5, "quantity": 1},
		map[string]any{"quantity": 1}, map[string]any{"sku": "lamp", "quantity": true},
		nil, []any{}, "text",
	}
	for _, body := range bad {
		raw, _ := json.Marshal(body)
		if s, ok := body.(string); ok {
			raw = []byte(s) // the JavaScript suite sends the bare text, which is not JSON
		}
		r := a.reserve(string(raw), opts{})
		if r.status != 400 {
			t.Fatalf("%s: status %d, want 400", raw, r.status)
		}
		eq(t, r.errCode(), "validation_failed", string(raw)+" code")
	}
	eq(t, a.call("POST", "/v1/reservations", opts{body: "{not json", hasBody: true, key: "x"}).status, 400, "broken JSON")
	eq(t, a.available("lamp"), 8, "available")
}

func TestUnknownSkuIs404InsufficientStockIs409AndCreatesNothing(t *testing.T) {
	defer guard(t)
	a := boot(t, lamp...)
	eq(t, a.reserve(map[string]any{"sku": "ghost", "quantity": 1}, opts{}).errCode(), "item_not_found", "ghost")
	a.reserve(map[string]any{"sku": "lamp", "quantity": 6}, opts{})
	over := a.reserve(map[string]any{"sku": "lamp", "quantity": 3}, opts{})
	eq(t, over.status, 409, "status")
	eq(t, over.errCode(), "insufficient_stock", "code")
	eq(t, a.available("lamp"), 2, "available")
	eq(t, len(get(a, "/v1/reservations").data()), 1, "reservations")
}

func TestContentTypeAndBodySizeLimits(t *testing.T) {
	defer guard(t)
	a := boot(t, lamp...)
	big, _ := json.Marshal(map[string]any{"sku": "lamp", "quantity": 1, "pad": strings.Repeat("x", 20_000)})
	eq(t, a.call("POST", "/v1/reservations", opts{body: string(big), hasBody: true, key: "big"}).status, 413, "too large")
	eq(t, a.available("lamp"), 8, "available")
}

func TestANonJSONContentTypeIs415(t *testing.T) {
	defer guard(t)
	a := boot(t)
	req, _ := http.NewRequest("POST", a.server.URL+"/v1/reservations", strings.NewReader(`{"sku":"lamp","quantity":1}`))
	req.Header.Set("Authorization", "Bearer tok_ann")
	req.Header.Set("Content-Type", "text/plain")
	req.Header.Set("Idempotency-Key", "k")
	res, err := a.client.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	eq(t, res.StatusCode, 415, "status")
}

func TestAnIdempotencyKeyIsRequired(t *testing.T) {
	defer guard(t)
	a := boot(t, lamp...)
	r := a.call("POST", "/v1/reservations", opts{body: map[string]any{"sku": "lamp", "quantity": 1}, hasBody: true})
	eq(t, r.status, 400, "status")
	eq(t, r.errCode(), "idempotency_key_required", "code")
}

func TestIdempotencySameKeyAndRequestReplaysOneReservation(t *testing.T) {
	defer guard(t)
	a := boot(t, lamp...)
	body := map[string]any{"sku": "lamp", "quantity": 2}
	first := a.post(body, "same", "")
	second := a.post(body, "same", "")
	eq(t, first.status, 201, "first status")
	eq(t, second.status, 201, "second status")
	eq(t, second.body, first.body, "replayed body")
	eq(t, second.headers.Get("Idempotent-Replay"), "true", "replay header")
	eq(t, first.headers.Get("Idempotent-Replay"), "", "first has no replay header")
	eq(t, a.available("lamp"), 6, "available")
	eq(t, len(get(a, "/v1/reservations").data()), 1, "reservations")
}

func TestIdempotencyConcurrentDuplicatesCreateExactlyOneReservation(t *testing.T) {
	defer guard(t)
	a := boot(t, lamp...)
	results := parallel(10, func() resp {
		return a.post(map[string]any{"sku": "lamp", "quantity": 1}, "dup", "")
	})
	ids := map[int]bool{}
	for _, r := range results {
		eq(t, r.status, 201, "status")
		ids[num(r.body["id"])] = true
	}
	eq(t, len(ids), 1, "distinct ids")
	eq(t, a.available("lamp"), 7, "available")
}

func TestIdempotencySameKeyDifferentRequestIs422KeysArePerUser(t *testing.T) {
	defer guard(t)
	a := boot(t, lamp...)
	a.post(map[string]any{"sku": "lamp", "quantity": 1}, "k", "")
	diff := a.post(map[string]any{"sku": "lamp", "quantity": 2}, "k", "")
	eq(t, diff.status, 422, "status")
	eq(t, diff.errCode(), "idempotency_key_reuse", "code")
	other := a.post(map[string]any{"sku": "lamp", "quantity": 2}, "k", "tok_bo")
	eq(t, other.status, 201, "another user may reuse the key string")
	eq(t, a.available("lamp"), 5, "available")
}

func TestIdempotencyAFailedAttemptIsNotRememberedSoTheKeyCanBeRetried(t *testing.T) {
	defer guard(t)
	a := boot(t, Item{SKU: "lamp", Name: "Lamp", Quantity: 1})
	a.post(map[string]any{"sku": "lamp", "quantity": 1}, "a", "")
	failed := a.post(map[string]any{"sku": "lamp", "quantity": 1}, "retry-me", "tok_bo")
	eq(t, failed.status, 409, "failed status")
	a.call("POST", "/v1/reservations/1/cancel", opts{})
	retried := a.post(map[string]any{"sku": "lamp", "quantity": 1}, "retry-me", "tok_bo")
	eq(t, retried.status, 201, "retried status")
	eq(t, a.available("lamp"), 0, "available")
}

func TestConcurrency25RacingRequestsFor5UnitsSellExactly5(t *testing.T) {
	defer guard(t)
	a := boot(t, Item{SKU: "rare", Name: "Rare", Quantity: 5})
	results := parallel(25, func() resp { return a.reserve(map[string]any{"sku": "rare", "quantity": 1}, opts{}) })
	ok, conflict := 0, 0
	for _, r := range results {
		switch r.status {
		case 201:
			ok++
		case 409:
			conflict++
		}
	}
	eq(t, ok, 5, "201 count")
	eq(t, conflict, 20, "409 count")
	eq(t, a.available("rare"), 0, "available")
	eq(t, len(get(a, "/v1/reservations?limit=100").data()), 5, "reservations")
}

func TestOwnerIsolationOtherUsersGet404AndNothingChanges(t *testing.T) {
	defer guard(t)
	a := boot(t, lamp...)
	mine := a.reserve(map[string]any{"sku": "lamp", "quantity": 2}, opts{}).body
	path := fmt.Sprintf("/v1/reservations/%d", num(mine["id"]))
	eq(t, a.call("GET", path, opts{token: "tok_bo"}).status, 404, "get by other user")
	eq(t, a.call("POST", path+"/cancel", opts{token: "tok_bo"}).status, 404, "cancel by other user")
	eq(t, len(a.call("GET", "/v1/reservations", opts{token: "tok_bo"}).data()), 0, "other user's list")
	eq(t, get(a, path).body["status"], "active", "status")
	eq(t, a.available("lamp"), 6, "available")
}

func TestCancelRestoresStockExactlyOnceEvenWhenRepeatedOrConcurrent(t *testing.T) {
	defer guard(t)
	a := boot(t, lamp...)
	r := a.reserve(map[string]any{"sku": "lamp", "quantity": 4}, opts{}).body
	cancel := fmt.Sprintf("/v1/reservations/%d/cancel", num(r["id"]))
	eq(t, a.available("lamp"), 4, "available after reserve")
	for _, x := range parallel(6, func() resp { return a.call("POST", cancel, opts{}) }) {
		eq(t, x.status, 200, "cancel status")
		eq(t, x.body["status"], "cancelled", "cancel body")
	}
	eq(t, a.available("lamp"), 8, "available after cancels")
	again := a.call("POST", cancel, opts{})
	eq(t, again.body["status"], "cancelled", "repeat status")
	eq(t, a.available("lamp"), 8, "available after repeat")
	eq(t, a.call("POST", "/v1/reservations/9999/cancel", opts{}).status, 404, "unknown id")
}

func TestInvariantAvailablePlusActiveReservationsEqualsTotalAfterAMixedWorkload(t *testing.T) {
	defer guard(t)
	a := boot(t, Item{SKU: "a", Name: "A", Quantity: 20})
	var made []int
	for i := 0; i < 8; i++ {
		r := a.reserve(map[string]any{"sku": "a", "quantity": 1 + i%3}, opts{})
		made = append(made, num(r.body["id"]))
	}
	for i, id := range made {
		if i%2 == 0 {
			a.call("POST", fmt.Sprintf("/v1/reservations/%d/cancel", id), opts{})
		}
	}
	parallel(10, func() resp { return a.reserve(map[string]any{"sku": "a", "quantity": 5}, opts{}) })
	active := 0
	for _, x := range get(a, "/v1/reservations?limit=100").data() {
		m := x.(map[string]any)
		if m["status"] == "active" {
			active += num(m["quantity"])
		}
	}
	available := a.available("a")
	eq(t, available+active, 20, "available + active")
	if available < 0 {
		t.Fatalf("available = %d", available)
	}
}

func TestItemsArePaginatedBySkuWithAnOpaqueCursor(t *testing.T) {
	defer guard(t)
	var items []Item
	for i := 0; i < 5; i++ {
		items = append(items, Item{SKU: fmt.Sprintf("s%d", i), Name: fmt.Sprintf("Item %d", i), Quantity: 1})
	}
	a := boot(t, items...)
	var seen []string
	after := ""
	for guard := 0; guard < 10; guard++ {
		path := "/v1/items?limit=2"
		if after != "" {
			path += "&after=" + after
		}
		page := get(a, path)
		eq(t, page.status, 200, "page status")
		if len(page.data()) > 2 {
			t.Fatalf("page too large: %d", len(page.data()))
		}
		for _, it := range page.data() {
			seen = append(seen, it.(map[string]any)["sku"].(string))
		}
		next, _ := page.body["nextCursor"].(string)
		if next == "" {
			break
		}
		after = next
	}
	eq(t, seen, []string{"s0", "s1", "s2", "s3", "s4"}, "skus")
	for _, q := range []string{"limit=0", "limit=101", "limit=abc", "after=%%%", "after=bm90LWpzb24"} {
		eq(t, get(a, "/v1/items?"+q).status, 400, q)
	}
}

func TestReservationListIsScopedToTheCallerAndPaginatedById(t *testing.T) {
	defer guard(t)
	a := boot(t, Item{SKU: "lamp", Name: "Lamp", Quantity: 50})
	for i := 0; i < 5; i++ {
		a.reserve(map[string]any{"sku": "lamp", "quantity": 1}, opts{})
	}
	a.reserve(map[string]any{"sku": "lamp", "quantity": 1}, opts{token: "tok_bo"})
	p1 := get(a, "/v1/reservations?limit=3")
	eq(t, len(p1.data()), 3, "page 1 size")
	cursor, _ := p1.body["nextCursor"].(string)
	if cursor == "" {
		t.Fatal("page 1 has no cursor")
	}
	p2 := get(a, "/v1/reservations?limit=3&after="+cursor)
	eq(t, len(p2.data()), 2, "page 2 size")
	if p2.body["nextCursor"] != nil {
		t.Fatalf("page 2 nextCursor = %v, want null", p2.body["nextCursor"])
	}
	var ids []int
	for _, x := range append(p1.data(), p2.data()...) {
		ids = append(ids, num(x.(map[string]any)["id"]))
	}
	if !sort.IntsAreSorted(ids) {
		t.Fatalf("ids not ascending: %v", ids)
	}
	eq(t, len(a.call("GET", "/v1/reservations", opts{token: "tok_bo"}).data()), 1, "other user's list")
}

func TestErrorsNeverLeakInternals(t *testing.T) {
	defer guard(t)
	a := boot(t, lamp...)
	r := get(a, "/v1/reservations/abc")
	eq(t, r.status, 404, "status")
	raw, _ := json.Marshal(r.body)
	if regexp.MustCompile(`(?i)SQLITE|at .*\.go|stack|goroutine|panic`).Match(raw) {
		t.Fatalf("leaky error: %s", raw)
	}
}
