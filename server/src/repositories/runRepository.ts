import { eq, desc } from 'drizzle-orm';
import { randomUUID } from 'crypto';
import { getDb } from '../db/database.js';
import { jobRuns, runningProcesses } from '../db/schema.js';
import type { JobRun, RunStatus, StopReason, RunningProcess } from '../types/index.js';

function row(r: typeof jobRuns.$inferSelect): JobRun {
  return {
    id: r.id,
    jobId: r.jobId,
    startedAt: r.startedAt,
    endedAt: r.endedAt ?? null,
    exitCode: r.exitCode ?? null,
    stopReason: (r.stopReason as StopReason) ?? null,
    outputSummary: r.outputSummary ?? null,
    status: r.status as RunStatus,
  };
}

export function createRun(jobId: string): JobRun {
  const db = getDb();
  const id = randomUUID();
  const now = Date.now();

  db.insert(jobRuns).values({ id, jobId, startedAt: now, status: 'running' }).run();

  return getRunById(id)!;
}

export function getRunById(id: string): JobRun | undefined {
  const db = getDb();
  const result = db.select().from(jobRuns).where(eq(jobRuns.id, id)).get();
  return result ? row(result) : undefined;
}

export function getRunsForJob(jobId: string, limit = 20): JobRun[] {
  const db = getDb();
  return db
    .select()
    .from(jobRuns)
    .where(eq(jobRuns.jobId, jobId))
    .orderBy(desc(jobRuns.startedAt))
    .limit(limit)
    .all()
    .map(row);
}

export function completeRun(
  id: string,
  {
    exitCode,
    stopReason,
    outputSummary,
    status,
  }: {
    exitCode: number | null;
    stopReason: StopReason;
    outputSummary: string | null;
    status: RunStatus;
  }
): void {
  const db = getDb();
  db.update(jobRuns)
    .set({ endedAt: Date.now(), exitCode, stopReason, outputSummary, status })
    .where(eq(jobRuns.id, id))
    .run();
}

// ─── Running Processes (crash recovery) ──────────────────────────────────────

export function recordRunningProcess(proc: RunningProcess): void {
  const db = getDb();
  db.insert(runningProcesses)
    .values({
      jobId: proc.jobId,
      runId: proc.runId,
      pid: proc.pid,
      startedAt: proc.startedAt,
    })
    .onConflictDoUpdate({
      target: runningProcesses.jobId,
      set: { runId: proc.runId, pid: proc.pid, startedAt: proc.startedAt },
    })
    .run();
}

export function clearRunningProcess(jobId: string): void {
  const db = getDb();
  db.delete(runningProcesses).where(eq(runningProcesses.jobId, jobId)).run();
}

export function getAllRunningProcesses(): RunningProcess[] {
  const db = getDb();
  return db
    .select()
    .from(runningProcesses)
    .all()
    .map((r) => ({
      jobId: r.jobId,
      runId: r.runId,
      pid: r.pid,
      startedAt: r.startedAt,
    }));
}
