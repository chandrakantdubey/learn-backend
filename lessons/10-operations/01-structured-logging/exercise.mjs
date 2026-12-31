export function createLogger({ write, now = () => new Date(), level = 'info', base = {}, redact = ['password', 'token', 'authorization', 'secret', 'cookie'] }) {
  return {
    debug(msg, fields) { throw new Error('TODO: debug'); },
    info(msg, fields) { throw new Error('TODO: info'); },
    warn(msg, fields) { throw new Error('TODO: warn'); },
    error(msg, fields) { throw new Error('TODO: error'); },
    child(bindings) { throw new Error('TODO: child'); },
  };
}
