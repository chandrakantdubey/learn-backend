package lesson

type WebhookError struct {
	Reason string
}

func (e *WebhookError) Error() string { return "webhook: " + e.Reason }

func SignWebhook(secret string, timestamp int64, body string) string {
	panic("TODO: SignWebhook")
}

func VerifyWebhook(secret, header, body string, now, tolerance int64) error {
	panic("TODO: VerifyWebhook")
}
