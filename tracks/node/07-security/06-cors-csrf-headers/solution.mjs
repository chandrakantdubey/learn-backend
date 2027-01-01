export function buildCorsHeaders({ origin, method }, config) {
  const {
    allowedOrigins,
    allowCredentials = false,
    allowedMethods = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders = ['content-type', 'authorization'],
    maxAgeSec = 600,
    exposeHeaders = [],
  } = config;
  const wildcard = allowedOrigins.includes('*');
  if (wildcard && allowCredentials) throw new Error('wildcard origin cannot be combined with credentials');
  if (!origin) return {};

  if (!wildcard && !allowedOrigins.includes(origin)) return { Vary: 'Origin' };

  const headers = wildcard
    ? { 'Access-Control-Allow-Origin': '*' }
    : { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' };
  if (allowCredentials) headers['Access-Control-Allow-Credentials'] = 'true';
  if (exposeHeaders.length) headers['Access-Control-Expose-Headers'] = exposeHeaders.join(', ');
  if (method === 'OPTIONS') {
    headers['Access-Control-Allow-Methods'] = allowedMethods.join(', ');
    headers['Access-Control-Allow-Headers'] = allowedHeaders.join(', ');
    headers['Access-Control-Max-Age'] = String(maxAgeSec);
  }
  return headers;
}

export function securityHeaders({ hsts = false } = {}) {
  const headers = {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
    'X-Frame-Options': 'DENY',
  };
  if (hsts) headers['Strict-Transport-Security'] = 'max-age=31536000; includeSubDomains';
  return headers;
}

export function isSameOriginRequest({ method, headers }, { allowedOrigins }) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(method.toUpperCase())) return true;
  const site = headers['sec-fetch-site'];
  if (site !== undefined) return site === 'same-origin' || site === 'none';
  const origin = headers.origin;
  if (origin !== undefined) return allowedOrigins.includes(origin);
  return false;
}
