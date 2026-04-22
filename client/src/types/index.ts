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

export type RunStatus = 'running' | 'completed' | 'failed' | 'interrupted';
export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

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

export interface JobLog {
  id: string;
  jobId: string;
  runId: string | null;
  timestamp: number;
  level: LogLevel;
  message: string;
  raw: string | null;
}

export interface AppSettings {
  claudeExecutable: string;
  fallbackResetDelayMinutes: number;
  activeWindowStart: number;
  activeWindowEnd: number;
  maxConcurrentJobs: number;
  logRetentionCount: number;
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
