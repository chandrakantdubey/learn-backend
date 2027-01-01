// A child does not get our descriptors unless we pass them: Go opens files with close-on-exec set.
// 1. A file we opened is invisible to a child started normally.
// 2. Passing it explicitly (ExtraFiles, which becomes fd 3) is how a parent hands a listening socket to a child.
package main

import (
	"fmt"
	"log"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
)

func main() {
	dir, err := os.MkdirTemp("", "inherit-")
	if err != nil {
		log.Fatal(err)
	}
	defer os.RemoveAll(dir)
	path := filepath.Join(dir, "secret-file.txt")
	if err := os.WriteFile(path, []byte("contents of the file\n"), 0o600); err != nil {
		log.Fatal(err)
	}
	f, err := os.Open(path)
	if err != nil {
		log.Fatal(err)
	}
	defer f.Close()

	listing, _ := exec.Command("sh", "-c", "ls -l /proc/self/fd").Output()
	seen := strings.Contains(string(listing), "secret-file.txt")
	fmt.Printf("child sees secret-file.txt by default: %v\n", seen)
	if seen {
		log.Fatal("the descriptor leaked into the child")
	}

	cmd := exec.Command("sh", "-c", "cat <&3")
	cmd.ExtraFiles = []*os.File{f} // ExtraFiles[0] becomes descriptor 3 in the child
	out, err := cmd.Output()
	if err != nil {
		log.Fatal(err)
	}
	fmt.Printf("child read through the passed descriptor: %q\n", out)
	if string(out) != "contents of the file\n" {
		log.Fatalf("unexpected output %q", out)
	}
}
