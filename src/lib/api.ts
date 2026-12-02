/** Typed API client for Kai-Server /api/v1.
 *
 * Contract lives in the Server's OpenAPI document; this file mirrors it by
 * hand in M0 and will be code-generated in M1 (openapi-typescript).
 */
import { get } from 'svelte/store';
import { authToken, serverUrl, type User } from './config';

export class ApiError extends Error {
  code: string;
  status: number;
  details: unknown;

  constructor(code: string, message: string, status: number, details?: unknown) {
    super(message);
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export interface SystemInfo {
  name: string;
  version: string;
  setup_complete: boolean;
  has_users: boolean;
}

export interface StoryList {
  items: unknown[];
  total: number;
}

function base(): string {
  const url = get(serverUrl) || (typeof window !== 'undefined' ? window.location.origin : '');
  return url.replace(/\/+$/, '');
}

async function request<T>(
  path: string,
  opts: { method?: string; body?: unknown; auth?: boolean } = {}
): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const token = get(authToken);
  if (opts.auth !== false && token) headers['Authorization'] = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(`${base()}${path}`, {
      method: opts.method ?? 'GET',
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined
    });
  } catch {
    throw new ApiError('unreachable', `Cannot reach Server at ${base()}`, 0);
  }

  let data: unknown = null;
  if (res.status !== 204) {
    try {
      data = await res.json();
    } catch {
      /* non-JSON body */
    }
  }

  if (!res.ok) {
    const err = (data as { error?: { code?: string; message?: string; details?: unknown } })
      ?.error;
    throw new ApiError(
      err?.code ?? `http_${res.status}`,
      err?.message ?? `Request failed (${res.status})`,
      res.status,
      err?.details
    );
  }
  return data as T;
}

export const api = {
  systemInfo: () => request<SystemInfo>('/api/v1/system/info', { auth: false }),

  login: (username: string, password: string) =>
    request<{ user: User; access_token: string | null }>('/api/v1/auth/login', {
      method: 'POST',
      body: { username, password, issue_token: true, token_name: 'pwa' },
      auth: false
    }),

  me: () => request<User>('/api/v1/auth/me'),

  logout: () => request<{ ok: boolean }>('/api/v1/auth/logout', { method: 'POST' }),

  stories: () => request<StoryList>('/api/v1/stories')
};
