# Architecture

## Overview

Claude Orchestrator is a local Node.js application split into a backend (Fastify API + orchestrator worker) and a frontend (React SPA). Both run on your machine and communicate over localhost.

```
┌─────────────────────────────────────────┐
│           Your Browser                  │
│         localhost:5173 (dev)            │
│         localhost:3333 (prod)           │
└────────────────┬────────────────────────┘
                 │ HTTP/SSE
┌────────────────▼────────────────────────┐
│         Fastify API Server              │
│           localhost:3333                │
│                                         │
│  /api/jobs      /api/queue              │
│  /api/runs      /api/settings           │
│  /api/logs      /api/health             │
└────────────────┬────────────────────────┘
                 │
┌────────────────▼────────────────────────┐
│         Orchestrator Core               │
│                                         │
│  JobService     SchedulerService        │
│  QueueService   ProcessRunner           │
│                                         │
│  StateMachine   OutputParser            │
└────────────────┬────────────────────────┘
                 │ spawn
┌────────────────▼────────────────────────┐
│   claude --continue -p "..." --print    │
│   (child process, one per running job)  │
└─────────────────────────────────────────┘
                 │
┌────────────────▼────────────────────────┐
│         SQLite (better-sqlite3)         │
│         data/orchestrator.db            │
│                                         │
│  jobs  job_runs  job_logs               │
│  settings  running_processes            │
└─────────────────────────────────────────┘
```

## Backend Layers

### Entry Point (`src/index.ts`)
- Acquires a lock file to prevent double-start
- Initializes DB + runs migrations
- Wires services together (process runner → SSE publisher, scheduler → job service, queue → job service)
- Recovers orphaned processes from a previous crash
- Restores pending scheduled resumes from DB
- Starts Fastify

### Database (`src/db/`)
- `database.ts` — manages the `better-sqlite3` connection with WAL mode + FK enforcement
- `schema.ts` — Drizzle schema definitions (source of truth)
- Migrations are embedded SQL, run idempotently on startup (no separate migration files)

### Core Logic (`src/core/`)
- `stateMachine.ts` — pure functions that define valid state transitions and job lifecycle logic; no side effects
- `outputParser.ts` — pure functions for classifying Claude CLI output; returns `ParseResult` with stop reason, confidence, and optional reset timestamp

### Repositories (`src/repositories/`)
- Thin data access layer over Drizzle + better-sqlite3
- No business logic — just CRUD and queries
- `jobRepository.ts` — includes atomic CAS for concurrent-safe job claiming
- `runRepository.ts` — run records + running process crash recovery table
- `logRepository.ts` — insert, query, and prune job logs
- `settingsRepository.ts` — key-value settings with DB persistence

### Services (`src/services/`)
- `processRunner.ts` — spawns and manages `claude` child processes; emits `line` and `done` events; tracks active PIDs
- `schedulerService.ts` — manages resume timers; persists `nextEligibleResumeAt` in DB so timers survive restarts
- `queueService.ts` — maintains job queue ordering; dispatches next job when a slot is free
- `jobService.ts` — top-level orchestration: start/stop/pause, state transitions, crash recovery, active window logic

### API (`src/api/`)
- `server.ts` — Fastify instance with CORS (localhost only) and static file serving
- Routes: `jobs`, `runs`, `logs`, `queue`, `settings`
- `validation.ts` — Zod schemas for all API inputs
- `routes/logs.ts` — includes SSE endpoint for live log streaming to the UI

## Frontend Layers

### API Client (`src/api/client.ts`)
- Typed fetch wrapper, one function per endpoint
- Throws `ApiError` on non-2xx responses
- SSE URL helper for log streaming

### Pages
- `JobsList` — table of all jobs with quick actions; polls every 3s
- `JobDetail` — full metadata, controls, tabbed logs/runs/edit view; SSE for live logs
- `QueueView` — active + queued jobs with priority reordering
- `Settings` — form-based settings editor

### State Management
- No global store needed — React Query handles all server state
- `refetchInterval: 3000` provides near-real-time updates without WebSockets

## Data Flow: Auto-Resume

```
Job running
    │
    ▼
Process exits (quota limit detected in output)
    │
    ▼ jobService.ts
Update job status → waiting_for_reset
Schedule timer via schedulerService
    │
    ▼ (timer fires)
schedulerService → callback → jobService.startJobNow()
    │
    ▼ processRunner.ts
spawn claude --continue -p "..." --output-format stream-json
    │
    ▼
Capture output, detect stop reason, update DB
```

## Crash Recovery

On startup, `recoverOrphanedJobs()` checks the `running_processes` table:
- For each record, send `kill -0 <pid>` to test if the process is alive
- If dead: mark the job run as `interrupted`, mark the job as `failed`, clear the record
- If alive (unlikely after restart): leave as-is

## Concurrency Safety

- Job claiming uses a SQLite UPDATE with WHERE clause check — only one concurrent caller can transition a job to `starting`
- `running_processes` table enforces `PRIMARY KEY (job_id)` — prevents two rows for the same job
- `maxConcurrentJobs` setting limits how many jobs the queue dispatcher will start
