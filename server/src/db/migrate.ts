#!/usr/bin/env tsx
/** Standalone migration runner — called via `npm run db:migrate` */
import { initDb, runMigrations, closeDb } from './database.js';

initDb();
runMigrations();
closeDb();
console.log('Migration complete.');
