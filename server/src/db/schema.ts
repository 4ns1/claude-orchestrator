import { sqliteTable, text, integer, index } from 'drizzle-orm/sqlite-core';

// ─── Jobs ─────────────────────────────────────────────────────────────────────

export const jobs = sqliteTable('jobs', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  projectPath: text('project_path').notNull(),
  resumeMode: text('resume_mode', { enum: ['continue', 'session_id'] })
    .notNull()
    .default('continue'),
  sessionId: text('session_id'),
  followUpPrompt: text('follow_up_prompt'),
  autoResumeEnabled: integer('auto_resume_enabled', { mode: 'boolean' })
    .notNull()
    .default(true),
  overnightEligible: integer('overnight_eligible', { mode: 'boolean' })
    .notNull()
    .default(false),
  priority: integer('priority').notNull().default(5),
  status: text('status', {
    enum: [
      'idle',
      'queued',
      'starting',
      'running',
      'waiting_for_reset',
      'scheduled_to_resume',
      'paused',
      'failed',
      'completed',
    ],
  })
    .notNull()
    .default('idle'),
  lastRunStartedAt: integer('last_run_started_at'),
  lastRunEndedAt: integer('last_run_ended_at'),
  lastStopReason: text('last_stop_reason', {
    enum: ['completed', 'quota_limit', 'user_interrupted', 'process_error', 'unknown'],
  }),
  nextEligibleResumeAt: integer('next_eligible_resume_at'),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
});

// ─── Job Runs ─────────────────────────────────────────────────────────────────

export const jobRuns = sqliteTable(
  'job_runs',
  {
    id: text('id').primaryKey(),
    jobId: text('job_id')
      .notNull()
      .references(() => jobs.id, { onDelete: 'cascade' }),
    startedAt: integer('started_at').notNull(),
    endedAt: integer('ended_at'),
    exitCode: integer('exit_code'),
    stopReason: text('stop_reason', {
      enum: ['completed', 'quota_limit', 'user_interrupted', 'process_error', 'unknown'],
    }),
    outputSummary: text('output_summary'),
    status: text('status', {
      enum: ['running', 'completed', 'failed', 'interrupted'],
    })
      .notNull()
      .default('running'),
  },
  (t) => ({ jobIdIdx: index('job_runs_job_id_idx').on(t.jobId) })
);

// ─── Job Logs ─────────────────────────────────────────────────────────────────

export const jobLogs = sqliteTable(
  'job_logs',
  {
    id: text('id').primaryKey(),
    jobId: text('job_id')
      .notNull()
      .references(() => jobs.id, { onDelete: 'cascade' }),
    runId: text('run_id').references(() => jobRuns.id, { onDelete: 'set null' }),
    timestamp: integer('timestamp').notNull(),
    level: text('level', { enum: ['debug', 'info', 'warn', 'error'] })
      .notNull()
      .default('info'),
    message: text('message').notNull(),
    raw: text('raw'),
  },
  (t) => ({
    jobIdIdx: index('job_logs_job_id_idx').on(t.jobId),
    tsIdx: index('job_logs_ts_idx').on(t.timestamp),
  })
);

// ─── Settings ─────────────────────────────────────────────────────────────────

export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedAt: integer('updated_at').notNull(),
});

// ─── Running Processes (crash recovery) ──────────────────────────────────────

export const runningProcesses = sqliteTable('running_processes', {
  jobId: text('job_id')
    .primaryKey()
    .references(() => jobs.id, { onDelete: 'cascade' }),
  runId: text('run_id').notNull(),
  pid: integer('pid').notNull(),
  startedAt: integer('started_at').notNull(),
});
