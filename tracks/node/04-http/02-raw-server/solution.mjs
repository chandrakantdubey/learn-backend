import http from 'node:http';

const JSON_TYPE = 'application/json; charset=utf-8';

function send(req, res, status, data, extra = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, { 'Content-Type': JSON_TYPE, 'Content-Length': Buffer.byteLength(body), ...extra });
  res.end(req.method === 'HEAD' ? undefined : body);
}

const error = (code, message) => ({ error: { code, message } });

const routes = {
  '/health': { methods: ['GET', 'HEAD'], handle: (req, res) => send(req, res, 200, { status: 'ok' }) },
  '/echo': {
    methods: ['GET'],
    handle(req, res, url) {
      const msg = url.searchParams.get('msg');
      if (msg === null) return send(req, res, 400, error('missing_param', 'msg is required'));
      send(req, res, 200, { msg });
    },
  },
};

export function createApp() {
  return http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const route = routes[url.pathname];
    if (!route) return send(req, res, 404, error('not_found', `no route for ${url.pathname}`));
    if (!route.methods.includes(req.method)) {
      return send(req, res, 405, error('method_not_allowed', `${req.method} not allowed`), { Allow: route.methods.join(', ') });
    }
    route.handle(req, res, url);
  });
}
