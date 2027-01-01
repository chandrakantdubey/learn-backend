export function applyMergePatch(target, patch) {
  throw new Error('TODO: implement applyMergePatch');
}

export function createStore() {
  return {
    create(id, data) {
      throw new Error('TODO: implement create');
    },
    get(id) {
      throw new Error('TODO: implement get');
    },
    update(id, patch, expectedVersion) {
      throw new Error('TODO: implement update');
    },
  };
}
