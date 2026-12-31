export class MigrationError extends Error {
  constructor(version, migrationName, cause) {
    super(`Migration ${version} (${migrationName}) failed: ${cause.message}`, { cause });
    this.name = 'MigrationError';
    this.version = version;
    this.migrationName = migrationName;
  }
}

export function migrate(db, migrations) {
  throw new Error('TODO: implement migrate');
}
