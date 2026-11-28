# 01 — Welcome to the Backend Path

[Overview](../README.md) · [Master checklist](../LESSONS.md) · [Note-taking guide](../NOTE-TEMPLATE.md) · [Module projects](../projects/01-welcome.md) · [Runnable example](../labs/foundations/01-runtime-check.mjs)

1 lessons. Each lesson includes its explanation, worked example, result, deeper understanding, a practice problem with solution, and any associated project material. Use a disposable lab; **My notes** is for your own observations.

### Lesson 001

**Welcome to the Backend Developer Path**

**Explanation.** Backend development connects clients to data and business rules through APIs. Learn the protocol, runtime, persistence, security and delivery layers as one system.

**Practice / apply.** Trace a familiar feature from browser request to database and response; identify what you cannot yet explain.

#### Worked example

```js
const products = [{id:1,name:'Pen'}]; console.log(products.find(p=>p.id===2) ?? null);
```

**Expected result / takeaway:** null is a deliberate missing-resource result; an HTTP adapter can translate it into 404.

This is an implementation-first backend course. You will work from the operating-system interface up through network protocols, asynchronous I/O, HTTP servers, persistence, typed application boundaries, security, deployment and algorithms. You can use it without playing any videos.

#### Prerequisites and workspace

Use a supported Node.js LTS release with built-in fetch, a POSIX-like shell (Bash examples), Git, an editor, a browser and PostgreSQL for the relational labs. Docker is introduced in Module 11. Examples using Express target Express 5; use matching TypeScript declarations. Keep executable exercises in a separate practice workspace; this repository remains Markdown-only. Never put production data or secrets into the exercises.

```bash
node --version
npm --version
git --version
mkdir -p ~/backend-course-labs
cd ~/backend-course-labs
mkdir -p cli http sql express typescript nest security devops dsa
```

#### What you will build

| Stage | Deliverable | Evidence of understanding |
| --- | --- | --- |
| CLI and web | Log inspection and request diagnostics | Reproduce a failure and locate its layer |
| Async and Node | JSON HTTP API and event stream | Correct status codes, malformed-body handling |
| SQL and Git | Relational inventory/order model | Constraints, joins, transactions and reproducible history |
| TypeScript and frameworks | Typed product and profile APIs | Validated boundaries, testable service functions |
| Security | Authenticated service with quotas | Negative authorization and resource-limit tests |
| DevOps | Containerized service and delivery plan | Smoke tests, health checks, recovery path |
| DSA | Tested JavaScript implementations | Correctness, complexity and edge-case reasoning |

#### Study method

Read each module's teaching sections, then follow its numbered lessons. Work the examples in the lab workspace. Record only extra observations in **My notes**. Check off a lesson when you can explain its mechanism and apply it without copying. Finish each module's mastery check before moving on.

#### Baseline exercise

Write a small program that accepts a product ID, returns a product or a not-found result, and records how long the lookup took. At first, an in-memory array is enough. Later you will put this logic behind HTTP, move storage to SQL, validate inputs, protect access and deploy it. The exercise illustrates that backend engineering is about preserving correctness across changing infrastructure.

```js
const products = [{ id: 1, name: 'Notebook' }];
function findProduct(id) {
  return products.find(p => p.id === id) ?? null;
}
console.log(findProduct(1)); // { id: 1, name: 'Notebook' }
console.log(findProduct(2)); // null
```

**Mastery check:** Explain the difference between a transport contract, a business rule and a storage invariant. A transport contract defines how clients communicate; business rules determine allowed operations; storage invariants protect durable state even when multiple clients act concurrently.

#### Deeper understanding

Separate observable API behavior from storage implementation; a client should not need to know whether a record lives in memory or SQL.

#### Practice problem and solution

**Problem:** Design a product lookup contract with a missing ID and storage outage.

<details>
<summary>Show solution</summary>

Return 404 for missing data, 503 for unavailable storage; do not disguise either as an empty successful result.

</details>

**My notes:**

