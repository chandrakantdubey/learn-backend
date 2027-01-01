# A regular expression cookbook

Regular expressions are the quickest way to validate and pull apart the small text formats a backend sees every day: log lines, version strings, timestamps, identifiers, `key=value` pairs, CSV rows. They are also a common source of outages. A pattern that is correct on every normal input can take seconds, minutes or forever on a crafted one, and a regular expression running on the request path is a denial-of-service vector (ReDoS). In this lesson you write seven small functions, each built on a named pattern, and the tests check both what the patterns accept and reject and that they stay fast on long adversarial input.

## Concepts

**Anchor everything.** A validator must match the *whole* string. Without `^` and `$` (or a full-match call), `isUuid("x123e4567-...-174000 but not really")` passes because a UUID appears somewhere inside. Check what your dialect means by "end": in some engines `$` also matches before a final newline, so `"abc\n"` passes a `^abc$` check.

**Name, comment and compile once.** Put each pattern in a constant with a name that says what it matches, build it from named pieces when it is long, and compile it at module level, not inside the function.

**Be specific instead of lazy.** `[0-9]` is a digit; `\d` may also match digits from other scripts. `[^"]*` is cheaper and clearer than `.*?"`. `[0-9]{4}-(?:0[1-9]|1[0-2])` says more than `\d+-\d+`.

**Catastrophic backtracking.** Backtracking engines (JavaScript, Python, Java, PCRE) try alternatives one after another and return to earlier choices when later ones fail. If the same text can be matched in many ways by a quantified group, a failing input makes the engine try all of them. The classic shape is a quantifier on a group whose contents can match the same characters in more than one way:

```text
^([a-z0-9]+-?)+$      on  "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaa!"   exponential: 2^n ways to split the a's
^(a|aa)+$             on  "aaaa...ab"                          exponential
^(\w+\s?)*$           on  "word word word ... !"               exponential
```

Each `a` can belong to the current `[a-z0-9]+` run or start a new iteration of the group, and the engine tries every split before it gives up. The fix is to make every position have one possible reading. For a slug that means "one word, then any number of (hyphen, word)": `[a-z0-9]+(?:-[a-z0-9]+)*`. A hyphen must be consumed to start a new repetition, so there is nothing to split.

Rules of thumb that remove most cases:

- Never put `*` or `+` on a group that itself contains `*` or `+` over characters the group's neighbors can also match.
- Alternatives inside a repeated group must start with different characters. `(?:[^"\\]|\\.)*` is safe because the first alternative excludes the backslash that starts the second.
- Make separators mandatory so each repetition is anchored by a character only it can match.
- Bound repetitions where the format bounds them (`{4}`, `{8}`), and check total length in code, where that is simpler than in the pattern.

**Dialects differ.** Decide which features you need before you copy a pattern from the internet.

- Lookahead, lookbehind and backreferences exist in JavaScript and Python, but Go's RE2 has none of them. RE2 compiles patterns to automata and guarantees time linear in the input, which makes catastrophic backtracking impossible there. Patterns in this lesson are written so they need none of these features and so they are safe in all three engines. "Not longer than 64 characters" is therefore a length check in code, and "key must start the line or follow whitespace" consumes the whitespace instead of looking behind for it.
- Python `re`: `$` also matches before a trailing newline, so use `re.fullmatch` (or `\Z`). `\d`, `\w` and `\s` match Unicode digits, letters and spaces for `str` patterns, so `\d` accepts `٣`; write `[0-9]` (or pass `re.ASCII`). Named groups are `(?P<name>...)`. `re.match` anchors only at the start. Lookaround and backreferences exist but this lesson does not need them.
- Syntax for named groups, flags and string escapes also differs. Raw or backtick strings (`r"..."` in Python, `String.raw` in JavaScript, backquotes in Go) keep you from doubling every backslash.

## Your task

Implement these in `exercise.py`. Each is built on a pattern of your own. Inputs are plain strings, and a trailing newline or any other extra character means "does not match" for the validators.

### 1. Access log line

`parse_access_log(line)` parses one line of the NCSA *common* or *combined* log format and returns a dict with the keys `host`, `ident`, `user`, `time`, `method`, `path`, `protocol`, `status`, `bytes`, `referer` and `user_agent`, or `None` if the line does not match. `status` and `bytes` are `int`. `ident`, `user`, `bytes`, `referer` and `user_agent` are `None` when the log has `-` there or (for the last two) when the line is in the common format and has no such fields.

```text
127.0.0.1 - frank [10/Oct/2000:13:55:36 -0700] "GET /apache_pb.gif HTTP/1.0" 200 2326
127.0.0.1 - frank [10/Oct/2000:13:55:36 -0700] "GET /a HTTP/1.0" 200 2326 "http://ref/" "Mozilla/4.08"
 host      ident user     time                  method path   protocol      status bytes referer      user agent
```

- `host` is one token without spaces (an IPv4, IPv6 address or a name). `ident` and `user` are one token each.
- `time` is `DD/Mon/YYYY:HH:MM:SS +ZZZZ` (digits exact, month is three letters, sign and four digits for the zone). Keep it as text. Its value is not checked (`99/Foo/...` is accepted).
- The request is in double quotes: an upper-case method, a path of non-space, non-quote characters, and a protocol such as `HTTP/1.0`, `HTTP/1.1` or `HTTP/2`, separated by single spaces.
- `status` is exactly three digits. `bytes` is digits or `-`.
- The combined format adds two quoted strings. Both or neither must be present. Inside them, `\"` and `\\` are escapes: they do not end the string. Return the text between the quotes **as written**, with backslashes kept. A quoted `-` means absent.
- Fields are separated by exactly one space. Leading or trailing space, extra fields, a missing field, an unterminated quote or a trailing newline make the whole line invalid.

### 2. Semantic version

`parse_semver(text)` parses `MAJOR.MINOR.PATCH[-PRERELEASE][+BUILD]` as defined by semver.org and returns a dict `{"major", "minor", "patch", "prerelease", "build"}` or `None`. The three numbers are `int`; `prerelease` and `build` are lists of strings (empty when absent), so `1.0.0-rc.1+b.2` gives `prerelease == ["rc", "1"]` and `build == ["b", "2"]`.

- Numbers have no leading zeros (`0` is fine, `01` is not).
- `PRERELEASE` is one or more dot-separated identifiers of `[0-9A-Za-z-]`. Identifiers are not empty, and a purely numeric identifier has no leading zero (`alpha.0` is fine, `alpha.01` is not, `0a` is fine).
- `BUILD` is dot-separated non-empty identifiers of `[0-9A-Za-z-]`; leading zeros are allowed here.
- No `v` prefix, no spaces, no missing parts, no other characters (including non-ASCII digits and letters). `1.2.3-` and `1.2.3+` are invalid.

### 3. ISO 8601 date and time, syntax only

`is_iso_datetime(text)` returns `True` or `False` (a real `bool`). Accept the extended format `YYYY-MM-DD`, optionally followed by `T` and a time, and nothing else:

```text
2024-03-09
2024-03-09T18:30
2024-03-09T18:30:45
2024-03-09T18:30:45.123456Z
2024-03-09T18:30:45+05:30
```

- The date is four digits, a month `01` to `12` and a day `01` to `31`. Only the *syntax* is checked: `2024-02-30` is accepted, because whether a day exists in a month is a calendar question for a date library, not a pattern's job.
- The time follows a capital `T` (no space, no lowercase) and has hours `00` to `23`, minutes `00` to `59`, optional `:SS` (`00` to `60`, 60 is a leap second) and, only if seconds are present, an optional fraction of one or more digits after a `.`.
- A zone is optional and allowed only after a time: `Z` (capital), or `+`/`-` then `HH:MM` with hours `00` to `23` and minutes `00` to `59`. `+0100` and `+01` are not accepted.
- Date-only values with a zone (`2024-03-09Z`), week dates, ordinal dates, basic format (`20240309`) and `24:00` are not accepted.

### 4. UUID

`is_uuid(text)` returns `True` or `False` (a real `bool`) for the canonical text form of a UUID: 8-4-4-4-12 hexadecimal digits with hyphens, either letter case, a version digit `1` to `8` at the start of the third group and a variant digit `8`, `9`, `a` or `b` (either case) at the start of the fourth. The nil UUID (all zeros) and the max UUID (all `f`) are not accepted. No braces, no `urn:uuid:` prefix, no missing hyphens.

### 5. Slug

`is_slug(text)` returns `True` or `False` (a real `bool`) for a URL slug: one or more words of lowercase ASCII letters and digits, joined by single hyphens, at most 64 characters. No leading, trailing or doubled hyphens, no uppercase, no underscores, no non-ASCII letters or digits. Do the length check in code.

### 6. `key=value` pairs

`extract_key_values(text)` finds every pair in a line of the kind used by logfmt-style logs and returns a list of `(key, value)` tuples in the order they appear (`[]` if none).

```text
level=info msg="user logged in" user_id=42   ->  level=info, msg=user logged in, user_id=42
```

- A key starts with an ASCII letter or `_` and continues with letters, digits, `_`, `.` or `-`.
- A key must be at the start of the text or directly after whitespace (space, tab or newline). `xa=1` is the key `xa`. Text inside another token is never a key, and a key after a closing quote with no space (`a="x"b=2`) is not a key either.
- A value follows a single `=`. It is either a double-quoted string, in which `\"` and `\\` are escapes, or a bare run of one or more characters that are not whitespace and not `"`. The quoted value may be empty (`a=""`). A bare value may contain `=` (`a=b=c` is key `a`, value `b=c`).
- Unescape quoted values: `\"` becomes `"` and `\\` becomes `\`. Any other backslash sequence is kept as written (`\n` stays a backslash and an `n`).
- A quoted value protects its contents: in `msg="a=1 b=2" c=3` the pairs are `msg` and `c`.
- Anything that is not a pair is skipped: words without `=`, `=1`, `2a=3`, `b=` followed by whitespace, or an unterminated quote (`a="oops b=2` yields only `b=2`).
- Duplicate keys are all returned, in order.

### 7. Split on commas outside quotes

`split_outside_quotes(text)` splits a line on commas that are not inside double quotes and returns a list of strings.

- Fields are returned exactly as written: no trimming and the quotes are kept (`a,"b,c",d` gives `a`, `"b,c"`, `d`).
- Empty fields are kept: `""` gives one empty field, `,` gives two, and `a,` gives `a` and an empty field.
- Quotes may appear in the middle of a field (`x"a,b"y,z` gives `x"a,b"y` and `z`). A doubled quote inside quotes (`"say ""hi, there""",x`) needs no special handling: it closes and reopens the quoted section.
- Single quotes are ordinary characters.
- An unterminated quote extends to the end of the line, so the rest of the line, commas included, belongs to the current field.

### Performance

Every function is also called with inputs of tens of thousands of characters that are built to make a badly written pattern backtrack: long runs of almost-matching text followed by a character that makes the match fail, unterminated quotes, many backslashes, repeated separators. Each call must finish well within a second (the Go test allows five, because it runs with the race detector). Backtracking cannot be interrupted, so the JavaScript and Python tests run these calls in a separate worker or process and stop it after five seconds. Go's engine cannot backtrack catastrophically, but its tests still check the time, which catches quadratic code.

### Tips

- Start with the valid and invalid examples above, write the pattern as a list of its parts, and join them: `String.raw`-style strings, `re.VERBOSE` or Go string concatenation all let you comment each part.
- When a test about an adversarial input fails by timing out, look for a group with a quantifier over alternatives that can match the same text.
- Quote content is `(?:[^"\\]|\\.)*`: any character except quote and backslash, or a backslash and the character it escapes.
- For part 7, a pattern that matches *one field plus the comma that ends it* and a loop that calls it repeatedly is easier than one pattern that describes the whole line.

## Run

```bash
npm run py -- check 15.02
```

Background: [JavaScript version](../../../node/15-text/02-regex-cookbook/README.md), [Go version](../../../go/15-text/02-regex-cookbook/README.md), [text and regular expressions](../../../../curriculum/text/README.md).
