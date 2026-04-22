import type { FastifyInstance } from 'fastify';
import { getJob } from '../../services/jobService.js';
import { getRunsForJob } from '../../repositories/runRepository.js';

export async function runRoutes(app: FastifyInstance): Promise<void> {
  app.get<{ Params: { id: string } }>('/:id/runs', async (req, reply) => {
    const job = getJob(req.params.id);
    if (!job) return reply.code(404).send({ error: 'Job not found' });
    return reply.send(getRunsForJob(req.params.id, 50));
  });
}
