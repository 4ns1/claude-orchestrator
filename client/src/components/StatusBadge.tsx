import type { JobStatus } from '../types/index.js';

const STATUS_CONFIG: Record<
  JobStatus,
  { label: string; bg: string; color: string; dot: string }
> = {
  idle:                { label: 'Idle',             bg: '#1e1e1e', color: '#888',    dot: '#555' },
  queued:              { label: 'Queued',           bg: '#1a2035', color: '#5b8dee', dot: '#5b8dee' },
  starting:            { label: 'Starting',         bg: '#1a2a1a', color: '#6bcf6b', dot: '#6bcf6b' },
  running:             { label: 'Running',          bg: '#1a2a1a', color: '#4ade80', dot: '#4ade80' },
  waiting_for_reset:   { label: 'Waiting (quota)',  bg: '#2a2010', color: '#f59e0b', dot: '#f59e0b' },
  scheduled_to_resume: { label: 'Scheduled',        bg: '#1a1a2e', color: '#a78bfa', dot: '#a78bfa' },
  paused:              { label: 'Paused',           bg: '#1e1e1e', color: '#94a3b8', dot: '#94a3b8' },
  failed:              { label: 'Failed',           bg: '#2a1515', color: '#f87171', dot: '#f87171' },
  completed:           { label: 'Completed',        bg: '#0f1f1a', color: '#34d399', dot: '#34d399' },
};

interface Props {
  status: JobStatus;
  pulse?: boolean;
}

export function StatusBadge({ status, pulse }: Props) {
  const cfg = STATUS_CONFIG[status];
  const isAnimated = pulse && (status === 'running' || status === 'starting');

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        padding: '3px 10px',
        borderRadius: 20,
        fontSize: 12,
        fontWeight: 500,
        background: cfg.bg,
        color: cfg.color,
        border: `1px solid ${cfg.color}30`,
        whiteSpace: 'nowrap',
      }}
    >
      <span
        style={{
          width: 6,
          height: 6,
          borderRadius: '50%',
          background: cfg.dot,
          flexShrink: 0,
          animation: isAnimated ? 'pulse 1.5s ease-in-out infinite' : undefined,
        }}
      />
      {cfg.label}
    </span>
  );
}
