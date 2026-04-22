# Setup & Local Development

## Prerequisites

- Node.js v18+ (v20 recommended)
- npm v9+
- Claude Code CLI installed: `npm install -g @anthropic-ai/claude-code`

## First-Time Setup

```bash
# Clone or enter the project directory
cd claude-orchestrator

# Install all dependencies (root + server + client)
npm install

# Create your .env file
cp .env.example .env
# Edit .env if needed (defaults are fine for most setups)
```

## Development Mode

```bash
# Start both backend (port 3333) and frontend (port 5173) with hot reload
npm run dev
```

Open `http://localhost:5173` in your browser.

The Vite dev server proxies `/api` requests to `localhost:3333`, so the full app works at port 5173.

## Production Mode

```bash
# Build frontend and backend
npm run build

# Start the production server (serves built UI at localhost:3333)
npm start
```

Open `http://localhost:3333`.

## Configuration

Copy `.env.example` to `.env` and adjust:

| Variable | Default | Description |
|---|---|---|
| `PORT` | `3333` | Local dashboard port |
| `CLAUDE_EXECUTABLE` | `claude` | Path to the claude CLI binary |
| `DATABASE_PATH` | `./data/orchestrator.db` | SQLite file location |
| `LOG_LEVEL` | `info` | Logging verbosity |
| `FALLBACK_RESET_DELAY_MINUTES` | `65` | Minutes to wait when no reset time is detected |
| `ACTIVE_WINDOW_START` | `8` | Hour (0-23) when auto-resume activates |
| `ACTIVE_WINDOW_END` | `23` | Hour (0-23) when auto-resume stops (for non-overnight jobs) |

Settings can also be changed at runtime via the Settings page in the dashboard.

## Finding the Claude Executable

If `claude` is not in your PATH:

```bash
# Find it
which claude
# or
npm list -g @anthropic-ai/claude-code
```

Then set `CLAUDE_EXECUTABLE` to the full path, e.g. `/home/user/.npm/bin/claude`.

## Running Tests

```bash
cd server
npm test
```

Tests cover: output parser (quota detection + reset time parsing) and state machine transitions.

## Database

The SQLite database is created automatically at `./data/orchestrator.db` on first run. No manual setup needed.

To reset the database:
```bash
rm data/orchestrator.db
npm start  # re-creates it
```

## Logs

Application logs go to stdout (structured JSON in production, pretty-printed in development).

Job execution logs are stored in the database and viewable in the dashboard. They are automatically pruned to the last `logRetentionCount` entries per job (default: 2000).
