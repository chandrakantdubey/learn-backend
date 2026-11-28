# Shell automation — projects

[Project index](README.md) · [Related module](../modules/02-command-line-interface.md) · [Course overview](../README.md)

These are original course projects. Code fragments are starting/reference implementations; complete the milestones and verify each acceptance test in your lab.

## Project A — Operations log reporting CLI

**Lessons:** 013–024. Build a Bash program report.sh that takes a log path and prints error counts by reason, highest first. Use a disposable workspace.

```text
INFO boot
ERROR timeout
WARN retry
ERROR database
ERROR timeout
```

Reference core:

```bash
#!/usr/bin/env bash
set -u -o pipefail
if [[ $# -ne 1 || ! -f "$1" || ! -r "$1" ]]; then
  printf 'Usage: %s readable-file\n' "$0" >&2
  exit 2
fi
awk '/^ERROR / {sub(/^ERROR /,""); print}' "$1" | sort | uniq -c | sort -nr
```

**Milestones:** validate arguments; filter exact level prefix; group and sort; add optional top-N with positive integer validation; write tests in a temporary folder. Expected output counts timeout=2 and database=1. Test empty log, whitespace in path, missing file, and permission failure where applicable. No edits to source log. Stretch: parse structured JSON logs with jq and report by service.

## Project B — Geography dataset inventory and safe organizer

**Lessons:** 004–009, 016, 018–023. Use copies of the existing [geography exercise files](../cli_course/geography_game/) or create equivalent dummy text files. Create inventory.sh that lists regular .txt files, line counts and a sorted manifest. No destructive action by default.

```bash
#!/usr/bin/env bash
set -euo pipefail
root=${1:?Provide a practice directory}
find "$root" -type f -name '*.txt' -print0 |
while IFS= read -r -d '' file; do
  printf '%s\t%s\n' "$(wc -l < "$file")" "$file"
done | sort -n
```

**Milestones:** identify paths, handle spaces, count lines, sort numerically, generate backup copy into a separate empty directory. Use explicit confirmation and destination validation if implementing an organizer; never recurse into its own output. **Acceptance:** handles hidden files and spaces, empty folder exits successfully, input unchanged, no real data removed. Newline-containing filenames require a machine-safe output format; the human TSV report assumes filenames without tabs/newlines. Stretch: add SHA-256 manifest and compare copies.

## Submission checklist

- [ ] Reproducible setup and run instructions
- [ ] Implementation covers the stated contract
- [ ] Happy-path and negative tests pass
- [ ] Known limitations and trade-offs documented
- [ ] Additional observations recorded in the relevant lesson's My notes
