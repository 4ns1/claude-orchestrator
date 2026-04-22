import type { FastifyInstance } from 'fastify';
import {
  listJobs,
  getJob,
  createJob,
  updateJob,
  deleteJob,
  startJobNow,
  stopJob,
  pauseJob,
  resumeJob,
} from '../../services/jobService.js';
import { enqueue } from '../../services/queueService.js';
import { CreateJobSchema, UpdateJobSchema } from '../validation.js';

export async function jobRoutes(app: FastifyInstance): Promise<void> {
  // List all jobs
  app.get('/', async (_req, reply) => {
    return reply.send(listJobs());
  });

  // Get single job
  app.get<{ Params: { id: string } }>('/:id', async (req, reply) => {
    const job = getJob(req.params.id);
    if (!job) return reply.code(404).send({ error: 'Job not found' });
    return reply.send(job);
  });

  // Create job
  app.post('/', async (req, reply) => {
    const result = CreateJobSchema.safeParse(req.body);
    if (!result.success) {
      return reply.code(400).send({ error: 'Validation failed', details: result.error.errors });
    }
    const job = createJob(result.data);
    return reply.code(201).send(job);
  });

  // Update job
  app.patch<{ Params: { id: string } }>('/:id', async (req, reply) => {
    const job = getJob(req.params.id);
    if (!job) return reply.code(404).send({ error: 'Job not found' });

    const result = UpdateJobSchema.safeParse(req.body);
    if (!result.success) {
      return reply.code(400).send({ error: 'Validation failed', details: result.error.errors });
    }
    return reply.send(updateJob(req.params.id, result.data));
  });

  // Delete job
  app.delete<{ Params: { id: string } }>('/:id', async (req, reply) => {
    const job = getJob(req.params.id);
    if (!job) return reply.code(404).send({ error: 'Job not found' });
    deleteJob(req.params.id);
    return reply.code(204).send();
  });

  // ─── Control Actions ────────────────────────────────────────────────────────

  // Start immediately
  app.post<{ Params: { id: string } }>('/:id/start', async (req, reply) => {
    const job = getJob(req.params.id);
    if (!job) return reply.code(404).send({ error: 'Job not found' });
    try {
      // Fire-and-forget: run async, respond immediately
      setImmediate(() => startJobNow(req.params.id).catch(() => {}));
      return reply.send({ ok: true, message: 'Job starting' });
    } catch (err) {
      return reply.code(409).send({ error: (err as Error).message });
    }
  });

  // Queue job
  app.post<{ Params: { id: string } }>('/:id/queue', async (req, reply) => {
    const job = getJob(req.params.id);
    if (!job) return reply.code(404).send({ error: 'Job not found' });
    try {
      enqueue(req.params.id);
      return reply.send({ ok: true, message: 'Job queued' });
    } catch (err) {
      return reply.code(409).send({ error: (err as Error).message });
    }
  });

  // Stop
  app.post<{ Params: { id: string } }>('/:id/stop', async (req, reply) => {
    const job = getJob(req.params.id);
    if (!job) return reply.code(404).send({ error: 'Job not found' });
    try {
      stopJob(req.params.id);
      return reply.send({ ok: true });
    } catch (err) {
      return reply.code(409).send({ error: (err as Error).message });
    }
  });

  // Pause
  app.post<{ Params: { id: string } }>('/:id/pause', async (req, reply) => {
    const job = getJob(req.params.id);
    if (!job) return reply.code(404).send({ error: 'Job not found' });
    try {
      pauseJob(req.params.id);
      return reply.send({ ok: true });
    } catch (err) {
      return reply.code(409).send({ error: (err as Error).message });
    }
  });

  // Resume from pause
  app.post<{ Params: { id: string } }>('/:id/resume', async (req, reply) => {
    const job = getJob(req.params.id);
    if (!job) return reply.code(404).send({ error: 'Job not found' });
    try {
      resumeJob(req.params.id);
      return reply.send({ ok: true });
    } catch (err) {
      return reply.code(409).send({ error: (err as Error).message });
    }
  });
}
