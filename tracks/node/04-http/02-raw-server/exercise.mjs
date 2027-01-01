import http from 'node:http';

export function createApp() {
  return http.createServer((req, res) => {
    // TODO: route on method and path, always end the response
    res.writeHead(500);
    res.end();
  });
}
