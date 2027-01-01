// Package minigit implements Git's object store: blobs, trees, commits and
// refs, in the format real Git reads.
package minigit

import (
	"bytes"
	"compress/zlib"
	"crypto/sha1"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"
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

func frame(typ string, content []byte) []byte {
	return append([]byte(typ+" "+strconv.Itoa(len(content))+"\x00"), content...)
}

func sum(data []byte) string {
	h := sha1.Sum(data)
	return hex.EncodeToString(h[:])
}

// HashObject returns the hex SHA-1 of an object without writing anything.
func HashObject(typ string, content []byte) string {
	return sum(frame(typ, content))
}

// InitRepo creates objects/, refs/heads/, HEAD and config. It keeps any file
// that already exists.
func InitRepo(dir string) (*Repo, error) {
	for _, d := range []string{filepath.Join(dir, "objects"), filepath.Join(dir, "refs", "heads")} {
		if err := os.MkdirAll(d, 0o755); err != nil {
			return nil, err
		}
	}
	files := []struct{ name, content string }{
		{"HEAD", "ref: refs/heads/main\n"},
		{"config", "[core]\n\trepositoryformatversion = 0\n\tbare = true\n"},
	}
	for _, f := range files {
		path := filepath.Join(dir, f.name)
		if _, err := os.Stat(path); errors.Is(err, os.ErrNotExist) {
			if err := os.WriteFile(path, []byte(f.content), 0o644); err != nil {
				return nil, err
			}
		}
	}
	return &Repo{Dir: dir}, nil
}

func (r *Repo) objectPath(sha string) string {
	return filepath.Join(r.Dir, "objects", sha[:2], sha[2:])
}

// WriteObject stores an object, zlib-deflated, unless it exists, and returns its SHA.
func (r *Repo) WriteObject(typ string, content []byte) (string, error) {
	data := frame(typ, content)
	sha := sum(data)
	path := r.objectPath(sha)
	if _, err := os.Stat(path); err == nil {
		return sha, nil
	}
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		return "", err
	}
	var buf bytes.Buffer
	zw := zlib.NewWriter(&buf)
	if _, err := zw.Write(data); err != nil {
		return "", err
	}
	if err := zw.Close(); err != nil {
		return "", err
	}
	tmp, err := os.CreateTemp(filepath.Dir(path), filepath.Base(path)+".*.tmp")
	if err != nil {
		return "", err
	}
	_, werr := tmp.Write(buf.Bytes())
	cerr := tmp.Close()
	if werr == nil {
		werr = cerr
	}
	if werr == nil {
		werr = os.Chmod(tmp.Name(), 0o444)
	}
	if werr == nil {
		werr = os.Rename(tmp.Name(), path)
	}
	if werr != nil {
		os.Remove(tmp.Name())
		return "", werr
	}
	return sha, nil
}

var shaRE = regexp.MustCompile(`^[0-9a-f]{40}$`)

// ReadObject loads an object and verifies its zlib data, hash and size.
func (r *Repo) ReadObject(sha string) (Object, error) {
	if !shaRE.MatchString(sha) {
		return Object{}, fmt.Errorf("%w %q", ErrInvalidName, sha)
	}
	raw, err := os.ReadFile(r.objectPath(sha))
	if errors.Is(err, os.ErrNotExist) {
		return Object{}, fmt.Errorf("%w: %s", ErrNotFound, sha)
	}
	if err != nil {
		return Object{}, err
	}
	zr, err := zlib.NewReader(bytes.NewReader(raw))
	if err != nil {
		return Object{}, fmt.Errorf("%w: %s (bad zlib data)", ErrCorrupt, sha)
	}
	data, err := io.ReadAll(zr)
	if err != nil {
		return Object{}, fmt.Errorf("%w: %s (bad zlib data)", ErrCorrupt, sha)
	}
	if sum(data) != sha {
		return Object{}, fmt.Errorf("%w: %s (hash mismatch)", ErrCorrupt, sha)
	}
	nul := bytes.IndexByte(data, 0)
	if nul < 0 {
		return Object{}, fmt.Errorf("%w: %s (bad header)", ErrCorrupt, sha)
	}
	typ, size, ok := strings.Cut(string(data[:nul]), " ")
	n, err := strconv.Atoi(size)
	if !ok || err != nil {
		return Object{}, fmt.Errorf("%w: %s (bad header)", ErrCorrupt, sha)
	}
	content := data[nul+1:]
	if n != len(content) {
		return Object{}, fmt.Errorf("%w: %s (size mismatch)", ErrCorrupt, sha)
	}
	return Object{Type: typ, Content: content}, nil
}

func validatePath(path string) error {
	if path == "" || strings.HasPrefix(path, "/") || strings.ContainsRune(path, 0) {
		return fmt.Errorf("%w %q", ErrInvalidPath, path)
	}
	for _, part := range strings.Split(path, "/") {
		if part == "" || part == "." || part == ".." || strings.EqualFold(part, ".git") {
			return fmt.Errorf("%w %q", ErrInvalidPath, path)
		}
	}
	return nil
}

// treeNode is a directory being assembled. A nil file means a subdirectory.
type treeNode struct {
	children map[string]*treeNode
	file     *File
}

func (r *Repo) buildTree(node *treeNode) (string, error) {
	type entry struct {
		key, header string
		sha         []byte
	}
	var entries []entry
	for name, child := range node.children {
		var mode, sha string
		var err error
		key := name
		if child.file == nil {
			mode, key = "40000", name+"/"
			sha, err = r.buildTree(child)
		} else {
			mode = "100644"
			if child.file.Executable {
				mode = "100755"
			}
			sha, err = r.WriteObject("blob", child.file.Content)
		}
		if err != nil {
			return "", err
		}
		raw, _ := hex.DecodeString(sha)
		entries = append(entries, entry{key, mode + " " + name + "\x00", raw})
	}
	sort.Slice(entries, func(i, j int) bool { return entries[i].key < entries[j].key })
	var body bytes.Buffer
	for _, e := range entries {
		body.WriteString(e.header)
		body.Write(e.sha)
	}
	return r.WriteObject("tree", body.Bytes())
}

// WriteTree writes blobs and trees for a map of slash-separated paths and
// returns the root tree SHA.
func (r *Repo) WriteTree(files map[string]File) (string, error) {
	paths := make([]string, 0, len(files))
	for p := range files {
		paths = append(paths, p)
	}
	sort.Strings(paths)
	root := &treeNode{children: map[string]*treeNode{}}
	for _, path := range paths {
		if err := validatePath(path); err != nil {
			return "", err
		}
		parts := strings.Split(path, "/")
		node := root
		for i, part := range parts[:len(parts)-1] {
			child, ok := node.children[part]
			if !ok {
				child = &treeNode{children: map[string]*treeNode{}}
				node.children[part] = child
			}
			if child.file != nil {
				return "", fmt.Errorf("%w: %s", ErrPathConflict, strings.Join(parts[:i+1], "/"))
			}
			node = child
		}
		leaf := parts[len(parts)-1]
		if _, ok := node.children[leaf]; ok {
			return "", fmt.Errorf("%w: %s", ErrPathConflict, path)
		}
		f := files[path]
		node.children[leaf] = &treeNode{file: &f}
	}
	return r.buildTree(root)
}

// ReadTree returns a tree's entries in stored order.
func (r *Repo) ReadTree(sha string) ([]TreeEntry, error) {
	obj, err := r.ReadObject(sha)
	if err != nil {
		return nil, err
	}
	if obj.Type != "tree" {
		return nil, fmt.Errorf("%w: %s is a %s, not a tree", ErrWrongType, sha, obj.Type)
	}
	var entries []TreeEntry
	c := obj.Content
	for pos := 0; pos < len(c); {
		space := bytes.IndexByte(c[pos:], ' ')
		if space < 0 {
			return nil, fmt.Errorf("%w: tree %s (truncated entry)", ErrCorrupt, sha)
		}
		space += pos
		nul := bytes.IndexByte(c[space:], 0)
		if nul < 0 || space+nul+21 > len(c) {
			return nil, fmt.Errorf("%w: tree %s (truncated entry)", ErrCorrupt, sha)
		}
		nul += space
		entries = append(entries, TreeEntry{
			Mode: string(c[pos:space]),
			Name: string(c[space+1 : nul]),
			SHA:  hex.EncodeToString(c[nul+1 : nul+21]),
		})
		pos = nul + 21
	}
	return entries, nil
}

func sanitize(s, what string) error {
	if strings.ContainsAny(s, "<>\n\x00") || strings.TrimSpace(s) == "" {
		return fmt.Errorf("%w: %s", ErrInvalidIdentity, what)
	}
	return nil
}

var branchRE = regexp.MustCompile(`^[A-Za-z0-9._/-]+$`)

func (r *Repo) refPath(branch string) (string, error) {
	if !branchRE.MatchString(branch) || strings.Contains(branch, "..") {
		return "", fmt.Errorf("%w %q", ErrInvalidBranch, branch)
	}
	return filepath.Join(r.Dir, "refs", "heads", filepath.FromSlash(branch)), nil
}

// branchTip returns the commit a branch points to, or "" if it does not exist.
func (r *Repo) branchTip(branch string) (string, error) {
	path, err := r.refPath(branch)
	if err != nil {
		return "", err
	}
	data, err := os.ReadFile(path)
	if errors.Is(err, os.ErrNotExist) {
		return "", nil
	}
	if err != nil {
		return "", err
	}
	return strings.TrimSpace(string(data)), nil
}

// Commit writes the tree and a commit whose parent is the current tip of the
// branch, moves the branch and returns the commit SHA.
func (r *Repo) Commit(opts CommitOptions) (string, error) {
	if err := sanitize(opts.Author.Name, "author name"); err != nil {
		return "", err
	}
	if err := sanitize(opts.Author.Email, "author email"); err != nil {
		return "", err
	}
	when := opts.Time
	if when.IsZero() {
		when = time.Now()
	}
	tz := opts.Timezone
	if tz == "" {
		tz = "+0000"
	}
	branch := opts.Branch
	if branch == "" {
		branch = "main"
	}
	who := fmt.Sprintf("%s <%s> %d %s", opts.Author.Name, opts.Author.Email, when.Unix(), tz)
	parent, err := r.branchTip(branch)
	if err != nil {
		return "", err
	}
	tree, err := r.WriteTree(opts.Files)
	if err != nil {
		return "", err
	}
	lines := []string{"tree " + tree}
	if parent != "" {
		lines = append(lines, "parent "+parent)
	}
	lines = append(lines, "author "+who, "committer "+who, "", strings.TrimSuffix(opts.Message, "\n"))
	sha, err := r.WriteObject("commit", []byte(strings.Join(lines, "\n")+"\n"))
	if err != nil {
		return "", err
	}
	path, err := r.refPath(branch)
	if err != nil {
		return "", err
	}
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		return "", err
	}
	if err := os.WriteFile(path, []byte(sha+"\n"), 0o644); err != nil {
		return "", err
	}
	return sha, nil
}

var personRE = regexp.MustCompile(`^(.*) <(.*)> (\d+) ([+-]\d{4})$`)

func parsePerson(text string) (Signature, error) {
	m := personRE.FindStringSubmatch(text)
	if m == nil {
		return Signature{}, fmt.Errorf("%w: malformed identity: %s", ErrCorrupt, text)
	}
	t, _ := strconv.ParseInt(m[3], 10, 64)
	return Signature{Name: m[1], Email: m[2], Time: t, Timezone: m[4]}, nil
}

// ReadCommit parses a commit object.
func (r *Repo) ReadCommit(sha string) (CommitInfo, error) {
	obj, err := r.ReadObject(sha)
	if err != nil {
		return CommitInfo{}, err
	}
	if obj.Type != "commit" {
		return CommitInfo{}, fmt.Errorf("%w: %s is a %s, not a commit", ErrWrongType, sha, obj.Type)
	}
	text := string(obj.Content)
	headers, message, ok := strings.Cut(text, "\n\n")
	if !ok {
		return CommitInfo{}, fmt.Errorf("%w: commit %s (no message separator)", ErrCorrupt, sha)
	}
	c := CommitInfo{SHA: sha, Parents: []string{}, Message: message}
	for _, line := range strings.Split(headers, "\n") {
		key, value, _ := strings.Cut(line, " ")
		switch key {
		case "tree":
			c.Tree = value
		case "parent":
			c.Parents = append(c.Parents, value)
		case "author":
			if c.Author, err = parsePerson(value); err != nil {
				return CommitInfo{}, err
			}
		case "committer":
			if c.Committer, err = parsePerson(value); err != nil {
				return CommitInfo{}, err
			}
		}
	}
	return c, nil
}

// Log walks first parents from the tip of branch (default "main"), newest
// first. An unknown branch gives an empty list.
func (r *Repo) Log(branch string) ([]CommitInfo, error) {
	if branch == "" {
		branch = "main"
	}
	sha, err := r.branchTip(branch)
	if err != nil {
		return nil, err
	}
	out := []CommitInfo{}
	for sha != "" {
		c, err := r.ReadCommit(sha)
		if err != nil {
			return nil, err
		}
		out = append(out, c)
		sha = ""
		if len(c.Parents) > 0 {
			sha = c.Parents[0]
		}
	}
	return out, nil
}

func (r *Repo) walk(treeSHA, prefix string, visit func(path string, e TreeEntry) error) error {
	entries, err := r.ReadTree(treeSHA)
	if err != nil {
		return err
	}
	for _, e := range entries {
		path := e.Name
		if prefix != "" {
			path = prefix + "/" + e.Name
		}
		if e.Mode == "40000" {
			err = r.walk(e.SHA, path, visit)
		} else {
			err = visit(path, e)
		}
		if err != nil {
			return err
		}
	}
	return nil
}

// ReadFileAt returns a file's bytes at a commit. The bool is false when the
// commit has no such file.
func (r *Repo) ReadFileAt(commitSHA, path string) ([]byte, bool, error) {
	c, err := r.ReadCommit(commitSHA)
	if err != nil {
		return nil, false, err
	}
	var found []byte
	ok := false
	err = r.walk(c.Tree, "", func(p string, e TreeEntry) error {
		if p != path {
			return nil
		}
		obj, err := r.ReadObject(e.SHA)
		if err != nil {
			return err
		}
		found, ok = obj.Content, true
		return nil
	})
	return found, ok, err
}

// Checkout writes a commit's files under targetDir and returns the sorted
// relative paths.
func (r *Repo) Checkout(commitSHA, targetDir string) ([]string, error) {
	c, err := r.ReadCommit(commitSHA)
	if err != nil {
		return nil, err
	}
	written := []string{}
	err = r.walk(c.Tree, "", func(path string, e TreeEntry) error {
		obj, err := r.ReadObject(e.SHA)
		if err != nil {
			return err
		}
		full := filepath.Join(targetDir, filepath.FromSlash(path))
		if err := os.MkdirAll(filepath.Dir(full), 0o755); err != nil {
			return err
		}
		perm := os.FileMode(0o644)
		if e.Mode == "100755" {
			perm = 0o755
		}
		if err := os.WriteFile(full, obj.Content, perm); err != nil {
			return err
		}
		if err := os.Chmod(full, perm); err != nil {
			return err
		}
		written = append(written, path)
		return nil
	})
	if err != nil {
		return nil, err
	}
	sort.Strings(written)
	return written, nil
}
