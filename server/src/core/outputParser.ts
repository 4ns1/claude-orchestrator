import type { ParseResult, StopReason } from '../types/index.js';

// ─── Pattern Library ──────────────────────────────────────────────────────────
// Layered from most-specific (high confidence) to least-specific (fallback).
// All patterns are case-insensitive.

/** Matches "resets at HH:MM" or "resets at HH:MM UTC" */
const RESET_TIME_CLOCK = /resets?\s+at\s+(\d{1,2}:\d{2})(?:\s*(UTC|GMT|[A-Z]{2,5}))?/i;

/** Matches "resets in Xh Ym" or "resets in 2 hours 30 minutes" */
const RESET_TIME_RELATIVE =
  /resets?\s+in\s+(?:(\d+)\s*h(?:ours?)?)?\s*(?:(\d+)\s*m(?:in(?:utes?)?)?)?/i;

/** Matches "resets in X minutes" (short form) */
const RESET_TIME_MINUTES = /resets?\s+in\s+(\d+)\s*minutes?/i;

/** High-confidence quota/limit indicators */
const QUOTA_PATTERNS: RegExp[] = [
  /usage\s+limit\s+reached/i,
  /daily\s+(usage\s+)?limit/i,
  /quota\s+(exceeded|reached|limit)/i,
  /you(?:'ve|\s+have)\s+(hit|reached|exceeded)\s+(a\s+)?(usage|rate|daily)\s+limit/i,
  /claude\.ai\/upgrade/i,
  /too\s+many\s+requests/i,
  /rate\s+limit(?:ed)?/i,
];

/** Process-level error indicators (not quota — actual failures) */
const PROCESS_ERROR_PATTERNS: RegExp[] = [
  /command\s+not\s+found/i,
  /permission\s+denied/i,
  /enoent/i,
  /spawn\s+error/i,
  /authentication\s+failed/i,
  /invalid\s+api\s+key/i,
];

/** Normal completion indicators */
const COMPLETION_PATTERNS: RegExp[] = [
  /task\s+(completed?|done|finished)/i,
  /all\s+(done|tasks?\s+completed?)/i,
];

// ─── Time Parsing Helpers ─────────────────────────────────────────────────────

function parseClockTime(timeStr: string, tzHint: string | undefined): number | null {
  const now = new Date();
  const [hoursStr, minutesStr] = timeStr.split(':');
  const hours = parseInt(hoursStr, 10);
  const minutes = parseInt(minutesStr, 10);

  if (isNaN(hours) || isNaN(minutes)) return null;

  // Build a target Date for today at the given time
  const target = new Date(now);
  target.setSeconds(0, 0);

  // Treat as UTC if timezone hint is UTC/GMT
  if (tzHint && /^UTC|GMT$/i.test(tzHint)) {
    target.setUTCHours(hours, minutes, 0, 0);
  } else {
    target.setHours(hours, minutes, 0, 0);
  }

  // If the time has already passed today, assume it resets tomorrow
  if (target.getTime() <= now.getTime()) {
    target.setDate(target.getDate() + 1);
  }

  return target.getTime();
}

function parseRelativeTime(
  hoursStr: string | undefined,
  minutesStr: string | undefined
): number | null {
  const h = hoursStr ? parseInt(hoursStr, 10) : 0;
  const m = minutesStr ? parseInt(minutesStr, 10) : 0;

  if (isNaN(h) && isNaN(m)) return null;
  if (h === 0 && m === 0) return null;

  return Date.now() + (h * 60 + m) * 60 * 1000;
}

// ─── Main Parser ──────────────────────────────────────────────────────────────

/**
 * Parse stream-json NDJSON lines emitted by `claude --output-format stream-json`.
 * Returns a plain-text summary of events for the text-based parser to work with.
 */
function extractTextFromStreamJson(output: string): { text: string; authFailed: boolean; quotaHit: boolean } {
  let text = '';
  let authFailed = false;
  let quotaHit = false;

  for (const line of output.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('{')) {
      text += line + '\n';
      continue;
    }
    try {
      const event = JSON.parse(trimmed) as Record<string, unknown>;

      // Auth failure
      if (event['error'] === 'authentication_failed') authFailed = true;

      // Result event: contains the final outcome
      if (event['type'] === 'result') {
        const result = event['result'];
        if (typeof result === 'string') text += result + '\n';
        if (event['subtype'] === 'error_during_execution') quotaHit = scanLineForQuota(String(result ?? ''));
      }

      // Assistant message content
      if (event['type'] === 'assistant') {
        const msg = event['message'] as Record<string, unknown> | undefined;
        const content = msg?.['content'];
        if (Array.isArray(content)) {
          for (const block of content) {
            const b = block as Record<string, unknown>;
            if (b['type'] === 'text' && typeof b['text'] === 'string') {
              text += b['text'] + '\n';
              if (scanLineForQuota(b['text'])) quotaHit = true;
            }
          }
        }
      }
    } catch {
      text += line + '\n';
    }
  }

  return { text, authFailed, quotaHit };
}

function tryParseResetTime(text: string): number | null {
  const clockMatch = RESET_TIME_CLOCK.exec(text);
  if (clockMatch) return parseClockTime(clockMatch[1], clockMatch[2]);
  const relMatch = RESET_TIME_RELATIVE.exec(text);
  if (relMatch) return parseRelativeTime(relMatch[1], relMatch[2]);
  const minMatch = RESET_TIME_MINUTES.exec(text);
  if (minMatch) {
    const mins = parseInt(minMatch[1], 10);
    if (!isNaN(mins) && mins > 0) return Date.now() + mins * 60 * 1000;
  }
  return null;
}

/**
 * Parse accumulated Claude CLI output to classify the stop reason and
 * extract a reset timestamp if present.
 *
 * Designed to be defensive: never throws, always returns a result.
 */
export function parseOutput(
  output: string,
  exitCode: number | null
): ParseResult {
  if (!output && exitCode !== 0 && exitCode !== null) {
    return {
      stopReason: 'process_error',
      resetAt: null,
      confidence: 'high',
      evidence: `Exit code ${exitCode} with no output`,
    };
  }

  // Parse stream-json events if present
  const { text: extractedText, authFailed, quotaHit } = extractTextFromStreamJson(output);
  const textToParse = extractedText || output;

  if (authFailed) {
    return {
      stopReason: 'process_error',
      resetAt: null,
      confidence: 'high',
      evidence: 'Not logged in — run: /Users/ansi/.npm-global/bin/claude /login',
    };
  }

  if (quotaHit) {
    const resetAt = tryParseResetTime(textToParse);
    return { stopReason: 'quota_limit', resetAt, confidence: 'high', evidence: 'quota detected in stream-json output' };
  }

  // Check process-level errors first
  for (const pattern of PROCESS_ERROR_PATTERNS) {
    const match = pattern.exec(textToParse);
    if (match) {
      return {
        stopReason: 'process_error',
        resetAt: null,
        confidence: 'high',
        evidence: match[0],
      };
    }
  }

  // Check quota patterns
  let isQuota = false;
  let quotaEvidence: string | null = null;

  for (const pattern of QUOTA_PATTERNS) {
    const match = pattern.exec(textToParse);
    if (match) {
      isQuota = true;
      quotaEvidence = match[0];
      break;
    }
  }

  if (isQuota) {
    return {
      stopReason: 'quota_limit',
      resetAt: tryParseResetTime(textToParse),
      confidence: 'high',
      evidence: quotaEvidence,
    };
  }

  // Check completion patterns
  for (const pattern of COMPLETION_PATTERNS) {
    const match = pattern.exec(textToParse);
    if (match) {
      return {
        stopReason: 'completed',
        resetAt: null,
        confidence: 'high',
        evidence: match[0],
      };
    }
  }

  // Exit code 0 with some output = likely completed
  if (exitCode === 0 && textToParse.length > 0) {
    return {
      stopReason: 'completed',
      resetAt: null,
      confidence: 'low',
      evidence: 'Exit code 0',
    };
  }

  // Non-zero exit, not a known error pattern
  if (exitCode !== null && exitCode !== 0) {
    return {
      stopReason: 'process_error',
      resetAt: null,
      confidence: 'low',
      evidence: `Exit code ${exitCode}`,
    };
  }

  return {
    stopReason: 'unknown',
    resetAt: null,
    confidence: 'low',
    evidence: null,
  };
}

/**
 * Incrementally scan a line of streaming output for early quota signals.
 * Useful for detecting quota limits without waiting for process exit.
 */
export function scanLineForQuota(line: string): boolean {
  return QUOTA_PATTERNS.some((p) => p.test(line));
}
