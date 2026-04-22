import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { getJob } from '../../services/jobService.js';
import { getLogsForJob } from '../../repositories/logRepository.js';
import { PaginationSchema } from '../validation.js';

// SSE subscribers: jobId → set of reply objects
const sseClients = new Map<string, Set<FastifyReply>>();

export function publishLogLine(jobId: string, line: string): void {
  const clients = sseClients.get(jobId);
  if (!clients || clients.size === 0) return;
  const data = JSON.stringify({ timestamp: Date.now(), message: line });
  for (const reply of clients) {
    reply.raw.write(`data: ${data}\n\n`);
  }
}

export async function logRoutes(app: FastifyInstance): Promise<void> {
  // Get historical logs for a job
  app.get<{ Params: { id: string } }>(
    '/:id/logs',
    async (req, reply) => {
      const job = getJob(req.params.id);
      if (!job) return reply.code(404).send({ error: 'Job not found' });

      const queryResult = PaginationSchema.safeParse(req.query);
      const opts = queryResult.success
        ? { limit: queryResult.data.limit, after: queryResult.data.after, runId: queryResult.data.runId }
        : { limit: 200 };

      return reply.send(getLogsForJob(req.params.id, opts));
    }
  );

  // SSE stream for live log lines while a job is running
  app.get<{ Params: { id: string } }>(
    '/:id/logs/stream',
    async (req, reply) => {
      const job = getJob(req.params.id);
      if (!job) return reply.code(404).send({ error: 'Job not found' });

      const jobId = req.params.id;

      reply.raw.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      });
      reply.raw.flushHeaders?.();

      // Send heartbeat to keep connection alive
      const heartbeat = setInterval(() => {
        reply.raw.write(': heartbeat\n\n');
      }, 15000);

      if (!sseClients.has(jobId)) sseClients.set(jobId, new Set());
      sseClients.get(jobId)!.add(reply);

      req.socket.on('close', () => {
        clearInterval(heartbeat);
        sseClients.get(jobId)?.delete(reply);
        if (sseClients.get(jobId)?.size === 0) sseClients.delete(jobId);
      });

      // Keep request hanging (SSE)
      await new Promise(() => {});
    }
  );
}
