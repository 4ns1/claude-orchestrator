import { spawn, ChildProcess } from 'child_process';
import { EventEmitter } from 'events';
import { logger } from '../logger.js';
import { parseOutput, scanLineForQuota } from '../core/outputParser.js';
import { recordRunningProcess, clearRunningProcess } from '../repositories/runRepository.js';
import { insertLog, pruneLogsForJob } from '../repositories/logRepository.js';
import { getSettings } from '../repositories/settingsRepository.js';
import type { Job, ParseResult } from '../types/index.js';

export interface ProcessResult {
  exitCode: number | null;
  parseResult: ParseResult;
  outputSummary: string;
}

export interface ProcessRunnerEvents {
  line: (jobId: string, runId: string, line: string) => void;
  done: (jobId: string, runId: string, result: ProcessResult) => void;
}

// In-memory map of currently running processes
const activeProcesses = new Map<string, ChildProcess>();

export class ProcessRunner extends EventEmitter {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  emit(event: string, ...args: any[]): boolean {
    return super.emit(event, ...args);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  on(event: string, listener: (...args: any[]) => void): this {
    return super.on(event, listener);
  }

  /**
   * Spawn a Claude Code job.
   * Resolves when the process exits.
   * Uses array-form spawn — no shell interpolation.
   */
  async run(job: Job, runId: string): Promise<ProcessResult> {
    const settings = getSettings();
    const executable = settings.claudeExecutable;

    const args = buildArgs(job);

    logger.info(
      { jobId: job.id, executable, args, cwd: job.projectPath },
      'Spawning Claude process'
    );

    // Build a clean env: inherit everything except vars that cause the
    // standalone CLI to misbehave when spawned from inside the Desktop App.
    const childEnv: NodeJS.ProcessEnv = { ...process.env };
    childEnv['CLAUDE_CODE_ENTRYPOINT'] = '';
    childEnv['CLAUDE_CODE_PROVIDER_MANAGED_BY_HOST'] = '';
    // Keep CLAUDE_CODE_OAUTH_TOKEN so authentication works.

    const child = spawn(executable, args, {
      cwd: job.projectPath,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: childEnv,
    });

    activeProcesses.set(job.id, child);
    recordRunningProcess({ jobId: job.id, runId, pid: child.pid!, startedAt: Date.now() });

    const outputLines: string[] = [];

    const handleLine = (line: string, source: 'stdout' | 'stderr') => {
      outputLines.push(line);
      this.emit('line', job.id, runId, line);
      insertLog({ jobId: job.id, runId, level: 'info', message: line, raw: line });
    };

    attachLineReader(child.stdout!, (line) => handleLine(line, 'stdout'));
    attachLineReader(child.stderr!, (line) => handleLine(line, 'stderr'));

    return new Promise<ProcessResult>((resolve) => {
      child.on('error', (err) => {
        logger.error({ jobId: job.id, err }, 'Process spawn error');
        insertLog({
          jobId: job.id,
          runId,
          level: 'error',
          message: `Spawn error: ${err.message}`,
        });
        activeProcesses.delete(job.id);
        clearRunningProcess(job.id);
        pruneLogsForJob(job.id, settings.logRetentionCount);

        resolve({
          exitCode: null,
          parseResult: {
            stopReason: 'process_error',
            resetAt: null,
            confidence: 'high',
            evidence: err.message,
          },
          outputSummary: `Spawn error: ${err.message}`,
        });
      });

      child.on('close', (code) => {
        activeProcesses.delete(job.id);
        clearRunningProcess(job.id);
        pruneLogsForJob(job.id, settings.logRetentionCount);

        const fullOutput = outputLines.join('\n');
        const parseResult = parseOutput(fullOutput, code);
        const outputSummary = fullOutput.slice(-2000); // last 2000 chars

        logger.info(
          { jobId: job.id, exitCode: code, stopReason: parseResult.stopReason },
          'Process exited'
        );

        insertLog({
          jobId: job.id,
          runId,
          level: parseResult.stopReason === 'process_error' ? 'error' : 'info',
          message: `Process exited (code ${code}): ${parseResult.stopReason}`,
        });

        resolve({ exitCode: code, parseResult, outputSummary });
      });
    });
  }

  /** Kill a running job's process */
  kill(jobId: string): boolean {
    const child = activeProcesses.get(jobId);
    if (!child) return false;
    child.kill('SIGTERM');
    // Force kill after 5s if still running
    setTimeout(() => {
      if (activeProcesses.has(jobId)) {
        child.kill('SIGKILL');
      }
    }, 5000);
    return true;
  }

  isRunning(jobId: string): boolean {
    return activeProcesses.has(jobId);
  }

  /** Kill all active processes (used on shutdown) */
  killAll(): void {
    for (const [jobId, child] of activeProcesses) {
      logger.info({ jobId }, 'Killing process on shutdown');
      child.kill('SIGTERM');
    }
    activeProcesses.clear();
  }
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function buildArgs(job: Job): string[] {
  const args: string[] = [];

  if (job.resumeMode === 'session_id' && job.sessionId) {
    args.push('--resume', job.sessionId);
  } else {
    args.push('--continue');
  }

  // -p enables non-interactive print mode; the prompt is a positional argument
  const prompt = job.followUpPrompt?.trim() || 'Please continue where you left off.';
  args.push('-p', prompt);

  // stream-json requires --verbose (Claude CLI v2.1.87+)
  args.push('--output-format', 'stream-json');
  args.push('--verbose');

  return args;
}

function attachLineReader(stream: NodeJS.ReadableStream, onLine: (line: string) => void): void {
  let buffer = '';
  stream.on('data', (chunk: Buffer | string) => {
    buffer += chunk.toString();
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      if (line.trim()) onLine(line);
    }
  });
  stream.on('end', () => {
    if (buffer.trim()) onLine(buffer);
  });
}

export const processRunner = new ProcessRunner();
