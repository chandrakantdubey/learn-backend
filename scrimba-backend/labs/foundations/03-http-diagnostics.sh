#!/usr/bin/env bash
set -euo pipefail
url=${1:-http://127.0.0.1:3000/health}
# Restrict this learning tool to the local loopback test server.
case "$url" in
  http://127.0.0.1:3000/*) ;;
  *) printf 'Use the local lab server at http://127.0.0.1:3000/\n' >&2; exit 2;;
esac
curl --noproxy '*' --proto '=http' --max-time 5 --connect-timeout 2 -sS -o /dev/null \
  -w 'status=%{http_code} connect=%{time_connect} first_byte=%{time_starttransfer} total=%{time_total}\n' -- "$url"
