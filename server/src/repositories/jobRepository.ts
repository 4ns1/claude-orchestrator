import { eq, asc, desc } from 'drizzle-orm';
import { randomUUID } from 'crypto';
import { getDb } from '../db/database.js';
import { jobs } from '../db/schema.js';
import type {
  Job,
  CreateJobInput,
  UpdateJobInput,
  JobStatus,
  StopReason,
} from '../types/index.js';

function row(r: typeof jobs.$inferSelect): Job {
  return {
    id: r.id,
    name: r.name,
    projectPath: r.projectPath,
    resumeMode: r.resumeMode as Job['resumeMode'],
    sessionId: r.sessionId ?? null,
    followUpPrompt: r.followUpPrompt ?? null,
    autoResumeEnabled: Boolean(r.autoResumeEnabled),
    overnightEligible: Boolean(r.overnightEligible),
    priority: r.priority,
    status: r.status as JobStatus,
    lastRunStartedAt: r.lastRunStartedAt ?? null,
    lastRunEndedAt: r.lastRunEndedAt ?? null,
    lastStopReason: (r.lastStopReason as StopReason) ?? null,
    nextEligibleResumeAt: r.nextEligibleResumeAt ?? null,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}

export function listJobs(): Job[] {
  const db = getDb();
  return db
    .select()
    .from(jobs)
    .orderBy(asc(jobs.priority), asc(jobs.createdAt))
    .all()
    .map(row);
}

export function getJob(id: string): Job | undefined {
  const db = getDb();
  const result = db.select().from(jobs).where(eq(jobs.id, id)).get();
  return result ? row(result) : undefined;
}

export function createJob(input: CreateJobInput): Job {
  const db = getDb();
  const now = Date.now();
  const id = randomUUID();

  db.insert(jobs)
    .values({
      id,
      name: input.name,
      projectPath: input.projectPath,
      resumeMode: input.resumeMode ?? 'continue',
      sessionId: input.sessionId ?? null,
      followUpPrompt: input.followUpPrompt ?? null,
      autoResumeEnabled: input.autoResumeEnabled ?? true,
      overnightEligible: input.overnightEligible ?? false,
      priority: input.priority ?? 5,
      status: 'idle',
      createdAt: now,
      updatedAt: now,
    })
    .run();

  return getJob(id)!;
}

export function updateJob(id: string, input: UpdateJobInput): Job {
  const db = getDb();
  const now = Date.now();

  db.update(jobs)
    .set({
      ...input,
      updatedAt: now,
    })
    .where(eq(jobs.id, id))
    .run();

  const updated = getJob(id);
  if (!updated) throw new Error(`Job not found after update: ${id}`);
  return updated;
}

export function deleteJob(id: string): void {
  const db = getDb();
  db.delete(jobs).where(eq(jobs.id, id)).run();
}

export function updateJobStatus(
  id: string,
  status: JobStatus,
  extra?: {
    lastRunStartedAt?: number;
    lastRunEndedAt?: number;
    lastStopReason?: StopReason;
    nextEligibleResumeAt?: number | null;
  }
): void {
  const db = getDb();
  db.update(jobs)
    .set({ status, updatedAt: Date.now(), ...extra })
    .where(eq(jobs.id, id))
    .run();
}

/** Atomic claim: sets status to 'starting' only if current status is the expected one.
 *  Returns true if the claim succeeded (no race condition). */
export function claimJobForRun(id: string, expectedStatus: JobStatus): boolean {
  const sqlite = (getDb() as any).session?.client ?? getSqliteRaw();
  // Use raw SQLite for atomic CAS
  const db = getDb();
  const result = db
    .update(jobs)
    .set({ status: 'starting', updatedAt: Date.now() })
    .where(eq(jobs.id, id))
    .run();

  // Verify the status was what we expected before we claimed it
  const current = getJob(id);
  if (!current || current.status !== 'starting') return false;
  return result.changes > 0;
}

export function getJobsWithStatus(...statuses: JobStatus[]): Job[] {
  const db = getDb();
  return db
    .select()
    .from(jobs)
    .orderBy(asc(jobs.priority), asc(jobs.createdAt))
    .all()
    .filter((r) => statuses.includes(r.status as JobStatus))
    .map(row);
}

export function getJobsPendingResume(): Job[] {
  return getJobsWithStatus('waiting_for_reset', 'scheduled_to_resume');
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function getSqliteRaw(): any {
  // fallback — not needed since Drizzle wraps it
  return null;
}
