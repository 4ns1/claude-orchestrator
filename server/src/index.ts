import fs from 'fs';
import { config } from './config.js';
import { logger } from './logger.js';
import { initDb, runMigrations, closeDb } from './db/database.js';
import { setResumeCallback, restoreScheduledResumes, cancelAll } from './services/schedulerService.js';
import { setStartJobFn } from './services/queueService.js';
import { startJobNow, recoverOrphanedJobs } from './services/jobService.js';
import { processRunner } from './services/processRunner.js';
import { startServer } from './api/server.js';
import { publishLogLine } from './api/routes/logs.js';

// ─── Lock File ────────────────────────────────────────────────────────────────

function acquireLock(): void {
  if (fs.existsSync(config.lockFilePath)) {
    const content = fs.readFileSync(config.lockFilePath, 'utf-8').trim();
    const existingPid = parseInt(content, 10);
    if (!isNaN(existingPid)) {
      try {
        process.kill(existingPid, 0);
        logger.error(
          { pid: existingPid, lockFile: config.lockFilePath },
          'Another instance is already running. Exiting.'
        );
        process.exit(1);
      } catch {
        // PID not alive — stale lock, proceed
        logger.warn({ lockFile: config.lockFilePath }, 'Removing stale lock file');
      }
    }
  }
  fs.writeFileSync(config.lockFilePath, String(process.pid), 'utf-8');
}

function releaseLock(): void {
  try {
    fs.unlinkSync(config.lockFilePath);
  } catch {
    // ignore
  }
}

// ─── Shutdown ─────────────────────────────────────────────────────────────────

function shutdown(signal: string): void {
  logger.info({ signal }, 'Shutting down');
  processRunner.killAll();
  cancelAll();
  closeDb();
  releaseLock();
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('uncaughtException', (err) => {
  logger.error({ err }, 'Uncaught exception');
  shutdown('uncaughtException');
});

// ─── Boot ─────────────────────────────────────────────────────────────────────

async function main(): Promise<void> {
  logger.info('Claude Orchestrator starting');

  acquireLock();

  // Initialize database
  initDb();
  runMigrations();

  // Wire up process runner → SSE log publisher
  processRunner.on('line', (jobId, _runId, line) => {
    publishLogLine(jobId, line);
  });

  // Wire up scheduler → job service
  setResumeCallback((jobId) => {
    logger.info({ jobId }, 'Auto-resume triggered by scheduler');
    startJobNow(jobId).catch((err) => {
      logger.error({ err, jobId }, 'Auto-resume failed');
    });
  });

  // Wire up queue → job service
  setStartJobFn((job) => startJobNow(job.id));

  // Recover any orphaned processes from a previous crash
  recoverOrphanedJobs();

  // Restore pending scheduled resumes from DB
  restoreScheduledResumes();

  // Start HTTP server
  await startServer();

  logger.info(
    { url: `http://localhost:${config.port}` },
    'Claude Orchestrator ready'
  );
}

main().catch((err) => {
  logger.error({ err }, 'Fatal startup error');
  process.exit(1);
});
