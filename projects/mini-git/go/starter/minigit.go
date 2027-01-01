// Package minigit implements Git's object store: blobs, trees, commits and
// refs, in the format real Git reads. Implement every function below.
package minigit

import (
	"errors"
	"time"
)

// EmptyTree is the SHA of the tree with no entries.
const EmptyTree = "4b825dc642cb6eb9a060e54bf8d69288fbee4904"

// Errors. Functions wrap them with detail, so test with errors.Is.
var (
	ErrNotFound        = errors.New("object not found")
	ErrCorrupt         = errors.New("corrupt object")
	ErrInvalidName     = errors.New("invalid object name")
	ErrWrongType       = errors.New("wrong object type")
	ErrInvalidPath     = errors.New("invalid path")
	ErrPathConflict    = errors.New("path is both a file and a directory")
	ErrInvalidIdentity = errors.New("invalid identity")
	ErrInvalidBranch   = errors.New("invalid branch name")
)

// Repo is a git directory (a bare repository).
type Repo struct {
	Dir string
}

// File is a regular file for WriteTree and Commit.
type File struct {
	Content    []byte
	Executable bool
}

// Object is a decoded object.
type Object struct {
	Type    string
	Content []byte
}

// TreeEntry is one entry of a tree. Mode is "100644", "100755" or "40000".
type TreeEntry struct {
	Mode string
	Name string
	SHA  string
}

// Identity is an author or committer.
type Identity struct {
	Name  string
	Email string
}

// Signature is an identity with a time, as stored in a commit.
type Signature struct {
	Name     string
	Email    string
	Time     int64 // Unix seconds
	Timezone string
}

// CommitInfo is a parsed commit. Message ends with a newline.
type CommitInfo struct {
	SHA       string
	Tree      string
	Parents   []string
	Author    Signature
	Committer Signature
	Message   string
}

// CommitOptions describe a new commit.
type CommitOptions struct {
	Files    map[string]File
	Message  string
	Author   Identity  // also used as the committer
	Time     time.Time // zero means now
	Timezone string    // default "+0000"
	Branch   string    // default "main"
}

// HashObject returns the hex SHA-1 of "<type> <size>\x00<content>" without
// writing anything.
func HashObject(typ string, content []byte) string { panic("TODO: HashObject") }

// InitRepo creates objects/, refs/heads/, HEAD and config. It keeps any file
// that already exists.
func InitRepo(dir string) (*Repo, error) { panic("TODO: InitRepo") }

// WriteObject stores an object, zlib-deflated under objects/xx/yyyy, unless it
// exists, and returns its SHA.
func (r *Repo) WriteObject(typ string, content []byte) (string, error) {
	panic("TODO: WriteObject")
}

// ReadObject loads an object and verifies its zlib data, hash and size. It
// wraps ErrInvalidName, ErrNotFound or ErrCorrupt.
func (r *Repo) ReadObject(sha string) (Object, error) { panic("TODO: ReadObject") }

// WriteTree writes blobs and trees for a map of slash-separated paths and
// returns the root tree SHA. It wraps ErrInvalidPath or ErrPathConflict.
func (r *Repo) WriteTree(files map[string]File) (string, error) { panic("TODO: WriteTree") }

// ReadTree returns a tree's entries in stored order.
func (r *Repo) ReadTree(sha string) ([]TreeEntry, error) { panic("TODO: ReadTree") }

// Commit writes the tree and a commit whose parent is the current tip of the
// branch, moves the branch and returns the commit SHA. It wraps
// ErrInvalidIdentity, ErrInvalidBranch, ErrInvalidPath or ErrPathConflict.
func (r *Repo) Commit(opts CommitOptions) (string, error) { panic("TODO: Commit") }

// ReadCommit parses a commit object.
func (r *Repo) ReadCommit(sha string) (CommitInfo, error) { panic("TODO: ReadCommit") }

// Log walks first parents from the tip of branch (default "main"), newest
// first. An unknown branch gives an empty list.
func (r *Repo) Log(branch string) ([]CommitInfo, error) { panic("TODO: Log") }

// ReadFileAt returns a file's bytes at a commit. The bool is false when the
// commit has no such file.
func (r *Repo) ReadFileAt(commitSHA, path string) ([]byte, bool, error) {
	panic("TODO: ReadFileAt")
}

// Checkout writes a commit's files under targetDir (mode 0755 for executables)
// and returns the sorted relative paths.
func (r *Repo) Checkout(commitSHA, targetDir string) ([]string, error) {
	panic("TODO: Checkout")
}
