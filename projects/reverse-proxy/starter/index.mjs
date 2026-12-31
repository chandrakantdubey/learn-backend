import http from 'node:http';
import { pipeline } from 'node:stream';
import { randomBytes } from 'node:crypto';

export function createProxy({ targets, now = Date.now, failureThreshold = 3, cooldownMs = 10_000, timeoutMs = 5000, maxRetries = 1, trustForwarded = false }) {
  throw new Error('TODO: createProxy');
}
