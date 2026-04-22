import type {
  Job,
  JobRun,
  JobLog,
  AppSettings,
  CreateJobInput,
  UpdateJobInput,
} from '../types/index.js';

const BASE = '/api';

async function request<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
    ...options,
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: res.statusText }));
    throw new ApiError(res.status, body.error ?? res.statusText, body.details);
  }

  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public details?: unknown
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

// ─── Jobs ─────────────────────────────────────────────────────────────────────

export const api = {
  jobs: {
    list: () => request<Job[]>('/jobs'),
    get: (id: string) => request<Job>(`/jobs/${id}`),
    create: (input: CreateJobInput) =>
      request<Job>('/jobs', { method: 'POST', body: JSON.stringify(input) }),
    update: (id: string, input: UpdateJobInput) =>
      request<Job>(`/jobs/${id}`, { method: 'PATCH', body: JSON.stringify(input) }),
    delete: (id: string) => request<void>(`/jobs/${id}`, { method: 'DELETE' }),

    start: (id: string) =>
      request<{ ok: boolean }>(`/jobs/${id}/start`, { method: 'POST' }),
    queue: (id: string) =>
      request<{ ok: boolean }>(`/jobs/${id}/queue`, { method: 'POST' }),
    stop: (id: string) =>
      request<{ ok: boolean }>(`/jobs/${id}/stop`, { method: 'POST' }),
    pause: (id: string) =>
      request<{ ok: boolean }>(`/jobs/${id}/pause`, { method: 'POST' }),
    resume: (id: string) =>
      request<{ ok: boolean }>(`/jobs/${id}/resume`, { method: 'POST' }),
  },

  runs: {
    list: (jobId: string) => request<JobRun[]>(`/jobs/${jobId}/runs`),
  },

  logs: {
    list: (jobId: string, opts: { limit?: number; after?: number; runId?: string } = {}) => {
      const params = new URLSearchParams();
      if (opts.limit) params.set('limit', String(opts.limit));
      if (opts.after) params.set('after', String(opts.after));
      if (opts.runId) params.set('runId', opts.runId);
      const qs = params.toString() ? `?${params}` : '';
      return request<JobLog[]>(`/jobs/${jobId}/logs${qs}`);
    },
    streamUrl: (jobId: string) => `${BASE}/jobs/${jobId}/logs/stream`,
  },

  queue: {
    list: () => request<Job[]>('/queue'),
    setPriority: (jobId: string, priority: number) =>
      request<Job>(`/queue/${jobId}/priority`, {
        method: 'PATCH',
        body: JSON.stringify({ priority }),
      }),
  },

  settings: {
    get: () => request<AppSettings>('/settings'),
    update: (input: Partial<AppSettings>) =>
      request<AppSettings>('/settings', { method: 'PATCH', body: JSON.stringify(input) }),
  },

  health: {
    check: () => request<{ ok: boolean; ts: number }>('/health'),
  },
};
