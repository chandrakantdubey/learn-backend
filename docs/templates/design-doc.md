# Design doc template

Use for changes that take more than a few days or are hard to reverse. Two to six pages is enough. Share it before writing code.

```markdown
# Title

- Author:
- Reviewers:
- Status: draft | in review | approved | implemented
- Last updated:

## Summary
Three sentences: the problem, the approach, the main trade-off.

## Background and problem
Who is affected, what hurts today, with numbers where possible.

## Goals and non-goals
- Goals: measurable outcomes.
- Non-goals: things this deliberately does not do.

## Requirements and estimates
Functional requirements, traffic, data volume, latency and availability targets.
See [back-of-envelope estimation](../architecture/back-of-envelope-estimation.md).

## Design
Diagram, components, API (request and response examples), data model, key flows.

## Failure modes
For each dependency and component: what fails, how it is detected, what the user sees, how it recovers.

## Security and privacy
Authentication, authorization, data classification, abuse cases.

## Alternatives considered
Each with the reason it was not chosen.

## Rollout and rollback
Migration steps, feature flags, how to verify, the rollback trigger and steps.

## Observability
Metrics, logs, traces, SLOs and alerts to add.

## Open questions and risks
Unknowns, who will answer them, and by when.
```

See also: [ADR template](adr.md), [system design method](../architecture/README.md).
