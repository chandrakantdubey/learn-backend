# Engineering practice and technical direction

Writing code is a small part of building software that lasts. This topic covers the habits around it: how to propose and record decisions, review code, handle incidents, keep systems simple, write for other people and align technical work with what the organization needs.

## What to learn, in order

1. Code review: what to look for, how to give and receive feedback, keeping changes small.
2. Refactoring and design: naming, modules and deep interfaces, coupling, reversibility, managing complexity.
3. Technical writing: clear prose, README and runbook structure, diagrams that earn their space.
4. Design documents: problem statement, goals and non-goals, alternatives considered, trade-offs, rollout and risks, review process.
5. Architecture decision records: capturing context and consequences so that later readers understand why.
6. Estimation and planning: breaking work down, risk-first sequencing, being honest about uncertainty.
7. Incident leadership and learning: coordinating a response, communicating status, running blameless reviews, tracking follow-through.
8. Working across teams: Conway's law, interfaces between teams, platform versus product work, deprecation and migration campaigns.
9. Mentoring and scaling yourself: teaching, delegating, creating leverage with tooling and documentation, choosing what not to do.

## Practice guides

- [Google engineering practices: code review](https://google.github.io/eng-practices/review/): the standard and how to apply it, for reviewers and authors.
- [Design docs at Google](https://www.industrialempathy.com/posts/design-docs-at-google/) (Malte Ubl) and [Documenting architecture decisions](https://www.cognitect.com/blog/2011/11/15/documenting-architecture-decisions) (Michael Nygard) with the [ADR community site](https://adr.github.io/).
- [Software Engineering at Google](https://abseil.io/resources/swe-book) (free): culture, process, tooling, and large-scale change.
- [Google technical writing courses](https://developers.google.com/tech-writing).
- [Refactoring catalog](https://refactoring.com/catalog/) (Martin Fowler).
- [Out of the Tar Pit](https://curtclifton.net/papers/MoseleyMarks06a.pdf): essential versus accidental complexity.
- [Conway's Law](http://www.melconway.com/Home/Conways_Law.html), [Team Topologies](https://teamtopologies.com/).
- [Hyrum's Law](https://www.hyrumslaw.com/).

## Blogs and books on technical leadership

- [Will Larson: lethain.com](https://lethain.com/) and [StaffEng](https://staffeng.com/): interviews and essays on technical work that spans teams.
- [Dan Luu](https://danluu.com/) (measurement-driven essays), [Julia Evans](https://jvns.ca/) (debugging and learning in public), [Martin Fowler](https://martinfowler.com/) (patterns and practices).
- [Incident management handbook](https://www.atlassian.com/incident-management/handbook) (Atlassian), [Managing incidents](https://sre.google/sre-book/managing-incidents/) (Google SRE) and [blameless postmortems](https://www.etsy.com/codeascraft/blameless-postmortems) (Etsy).

## Videos

- [Simple Made Easy](https://www.youtube.com/watch?v=SxdOUGdseq4) and [Hammock Driven Development](https://www.youtube.com/watch?v=f84n5oFoZBc) (Rich Hickey).
- [The Mess We're In](https://www.youtube.com/watch?v=lKXe3HUG2l4) (Joe Armstrong): complexity and how software grows.
- [How to design a good API and why it matters](https://www.youtube.com/watch?v=aAb7hSCtvGw) (Joshua Bloch).
- [Strange Loop](https://www.youtube.com/@StrangeLoopConf) and [InfoQ](https://www.youtube.com/@InfoQ) talks.

## Practice in this repository

- Templates: [design document](../templates/design-doc.md), [architecture decision record](../templates/adr.md), [runbook](../templates/runbook.md), [postmortem](../templates/postmortem.md).
- Guide: [engineering practice](../../guides/engineering-practice.md).
- Exercise: read the reference solution of any [project](../projects.md) after finishing yours and write a short ADR for one decision where you differ.
