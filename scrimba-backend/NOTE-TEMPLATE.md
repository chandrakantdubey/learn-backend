# Personal notes and mastery

[Course overview](README.md) · [Lesson checklist](LESSONS.md)

The course chapters and numbered lessons contain prepared explanations, worked examples, exercises and review material. The only empty section in each lesson is **My notes**. Use it for additional observations, not to recreate the lesson.

## What belongs in My notes?

- An insight that changed your mental model.
- An edge case, error or debugging outcome from executing an example.
- An alternative implementation or engineering trade-off.
- A connection to a project or production incident.
- A question to investigate, or an answer in your own words.

For example, after practicing shell pipelines: `grep` returns status 1 when no lines match; a pipeline with pipefail can therefore fail even though the absence of a match is expected. I will handle that case explicitly in scripts.

## How to study

Read the explanation, recreate the example in the lab, compare your output with the expected result, then test an edge case. Complete the mastery questions without looking at their answers. Mark the lesson in the checklist when you can reproduce the essential behavior. Revisit difficult concepts after 1, 7 and 30 days.

Do not add credentials, production logs or private customer data. Keep executable code in a separate practice workspace, as required by the repository's Markdown-only policy.
