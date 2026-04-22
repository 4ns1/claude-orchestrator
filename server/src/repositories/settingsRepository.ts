import { eq } from 'drizzle-orm';
import { getDb } from '../db/database.js';
import { settings } from '../db/schema.js';
import { defaultSettings } from '../config.js';
import type { AppSettings } from '../types/index.js';

const SETTINGS_KEYS: (keyof AppSettings)[] = [
  'claudeExecutable',
  'fallbackResetDelayMinutes',
  'activeWindowStart',
  'activeWindowEnd',
  'maxConcurrentJobs',
  'logRetentionCount',
];

export function getSettings(): AppSettings {
  const db = getDb();
  const rows = db.select().from(settings).all();
  const stored = Object.fromEntries(rows.map((r) => [r.key, r.value]));

  return {
    claudeExecutable:
      stored['claudeExecutable'] ?? defaultSettings.claudeExecutable,
    fallbackResetDelayMinutes: stored['fallbackResetDelayMinutes']
      ? parseInt(stored['fallbackResetDelayMinutes'], 10)
      : defaultSettings.fallbackResetDelayMinutes,
    activeWindowStart: stored['activeWindowStart']
      ? parseInt(stored['activeWindowStart'], 10)
      : defaultSettings.activeWindowStart,
    activeWindowEnd: stored['activeWindowEnd']
      ? parseInt(stored['activeWindowEnd'], 10)
      : defaultSettings.activeWindowEnd,
    maxConcurrentJobs: stored['maxConcurrentJobs']
      ? parseInt(stored['maxConcurrentJobs'], 10)
      : defaultSettings.maxConcurrentJobs,
    logRetentionCount: stored['logRetentionCount']
      ? parseInt(stored['logRetentionCount'], 10)
      : defaultSettings.logRetentionCount,
  };
}

export function saveSettings(partial: Partial<AppSettings>): AppSettings {
  const db = getDb();
  const now = Date.now();

  for (const key of SETTINGS_KEYS) {
    if (key in partial) {
      const value = String(partial[key]);
      db.insert(settings)
        .values({ key, value, updatedAt: now })
        .onConflictDoUpdate({ target: settings.key, set: { value, updatedAt: now } })
        .run();
    }
  }

  return getSettings();
}
