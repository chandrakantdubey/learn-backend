"""Every pattern is compiled once, named, and matched against the whole string.

Python differences that matter here: ``$`` also matches before a trailing
newline and ``\\d`` matches any Unicode digit, so the patterns use
``re.fullmatch`` and ``[0-9]``.
"""
import re

_QUOTED = r'"((?:[^"\\]|\\.)*)"'

ACCESS_LOG_RE = re.compile(
    r"(\S+) (\S+) (\S+) \[([0-9]{2}/[A-Za-z]{3}/[0-9]{4}:[0-9]{2}:[0-9]{2}:[0-9]{2} [+-][0-9]{4})\] "
    r'"([A-Z]+) ([^\s"]+) (HTTP/[0-9]+(?:\.[0-9]+)?)" ([0-9]{3}) ([0-9]+|-)'
    rf"(?: {_QUOTED} {_QUOTED})?"
)

_IDENT = r"(?:0|[1-9][0-9]*|[0-9]*[A-Za-z-][0-9A-Za-z-]*)"
SEMVER_RE = re.compile(
    r"(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)"
    rf"(?:-({_IDENT}(?:\.{_IDENT})*))?"
    r"(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?"
)

ISO_RE = re.compile(
    r"[0-9]{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12][0-9]|3[01])"
    r"(?:T(?:[01][0-9]|2[0-3]):[0-5][0-9](?::(?:[0-5][0-9]|60)(?:\.[0-9]+)?)?"
    r"(?:Z|[+-](?:[01][0-9]|2[0-3]):[0-5][0-9])?)?"
)

UUID_RE = re.compile(r"[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}")

SLUG_RE = re.compile(r"[a-z0-9]+(?:-[a-z0-9]+)*")

PAIR_RE = re.compile(rf'(?:^|\s)([A-Za-z_][A-Za-z0-9_.-]*)=(?:{_QUOTED}|([^\s"]+))')

FIELD_RE = re.compile(r'((?:[^",]|"[^"]*"?)*)(,)?')


def _dash(value):
    return None if value == "-" else value


def parse_access_log(line):
    m = ACCESS_LOG_RE.fullmatch(line)
    if m is None:
        return None
    return {
        "host": m[1],
        "ident": _dash(m[2]),
        "user": _dash(m[3]),
        "time": m[4],
        "method": m[5],
        "path": m[6],
        "protocol": m[7],
        "status": int(m[8]),
        "bytes": None if m[9] == "-" else int(m[9]),
        "referer": None if m[10] is None else _dash(m[10]),
        "user_agent": None if m[11] is None else _dash(m[11]),
    }


def parse_semver(text):
    m = SEMVER_RE.fullmatch(text)
    if m is None:
        return None
    return {
        "major": int(m[1]),
        "minor": int(m[2]),
        "patch": int(m[3]),
        "prerelease": [] if m[4] is None else m[4].split("."),
        "build": [] if m[5] is None else m[5].split("."),
    }


def is_iso_datetime(text):
    return ISO_RE.fullmatch(text) is not None


def is_uuid(text):
    return UUID_RE.fullmatch(text) is not None


def is_slug(text):
    return len(text) <= 64 and SLUG_RE.fullmatch(text) is not None


def extract_key_values(text):
    pairs = []
    for m in PAIR_RE.finditer(text):
        if m[2] is not None:
            value = re.sub(r'\\(["\\])', r"\1", m[2])
        else:
            value = m[3]
        pairs.append((m[1], value))
    return pairs


def split_outside_quotes(text):
    fields = []
    pos = 0
    while True:
        m = FIELD_RE.match(text, pos)
        fields.append(m[1])
        if m[2] is None:
            return fields
        pos = m.end()
