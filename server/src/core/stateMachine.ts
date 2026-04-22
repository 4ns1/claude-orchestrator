import type { JobStatus, StopReason } from '../types/index.js';

// ─── Valid Transitions ────────────────────────────────────────────────────────

const TRANSITIONS: Record<JobStatus, JobStatus[]> = {
  idle: ['queued', 'starting', 'paused'],
  queued: ['starting', 'idle', 'paused'],
  starting: ['running', 'failed'],
  running: ['completed', 'waiting_for_reset', 'failed', 'paused'],
  waiting_for_reset: ['scheduled_to_resume', 'idle', 'paused'],
  scheduled_to_resume: ['starting', 'idle', 'paused'],
  paused: ['idle', 'queued'],
  failed: ['idle', 'queued'],
  completed: ['idle', 'queued'],
};

// ─── Guards ───────────────────────────────────────────────────────────────────

export function canTransition(from: JobStatus, to: JobStatus): boolean {
  return TRANSITIONS[from]?.includes(to) ?? false;
}

export function assertTransition(from: JobStatus, to: JobStatus): void {
  if (!canTransition(from, to)) {
    throw new Error(`Invalid job state transition: ${from} → ${to}`);
  }
}

// ─── Derived Transitions ──────────────────────────────────────────────────────

/** Determine next status after a job run completes based on the stop reason */
export function nextStatusAfterRun(
  stopReason: StopReason,
  autoResumeEnabled: boolean
): JobStatus {
  switch (stopReason) {
    case 'completed':
      return 'completed';
    case 'quota_limit':
      return autoResumeEnabled ? 'waiting_for_reset' : 'idle';
    case 'user_interrupted':
      return 'idle';
    case 'process_error':
      return 'failed';
    case 'unknown':
      return 'idle';
  }
}

/** Whether a job in this status is actively occupying a concurrency slot */
export function isActiveStatus(status: JobStatus): boolean {
  return status === 'starting' || status === 'running';
}

/** Whether a job can be manually started */
export function canStart(status: JobStatus): boolean {
  return (
    status === 'idle' ||
    status === 'queued' ||
    status === 'failed' ||
    status === 'completed' ||
    status === 'paused'
  );
}

/** Whether a job can be manually stopped */
export function canStop(status: JobStatus): boolean {
  return isActiveStatus(status);
}

/** Whether a job can be paused (halts scheduling without user action) */
export function canPause(status: JobStatus): boolean {
  return (
    status === 'idle' ||
    status === 'queued' ||
    status === 'running' ||
    status === 'waiting_for_reset' ||
    status === 'scheduled_to_resume'
  );
}
