# Backend Engineering Course

A standalone, implementation-first Node.js backend course organized around the lesson sequence of the [Scrimba Backend Developer Path](https://scrimba.com/backend-path-c0tbi0l98f). Study the Markdown lessons, practice against the existing examples, and build original projects in an isolated workspace.

**Scope:** 12 modules, 617 original numbered lessons and 29 supplemental Node.js lessons (646 total), lesson-specific teaching explanations, worked examples, expected results, deeper technical explanations, 617 additional practice problems with revealable solutions, 28 project briefs, SQL fixtures, full project implementations, diagrams, test cases, mastery checks and references. Every original lesson ID is preserved; video durations and preview labels have been removed. The course is independently authored from the supplied syllabus, not an official Scrimba transcript or replacement for its exact proprietary exercise specifications.

## Start here

- [Course orientation and lab setup](modules/01-welcome.md)
- [Complete lesson checklist (646 lessons)](LESSONS.md)
- [Personal note-taking guide](NOTE-TEMPLATE.md)
- [Project lab: 28 projects](projects/README.md)
- [Executable labs for all 12 modules](labs/README.md)
- [Node.js source files and automated tests](labs/nodejs/README.md)
- [Existing backend guides and curriculum](../README.md)

## Modules

| # | Module | Lessons | Course material |
| --- | --- | ---: | --- |
| 01 | Welcome to the Backend Path | 1 | [Study module](modules/01-welcome.md) |
| 02 | Command Line Interface | 23 | [Study module](modules/02-command-line-interface.md) |
| 03 | Web Architecture Fundamentals | 20 | [Study module](modules/03-web-architecture.md) |
| 04 | Async JavaScript & APIs | 23 | [Study module](modules/04-async-javascript-and-apis.md) |
| 05 | Node.js runtime, HTTP, core modules and general-purpose programming | 75 (46 original + 29 supplemental) | [Study module](modules/05-nodejs.md) |
| 06 | Databases | 51 | [Study module](modules/06-databases.md) |
| 07 | Git & Github | 37 | [Study module](modules/07-git-and-github.md) |
| 08 | TypeScript | 32 | [Study module](modules/08-typescript.md) |
| 09 | Frameworks | 102 | [Study module](modules/09-frameworks.md) |
| 10 | Cybersecurity | 83 | [Study module](modules/10-cybersecurity.md) |
| 11 | DevOps | 82 | [Study module](modules/11-devops.md) |
| 12 | Launching Your Career | 117 | [Study module](modules/12-launching-your-career.md) |


## Practical projects

Each module has two project briefs, and Node.js has four additional projects (six total for that module). Start with the [project index](projects/README.md) and use the linked lesson examples as reference. Every project includes a contract, concrete starting implementation or commands, acceptance tests and stretch work.

| Module | Worked project / exercise |
| --- | --- |
| CLI | Shell log analyzer and file/process exercises |
| Web | DNS, TCP/TLS and HTTP diagnostic walkthrough |
| Async | JSON requests, promise composition and bounded image loading |
| Node.js | Raw HTTP product API with validation, static assets and SSE |
| SQL | PostgreSQL catalog/order schema, joins and inventory reservation |
| Git | Isolated local remote, branching, merge conflicts and collaboration |
| TypeScript | Typed pizza order service with runtime guards and assertions |
| Frameworks | Express API, SQLite catalog, sessions/cart, typed routes and Nest CRUD |
| Security | Threat modeling, runtime validation, JWT verification and limiter algorithms |
| DevOps | Docker/Compose, automated CI, compatible schema migration and deployment checks |
| DSA | Algorithms, interview patterns and 27 independently specified coding exercises with solutions |

## How each lesson is organized

All 617 original lessons and 29 supplemental Node.js lessons are individually structured. Open one from the checklist and find the explanation, practical exercise, a worked example, its expected result or takeaway, deeper technical context, an additional problem with a collapsible solution, and **My notes** in the same lesson. Extended teaching material and complete project implementations are attached to the relevant numbered lessons rather than collected in a chapter at the top of a module.

## Expanded Node.js learning track

The Node.js module goes beyond raw web servers. Learn the runtime model, module systems, built-in standard library and general-purpose JavaScript programming.

| Section | Lessons | Material |
| --- | ---: | --- |
| Original Node.js lessons, expanded | 46 | [Runtime, HTTP, REST, filesystem, SSE](modules/05-nodejs.md#lesson-068) |
| Core modules | 17 | [Section A](modules/05-nodejs.md#section-a--nodejs-core-modules) |
| General-purpose programming | 12 | [Section B](modules/05-nodejs.md#section-b--nodejs-for-general-purpose-programming) |
| Runnable examples and tests | — | [Node.js lab](labs/nodejs/README.md) |
| Additional practical exercises | 30 | [Node.js workbook](labs/nodejs/EXERCISES.md) |

The dependency-free Node workspace includes a developer toolbox CLI, filesystem and compression utilities, task persistence, bounded concurrency, workers, subprocesses, raw HTTP and live SSE. Related executable examples for SQL, Git, TypeScript, Express, security and algorithms are in [foundations labs](labs/foundations/README.md).

## Direct links to integrated labs and setup

Short lesson examples can be read independently as illustrations. When an example uses a server, schema, class or helper established by the course, use the integrated lab for the complete setup and implementation.

| Lab | Direct lesson link |
| --- | --- |
| Course workspace and prerequisites | [001](modules/01-welcome.md#lesson-001) |
| Shell execution and lab directory | [003](modules/02-command-line-interface.md#lesson-003) |
| Filesystem practice | [004](modules/02-command-line-interface.md#lesson-004) |
| Shell log analyzer | [024](modules/02-command-line-interface.md#lesson-024) |
| Network diagnostic commands | [035](modules/03-web-architecture.md#lesson-035) |
| Async local mock API | [053](modules/04-async-javascript-and-apis.md#lesson-053) |
| Browser image loading | [066](modules/04-async-javascript-and-apis.md#lesson-066) |
| Raw Node project setup | [070](modules/05-nodejs.md#lesson-070) |
| Node HTTP API, bounded parsing and SSE | [111](modules/05-nodejs.md#lesson-111) |
| PostgreSQL schema and fixtures | [120](modules/06-databases.md#lesson-120) |
| Git isolated remote and working clone | [167](modules/07-git-and-github.md#lesson-167) |
| TypeScript compiler and workspace | [205](modules/08-typescript.md#lesson-205) |
| Typed order service with tests | [226](modules/08-typescript.md#lesson-226) |
| Express REST API | [250](modules/09-frameworks.md#lesson-250) |
| SQLite catalog and frontend | [265](modules/09-frameworks.md#lesson-265) |
| Session authentication and cart | [288](modules/09-frameworks.md#lesson-288) |
| TypeScript Express API | [314](modules/09-frameworks.md#lesson-314) |
| NestJS CRUD app | [335](modules/09-frameworks.md#lesson-335) |
| Runtime validation middleware | [365](modules/10-cybersecurity.md#lesson-365) |
| JWT verification and identity flows | [388](modules/10-cybersecurity.md#lesson-388) |
| Rate limiter implementations and tests | [416](modules/10-cybersecurity.md#lesson-416) |
| Containerized service and Compose | [425](modules/11-devops.md#lesson-425), [426](modules/11-devops.md#lesson-426), [432](modules/11-devops.md#lesson-432) |
| CI workflow | [471](modules/11-devops.md#lesson-471) |
| Continuous delivery and migrations | [489](modules/11-devops.md#lesson-489) |
| Algorithms library and assertions | [515](modules/12-launching-your-career.md#lesson-515), [526](modules/12-launching-your-career.md#lesson-526), [533](modules/12-launching-your-career.md#lesson-533), [551](modules/12-launching-your-career.md#lesson-551), [560](modules/12-launching-your-career.md#lesson-560) |
| Original JavaScript challenge contracts and solutions | [561](modules/12-launching-your-career.md#lesson-561) through [615](modules/12-launching-your-career.md#lesson-615) |

## Study workflow

1. Open a numbered lesson from the checklist.
2. Read its explanation and work through its specific example.
3. Compare your output with the expected result; attempt the additional problem without opening its solution, then test an edge case.
4. Record only additional observations under **My notes**.
5. Check off the lesson once you can explain and apply it.
6. Complete the [module projects](projects/README.md), then use the integrated labs and [Inventory Reservation API capstone](../projects/01-inventory-reservation-api.md) to combine concepts.

## Scope and safety

Examples are educational, not pre-certified production services. They have expected outputs and test instructions but not every example has been executed in this repository. Version-specific dependencies and infrastructure configuration may need adjustment. Keep practice environments isolated, avoid real credentials/data, and review hardening notes before public deployment. The original course's exact private exercise prompts were not supplied; the standalone challenge contracts and implementations are original alternatives.
