// Every pattern is compiled once, named, and anchored. None of them has a
// nested quantifier over overlapping alternatives, so matching is linear.

const QUOTED = String.raw`"((?:[^"\\]|\\.)*)"`;

const ACCESS_LOG_RE = new RegExp(
  String.raw`^(\S+) (\S+) (\S+) \[([0-9]{2}/[A-Za-z]{3}/[0-9]{4}:[0-9]{2}:[0-9]{2}:[0-9]{2} [+-][0-9]{4})\] ` +
    String.raw`"([A-Z]+) ([^\s"]+) (HTTP/[0-9]+(?:\.[0-9]+)?)" ([0-9]{3}) ([0-9]+|-)` +
    `(?: ${QUOTED} ${QUOTED})?$`,
);

const IDENT = String.raw`(?:0|[1-9][0-9]*|[0-9]*[A-Za-z-][0-9A-Za-z-]*)`;
const SEMVER_RE = new RegExp(
  String.raw`^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)` +
    String.raw`(?:-(${IDENT}(?:\.${IDENT})*))?` +
    String.raw`(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$`,
);

const ISO_RE =
  /^[0-9]{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12][0-9]|3[01])(?:T(?:[01][0-9]|2[0-3]):[0-5][0-9](?::(?:[0-5][0-9]|60)(?:\.[0-9]+)?)?(?:Z|[+-](?:[01][0-9]|2[0-3]):[0-5][0-9])?)?$/;

const UUID_RE = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$/;

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const PAIR_RE = new RegExp(String.raw`(?:^|\s)([A-Za-z_][A-Za-z0-9_.-]*)=(?:${QUOTED}|([^\s"]+))`, 'g');

const FIELD_RE = /((?:[^",]|"[^"]*"?)*)(,)?/y;

const dash = (v) => (v === '-' ? null : v);

export function parseAccessLog(line) {
  const m = ACCESS_LOG_RE.exec(line);
  if (!m) return null;
  const bytes = m[9] === '-' ? null : Number(m[9]);
  return {
    host: m[1],
    ident: dash(m[2]),
    user: dash(m[3]),
    time: m[4],
    method: m[5],
    path: m[6],
    protocol: m[7],
    status: Number(m[8]),
    bytes,
    referer: m[10] === undefined ? null : dash(m[10]),
    userAgent: m[11] === undefined ? null : dash(m[11]),
  };
}

export function parseSemver(text) {
  const m = SEMVER_RE.exec(text);
  if (!m) return null;
  const [major, minor, patch] = [m[1], m[2], m[3]].map(Number);
  if (![major, minor, patch].every(Number.isSafeInteger)) return null;
  return {
    major,
    minor,
    patch,
    prerelease: m[4] === undefined ? [] : m[4].split('.'),
    build: m[5] === undefined ? [] : m[5].split('.'),
  };
}

export const isIsoDateTime = (text) => ISO_RE.test(text);
export const isUuid = (text) => UUID_RE.test(text);
export const isSlug = (text) => text.length <= 64 && SLUG_RE.test(text);

export function extractKeyValues(text) {
  const pairs = [];
  for (const m of text.matchAll(PAIR_RE)) {
    const value = m[2] !== undefined ? m[2].replace(/\\(["\\])/g, '$1') : m[3];
    pairs.push([m[1], value]);
  }
  return pairs;
}

export function splitOutsideQuotes(text) {
  const fields = [];
  let pos = 0;
  for (;;) {
    FIELD_RE.lastIndex = pos;
    const m = FIELD_RE.exec(text);
    fields.push(m[1]);
    if (m[2] === undefined) return fields;
    pos = FIELD_RE.lastIndex;
  }
}
