export class MigrationError extends Error {
  constructor(version, migrationName, cause) {
    super(`Migration ${version} (${migrationName}) failed: ${cause.message}`, { cause });
    this.name = 'MigrationError';
    this.version = version;
    this.migrationName = migrationName;
  }
}

const fail = (code, message) => Object.assign(new Error(message), { code });

export function migrate(db, migrations) {
  migrations.forEach((m, i) => {
    if (m.version !== i + 1 || !Number.isInteger(m.version)) {
      throw fail('INVALID_MIGRATIONS', `expected version ${i + 1} at position ${i}, got ${m.version}`);
    }
  });
  const current = db.prepare('PRAGMA user_version').get().user_version;
  if (current > migrations.length) throw fail('DATABASE_NEWER', `database is at v${current}, code knows v${migrations.length}`);

  const applied = [];
  for (const m of migrations.slice(current)) {
    db.exec('BEGIN IMMEDIATE');
    try {
      db.exec(m.up);
      db.exec(`PRAGMA user_version = ${m.version}`);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw new MigrationError(m.version, m.name, err);
    }
    applied.push(m.version);
  }
  return applied;
}
