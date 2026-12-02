'use strict';

const { createHash } = require('node:crypto');
const { readdir, readFile } = require('node:fs/promises');
const path = require('node:path');
const { env } = require('../config/env');
const { closePool, execute, p, query, withTransaction } = require('../db/database');
const { flushLoggers, logger } = require('../logging/logger');

const MIGRATION_FILE = /^\d{3,}_[a-z0-9_]+\.sql$/i;
const BATCH_SEPARATOR = /^\s*GO\s*$/gim;
const MIGRATION_AUTHOR = 'migration-runner';

const SQL = {
  ensureTable: `
    IF OBJECT_ID(N'dbo.SchemaMigrations', N'U') IS NULL
    CREATE TABLE dbo.SchemaMigrations (
      MigrationName NVARCHAR(200) NOT NULL CONSTRAINT PK_SchemaMigrations PRIMARY KEY,
      Checksum      CHAR(64) NOT NULL,
      AppliedAt     DATETIME2(3) NOT NULL CONSTRAINT DF_SchemaMigrations_AppliedAt DEFAULT (SYSUTCDATETIME()),
      AppliedBy     NVARCHAR(100) NOT NULL
    )`,
  applied: `SELECT MigrationName AS name, Checksum AS checksum FROM dbo.SchemaMigrations`,
  record: `INSERT INTO dbo.SchemaMigrations (MigrationName, Checksum, AppliedBy) VALUES (@name, @checksum, @appliedBy)`,
};

const checksumOf = (content) => createHash('sha256').update(content).digest('hex');

const run = async () => {
  const directory = path.resolve(env.MIGRATIONS_DIR);
  const files = (await readdir(directory)).filter((file) => MIGRATION_FILE.test(file)).sort();
  if (files.length === 0) {
    throw new Error(`No migration files found in ${directory}`);
  }

  await execute(SQL.ensureTable);
  const applied = new Map((await query(SQL.applied)).map((row) => [row.name, row.checksum]));

  for (const file of files) {
    const content = await readFile(path.join(directory, file), 'utf8');
    const checksum = checksumOf(content);
    const previous = applied.get(file);

    if (previous) {
      if (previous !== checksum) {
        // Editing an applied migration means environments silently diverge. Add a new migration instead.
        throw new Error(`Migration ${file} was modified after it was applied. Create a new migration instead.`);
      }
      logger.info('migration.skipped', { file });
      continue;
    }

    const batches = content
      .split(BATCH_SEPARATOR)
      .map((batch) => batch.trim())
      .filter(Boolean);
    await withTransaction(async (tx) => {
      for (const batch of batches) {
        await execute(batch, {}, tx);
      }
      await execute(SQL.record, { name: p.text(file, 200), checksum: p.char(checksum, 64), appliedBy: p.text(MIGRATION_AUTHOR, 100) }, tx);
    });
    logger.info('migration.applied', { file, batches: batches.length });
  }
};

run()
  .then(() => logger.info('migration.completed'))
  .catch((error) => {
    logger.error('migration.failed', { error });
    process.exitCode = 1;
  })
  .finally(async () => {
    await closePool();
    await flushLoggers();
  });
