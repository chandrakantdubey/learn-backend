# Configuration from the environment

The same build runs in development, CI and production; only configuration differs. The twelve-factor rule is to read configuration from environment variables, validate it once at startup, and fail fast with a clear message.

## Concepts

- `process.env` values are always strings or `undefined`. `Number('')` is `0`, `Number('abc')` is `NaN`, and `Boolean('false')` is `true`; convert explicitly.
- Fail at boot, not at the first request that needs the value. A server that starts with a missing `DATABASE_URL` and crashes an hour later is harder to debug.
- Report every problem at once so the operator fixes them in one pass.
- Never include secret values in the error message.
- Pass `env` as a parameter instead of reading `process.env` inside the function: the function stays pure and testable.

```js
const port = Number.parseInt(process.env.PORT ?? '3000', 10);
```

## Your task

`loadConfig(env, schema)` where `schema` maps a key to a spec:

```js
{
  PORT:         { type: 'int', default: 3000, min: 1, max: 65535 },
  NODE_ENV:     { type: 'enum', values: ['development', 'production', 'test'], default: 'development' },
  DATABASE_URL: { type: 'string', required: true, secret: true },
  DEBUG:        { type: 'bool', default: false },
}
```

- Types: `string`, `int`, `bool` (`true/false/1/0/yes/no`, case-insensitive), `enum`.
- Missing and empty-string values use `default`; if there is no default and `required` is true, that is an error.
- Return a frozen object of converted values.
- If anything is invalid, throw one `ConfigError` whose `problems` is an array of strings, one per key, in schema order, each starting with the key name. For a `secret: true` key, the message must not contain the offending value.

## Run

```bash
npm run check -- 03.01
```

## Going deeper

[Node.js runtime guide](../../../../guides/node-runtime-guide.md).
