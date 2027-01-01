import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../../../../tools/load.mjs';
const { AppError, NotFoundError, ValidationError, ConflictError, toErrorResponse } = await load(import.meta.url);

test('subclasses are AppError and Error with their own name', () => {
  const e = new NotFoundError('user', 7);
  assert.ok(e instanceof AppError && e instanceof Error);
  assert.equal(e.name, 'NotFoundError');
  assert.equal(e.status, 404);
  assert.equal(e.code, 'not_found');
  assert.equal(e.message, 'user 7 not found');
});

test('AppError preserves cause', () => {
  const root = new Error('db down');
  const e = new AppError('x', 502, 'upstream', { cause: root });
  assert.equal(e.cause, root);
});

test('ValidationError carries fields and maps to 400', () => {
  const fields = [{ path: 'email', message: 'required' }];
  const { status, body } = toErrorResponse(new ValidationError(fields));
  assert.equal(status, 400);
  assert.deepEqual(body, {
    error: { code: 'validation_failed', message: 'Request validation failed' },
    fields,
  });
});

test('ConflictError maps to 409', () => {
  const { status, body } = toErrorResponse(new ConflictError('email taken'));
  assert.equal(status, 409);
  assert.deepEqual(body, { error: { code: 'conflict', message: 'email taken' } });
});

test('unknown errors never leak their message', () => {
  const { status, body } = toErrorResponse(new Error('SELECT * FROM users failed at 10.0.0.5'));
  assert.equal(status, 500);
  assert.deepEqual(body, { error: { code: 'internal', message: 'Internal Server Error' } });
  assert.doesNotMatch(JSON.stringify(toErrorResponse('a string')), /string/);
});
