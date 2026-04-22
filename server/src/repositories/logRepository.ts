import { eq, desc, asc } from 'drizzle-orm';
import { randomUUID } from 'crypto';
import { getSqlite, getDb } from '../db/database.js';
import { jobLogs } from '../db/schema.js';
import type { JobLog, LogLevel } from '../types/index.js';

interface InsertLogInput {
  jobId: string;
  runId?: string | null;
  level?: LogLevel;
  message: string;
  raw?: string | null;
}

export function insertLog(input: InsertLogInput): void {
  const db = getDb();
  db.insert(jobLogs)
    .values({
      id: randomUUID(),
      jobId: input.jobId,
      runId: input.runId ?? null,
      timestamp: Date.now(),
      level: input.level ?? 'info',
      message: input.message,
      raw: input.raw ?? null,
    })
    .run();
}

export function getLogsForJob(
  jobId: string,
  opts: { limit?: number; runId?: string; after?: number } = {}
): JobLog[] {
  const db = getDb();
  let query = db
    .select()
    .from(jobLogs)
    .where(eq(jobLogs.jobId, jobId))
    .orderBy(asc(jobLogs.timestamp))
    .limit(opts.limit ?? 500);

  // Drizzle doesn't compose .where well for this pattern, use raw for filters
  const sqlite = getSqlite();
  let sql = `SELECT * FROM job_logs WHERE job_id = ?`;
  const params: (string | number)[] = [jobId];

  if (opts.runId) {
    sql += ` AND run_id = ?`;
    params.push(opts.runId);
  }
  if (opts.after !== undefined) {
    sql += ` AND timestamp > ?`;
    params.push(opts.after);
  }
  sql += ` ORDER BY timestamp ASC LIMIT ?`;
  params.push(opts.limit ?? 500);

  const rows = sqlite.prepare(sql).all(...params) as Array<{
    id: string;
    job_id: string;
    run_id: string | null;
    timestamp: number;
    level: string;
    message: string;
    raw: string | null;
  }>;

  return rows.map((r) => ({
    id: r.id,
    jobId: r.job_id,
    runId: r.run_id,
    timestamp: r.timestamp,
    level: r.level as LogLevel,
    message: r.message,
    raw: r.raw,
  }));
}

/** Prune old logs for a job, keeping only the most recent `retain` entries */
export function pruneLogsForJob(jobId: string, retain: number): void {
  const sqlite = getSqlite();
  sqlite
    .prepare(
      `DELETE FROM job_logs WHERE job_id = ? AND id NOT IN (
        SELECT id FROM job_logs WHERE job_id = ?
        ORDER BY timestamp DESC LIMIT ?
      )`
    )
    .run(jobId, jobId, retain);
}
