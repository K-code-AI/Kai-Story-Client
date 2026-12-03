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

export interface StoryProgress {
  chapter: number;
  chapter_title: string | null;
  scene: number;
  scene_title: string | null;
  scene_location: string | null;
  turns: number;
}

export interface StorySummary {
  id: number;
  title: string;
  premise: string | null;
  character_name: string | null;
  tone: string | null;
  status: string;
  created_at: string;
  updated_at: string;
  last_line: string | null;
  /** Null on responses that did not compute it (a fresh save, a patch). */
  progress: StoryProgress | null;
}

export interface StoryList {
  items: StorySummary[];
  total: number;
}

export interface StoryTurn {
  id: number;
  seq: number;
  scene_id: number | null;
  user_input: string | null;
  narrative: string;
  choices: string[];
  model: string | null;
  created_at: string;
}

export interface Character {
  id: number;
  name: string;
  summary: string | null;
  personality: string | null;
  appearance: string | null;
  greeting: string | null;
  example_dialogs: string | null;
  stats: Record<string, string | number>;
  portrait_ref: string | null;
  tags: string[];
  source: string;
  created_at: string;
  updated_at: string;
}

/** What POST /characters/import says a card file holds. */
export interface CardPreview {
  spec: string;
  spec_version: string;
  name: string;
  nickname: string;
  creator: string;
  character_version: string;
  summary: string;
  personality: string;
  greeting: string;
  tags: string[];
  /** Fields this card carries that Kai has nowhere to put. */
  unacted: string[];
  warnings: string[];
}

export interface ImportPreview {
  token: string;
  expires_in: number;
  is_duplicate: boolean;
  duplicate_of: { id: number; name: string } | null;
  preview: CardPreview;
}

export type ExportFormat = 'png-card-v3' | 'png-card-v2' | 'json';

/** The story's own numbers, copied from the character once and then its own. */
export interface StoryStateDoc {
  revision: number;
  state: {
    stats: Record<string, number>;
    inventory: { name: string; qty: number }[];
    quests: { name: string; note: string | null; status: string }[];
    checks: CheckResult[];
  };
  block: string;
  ops: string[];
}

export interface CheckResult {
  skill: string | null;
  /** Where the modifier came from: the sheet, nothing written down, or no skill. */
  source?: 'sheet' | 'untrained' | 'none';
  stat?: string | null;
  skill_value?: number;
  circumstance?: number;
  bonus_requested?: number;
  note?: string;
  dc: number;
  bonus: number;
  expression: string;
  rolls: number[];
  total: number;
  success: boolean;
}

export interface Memory {
  id: number;
  kind: string;
  text: string;
  importance: number;
  pinned: boolean;
  /** `model` when Kai decided it mattered, `player` when you typed it. */
  source: string;
  turn_id: number | null;
  embedded: boolean;
  created_at: string | null;
  updated_at: string | null;
}

export interface MemoryResult {
  status: string;
  reason?: string;
  memory: Memory | null;
}

export interface MemoryContext {  query: string;
  block: string;
  budget: number;
  /** Rows in the store, rows that made the cut, tokens the block costs. */
  store: number;
  used: number;
  approx_tokens: number;
  index: string;
  embedded: boolean;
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

  stories: () => request<StoryList>('/api/v1/stories'),

  createStory: (body: {
    title: string;
    premise?: string;
    character_name?: string;
    tone?: string;
  }) =>
    request<{ story: StorySummary; opening: StoryTurn }>('/api/v1/stories', {
      method: 'POST',
      body
    }),

  story: (id: number) =>
    request<{ story: StorySummary; turns: StoryTurn[] }>(`/api/v1/stories/${id}`),

  addTurn: (id: number, action: string | null) =>
    request<{ turn: StoryTurn }>(`/api/v1/stories/${id}/turns`, {
      method: 'POST',
      body: { action }
    }),

  archiveStory: (id: number) =>
    request<{ ok: boolean }>(`/api/v1/stories/${id}/archive`, { method: 'POST' }),

  characters: () => request<{ characters: Character[] }>('/api/v1/characters'),

  character: (id: number) => request<Character>(`/api/v1/characters/${id}`),

  /** Read a card file and ask what is in it. Nothing is written until confirm. */
  importCard: (file_b64: string, filename: string) =>
    request<ImportPreview>('/api/v1/characters/import', {
      method: 'POST',
      body: { file_b64, filename }
    }),

  confirmImport: (token: string, force = false) =>
    request<Character & { card?: { spec: string; unacted: string[]; warnings: string[] } }>(
      '/api/v1/characters/import/confirm',
      { method: 'POST', body: { token, force } }
    ),

  deleteCharacter: (id: number) =>
    request<{ ok: boolean }>(`/api/v1/characters/${id}`, { method: 'DELETE' }),

  /** The authoritative document, plus the exact text the GM is shown. */
  state: (storyId: number) => request<StoryStateDoc>(`/api/v1/stories/${storyId}/state`),

  /** The server rolls; naming a skill takes the modifier off the sheet. */
  check: (storyId: number, body: { dc: number; skill?: string; bonus?: number }) =>
    request<{ status: string; reason: string | null; result: CheckResult | null }>(
      `/api/v1/stories/${storyId}/checks`,
      { method: 'POST', body }
    ),

  memories: (storyId: number, q?: string) =>
    request<{ memories: Memory[]; total: number; kinds: string[]; index: Record<string, unknown> }>(
      `/api/v1/stories/${storyId}/memories${q ? `?q=${encodeURIComponent(q)}` : ''}`
    ),

  remember: (storyId: number, body: { text: string; kind?: string; importance?: number }) =>
    request<MemoryResult>(`/api/v1/stories/${storyId}/memories`, { method: 'POST', body }),

  patchMemory: (storyId: number, memoryId: number, body: { pinned?: boolean }) =>
    request<MemoryResult>(`/api/v1/stories/${storyId}/memories/${memoryId}`, {
      method: 'PATCH',
      body
    }),

  forgetMemory: (storyId: number, memoryId: number) =>
    request<MemoryResult>(`/api/v1/stories/${storyId}/memories/${memoryId}`, {
      method: 'DELETE'
    }),

  /** The literal block the next turn would be sent, for this query. */
  memoryContext: (storyId: number, q = '') =>
    request<MemoryContext>(
      `/api/v1/stories/${storyId}/memory/context?q=${encodeURIComponent(q)}`
    )
};

/** Reads a picked file into the base64 the import endpoint wants. */
export async function fileToBase64(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = '';
  // Chunks, because String.fromCharCode(...bytes) blows the stack on a 20 MB card.
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

/**
 * Downloads a card export. This cannot be a plain link: the Server wants an
 * Authorization header, and a link navigates without one.
 */
export async function downloadCard(id: number, format: ExportFormat): Promise<void> {
  const token = get(authToken);
  let res: Response;
  try {
    res = await fetch(`${base()}/api/v1/characters/${id}/export?format=${format}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    });
  } catch {
    throw new ApiError('unreachable', `Cannot reach Server at ${base()}`, 0);
  }
  if (!res.ok) {
    const err = await res.json().catch(() => null);
    throw new ApiError(
      (err as { error?: { code?: string } })?.error?.code ?? `http_${res.status}`,
      (err as { error?: { message?: string } })?.error?.message ?? `Export failed (${res.status})`,
      res.status
    );
  }
  const disposition = res.headers.get('content-disposition') ?? '';
  const named = /filename="?([^";]+)"?/.exec(disposition);
  const url = URL.createObjectURL(await res.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = named?.[1] ?? `character.${format === 'json' ? 'json' : 'png'}`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

