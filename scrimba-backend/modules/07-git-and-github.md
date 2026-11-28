# 07 — Git & Github

[Overview](../README.md) · [Master checklist](../LESSONS.md) · [Note-taking guide](../NOTE-TEMPLATE.md)

37 lessons. Study the course chapter, then use the numbered lesson explanations and exercises as a detailed topic reference. Only **My notes** is reserved for your additions.

## Course chapter: version control and collaboration

### 1. Git's data and state model

Git stores content-addressed objects: blobs hold file content, trees describe directories, commits point to trees and parents, and refs name commits. HEAD usually points to the checked-out branch. The working tree is your editable files; the index is the next commit snapshot; the repository contains history. A remote is a named repository location. Remote-tracking branches such as origin/main are local records updated by fetch.

```mermaid
flowchart LR
 W[Working tree] -->|git add| I[Index]
 I -->|git commit| L[Local branch]
 L -->|git push| R[Remote branch]
 R -->|git fetch| T[Remote-tracking ref]
 T -->|merge or rebase| L
```

### 2. Reproducible sandbox

The following creates a disposable local remote and working clone, allowing push/fetch practice without changing any real repository.

```bash
lab=$(mktemp -d)
git init --bare --initial-branch=main "$lab/remote.git"
git clone "$lab/remote.git" "$lab/work"
cd "$lab/work" || exit 1
git config user.name "Course Student"
git config user.email "student@example.test"
printf '# Demo\n' > README.md
printf 'node_modules/\n.env\ndist/\n' > .gitignore
git add README.md .gitignore
git diff --staged
git commit -m "Initialize demo"
git push -u origin main
git status
git log --oneline
```

.gitignore applies to untracked paths, not tracked content. If secrets were committed, remove them from use by rotating/revoking them; simply ignoring or deleting the file does not erase history. A profile README and issues/projects help communicate work, but commits and tests are the evidence of engineering ability.

### 3. Branching, staging, PRs and reviews

```bash
git switch -c feature/docs
printf '\nUsage: run the application.\n' >> README.md
git diff
git add README.md
git diff --staged
git commit -m "Document usage"
git push -u origin feature/docs
git switch main
git merge --no-ff feature/docs
git push origin main
git log --graph --oneline --all
```

On GitHub, a pull request proposes changes between branches, enabling review and automated checks. A good PR states the reason, the important behavior changes, test evidence and known trade-offs. Prefer small focused commits. GitHub Desktop and VS Code expose the same underlying state transitions; verify with git status when uncertain.

### 4. Worked merge conflict

In the sandbox, create diverging edits to the same line.

```bash
printf 'mode=base\n' > config.txt
git add config.txt && git commit -m "Add config"
git switch -c feature/config
printf 'mode=feature\n' > config.txt
git add config.txt && git commit -m "Set feature config"
git switch main
printf 'mode=main\n' > config.txt
git add config.txt && git commit -m "Set main config"
git merge feature/config  # expected conflict
git status
cat config.txt
# Decide the correct intended result, then:
printf 'mode=resolved\n' > config.txt
git add config.txt
git commit -m "Resolve config conflict"
```

Git cannot infer business intent from conflicting lines. Resolve using tests and domain knowledge, not blind acceptance of ours/theirs. If you need to abandon an in-progress merge, git merge --abort is often appropriate.

### 5. Advanced history operations

| Operation | Effect | Appropriate use |
| --- | --- | --- |
| fetch | Updates remote-tracking refs, not working tree | Inspect incoming changes |
| log | Reads history | Find changes and ownership |
| stash | Temporarily saves working/index changes | Short interruption |
| revert | Creates a new inverse commit | Undo a shared commit |
| reset --soft | Moves HEAD, keeps index/tree | Rework private commits |
| reset --mixed | Moves HEAD, resets index | Re-stage private work |
| reset --hard | Also changes working tree | Destructive; disposable work only |
| rebase | Replays commits with new IDs | Integrate changes on private branches |

```bash
git fetch origin
git log --oneline HEAD..origin/main
git log --oneline -- README.md
printf '\nDraft\n' >> README.md
git stash push -m "draft documentation"
git stash list
git stash apply
git diff
# Restore only the known disposable draft
git restore README.md
```

Revert is preferable for already shared history. In a disposable branch, make a commit and run git revert HEAD to see the inverse commit. Rebase is useful on private feature branches; avoid rewriting shared branches without coordination. If rewriting your own remote branch is necessary, use a deliberate force-with-lease workflow, not an unconditional force push. Protect main with required checks/review.

### 6. Collaboration exercise

Create a second clone of the sandbox remote; commit an independent change and push it, then fetch in the first clone. Inspect the difference before merging. In real repositories, use issues with reproducible steps and acceptance criteria, link PRs to issues, and use projects to manage work state. Forks create server-side copies while clones create local copies; upstream usually denotes the original repository in a fork workflow.

**Mastery check and answers:** What does git commit record? The staged snapshot. Does fetch modify the working tree? No. What is the safe way to undo a shared bad commit? Revert. What creates a new commit identity during rebase? Replaying a commit onto a different parent. Why does a required review matter? It adds an independent check of behavior, security and maintainability before integration.

References: [Pro Git](https://git-scm.com/book/en/v2), [GitHub documentation](https://docs.github.com/).


## Numbered lesson guide

### Lesson 165

**Git and GitHub Course Intro**

**Explanation.** Git stores local history; GitHub hosts repositories and collaboration metadata. A commit is a snapshot with parents and author information.

**Example / practice.** Explain local repository, remote and working tree.

**My notes:**

### Lesson 166

**Introducing Git and GitHub**

**Explanation.** Git tracks file changes through snapshots; GitHub supports remotes, pull requests, issues and review.

**Example / practice.** Draw working tree → index → commit → remote.

**My notes:**

### Lesson 167

**Your first GitHub project**

**Explanation.** A GitHub repository holds versioned files; README explains usage and license defines reuse rights.

**Example / practice.** Create a disposable repository and add README.md.

**My notes:**

### Lesson 168

**NEW: Give it a go**

**Explanation.** Practice creating a repository and a meaningful first commit.

**Example / practice.** Clone a test repo, make a change and inspect history.

**My notes:**

### Lesson 169

**Coding locally**

**Explanation.** Local editing happens in the working tree. A clone contains Git history and remote configuration.

**Example / practice.** git clone <repo-url>; git remote -v; git status.

**My notes:**

### Lesson 170

**Git Workflow**

**Explanation.** The normal workflow is edit, inspect, stage, commit and push. Commits should be focused and reversible.

**Example / practice.** git status; git diff; git add file; git diff --staged; git commit.

**My notes:**

### Lesson 171

**GitHub Desktop**

**Explanation.** GitHub Desktop provides a UI over Git operations. Review staged files and branch before committing.

**Example / practice.** Reproduce a commit in the UI and inspect it using git log -1.

**My notes:**

### Lesson 172

**.gitignore**

**Explanation.** .gitignore prevents untracked matching paths from being added; it does not remove already tracked files or erase history.

**Example / practice.** Add node_modules/ and .env; use git check-ignore -v .env; never commit credentials.

**My notes:**

### Lesson 173

**Source Control in VS Code**

**Explanation.** VS Code source control exposes changes, staging and diff. Partial staging can isolate independent changes.

**Example / practice.** Stage one hunk and inspect git diff --staged in the terminal.

**My notes:**

### Lesson 174

**Branching in VS Code**

**Explanation.** Branches are movable pointers to commits; switching changes the working tree and HEAD.

**Example / practice.** Create a feature branch via VS Code and verify git branch --show-current.

**My notes:**

### Lesson 175

**Pull Requests**

**Explanation.** A pull request proposes integrating a branch and provides review, checks and conversation. A PR is not itself a Git object.

**Example / practice.** Open a small test PR with summary, verification and linked issue.

**My notes:**

### Lesson 176

**NEW: Over to you**

**Explanation.** Practice the branch-to-PR workflow end to end.

**Example / practice.** Make a README correction on a new branch and review the diff before merging.

**My notes:**

### Lesson 177

**Become a Git Pro**

**Explanation.** Git fluency means understanding state transitions, not memorizing GUI clicks.

**Example / practice.** Draw HEAD, index, working tree and remote tracking branches.

**My notes:**

### Lesson 178

**Install Git**

**Explanation.** Install Git from a trusted package manager and configure identity per context.

**Example / practice.** git --version; git config --get user.name; git config --get user.email.

**My notes:**

### Lesson 179

**git init**

**Explanation.** git init creates the local .git metadata directory and an initial branch.

**Example / practice.** In a sandbox, git init -b main; inspect git status before the first commit.

**My notes:**

### Lesson 180

**Making changes, staging and committing**

**Explanation.** git add copies selected content into the index; commit records that index, not every working-tree change.

**Example / practice.** Edit two files, stage one, commit and inspect the remaining modification.

**My notes:**

### Lesson 181

**git diff**

**Explanation.** git diff shows unstaged changes by default; --staged compares index against HEAD.

**Example / practice.** Modify and stage a file, then edit again; compare both diffs.

**My notes:**

### Lesson 182

**git push**

**Explanation.** git push updates a remote ref if permissions and ancestry allow it. Set upstream when publishing a new branch.

**Example / practice.** git push -u origin feature/demo; explain non-fast-forward rejection.

**My notes:**

### Lesson 183

**Terminal branching**

**Explanation.** git switch -c creates and switches to a branch; git branch lists refs.

**Example / practice.** Create a test branch, commit, switch back and compare files.

**My notes:**

### Lesson 184

**Best practice**

**Explanation.** Keep branches small, use clear commit messages, avoid secrets and review diffs. Prefer safe operations over history rewriting on shared branches.

**Example / practice.** Inspect git status and git diff --staged before every commit.

**My notes:**

### Lesson 185

**NEW: Time to shine**

**Explanation.** Practice terminal Git without relying on UI state.

**Example / practice.** Create a branch, stage a change, commit, push and inspect remote tracking.

**My notes:**

### Lesson 186

**Collaboration**

**Explanation.** Collaboration needs predictable branches, review and communication about ownership.

**Example / practice.** Agree on a branch naming convention and a definition of done for a sample project.

**My notes:**

### Lesson 187

**Collaborative branching**

**Explanation.** Multiple collaborators can branch from a common base and merge independently. Fetch and integrate remote changes before final review.

**Example / practice.** Use two local clones of a sandbox remote and practice updating branches.

**My notes:**

### Lesson 188

**Code Reviews**

**Explanation.** Code review checks correctness, tests, security and maintainability; explain impact rather than personal preference.

**Example / practice.** Review a sample PR for validation, errors and regression risk.

**My notes:**

### Lesson 189

**Merge Conflicts**

**Explanation.** Merge conflicts arise when Git cannot reconcile overlapping changes. Inspect both sides, resolve deliberately, test and stage.

**Example / practice.** Create conflicting edits in a sandbox; git status; resolve markers; git add; complete merge.

**My notes:**

### Lesson 190

**Gits and Pieces**

**Explanation.** Advanced commands help inspect, temporarily save and correct changes. Understand whether each operation rewrites history or only the working tree.

**Example / practice.** Categorize fetch, stash, revert, reset and rebase by their effects.

**My notes:**

### Lesson 191

**git fetch**

**Explanation.** git fetch downloads remote objects and updates remote-tracking refs without integrating them into the current branch.

**Example / practice.** git fetch origin; git log HEAD..origin/main --oneline.

**My notes:**

### Lesson 192

**git log**

**Explanation.** git log walks reachable commits; --graph --oneline --all helps visualize branches.

**Example / practice.** Find the commit that changed a file using git log -- path.

**My notes:**

### Lesson 193

**git stash**

**Explanation.** git stash temporarily stores tracked working/index changes; -u includes untracked files. Apply preserves the stash; pop removes it on success.

**Example / practice.** git stash push -m demo; git stash list; git stash apply.

**My notes:**

### Lesson 194

**git revert**

**Explanation.** git revert creates a new commit that reverses a previous commit, preserving shared history.

**Example / practice.** Revert a disposable commit and inspect both commits in git log.

**My notes:**

### Lesson 195

**git reset**

**Explanation.** git reset moves HEAD; --soft preserves index and tree, --mixed resets index, --hard also changes working files.

**Example / practice.** Test only on a sandbox branch; explain why hard reset can discard work.

**My notes:**

### Lesson 196

**git rebase**

**Explanation.** git rebase replays commits onto a new base, creating new commit IDs. Avoid rebasing shared history without coordination.

**Example / practice.** Rebase a private practice branch onto main, resolve conflicts and compare git log.

**My notes:**

### Lesson 197

**Other GitHub Features**

**Explanation.** GitHub provides profiles, discovery, forks, issues and planning beyond Git itself.

**Example / practice.** Identify which features work offline in Git versus require GitHub.

**My notes:**

### Lesson 198

**GitHub Profiles**

**Explanation.** A profile README can communicate projects, interests and technical evidence. Avoid publishing private contact or credential data.

**Example / practice.** Create a concise profile README in a sandbox or your username repository.

**My notes:**

### Lesson 199

**Stars, forking and cloning**

**Explanation.** Stars bookmark/show interest; forks are server-side repository copies; clones are local copies.

**Example / practice.** Draw upstream → fork → clone and explain origin versus upstream.

**My notes:**

### Lesson 200

**GitHub Issues**

**Explanation.** Issues track bugs, tasks and proposals; effective reports contain reproduction, expected/actual behavior and acceptance criteria.

**Example / practice.** Draft a bug issue with a minimal reproduction.

**My notes:**

### Lesson 201

**GitHub Projects**

**Explanation.** GitHub Projects organize work using fields and views across issues/PRs. Keep state and acceptance criteria useful rather than duplicating documentation.

**Example / practice.** Create a small board with Todo, In Progress and Done.

**My notes:**

