export class LlmError extends Error {
  constructor(code, message, status) {
    super(message);
    this.name = 'LlmError';
    this.code = code;
    this.status = status;
  }
}

export async function* parseSse(chunks) {
  throw new Error('TODO: parseSse');
}

export function createLlmClient({ baseUrl, apiKey, model, fetch = globalThis.fetch, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), maxRetries = 2, timeoutMs = 30_000 }) {
  return {
    async complete(messages, options = {}) { throw new Error('TODO: complete'); },
    async *stream(messages, options = {}) { throw new Error('TODO: stream'); },
  };
}

export async function runAgent({ client, messages, tools, maxSteps = 8, signal, maxToolOutput = 10_000 }) {
  throw new Error('TODO: runAgent');
}

export function trimToBudget(messages, maxTokens, countTokens) {
  throw new Error('TODO: trimToBudget');
}

export function extractJson(text) {
  throw new Error('TODO: extractJson');
}

export async function generateStructured({ client, messages, validate, maxRepairs = 2 }) {
  throw new Error('TODO: generateStructured');
}
