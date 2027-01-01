export function createRing({ vnodes = 100 } = {}) {
  return {
    addNode(name) { throw new Error('TODO: addNode'); },
    removeNode(name) { throw new Error('TODO: removeNode'); },
    getNode(key) { throw new Error('TODO: getNode'); },
    getNodes(key, n) { throw new Error('TODO: getNodes'); },
    get nodes() { throw new Error('TODO: nodes'); },
  };
}
