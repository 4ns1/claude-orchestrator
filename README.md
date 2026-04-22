# Claude Orchestrator

A local orchestration dashboard for resumable Claude Code jobs.

Automatically resumes Claude Code sessions after usage/quota limits reset. Manages multiple jobs, queues them by priority, and lets you view logs and run history from a local web dashboard.

**Local only. No cloud. No browser automation. No undocumented APIs.**

---

## What it does

- Register project directories as named jobs
- Start Claude Code in a project directory via `claude --continue -p "..."`
- Detect when Claude stops due to a usage quota limit
- Schedule automatic resume after the reset window
- Queue multiple jobs and process them in sequence
- View logs, run history, and job state in a dashboard
- Overnight mode for jobs that can resume outside business hours

## How it integrates with Claude Code

This tool wraps the official `claude` CLI. It does not use the claude.ai web UI, browser automation, or any undocumented APIs.

```bash
# How the tool resumes a job:
claude --continue --print "Please continue where you left off." --output-format stream-json
```

See [docs/assumptions.md](docs/assumptions.md) for a full breakdown of assumptions and limitations.

---

## Quick Start

```bash
# 1. Install Claude Code CLI (if not already installed)
npm install -g @anthropic-ai/claude-code

# 2. Install dependencies
cd claude-orchestrator
npm install

# 3. Start development server
npm run dev
```

Open `http://localhost:5173` (dev) or `http://localhost:3333` (production).

See [docs/setup.md](docs/setup.md) for full setup instructions.

---

## Stack

| Layer | Technology |
|---|---|
| Backend | Fastify + TypeScript |
| Frontend | React + Vite |
| Database | SQLite via better-sqlite3 + Drizzle ORM |
| Validation | Zod |
| Process management | Node.js child_process |
| Scheduling | In-process timers + SQLite persistence |

---

## Documentation

- [docs/setup.md](docs/setup.md) — installation and local dev
- [docs/architecture.md](docs/architecture.md) — system design and data flow
- [docs/assumptions.md](docs/assumptions.md) — Claude Code integration assumptions and limitations

---

## Job States

```
idle → queued → starting → running → completed
                                   → waiting_for_reset → scheduled_to_resume → starting
                                   → failed
                          ↕
                        paused
```

See [docs/architecture.md](docs/architecture.md) for the full state machine.
