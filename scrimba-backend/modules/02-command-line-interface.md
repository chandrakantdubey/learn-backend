# 02 — Command Line Interface

[Overview](../README.md) · [Master checklist](../LESSONS.md) · [Note-taking guide](../NOTE-TEMPLATE.md)

23 lessons. Study the course chapter, then use the numbered lesson explanations and exercises as a detailed topic reference. Only **My notes** is reserved for your additions.

## Course chapter: shell fundamentals and automation

### 1. The shell execution model

A terminal is a user interface for text input and output. A shell parses your command line, expands variables and glob patterns, resolves commands (builtins, functions or executables on PATH), launches processes and waits for them unless requested otherwise. Every process has a working directory, environment, file descriptors and an exit status. Shell quoting controls expansion: single quotes preserve literal text; double quotes allow variable substitution but preserve spaces. An unquoted variable can undergo splitting and glob expansion.

```bash
# Start in a disposable workspace. Keep it for the examples below.
lab=$(mktemp -d)
cd "$lab" || exit 1
printf 'Workspace: %s\n' "$PWD"
command -v ls
printf 'Shell: %s\n' "$SHELL"
false
printf 'Previous exit code: %s\n' "$?"  # 1
true && printf 'success\n'
```

A command has a name, options and operands. Consult its manual rather than assuming flags are identical between platforms. PATH order matters: inspect command resolution with `type` or `command -v`.

### 2. Files, paths and permissions

| Command | Purpose | Example |
| --- | --- | --- |
| pwd | Print working directory | pwd |
| ls | Inspect directory entries | ls -lah |
| cd | Change directory (shell builtin) | cd .. |
| mkdir | Create directories | mkdir -p app/logs |
| touch | Create/update timestamps | touch app/config.txt |
| cp | Copy | cp -i app/config.txt copy.txt |
| mv | Move/rename | mv -i copy.txt backup.txt |
| rm | Unlink files | rm -i backup.txt |
| rmdir | Remove empty directories | rmdir empty |
| chmod | Change permission bits | chmod u+x script.sh |

Absolute paths begin at the filesystem root. Relative paths are interpreted against the current working directory, not necessarily the directory containing the script. Quote variables that contain paths. Hidden files begin with a dot; they are not a security boundary. Unix permission bits separately control owner/group/other access; directory execute permission is needed to traverse a directory.

```bash
mkdir -p app/logs
touch app/config.txt
printf '%s\n' 'PORT=3000' 'ENV=development' > app/config.txt
printf '%s\n' 'DEBUG=false' >> app/config.txt
ls -la app
cat app/config.txt
cp -i app/config.txt app/config.backup
chmod u=rw,go= app/config.backup
ls -l app/config.backup
```

The first redirection truncates or creates a file; the second appends. Avoid storing credentials in plain files unless permissions and the secret-management approach are appropriate. Preview paths before deletion, especially recursive operations. Use temporary folders for destructive exercises.

### 3. Streams, pipelines, exit status and text processing

Stdin (0) carries input, stdout (1) carries results and stderr (2) carries diagnostics. A pipe connects stdout of one process to stdin of another; it does not automatically include stderr. Bash's pipefail option makes a pipeline fail when an earlier command fails instead of considering only the last command.

```bash
cat > app/logs/app.log <<'EOF'
INFO boot
ERROR timeout
INFO ready
ERROR database
ERROR timeout
WARN retry
EOF

grep -n '^ERROR ' app/logs/app.log
grep -c '^ERROR ' app/logs/app.log   # 3 matching lines
grep '^ERROR ' app/logs/app.log | sort | uniq -c | sort -nr
head -n 2 app/logs/app.log
tail -n 2 app/logs/app.log
wc -l < app/logs/app.log           # 6
sed 's/ERROR/FAIL/g' app/logs/app.log > app/logs/normalized.log
diff app/logs/app.log app/logs/normalized.log
find app -type f -name '*.log'
```

grep filters, sed transforms, sort orders, uniq collapses adjacent duplicates, and wc counts. Regular expressions describe matching rules; use grep -F when you need a literal string. Numeric sort differs from lexical sort: 10 sorts before 2 lexically. Set LC_ALL=C for bytewise reproducible sorting where appropriate.

```bash
printf '%s\n' 10 2 1 | sort -n    # 1, 2, 10
printf 'a,10\nb,2\n' | sort -t, -k2,2n
find app -type f -name '*.txt' -print
```

### 4. Processes and signals

The shell can launch jobs in the foreground or background. PIDs identify running processes, but may be reused after termination. SIGTERM requests cleanup; SIGINT commonly comes from Ctrl-C; SIGKILL is noncatchable. Use graceful termination first.

```bash
sleep 60 &
pid=$!
ps -p "$pid" -o pid,comm
kill -TERM "$pid"
wait "$pid" || true
```

### 5. Worked project: log analyzer

Save the following script in the lab, not the notes repository. Its input is a path to a readable log with lines beginning INFO, WARN or ERROR. It prints the count of each distinct error line. It never changes the log.

```bash
#!/usr/bin/env bash
set -u -o pipefail
if [[ $# -ne 1 || ! -f "$1" || ! -r "$1" ]]; then
  printf 'Usage: %s readable-log\n' "$0" >&2
  exit 2
fi
# awk succeeds on an empty matching set, unlike grep's exit status 1.
awk '/^ERROR / {print}' "$1" | sort | uniq -c | sort -nr
```

Run `bash analyze.sh app/logs/app.log`. Expected counts are 2 for ERROR timeout and 1 for ERROR database. Check a missing file, a file with spaces in its path, and a file with no errors. The script should exit 2 for invalid input and 0 with no output for no errors.

### Mastery check and answers

- Why does `sort | uniq` work? uniq compares neighboring lines; sort makes identical lines adjacent.
- Why does `>` need care? The shell opens/truncates the destination before the command runs, so redirecting a file to itself can erase it.
- Why quote "$path"? To preserve a single argument and prevent unintended wildcard expansion.
- Why avoid SIGKILL first? It prevents the application from releasing resources and flushing buffered work.
- How do you distinguish a program failure from no grep matches? grep returns 1 for no match and usually 2 for errors.

References: [GNU coreutils](https://www.gnu.org/software/coreutils/manual/), [Bash manual](https://www.gnu.org/software/bash/manual/).


## Numbered lesson guide

## Command Line Fundamentals

### Lesson 002

**Command line basics intro**

**Explanation.** A shell provides a repeatable text interface to the operating system; commands are the building blocks of automation.

**Example / practice.** Create a temporary practice directory with mkdir and perform the same task twice without a GUI.

**My notes:**

### Lesson 003

**Demystifying the command line**

**Explanation.** A terminal displays input/output; a shell interprets commands and starts programs. Commands have arguments, environment and exit status.

**Example / practice.** Run echo "$SHELL", command -v ls, and echo "$?" after a failed command.

**My notes:**

### Lesson 004

**Inspect the file tree**

**Explanation.** Directories form a hierarchy rooted at / on Unix. ls -la reveals hidden files, ownership, permissions and sizes; pwd identifies your current location.

**Example / practice.** Compare ls, ls -la and tree -L 2 (if installed).

**My notes:**

### Lesson 005

**Rules of navigation**

**Explanation.** Absolute paths start from the root; relative paths resolve against the working directory. . means current directory, .. parent, ~ home.

**Example / practice.** Navigate into a nested folder then return with cd -; explain why quoting spaces matters.

**My notes:**

### Lesson 006

**Create & delete files**

**Explanation.** touch creates an empty file if absent or updates timestamps otherwise. rm unlinks files without a recycle bin.

**Example / practice.** In a temporary directory run touch notes.txt, ls -l, rm -i notes.txt; never practice on real project data.

**My notes:**

### Lesson 007

**Create & delete directories**

**Explanation.** mkdir -p creates missing parents, rmdir removes empty directories; recursive deletion removes descendants.

**Example / practice.** Create mkdir -p sandbox/a/b then remove empty directories with rmdir -p sandbox/a/b; verify first with pwd.

**My notes:**

### Lesson 008

**Write to files**

**Explanation.** Redirection > creates or truncates a file; >> appends; printf emits predictable text.

**Example / practice.** Run printf '%s\n' hello > notes.txt, then append a second line with >>. Predict the result of repeating >.

**My notes:**

### Lesson 009

**Read from files**

**Explanation.** cat prints entire files; head/tail select first/last lines; less pages through large files without loading everything into the terminal.

**Example / practice.** Compare head -n 5 notes.txt and tail -n 5 notes.txt; try less on a local log.

**My notes:**

### Lesson 010

**Outro**

**Explanation.** Review file lifecycle and navigation. Safe shell habits include inspecting the working directory, quoting paths and checking exit codes.

**Example / practice.** Create, populate, inspect and remove a disposable folder from scratch without notes.

**My notes:**

### Lesson 011

**Want to become a Scrimbassador?**

**Explanation.** This is an administrative/community item, not a technical concept.

**Example / practice.** Check the course's current guidance if interested; no engineering notes required.

**My notes:**

## Command Line Power Tools

### Lesson 012

**Intro**

**Explanation.** Power tools combine small commands, filters and streams rather than requiring bespoke scripts for every task.

**Example / practice.** Create a small text dataset to reuse throughout the section.

**My notes:**

### Lesson 013

**Terminology crash course**

**Explanation.** A process is a running program with a PID; stdin/stdout/stderr are file descriptors 0/1/2. A pipeline connects stdout to the next command's stdin.

**Example / practice.** Run printf '%s\n' alpha beta | grep alpha; redirect stderr separately with 2>.

**My notes:**

### Lesson 014

**Local setup**

**Explanation.** Use a local shell and verify utility versions because GNU, BSD and Windows implementations differ.

**Example / practice.** Run command -v bash grep find sed; check uname -s; use a disposable folder.

**My notes:**

### Lesson 015

**Aside: Options**

**Explanation.** Flags modify behavior; short flags may combine, long flags are descriptive, -- ends option parsing where supported.

**Example / practice.** Compare ls -l -a with ls -la and inspect man ls; use rm -- -example only in a sandbox.

**My notes:**

### Lesson 016

**Find files & directories**

**Explanation.** find traverses directories and evaluates predicates such as -name and -type. Quote glob patterns so the shell does not expand them early.

**Example / practice.** Run find . -type f -name '*.js'; inspect results before any destructive action.

**My notes:**

### Lesson 017

**Aside: Kill a process**

**Explanation.** Signals request process actions. SIGTERM allows cleanup; SIGKILL cannot be caught and should be a last resort.

**Example / practice.** Start sleep 60 in background, record $!, send kill -TERM "$!" and verify the process stopped.

**My notes:**

### Lesson 018

**Rename, move & copy**

**Explanation.** mv renames or moves; cp duplicates; cp -R copies directory trees. Destination interpretation changes if it already exists as a directory.

**Example / practice.** Copy a test file with cp -i, rename with mv -i, compare with diff.

**My notes:**

### Lesson 019

**Search in files**

**Explanation.** grep selects lines matching a pattern; -n shows line numbers, -i ignores case, -R recursively searches.

**Example / practice.** Run grep -n 'ERROR' app.log; compare grep -F for literal text and grep -E for regex.

**My notes:**

### Lesson 020

**Replace content in files**

**Explanation.** sed transforms text streams; substitution s/old/new/g replaces every match per line. GNU/BSD in-place flags differ.

**Example / practice.** Preview sed 's/dev/prod/g' config.txt before writing a new file; avoid unreviewed in-place edits.

**My notes:**

### Lesson 021

**Count values in files**

**Explanation.** wc counts newline characters, words and bytes; grep -c counts matching lines rather than occurrences.

**Example / practice.** Run wc -l app.log and grep -c ERROR app.log; explain why a final line without newline changes wc.

**My notes:**

### Lesson 022

**Sort file contents pt. 1**

**Explanation.** sort orders lines lexicographically by default; -n sorts numeric values, -r reverses. Locale can influence order.

**Example / practice.** Compare printf '%s\n' 2 10 1 | sort with sort -n.

**My notes:**

### Lesson 023

**Sort file contents pt. 2**

**Explanation.** Sort on fields using -t and -k; uniq collapses adjacent duplicate lines, so sort first when grouping.

**Example / practice.** Run sort names.txt | uniq -c | sort -nr to rank repeated values; explain why unsorted uniq misses nonadjacent duplicates.

**My notes:**

### Lesson 024

**Outro**

**Explanation.** Practice composing find, grep, sed, wc and sort into transparent pipelines; quote inputs and inspect intermediate output.

**Example / practice.** Write a pipeline to rank error codes in a mock log; enable set -o pipefail in Bash when failure propagation matters.

**My notes:**

