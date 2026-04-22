import { describe, it, expect } from 'vitest';
import { parseOutput, scanLineForQuota } from './outputParser.js';

describe('parseOutput', () => {
  it('detects quota limit with clock reset time', () => {
    const output = "You've hit a usage limit. Your quota resets at 14:30 UTC.";
    const result = parseOutput(output, 1);
    expect(result.stopReason).toBe('quota_limit');
    expect(result.confidence).toBe('high');
    expect(result.resetAt).not.toBeNull();
  });

  it('detects quota limit with relative reset time', () => {
    const output = "Daily usage limit reached. Resets in 1h 25m.";
    const result = parseOutput(output, 1);
    expect(result.stopReason).toBe('quota_limit');
    expect(result.resetAt).not.toBeNull();
    // Should be roughly 85 minutes from now
    const in85Min = Date.now() + 85 * 60 * 1000;
    expect(result.resetAt!).toBeGreaterThan(Date.now());
    expect(result.resetAt!).toBeLessThanOrEqual(in85Min);
  });

  it('detects quota limit with no reset time (fallback expected)', () => {
    const output = "Too many requests. Rate limit exceeded.";
    const result = parseOutput(output, 1);
    expect(result.stopReason).toBe('quota_limit');
    expect(result.confidence).toBe('high');
    expect(result.resetAt).toBeNull(); // caller uses fallback
  });

  it('detects process error from exit code + no output', () => {
    const result = parseOutput('', 1);
    expect(result.stopReason).toBe('process_error');
    expect(result.confidence).toBe('high');
  });

  it('detects process error from command not found', () => {
    const result = parseOutput('command not found: claude', 127);
    expect(result.stopReason).toBe('process_error');
    expect(result.confidence).toBe('high');
  });

  it('classifies clean exit as completed', () => {
    const result = parseOutput('Task completed. All done.', 0);
    expect(result.stopReason).toBe('completed');
  });

  it('classifies exit 0 with output as low-confidence completed', () => {
    const result = parseOutput('Some work was done here.', 0);
    expect(result.stopReason).toBe('completed');
    expect(result.confidence).toBe('low');
  });

  it('returns unknown for exit 0 with no output', () => {
    const result = parseOutput('', 0);
    // No output, exit 0 — no strong signal
    expect(['completed', 'unknown']).toContain(result.stopReason);
  });

  it('handles upgrade URL as quota signal', () => {
    const output = "Visit claude.ai/upgrade to continue.";
    const result = parseOutput(output, 0);
    expect(result.stopReason).toBe('quota_limit');
  });
});

describe('scanLineForQuota', () => {
  it('detects quota phrases in individual lines', () => {
    expect(scanLineForQuota('usage limit reached')).toBe(true);
    expect(scanLineForQuota('rate limited')).toBe(true);
    expect(scanLineForQuota('quota exceeded')).toBe(true);
    expect(scanLineForQuota('just some normal output')).toBe(false);
  });
});
