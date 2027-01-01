package lesson

// Write each pattern as a named, anchored package-level variable, compile it
// once with regexp.MustCompile, and use it in the functions below.
// See README.md for the exact contract. Go uses RE2: no lookaround and no
// backreferences.

// AccessLogEntry holds the fields of one access log line. A "-" in the ident,
// user, referer or user agent field becomes "". A "-" byte count becomes -1.
type AccessLogEntry struct {
	Host, Ident, User, Time, Method, Path, Protocol string
	Status, Bytes                                   int
	Referer, UserAgent                              string
}

// Semver is a parsed semantic version. Prerelease and Build are nil when absent.
type Semver struct {
	Major, Minor, Patch int
	Prerelease, Build   []string
}

// KeyValue is one key=value pair.
type KeyValue struct {
	Key, Value string
}

func ParseAccessLog(line string) (AccessLogEntry, bool) {
	panic("TODO")
}

func ParseSemver(text string) (Semver, bool) {
	panic("TODO")
}

func IsISODateTime(text string) bool {
	panic("TODO")
}

func IsUUID(text string) bool {
	panic("TODO")
}

func IsSlug(text string) bool {
	panic("TODO")
}

func ExtractKeyValues(text string) []KeyValue {
	panic("TODO")
}

func SplitOutsideQuotes(text string) []string {
	panic("TODO")
}
