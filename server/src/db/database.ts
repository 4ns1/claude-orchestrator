import Database from 'better-sqlite3';
import type { Database as BetterSqlite3Database } from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import path from 'path';
import fs from 'fs';
import * as schema from './schema.js';
import { config } from '../config.js';
import { logger } from '../logger.js';

type DrizzleDb = ReturnType<typeof drizzle>;

let _db: DrizzleDb | null = null;
let _sqlite: BetterSqlite3Database | null = null;

export function getDb(): DrizzleDb {
  if (!_db) throw new Error('Database not initialized. Call initDb() first.');
  return _db;
}

export function getSqlite(): BetterSqlite3Database {
  if (!_sqlite) throw new Error('SQLite not initialized.');
  return _sqlite;
}

export function initDb(): void {
  const dbPath = config.databasePath;
  const dir = path.dirname(dbPath);

  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
    logger.info({ dir }, 'Created database directory');
  }

  _sqlite = new Database(dbPath);

  // Performance and integrity settings
  _sqlite.pragma('journal_mode = WAL');
  _sqlite.pragma('foreign_keys = ON');
  _sqlite.pragma('synchronous = NORMAL');

  _db = drizzle(_sqlite, { schema });

  logger.info({ path: dbPath }, 'Database initialized');
}

export function closeDb(): void {
  if (_sqlite) {
    _sqlite.close();
    _sqlite = null;
    _db = null;
    logger.info('Database closed');
  }
}

/** Run embedded schema migrations (idempotent CREATE TABLE IF NOT EXISTS) */
export function runMigrations(): void {
  const sqlite = getSqlite();

  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS jobs (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      project_path TEXT NOT NULL,
      resume_mode TEXT NOT NULL DEFAULT 'continue',
      session_id TEXT,
      follow_up_prompt TEXT,
      auto_resume_enabled INTEGER NOT NULL DEFAULT 1,
      overnight_eligible INTEGER NOT NULL DEFAULT 0,
      priority INTEGER NOT NULL DEFAULT 5,
      status TEXT NOT NULL DEFAULT 'idle',
      last_run_started_at INTEGER,
      last_run_ended_at INTEGER,
      last_stop_reason TEXT,
      next_eligible_resume_at INTEGER,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS job_runs (
      id TEXT PRIMARY KEY,
      job_id TEXT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
      started_at INTEGER NOT NULL,
      ended_at INTEGER,
      exit_code INTEGER,
      stop_reason TEXT,
      output_summary TEXT,
      status TEXT NOT NULL DEFAULT 'running'
    );

    CREATE INDEX IF NOT EXISTS job_runs_job_id_idx ON job_runs(job_id);

    CREATE TABLE IF NOT EXISTS job_logs (
      id TEXT PRIMARY KEY,
      job_id TEXT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
      run_id TEXT REFERENCES job_runs(id) ON DELETE SET NULL,
      timestamp INTEGER NOT NULL,
      level TEXT NOT NULL DEFAULT 'info',
      message TEXT NOT NULL,
      raw TEXT
    );

    CREATE INDEX IF NOT EXISTS job_logs_job_id_idx ON job_logs(job_id);
    CREATE INDEX IF NOT EXISTS job_logs_ts_idx ON job_logs(timestamp);

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS running_processes (
      job_id TEXT PRIMARY KEY REFERENCES jobs(id) ON DELETE CASCADE,
      run_id TEXT NOT NULL,
      pid INTEGER NOT NULL,
      started_at INTEGER NOT NULL
    );
  `);

  logger.info('Database migrations applied');
}
