export class CursorError extends Error {
  constructor(message = 'Invalid cursor') {
    super(message);
    this.name = 'CursorError';
  }
}

export function paginateOffset(items, options = {}) {
  throw new Error('TODO: implement paginateOffset');
}

export function encodeCursor(id) {
  throw new Error('TODO: implement encodeCursor');
}

export function decodeCursor(cursor) {
  throw new Error('TODO: implement decodeCursor');
}

export function paginateCursor(items, options = {}) {
  throw new Error('TODO: implement paginateCursor');
}
