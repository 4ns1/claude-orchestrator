import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client.js';
import { StatusBadge } from '../components/StatusBadge.js';

export function QueueView() {
  const qc = useQueryClient();

  const { data: queue = [], isLoading } = useQuery({
    queryKey: ['queue'],
    queryFn: api.queue.list,
    refetchInterval: 3000,
  });

  const priorityMutation = useMutation({
    mutationFn: ({ jobId, priority }: { jobId: string; priority: number }) =>
      api.queue.setPriority(jobId, priority),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['queue'] });
      qc.invalidateQueries({ queryKey: ['jobs'] });
    },
  });

  if (isLoading) return <div style={{ padding: 40, color: '#555' }}>Loading…</div>;

  const active = queue.filter((j) => j.status === 'running' || j.status === 'starting');
  const waiting = queue.filter((j) => j.status === 'queued');

  return (
    <div style={{ padding: '28px 32px', maxWidth: 800 }}>
      <h1 style={{ margin: '0 0 24px', fontSize: 22, fontWeight: 600 }}>Queue</h1>

      {queue.length === 0 && (
        <div style={{ textAlign: 'center', padding: '60px 0', color: '#555', border: '1px dashed #222', borderRadius: 8 }}>
          Queue is empty. Jobs appear here when queued or running.
        </div>
      )}

      {active.length > 0 && (
        <div style={{ marginBottom: 24 }}>
          <div style={{ color: '#555', fontSize: 12, fontWeight: 600, marginBottom: 10, textTransform: 'uppercase', letterSpacing: 1 }}>
            Active
          </div>
          {active.map((job) => (
            <QueueRow
              key={job.id}
              job={job}
              onPriorityChange={(p) => priorityMutation.mutate({ jobId: job.id, priority: p })}
            />
          ))}
        </div>
      )}

      {waiting.length > 0 && (
        <div>
          <div style={{ color: '#555', fontSize: 12, fontWeight: 600, marginBottom: 10, textTransform: 'uppercase', letterSpacing: 1 }}>
            Queued
          </div>
          {waiting.map((job) => (
            <QueueRow
              key={job.id}
              job={job}
              onPriorityChange={(p) => priorityMutation.mutate({ jobId: job.id, priority: p })}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function QueueRow({
  job,
  onPriorityChange,
}: {
  job: { id: string; name: string; priority: number; status: string; nextEligibleResumeAt?: number | null; overnightEligible: boolean; autoResumeEnabled: boolean };
  onPriorityChange: (p: number) => void;
}) {
  return (
    <div
      style={{
        background: '#161616',
        border: '1px solid #222',
        borderRadius: 6,
        padding: '12px 18px',
        display: 'flex',
        alignItems: 'center',
        gap: 14,
        marginBottom: 8,
      }}
    >
      <div style={{ color: '#444', fontSize: 12, flexShrink: 0 }}>P</div>
      <select
        value={job.priority}
        onChange={(e) => onPriorityChange(Number(e.target.value))}
        style={{
          background: '#1e1e1e',
          border: '1px solid #333',
          borderRadius: 4,
          color: '#a0aec0',
          padding: '3px 6px',
          fontSize: 12,
          cursor: 'pointer',
        }}
      >
        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((p) => (
          <option key={p} value={p}>{p}</option>
        ))}
      </select>

      <Link
        to={`/jobs/${job.id}`}
        style={{ flex: 1, color: '#e0e0e0', textDecoration: 'none', fontWeight: 500, fontSize: 14 }}
      >
        {job.name}
      </Link>

      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexShrink: 0 }}>
        {job.overnightEligible && (
          <span style={{ fontSize: 11, color: '#a78bfa', background: '#1a1a2e', padding: '2px 8px', borderRadius: 10 }}>
            overnight
          </span>
        )}
        {job.nextEligibleResumeAt && (
          <span style={{ fontSize: 11, color: '#f59e0b' }}>
            {new Date(job.nextEligibleResumeAt).toLocaleTimeString()}
          </span>
        )}
        <StatusBadge status={job.status as any} />
      </div>
    </div>
  );
}
