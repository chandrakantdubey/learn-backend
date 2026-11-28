# Lesson note guide

[Overview](README.md) · [Master checklist](LESSONS.md)

Keep notes concise and in your own words. Aim for one concept or observation per lesson, not a transcript. The module files contain independently authored concept explanations and practice/recall prompts for every lesson. Use these as a starting point and add your own observations under **My notes**. They are not transcripts of the Scrimba videos. Where a challenge's exact prompt is unavailable, consult the original exercise before attempting it.

## Default template

- **Key concept / takeaway:** What did I learn? State the central idea in one or two sentences.
- **Why it matters / how it works:** What problem does it solve? Explain the mechanism and constraints.
- **Code, command, or experiment:** Record the smallest useful example and what you observed.
- **Pitfall or recall question:** Note an edge case, trade-off, or a question to answer from memory.

## Adapt the prompts

| Lesson type | What to capture |
| --- | --- |
| Concept / explainer | Definition, mental model, practical consequence |
| Command or API | Syntax, inputs, outputs, failure behavior |
| Coding challenge | Your approach, edge cases, tests, complexity if relevant |
| Solution / recap | Compare approaches, identify what to improve |
| Project | Design decision, implementation, verification, next step |
| Security | Trust boundary, threat, mitigation, residual risk |
| DevOps | Workflow, dependencies, failure and rollback behavior |
| Introduction / outro | Goal or summary; skip unnecessary detail |

## Example (illustrative, not a course transcript)

**Concept:** Shell pipes connect one process's standard output to the next process's standard input.

**Why:** Compose small tools without intermediate files.

```bash
grep 'ERROR' app.log | wc -l
```

**Recall:** Does a pipe carry stderr by default? What does `pipefail` change in Bash?

## Review

Review difficult lessons after 1, 7, and 30 days. Try answering your recall question before looking at the notes. Add new observations when you apply a concept in your own backend projects.
