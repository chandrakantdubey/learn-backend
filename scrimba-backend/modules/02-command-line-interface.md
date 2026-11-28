# 02 — Command Line Interface

[Overview](../README.md) · [Master checklist](../LESSONS.md) · [Note-taking guide](../NOTE-TEMPLATE.md) · [Module projects](../projects/02-command-line-interface.md) · [Runnable example](../labs/foundations/02-log-report.sh)

23 lessons. Each lesson includes its explanation, worked example, result, deeper understanding, a practice problem with solution, and any associated project material. Use a disposable lab; **My notes** is for your own observations.

## Command Line Fundamentals

### Lesson 002

**Command line basics intro**

**Explanation.** A shell provides a repeatable text interface to the operating system; commands are the building blocks of automation.

**Practice / apply.** Create a temporary practice directory with mkdir and perform the same task twice without a GUI.

#### Worked example

```bash
mkdir -p /tmp/backend-course-demo; cd /tmp/backend-course-demo; pwd
```

**Expected result / takeaway:** The printed path is the shell working directory; subsequent relative paths resolve here.

#### Deeper understanding

Repeatability comes from explicit input paths and exit codes, not from memorizing commands.

#### Practice problem and solution

**Problem:** Make a setup command safe to rerun.

<details>
<summary>Show solution</summary>

Use mkdir -p lab/logs; verify with test -d lab/logs.

</details>

**My notes:**

### Lesson 003

**Demystifying the command line**

**Explanation.** A terminal displays input/output; a shell interprets commands and starts programs. Commands have arguments, environment and exit status.

**Practice / apply.** Run echo "$SHELL", command -v ls, and echo "$?" after a failed command.

#### Worked example

```bash
type cd; command -v ls; false; echo "$?"
```

**Expected result / takeaway:** cd is a shell builtin, ls resolves to an executable or alias, and false exits 1.

#### 1. The shell execution model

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

#### Deeper understanding

The shell expands arguments before executing a program; exit status is separate from stdout.

#### Practice problem and solution

**Problem:** Predict the status of false followed by echo "$?".

<details>
<summary>Show solution</summary>

1; the echo itself then exits successfully.

</details>

**My notes:**

### Lesson 004

**Inspect the file tree**

**Explanation.** Directories form a hierarchy rooted at / on Unix. ls -la reveals hidden files, ownership, permissions and sizes; pwd identifies your current location.

**Practice / apply.** Compare ls, ls -la and tree -L 2 (if installed).

#### Worked example

```bash
mkdir -p app/logs; touch app/.env.example; ls -la app
```

**Expected result / takeaway:** Hidden .env.example appears with -a; logs is a directory (d in permissions).

#### 2. Files, paths and permissions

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

#### Deeper understanding

Directory entries name files; inode metadata describes their type and permissions.

#### Practice problem and solution

**Problem:** List hidden entries without descending into child directories.

<details>
<summary>Show solution</summary>

ls -la; use find . -maxdepth 1 for a machine-oriented listing on GNU find.

</details>

**My notes:**

### Lesson 005

**Rules of navigation**

**Explanation.** Absolute paths start from the root; relative paths resolve against the working directory. . means current directory, .. parent, ~ home.

**Practice / apply.** Navigate into a nested folder then return with cd -; explain why quoting spaces matters.

#### Worked example

```bash
mkdir -p app/logs; cd app/logs; pwd; cd ..; pwd; cd -
```

**Expected result / takeaway:** The paths end in app/logs then app; cd - returns to the previous directory.

#### Deeper understanding

A relative path depends on cwd, which is inherited by child processes.

#### Practice problem and solution

**Problem:** Resolve ../config from /app/src.

<details>
<summary>Show solution</summary>

/app/config; use pwd -P to inspect physical cwd when symlinks matter.

</details>

**My notes:**

### Lesson 006

**Create & delete files**

**Explanation.** touch creates an empty file if absent or updates timestamps otherwise. rm unlinks files without a recycle bin.

**Practice / apply.** In a temporary directory run touch notes.txt, ls -l, rm -i notes.txt; never practice on real project data.

#### Worked example

```bash
touch scratch.txt; printf '%s\n' hello > scratch.txt; rm -i scratch.txt
```

**Expected result / takeaway:** After confirming deletion, ls scratch.txt reports no such file; rm does not use a recycle bin.

#### Deeper understanding

Unlinking removes a directory entry; an open file may remain accessible to its process.

#### Practice problem and solution

**Problem:** Create a file called -draft safely.

<details>
<summary>Show solution</summary>

touch -- -draft; rm -- -draft inside a disposable directory.

</details>

**My notes:**

### Lesson 007

**Create & delete directories**

**Explanation.** mkdir -p creates missing parents, rmdir removes empty directories; recursive deletion removes descendants.

**Practice / apply.** Create mkdir -p sandbox/a/b then remove empty directories with rmdir -p sandbox/a/b; verify first with pwd.

#### Worked example

```bash
mkdir -p sandbox/a/b; rmdir sandbox/a/b; rmdir sandbox/a; rmdir sandbox
```

**Expected result / takeaway:** Only empty directories are removed; mkdir -p is safe when parents already exist.

#### Deeper understanding

Directory removal requires appropriate parent permissions and emptiness for rmdir.

#### Practice problem and solution

**Problem:** Create nested a/b/c then remove empty ancestors.

<details>
<summary>Show solution</summary>

mkdir -p a/b/c; rmdir -p a/b/c in a clean lab.

</details>

**My notes:**

### Lesson 008

**Write to files**

**Explanation.** Redirection > creates or truncates a file; >> appends; printf emits predictable text.

**Practice / apply.** Run printf '%s\n' hello > notes.txt, then append a second line with >>. Predict the result of repeating >.

#### Worked example

```bash
printf '%s\n' one > demo.txt; printf '%s\n' two >> demo.txt; cat demo.txt
```

**Expected result / takeaway:** The file has two lines. A second > would truncate it before writing.

#### Deeper understanding

Redirection is performed by the shell before command execution, so input and output must not be the same file.

#### Practice problem and solution

**Problem:** Append a configuration line without losing earlier lines.

<details>
<summary>Show solution</summary>

printf '%s\n' 'PORT=3000' >> config.txt; inspect with cat.

</details>

**My notes:**

### Lesson 009

**Read from files**

**Explanation.** cat prints entire files; head/tail select first/last lines; less pages through large files without loading everything into the terminal.

**Practice / apply.** Compare head -n 5 notes.txt and tail -n 5 notes.txt; try less on a local log.

#### Worked example

```bash
printf 'a\nb\nc\n' > demo.txt; head -n 1 demo.txt; tail -n 1 demo.txt
```

**Expected result / takeaway:** head prints a; tail prints c. less demo.txt lets you page interactively.

#### Deeper understanding

For large logs, stream a subset instead of reading the whole file into memory.

#### Practice problem and solution

**Problem:** Inspect last 20 lines then follow new output.

<details>
<summary>Show solution</summary>

tail -n 20 -f app.log; stop with Ctrl-C.

</details>

**My notes:**

### Lesson 010

**Outro**

**Explanation.** Review file lifecycle and navigation. Safe shell habits include inspecting the working directory, quoting paths and checking exit codes.

**Practice / apply.** Create, populate, inspect and remove a disposable folder from scratch without notes.

#### Worked example

```bash
mkdir -p recap; printf 'ready\n' > recap/status; cat recap/status; rm recap/status; rmdir recap
```

**Expected result / takeaway:** Output ready; directory is removed only after its file is removed.

#### Mastery check and answers

- Why does `sort | uniq` work? uniq compares neighboring lines; sort makes identical lines adjacent.
- Why does `>` need care? The shell opens/truncates the destination before the command runs, so redirecting a file to itself can erase it.
- Why quote "$path"? To preserve a single argument and prevent unintended wildcard expansion.
- Why avoid SIGKILL first? It prevents the application from releasing resources and flushing buffered work.
- How do you distinguish a program failure from no grep matches? grep returns 1 for no match and usually 2 for errors.

References: [GNU coreutils](https://www.gnu.org/software/coreutils/manual/), [Bash manual](https://www.gnu.org/software/bash/manual/).

#### Deeper understanding

A shell workflow should be reproducible from a clean directory.

#### Practice problem and solution

**Problem:** Write a three-step setup, inspect, cleanup sequence.

<details>
<summary>Show solution</summary>

mkdir -p demo; touch demo/a; ls demo; rm demo/a; rmdir demo.

</details>

**My notes:**

### Lesson 011

**Want to become a Scrimbassador?**

**Explanation.** This is an administrative/community item, not a technical concept.

**Practice / apply.** Check the course's current guidance if interested; no engineering notes required.

#### Worked example

```text
Community participation: review the course provider's current referral/community information if interested.
```

**Expected result / takeaway:** This is an administrative item, not an engineering prerequisite.

#### Deeper understanding

This entry concerns participation in the original course community, not a technical dependency.

#### Practice problem and solution

**Problem:** Identify which repository material is required for technical progression.

<details>
<summary>Show solution</summary>

Continue with lesson 012; community activities are optional.

</details>

**My notes:**

## Command Line Power Tools

### Lesson 012

**Intro**

**Explanation.** Power tools combine small commands, filters and streams rather than requiring bespoke scripts for every task.

**Practice / apply.** Create a small text dataset to reuse throughout the section.

#### Worked example

```bash
printf 'INFO boot\nERROR timeout\nERROR database\n' > app.log; grep '^ERROR' app.log
```

**Expected result / takeaway:** Two error lines are selected without modifying the original file.

#### Deeper understanding

Tools can compose through standard streams even when written in different languages.

#### Practice problem and solution

**Problem:** Choose commands to list only ERROR lines.

<details>
<summary>Show solution</summary>

grep '^ERROR ' app.log; pipe into sort for deterministic output.

</details>

**My notes:**

### Lesson 013

**Terminology crash course**

**Explanation.** A process is a running program with a PID; stdin/stdout/stderr are file descriptors 0/1/2. A pipeline connects stdout to the next command's stdin.

**Practice / apply.** Run printf '%s\n' alpha beta | grep alpha; redirect stderr separately with 2>.

#### Worked example

```bash
printf 'alpha\nbeta\n' | grep alpha; ls /nonexistent-course-path 2> errors.txt
```

**Expected result / takeaway:** stdout contains alpha; the ls diagnostic goes to errors.txt instead of the terminal.

#### 3. Streams, pipelines, exit status and text processing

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

#### Deeper understanding

stderr is independent of stdout; a pipe normally forwards stdout only.

#### Practice problem and solution

**Problem:** Capture normal output and errors separately.

<details>
<summary>Show solution</summary>

command >output.txt 2>errors.txt; use an actual command in your lab.

</details>

**My notes:**

### Lesson 014

**Local setup**

**Explanation.** Use a local shell and verify utility versions because GNU, BSD and Windows implementations differ.

**Practice / apply.** Run command -v bash grep find sed; check uname -s; use a disposable folder.

#### Worked example

```bash
command -v bash grep find sed; uname -s
```

**Expected result / takeaway:** Each available command prints a resolved location; uname identifies the OS family.

#### Deeper understanding

GNU and BSD utility options differ, so verify available flags before sharing scripts.

#### Practice problem and solution

**Problem:** Check the shell and grep executable.

<details>
<summary>Show solution</summary>

command -v bash grep; type grep; use man grep for supported options.

</details>

**My notes:**

### Lesson 015

**Aside: Options**

**Explanation.** Flags modify behavior; short flags may combine, long flags are descriptive, -- ends option parsing where supported.

**Practice / apply.** Compare ls -l -a with ls -la and inspect man ls; use rm -- -example only in a sandbox.

#### Worked example

```bash
ls -l -a; ls -la; printf 'demo\n' > ./-example; rm -- -example
```

**Expected result / takeaway:** Combined flags produce equivalent listing; -- ends option parsing before a dash-prefixed filename.

#### Deeper understanding

Options change behavior while operands identify targets; -- protects dash-prefixed operands.

#### Practice problem and solution

**Problem:** Inspect a file named -n with ls.

<details>
<summary>Show solution</summary>

ls -- -n in a disposable directory; quoting alone does not stop option interpretation.

</details>

**My notes:**

### Lesson 016

**Find files & directories**

**Explanation.** find traverses directories and evaluates predicates such as -name and -type. Quote glob patterns so the shell does not expand them early.

**Practice / apply.** Run find . -type f -name '*.js'; inspect results before any destructive action.

#### Worked example

```bash
mkdir -p src; touch src/app.js src/app.css; find src -type f -name '*.js'
```

**Expected result / takeaway:** Only src/app.js matches the quoted pattern and regular-file predicate.

#### Deeper understanding

find evaluates predicates on traversed entries, and shell quoting preserves its glob.

#### Practice problem and solution

**Problem:** Find regular .json files under src only.

<details>
<summary>Show solution</summary>

find src -type f -name '*.json' -print; avoid unreviewed deletion.

</details>

**My notes:**

### Lesson 017

**Aside: Kill a process**

**Explanation.** Signals request process actions. SIGTERM allows cleanup; SIGKILL cannot be caught and should be a last resort.

**Practice / apply.** Start sleep 60 in background, record $!, send kill -TERM "$!" and verify the process stopped.

#### Worked example

```bash
sleep 60 &
pid=$!
kill -TERM "$pid"
wait "$pid" || true
```

**Expected result / takeaway:** Only the process started by this lab receives SIGTERM; wait observes termination.

#### 4. Processes and signals

The shell can launch jobs in the foreground or background. PIDs identify running processes, but may be reused after termination. SIGTERM requests cleanup; SIGINT commonly comes from Ctrl-C; SIGKILL is noncatchable. Use graceful termination first.

```bash
sleep 60 &
pid=$!
ps -p "$pid" -o pid,comm
kill -TERM "$pid"
wait "$pid" || true
```

#### Deeper understanding

SIGTERM is catchable; SIGKILL is not. A PID must refer to the intended process.

#### Practice problem and solution

**Problem:** Start and stop your own background sleep.

<details>
<summary>Show solution</summary>

`sleep 30 & pid=$!; kill -TERM "$pid"; wait "$pid" || true`

</details>

**My notes:**

### Lesson 018

**Rename, move & copy**

**Explanation.** mv renames or moves; cp duplicates; cp -R copies directory trees. Destination interpretation changes if it already exists as a directory.

**Practice / apply.** Copy a test file with cp -i, rename with mv -i, compare with diff.

#### Worked example

```bash
printf 'data\n' > original.txt; cp -i original.txt copy.txt; mv -i copy.txt renamed.txt; diff original.txt renamed.txt
```

**Expected result / takeaway:** diff produces no output for identical content; original still exists.

#### Deeper understanding

Copy and move have different effects on source existence and metadata.

#### Practice problem and solution

**Problem:** Verify that a copy matches its source.

<details>
<summary>Show solution</summary>

cp original copy; cmp original copy; exit 0 means identical bytes.

</details>

**My notes:**

### Lesson 019

**Search in files**

**Explanation.** grep selects lines matching a pattern; -n shows line numbers, -i ignores case, -R recursively searches.

**Practice / apply.** Run grep -n 'ERROR' app.log; compare grep -F for literal text and grep -E for regex.

#### Worked example

```bash
printf 'INFO boot\nERROR timeout\nerror retry\n' > app.log; grep -in 'error' app.log
```

**Expected result / takeaway:** Case-insensitive search prints lines 2 and 3 with their line numbers.

#### Deeper understanding

grep exit codes distinguish no matches (1) from errors (often 2).

#### Practice problem and solution

**Problem:** Search literally for a string containing a dot.

<details>
<summary>Show solution</summary>

grep -Fn 'api.example' app.log; -F avoids regex wildcard interpretation.

</details>

**My notes:**

### Lesson 020

**Replace content in files**

**Explanation.** sed transforms text streams; substitution s/old/new/g replaces every match per line. GNU/BSD in-place flags differ.

**Practice / apply.** Preview sed 's/dev/prod/g' config.txt before writing a new file; avoid unreviewed in-place edits.

#### Worked example

```bash
printf 'dev dev\n' > config.txt; sed 's/dev/prod/g' config.txt > preview.txt; cat preview.txt
```

**Expected result / takeaway:** Output prod prod; original config remains unchanged.

#### Deeper understanding

sed substitution can affect more matches than intended; preview before replacing a file.

#### Practice problem and solution

**Problem:** Replace only the first dev occurrence on each line.

<details>
<summary>Show solution</summary>

sed 's/dev/prod/' config.txt; g would replace every match.

</details>

**My notes:**

### Lesson 021

**Count values in files**

**Explanation.** wc counts newline characters, words and bytes; grep -c counts matching lines rather than occurrences.

**Practice / apply.** Run wc -l app.log and grep -c ERROR app.log; explain why a final line without newline changes wc.

#### Worked example

```bash
printf 'ERROR ERROR\nINFO\n' > app.log; wc -l < app.log; grep -c ERROR app.log; grep -o ERROR app.log | wc -l
```

**Expected result / takeaway:** Outputs 2, 1, 2 respectively: lines, matching lines, occurrences.

#### Deeper understanding

wc -l counts newline characters, not logical records without trailing newline.

#### Practice problem and solution

**Problem:** Predict printf 'a\nb' piped to wc -l.

<details>
<summary>Show solution</summary>

1; use a format-aware parser for records when newline semantics differ.

</details>

**My notes:**

### Lesson 022

**Sort file contents pt. 1**

**Explanation.** sort orders lines lexicographically by default; -n sorts numeric values, -r reverses. Locale can influence order.

**Practice / apply.** Compare printf '%s\n' 2 10 1 | sort with sort -n.

#### Worked example

```bash
printf '2\n10\n1\n' | sort; printf '2\n10\n1\n' | sort -n
```

**Expected result / takeaway:** Lexical order 1,10,2 versus numeric 1,2,10.

#### Deeper understanding

Lexical sorting depends on locale; numeric sorting interprets numeric prefixes.

#### Practice problem and solution

**Problem:** Order 10, 2, 100 numerically.

<details>
<summary>Show solution</summary>

`printf '%s\n' 10 2 100 | sort -n` — output 2, 10, 100.

</details>

**My notes:**

### Lesson 023

**Sort file contents pt. 2**

**Explanation.** Sort on fields using -t and -k; uniq collapses adjacent duplicate lines, so sort first when grouping.

**Practice / apply.** Run sort names.txt | uniq -c | sort -nr to rank repeated values; explain why unsorted uniq misses nonadjacent duplicates.

#### Worked example

```bash
printf 'b,2\na,10\nc,1\n' | sort -t, -k2,2n; printf 'b\na\nb\n' | sort | uniq -c
```

**Expected result / takeaway:** Numeric field order c,b,a; duplicate count a=1,b=2.

#### Deeper understanding

uniq groups adjacent identical lines; field sort keys must be explicit.

#### Practice problem and solution

**Problem:** Rank repeated status strings by frequency.

<details>
<summary>Show solution</summary>

`sort status.txt | uniq -c | sort -nr` — inspect ties separately.

</details>

**My notes:**

### Lesson 024

**Outro**

**Explanation.** Practice composing find, grep, sed, wc and sort into transparent pipelines; quote inputs and inspect intermediate output.

**Practice / apply.** Write a pipeline to rank error codes in a mock log; enable set -o pipefail in Bash when failure propagation matters.

#### Worked example

```bash
printf 'ERROR timeout\nERROR db\nERROR timeout\n' | sort | uniq -c | sort -nr
```

**Expected result / takeaway:** timeout ranks first with count 2; db count 1. See the complete log-analyzer implementation below.

#### 5. Worked project: log analyzer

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

#### Deeper understanding

A robust pipeline must handle empty inputs and failures without silently losing data.

#### Practice problem and solution

**Problem:** Test the log analyzer with a log containing only INFO.

<details>
<summary>Show solution</summary>

Expected exit 0 and no error-count rows; awk permits an empty match.

</details>

**My notes:**

