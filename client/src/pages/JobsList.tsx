import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client.js';
import { StatusBadge } from '../components/StatusBadge.js';
import { JobForm } from '../components/JobForm.js';
import type { Job, CreateJobInput } from '../types/index.js';

export function JobsList() {
  const qc = useQueryClient();
  const [showCreate, setShowCreate] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { data: jobs = [], isLoading } = useQuery({
    queryKey: ['jobs'],
    queryFn: api.jobs.list,
    refetchInterval: 3000,
  });

  const createMutation = useMutation({
    mutationFn: (input: CreateJobInput) => api.jobs.create(input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['jobs'] });
      setShowCreate(false);
      setError(null);
    },
    onError: (err) => setError(String(err)),
  });

  const actionMutation = useMutation({
    mutationFn: ({ id, action }: { id: string; action: string }) => {
      const actions: Record<string, (id: string) => Promise<unknown>> = {
        start: api.jobs.start,
        queue: api.jobs.queue,
        stop: api.jobs.stop,
        pause: api.jobs.pause,
        resume: api.jobs.resume,
        delete: api.jobs.delete,
      };
      return actions[action](id);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['jobs'] }),
    onError: (err) => setError(String(err)),
  });

  if (isLoading) return <div style={{ padding: 40, color: '#555' }}>Loading…</div>;

  return (
    <div style={{ padding: '28px 32px', maxWidth: 1100 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <h1 style={{ margin: 0, fontSize: 22, fontWeight: 600 }}>Jobs</h1>
        <button
          onClick={() => setShowCreate(true)}
          style={{
            padding: '8px 18px',
            background: '#2563eb',
            border: 'none',
            borderRadius: 4,
            color: '#fff',
            cursor: 'pointer',
            fontSize: 13,
          }}
        >
          + New Job
        </button>
      </div>

      {error && (
        <div
          style={{
            background: '#2a1515',
            border: '1px solid #f87171',
            borderRadius: 4,
            padding: '10px 14px',
            color: '#f87171',
            marginBottom: 16,
            fontSize: 13,
          }}
        >
          {error}
          <button
            onClick={() => setError(null)}
            style={{ float: 'right', background: 'none', border: 'none', color: '#f87171', cursor: 'pointer' }}
          >
            ✕
          </button>
        </div>
      )}

      {showCreate && (
        <div
          style={{
            background: '#161616',
            border: '1px solid #2a2a2a',
            borderRadius: 8,
            padding: 24,
            marginBottom: 24,
          }}
        >
          <h2 style={{ margin: '0 0 20px', fontSize: 16 }}>New Job</h2>
          <JobForm
            onSubmit={(data) => createMutation.mutate(data as CreateJobInput)}
            onCancel={() => setShowCreate(false)}
            submitting={createMutation.isPending}
          />
        </div>
      )}

      {jobs.length === 0 && !showCreate && (
        <div
          style={{
            textAlign: 'center',
            padding: '60px 0',
            color: '#555',
            border: '1px dashed #222',
            borderRadius: 8,
          }}
        >
          No jobs yet. Create one to get started.
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {jobs.map((job) => (
          <JobRow
            key={job.id}
            job={job}
            onAction={(action) =>
              actionMutation.mutate({ id: job.id, action })
            }
          />
        ))}
      </div>
    </div>
  );
}

function JobRow({
  job,
  onAction,
}: {
  job: Job;
  onAction: (action: string) => void;
}) {
  const isRunning = job.status === 'running' || job.status === 'starting';

  return (
    <div
      style={{
        background: '#161616',
        border: '1px solid #222',
        borderRadius: 6,
        padding: '14px 18px',
        display: 'flex',
        alignItems: 'center',
        gap: 16,
      }}
    >
      {/* Priority pill */}
      <div
        style={{
          background: '#1e1e1e',
          color: '#555',
          fontSize: 11,
          padding: '2px 7px',
          borderRadius: 10,
          fontWeight: 600,
          flexShrink: 0,
        }}
      >
        P{job.priority}
      </div>

      {/* Name + path */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <Link
          to={`/jobs/${job.id}`}
          style={{
            color: '#e0e0e0',
            textDecoration: 'none',
            fontWeight: 500,
            fontSize: 14,
          }}
        >
          {job.name}
        </Link>
        <div
          style={{
            color: '#444',
            fontSize: 12,
            marginTop: 2,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {job.projectPath}
        </div>
      </div>

      {/* Meta */}
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexShrink: 0 }}>
        {job.nextEligibleResumeAt && job.status === 'scheduled_to_resume' && (
          <div style={{ fontSize: 11, color: '#a78bfa' }}>
            resumes {new Date(job.nextEligibleResumeAt).toLocaleTimeString()}
          </div>
        )}
        {job.lastStopReason === 'quota_limit' && (
          <div style={{ fontSize: 11, color: '#f59e0b' }}>quota</div>
        )}
        <StatusBadge status={job.status} pulse />
      </div>

      {/* Actions */}
      <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
        {canStart(job.status) && (
          <ActionBtn onClick={() => onAction('start')} color="#2563eb" title="Start now">
            ▶
          </ActionBtn>
        )}
        {isRunning && (
          <ActionBtn onClick={() => onAction('stop')} color="#ef4444" title="Stop">
            ■
          </ActionBtn>
        )}
        {canPause(job.status) && !isRunning && (
          <ActionBtn onClick={() => onAction('pause')} color="#f59e0b" title="Pause">
            ⏸
          </ActionBtn>
        )}
        {job.status === 'paused' && (
          <ActionBtn onClick={() => onAction('resume')} color="#22c55e" title="Resume from pause">
            ↺
          </ActionBtn>
        )}
        <ActionBtn onClick={() => onAction('delete')} color="#555" title="Delete">
          ✕
        </ActionBtn>
      </div>
    </div>
  );
}

function ActionBtn({
  onClick,
  color,
  title,
  children,
}: {
  onClick: () => void;
  color: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      title={title}
      style={{
        background: 'transparent',
        border: `1px solid ${color}40`,
        borderRadius: 4,
        color: color,
        cursor: 'pointer',
        padding: '4px 9px',
        fontSize: 13,
        lineHeight: 1,
      }}
    >
      {children}
    </button>
  );
}

function canStart(status: string): boolean {
  return ['idle', 'failed', 'completed', 'paused'].includes(status);
}

function canPause(status: string): boolean {
  return ['idle', 'queued', 'waiting_for_reset', 'scheduled_to_resume'].includes(status);
}
