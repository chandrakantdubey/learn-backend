# LLM gateway

## Requirements

- One internal API in front of several model providers, used by many teams.
- Central authentication, per-team quotas and budgets, cost attribution, audit logging and guardrails.
- Routing and fallback between models and providers, with streaming passed through.
- Adds under 20 ms of overhead (excluding the model).

## Why a gateway

Without one, every team stores provider keys, implements retries and rate limiting differently, and nobody sees total spend or can switch providers. With one, policy lives in a single place and applications change a model by changing a name. The cost is a new critical dependency, so it must be simple, stateless and well monitored.

## Design

```text
client -> [auth] -> [quota/rate limit] -> [policy/guardrails] -> [cache] -> [router] -> provider adapter -> provider
                                                                                  \-> fallback adapter
usage events -> queue -> [usage store] -> dashboards, budgets, billing
```

- **API**: a provider-neutral request (`model`, `messages`, `tools`, `max_tokens`, `stream`, `metadata.team`, `metadata.feature`). Adapters translate to each provider.
- **Auth**: team API keys or workload identity, stored hashed, with scopes for which models each team may call.
- **Quotas**: token buckets per team measured in requests and in tokens ([token bucket lesson](../../tracks/node/05-api-design/05-rate-limiting/README.md)), plus a monthly budget. Reject with `429` and `Retry-After`, or `402`-style budget errors with a clear message.
- **Routing**: model aliases (`fast`, `smart`) map to concrete models. Health and error rates per provider feed a circuit breaker ([lesson 09.02](../../tracks/node/09-reliability/02-circuit-breaker/README.md)). Fallback applies only before the first streamed byte.
- **Caching**: exact-match cache keyed by a hash of model, parameters and messages for deterministic requests (temperature 0). Semantic caches trade correctness for savings, so make them opt-in.
- **Guardrails**: size limits, PII and secret redaction in logs, optional input and output classifiers, blocked tools, egress rules.
- **Streaming**: proxy SSE end to end, count tokens as they arrive, cancel upstream on client disconnect.
- **Usage events**: after each call emit `{team, feature, model, tokens_in, tokens_out, cost, latency, status}` through an outbox to a queue. Aggregation is eventually consistent. Budget enforcement reads a fast counter that is reconciled from the events.

*Figure: one request through the gateway: authentication, quota in tokens, guardrails, cache, then routing to a provider with a fallback, and a usage event at the end.*

```mermaid
sequenceDiagram
    participant T as Team service
    participant G as LLM gateway
    participant P as Primary provider
    participant F as Fallback provider
    participant U as Usage queue
    T->>G: chat request, model alias smart
    G->>G: auth, token quota, redact, cache lookup
    G->>P: stream request
    alt provider healthy
        P-->>G: stream tokens
    else error before the first token
        G->>F: same request
        F-->>G: stream tokens
    end
    G-->>T: stream tokens through
    G->>U: usage event: team, model, tokens, cost
```

## Failure modes

- **Provider outage or throttling**: breaker opens, route to fallback, surface degraded status.
- **Runaway client** (loop retrying a failure): per-team rate limits and budgets contain the damage. Alert on spend rate, not only totals.
- **Gateway down**: run several stateless instances behind a load balancer. Clients keep a short timeout and a retry with backoff. Keep the gateway out of the data plane for non-AI traffic.
- **Logging leaks**: redact before writing, store prompts only when a team opts in, set retention limits.
- **Key leakage**: provider keys exist only in the gateway's secret store, rotated, with provider-side spend caps.

*Figure: a runaway client is contained by limits at three levels: requests per minute, tokens per minute and the monthly budget, with an alert on the spend rate.*

```mermaid
flowchart LR
    R["team request"] --> RPM{"requests/min<br>under limit?"}
    RPM -- "no" --> E1["429"]
    RPM -- "yes" --> TPM{"tokens/min<br>under limit?"}
    TPM -- "no" --> E2["429"]
    TPM -- "yes" --> BUD{"monthly budget<br>left?"}
    BUD -- "no" --> E3["budget error"]
    BUD -- "yes" --> OK["forward to provider"]
    OK -. "spend rate spikes" .-> ALERT["alert the owning team"]
```

## Trade-offs

A thin gateway (auth, quota, routing, usage) is easy to run. Adding prompt management, evaluation and caching makes it a platform with its own roadmap, so add features only when several teams need them. A shared gateway is a shared failure domain: keep its release process careful, and consider per-environment instances.
