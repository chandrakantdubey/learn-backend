import net from 'node:net';
import { randomBytes } from 'node:crypto';

export class MailError extends Error {
  constructor(category, message, code) {
    super(message);
    this.name = 'MailError';
    this.category = category;
    this.code = code;
  }

  get retryable() {
    return this.category === 'temporary' || this.category === 'network';
  }
}

export function encodeHeader(value) {
  throw new Error('TODO: encodeHeader');
}

export function formatAddress(address) {
  throw new Error('TODO: formatAddress');
}

export function buildMessage(options) {
  throw new Error('TODO: buildMessage');
}

export function dotStuff(message) {
  throw new Error('TODO: dotStuff');
}

export async function sendMail(options) {
  throw new Error('TODO: sendMail');
}

export function createMailQueue({ send, maxAttempts = 5, backoffMs = (attempt) => 1000 * 2 ** (attempt - 1), sleep = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  return {
    async deliver(job) { throw new Error('TODO: deliver'); },
    stats() { throw new Error('TODO: stats'); },
  };
}
