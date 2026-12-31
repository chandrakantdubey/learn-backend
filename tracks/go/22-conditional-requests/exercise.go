package lesson

func MakeETag(body []byte) string { panic("TODO: MakeETag") }

func FormatHTTPDate(unix int64) string { panic("TODO: FormatHTTPDate") }

func ConditionalStatus(headers map[string]string, etag string, lastModified int64) int {
	panic("TODO: ConditionalStatus")
}
