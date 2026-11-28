# 07 — Git & Github

[Overview](../README.md) · [Master checklist](../LESSONS.md) · [Note-taking guide](../NOTE-TEMPLATE.md)

37 entries. Independent companion notes based on lesson titles and standard engineering knowledge, not video transcripts. Examples are illustrative; record course-specific differences in your own notes.

### Lesson 165

**Git and GitHub Course Intro** · 1:06

**Concept and mental model.** Git stores local history; GitHub hosts repositories and collaboration metadata. A commit is a snapshot with parents and author information.

**Practice / active recall.** Explain local repository, remote and working tree.

**My notes:** <!-- Add your own observations here. -->

### Lesson 166

**Introducing Git and GitHub** · 6:53

**Concept and mental model.** Git tracks file changes through snapshots; GitHub supports remotes, pull requests, issues and review.

**Practice / active recall.** Draw working tree → index → commit → remote.

**My notes:** <!-- Add your own observations here. -->

### Lesson 167

**Your first GitHub project** · 4:47

**Concept and mental model.** A GitHub repository holds versioned files; README explains usage and license defines reuse rights.

**Practice / active recall.** Create a disposable repository and add README.md.

**My notes:** <!-- Add your own observations here. -->

### Lesson 168

**NEW: Give it a go** · 0:53

**Concept and mental model.** Practice creating a repository and a meaningful first commit.

**Practice / active recall.** Clone a test repo, make a change and inspect history.

**My notes:** <!-- Add your own observations here. -->

### Lesson 169

**Coding locally** · 0:46

**Concept and mental model.** Local editing happens in the working tree. A clone contains Git history and remote configuration.

**Practice / active recall.** git clone <repo-url>; git remote -v; git status.

**My notes:** <!-- Add your own observations here. -->

### Lesson 170

**Git Workflow** · 4:22

**Concept and mental model.** The normal workflow is edit, inspect, stage, commit and push. Commits should be focused and reversible.

**Practice / active recall.** git status; git diff; git add file; git diff --staged; git commit.

**My notes:** <!-- Add your own observations here. -->

### Lesson 171

**GitHub Desktop** · 7:50

**Concept and mental model.** GitHub Desktop provides a UI over Git operations. Review staged files and branch before committing.

**Practice / active recall.** Reproduce a commit in the UI and inspect it using git log -1.

**My notes:** <!-- Add your own observations here. -->

### Lesson 172

**.gitignore** · 2:08

**Concept and mental model.** .gitignore prevents untracked matching paths from being added; it does not remove already tracked files or erase history.

**Practice / active recall.** Add node_modules/ and .env; use git check-ignore -v .env; never commit credentials.

**My notes:** <!-- Add your own observations here. -->

### Lesson 173

**Source Control in VS Code** · 5:29

**Concept and mental model.** VS Code source control exposes changes, staging and diff. Partial staging can isolate independent changes.

**Practice / active recall.** Stage one hunk and inspect git diff --staged in the terminal.

**My notes:** <!-- Add your own observations here. -->

### Lesson 174

**Branching in VS Code** · 4:13

**Concept and mental model.** Branches are movable pointers to commits; switching changes the working tree and HEAD.

**Practice / active recall.** Create a feature branch via VS Code and verify git branch --show-current.

**My notes:** <!-- Add your own observations here. -->

### Lesson 175

**Pull Requests** · 2:35

**Concept and mental model.** A pull request proposes integrating a branch and provides review, checks and conversation. A PR is not itself a Git object.

**Practice / active recall.** Open a small test PR with summary, verification and linked issue.

**My notes:** <!-- Add your own observations here. -->

### Lesson 176

**NEW: Over to you** · 1:03

**Concept and mental model.** Practice the branch-to-PR workflow end to end.

**Practice / active recall.** Make a README correction on a new branch and review the diff before merging.

**My notes:** <!-- Add your own observations here. -->

### Lesson 177

**Become a Git Pro** · 0:52

**Concept and mental model.** Git fluency means understanding state transitions, not memorizing GUI clicks.

**Practice / active recall.** Draw HEAD, index, working tree and remote tracking branches.

**My notes:** <!-- Add your own observations here. -->

### Lesson 178

**Install Git** · 1:23

**Concept and mental model.** Install Git from a trusted package manager and configure identity per context.

**Practice / active recall.** git --version; git config --get user.name; git config --get user.email.

**My notes:** <!-- Add your own observations here. -->

### Lesson 179

**git init** · 2:53

**Concept and mental model.** git init creates the local .git metadata directory and an initial branch.

**Practice / active recall.** In a sandbox, git init -b main; inspect git status before the first commit.

**My notes:** <!-- Add your own observations here. -->

### Lesson 180

**Making changes, staging and committing** · 2:32

**Concept and mental model.** git add copies selected content into the index; commit records that index, not every working-tree change.

**Practice / active recall.** Edit two files, stage one, commit and inspect the remaining modification.

**My notes:** <!-- Add your own observations here. -->

### Lesson 181

**git diff** · 0:42

**Concept and mental model.** git diff shows unstaged changes by default; --staged compares index against HEAD.

**Practice / active recall.** Modify and stage a file, then edit again; compare both diffs.

**My notes:** <!-- Add your own observations here. -->

### Lesson 182

**git push** · 1:41

**Concept and mental model.** git push updates a remote ref if permissions and ancestry allow it. Set upstream when publishing a new branch.

**Practice / active recall.** git push -u origin feature/demo; explain non-fast-forward rejection.

**My notes:** <!-- Add your own observations here. -->

### Lesson 183

**Terminal branching** · 2:55

**Concept and mental model.** git switch -c creates and switches to a branch; git branch lists refs.

**Practice / active recall.** Create a test branch, commit, switch back and compare files.

**My notes:** <!-- Add your own observations here. -->

### Lesson 184

**Best practice** · 2:05

**Concept and mental model.** Keep branches small, use clear commit messages, avoid secrets and review diffs. Prefer safe operations over history rewriting on shared branches.

**Practice / active recall.** Inspect git status and git diff --staged before every commit.

**My notes:** <!-- Add your own observations here. -->

### Lesson 185

**NEW: Time to shine** · 1:00

**Concept and mental model.** Practice terminal Git without relying on UI state.

**Practice / active recall.** Create a branch, stage a change, commit, push and inspect remote tracking.

**My notes:** <!-- Add your own observations here. -->

### Lesson 186

**Collaboration** · 1:14

**Concept and mental model.** Collaboration needs predictable branches, review and communication about ownership.

**Practice / active recall.** Agree on a branch naming convention and a definition of done for a sample project.

**My notes:** <!-- Add your own observations here. -->

### Lesson 187

**Collaborative branching** · 2:21

**Concept and mental model.** Multiple collaborators can branch from a common base and merge independently. Fetch and integrate remote changes before final review.

**Practice / active recall.** Use two local clones of a sandbox remote and practice updating branches.

**My notes:** <!-- Add your own observations here. -->

### Lesson 188

**Code Reviews** · 7:22

**Concept and mental model.** Code review checks correctness, tests, security and maintainability; explain impact rather than personal preference.

**Practice / active recall.** Review a sample PR for validation, errors and regression risk.

**My notes:** <!-- Add your own observations here. -->

### Lesson 189

**Merge Conflicts** · 6:48

**Concept and mental model.** Merge conflicts arise when Git cannot reconcile overlapping changes. Inspect both sides, resolve deliberately, test and stage.

**Practice / active recall.** Create conflicting edits in a sandbox; git status; resolve markers; git add; complete merge.

**My notes:** <!-- Add your own observations here. -->

### Lesson 190

**Gits and Pieces** · 1:16

**Concept and mental model.** Advanced commands help inspect, temporarily save and correct changes. Understand whether each operation rewrites history or only the working tree.

**Practice / active recall.** Categorize fetch, stash, revert, reset and rebase by their effects.

**My notes:** <!-- Add your own observations here. -->

### Lesson 191

**git fetch** · 3:36

**Concept and mental model.** git fetch downloads remote objects and updates remote-tracking refs without integrating them into the current branch.

**Practice / active recall.** git fetch origin; git log HEAD..origin/main --oneline.

**My notes:** <!-- Add your own observations here. -->

### Lesson 192

**git log** · 0:38

**Concept and mental model.** git log walks reachable commits; --graph --oneline --all helps visualize branches.

**Practice / active recall.** Find the commit that changed a file using git log -- path.

**My notes:** <!-- Add your own observations here. -->

### Lesson 193

**git stash** · 2:42

**Concept and mental model.** git stash temporarily stores tracked working/index changes; -u includes untracked files. Apply preserves the stash; pop removes it on success.

**Practice / active recall.** git stash push -m demo; git stash list; git stash apply.

**My notes:** <!-- Add your own observations here. -->

### Lesson 194

**git revert** · 2:06

**Concept and mental model.** git revert creates a new commit that reverses a previous commit, preserving shared history.

**Practice / active recall.** Revert a disposable commit and inspect both commits in git log.

**My notes:** <!-- Add your own observations here. -->

### Lesson 195

**git reset** · 1:49

**Concept and mental model.** git reset moves HEAD; --soft preserves index and tree, --mixed resets index, --hard also changes working files.

**Practice / active recall.** Test only on a sandbox branch; explain why hard reset can discard work.

**My notes:** <!-- Add your own observations here. -->

### Lesson 196

**git rebase** · 5:28

**Concept and mental model.** git rebase replays commits onto a new base, creating new commit IDs. Avoid rebasing shared history without coordination.

**Practice / active recall.** Rebase a private practice branch onto main, resolve conflicts and compare git log.

**My notes:** <!-- Add your own observations here. -->

### Lesson 197

**Other GitHub Features** · 0:23

**Concept and mental model.** GitHub provides profiles, discovery, forks, issues and planning beyond Git itself.

**Practice / active recall.** Identify which features work offline in Git versus require GitHub.

**My notes:** <!-- Add your own observations here. -->

### Lesson 198

**GitHub Profiles** · 2:26

**Concept and mental model.** A profile README can communicate projects, interests and technical evidence. Avoid publishing private contact or credential data.

**Practice / active recall.** Create a concise profile README in a sandbox or your username repository.

**My notes:** <!-- Add your own observations here. -->

### Lesson 199

**Stars, forking and cloning** · 3:54

**Concept and mental model.** Stars bookmark/show interest; forks are server-side repository copies; clones are local copies.

**Practice / active recall.** Draw upstream → fork → clone and explain origin versus upstream.

**My notes:** <!-- Add your own observations here. -->

### Lesson 200

**GitHub Issues** · 2:35

**Concept and mental model.** Issues track bugs, tasks and proposals; effective reports contain reproduction, expected/actual behavior and acceptance criteria.

**Practice / active recall.** Draft a bug issue with a minimal reproduction.

**My notes:** <!-- Add your own observations here. -->

### Lesson 201

**GitHub Projects** · 3:40

**Concept and mental model.** GitHub Projects organize work using fields and views across issues/PRs. Keep state and acceptance criteria useful rather than duplicating documentation.

**Practice / active recall.** Create a small board with Todo, In Progress and Done.

**My notes:** <!-- Add your own observations here. -->

