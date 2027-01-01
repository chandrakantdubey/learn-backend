# 01 Go for backend

The parts of Go that backend code leans on: generics for reshaping data, wrapped errors with `errors.Is` and `errors.As`, strict JSON decoding (unknown fields, trailing data, HTML escaping), and closures whose shared state is safe under the race detector.

This module is specific to Go. The other languages teach the same intent in their own idiom: see the [curriculum](../../../curriculum/README.md).

## Lessons

<!-- generated:lessons -->
| Lesson | Run |
|---|---|
| [01.01 Reshaping data with generics](01-reshaping-data/README.md) | `npm run go -- check 01.01` |
| [01.02 An error model](02-error-model/README.md) | `npm run go -- check 01.02` |
| [01.03 JSON at the boundaries](03-json-boundaries/README.md) | `npm run go -- check 01.03` |
| [01.04 Closures and safe caching](04-closures-and-caching/README.md) | `npm run go -- check 01.04` |
<!-- /generated:lessons -->
