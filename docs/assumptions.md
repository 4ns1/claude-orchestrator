# Integration Assumptions & Limitations

## Claude Code CLI Integration

### How this tool integrates with Claude

This tool spawns `claude` as a child process using Node.js `child_process.spawn`.
It does **not** use browser automation, scrape the claude.ai web UI, or call any undocumented internal APIs.

### Assumed CLI behavior

| Flag | Expected behavior | Risk |
|---|---|---|
| `--continue` | Resumes the most recent session associated with the current working directory | Medium — if Claude changes how sessions are associated with directories, this may stop working |
| `--resume <id>` | Resumes a specific session by UUID | Low — explicit and stable |
| `--print` / `-p "prompt"` | Non-interactive mode: runs the prompt and exits | Low — documented and stable |
| `--output-format stream-json` | Emits newline-delimited JSON events | Medium — format may change between CLI versions |
| `--no-markdown` | Suppresses markdown formatting in output | Low |

### Session files

Session files exist at `~/.claude/sessions/<pid>.json` with structure:
```json
{"pid": 12345, "sessionId": "uuid", "cwd": "/path/to/project", "startedAt": 1234567890, "kind": "interactive", "entrypoint": "claude-desktop"}
```

These are **not a public API**. This tool reads them opportunistically to show available session IDs in the UI, but does not depend on them for core functionality.

### Quota limit detection

Claude Code does not emit a structured error code for quota limits. Detection relies on text pattern matching against stdout/stderr. The current patterns cover:

- `usage limit reached`
- `daily (usage) limit`
- `quota exceeded/reached/limit`
- `too many requests`
- `rate limit(ed)`
- `claude.ai/upgrade`

If Anthropic changes the wording of these messages, the parser will fall back to the configured `fallbackResetDelayMinutes` rather than failing hard.

### Reset time extraction

When a quota message contains a reset time, the tool attempts to parse:
1. Clock format: `resets at HH:MM UTC`
2. Relative format: `resets in Xh Ym`
3. Minutes format: `resets in X minutes`

If none of these are found, the fallback delay is used (default: 65 minutes).

---

## What This Tool Does NOT Do

- **No browser automation** — does not open a browser, does not use Playwright/Puppeteer
- **No claude.ai scraping** — does not interact with the claude.ai web UI
- **No undocumented APIs** — only documented `claude` CLI flags
- **No session enumeration** — does not attempt to discover all Claude sessions from internal storage; sessions are user-registered
- **No cloud dependency** — entirely local, no external services required

---

## Known Limitations

1. **Interactive prompts**: If Claude asks a clarifying question during a non-interactive run (via `-p`), the process will hang or fail because stdin is closed. Write specific, self-contained follow-up prompts to avoid this.

2. **First session requirement**: The tool resumes existing sessions. For a job to be resumable, you must have already started an interactive Claude Code session in the project directory at least once.

3. **Session-directory association**: `--continue` relies on Claude's internal session tracking. If you have multiple Claude sessions for the same directory, `--continue` may not pick the one you expect. Use `--resume <session-id>` (advanced mode) for precision.

4. **Output parsing is heuristic**: The quota detection parser is pattern-based and will not catch every possible quota message from Anthropic. It degrades gracefully by using the fallback delay.

5. **PTY not used**: We run Claude in non-interactive (`-p`) mode with pipes. If Claude needs a TTY for some operations, those may fail silently. Most automated use cases (continuing a task) work fine without a PTY.

6. **claude CLI not pre-installed**: The `claude` CLI must be installed separately via `npm install -g @anthropic-ai/claude-code`. The tool validates the executable path and shows a clear error if not found.
