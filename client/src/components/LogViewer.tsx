import { useEffect, useRef, useState } from 'react';
import type { JobLog, JobStatus, LogLevel } from '../types/index.js';
import { api } from '../api/client.js';

const LEVEL_COLOR: Record<LogLevel, string> = {
  debug: '#666',
  info: '#a0aec0',
  warn: '#f59e0b',
  error: '#f87171',
};

interface Props {
  jobId: string;
  status: JobStatus;
  runId?: string;
}

export function LogViewer({ jobId, status, runId }: Props) {
  const [logs, setLogs] = useState<JobLog[]>([]);
  const [loading, setLoading] = useState(true);
  const bottomRef = useRef<HTMLDivElement>(null);
  const isRunning = status === 'running' || status === 'starting';

  // Initial load
  useEffect(() => {
    setLoading(true);
    api.logs
      .list(jobId, { limit: 300, runId })
      .then(setLogs)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [jobId, runId]);

  // SSE stream for live logs
  useEffect(() => {
    if (!isRunning) return;

    const es = new EventSource(api.logs.streamUrl(jobId));

    es.onmessage = (e) => {
      try {
        const data = JSON.parse(e.data) as { timestamp: number; message: string };
        setLogs((prev) => [
          ...prev,
          {
            id: String(data.timestamp + Math.random()),
            jobId,
            runId: runId ?? null,
            timestamp: data.timestamp,
            level: 'info',
            message: data.message,
            raw: data.message,
          },
        ]);
      } catch {}
    };

    return () => es.close();
  }, [jobId, isRunning, runId]);

  // Auto-scroll to bottom on new logs
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs.length]);

  return (
    <div
      style={{
        background: '#0a0a0a',
        border: '1px solid #222',
        borderRadius: 6,
        padding: '12px 14px',
        fontFamily: 'monospace',
        fontSize: 12,
        lineHeight: 1.6,
        maxHeight: 480,
        overflowY: 'auto',
        color: '#a0aec0',
      }}
    >
      {loading && <div style={{ color: '#555' }}>Loading logs…</div>}
      {!loading && logs.length === 0 && (
        <div style={{ color: '#444' }}>No logs yet.</div>
      )}
      {logs.map((log) => (
        <div key={log.id} style={{ display: 'flex', gap: 12, marginBottom: 2 }}>
          <span style={{ color: '#444', flexShrink: 0 }}>
            {new Date(log.timestamp).toLocaleTimeString()}
          </span>
          <span
            style={{
              color: LEVEL_COLOR[log.level],
              flexShrink: 0,
              minWidth: 40,
            }}
          >
            {log.level}
          </span>
          <span style={{ wordBreak: 'break-word' }}>{log.message}</span>
        </div>
      ))}
      <div ref={bottomRef} />
    </div>
  );
}
