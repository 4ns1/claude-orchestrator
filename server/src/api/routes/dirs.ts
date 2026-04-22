import type { FastifyInstance } from 'fastify';
import fs from 'fs';
import path from 'path';
import os from 'os';

/** Returns immediate subdirectories of a given path */
function listSubdirs(dirPath: string): string[] {
  try {
    const entries = fs.readdirSync(dirPath, { withFileTypes: true });
    return entries
      .filter((e) => e.isDirectory() && !e.name.startsWith('.'))
      .map((e) => path.join(dirPath, e.name))
      .sort();
  } catch {
    return [];
  }
}

/** Heuristic: common locations where Claude Code projects live */
function defaultBaseDirs(): string[] {
  const home = os.homedir();
  const desktop = path.join(home, 'Desktop');
  const candidates = [
    path.join(desktop, 'Claude Projects'),
    path.join(desktop, 'Claude Code'),
    path.join(home, 'Claude Projects'),
    path.join(home, 'Projects'),
    path.join(home, 'code'),
    desktop,
  ];
  return candidates.filter((p) => fs.existsSync(p));
}

export async function dirRoutes(app: FastifyInstance): Promise<void> {
  // List subdirectories of a path, or scan default locations
  app.get<{ Querystring: { path?: string } }>('/', async (req, reply) => {
    const requestedPath = req.query.path;

    if (requestedPath) {
      // Resolve ~ shorthand
      const resolved = requestedPath.startsWith('~')
        ? path.join(os.homedir(), requestedPath.slice(1))
        : requestedPath;

      if (!fs.existsSync(resolved)) {
        return reply.code(404).send({ error: 'Path not found' });
      }
      const stat = fs.statSync(resolved);
      if (!stat.isDirectory()) {
        return reply.code(400).send({ error: 'Not a directory' });
      }

      return reply.send({
        base: resolved,
        dirs: listSubdirs(resolved),
      });
    }

    // No path given — scan default locations
    const bases = defaultBaseDirs();
    const result: Array<{ base: string; dirs: string[] }> = [];

    for (const base of bases) {
      const dirs = listSubdirs(base);
      if (dirs.length > 0) {
        result.push({ base, dirs });
      }
    }

    return reply.send(result);
  });
}
