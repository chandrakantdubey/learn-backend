import dgram from 'node:dgram';

export class DnsError extends Error {
  constructor(message) {
    super(message);
    this.name = 'DnsError';
  }
}

export const TYPES = { A: 1, NS: 2, CNAME: 5, MX: 15, TXT: 16, AAAA: 28, ANY: 255 };

export function encodeName(name) {
  throw new Error('TODO: encodeName');
}

export function decodeName(buf, offset) {
  throw new Error('TODO: decodeName');
}

export function parseMessage(buf) {
  throw new Error('TODO: parseMessage');
}

export function buildMessage({ id, flags = {}, questions = [], answers = [] }) {
  throw new Error('TODO: buildMessage');
}

export function createDnsServer({ zone }) {
  throw new Error('TODO: createDnsServer');
}
