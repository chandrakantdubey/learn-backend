# Tiny interpreter in Python

Specification: [../README.md](../README.md). Edit `starter/interpreter.py`.

```bash
npm run project -- interpreter --lang python              # your code
npm run project -- interpreter --lang python --reference  # the reference solution
```

## API

Standard library only. `LangError`, `Token`, `Result` and the default limits are provided.

| Specification (JavaScript) | Python |
|---|---|
| `tokenize(source)` | `tokenize(source: str) -> list[Token]`, ending with an `"EOF"` token |
| token `{ type, lexeme, literal, line }` | `Token(type, lexeme, literal, line)`; `type` is the string name from the specification, such as `"LEFT_PAREN"`; `literal` is a `float` for `NUMBER`, a `str` for `STRING`, otherwise `None` |
| `run(source, { maxSteps, maxDepth })` | `run(source, max_steps=1_000_000, max_depth=200) -> Result`; `result.output` is the list of printed lines |
| `LangError(kind, line, message)` | `LangError(kind, line, message, output=None)`; attributes `kind`, `line`, `message` (includes `[line N]`) and `output`; `str(error)` is `"[line N] message"` |

## Notes

- Use `float` for every number and format integral values without `.0` when printing (`print 3;` prints `3`).
- Python's default recursion limit (1000) is below what `max_depth=200` needs once the evaluator recurses through expressions. Evaluate calls iteratively where you can, or raise the limit with `sys.setrecursionlimit` and restore it afterwards. The step and depth limits must raise `LangError("limit", ...)` before Python raises `RecursionError`.
- Implement `return` with an exception that does not derive from `LangError`, and catch it at the call boundary.
- Do not use `eval` or `exec`.
