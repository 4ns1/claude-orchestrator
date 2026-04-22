import { useState, useEffect } from 'react';
import type { Job, CreateJobInput, UpdateJobInput, ResumeMode } from '../types/index.js';

interface DirGroup {
  base: string;
  dirs: string[];
}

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

interface Props {
  initial?: Job;
  onSubmit: (data: CreateJobInput | UpdateJobInput) => void;
  onCancel: () => void;
  submitting?: boolean;
}

export function JobForm({ initial, onSubmit, onCancel, submitting }: Props) {
  const [name, setName] = useState(initial?.name ?? '');
  const [projectPath, setProjectPath] = useState(initial?.projectPath ?? '');
  const [resumeMode, setResumeMode] = useState<ResumeMode>(initial?.resumeMode ?? 'continue');
  const [sessionId, setSessionId] = useState(initial?.sessionId ?? '');
  const [followUpPrompt, setFollowUpPrompt] = useState(
    initial?.followUpPrompt ?? 'Please continue where you left off.'
  );
  const [autoResumeEnabled, setAutoResumeEnabled] = useState(initial?.autoResumeEnabled ?? true);
  const [overnightEligible, setOvernightEligible] = useState(initial?.overnightEligible ?? false);
  const [priority, setPriority] = useState(initial?.priority ?? 5);

  // Directory picker state
  const [dirGroups, setDirGroups] = useState<DirGroup[]>([]);
  const [customPath, setCustomPath] = useState('');
  const [browsePath, setBrowsePath] = useState('');
  const [browseResult, setBrowseResult] = useState<DirGroup | null>(null);
  const [showPicker, setShowPicker] = useState(!initial?.projectPath);

  // Load default directory suggestions on mount
  useEffect(() => {
    fetch('/api/dirs')
      .then((r) => r.json())
      .then((data: DirGroup[]) => setDirGroups(data))
      .catch(() => {});
  }, []);

  const selectDir = (dir: string) => {
    setProjectPath(dir);
    // Auto-fill name from folder name if empty
    if (!name) {
      setName(dir.split('/').pop() ?? dir);
    }
    setShowPicker(false);
  };

  const browseDir = () => {
    const target = browsePath.trim() || customPath.trim();
    if (!target) return;
    fetch(`/api/dirs?path=${encodeURIComponent(target)}`)
      .then((r) => r.json())
      .then((data: DirGroup) => setBrowseResult(data))
      .catch(() => setBrowseResult(null));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({
      name,
      projectPath,
      resumeMode,
      sessionId: sessionId.trim() || null,
      followUpPrompt: followUpPrompt.trim() || null,
      autoResumeEnabled,
      overnightEligible,
      priority,
    });
  };

  return (
    <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

      {/* Project Directory — folder picker or selected */}
      <div>
        <label style={LABEL_STYLE}>Project Directory *</label>

        {projectPath && !showPicker ? (
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <div style={{
              flex: 1, background: '#1a1a1a', border: '1px solid #2563eb55',
              borderRadius: 4, padding: '7px 10px', fontSize: 13, color: '#a0aec0',
              fontFamily: 'monospace', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
            }}>
              {projectPath}
            </div>
            <button type="button" onClick={() => setShowPicker(true)} style={{
              padding: '7px 12px', background: 'transparent', border: '1px solid #333',
              borderRadius: 4, color: '#666', cursor: 'pointer', fontSize: 12, flexShrink: 0,
            }}>
              change
            </button>
          </div>
        ) : (
          <div style={{ border: '1px solid #2a2a2a', borderRadius: 6, overflow: 'hidden' }}>

            {/* Detected folders */}
            {dirGroups.length > 0 && (
              <div style={{ maxHeight: 220, overflowY: 'auto' }}>
                {dirGroups.map((group) => (
                  <div key={group.base}>
                    <div style={{
                      padding: '6px 12px', background: '#111', color: '#444',
                      fontSize: 11, fontWeight: 600, letterSpacing: 0.5,
                      borderBottom: '1px solid #1e1e1e',
                    }}>
                      {group.base}
                    </div>
                    {group.dirs.map((dir) => (
                      <button
                        key={dir}
                        type="button"
                        onClick={() => selectDir(dir)}
                        style={{
                          display: 'block', width: '100%', textAlign: 'left',
                          padding: '8px 16px',
                          background: dir === projectPath ? '#1a2035' : 'transparent',
                          border: 'none', borderBottom: '1px solid #1a1a1a',
                          color: dir === projectPath ? '#60a5fa' : '#d0d0d0',
                          cursor: 'pointer', fontSize: 13,
                        }}
                      >
                        📁 {dir.split('/').pop()}
                        <span style={{ color: '#444', fontSize: 11, marginLeft: 8 }}>
                          {dir.replace(dirGroups[0]?.base ?? '', '…')}
                        </span>
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            )}

            {/* Browse a different path */}
            <div style={{ padding: '10px 12px', background: '#0f0f0f', borderTop: dirGroups.length > 0 ? '1px solid #1e1e1e' : 'none' }}>
              <div style={{ color: '#555', fontSize: 11, marginBottom: 6 }}>Or enter / browse a path:</div>
              <div style={{ display: 'flex', gap: 6 }}>
                <input
                  style={{ ...INPUT_STYLE, flex: 1 }}
                  value={customPath}
                  onChange={(e) => setCustomPath(e.target.value)}
                  placeholder="/path/to/project"
                />
                <button type="button" onClick={() => selectDir(customPath.trim())} disabled={!customPath.trim()} style={{
                  padding: '7px 12px', background: '#2563eb', border: 'none',
                  borderRadius: 4, color: '#fff', cursor: 'pointer', fontSize: 12, flexShrink: 0,
                }}>
                  Select
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Job Name */}
      <div>
        <label style={LABEL_STYLE}>Job Name *</label>
        <input
          style={INPUT_STYLE}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. anny-bot backend refactor"
          required
        />
      </div>

      {/* Resume Mode */}
      <div>
        <label style={LABEL_STYLE}>Resume Mode</label>
        <select
          style={INPUT_STYLE}
          value={resumeMode}
          onChange={(e) => setResumeMode(e.target.value as ResumeMode)}
        >
          <option value="continue">--continue (resume last session in directory)</option>
          <option value="session_id">--resume &lt;session-id&gt; (specific session)</option>
        </select>
      </div>

      {resumeMode === 'session_id' && (
        <div>
          <label style={LABEL_STYLE}>Session ID</label>
          <input
            style={INPUT_STYLE}
            value={sessionId}
            onChange={(e) => setSessionId(e.target.value)}
            placeholder="e.g. 3c24db38-7d48-407e-95d7-dde113731eb2"
          />
          <div style={{ fontSize: 11, color: '#555', marginTop: 4 }}>
            Find session IDs in ~/.claude/sessions/
          </div>
        </div>
      )}

      {/* Follow-up Prompt */}
      <div>
        <label style={LABEL_STYLE}>Follow-up Prompt</label>
        <textarea
          style={{ ...INPUT_STYLE, minHeight: 72, resize: 'vertical' }}
          value={followUpPrompt}
          onChange={(e) => setFollowUpPrompt(e.target.value)}
        />
        <div style={{ fontSize: 11, color: '#555', marginTop: 4 }}>
          Sent as <code style={{ color: '#666' }}>-p "..."</code> when resuming. Keep it short — this is ~7 tokens, not a new conversation.
        </div>
      </div>

      {/* Priority + flags */}
      <div style={{ display: 'flex', gap: 20, alignItems: 'flex-end', flexWrap: 'wrap' }}>
        <div>
          <label style={LABEL_STYLE}>Priority (1=highest)</label>
          <input
            style={{ ...INPUT_STYLE, width: 72 }}
            type="number" min={1} max={10}
            value={priority}
            onChange={(e) => setPriority(Number(e.target.value))}
          />
        </div>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', paddingBottom: 2 }}>
          <input type="checkbox" checked={autoResumeEnabled} onChange={(e) => setAutoResumeEnabled(e.target.checked)} />
          <span style={{ fontSize: 13 }}>Auto-resume after quota reset</span>
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', paddingBottom: 2 }}>
          <input type="checkbox" checked={overnightEligible} onChange={(e) => setOvernightEligible(e.target.checked)} />
          <span style={{ fontSize: 13 }}>Overnight eligible</span>
        </label>
      </div>

      <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', paddingTop: 4 }}>
        <button type="button" onClick={onCancel} style={{
          padding: '8px 18px', background: 'transparent', border: '1px solid #333',
          borderRadius: 4, color: '#888', cursor: 'pointer', fontSize: 13,
        }}>
          Cancel
        </button>
        <button type="submit" disabled={submitting || !projectPath} style={{
          padding: '8px 18px', background: '#2563eb', border: 'none',
          borderRadius: 4, color: '#fff', cursor: (submitting || !projectPath) ? 'not-allowed' : 'pointer',
          fontSize: 13, opacity: (submitting || !projectPath) ? 0.6 : 1,
        }}>
          {submitting ? 'Saving…' : initial ? 'Save Changes' : 'Create Job'}
        </button>
      </div>
    </form>
  );
}
