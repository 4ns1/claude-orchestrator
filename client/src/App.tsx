import { Routes, Route, NavLink, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from './api/client.js';
import { JobsList } from './pages/JobsList.js';
import { JobDetail } from './pages/JobDetail.js';
import { QueueView } from './pages/QueueView.js';
import { Settings } from './pages/Settings.js';

const NAV_LINK_STYLE = ({
  isActive,
}: {
  isActive: boolean;
}): React.CSSProperties => ({
  display: 'block',
  padding: '8px 16px',
  color: isActive ? '#e0e0e0' : '#666',
  textDecoration: 'none',
  fontSize: 14,
  fontWeight: isActive ? 500 : 400,
  background: isActive ? '#1e1e1e' : 'transparent',
  borderRadius: 4,
  borderLeft: isActive ? '2px solid #2563eb' : '2px solid transparent',
});

export function App() {
  const { data: jobs = [] } = useQuery({
    queryKey: ['jobs'],
    queryFn: api.jobs.list,
    refetchInterval: 5000,
  });

  const runningCount = jobs.filter(
    (j) => j.status === 'running' || j.status === 'starting'
  ).length;

  const queuedCount = jobs.filter((j) => j.status === 'queued').length;

  const scheduledCount = jobs.filter(
    (j) => j.status === 'waiting_for_reset' || j.status === 'scheduled_to_resume'
  ).length;

  return (
    <div style={{ display: 'flex', minHeight: '100vh' }}>
      {/* Sidebar */}
      <aside
        style={{
          width: 200,
          flexShrink: 0,
          background: '#111',
          borderRight: '1px solid #1e1e1e',
          padding: '20px 12px',
          display: 'flex',
          flexDirection: 'column',
          gap: 4,
          position: 'sticky',
          top: 0,
          height: '100vh',
        }}
      >
        <div
          style={{
            padding: '0 4px 18px',
            borderBottom: '1px solid #1e1e1e',
            marginBottom: 8,
          }}
        >
          <div style={{ fontSize: 13, fontWeight: 700, color: '#e0e0e0' }}>
            Claude Orchestrator
          </div>
          <div style={{ fontSize: 11, color: '#444', marginTop: 3 }}>local job runner</div>
        </div>

        <NavLink to="/" style={NAV_LINK_STYLE} end>
          Jobs
          {runningCount > 0 && (
            <Badge color="#4ade80">{runningCount} running</Badge>
          )}
        </NavLink>

        <NavLink to="/queue" style={NAV_LINK_STYLE}>
          Queue
          {(queuedCount > 0 || runningCount > 0) && (
            <Badge color="#5b8dee">{queuedCount + runningCount}</Badge>
          )}
        </NavLink>

        <NavLink to="/settings" style={NAV_LINK_STYLE}>
          Settings
        </NavLink>

        {scheduledCount > 0 && (
          <div
            style={{
              marginTop: 'auto',
              padding: '10px 12px',
              background: '#1a1a2e',
              border: '1px solid #a78bfa30',
              borderRadius: 6,
              fontSize: 11,
              color: '#a78bfa',
            }}
          >
            {scheduledCount} job{scheduledCount !== 1 ? 's' : ''} scheduled for auto-resume
          </div>
        )}
      </aside>

      {/* Main content */}
      <main style={{ flex: 1, overflowY: 'auto' }}>
        <Routes>
          <Route path="/" element={<JobsList />} />
          <Route path="/jobs/:id" element={<JobDetail />} />
          <Route path="/queue" element={<QueueView />} />
          <Route path="/settings" element={<Settings />} />
        </Routes>
      </main>
    </div>
  );
}

function Badge({ color, children }: { color: string; children: React.ReactNode }) {
  return (
    <span
      style={{
        display: 'inline-block',
        marginLeft: 8,
        fontSize: 10,
        color,
        background: `${color}20`,
        padding: '1px 6px',
        borderRadius: 10,
        fontWeight: 600,
      }}
    >
      {children}
    </span>
  );
}
