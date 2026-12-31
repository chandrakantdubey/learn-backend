# Engineering practice

Templates: [design doc](../docs/templates/design-doc.md), [ADR](../docs/templates/adr.md), [runbook](../docs/templates/runbook.md), [postmortem](../docs/templates/postmortem.md). Further reading: [Engineering practice resources](../docs/learning-resources/engineering-practice.md).

## Design before building

For any change that takes more than a few days or is hard to reverse, write a short design doc:

1. Problem and goals, plus explicit non-goals.
2. The proposed design with a diagram.
3. Alternatives considered and why they lost.
4. Risks, failure modes, and how you will roll out and roll back.
5. Open questions.

Share it early. The aim is to find the problems while changes are cheap. Record durable decisions as short **architecture decision records**: context, decision, consequences.

## Code review

- Review for correctness, clarity, tests and operational impact (logs, metrics, failure handling), not style that a formatter can enforce.
- Keep changes small. Ask questions, offer alternatives, and say what is optional.
- Authors explain intent in the description and mark risky parts.

## Testing strategy

- Many fast unit tests, fewer integration tests against real dependencies, a handful of end-to-end checks of critical journeys.
- Test behavior and contracts, not implementation details.
- Fix flaky tests immediately or delete them. Inject clocks and randomness.

## Technical debt

- Track it where the team sees it. State the cost of carrying it (incidents, slowdowns), not just that it is ugly.
- Pay it down alongside feature work in the area you are touching. Replace systems incrementally (strangler pattern) instead of rewriting.

## Operating what you build

- Own the service in production: on-call, dashboards, SLOs ([observability and SLOs](observability-and-slos.md)).
- Write runbooks while the system is fresh. Review them after incidents.
- Run blameless postmortems. Focus on how the system and process allowed the failure.

## Working with others

- Write down decisions and the reasons for them.
- Give estimates as ranges with assumptions. Re-estimate when you learn something.
- Mentor by pairing and by reviewing for understanding, not only for defects.
- Reduce bus factor: documentation, shared ownership, and simple designs.
