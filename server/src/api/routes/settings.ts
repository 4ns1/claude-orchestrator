import type { FastifyInstance } from 'fastify';
import { getSettings, saveSettings } from '../../repositories/settingsRepository.js';
import { UpdateSettingsSchema } from '../validation.js';

export async function settingsRoutes(app: FastifyInstance): Promise<void> {
  app.get('/', async (_req, reply) => {
    return reply.send(getSettings());
  });

  app.patch('/', async (req, reply) => {
    const result = UpdateSettingsSchema.safeParse(req.body);
    if (!result.success) {
      return reply.code(400).send({ error: 'Validation failed', details: result.error.errors });
    }
    return reply.send(saveSettings(result.data));
  });
}
