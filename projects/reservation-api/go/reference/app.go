// Package reservationapi is an HTTP service that reserves limited inventory without overselling.
//
// The store is in memory and guarded by one mutex: every request that reads or changes
// stock runs inside one critical section, which gives the same atomicity as a database
// transaction (standard library only, so no SQLite driver).
package reservationapi

import (
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math"
	"net/http"
	"net/url"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"sync"
)

// MaxBody is the request body limit in bytes.
const MaxBody = 16 * 1024

// Item is administrative seed data.
type Item struct {
	SKU      string
	Name     string
	Quantity int
}

type item struct {
	sku, name        string
	total, available int
}

type reservation struct {
	ID       int    `json:"id"`
	SKU      string `json:"sku"`
	Quantity int    `json:"quantity"`
	Status   string `json:"status"`
	user     string
}

type idemKey struct{ user, key string }

type idemRecord struct {
	fingerprint   string
	reservationID int
}

// App is the service. Use NewApp.
type App struct {
	tokens map[string]string

	mu           sync.Mutex
	items        map[string]*item
	reservations []*reservation // reservation i has id i+1
	keys         map[idemKey]idemRecord
}

// NewApp creates an empty service. tokens maps bearer tokens to user ids.
func NewApp(tokens map[string]string) *App {
	return &App{
		tokens: tokens,
		items:  map[string]*item{},
		keys:   map[idemKey]idemRecord{},
	}
}

// AddItem seeds stock: total = available = Quantity. It fails on a duplicate SKU or a negative quantity.
func (a *App) AddItem(it Item) error {
	a.mu.Lock()
	defer a.mu.Unlock()
	if it.Quantity < 0 {
		return errors.New("quantity must not be negative")
	}
	if _, ok := a.items[it.SKU]; ok {
		return fmt.Errorf("item %q already exists", it.SKU)
	}
	a.items[it.SKU] = &item{sku: it.SKU, name: it.Name, total: it.Quantity, available: it.Quantity}
	return nil
}

// Handler returns the HTTP handler.
func (a *App) Handler() http.Handler { return http.HandlerFunc(a.serve) }

// ---------------------------------------------------------------- errors and responses

type httpError struct {
	status  int
	code    string
	message string
	headers map[string]string
}

func (e *httpError) Error() string { return e.message }

func fail(status int, code, message string) *httpError {
	return &httpError{status: status, code: code, message: message}
}

type result struct {
	status  int
	body    any
	headers map[string]string
}

type ctx struct {
	r    *http.Request
	w    http.ResponseWriter
	user string
	body any // decoded JSON for routes that read a body
}

type route struct {
	method   string
	pattern  *regexp.Regexp
	noAuth   bool
	needBody bool
	fn       func(c *ctx, m []string) (result, error)
}

func (a *App) routes() []route {
	return []route{
		{method: "GET", pattern: regexp.MustCompile(`^/healthz$`), noAuth: true, fn: a.health},
		{method: "GET", pattern: regexp.MustCompile(`^/v1/items$`), fn: a.listItems},
		{method: "POST", pattern: regexp.MustCompile(`^/v1/reservations$`), needBody: true, fn: a.create},
		{method: "GET", pattern: regexp.MustCompile(`^/v1/reservations$`), fn: a.listReservations},
		{method: "GET", pattern: regexp.MustCompile(`^/v1/reservations/([0-9]+)$`), fn: a.getReservation},
		{method: "POST", pattern: regexp.MustCompile(`^/v1/reservations/([0-9]+)/cancel$`), fn: a.cancel},
	}
}

func (a *App) serve(w http.ResponseWriter, r *http.Request) {
	res, err := a.dispatch(w, r)
	if err != nil {
		var he *httpError
		if errors.As(err, &he) {
			res = result{status: he.status, headers: he.headers,
				body: map[string]any{"error": map[string]string{"code": he.code, "message": he.message}}}
		} else {
			res = result{status: 500, body: map[string]any{"error": map[string]string{"code": "internal", "message": "Internal Server Error"}}}
		}
	}
	payload, _ := json.Marshal(res.body)
	h := w.Header()
	h.Set("Content-Type", "application/json; charset=utf-8")
	h.Set("Content-Length", strconv.Itoa(len(payload)))
	for k, v := range res.headers {
		h.Set(k, v)
	}
	w.WriteHeader(res.status)
	if r.Method != http.MethodHead {
		_, _ = w.Write(payload)
	}
}

func (a *App) dispatch(w http.ResponseWriter, r *http.Request) (result, error) {
	path := r.URL.Path
	var candidates []route
	for _, rt := range a.routes() {
		if rt.pattern.MatchString(path) {
			candidates = append(candidates, rt)
		}
	}
	if len(candidates) == 0 {
		return result{}, fail(404, "not_found", "No such route")
	}
	var chosen *route
	var methods []string
	for i := range candidates {
		methods = append(methods, candidates[i].method)
		if chosen == nil && candidates[i].method == r.Method {
			chosen = &candidates[i]
		}
	}
	if chosen == nil {
		e := fail(405, "method_not_allowed", r.Method+" not allowed")
		e.headers = map[string]string{"Allow": strings.Join(methods, ", ")}
		return result{}, e
	}
	c := &ctx{r: r, w: w}
	if !chosen.noAuth {
		user, err := a.authenticate(r)
		if err != nil {
			return result{}, err
		}
		c.user = user
	}
	if chosen.needBody {
		body, err := readJSON(w, r)
		if err != nil {
			return result{}, err
		}
		c.body = body
	}
	return chosen.fn(c, chosen.pattern.FindStringSubmatch(path)[1:])
}

var bearer = regexp.MustCompile(`^Bearer (\S+)$`)
var jsonType = regexp.MustCompile(`(?i)^application/json(\s*;|$)`)

func (a *App) authenticate(r *http.Request) (string, error) {
	if m := bearer.FindStringSubmatch(r.Header.Get("Authorization")); m != nil {
		if user, ok := a.tokens[m[1]]; ok && user != "" {
			return user, nil
		}
	}
	return "", fail(401, "unauthenticated", "Missing or invalid bearer token")
}

func readJSON(w http.ResponseWriter, r *http.Request) (any, error) {
	if !jsonType.MatchString(r.Header.Get("Content-Type")) {
		return nil, fail(415, "unsupported_media_type", "Content-Type must be application/json")
	}
	raw, err := io.ReadAll(http.MaxBytesReader(w, r.Body, MaxBody))
	if err != nil {
		var tooBig *http.MaxBytesError
		if errors.As(err, &tooBig) {
			return nil, fail(413, "payload_too_large", "Request body too large")
		}
		return nil, fail(400, "validation_failed", "Body must be valid JSON")
	}
	dec := json.NewDecoder(strings.NewReader(string(raw)))
	dec.UseNumber()
	var v any
	if err := dec.Decode(&v); err != nil {
		return nil, fail(400, "validation_failed", "Body must be valid JSON")
	}
	if _, err := dec.Token(); err != io.EOF { // trailing data after the value
		return nil, fail(400, "validation_failed", "Body must be valid JSON")
	}
	return v, nil
}

// ---------------------------------------------------------------- pagination

func encodeCursor[T string | int](v T) string {
	raw, _ := json.Marshal(map[string]T{"v": v})
	return base64.RawURLEncoding.EncodeToString(raw)
}

var cursorAlphabet = regexp.MustCompile(`^[A-Za-z0-9_-]*$`)

func decodeCursor(cursor string) (any, error) {
	bad := fail(400, "invalid_query", "after is not a valid cursor")
	if !cursorAlphabet.MatchString(cursor) {
		return nil, bad
	}
	raw, err := base64.RawURLEncoding.DecodeString(cursor)
	if err != nil {
		return nil, bad
	}
	var wrapper struct {
		V any `json:"v"`
	}
	dec := json.NewDecoder(strings.NewReader(string(raw)))
	dec.UseNumber()
	if err := dec.Decode(&wrapper); err != nil {
		return nil, bad
	}
	switch v := wrapper.V.(type) {
	case string:
		return v, nil
	case json.Number:
		n, err := v.Int64()
		if err != nil {
			return nil, bad
		}
		return int(n), nil
	}
	return nil, bad
}

// queryValue returns the first value of a query parameter. Unlike url.Values it keeps
// parameters whose value has a bad percent escape, as the raw text.
func queryValue(rawQuery, name string) (string, bool) {
	for _, pair := range strings.Split(rawQuery, "&") {
		k, v, _ := strings.Cut(pair, "=")
		if dk, err := url.QueryUnescape(k); err == nil {
			k = dk
		}
		if k != name {
			continue
		}
		if dv, err := url.QueryUnescape(v); err == nil {
			v = dv
		}
		return v, true
	}
	return "", false
}

// pageParams returns the limit and the decoded cursor (nil when absent).
func pageParams(c *ctx) (int, any, error) {
	limit := 20
	if raw, ok := queryValue(c.r.URL.RawQuery, "limit"); ok {
		n, err := strconv.Atoi(raw)
		if err != nil || raw == "" || raw[0] == '+' || raw[0] == '-' || n < 1 || n > 100 {
			return 0, nil, fail(400, "invalid_query", "limit must be an integer between 1 and 100")
		}
		limit = n
	}
	var after any
	if raw, ok := queryValue(c.r.URL.RawQuery, "after"); ok {
		v, err := decodeCursor(raw)
		if err != nil {
			return 0, nil, err
		}
		after = v
	}
	return limit, after, nil
}

// ---------------------------------------------------------------- handlers

func (a *App) health(c *ctx, _ []string) (result, error) {
	return result{status: 200, body: map[string]string{"status": "ok"}}, nil
}

type itemView struct {
	SKU       string `json:"sku"`
	Name      string `json:"name"`
	Available int    `json:"available"`
}

func (a *App) listItems(c *ctx, _ []string) (result, error) {
	limit, after, err := pageParams(c)
	if err != nil {
		return result{}, err
	}
	afterSKU := ""
	if after != nil {
		s, ok := after.(string)
		if !ok {
			return result{}, fail(400, "invalid_query", "after is not a valid cursor")
		}
		afterSKU = s
	}
	a.mu.Lock()
	var rows []itemView
	for _, it := range a.items {
		if it.sku > afterSKU {
			rows = append(rows, itemView{it.sku, it.name, it.available})
		}
	}
	a.mu.Unlock()
	sort.Slice(rows, func(i, j int) bool { return rows[i].SKU < rows[j].SKU })
	data := []itemView{}
	var next *string
	if len(rows) > limit {
		cur := encodeCursor(rows[limit-1].SKU)
		next = &cur
		rows = rows[:limit]
	}
	data = append(data, rows...)
	return result{status: 200, body: map[string]any{"data": data, "nextCursor": next}}, nil
}

func (a *App) create(c *ctx, _ []string) (result, error) {
	key := c.r.Header.Get("Idempotency-Key")
	if key == "" || len(key) > 200 {
		return result{}, fail(400, "idempotency_key_required", "Idempotency-Key header is required")
	}
	sku, quantity, ok := parseCreate(c.body)
	if !ok {
		return result{}, fail(400, "validation_failed", "sku must be a non-empty string and quantity an integer between 1 and 10")
	}
	fp, _ := json.Marshal([]any{sku, quantity})
	sum := sha256.Sum256(fp)
	fingerprint := hex.EncodeToString(sum[:])

	a.mu.Lock() // the check and the decrement are one critical section
	defer a.mu.Unlock()
	ik := idemKey{c.user, key}
	if prior, ok := a.keys[ik]; ok {
		if prior.fingerprint != fingerprint {
			return result{}, fail(422, "idempotency_key_reuse", "Idempotency-Key was used with a different request")
		}
		r := a.reservations[prior.reservationID-1]
		return result{status: 201, body: *r, headers: map[string]string{
			"Idempotent-Replay": "true", "Location": fmt.Sprintf("/v1/reservations/%d", r.ID)}}, nil
	}
	it, exists := a.items[sku]
	if !exists {
		return result{}, fail(404, "item_not_found", "No item "+sku)
	}
	if it.available < quantity {
		return result{}, fail(409, "insufficient_stock", "Not enough stock")
	}
	it.available -= quantity
	r := &reservation{ID: len(a.reservations) + 1, SKU: sku, Quantity: quantity, Status: "active", user: c.user}
	a.reservations = append(a.reservations, r)
	a.keys[ik] = idemRecord{fingerprint, r.ID}
	return result{status: 201, body: *r, headers: map[string]string{"Location": fmt.Sprintf("/v1/reservations/%d", r.ID)}}, nil
}

// parseCreate validates {sku, quantity}. A JSON number such as 2.0 counts as an integer, like in JavaScript.
func parseCreate(body any) (string, int, bool) {
	obj, ok := body.(map[string]any)
	if !ok {
		return "", 0, false
	}
	sku, ok := obj["sku"].(string)
	if !ok || sku == "" {
		return "", 0, false
	}
	num, ok := obj["quantity"].(json.Number)
	if !ok {
		return "", 0, false
	}
	f, err := strconv.ParseFloat(num.String(), 64)
	if err != nil || f != math.Trunc(f) || f < 1 || f > 10 {
		return "", 0, false
	}
	return sku, int(f), true
}

func (a *App) listReservations(c *ctx, _ []string) (result, error) {
	limit, after, err := pageParams(c)
	if err != nil {
		return result{}, err
	}
	afterID := 0
	if after != nil {
		n, ok := after.(int)
		if !ok {
			return result{}, fail(400, "invalid_query", "after is not a valid cursor")
		}
		afterID = n
	}
	a.mu.Lock()
	rows := []reservation{}
	for _, r := range a.reservations {
		if r.user == c.user && r.ID > afterID {
			rows = append(rows, *r)
			if len(rows) == limit+1 {
				break
			}
		}
	}
	a.mu.Unlock()
	var next *string
	if len(rows) > limit {
		cur := encodeCursor(rows[limit-1].ID)
		next = &cur
		rows = rows[:limit]
	}
	return result{status: 200, body: map[string]any{"data": rows, "nextCursor": next}}, nil
}

// find returns the caller's reservation. The caller must hold a.mu.
func (a *App) find(idText, user string) *reservation {
	id, err := strconv.Atoi(idText)
	if err != nil || id < 1 || id > len(a.reservations) {
		return nil
	}
	if r := a.reservations[id-1]; r.user == user {
		return r
	}
	return nil
}

func (a *App) getReservation(c *ctx, m []string) (result, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	r := a.find(m[0], c.user)
	if r == nil {
		return result{}, fail(404, "not_found", "Reservation not found")
	}
	return result{status: 200, body: *r}, nil
}

func (a *App) cancel(c *ctx, m []string) (result, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	r := a.find(m[0], c.user)
	if r == nil {
		return result{}, fail(404, "not_found", "Reservation not found")
	}
	if r.Status == "active" {
		r.Status = "cancelled"
		a.items[r.SKU].available += r.Quantity
	}
	return result{status: 200, body: *r}, nil
}
