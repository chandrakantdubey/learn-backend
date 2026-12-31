export class HttpParseError extends Error {
  constructor(message) {
    super(message);
    this.name = 'HttpParseError';
  }
}

const REASONS = {
  200: 'OK', 201: 'Created', 204: 'No Content', 301: 'Moved Permanently', 304: 'Not Modified',
  400: 'Bad Request', 401: 'Unauthorized', 403: 'Forbidden', 404: 'Not Found', 405: 'Method Not Allowed',
  409: 'Conflict', 413: 'Content Too Large', 422: 'Unprocessable Content', 429: 'Too Many Requests',
  500: 'Internal Server Error', 503: 'Service Unavailable',
};

export function parseRequest(raw) {
  const split = raw.indexOf('\r\n\r\n');
  if (split === -1) throw new HttpParseError('missing blank line after headers');
  const head = raw.slice(0, split).split('\r\n');
  const rest = raw.slice(split + 4);

  const m = /^([A-Z]+) (\S+) (\S+)$/.exec(head[0]);
  if (!m) throw new HttpParseError('malformed request line');
  const [, method, target, version] = m;
  if (version !== 'HTTP/1.1') throw new HttpParseError(`unsupported version ${version}`);

  const headers = {};
  for (const line of head.slice(1)) {
    const colon = line.indexOf(':');
    if (colon === -1) throw new HttpParseError(`malformed header: ${line}`);
    const rawName = line.slice(0, colon);
    if (!rawName || /\s/.test(rawName)) throw new HttpParseError(`invalid header name: ${JSON.stringify(rawName)}`);
    const name = rawName.toLowerCase();
    const value = line.slice(colon + 1).trim();
    headers[name] = name in headers ? `${headers[name]}, ${value}` : value;
  }

  const q = target.indexOf('?');
  const path = q === -1 ? target : target.slice(0, q);
  const query = {};
  if (q !== -1) {
    for (const [k, v] of new URLSearchParams(target.slice(q + 1))) {
      if (!(k in query)) query[k] = v;
      else query[k] = [].concat(query[k], v);
    }
  }

  let body = '';
  if ('content-length' in headers) {
    const length = Number(headers['content-length']);
    if (!Number.isInteger(length) || length < 0) throw new HttpParseError('invalid content-length');
    const bytes = Buffer.from(rest);
    if (bytes.length < length) throw new HttpParseError('incomplete body');
    body = bytes.subarray(0, length).toString();
  }
  return { method, target, path, query, version, headers, body };
}

export function formatResponse({ status, headers = {}, body = '' }) {
  const lines = [`HTTP/1.1 ${status} ${REASONS[status] ?? 'Unknown'}`];
  for (const [name, value] of Object.entries(headers)) lines.push(`${name}: ${value}`);
  const bodiless = status === 204 || status === 304;
  if (!bodiless) lines.push(`Content-Length: ${Buffer.byteLength(body)}`);
  return `${lines.join('\r\n')}\r\n\r\n${bodiless ? '' : body}`;
}
