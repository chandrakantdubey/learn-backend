package lesson

import (
	"errors"
	"io"
)

// Errors returned by this package. Use errors.Is to test for them.
var (
	ErrBadInput        = errors.New("bad input")
	ErrUnsupportedType = errors.New("unsupported file type")
	ErrTypeMismatch    = errors.New("declared type does not match content")
	ErrTooLarge        = errors.New("upload too large")

	ErrUnsafeEntry      = errors.New("unsafe archive entry name")
	ErrSymlink          = errors.New("symlink in archive")
	ErrDuplicateEntry   = errors.New("duplicate archive entry")
	ErrCompressionRatio = errors.New("compression ratio too high")
	ErrArchiveTooLarge  = errors.New("archive expands too far")
	ErrTooManyEntries   = errors.New("too many archive entries")
)

// ZipLimits bounds an extraction. A zero field means the default:
// MaxEntries 100, MaxTotalBytes 10 MiB, MaxRatio 100.
type ZipLimits struct {
	MaxEntries    int
	MaxTotalBytes int64
	MaxRatio      int
}

func StorageName(kind string, random []byte) (string, error) { panic("TODO: StorageName") }

func SanitizeDisplayName(name string) string { panic("TODO: SanitizeDisplayName") }

func DetectType(data []byte) string { panic("TODO: DetectType") }

func ValidateUpload(declaredType string, data []byte) (string, error) {
	panic("TODO: ValidateUpload")
}

func ReadLimited(r io.Reader, maxBytes int64) ([]byte, error) { panic("TODO: ReadLimited") }

func SafeEntryName(name string) (string, error) { panic("TODO: SafeEntryName") }

// ExtractZip uses archive/zip to list the entries, checks them, then writes the files.
func ExtractZip(zipData []byte, destDir string, limits ZipLimits) ([]string, error) {
	panic("TODO: ExtractZip")
}
