# 07 — Git & Github

[Overview](../README.md) · [Master checklist](../LESSONS.md) · [Note-taking guide](../NOTE-TEMPLATE.md)

37 lessons. Each lesson includes its explanation, worked example, result, practice and any associated project material. Use a disposable lab; **My notes** is for your own observations.

### Lesson 165

**Git and GitHub Course Intro**

**Explanation.** Git stores local history; GitHub hosts repositories and collaboration metadata. A commit is a snapshot with parents and author information.

**Practice / apply.** Explain local repository, remote and working tree.

#### Worked example

```text
Working tree → staging index → commit → local branch → remote.
```

**Expected result / takeaway:** Git tracks local history; GitHub provides hosting and collaboration.

**My notes:**

### Lesson 166

**Introducing Git and GitHub**

**Explanation.** Git tracks file changes through snapshots; GitHub supports remotes, pull requests, issues and review.

**Practice / apply.** Draw working tree → index → commit → remote.

#### Worked example

```bash
git status; git log -1 --oneline; git remote -v
```

**Expected result / takeaway:** Inspect current branch state, latest commit and configured remotes independently.

#### 1. Git's data and state model

Git stores content-addressed objects: blobs hold file content, trees describe directories, commits point to trees and parents, and refs name commits. HEAD usually points to the checked-out branch. The working tree is your editable files; the index is the next commit snapshot; the repository contains history. A remote is a named repository location. Remote-tracking branches such as origin/main are local records updated by fetch.

```mermaid
flowchart LR
 W[Working tree] -->|git add| I[Index]
 I -->|git commit| L[Local branch]
 L -->|git push| R[Remote branch]
 R -->|git fetch| T[Remote-tracking ref]
 T -->|merge or rebase| L
```

**My notes:**

### Lesson 167

**Your first GitHub project**

**Explanation.** A GitHub repository holds versioned files; README explains usage and license defines reuse rights.

**Practice / apply.** Create a disposable repository and add README.md.

#### Worked example

```bash
git init -b main course-demo; cd course-demo; printf '# Demo\n' > README.md; git add README.md; git commit -m 'Initialize demo'
```

**Expected result / takeaway:** A first commit creates a snapshot; the sandbox setup below supplies local identity and a remote.

#### 2. Reproducible sandbox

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

**My notes:**

### Lesson 168

**NEW: Give it a go**

**Explanation.** Practice creating a repository and a meaningful first commit.

**Practice / apply.** Clone a test repo, make a change and inspect history.

#### Worked example

```bash
git status --short; git log --oneline
```

**Expected result / takeaway:** A clean working tree and at least one commit demonstrate the initial workflow.

**My notes:**

### Lesson 169

**Coding locally**

**Explanation.** Local editing happens in the working tree. A clone contains Git history and remote configuration.

**Practice / apply.** git clone <repo-url>; git remote -v; git status.

#### Worked example

```bash
git clone /path/to/sandbox/remote.git local-copy; cd local-copy; git remote -v
```

**Expected result / takeaway:** The clone includes history and an origin pointing at the remote.

**My notes:**

### Lesson 170

**Git Workflow**

**Explanation.** The normal workflow is edit, inspect, stage, commit and push. Commits should be focused and reversible.

**Practice / apply.** git status; git diff; git add file; git diff --staged; git commit.

#### Worked example

```bash
printf '\nUsage\n' >> README.md; git diff; git add README.md; git diff --staged; git commit -m 'Document usage'
```

**Expected result / takeaway:** The staged diff is what enters the commit, not all working-tree changes.

**My notes:**

### Lesson 171

**GitHub Desktop**

**Explanation.** GitHub Desktop provides a UI over Git operations. Review staged files and branch before committing.

**Practice / apply.** Reproduce a commit in the UI and inspect it using git log -1.

#### Worked example

```text
GitHub Desktop: select sandbox repo → inspect changed files → select file → enter commit message → Commit.
```

**Expected result / takeaway:** Verify the same commit in CLI with git log -1; GUI state is still Git state.

**My notes:**

### Lesson 172

**.gitignore**

**Explanation.** .gitignore prevents untracked matching paths from being added; it does not remove already tracked files or erase history.

**Practice / apply.** Add node_modules/ and .env; use git check-ignore -v .env; never commit credentials.

#### Worked example

```bash
printf 'node_modules/\n.env\n' > .gitignore; touch .env; git check-ignore -v .env
```

**Expected result / takeaway:** The matching ignore rule is printed. Already tracked secrets must be revoked and removed from use.

**My notes:**

### Lesson 173

**Source Control in VS Code**

**Explanation.** VS Code source control exposes changes, staging and diff. Partial staging can isolate independent changes.

**Practice / apply.** Stage one hunk and inspect git diff --staged in the terminal.

#### Worked example

```text
VS Code Source Control: inspect diff → stage selected hunk → commit.
```

**Expected result / takeaway:** Partial staging can commit only the selected changes; use git diff --staged to verify.

**My notes:**

### Lesson 174

**Branching in VS Code**

**Explanation.** Branches are movable pointers to commits; switching changes the working tree and HEAD.

**Practice / apply.** Create a feature branch via VS Code and verify git branch --show-current.

#### Worked example

```bash
git switch -c feature/docs; git branch --show-current
```

**Expected result / takeaway:** Prints feature/docs. VS Code's branch selector changes the same HEAD reference.

**My notes:**

### Lesson 175

**Pull Requests**

**Explanation.** A pull request proposes integrating a branch and provides review, checks and conversation. A PR is not itself a Git object.

**Practice / apply.** Open a small test PR with summary, verification and linked issue.

#### Worked example

```text
PR example: base main, compare feature/docs; summary "Document local startup", test "Verified instructions in clean clone".
```

**Expected result / takeaway:** A PR proposes integration and captures review/test evidence, not a new local Git object.

#### 3. Branching, staging, PRs and reviews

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

**My notes:**

### Lesson 176

**NEW: Over to you**

**Explanation.** Practice the branch-to-PR workflow end to end.

**Practice / apply.** Make a README correction on a new branch and review the diff before merging.

#### Worked example

```bash
git diff main...HEAD; git log main..HEAD --oneline
```

**Expected result / takeaway:** Inspect the proposed branch changes and commits before opening a PR.

**My notes:**

### Lesson 177

**Become a Git Pro**

**Explanation.** Git fluency means understanding state transitions, not memorizing GUI clicks.

**Practice / apply.** Draw HEAD, index, working tree and remote tracking branches.

#### Worked example

```text
HEAD points to feature/docs, index holds staged README, working tree contains an unstaged edit.
```

**Expected result / takeaway:** The next commit contains the index, not the unstaged edit.

**My notes:**

### Lesson 178

**Install Git**

**Explanation.** Install Git from a trusted package manager and configure identity per context.

**Practice / apply.** git --version; git config --get user.name; git config --get user.email.

#### Worked example

```bash
git --version; git config --local user.name "Course Student"; git config --local user.email student@example.test
```

**Expected result / takeaway:** Repository-local identity applies to this sandbox without changing global configuration.

**My notes:**

### Lesson 179

**git init**

**Explanation.** git init creates the local .git metadata directory and an initial branch.

**Practice / apply.** In a sandbox, git init -b main; inspect git status before the first commit.

#### Worked example

```bash
git init -b main sandbox; cd sandbox; git status
```

**Expected result / takeaway:** Initialized an empty repository on main; the branch has no commit yet.

**My notes:**

### Lesson 180

**Making changes, staging and committing**

**Explanation.** git add copies selected content into the index; commit records that index, not every working-tree change.

**Practice / apply.** Edit two files, stage one, commit and inspect the remaining modification.

#### Worked example

```bash
printf 'one\n' > a.txt; printf 'two\n' > b.txt; git add a.txt; git commit -m 'Add a'; git status --short
```

**Expected result / takeaway:** b.txt remains untracked; only a.txt was committed.

**My notes:**

### Lesson 181

**git diff**

**Explanation.** git diff shows unstaged changes by default; --staged compares index against HEAD.

**Practice / apply.** Modify and stage a file, then edit again; compare both diffs.

#### Worked example

```bash
printf 'v1\n' > a.txt; git add a.txt; printf 'v2\n' > a.txt; git diff; git diff --staged
```

**Expected result / takeaway:** Unstaged diff shows v1→v2; staged diff compares the index's v1 against HEAD.

**My notes:**

### Lesson 182

**git push**

**Explanation.** git push updates a remote ref if permissions and ancestry allow it. Set upstream when publishing a new branch.

**Practice / apply.** git push -u origin feature/demo; explain non-fast-forward rejection.

#### Worked example

```bash
git push -u origin feature/docs; git branch -vv
```

**Expected result / takeaway:** Sets upstream; later pushes can use the tracked branch. A non-fast-forward push is rejected.

**My notes:**

### Lesson 183

**Terminal branching**

**Explanation.** git switch -c creates and switches to a branch; git branch lists refs.

**Practice / apply.** Create a test branch, commit, switch back and compare files.

#### Worked example

```bash
git switch -c feature/demo; git branch; git switch main
```

**Expected result / takeaway:** A branch is a movable reference; switching updates files to match the chosen branch.

**My notes:**

### Lesson 184

**Best practice**

**Explanation.** Keep branches small, use clear commit messages, avoid secrets and review diffs. Prefer safe operations over history rewriting on shared branches.

**Practice / apply.** Inspect git status and git diff --staged before every commit.

#### Worked example

```bash
git status --short; git diff --staged; git log -1 --oneline
```

**Expected result / takeaway:** Review exactly what will be committed; use small descriptive commits and never commit secrets.

**My notes:**

### Lesson 185

**NEW: Time to shine**

**Explanation.** Practice terminal Git without relying on UI state.

**Practice / apply.** Create a branch, stage a change, commit, push and inspect remote tracking.

#### Worked example

```bash
git switch -c practice/readme; printf '\nPractice\n' >> README.md; git add README.md; git commit -m 'Add practice note'
```

**Expected result / takeaway:** A focused commit on a new branch can be independently reviewed.

**My notes:**

### Lesson 186

**Collaboration**

**Explanation.** Collaboration needs predictable branches, review and communication about ownership.

**Practice / apply.** Agree on a branch naming convention and a definition of done for a sample project.

#### Worked example

```text
Alice owns API contract; Bob owns storage. Both branch from main, publish PRs, run integration tests and communicate schema changes.
```

**Expected result / takeaway:** Small ownership boundaries reduce conflicts but do not remove integration risks.

**My notes:**

### Lesson 187

**Collaborative branching**

**Explanation.** Multiple collaborators can branch from a common base and merge independently. Fetch and integrate remote changes before final review.

**Practice / apply.** Use two local clones of a sandbox remote and practice updating branches.

#### Worked example

```bash
git fetch origin; git switch feature/docs; git merge origin/main
```

**Expected result / takeaway:** Brings incoming main changes into the feature branch without rewriting shared commits.

#### 6. Collaboration exercise

Create a second clone of the sandbox remote; commit an independent change and push it, then fetch in the first clone. Inspect the difference before merging. In real repositories, use issues with reproducible steps and acceptance criteria, link PRs to issues, and use projects to manage work state. Forks create server-side copies while clones create local copies; upstream usually denotes the original repository in a fork workflow.

**Mastery check and answers:** What does git commit record? The staged snapshot. Does fetch modify the working tree? No. What is the safe way to undo a shared bad commit? Revert. What creates a new commit identity during rebase? Replaying a commit onto a different parent. Why does a required review matter? It adds an independent check of behavior, security and maintainability before integration.

References: [Pro Git](https://git-scm.com/book/en/v2), [GitHub documentation](https://docs.github.com/).

**My notes:**

### Lesson 188

**Code Reviews**

**Explanation.** Code review checks correctness, tests, security and maintainability; explain impact rather than personal preference.

**Practice / apply.** Review a sample PR for validation, errors and regression risk.

#### Worked example

```text
Review example: "This route accepts body.userId; derive identity from the session and add a cross-user regression test."
```

**Expected result / takeaway:** A useful review names the invariant, impact and verification rather than stylistic preference.

**My notes:**

### Lesson 189

**Merge Conflicts**

**Explanation.** Merge conflicts arise when Git cannot reconcile overlapping changes. Inspect both sides, resolve deliberately, test and stage.

**Practice / apply.** Create conflicting edits in a sandbox; git status; resolve markers; git add; complete merge.

#### Worked example

```bash
git merge feature/config; git status; git diff --name-only --diff-filter=U
```

**Expected result / takeaway:** Conflicting files are listed. Resolve their intended semantics and stage before completing the merge.

#### 4. Worked merge conflict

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

**My notes:**

### Lesson 190

**Gits and Pieces**

**Explanation.** Advanced commands help inspect, temporarily save and correct changes. Understand whether each operation rewrites history or only the working tree.

**Practice / apply.** Categorize fetch, stash, revert, reset and rebase by their effects.

#### Worked example

```text
Inspect: log/diff/fetch. Save temporarily: stash. Undo shared: revert. Rewrite private history: reset/rebase.
```

**Expected result / takeaway:** Choose the command based on whether the working tree, index or commit history must change.

#### 5. Advanced history operations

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

**My notes:**

### Lesson 191

**git fetch**

**Explanation.** git fetch downloads remote objects and updates remote-tracking refs without integrating them into the current branch.

**Practice / apply.** git fetch origin; git log HEAD..origin/main --oneline.

#### Worked example

```bash
git fetch origin; git log HEAD..origin/main --oneline
```

**Expected result / takeaway:** Downloads remote changes and lists commits not present in HEAD; working tree remains unchanged.

**My notes:**

### Lesson 192

**git log**

**Explanation.** git log walks reachable commits; --graph --oneline --all helps visualize branches.

**Practice / apply.** Find the commit that changed a file using git log -- path.

#### Worked example

```bash
git log --graph --oneline --all; git log -- README.md
```

**Expected result / takeaway:** The first shows branch ancestry; the second filters commits affecting README.

**My notes:**

### Lesson 193

**git stash**

**Explanation.** git stash temporarily stores tracked working/index changes; -u includes untracked files. Apply preserves the stash; pop removes it on success.

**Practice / apply.** git stash push -m demo; git stash list; git stash apply.

#### Worked example

```bash
git stash push -u -m 'temporary work'; git stash list; git stash apply
```

**Expected result / takeaway:** Work can be restored without deleting the stash; pop would remove it only after successful application.

**My notes:**

### Lesson 194

**git revert**

**Explanation.** git revert creates a new commit that reverses a previous commit, preserving shared history.

**Practice / apply.** Revert a disposable commit and inspect both commits in git log.

#### Worked example

```bash
git revert HEAD; git log -2 --oneline
```

**Expected result / takeaway:** Creates an inverse commit without erasing the original; appropriate for shared history.

**My notes:**

### Lesson 195

**git reset**

**Explanation.** git reset moves HEAD; --soft preserves index and tree, --mixed resets index, --hard also changes working files.

**Practice / apply.** Test only on a sandbox branch; explain why hard reset can discard work.

#### Worked example

```bash
# Disposable branch only
git reset --soft HEAD~1; git status
git reset --mixed HEAD; git status
```

**Expected result / takeaway:** Soft keeps staged content; mixed unstages it. Hard reset additionally discards tracked working changes.

**My notes:**

### Lesson 196

**git rebase**

**Explanation.** git rebase replays commits onto a new base, creating new commit IDs. Avoid rebasing shared history without coordination.

**Practice / apply.** Rebase a private practice branch onto main, resolve conflicts and compare git log.

#### Worked example

```bash
# Private feature branch only
git fetch origin; git rebase origin/main; git log --oneline --graph
```

**Expected result / takeaway:** Feature commits are replayed onto the new base with new IDs; resolve conflicts or abort deliberately.

**My notes:**

### Lesson 197

**Other GitHub Features**

**Explanation.** GitHub provides profiles, discovery, forks, issues and planning beyond Git itself.

**Practice / apply.** Identify which features work offline in Git versus require GitHub.

#### Worked example

```text
Git: commits, refs, diffs. GitHub: hosted PRs, issues, Actions, projects, profiles and permissions.
```

**Expected result / takeaway:** Git works offline; platform features need the hosting service.

**My notes:**

### Lesson 198

**GitHub Profiles**

**Explanation.** A profile README can communicate projects, interests and technical evidence. Avoid publishing private contact or credential data.

**Practice / apply.** Create a concise profile README in a sandbox or your username repository.

#### Worked example

```markdown
# Backend engineer
Projects: Inventory API — tests, SQL constraints, deployment and recovery notes.
```

**Expected result / takeaway:** A concise profile links to demonstrable work; exclude private contact details and secrets.

**My notes:**

### Lesson 199

**Stars, forking and cloning**

**Explanation.** Stars bookmark/show interest; forks are server-side repository copies; clones are local copies.

**Practice / apply.** Draw upstream → fork → clone and explain origin versus upstream.

#### Worked example

```text
upstream repository → fork on GitHub → clone on workstation. Star bookmarks or signals interest.
```

**Expected result / takeaway:** A fork is hosted; a clone is local; neither automatically synchronizes all future upstream changes.

**My notes:**

### Lesson 200

**GitHub Issues**

**Explanation.** Issues track bugs, tasks and proposals; effective reports contain reproduction, expected/actual behavior and acceptance criteria.

**Practice / apply.** Draft a bug issue with a minimal reproduction.

#### Worked example

```text
Issue: POST /orders accepts negative quantity. Reproduce with quantity=-1. Expected 400; actual 201. Acceptance: reject and test.
```

**Expected result / takeaway:** A good issue is reproducible and has clear completion criteria.

**My notes:**

### Lesson 201

**GitHub Projects**

**Explanation.** GitHub Projects organize work using fields and views across issues/PRs. Keep state and acceptance criteria useful rather than duplicating documentation.

**Practice / apply.** Create a small board with Todo, In Progress and Done.

#### Worked example

```text
Project board: Todo: validate payload; In progress: integration tests; Done: schema migration.
```

**Expected result / takeaway:** A project view tracks workflow; issues/PRs remain the source of implementation evidence.

**My notes:**

