import { logger } from '../logger.js';
import { getJobsPendingResume, updateJobStatus } from '../repositories/jobRepository.js';
import { getSettings } from '../repositories/settingsRepository.js';

type ResumeCallback = (jobId: string) => void;

// Active timers: jobId → NodeJS.Timeout
const timers = new Map<string, NodeJS.Timeout>();

let onResume: ResumeCallback | null = null;

export function setResumeCallback(cb: ResumeCallback): void {
  onResume = cb;
}

/**
 * Schedule a job to resume at a specific timestamp.
 * Cancels any existing timer for this job first.
 */
export function scheduleResume(jobId: string, resumeAt: number): void {
  cancelScheduled(jobId);

  const delay = Math.max(0, resumeAt - Date.now());
  const delayMinutes = Math.round(delay / 60000);

  logger.info({ jobId, resumeAt, delayMinutes }, 'Scheduling resume');

  updateJobStatus(jobId, 'scheduled_to_resume', { nextEligibleResumeAt: resumeAt });

  const timer = setTimeout(() => {
    timers.delete(jobId);
    logger.info({ jobId }, 'Resume timer fired');
    onResume?.(jobId);
  }, delay);

  // Prevent timer from blocking process exit
  timer.unref();
  timers.set(jobId, timer);
}

/**
 * Schedule a job using the fallback delay (when no reset time is known).
 */
export function scheduleResumeWithFallback(jobId: string): void {
  const settings = getSettings();
  const resumeAt = Date.now() + settings.fallbackResetDelayMinutes * 60 * 1000;
  scheduleResume(jobId, resumeAt);
}

/** Cancel a pending resume timer */
export function cancelScheduled(jobId: string): void {
  const timer = timers.get(jobId);
  if (timer) {
    clearTimeout(timer);
    timers.delete(jobId);
    logger.debug({ jobId }, 'Resume timer cancelled');
  }
}

/**
 * On app startup: restore scheduled resumes from the DB.
 * Jobs that should have resumed while the app was down are fired immediately.
 */
export function restoreScheduledResumes(): void {
  const pending = getJobsPendingResume();

  if (pending.length === 0) {
    logger.info('No pending resumes to restore');
    return;
  }

  logger.info({ count: pending.length }, 'Restoring pending resume schedules');

  for (const job of pending) {
    if (!job.nextEligibleResumeAt) {
      // No time stored — use fallback
      scheduleResumeWithFallback(job.id);
      continue;
    }

    if (job.nextEligibleResumeAt <= Date.now()) {
      // Should have fired already — fire immediately (small delay so app is ready)
      scheduleResume(job.id, Date.now() + 2000);
    } else {
      scheduleResume(job.id, job.nextEligibleResumeAt);
    }
  }
}

export function isScheduled(jobId: string): boolean {
  return timers.has(jobId);
}

export function cancelAll(): void {
  for (const [jobId, timer] of timers) {
    clearTimeout(timer);
    logger.debug({ jobId }, 'Cancelled timer on shutdown');
  }
  timers.clear();
}

/** Whether current time falls within the configured active window */
export function isWithinActiveWindow(): boolean {
  const settings = getSettings();
  const hour = new Date().getHours();
  return hour >= settings.activeWindowStart && hour < settings.activeWindowEnd;
}
