import http from 'node:http';

export function createApp() {
  const app = {
    onError: () => {},
    use(middleware) { throw new Error('TODO: use'); },
    get(pattern, handler) { throw new Error('TODO: get'); },
    post(pattern, handler) { throw new Error('TODO: post'); },
    put(pattern, handler) { throw new Error('TODO: put'); },
    patch(pattern, handler) { throw new Error('TODO: patch'); },
    delete(pattern, handler) { throw new Error('TODO: delete'); },
    async handle(req, res) { throw new Error('TODO: handle'); },
    async listen(port = 0) { throw new Error('TODO: listen'); },
    async close() { throw new Error('TODO: close'); },
  };
  return app;
}
