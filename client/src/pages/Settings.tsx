import { useState, useEffect } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { api } from '../api/client.js';
import type { AppSettings } from '../types/index.js';

const INPUT_STYLE: React.CSSProperties = {
  background: '#1a1a1a',
  border: '1px solid #333',
  borderRadius: 4,
  color: '#e0e0e0',
  padding: '7px 10px',
  fontSize: 13,
  width: '100%',
};

const LABEL_STYLE: React.CSSProperties = {
  display: 'block',
  color: '#888',
  fontSize: 12,
  marginBottom: 4,
  fontWeight: 500,
};

export function Settings() {
  const { data: saved, isLoading } = useQuery({
    queryKey: ['settings'],
    queryFn: api.settings.get,
  });

  const [form, setForm] = useState<Partial<AppSettings>>({});
  const [saved2, setSaved2] = useState(false);

  useEffect(() => {
    if (saved) setForm(saved);
  }, [saved]);

  const updateMutation = useMutation({
    mutationFn: (input: Partial<AppSettings>) => api.settings.update(input),
    onSuccess: () => {
      setSaved2(true);
      setTimeout(() => setSaved2(false), 2000);
    },
  });

  const set = (key: keyof AppSettings) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.type === 'number' ? Number(e.target.value) : e.target.value;
    setForm((f) => ({ ...f, [key]: val }));
  };

  if (isLoading) return <div style={{ padding: 40, color: '#555' }}>Loading…</div>;

  return (
    <div style={{ padding: '28px 32px', maxWidth: 640 }}>
      <h1 style={{ margin: '0 0 6px', fontSize: 22, fontWeight: 600 }}>Settings</h1>
      <div style={{ color: '#555', fontSize: 13, marginBottom: 28 }}>
        Changes take effect immediately.
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
        <Section title="Claude Code">
          <div>
            <label style={LABEL_STYLE}>Claude Executable</label>
            <input
              style={INPUT_STYLE}
              value={form.claudeExecutable ?? ''}
              onChange={set('claudeExecutable')}
              placeholder="claude"
            />
            <div style={{ fontSize: 11, color: '#555', marginTop: 4 }}>
              Path to the claude CLI binary. Use "claude" if it's in PATH, or provide an absolute path.
            </div>
          </div>
        </Section>

        <Section title="Quota &amp; Reset">
          <div>
            <label style={LABEL_STYLE}>Fallback Reset Delay (minutes)</label>
            <input
              style={{ ...INPUT_STYLE, width: 100 }}
              type="number"
              min={1}
              max={1440}
              value={form.fallbackResetDelayMinutes ?? 65}
              onChange={set('fallbackResetDelayMinutes')}
            />
            <div style={{ fontSize: 11, color: '#555', marginTop: 4 }}>
              Used when no reset time is detected in Claude output. Default 65 min (slightly past the 1h Anthropic window).
            </div>
          </div>
        </Section>

        <Section title="Active Window">
          <div style={{ display: 'flex', gap: 16 }}>
            <div>
              <label style={LABEL_STYLE}>Start Hour (0–23)</label>
              <input
                style={{ ...INPUT_STYLE, width: 80 }}
                type="number"
                min={0}
                max={23}
                value={form.activeWindowStart ?? 8}
                onChange={set('activeWindowStart')}
              />
            </div>
            <div>
              <label style={LABEL_STYLE}>End Hour (1–24)</label>
              <input
                style={{ ...INPUT_STYLE, width: 80 }}
                type="number"
                min={1}
                max={24}
                value={form.activeWindowEnd ?? 23}
                onChange={set('activeWindowEnd')}
              />
            </div>
          </div>
          <div style={{ fontSize: 11, color: '#555', marginTop: 6 }}>
            Jobs without "overnight eligible" are only auto-resumed within this window.
          </div>
        </Section>

        <Section title="Concurrency">
          <div>
            <label style={LABEL_STYLE}>Max Concurrent Jobs</label>
            <input
              style={{ ...INPUT_STYLE, width: 80 }}
              type="number"
              min={1}
              max={5}
              value={form.maxConcurrentJobs ?? 1}
              onChange={set('maxConcurrentJobs')}
            />
          </div>
        </Section>

        <Section title="Logs">
          <div>
            <label style={LABEL_STYLE}>Log Retention (entries per job)</label>
            <input
              style={{ ...INPUT_STYLE, width: 120 }}
              type="number"
              min={100}
              max={10000}
              value={form.logRetentionCount ?? 2000}
              onChange={set('logRetentionCount')}
            />
          </div>
        </Section>

        <div style={{ paddingTop: 8 }}>
          <button
            onClick={() => updateMutation.mutate(form)}
            disabled={updateMutation.isPending}
            style={{
              padding: '9px 24px',
              background: '#2563eb',
              border: 'none',
              borderRadius: 4,
              color: '#fff',
              cursor: updateMutation.isPending ? 'not-allowed' : 'pointer',
              fontSize: 13,
              fontWeight: 500,
              opacity: updateMutation.isPending ? 0.7 : 1,
            }}
          >
            {updateMutation.isPending ? 'Saving…' : saved2 ? 'Saved ✓' : 'Save Settings'}
          </button>
        </div>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ background: '#161616', border: '1px solid #222', borderRadius: 8, padding: 20 }}>
      <div style={{ color: '#a0aec0', fontSize: 13, fontWeight: 600, marginBottom: 16 }}>{title}</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>{children}</div>
    </div>
  );
}
