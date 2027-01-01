export function createLamport() {
  return {
    tick() { throw new Error('TODO: tick'); },
    send() { throw new Error('TODO: send'); },
    receive(remote) { throw new Error('TODO: receive'); },
    get time() { throw new Error('TODO: time'); },
  };
}

export function createVector(id) {
  return {
    tick() { throw new Error('TODO: tick'); },
    send() { throw new Error('TODO: send'); },
    receive(remote) { throw new Error('TODO: receive'); },
    snapshot() { throw new Error('TODO: snapshot'); },
  };
}

export function compareVectors(a, b) {
  throw new Error('TODO: compareVectors');
}
