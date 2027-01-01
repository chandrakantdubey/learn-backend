package lesson

type TokenError struct {
	Reason string
}

func (e *TokenError) Error() string { return "token: " + e.Reason }

func Sign(payload map[string]any, secret string, now, ttl int64) (string, error) {
	panic("TODO: Sign")
}

func Verify(token, secret string, now int64) (map[string]any, error) {
	panic("TODO: Verify")
}
