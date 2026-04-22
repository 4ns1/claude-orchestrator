import { logger } from '../logger.js';
import { getJobsWithStatus, updateJobStatus } from '../repositories/jobRepository.js';
import { getSettings } from '../repositories/settingsRepository.js';
import { processRunner } from './processRunner.js';
import type { Job } from '../types/index.js';
import { isActiveStatus } from '../core/stateMachine.js';

type StartJobFn = (job: Job) => Promise<void>;

let startJob: StartJobFn | null = null;

export function setStartJobFn(fn: StartJobFn): void {
  startJob = fn;
}

/**
 * Attempt to dispatch the next queued job if there is capacity.
 * Called after a job finishes, after a resume fires, and periodically.
 */
export function tryDispatchNext(): void {
  if (!startJob) return;

  const settings = getSettings();
  const activeJobs = getJobsWithStatus('starting', 'running');

  if (activeJobs.length >= settings.maxConcurrentJobs) {
    logger.debug(
      { active: activeJobs.length, max: settings.maxConcurrentJobs },
      'Queue full, not dispatching'
    );
    return;
  }

  const queued = getJobsWithStatus('queued');
  if (queued.length === 0) return;

  // Sort: priority ASC (lower = higher priority), then createdAt ASC
  const next = queued.sort((a, b) => a.priority - b.priority || a.createdAt - b.createdAt)[0];

  logger.info({ jobId: next.id, name: next.name }, 'Dispatching queued job');
  startJob(next).catch((err) => {
    logger.error({ err, jobId: next.id }, 'Error dispatching queued job');
  });
}

/**
 * Add a job to the queue (transition idle/failed/completed → queued)
 */
export function enqueue(jobId: string): void {
  updateJobStatus(jobId, 'queued');
  tryDispatchNext();
}

/**
 * Get the current queue sorted by priority
 */
export function getQueue(): Job[] {
  return getJobsWithStatus('queued', 'starting', 'running').sort(
    (a, b) => a.priority - b.priority || a.createdAt - b.createdAt
  );
}
