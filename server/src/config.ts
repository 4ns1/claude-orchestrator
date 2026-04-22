import path from 'path';
import os from 'os';
import type { AppSettings } from './types/index.js';

function env(key: string, fallback: string): string {
  return process.env[key] ?? fallback;
}

function envInt(key: string, fallback: number): number {
  const val = process.env[key];
  if (!val) return fallback;
  const n = parseInt(val, 10);
  return isNaN(n) ? fallback : n;
}

export const config = {
  port: envInt('PORT', 3333),
  host: '127.0.0.1',

  databasePath: env(
    'DATABASE_PATH',
    path.join(process.cwd(), 'data', 'orchestrator.db')
  ),

  logLevel: env('LOG_LEVEL', 'info') as
    | 'trace'
    | 'debug'
    | 'info'
    | 'warn'
    | 'error',

  // Path to the built client (served as static files in production).
  // When running via `npm start` (compiled), __dirname = server/dist/
  // When running via tsx (dev), __dirname = server/src/
  clientDistPath: path.join(process.cwd(), '..', 'client', 'dist'),

  // Lock file to prevent double-start
  lockFilePath: path.join(os.tmpdir(), 'claude-orchestrator.lock'),
} as const;

/** Default app settings — overridden by values stored in the DB settings table */
export const defaultSettings: AppSettings = {
  claudeExecutable: env('CLAUDE_EXECUTABLE', 'claude'),
  fallbackResetDelayMinutes: envInt('FALLBACK_RESET_DELAY_MINUTES', 65),
  activeWindowStart: envInt('ACTIVE_WINDOW_START', 8),
  activeWindowEnd: envInt('ACTIVE_WINDOW_END', 23),
  maxConcurrentJobs: 1,
  logRetentionCount: 2000,
};
