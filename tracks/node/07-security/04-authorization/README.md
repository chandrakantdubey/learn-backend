# Authorization

Authentication answers "who are you?". Authorization answers "may you do this to *that* resource?". Most real-world breaches (OWASP API Security #1, Broken Object Level Authorization, also called IDOR) are authorization bugs: the service checked that you were logged in but not that the record is yours.

<!-- diagram:07-security/04-authorization -->
*Figure: checks run in a fixed order. Another tenant's resource is reported as not found so its existence does not leak, and the role table is only consulted inside the right organization.*

```mermaid
flowchart TD
    A["user, action, resource"] --> B{"Authenticated?"}
    B -- "no" --> U["401 unauthenticated"]
    B -- "yes" --> C{"Same organization<br>as the resource?"}
    C -- "no" --> NF["404 not_found"]
    C -- "yes" --> D{"Role allows the action?<br>admin: all<br>member: read, create, own update and delete<br>viewer: read"}
    D -- "no" --> F["403 forbidden"]
    D -- "yes" --> OK["allow"]
```
<!-- /diagram:07-security/04-authorization -->

## Concepts

- **Default deny.** Unknown roles, unknown actions and missing users are denied. Write allows, never rely on a forgotten deny.
- **Check on the server, for every request, against the specific resource.** Hiding a button in the UI is not a control.
- **Tenant isolation first.** In a multi-tenant service a user can never touch another tenant's data, regardless of role. Make it the first rule so no later rule can bypass it.
- **404 vs 403.** If a user cannot even know a resource exists (another tenant's document), answer `404`. If it is visible to them but the action is forbidden, answer `403`.
- **Scope list queries too.** `GET /documents` must filter by tenant in the query, not fetch everything and filter in code.
- Policies are plain data/functions: easy to table-test exhaustively.

## Policy for this lesson

User: `{ id, role, orgId }` with role `viewer`, `editor` or `admin`. Resource (a document): `{ id, ownerId, orgId, status }` with status `draft` or `published`. Actions: `read`, `create`, `update`, `delete`, `publish`.

1. No user, or a user/resource in different orgs: **deny**.
2. `viewer`: `read`.
3. `editor`: `read`, `create`; `update` and `delete` only for documents they own; they cannot `update` a document that is already `published`.
4. `admin`: every action on any document in their org.
5. Everything else: deny.

For `create`, the resource is the document being created (with the target `orgId`).

## Your task

- `authorize(user, action, resource)` returns `{ allowed: boolean, reason: string }`. `reason` is a short non-empty explanation in both cases.
- `getDocumentFor(user, docs, id, action = 'read')` looks up `id` in the `docs` array and returns `{ status: 200, doc }`, `{ status: 403 }` or `{ status: 404 }`. A document in another org (or missing, or no user) is `404`; same org but denied is `403`.
- `listDocumentsFor(user, docs)` returns the documents the user may `read` (empty array without a user).

## Run

```bash
npm run check -- 07.04
```

## Going deeper

[Identity and authorization](../../../../guides/identity-and-authorization.md).
