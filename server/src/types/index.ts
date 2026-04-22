// ─── Job Types ───────────────────────────────────────────────────────────────

export type ResumeMode = 'continue' | 'session_id';

export type JobStatus =
  | 'idle'
  | 'queued'
  | 'starting'
  | 'running'
  | 'waiting_for_reset'
  | 'scheduled_to_resume'
  | 'paused'
  | 'failed'
  | 'completed';

export type StopReason =
  | 'completed'
  | 'quota_limit'
  | 'user_interrupted'
  | 'process_error'
  | 'unknown';

export interface Job {
  id: string;
  name: string;
  projectPath: string;
  resumeMode: ResumeMode;
  sessionId: string | null;
  followUpPrompt: string | null;
  autoResumeEnabled: boolean;
  overnightEligible: boolean;
  priority: number;
  status: JobStatus;
  lastRunStartedAt: number | null;
  lastRunEndedAt: number | null;
  lastStopReason: StopReason | null;
  nextEligibleResumeAt: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface CreateJobInput {
  name: string;
  projectPath: string;
  resumeMode?: ResumeMode;
  sessionId?: string | null;
  followUpPrompt?: string | null;
  autoResumeEnabled?: boolean;
  overnightEligible?: boolean;
  priority?: number;
}

export interface UpdateJobInput {
  name?: string;
  projectPath?: string;
  resumeMode?: ResumeMode;
  sessionId?: string | null;
  followUpPrompt?: string | null;
  autoResumeEnabled?: boolean;
  overnightEligible?: boolean;
  priority?: number;
}

// ─── Run Types ────────────────────────────────────────────────────────────────

export type RunStatus = 'running' | 'completed' | 'failed' | 'interrupted';

export interface JobRun {
  id: string;
  jobId: string;
  startedAt: number;
  endedAt: number | null;
  exitCode: number | null;
  stopReason: StopReason | null;
  outputSummary: string | null;
  status: RunStatus;
}

// ─── Log Types ────────────────────────────────────────────────────────────────

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface JobLog {
  id: string;
  jobId: string;
  runId: string | null;
  timestamp: number;
  level: LogLevel;
  message: string;
  raw: string | null;
}

// ─── Settings Types ───────────────────────────────────────────────────────────

export interface AppSettings {
  claudeExecutable: string;
  fallbackResetDelayMinutes: number;
  activeWindowStart: number;
  activeWindowEnd: number;
  maxConcurrentJobs: number;
  logRetentionCount: number;
}

// ─── Queue Types ──────────────────────────────────────────────────────────────

export interface QueueEntry {
  jobId: string;
  jobName: string;
  priority: number;
  status: JobStatus;
  nextEligibleResumeAt: number | null;
  autoResumeEnabled: boolean;
  overnightEligible: boolean;
}

// ─── Parser Types ─────────────────────────────────────────────────────────────

export interface ParseResult {
  stopReason: StopReason;
  /** Detected reset timestamp (ms), or null if not found */
  resetAt: number | null;
  /** Confidence level: 'high' means we matched a strong pattern */
  confidence: 'high' | 'low';
  /** Evidence snippet from the output */
  evidence: string | null;
}

// ─── Process Types ────────────────────────────────────────────────────────────

export interface RunningProcess {
  jobId: string;
  runId: string;
  pid: number;
  startedAt: number;
}
