# Postmortem template

Blameless: describe how the system and process allowed the failure, not who made a mistake. Publish within a week.

```markdown
# Postmortem: <short title>

- Date of incident:
- Duration:
- Severity:
- Authors:
- Status: draft | reviewed | actions in progress

## Summary
What happened, who was affected, and for how long, in three sentences.

## Impact
Users and requests affected, errors, revenue or data impact, SLO budget consumed.

## Timeline (UTC)
- hh:mm  Change deployed / event began
- hh:mm  First alert
- hh:mm  Engineer acknowledged
- hh:mm  Mitigation applied
- hh:mm  Recovery confirmed

## Root cause and contributing factors
The technical trigger and the conditions that let it cause an outage (missing test, weak alert, unsafe default, unclear ownership). Ask "why" until you reach something you can change.

## Detection
How we found out. How long it took. What would have found it sooner.

## What went well / what went poorly / where we got lucky

## Action items
| Action | Type (prevent / detect / mitigate) | Owner | Due | Ticket |
|---|---|---|---|---|

## Lessons
What we want other teams to know.
```

See also: [runbook template](runbook.md), [observability and SLOs](../../guides/observability-and-slos.md).
