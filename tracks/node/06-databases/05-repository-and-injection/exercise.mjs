export class EmailTakenError extends Error {
  constructor(email) {
    super(`Email already registered: ${email}`);
    this.name = 'EmailTakenError';
    this.code = 'EMAIL_TAKEN';
  }
}

export function createUserRepo(db) {
  return {
    create({ email, name }) { throw new Error('TODO: create'); },
    findByEmail(email) { throw new Error('TODO: findByEmail'); },
    findById(id) { throw new Error('TODO: findById'); },
    search(term, options) { throw new Error('TODO: search'); },
    list(options) { throw new Error('TODO: list'); },
    remove(id) { throw new Error('TODO: remove'); },
  };
}
