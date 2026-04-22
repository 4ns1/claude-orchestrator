import { describe, it, expect } from 'vitest';
import {
  canTransition,
  assertTransition,
  nextStatusAfterRun,
  isActiveStatus,
  canStart,
  canStop,
} from './stateMachine.js';

describe('canTransition', () => {
  it('allows valid transitions', () => {
    expect(canTransition('idle', 'starting')).toBe(true);
    expect(canTransition('running', 'waiting_for_reset')).toBe(true);
    expect(canTransition('waiting_for_reset', 'scheduled_to_resume')).toBe(true);
    expect(canTransition('scheduled_to_resume', 'starting')).toBe(true);
    expect(canTransition('failed', 'idle')).toBe(true);
  });

  it('rejects invalid transitions', () => {
    expect(canTransition('idle', 'running')).toBe(false);
    expect(canTransition('completed', 'running')).toBe(false);
    expect(canTransition('starting', 'idle')).toBe(false);
  });
});

describe('assertTransition', () => {
  it('throws on invalid transition', () => {
    expect(() => assertTransition('idle', 'running')).toThrow();
  });

  it('does not throw on valid transition', () => {
    expect(() => assertTransition('idle', 'starting')).not.toThrow();
  });
});

describe('nextStatusAfterRun', () => {
  it('returns waiting_for_reset on quota with auto-resume', () => {
    expect(nextStatusAfterRun('quota_limit', true)).toBe('waiting_for_reset');
  });

  it('returns idle on quota without auto-resume', () => {
    expect(nextStatusAfterRun('quota_limit', false)).toBe('idle');
  });

  it('returns completed on natural completion', () => {
    expect(nextStatusAfterRun('completed', true)).toBe('completed');
  });

  it('returns failed on process error', () => {
    expect(nextStatusAfterRun('process_error', true)).toBe('failed');
  });

  it('returns idle on user interrupt', () => {
    expect(nextStatusAfterRun('user_interrupted', true)).toBe('idle');
  });
});

describe('isActiveStatus', () => {
  it('returns true for running/starting', () => {
    expect(isActiveStatus('running')).toBe(true);
    expect(isActiveStatus('starting')).toBe(true);
  });
  it('returns false for other states', () => {
    expect(isActiveStatus('idle')).toBe(false);
    expect(isActiveStatus('completed')).toBe(false);
  });
});

describe('canStart', () => {
  it('allows start from idle/failed/completed/paused', () => {
    expect(canStart('idle')).toBe(true);
    expect(canStart('failed')).toBe(true);
    expect(canStart('completed')).toBe(true);
    expect(canStart('paused')).toBe(true);
  });

  it('disallows start from running', () => {
    expect(canStart('running')).toBe(false);
    expect(canStart('starting')).toBe(false);
  });
});
