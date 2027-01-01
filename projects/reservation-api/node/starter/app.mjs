import http from 'node:http';

// Implement the contract in ../README.md. The acceptance tests call this factory.
export function createApp({ db, tokens }) {
  const server = http.createServer((req, res) => {
    res.writeHead(501, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: { code: 'not_implemented', message: 'TODO' } }));
  });

  return {
    server,
    addItem({ sku, name, quantity }) {
      throw new Error('TODO: insert the item with total = available = quantity');
    },
  };
}
