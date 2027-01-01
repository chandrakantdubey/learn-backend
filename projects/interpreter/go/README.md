# Tiny interpreter in Go

Specification: [../README.md](../README.md). Edit the files in `starter/`.

```bash
npm run project -- interpreter --lang go              # your code
npm run project -- interpreter --lang go --reference  # the reference solution
```

The package is `interpreter`. The tests run with `-race`.

## API

Standard library only. `LangError`, `Token`, `TokenType` and its constants, `Options`, `Result` and the default limits are provided.

| Specification (JavaScript) | Go |
|---|---|
| `tokenize(source)` | `Tokenize(source string) ([]Token, error)`, ending with an `EOF` token |
| token `{ type, lexeme, literal, line }` | `Token{Type, Lexeme, Literal, Line}`; `Type` is a `TokenType` constant such as `LeftParen`; `Literal` is a `float64` for `Number`, a `string` for `String`, otherwise `nil` |
| `run(source, { maxSteps, maxDepth })` | `Run(source string, opts Options) (Result, error)`; zero `MaxSteps` or `MaxDepth` selects the default; `Result.Output` is the list of printed lines |
| `LangError(kind, line, message)` | `*LangError{Kind, Line, Msg, Output}`; `Kind` is `KindSyntax`, `KindRuntime` or `KindLimit`; `Error()` is `"[line N] msg"`; build one with `newError` |

## Notes

- Return errors as `*LangError` so that callers can use `errors.As`. `Output` must hold the lines printed before a runtime or limit error.
- Use `float64` for every number and print integral values without a decimal point (`strconv.FormatFloat(v, 'f', -1, 64)`).
- Implement `return` with a panic that you recover at the call boundary, or with a control-flow value that `execute` returns. Do not let a panic escape `Run`.
- Division by zero is a runtime error. Floating-point division itself does not panic in Go.
- Catch `MaxDepth` before the Go stack grows large; the default 200 is safe.
