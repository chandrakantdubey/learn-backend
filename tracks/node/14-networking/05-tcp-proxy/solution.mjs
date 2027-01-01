import net from 'node:net';

export function createProxy({ target, host = '127.0.0.1', port = 0 } = {}) {
  const sockets = new Set();
  const counters = { active: 0, total: 0, bytesUp: 0, bytesDown: 0 };

  // Copy bytes from one socket to the other. write() returning false means the
  // destination buffer is full: stop reading until it drains. That is the only
  // thing keeping memory bounded when the destination is slow.
  function pump(from, to, counter) {
    from.on('data', (chunk) => {
      counters[counter] += chunk.length;
      if (!to.write(chunk)) {
        from.pause();
        to.once('drain', () => from.resume());
      }
    });
    // FIN from one side becomes a FIN to the other; the reverse direction stays open.
    from.on('end', () => to.end());
  }

  const server = net.createServer({ allowHalfOpen: true, pauseOnConnect: true }, (client) => {
    const upstream = net.connect({ host: target.host, port: target.port, allowHalfOpen: true });
    sockets.add(client);
    sockets.add(upstream);

    // Any error (reset, broken pipe, refused connect) tears down both sides.
    const teardown = () => {
      client.destroy();
      upstream.destroy();
    };
    for (const s of [client, upstream]) {
      s.on('error', teardown);
      s.on('close', () => sockets.delete(s));
    }

    upstream.once('connect', () => {
      counters.active++;
      counters.total++;
      let open = 2;
      const closed = () => {
        if (--open === 0) counters.active--;
      };
      client.once('close', closed);
      upstream.once('close', closed);
      pump(client, upstream, 'bytesUp');
      pump(upstream, client, 'bytesDown');
      client.resume();
    });
  });
  server.on('error', () => {});

  return {
    listen() {
      return new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, host, () => {
          server.off('error', reject);
          resolve(server.address().port);
        });
      });
    },
    stats() {
      return { ...counters };
    },
    async close() {
      // Destroy every connection and wait until each socket has emitted 'close',
      // so that no handle is left behind and the counters are final.
      const open = [...sockets].filter((s) => !s.closed);
      const closed = open.map((s) => new Promise((resolve) => s.once('close', resolve)));
      for (const s of open) s.destroy();
      await Promise.all(closed);
      if (server.listening) await new Promise((resolve) => server.close(resolve));
    },
  };
}
