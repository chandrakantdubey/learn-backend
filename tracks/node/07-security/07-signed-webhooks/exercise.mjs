export class WebhookError extends Error {
  constructor(code, message = code) {
    super(message);
    this.name = 'WebhookError';
    this.code = code;
  }
}

export function signWebhook(body, secret, options = {}) {
  throw new Error('TODO: implement signWebhook');
}

export function verifyWebhook(body, header, secrets, options = {}) {
  throw new Error('TODO: implement verifyWebhook');
}

export function createReplayGuard(options = {}) {
  throw new Error('TODO: implement createReplayGuard');
}
