# Version control — projects

[Project index](README.md) · [Related module](../modules/07-git-and-github.md) · [Course overview](../README.md)

These are original course projects. Code fragments are starting/reference implementations; complete the milestones and verify each acceptance test in your lab.

## Project A — Two-developer collaboration simulation

**Lessons:** 165–189. Create a disposable local bare repository and two clones; configure local identities, not global settings.

```bash
lab=$(mktemp -d)
git init --bare --initial-branch=main "$lab/remote.git"
git clone "$lab/remote.git" "$lab/alice"
cd "$lab/alice"
git config user.name Alice
git config user.email alice@example.test
printf 'mode=base\n' > config.txt
git add config.txt; git commit -m 'Initial configuration'; git push -u origin main
git clone "$lab/remote.git" "$lab/bob"
```

Configure Bob's identity, create feature branches in both clones, edit same line differently, merge Alice to main, then fetch and merge main into Bob's feature. Resolve conflict to a documented intended result. **Acceptance:** both commits retained, no conflict markers, clean working tree, graph shows merge, final config correct. Stretch: use a private sandbox GitHub repository and open a PR with review checklist.

## Project B — Recovery drill and history reasoning

**Lessons:** 190–201. In a disposable repo with three commits, practice staged/unstaged changes, stash, revert and private rebase. Create a log of commands and resulting SHA/working-tree/index states.

```bash
git log --graph --oneline --all
git status --short
git diff
git diff --staged
# On disposable work only:
git stash push -u -m 'practice draft'
git stash list
git stash apply
```

Create a deliberately bad commit, use revert to undo it, and verify original commit remains in history. On a separate private branch practice reset --soft, then commit reconstructed changes; rebase onto a new base, resolving conflict. **Acceptance:** demonstrate which operations rewrite IDs; no forced push or lost real work; explain recovery using reflog in disposable repo. Stretch: add issue template with repro, expected result and test acceptance; require PR checks in sandbox.

## Submission checklist

- [ ] Reproducible setup and run instructions
- [ ] Implementation covers the stated contract
- [ ] Happy-path and negative tests pass
- [ ] Known limitations and trade-offs documented
- [ ] Additional observations recorded in the relevant lesson's My notes
