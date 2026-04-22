import { useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client.js';
import { StatusBadge } from '../components/StatusBadge.js';
import { LogViewer } from '../components/LogViewer.js';
import { JobForm } from '../components/JobForm.js';
import type { UpdateJobInput } from '../types/index.js';

export function JobDetail() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'logs' | 'runs' | 'edit'>('logs');

  const { data: job, isLoading } = useQuery({
    queryKey: ['job', id],
    queryFn: () => api.jobs.get(id!),
    refetchInterval: 3000,
    enabled: !!id,
  });

  const { data: runs = [] } = useQuery({
    queryKey: ['runs', id],
    queryFn: () => api.runs.list(id!),
    refetchInterval: 5000,
    enabled: !!id,
  });

  const updateMutation = useMutation({
    mutationFn: (input: UpdateJobInput) => api.jobs.update(id!, input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['job', id] });
      qc.invalidateQueries({ queryKey: ['jobs'] });
      setActiveTab('logs');
      setError(null);
    },
    onError: (err) => setError(String(err)),
  });

  const actionMutation = useMutation({
    mutationFn: (action: string) => {
      const actions: Record<string, () => Promise<unknown>> = {
        start: () => api.jobs.start(id!),
        stop: () => api.jobs.stop(id!),
        pause: () => api.jobs.pause(id!),
        resume: () => api.jobs.resume(id!),
        queue: () => api.jobs.queue(id!),
      };
      return actions[action]();
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['job', id] }),
    onError: (err) => setError(String(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: () => api.jobs.delete(id!),
    onSuccess: () => navigate('/'),
  });

  if (isLoading) return <div style={{ padding: 40, color: '#555' }}>Loading…</div>;
  if (!job) return <div style={{ padding: 40, color: '#f87171' }}>Job not found.</div>;

  const isRunning = job.status === 'running' || job.status === 'starting';

  return (
    <div style={{ padding: '28px 32px', maxWidth: 1000 }}>
      {/* Header */}
      <div style={{ marginBottom: 6 }}>
        <Link to="/" style={{ color: '#555', fontSize: 12, textDecoration: 'none' }}>
          ← Jobs
        </Link>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 24 }}>
        <div>
          <h1 style={{ margin: '0 0 6px', fontSize: 22, fontWeight: 600 }}>{job.name}</h1>
          <div style={{ color: '#444', fontSize: 12, fontFamily: 'monospace' }}>{job.projectPath}</div>
        </div>
        <StatusBadge status={job.status} pulse />
      </div>

      {error && (
        <div style={{ background: '#2a1515', border: '1px solid #f87171', borderRadius: 4, padding: '10px 14px', color: '#f87171', marginBottom: 16, fontSize: 13 }}>
          {error}
          <button onClick={() => setError(null)} style={{ float: 'right', background: 'none', border: 'none', color: '#f87171', cursor: 'pointer' }}>✕</button>
        </div>
      )}

      {/* Meta cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 10, marginBottom: 24 }}>
        <MetaCard label="Resume Mode" value={job.resumeMode === 'continue' ? '--continue' : `--resume ${job.sessionId ?? '?'}`} />
        <MetaCard label="Priority" value={`P${job.priority}`} />
        <MetaCard label="Auto-Resume" value={job.autoResumeEnabled ? 'Enabled' : 'Disabled'} />
        <MetaCard label="Overnight" value={job.overnightEligible ? 'Yes' : 'No'} />
        {job.lastStopReason && <MetaCard label="Last Stop" value={job.lastStopReason} warn={job.lastStopReason === 'quota_limit' || job.lastStopReason === 'process_error'} />}
        {job.lastRunEndedAt && <MetaCard label="Last Run" value={new Date(job.lastRunEndedAt).toLocaleString()} />}
        {job.nextEligibleResumeAt && <MetaCard label="Resumes At" value={new Date(job.nextEligibleResumeAt).toLocaleString()} highlight />}
      </div>

      {/* Control buttons */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 24, flexWrap: 'wrap' }}>
        {['idle', 'failed', 'completed', 'paused'].includes(job.status) && (
          <ControlBtn onClick={() => actionMutation.mutate('start')} color="#2563eb">Start Now</ControlBtn>
        )}
        {['idle', 'failed', 'completed'].includes(job.status) && (
          <ControlBtn onClick={() => actionMutation.mutate('queue')} color="#5b8dee">Add to Queue</ControlBtn>
        )}
        {isRunning && (
          <ControlBtn onClick={() => actionMutation.mutate('stop')} color="#ef4444">Stop</ControlBtn>
        )}
        {['idle', 'queued', 'waiting_for_reset', 'scheduled_to_resume'].includes(job.status) && (
          <ControlBtn onClick={() => actionMutation.mutate('pause')} color="#f59e0b">Pause</ControlBtn>
        )}
        {job.status === 'paused' && (
          <ControlBtn onClick={() => actionMutation.mutate('resume')} color="#22c55e">Resume from Pause</ControlBtn>
        )}
        <ControlBtn onClick={() => deleteMutation.mutate()} color="#555">Delete Job</ControlBtn>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: 0, borderBottom: '1px solid #222', marginBottom: 16 }}>
        {(['logs', 'runs', 'edit'] as const).map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            style={{
              background: 'none',
              border: 'none',
              borderBottom: activeTab === tab ? '2px solid #2563eb' : '2px solid transparent',
              color: activeTab === tab ? '#e0e0e0' : '#555',
              cursor: 'pointer',
              padding: '8px 16px',
              fontSize: 13,
              fontWeight: activeTab === tab ? 600 : 400,
              textTransform: 'capitalize',
            }}
          >
            {tab}
          </button>
        ))}
      </div>

      {activeTab === 'logs' && (
        <LogViewer jobId={job.id} status={job.status} />
      )}

      {activeTab === 'runs' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {runs.length === 0 && <div style={{ color: '#555' }}>No runs yet.</div>}
          {runs.map((run) => (
            <div key={run.id} style={{ background: '#161616', border: '1px solid #222', borderRadius: 6, padding: '12px 16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                <span style={{ color: run.status === 'completed' ? '#34d399' : run.status === 'failed' ? '#f87171' : '#a0aec0', fontSize: 12, fontWeight: 600 }}>
                  {run.status.toUpperCase()}
                </span>
                <span style={{ color: '#444', fontSize: 12 }}>
                  {new Date(run.startedAt).toLocaleString()}
                  {run.endedAt ? ` → ${new Date(run.endedAt).toLocaleString()}` : ' (running)'}
                </span>
              </div>
              {run.stopReason && <div style={{ color: '#666', fontSize: 12 }}>Stop reason: {run.stopReason}</div>}
              {run.outputSummary && (
                <pre style={{ margin: '8px 0 0', fontSize: 11, color: '#555', background: '#0a0a0a', padding: 10, borderRadius: 4, maxHeight: 120, overflow: 'auto', fontFamily: 'monospace' }}>
                  {run.outputSummary.slice(-500)}
                </pre>
              )}
            </div>
          ))}
        </div>
      )}

      {activeTab === 'edit' && (
        <div style={{ background: '#161616', border: '1px solid #222', borderRadius: 8, padding: 24 }}>
          <JobForm
            initial={job}
            onSubmit={(data) => updateMutation.mutate(data as UpdateJobInput)}
            onCancel={() => setActiveTab('logs')}
            submitting={updateMutation.isPending}
          />
        </div>
      )}
    </div>
  );
}

function MetaCard({ label, value, warn, highlight }: { label: string; value: string; warn?: boolean; highlight?: boolean }) {
  return (
    <div style={{ background: '#161616', border: '1px solid #222', borderRadius: 6, padding: '10px 14px' }}>
      <div style={{ color: '#555', fontSize: 11, marginBottom: 4 }}>{label}</div>
      <div style={{ color: warn ? '#f59e0b' : highlight ? '#a78bfa' : '#d0d0d0', fontSize: 13, fontWeight: 500 }}>{value}</div>
    </div>
  );
}

function ControlBtn({ onClick, color, children }: { onClick: () => void; color: string; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      style={{
        padding: '7px 16px',
        background: `${color}15`,
        border: `1px solid ${color}40`,
        borderRadius: 4,
        color: color,
        cursor: 'pointer',
        fontSize: 13,
        fontWeight: 500,
      }}
    >
      {children}
    </button>
  );
}
