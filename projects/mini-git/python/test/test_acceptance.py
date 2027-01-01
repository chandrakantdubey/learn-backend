import hashlib
import os
import shutil
import stat
import subprocess
import sys
import tempfile
import unittest
import zlib

TARGET = "reference" if os.environ.get("PROJECT_TARGET") == "reference" else "starter"
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", TARGET))

import mini_git as m  # noqa: E402

EMPTY_TREE = "4b825dc642cb6eb9a060e54bf8d69288fbee4904"
HAVE_GIT = shutil.which("git") is not None
ADA = m.Identity("Ada Lovelace", "ada@example.com")


def git(git_dir, *args):
    return subprocess.run(
        ["git", f"--git-dir={git_dir}", *args],
        check=True, capture_output=True, text=True, timeout=30,
    ).stdout


def read(path, mode="r"):
    with open(path, mode) as f:
        return f.read()


class RepoCase(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp(prefix="minigit-")
        self.addCleanup(shutil.rmtree, self.dir, ignore_errors=True)
        self.git_dir = os.path.join(self.dir, "r.git")
        self.repo = m.init_repo(self.git_dir)

    def object_path(self, sha):
        return os.path.join(self.git_dir, "objects", sha[:2], sha[2:])


class HashTest(unittest.TestCase):
    def test_hash_object_matches_known_git_hashes(self):
        self.assertEqual(m.hash_object("blob", "hello\n"), "ce013625030ba8dba906f756967f9e9ca394464a")
        self.assertEqual(m.hash_object("blob", ""), "e69de29bb2d1d6434b8b29ae775ad8c2e48c5391")
        self.assertEqual(m.hash_object("blob", b"hello\n"), "ce013625030ba8dba906f756967f9e9ca394464a")
        self.assertEqual(m.hash_object("tree", b""), EMPTY_TREE)
        expected = hashlib.sha1(b"blob 6\0" + "héllo".encode()).hexdigest()
        self.assertEqual(m.hash_object("blob", "héllo"), expected)


class ObjectTest(RepoCase):
    def test_init_repo_creates_the_layout_and_is_idempotent(self):
        self.assertEqual(read(os.path.join(self.git_dir, "HEAD")), "ref: refs/heads/main\n")
        self.assertTrue(os.path.isdir(os.path.join(self.git_dir, "objects")))
        self.assertTrue(os.path.isdir(os.path.join(self.git_dir, "refs", "heads")))
        self.assertEqual(
            read(os.path.join(self.git_dir, "config")),
            "[core]\n\trepositoryformatversion = 0\n\tbare = true\n",
        )
        r = m.init_repo(self.git_dir)
        m.write_object(r, "blob", "keep me")
        m.init_repo(self.git_dir)
        self.assertEqual(m.read_object(r, m.hash_object("blob", "keep me")).content, b"keep me")

    def test_write_object_stores_a_deflated_header_and_content(self):
        sha = m.write_object(self.repo, "blob", "hello\n")
        self.assertEqual(sha, "ce013625030ba8dba906f756967f9e9ca394464a")
        path = os.path.join(self.git_dir, "objects", "ce", "013625030ba8dba906f756967f9e9ca394464a")
        self.assertEqual(zlib.decompress(read(path, "rb")), b"blob 6\0hello\n")
        self.assertEqual(m.write_object(self.repo, "blob", "hello\n"), sha, "writing twice is fine")

    def test_read_object_round_trips_binary_content_and_rejects_bad_objects(self):
        data = bytes([0, 1, 2, 255, 254, 0, 10])
        sha = m.write_object(self.repo, "blob", data)
        obj = m.read_object(self.repo, sha)
        self.assertEqual(obj.type, "blob")
        self.assertEqual(obj.content, data)
        with self.assertRaisesRegex(m.GitError, "not found"):
            m.read_object(self.repo, "a" * 40)
        with self.assertRaisesRegex(m.GitError, "invalid object name"):
            m.read_object(self.repo, "../../etc/passwd")

        # corrupt: valid zlib but wrong content for the name
        path = self.object_path(sha)
        os.remove(path)
        with open(path, "wb") as f:
            f.write(zlib.compress(b"blob 3\0abc"))
        with self.assertRaisesRegex(m.GitError, "corrupt"):
            m.read_object(self.repo, sha)
        with open(path, "wb") as f:
            f.write(b"not zlib at all")
        with self.assertRaisesRegex(m.GitError, "corrupt"):
            m.read_object(self.repo, sha)

    def test_read_object_detects_a_wrong_size_in_the_header(self):
        # The data hashes to the name, but the header claims the wrong size.
        data = b"blob 99\0abc"
        sha = hashlib.sha1(data).hexdigest()
        path = self.object_path(sha)
        os.makedirs(os.path.dirname(path))
        with open(path, "wb") as f:
            f.write(zlib.compress(data))
        with self.assertRaisesRegex(m.GitError, "corrupt"):
            m.read_object(self.repo, sha)

    def test_identical_content_is_stored_once_across_commits(self):
        m.commit(self.repo, {"a": "same", "b": "same"}, "m", ADA, time=1)
        self.assertTrue(os.path.exists(self.object_path(m.hash_object("blob", "same"))))
        count = sum(len(files) for _, _, files in os.walk(os.path.join(self.git_dir, "objects")))
        # one blob, one tree, one commit
        self.assertEqual(count, 3)


class TreeTest(RepoCase):
    def test_write_tree_empty_tree_flat_tree_and_executable_mode(self):
        self.assertEqual(m.write_tree(self.repo, {}), EMPTY_TREE)
        sha = m.write_tree(self.repo, {
            "b.txt": "b", "a.txt": "a", "run.sh": m.File("#!/bin/sh\n", executable=True)})
        entries = m.read_tree(self.repo, sha)
        self.assertEqual([(e.mode, e.name) for e in entries],
                         [("100644", "a.txt"), ("100644", "b.txt"), ("100755", "run.sh")])
        self.assertEqual(entries[0].sha, m.hash_object("blob", "a"))

    def test_write_tree_nested_directories_and_git_ordering(self):
        sha = m.write_tree(self.repo, {"a/x.txt": "x", "a.txt": "file", "a-b": "dash", "z/y/deep.txt": "deep"})
        entries = m.read_tree(self.repo, sha)
        # '-' (0x2d) < '.' (0x2e) < '/' (0x2f): a-b, a.txt, then the directory a (compared as "a/"), then z
        self.assertEqual([(e.mode, e.name) for e in entries],
                         [("100644", "a-b"), ("100644", "a.txt"), ("40000", "a"), ("40000", "z")])
        sub = m.read_tree(self.repo, entries[2].sha)
        self.assertEqual([e.name for e in sub], ["x.txt"])

    def test_write_tree_accepts_bytes_and_sorts_names_as_bytes(self):
        sha = m.write_tree(self.repo, {"é": b"\x00\x01", "z": "z", "B": "b"})
        names = [e.name for e in m.read_tree(self.repo, sha)]
        # UTF-8 bytes: "B" (0x42) < "z" (0x7a) < "é" (0xc3 0xa9)
        self.assertEqual(names, ["B", "z", "é"])
        self.assertEqual(m.read_object(self.repo, m.read_tree(self.repo, sha)[2].sha).content, b"\x00\x01")

    def test_write_tree_is_deterministic_regardless_of_input_order(self):
        a = m.write_tree(self.repo, {"x/1": "1", "y": "2", "x/2": "3"})
        b = m.write_tree(self.repo, {"x/2": "3", "x/1": "1", "y": "2"})
        self.assertEqual(a, b)

    def test_write_tree_rejects_dangerous_or_ambiguous_paths(self):
        for bad in ["", "/abs", "../escape", "a/../b", "a//b", "./a", ".git/config",
                    "sub/.git/hooks/x", "nul\0byte", "trailing/"]:
            with self.subTest(path=bad):
                with self.assertRaises(m.GitError):
                    m.write_tree(self.repo, {bad: "x"})
        with self.assertRaisesRegex(m.GitError, "both a file and a directory"):
            m.write_tree(self.repo, {"a": "file", "a/b": "dir"})
        with self.assertRaisesRegex(m.GitError, "both a file and a directory"):
            m.write_tree(self.repo, {"a/b": "dir", "a": "file"})


class CommitTest(RepoCase):
    def test_first_commit_has_no_parent_and_writes_the_exact_git_text_format(self):
        sha = m.commit(self.repo, {"README.md": "hi\n"}, "Initial commit", ADA, time=1_700_000_000, timezone="+0530")
        raw = m.read_object(self.repo, sha)
        self.assertEqual(raw.type, "commit")
        tree = m.write_tree(self.repo, {"README.md": "hi\n"})
        self.assertEqual(
            raw.content.decode(),
            f"tree {tree}\nauthor Ada Lovelace <ada@example.com> 1700000000 +0530\n"
            "committer Ada Lovelace <ada@example.com> 1700000000 +0530\n\nInitial commit\n")
        self.assertEqual(read(os.path.join(self.git_dir, "refs", "heads", "main")), f"{sha}\n")

    def test_commit_chains_parents_keeps_one_trailing_newline_and_supports_other_branches(self):
        c1 = m.commit(self.repo, {"a": "1"}, "one\n", ADA, time=1)
        c2 = m.commit(self.repo, {"a": "2"}, "two\n\nbody text", ADA, time=2)
        self.assertEqual(m.read_commit(self.repo, c2).parents[0], c1)
        self.assertEqual(m.read_commit(self.repo, c1).message, "one\n")
        self.assertEqual(m.read_commit(self.repo, c2).message, "two\n\nbody text\n")
        other = m.commit(self.repo, {"b": "x"}, "feature", ADA, time=3, branch="feature/x")
        self.assertEqual(m.read_commit(self.repo, other).parents, [])
        self.assertEqual([c.sha for c in m.log(self.repo, "feature/x")], [other])

    def test_commit_validates_identities_and_branch_names(self):
        files = {"a": "1"}
        with self.assertRaises(m.GitError):
            m.commit(self.repo, files, "m", m.Identity("A <b>", "a@x"), time=1)
        with self.assertRaises(m.GitError):
            m.commit(self.repo, files, "m", m.Identity("A", "a@x\nparent deadbeef"), time=1)
        with self.assertRaises(m.GitError):
            m.commit(self.repo, files, "m", ADA, time=1, branch="../../outside")
        with self.assertRaises(m.GitError):
            m.commit(self.repo, files, "m", m.Identity("", "a@x"), time=1)
        self.assertFalse(os.path.exists(os.path.join(self.dir, "outside")))

    def test_commit_uses_the_current_time_by_default(self):
        import time
        before = int(time.time())
        sha = m.commit(self.repo, {"a": "1"}, "now", ADA)
        after = int(time.time())
        self.assertTrue(before <= m.read_commit(self.repo, sha).author.time <= after)

    def test_read_commit_parses_every_field(self):
        c1 = m.commit(self.repo, {"a": "1"}, "first", ADA, time=100)
        c2 = m.commit(self.repo, {"a": "2"}, "second", m.Identity("Bo Peep", "bo@x.org"), time=200, timezone="-0800")
        parsed = m.read_commit(self.repo, c2)
        self.assertEqual(parsed.parents, [c1])
        self.assertEqual(parsed.author, m.Signature("Bo Peep", "bo@x.org", 200, "-0800"))
        self.assertEqual(parsed.committer, parsed.author)
        self.assertEqual(parsed.message, "second\n")
        self.assertEqual(parsed.tree, m.write_tree(self.repo, {"a": "2"}))

    def test_log_walks_first_parents_newest_first_and_unknown_branches_are_empty(self):
        self.assertEqual(m.log(self.repo), [])
        shas = [m.commit(self.repo, {"n": str(n)}, f"commit {n}", ADA, time=n) for n in (1, 2, 3)]
        history = m.log(self.repo)
        self.assertEqual([c.sha for c in history], shas[::-1])
        self.assertEqual([c.message for c in history], ["commit 3\n", "commit 2\n", "commit 1\n"])
        self.assertEqual(m.log(self.repo, "nope"), [])

    def test_read_file_at_and_checkout_restore_any_commit(self):
        c1 = m.commit(self.repo, {"a.txt": "v1", "src/main.js": "console.log(1)",
                                  "bin/run": m.File("#!/bin/sh\n", executable=True)}, "v1", ADA, time=1)
        c2 = m.commit(self.repo, {"a.txt": "v2", "src/main.js": "console.log(1)"}, "v2", ADA, time=2)
        self.assertEqual(m.read_file_at(self.repo, c1, "a.txt"), b"v1")
        self.assertEqual(m.read_file_at(self.repo, c2, "a.txt"), b"v2")
        self.assertIsNone(m.read_file_at(self.repo, c2, "bin/run"))
        self.assertIsNone(m.read_file_at(self.repo, c1, "src"))

        out = os.path.join(self.dir, "work")
        self.assertEqual(m.checkout(self.repo, c1, out), ["a.txt", "bin/run", "src/main.js"])
        self.assertEqual(read(os.path.join(out, "src", "main.js")), "console.log(1)")
        self.assertEqual(os.stat(os.path.join(out, "bin", "run")).st_mode & 0o111, 0o111)
        self.assertEqual(os.stat(os.path.join(out, "a.txt")).st_mode & 0o111, 0)
        out2 = os.path.join(self.dir, "work2")
        self.assertEqual(m.checkout(self.repo, c2, out2), ["a.txt", "src/main.js"])
        self.assertTrue(stat.S_ISREG(os.stat(os.path.join(out2, "a.txt")).st_mode))


@unittest.skipUnless(HAVE_GIT, "git is not installed")
class RealGitTest(RepoCase):
    def test_real_git_can_read_the_repository(self):
        m.commit(self.repo, {"README.md": "# demo\n", "src/app.js": "export {}\n",
                             "tools/run.sh": m.File("#!/bin/sh\n", executable=True),
                             "a.txt": "x", "a/b": "y"},
                 "First\n\nwith a body", ADA, time=1_700_000_000)
        m.commit(self.repo, {"README.md": "# demo v2\n", "src/app.js": "export {}\n"}, "Second", ADA, time=1_700_000_100)

        git(self.git_dir, "fsck", "--strict", "--no-dangling")
        lines = git(self.git_dir, "log", "--format=%an|%ae|%at|%s", "main").strip().split("\n")
        self.assertEqual(lines, ["Ada Lovelace|ada@example.com|1700000100|Second",
                                 "Ada Lovelace|ada@example.com|1700000000|First"])
        self.assertEqual(git(self.git_dir, "show", "main~1:README.md"), "# demo\n")
        self.assertEqual(git(self.git_dir, "cat-file", "-t", "main"), "commit\n")
        listing = []
        for line in git(self.git_dir, "ls-tree", "main~1").strip().split("\n"):
            fields = line.split()
            listing.append(" ".join(f for i, f in enumerate(fields) if i != 2))
        self.assertEqual(listing, ["100644 blob README.md", "100644 blob a.txt", "040000 tree a",
                                   "040000 tree src", "040000 tree tools"])
        self.assertRegex(git(self.git_dir, "ls-tree", "-r", "main~1"), r"100755 blob [0-9a-f]{40}\ttools/run\.sh")
        self.assertEqual(git(self.git_dir, "rev-parse", "main").strip(), m.log(self.repo)[0].sha)


if __name__ == "__main__":
    unittest.main()
