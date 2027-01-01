# Writing a handbook chapter

The handbook in [`curriculum/`](../curriculum/README.md) teaches backend engineering subject by subject. This page is the contract for a chapter: structure, depth, examples, style and checks. The full outline of parts and chapters is in the [handbook plan](plans/handbook.md).

## Files

```text
curriculum/<part>/README.md                     part overview (chapter list, lessons table)
curriculum/<part>/<NN>-<slug>.md                one chapter, for example curriculum/networking/02-tcp.md
curriculum/<part>/examples/<NN>-<slug>/<name>.mjs
curriculum/<part>/examples/<NN>-<slug>/<name>.py
curriculum/<part>/examples/<NN>-<slug>/<name>.go
```

Chapter order in a part is the file name order. Part order is `curriculum/handbook.json`.

## What a chapter is

A chapter teaches one subject from first principles to production practice. After reading it, the reader can explain the mechanism, predict behavior, debug the common failures and make the production decisions. It is the chapter of a good engineering book, not a summary.

Depth test: every section answers "how does it work", "how do I see it", "what goes wrong" and "what do I do about it". A statement such as "use connection pooling" is not enough. Explain what a connection costs (round trips, TLS, memory), show the measurement, show the pool's failure mode (exhaustion, stale connections), and give the settings.

## Structure

Use this order. Headings name the subject, never the template: write `## The three-way handshake`, not `## Mechanism`. Do not use headings like "Ideas that hold in every language" or "Where languages differ".

1. `# Title`, then a lead paragraph: what the subject is, and the problem it solves in a backend.
2. **An opening that earns attention:** a short incident, a capture or a measurement that shows the subject matters. Concrete: numbers, commands, output.
3. **The mechanism**, in several `##` sections with subject headings. Byte layouts as `text` tables, state machines and flows as Mermaid diagrams, algorithms step by step. Cite the specification section where a rule comes from (`RFC 9293, section 3.10.7.4`).
4. **Worked examples:** real command output (`curl -v`, `dig`, `ss`, `tcpdump`, `openssl s_client`, `EXPLAIN`), annotated. Output must be real: run the command, or generate it with an example program. Shorten long output with `...` and say what was cut.
5. **In code:** runnable examples in Node.js, Python and Go, shown as a group (they render as tabs on the website). After the group, note real differences between the languages (defaults, APIs, behavior) in prose, only where they exist.
6. `## Failure modes`: a table with columns Symptom, Cause, Fix. Real symptoms (error messages, metrics), not generic ones.
7. `## Production checklist`: short, specific items (setting names, values, checks).
8. `## Exercises`: 3 to 6 tasks, increasing in difficulty: a command to run and interpret, a change to an example, a small program. Link the lessons and projects that practice the chapter.
9. `## Check yourself`: 4 to 8 questions. Each answer is in a folded block:

   ```text
   <details>
   <summary>Why does the client, not the server, usually hold TIME_WAIT?</summary>

   The side that closes first enters TIME_WAIT. ...
   </details>
   ```

10. `## References`: specifications first (RFCs, language documentation, vendor documentation), then books and articles. Only links you have checked.

Length: usually 400 to 900 lines of prose, tables and diagrams, not counting the example copies between markers. Split a chapter whose prose grows past about 1,000 lines and tell the maintainers.

## Runnable examples

- One file per language, standard library only: Node.js 22 (`.mjs`), Python 3.12 (`.py`), Go 1.22 (`.go`, `package main`, runnable with `go run file.go`). Do not use APIs newer than those versions.
- The three files implement the same example. Each one checks its own result with assertions (`node:assert/strict`, `assert`, or a `panic`/`log.Fatal` in Go), prints a short readable output, and exits 0.
- Network examples listen on `127.0.0.1` port 0, close everything, and finish within 5 seconds. No internet access, no fixed ports, no sleeps longer than about 100 ms.
- Show an example in the chapter with a marker pair. The content between the markers is written by `npm run examples`:

  ```text
  <!-- example:networking/02-tcp/handshake-states.mjs -->
  <!-- /example:networking/02-tcp/handshake-states.mjs -->
  <!-- example:networking/02-tcp/handshake-states.py -->
  <!-- /example:networking/02-tcp/handshake-states.py -->
  <!-- example:networking/02-tcp/handshake-states.go -->
  <!-- /example:networking/02-tcp/handshake-states.go -->
  ```

  The id is `<part>/<chapter folder>/<file>`; the file lives in `curriculum/<part>/examples/<chapter folder>/<file>`. Put the three marker pairs one after another so they form one tab group.
- Shell sessions and captured output can also be example files (`.sh`, `.txt`). They are shown but not run. Prefer generating captured output with a program so it stays true.
- Keep examples short (usually 20 to 80 lines) and focused on the point of the section. Comments explain the non-obvious lines.

## Diagrams

Follow the diagram rules in [CONTRIBUTING.md](../CONTRIBUTING.md#diagrams): a `*Figure: ...*` caption line directly above each Mermaid block, at most about 12 nodes, no colors, no `;` inside sequence diagrams. Byte layouts are `text` blocks. Check rendering with `node tools/build-site.mjs && node tools/check-diagrams.mjs`.

## Style

- Plain technical prose. Short sentences, one idea each, active voice. Numbers, mechanisms and specifics instead of adjectives.
- No filler, no hype, no emojis, no rhetorical questions as headings, no "In this chapter we will". Do not use the words "senior" or "staff". Do not mention any course brand.
- Define a term when you first use it. Use one term per concept.
- Prefer a table or a diagram over a long paragraph when comparing or sequencing.
- American English.

## Accuracy

- Every rule, default and number is checked against the primary source: the RFC, the language documentation or the vendor documentation. If sources disagree or behavior changed across versions, say so with the versions.
- Every command output is real. Every example runs.
- Security guidance follows current recommendations (OWASP, NIST SP 800-63B, the relevant RFCs) and names the version or date.

## Checks

```bash
npm run examples                      # copy example files into the chapters
node tools/examples.mjs --check --run # copies current, every example runs
node tools/diagrams.mjs --check       # captions and diagram rules
node tools/build-site.mjs             # the site builds, every link resolves
npm run verify                        # everything
```
