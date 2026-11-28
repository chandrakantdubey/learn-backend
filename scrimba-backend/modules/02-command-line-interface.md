# 02 — Command Line Interface

[Overview](../README.md) · [Master checklist](../LESSONS.md) · [Note-taking guide](../NOTE-TEMPLATE.md)

23 entries. Independent companion notes based on lesson titles and standard engineering knowledge, not video transcripts. Examples are illustrative; record course-specific differences in your own notes.

## Command Line Fundamentals

### Lesson 002

**Command line basics intro** · 2:30

**Concept and mental model.** A shell provides a repeatable text interface to the operating system; commands are the building blocks of automation.

**Practice / active recall.** Create a temporary practice directory with mkdir and perform the same task twice without a GUI.

**My notes:** <!-- Add your own observations here. -->

### Lesson 003

**Demystifying the command line** · 5:44

**Concept and mental model.** A terminal displays input/output; a shell interprets commands and starts programs. Commands have arguments, environment and exit status.

**Practice / active recall.** Run echo "$SHELL", command -v ls, and echo "$?" after a failed command.

**My notes:** <!-- Add your own observations here. -->

### Lesson 004

**Inspect the file tree** · 5:32

**Concept and mental model.** Directories form a hierarchy rooted at / on Unix. ls -la reveals hidden files, ownership, permissions and sizes; pwd identifies your current location.

**Practice / active recall.** Compare ls, ls -la and tree -L 2 (if installed).

**My notes:** <!-- Add your own observations here. -->

### Lesson 005

**Rules of navigation** · 6:15

**Concept and mental model.** Absolute paths start from the root; relative paths resolve against the working directory. . means current directory, .. parent, ~ home.

**Practice / active recall.** Navigate into a nested folder then return with cd -; explain why quoting spaces matters.

**My notes:** <!-- Add your own observations here. -->

### Lesson 006

**Create & delete files** · 4:42

**Concept and mental model.** touch creates an empty file if absent or updates timestamps otherwise. rm unlinks files without a recycle bin.

**Practice / active recall.** In a temporary directory run touch notes.txt, ls -l, rm -i notes.txt; never practice on real project data.

**My notes:** <!-- Add your own observations here. -->

### Lesson 007

**Create & delete directories** · 4:55

**Concept and mental model.** mkdir -p creates missing parents, rmdir removes empty directories; recursive deletion removes descendants.

**Practice / active recall.** Create mkdir -p sandbox/a/b then remove empty directories with rmdir -p sandbox/a/b; verify first with pwd.

**My notes:** <!-- Add your own observations here. -->

### Lesson 008

**Write to files** · 7:04

**Concept and mental model.** Redirection > creates or truncates a file; >> appends; printf emits predictable text.

**Practice / active recall.** Run printf '%s\n' hello > notes.txt, then append a second line with >>. Predict the result of repeating >.

**My notes:** <!-- Add your own observations here. -->

### Lesson 009

**Read from files** · 6:00

**Concept and mental model.** cat prints entire files; head/tail select first/last lines; less pages through large files without loading everything into the terminal.

**Practice / active recall.** Compare head -n 5 notes.txt and tail -n 5 notes.txt; try less on a local log.

**My notes:** <!-- Add your own observations here. -->

### Lesson 010

**Outro** · 1:44

**Concept and mental model.** Review file lifecycle and navigation. Safe shell habits include inspecting the working directory, quoting paths and checking exit codes.

**Practice / active recall.** Create, populate, inspect and remove a disposable folder from scratch without notes.

**My notes:** <!-- Add your own observations here. -->

### Lesson 011

**Want to become a Scrimbassador?** · 1:59

**Concept and mental model.** This is an administrative/community item, not a technical concept.

**Practice / active recall.** Check the course's current guidance if interested; no engineering notes required.

**My notes:** <!-- Add your own observations here. -->

## Command Line Power Tools

### Lesson 012

**Intro** · 2:48

**Concept and mental model.** Power tools combine small commands, filters and streams rather than requiring bespoke scripts for every task.

**Practice / active recall.** Create a small text dataset to reuse throughout the section.

**My notes:** <!-- Add your own observations here. -->

### Lesson 013

**Terminology crash course** · 7:31

**Concept and mental model.** A process is a running program with a PID; stdin/stdout/stderr are file descriptors 0/1/2. A pipeline connects stdout to the next command's stdin.

**Practice / active recall.** Run printf '%s\n' alpha beta | grep alpha; redirect stderr separately with 2>.

**My notes:** <!-- Add your own observations here. -->

### Lesson 014

**Local setup** · 5:05

**Concept and mental model.** Use a local shell and verify utility versions because GNU, BSD and Windows implementations differ.

**Practice / active recall.** Run command -v bash grep find sed; check uname -s; use a disposable folder.

**My notes:** <!-- Add your own observations here. -->

### Lesson 015

**Aside: Options** · 4:26

**Concept and mental model.** Flags modify behavior; short flags may combine, long flags are descriptive, -- ends option parsing where supported.

**Practice / active recall.** Compare ls -l -a with ls -la and inspect man ls; use rm -- -example only in a sandbox.

**My notes:** <!-- Add your own observations here. -->

### Lesson 016

**Find files & directories** · 5:51

**Concept and mental model.** find traverses directories and evaluates predicates such as -name and -type. Quote glob patterns so the shell does not expand them early.

**Practice / active recall.** Run find . -type f -name '*.js'; inspect results before any destructive action.

**My notes:** <!-- Add your own observations here. -->

### Lesson 017

**Aside: Kill a process** · 2:54

**Concept and mental model.** Signals request process actions. SIGTERM allows cleanup; SIGKILL cannot be caught and should be a last resort.

**Practice / active recall.** Start sleep 60 in background, record $!, send kill -TERM "$!" and verify the process stopped.

**My notes:** <!-- Add your own observations here. -->

### Lesson 018

**Rename, move & copy** · 4:43

**Concept and mental model.** mv renames or moves; cp duplicates; cp -R copies directory trees. Destination interpretation changes if it already exists as a directory.

**Practice / active recall.** Copy a test file with cp -i, rename with mv -i, compare with diff.

**My notes:** <!-- Add your own observations here. -->

### Lesson 019

**Search in files** · 4:23

**Concept and mental model.** grep selects lines matching a pattern; -n shows line numbers, -i ignores case, -R recursively searches.

**Practice / active recall.** Run grep -n 'ERROR' app.log; compare grep -F for literal text and grep -E for regex.

**My notes:** <!-- Add your own observations here. -->

### Lesson 020

**Replace content in files** · 6:45

**Concept and mental model.** sed transforms text streams; substitution s/old/new/g replaces every match per line. GNU/BSD in-place flags differ.

**Practice / active recall.** Preview sed 's/dev/prod/g' config.txt before writing a new file; avoid unreviewed in-place edits.

**My notes:** <!-- Add your own observations here. -->

### Lesson 021

**Count values in files** · 3:13

**Concept and mental model.** wc counts newline characters, words and bytes; grep -c counts matching lines rather than occurrences.

**Practice / active recall.** Run wc -l app.log and grep -c ERROR app.log; explain why a final line without newline changes wc.

**My notes:** <!-- Add your own observations here. -->

### Lesson 022

**Sort file contents pt. 1** · 3:25

**Concept and mental model.** sort orders lines lexicographically by default; -n sorts numeric values, -r reverses. Locale can influence order.

**Practice / active recall.** Compare printf '%s\n' 2 10 1 | sort with sort -n.

**My notes:** <!-- Add your own observations here. -->

### Lesson 023

**Sort file contents pt. 2** · 3:44

**Concept and mental model.** Sort on fields using -t and -k; uniq collapses adjacent duplicate lines, so sort first when grouping.

**Practice / active recall.** Run sort names.txt | uniq -c | sort -nr to rank repeated values; explain why unsorted uniq misses nonadjacent duplicates.

**My notes:** <!-- Add your own observations here. -->

### Lesson 024

**Outro** · 2:25

**Concept and mental model.** Practice composing find, grep, sed, wc and sort into transparent pipelines; quote inputs and inspect intermediate output.

**Practice / active recall.** Write a pipeline to rank error codes in a mock log; enable set -o pipefail in Bash when failure propagation matters.

**My notes:** <!-- Add your own observations here. -->

