import { z } from 'zod';

export const CreateJobSchema = z.object({
  name: z.string().min(1).max(200),
  projectPath: z.string().min(1),
  resumeMode: z.enum(['continue', 'session_id']).default('continue'),
  sessionId: z.string().nullable().optional(),
  followUpPrompt: z.string().max(4000).nullable().optional(),
  autoResumeEnabled: z.boolean().default(true),
  overnightEligible: z.boolean().default(false),
  priority: z.number().int().min(1).max(10).default(5),
});

export const UpdateJobSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  projectPath: z.string().min(1).optional(),
  resumeMode: z.enum(['continue', 'session_id']).optional(),
  sessionId: z.string().nullable().optional(),
  followUpPrompt: z.string().max(4000).nullable().optional(),
  autoResumeEnabled: z.boolean().optional(),
  overnightEligible: z.boolean().optional(),
  priority: z.number().int().min(1).max(10).optional(),
});

export const UpdateSettingsSchema = z.object({
  claudeExecutable: z.string().min(1).optional(),
  fallbackResetDelayMinutes: z.number().int().min(1).max(1440).optional(),
  activeWindowStart: z.number().int().min(0).max(23).optional(),
  activeWindowEnd: z.number().int().min(1).max(24).optional(),
  maxConcurrentJobs: z.number().int().min(1).max(5).optional(),
  logRetentionCount: z.number().int().min(100).max(10000).optional(),
});

export const ReorderJobSchema = z.object({
  priority: z.number().int().min(1).max(10),
});

export const PaginationSchema = z.object({
  limit: z.coerce.number().int().min(1).max(500).default(100),
  after: z.coerce.number().int().optional(),
  runId: z.string().optional(),
});
