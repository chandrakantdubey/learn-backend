#!/usr/bin/env bash
set -euo pipefail
if [[ $# -ne 1 || ! -f "$1" || ! -r "$1" ]]; then
  printf 'Usage: bash %s readable-log\n' "$0" >&2
  exit 2
fi
# Redirect input so a filename starting with "-" cannot be interpreted as an awk option.
LC_ALL=C awk '/^ERROR / {sub(/^ERROR /,""); counts[$0]++}
  END {for(reason in counts) printf "%d\t%s\n",counts[reason],reason}' < "$1" |
  LC_ALL=C sort -k1,1nr -k2
