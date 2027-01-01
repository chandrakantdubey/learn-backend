export class CronError extends Error {
  constructor(message) {
    super(message);
    this.name = 'CronError';
  }
}

export function parseCron(expression) {
  throw new Error('TODO: parseCron');
}

export function matches(expression, date) {
  throw new Error('TODO: matches');
}

export function nextRun(expression, from) {
  throw new Error('TODO: nextRun');
}

export function nextRuns(expression, from, count) {
  throw new Error('TODO: nextRuns');
}

export function createScheduler({ now = Date.now } = {}) {
  return {
    schedule(name, expression, fn, options = {}) { throw new Error('TODO: schedule'); },
    unschedule(name) { throw new Error('TODO: unschedule'); },
    async tick() { throw new Error('TODO: tick'); },
    list() { throw new Error('TODO: list'); },
    start(options) { throw new Error('TODO: start'); },
    stop() { throw new Error('TODO: stop'); },
  };
}
