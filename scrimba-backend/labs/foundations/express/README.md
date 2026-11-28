# Express runnable lab

```bash
npm install
npm test
npm start
```

The first install generates a dependency lockfile. Use Node 22/24 and Express 5; keep the lockfile in your own practice workspace. This API is local-only, unauthenticated and in-memory. Do not expose publicly.

```bash
curl -i http://127.0.0.1:3000/items
curl -i -X POST http://127.0.0.1:3000/items -H 'Content-Type: application/json' -d '{"name":"Mug"}'
curl -i http://127.0.0.1:3000/items/2
```

**Exercises:** extract an express.Router and a service; replace in-memory store with SQL; add PATCH with strict validation; test unknown fields, unsupported media type and body limits; use the security module to add verified identity and scoped access before deployment. Compare the request lifecycle with the raw Node server.

[Framework module](../../../modules/09-frameworks.md) · [Projects](../../../projects/09-frameworks.md)
