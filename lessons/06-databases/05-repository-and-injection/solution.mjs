export class EmailTakenError extends Error {
  constructor(email) {
    super(`Email already registered: ${email}`);
    this.name = 'EmailTakenError';
    this.code = 'EMAIL_TAKEN';
  }
}

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, Number.isFinite(n) ? Math.trunc(n) : lo));
const plain = (row) => (row ? { ...row } : undefined);
const escapeLike = (s) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

export function createUserRepo(db) {
  const insert = db.prepare('INSERT INTO users (email, name) VALUES (?, ?)');
  const byEmail = db.prepare('SELECT id, email, name FROM users WHERE email = ?');
  const byId = db.prepare('SELECT id, email, name FROM users WHERE id = ?');
  const searchStmt = db.prepare("SELECT id, email, name FROM users WHERE name LIKE ? ESCAPE '\\' OR email LIKE ? ESCAPE '\\' ORDER BY id LIMIT ?");
  const listStmt = db.prepare('SELECT id, email, name FROM users ORDER BY id LIMIT ? OFFSET ?');
  const del = db.prepare('DELETE FROM users WHERE id = ?');

  return {
    create({ email, name }) {
      try {
        const info = insert.run(email, name);
        return { id: Number(info.lastInsertRowid), email, name };
      } catch (err) {
        if (/UNIQUE constraint failed: users\.email/i.test(err.message)) throw new EmailTakenError(email);
        throw err;
      }
    },
    findByEmail: (email) => plain(byEmail.get(email)),
    findById: (id) => plain(byId.get(id)),
    search(term, { limit = 20 } = {}) {
      const pattern = `%${escapeLike(String(term))}%`;
      return searchStmt.all(pattern, pattern, clamp(limit, 1, 100)).map(plain);
    },
    list({ limit = 20, offset = 0 } = {}) {
      return listStmt.all(clamp(limit, 1, 100), clamp(offset, 0, Number.MAX_SAFE_INTEGER)).map(plain);
    },
    remove(id) {
      return del.run(id).changes > 0;
    },
  };
}
