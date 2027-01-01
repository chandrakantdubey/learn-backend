# Resource-level authorization

Authentication says who you are. Authorization says what you may do **to this resource**. Checking only the route ("is the user an admin?") misses the most common bug: user A reading user B's data by changing an id (broken object-level authorization).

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

## Rules

A `User` has `ID`, `Role` and `Org`. A `Resource` has `Owner` and `Org`. Actions are `"read"`, `"create"`, `"update"` and `"delete"`.

| Role | Same organization |
|---|---|
| `admin` | all actions |
| `member` | `read` and `create`; `update` and `delete` only on resources it owns |
| `viewer` | `read` only |

## Your task

`Decide(user *User, action string, res Resource) string` returns:

- `"unauthenticated"` when `user` is `nil`.
- `"not_found"` when the resource belongs to a different organization. Do not reveal that it exists. This holds for every role.
- `"allow"` or `"forbidden"` according to the table. An unknown role or unknown action is `"forbidden"`.

Check in this order: unauthenticated, other organization, then the table.

## Run

```bash
npm run go -- check 07.04
```

Background: [JavaScript version](../../../node/07-security/04-authorization/README.md), [identity and authorization](../../../../guides/identity-and-authorization.md).
