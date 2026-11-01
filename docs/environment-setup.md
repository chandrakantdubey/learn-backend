# Backend Practice Environment Setup

This repository is a Markdown-only course. Create runnable services in a separate project folder so dependencies, generated files and application code stay out of the learning repo.

## Choose a stack

The curriculum's primary paths are TypeScript with Node.js and Express, or Python with FastAPI; both use PostgreSQL later in the course. Choose one path for the capstone. Start with the service and HTTP boundary before adding a database, queue, cache or deployment platform.

Install a supported [Node.js LTS release](https://nodejs.org/en/download/) or [CPython release](https://www.python.org/downloads/). Check the respective [Node.js release schedule](https://nodejs.org/en/about/previous-releases) and [Python version status](https://devguide.python.org/versions/). Record the runtime and package-manager versions used by your project.

## Node.js and Express starter

In a parent directory for your projects, create an npm project and install Express:

```bash
mkdir backend-node-practice
cd backend-node-practice
node --version
npm --version
npm init -y
npm install express
```

Add `"type": "module"` to the generated `package.json`, preserving its other fields. Create `app.js`:

```js
import express from "express";

const app = express();

app.get("/health", (_request, response) => {
  response.json({ status: "ok" });
});

app.listen(3000, () => {
  console.log("Listening on http://localhost:3000");
});
```

Start it with `node app.js` and open `http://localhost:3000/health`. The response should be `{"status":"ok"}`. The [JavaScript and TypeScript setup guide](https://github.com/chandrakantdubey/learn-js-ts/blob/main/setup-ts.md) explains how to add a local TypeScript compiler and select Node's module settings when you move to the typed course path.

## Python and FastAPI starter

Install [uv](https://docs.astral.sh/uv/getting-started/installation/) using its official instructions. Create a project and add FastAPI:

```bash
uv init backend-python-practice --bare
cd backend-python-practice
uv add "fastapi[standard]"
```

Create `main.py`:

```python
from fastapi import FastAPI

app = FastAPI()


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
```

Run `uv run fastapi dev` and open the local address printed in the terminal. FastAPI's development server also provides interactive API documentation. The `uv` project contains `pyproject.toml` and `uv.lock`; commit these files with the practice project so its dependencies can be reproduced.

## Keep projects reproducible

- Keep `package.json` and `package-lock.json` for npm projects. After cloning one, run `npm ci` before starting it.
- Keep `pyproject.toml` and `uv.lock` for uv projects. After cloning one, run `uv sync` to create or synchronize its local environment.
- Do not commit generated dependency folders such as `node_modules/` or `.venv/`.
- Do not put passwords, tokens or database credentials in source files or shell command history. Add placeholder values only to any committed example configuration.
- Keep the database disposable while learning. Follow the [SQL and PostgreSQL course](https://github.com/chandrakantdubey/learn-sql) when you reach relational modeling; use the [Docker course](https://github.com/chandrakantdubey/learn-docker) if you choose a local container workflow.

Continue with the [16-week learning path](../curriculum/16-week-learning-plan.md) and the [focused backend guides](../guides/README.md). For current framework APIs, consult the [official resource list](resources.md).

## Setup completion check

Choose one stack and verify that its local health endpoint responds, its lockfile reproduces the environment from a clean checkout, and secrets or generated dependency directories are not tracked. Keep the runnable service outside this Markdown-only learning repository.
