import net from 'node:net';

export class RespParser {
  push(chunk) {
    throw new Error('TODO: RespParser.push');
  }
}

export const simple = (str) => { throw new Error('TODO: simple'); };
export const error = (str) => { throw new Error('TODO: error'); };
export const integer = (n) => { throw new Error('TODO: integer'); };
export const bulk = (strOrNull) => { throw new Error('TODO: bulk'); };
export const array = (items) => { throw new Error('TODO: array'); };

export function createStore({ now = Date.now } = {}) {
  return {
    execute(args) {
      throw new Error('TODO: execute');
    },
  };
}

export function createServer({ now = Date.now } = {}) {
  throw new Error('TODO: createServer');
}
