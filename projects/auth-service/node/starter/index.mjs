import http from 'node:http';
import { createHash, createHmac, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';

export function base32Encode(buffer) {
  throw new Error('TODO: base32Encode');
}

export function base32Decode(text) {
  throw new Error('TODO: base32Decode');
}

export function hotp(secret, counter, digits = 6) {
  throw new Error('TODO: hotp');
}

export function totp(secret, timeMs, { step = 30, digits = 6 } = {}) {
  throw new Error('TODO: totp');
}

export function createApp({ db, mailer, now = Date.now, secret, passwordCost = 16384, baseUrl = 'https://app.example.com', appName = 'Acme' }) {
  const server = http.createServer((req, res) => {
    res.writeHead(501, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: { code: 'not_implemented', message: 'TODO' } }));
  });
  return { server };
}
