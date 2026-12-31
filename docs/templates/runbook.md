# Runbook template

A runbook is for a tired person at 3 a.m. Use short steps, exact commands and expected output. Link it from the alert.

```markdown
# Runbook: <alert or service name>

- Owner / team:
- Escalation: who to page next and when
- Dashboards: links
- Last reviewed: YYYY-MM-DD

## What this alert means
One paragraph: the user-visible impact and the likely causes.

## Severity and first response
- Customer impact? Check <dashboard>.
- If impact is high and a release happened in the last hour, roll back first (see Mitigations).

## Diagnosis
1. Check <metric/log query>. Expected: ...  Abnormal: ...
2. Check dependency <name> status at <link>.
3. Check the queue depth: `<command>`.

## Mitigations
- Roll back: `<command>`
- Scale out: `<command>`
- Disable feature flag `<name>`
- Fail over: `<steps>`

## Verification
How to confirm recovery: which metric returns to normal and how long to wait.

## Follow-up
Open a ticket, record the timeline, and schedule a [postmortem](postmortem.md) if the SLO budget was affected.
```

See also: [observability and SLOs](../../guides/observability-and-slos.md), [delivery and migrations](../../guides/delivery-and-migrations.md).
