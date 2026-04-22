import Fastify from 'fastify';
import cors from '@fastify/cors';
import staticPlugin from '@fastify/static';
import path from 'path';
import fs from 'fs';
import { config } from '../config.js';
import { logger } from '../logger.js';
import { jobRoutes } from './routes/jobs.js';
import { runRoutes } from './routes/runs.js';
import { logRoutes } from './routes/logs.js';
import { queueRoutes } from './routes/queue.js';
import { settingsRoutes } from './routes/settings.js';
import { dirRoutes } from './routes/dirs.js';

export function createServer() {
  const app = Fastify({
    logger: false, // We use our own pino logger
    disableRequestLogging: true,
  });

  // CORS — local only
  app.register(cors, {
    origin: [
      `http://localhost:${config.port}`,
      `http://127.0.0.1:${config.port}`,
      'http://localhost:5173', // Vite dev server
    ],
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  });

  // API routes
  app.register(async (api) => {
    api.register(jobRoutes, { prefix: '/jobs' });
    api.register(runRoutes, { prefix: '/jobs' });
    api.register(logRoutes, { prefix: '/jobs' });
    api.register(queueRoutes, { prefix: '/queue' });
    api.register(settingsRoutes, { prefix: '/settings' });
    api.register(dirRoutes, { prefix: '/dirs' });

    // Health check
    api.get('/health', async () => ({ ok: true, ts: Date.now() }));
  }, { prefix: '/api' });

  // Serve static client build in production
  const clientDist = config.clientDistPath;
  if (fs.existsSync(clientDist)) {
    app.register(staticPlugin, {
      root: clientDist,
      prefix: '/',
    });

    // SPA fallback — return index.html for all non-API routes
    app.setNotFoundHandler(async (req, reply) => {
      if (!req.url.startsWith('/api')) {
        return reply.sendFile('index.html');
      }
      return reply.code(404).send({ error: 'Not found' });
    });
  } else {
    logger.info(
      { clientDist },
      'Client dist not found — running API-only mode (use Vite dev server for UI)'
    );
  }

  return app;
}

export async function startServer(): Promise<void> {
  const app = createServer();

  try {
    await app.listen({ port: config.port, host: config.host });
    logger.info(
      { url: `http://${config.host}:${config.port}` },
      'Server started'
    );
  } catch (err) {
    logger.error({ err }, 'Failed to start server');
    process.exit(1);
  }
}
