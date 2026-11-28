# Personal notes and lesson mastery

[Course overview](README.md) · [Lesson checklist](LESSONS.md) · [Project lab](projects/README.md) · [Executable labs](labs/README.md)

Each numbered lesson now contains its teaching material in one place:

1. **Explanation** — key concept, mental model, behavior and engineering context.
2. **Practice / apply** — a task or question to reinforce understanding.
3. **Worked example** — lesson-specific commands, code, a concrete scenario or an original challenge contract.
4. **Expected result / takeaway** — what to observe, why it works, or an important limitation.
5. **Extended material**, where relevant — complete projects, diagrams, schemas, tests or reference explanations.
6. **Deeper understanding** — additional mechanics, trade-offs, or an important edge case.
7. **Practice problem and solution** — solve before expanding the answer, then check your reasoning.
8. **My notes** — the only section reserved for your additional observations.

Start with the lesson linked from the checklist, rather than reading a separate chapter before it. Short code fragments illustrate a concept and may require variables or setup introduced in neighboring lessons. Use the full lab links from the course overview to assemble runnable applications. Run examples in a disposable local workspace; never put credentials, private data or production resources at risk.

## What to add under My notes

Record a surprising result, a debugging observation, a trade-off, an additional example, a question you want to revisit, or a connection to an existing project. For example:

> Bash's pipefail propagates a failed pipeline stage; grep exits 1 when there are no matching lines, so an empty match is not always a script error. I will distinguish that case from a real read failure.

## Review workflow

Reproduce the example, check the expected behavior, test an edge case and explain the underlying concept without reading. Mark the lesson complete only after doing so. Revisit challenging material after 1, 7 and 30 days. Keep experiments isolated, use disposable fixtures, and never commit credentials. Complete the module projects after studying the lessons.
