#!/usr/bin/env bash
set -euo pipefail
lab=$(mktemp -d)
printf 'Disposable repository: %s\n' "$lab"
git init --bare --initial-branch=main "$lab/remote.git"
git clone "$lab/remote.git" "$lab/alice"
git -C "$lab/alice" config user.name Alice
git -C "$lab/alice" config user.email alice@example.test
printf 'mode=base\n' > "$lab/alice/config.txt"
git -C "$lab/alice" add config.txt
git -C "$lab/alice" commit -m 'Initial config'
git -C "$lab/alice" push -u origin main
git clone "$lab/remote.git" "$lab/bob"
git -C "$lab/bob" config user.name Bob
git -C "$lab/bob" config user.email bob@example.test
git -C "$lab/alice" switch -c feature/alice
printf 'mode=alice\n' > "$lab/alice/config.txt"
git -C "$lab/alice" commit -am 'Alice change'
git -C "$lab/alice" switch main
git -C "$lab/alice" merge --no-ff feature/alice
git -C "$lab/alice" push origin main
git -C "$lab/bob" switch -c feature/bob
printf 'mode=bob\n' > "$lab/bob/config.txt"
git -C "$lab/bob" commit -am 'Bob change'
git -C "$lab/bob" fetch origin
printf 'Now practice: git -C "%s/bob" merge origin/main\n' "$lab"
printf 'A conflict is expected. Resolve config.txt deliberately, stage and commit.\n'
