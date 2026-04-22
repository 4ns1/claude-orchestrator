import type { FastifyInstance } from 'fastify';
import { getQueue, tryDispatchNext } from '../../services/queueService.js';
import { getJob, updateJob } from '../../services/jobService.js';
import { ReorderJobSchema } from '../validation.js';

export async function queueRoutes(app: FastifyInstance): Promise<void> {
  // Get current queue
  app.get('/', async (_req, reply) => {
    return reply.send(getQueue());
  });

  // Reorder a job's priority
  app.patch<{ Params: { id: string } }>('/:id/priority', async (req, reply) => {
    const job = getJob(req.params.id);
    if (!job) return reply.code(404).send({ error: 'Job not found' });

    const result = ReorderJobSchema.safeParse(req.body);
    if (!result.success) {
      return reply.code(400).send({ error: 'Invalid priority', details: result.error.errors });
    }

    const updated = updateJob(req.params.id, { priority: result.data.priority });
    tryDispatchNext();
    return reply.send(updated);
  });
}
