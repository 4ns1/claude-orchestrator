import { logger } from '../logger.js';
import {
  getJob,
  listJobs,
  createJob,
  updateJob,
  deleteJob,
  updateJobStatus,
  claimJobForRun,
  getJobsWithStatus,
} from '../repositories/jobRepository.js';
import { createRun, completeRun } from '../repositories/runRepository.js';
import { insertLog } from '../repositories/logRepository.js';
import { processRunner } from './processRunner.js';
import {
  scheduleResume,
  scheduleResumeWithFallback,
  cancelScheduled,
  isWithinActiveWindow,
} from './schedulerService.js';
import { tryDispatchNext } from './queueService.js';
import {
  nextStatusAfterRun,
  assertTransition,
  canStart,
  canStop,
  canPause,
} from '../core/stateMachine.js';
import type {
  Job,
  CreateJobInput,
  UpdateJobInput,
} from '../types/index.js';

// ─── CRUD ─────────────────────────────────────────────────────────────────────

export { listJobs, getJob, createJob, updateJob, deleteJob };

// ─── Control ─────────────────────────────────────────────────────────────────

/**
 * Start a job immediately (bypasses queue).
 * Used for: manual start, resume timer fired, queue dispatch.
 */
export async function startJobNow(jobId: string): Promise<void> {
  const job = getJob(jobId);
  if (!job) throw new Error(`Job not found: ${jobId}`);

  if (!canStart(job.status)) {
    throw new Error(`Cannot start job in status: ${job.status}`);
  }

  // Atomic CAS claim to prevent race conditions
  const claimed = claimJobForRun(jobId, job.status);
  if (!claimed) {
    logger.warn({ jobId }, 'Failed to claim job — may have been started by another call');
    return;
  }

  // Create a run record
  const run = createRun(jobId);

  updateJobStatus(jobId, 'running', { lastRunStartedAt: run.startedAt });
  insertLog({ jobId, runId: run.id, level: 'info', message: 'Job started' });

  try {
    const result = await processRunner.run(job, run.id);

    const stopReason = result.parseResult.stopReason;
    const nextStatus = nextStatusAfterRun(stopReason, job.autoResumeEnabled);
    const now = Date.now();

    completeRun(run.id, {
      exitCode: result.exitCode,
      stopReason,
      outputSummary: result.outputSummary,
      status:
        stopReason === 'process_error'
          ? 'failed'
          : stopReason === 'user_interrupted'
          ? 'interrupted'
          : 'completed',
    });

    updateJobStatus(jobId, nextStatus, {
      lastRunEndedAt: now,
      lastStopReason: stopReason,
      nextEligibleResumeAt:
        nextStatus === 'waiting_for_reset' ? result.parseResult.resetAt ?? undefined : null,
    });

    insertLog({
      jobId,
      runId: run.id,
      level: stopReason === 'process_error' ? 'error' : 'info',
      message: `Job stopped: ${stopReason} (confidence: ${result.parseResult.confidence})`,
    });

    // Schedule auto-resume for quota stops
    if (nextStatus === 'waiting_for_reset' && job.autoResumeEnabled) {
      const shouldResumeOvernight =
        job.overnightEligible || isWithinActiveWindow();

      if (!shouldResumeOvernight) {
        // Defer to next morning's active window start
        const tomorrowStart = getNextActiveWindowStart();
        scheduleResume(jobId, tomorrowStart);
        insertLog({
          jobId,
          level: 'info',
          message: `Auto-resume deferred to active window at ${new Date(tomorrowStart).toLocaleString()}`,
        });
      } else if (result.parseResult.resetAt) {
        // Add a 2-minute buffer after the reset time
        scheduleResume(jobId, result.parseResult.resetAt + 2 * 60 * 1000);
      } else {
        scheduleResumeWithFallback(jobId);
      }
    }

    // Dispatch next queued job
    tryDispatchNext();
  } catch (err) {
    logger.error({ err, jobId }, 'Unexpected error in job run');
    updateJobStatus(jobId, 'failed', { lastRunEndedAt: Date.now(), lastStopReason: 'process_error' });
    completeRun(run.id, {
      exitCode: null,
      stopReason: 'process_error',
      outputSummary: String(err),
      status: 'failed',
    });
    tryDispatchNext();
  }
}

export function stopJob(jobId: string): void {
  const job = getJob(jobId);
  if (!job) throw new Error(`Job not found: ${jobId}`);
  if (!canStop(job.status)) throw new Error(`Cannot stop job in status: ${job.status}`);

  const killed = processRunner.kill(jobId);
  if (!killed) throw new Error(`No running process found for job ${jobId}`);

  insertLog({ jobId, level: 'warn', message: 'Job stopped manually' });
}

export function pauseJob(jobId: string): void {
  const job = getJob(jobId);
  if (!job) throw new Error(`Job not found: ${jobId}`);
  if (!canPause(job.status)) throw new Error(`Cannot pause job in status: ${job.status}`);

  // Cancel any pending schedule
  cancelScheduled(jobId);

  // If actively running, kill the process
  if (job.status === 'running' || job.status === 'starting') {
    processRunner.kill(jobId);
  }

  updateJobStatus(jobId, 'paused', { nextEligibleResumeAt: null });
  insertLog({ jobId, level: 'info', message: 'Job paused' });
}

export function resumeJob(jobId: string): void {
  const job = getJob(jobId);
  if (!job) throw new Error(`Job not found: ${jobId}`);
  if (job.status !== 'paused') throw new Error(`Job is not paused (status: ${job.status})`);

  updateJobStatus(jobId, 'idle');
  insertLog({ jobId, level: 'info', message: 'Job resumed from pause' });
}

// ─── Crash Recovery ───────────────────────────────────────────────────────────

/**
 * On startup: check the running_processes table for stale entries.
 * If the PID is no longer alive, mark the job as failed/interrupted.
 */
export function recoverOrphanedJobs(): void {
  const { getAllRunningProcesses } = require('../repositories/runRepository.js');
  const orphans: ReturnType<typeof getAllRunningProcesses> =
    getAllRunningProcesses();

  for (const proc of orphans) {
    const alive = isPidAlive(proc.pid);
    if (!alive) {
      logger.warn({ jobId: proc.jobId, pid: proc.pid }, 'Recovering orphaned job');
      const { clearRunningProcess, completeRun } = require('../repositories/runRepository.js');
      clearRunningProcess(proc.jobId);
      completeRun(proc.runId, {
        exitCode: null,
        stopReason: 'unknown',
        outputSummary: 'Process not found on startup (orphan recovery)',
        status: 'interrupted',
      });
      updateJobStatus(proc.jobId, 'failed', {
        lastRunEndedAt: Date.now(),
        lastStopReason: 'unknown',
      });
      insertLog({
        jobId: proc.jobId,
        level: 'warn',
        message: `Orphan recovery: PID ${proc.pid} was not running on startup`,
      });
    }
  }
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function isPidAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function getNextActiveWindowStart(): number {
  const { getSettings } = require('../repositories/settingsRepository.js');
  const settings = getSettings();
  const now = new Date();
  const target = new Date(now);
  target.setHours(settings.activeWindowStart, 0, 0, 0);
  if (target.getTime() <= now.getTime()) {
    target.setDate(target.getDate() + 1);
  }
  return target.getTime();
}
