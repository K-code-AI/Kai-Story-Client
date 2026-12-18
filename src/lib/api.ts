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
  /** Where the Server's own admin door is, in the Server's words. */
  admin_url: string;
}

export interface StoryProgress {
  chapter: number;
  chapter_title: string | null;
  scene: number;
  /** The open scene's row id — the row art is asked for. Null between beats. */
  scene_id: number | null;
  scene_title: string | null;
  scene_location: string | null;
  /** The scene's background, or null for "nothing drawn for this beat yet". */
  scene_background_ref: string | null;
  /** The newest picture filed for this story, whatever slot drew it. */
  latest_art_ref: string | null;
  latest_art_slot: string | null;
  turns: number;
}

/** One render, from the ask to the picture. */
export interface PictureJob {
  id: string;
  kind: string;
  prompt: string;
  subject: Record<string, number | string>;
  style: string;
  shape: string;
  /** The number that makes this picture repeatable. Chosen by Kai unless asked. */
  seed: number | null;
  status: 'running' | 'complete' | 'failed' | 'cancelled';
  /** ComfyUI's own step counter, in the Server's words. */
  progress: { state?: string | null; stage?: string | null; percent?: number | null };
  media_ref: string | null;
  /** Where the finished picture was filed, e.g. "background of scene “The quay”". */
  attached: string | null;
  error: string | null;
  error_code: string | null;
  elapsed: number;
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
  genre: string | null;
  tags: string[];
  /** A `data:` ref into the Server's storage; null until a cover exists. */
  cover_image: string | null;
  /** Kai draws the scene on screen when a turn ends, unless this says otherwise. */
  auto_art: boolean;
  /** Null on responses that did not compute it (a fresh save, a patch). */
  progress: StoryProgress | null;
  /** On the shelf every other account can browse. Never by accident. */
  published: boolean;
  /** When it went up. Kept after a take-down: removed is not the same as never. */
  published_at: string | null;
}

/** Whose telling this story branched from, or null if it is entirely yours. */
export interface StoryOrigin {
  story_id: number;
  title: string;
  creator: string;
}

/** A card on the shelf. The pages of a shared story stay with their author. */
export interface DiscoverItem {
  id: number;
  title: string;
  premise: string | null;
  genre: string | null;
  tags: string[];
  cover_image: string | null;
  creator: string;
  turns: number;
  published_at: string | null;
  /** Yours, shown the same way a stranger sees it. */
  mine: boolean;
}

export interface DiscoverList {
  items: DiscoverItem[];
  total: number;
  /** Only the genres the shelf actually holds, biggest first. */
  genres: { genre: string; count: number }[];
}

/** What Kai would draw for a story between turns, and why it would not. */
export interface AutoPlan {
  story_id: number;
  /** `scene` | `cover` | `portrait` — the slot this answer is about. */
  slot: string | null;
  /** The scene the chosen slot belongs to. A cover belongs to none. */
  scene_id: number | null;
  /** True when a turn ending right now would start a render somewhere. */
  will_draw: boolean;
  /** `would_draw` | `drawing` | `already_drawn` | `engine_offline` | `no_checkpoint` | ... */
  reason: string;
  /** Why the slot is empty, in the Server's own words. */
  message: string | null;
  /** The words Kai would send for this scene, if it would send any. */
  prompt: string | null;
  /** The job id for this slot, so a page can tell a render from a refusal. */
  job: string | null;
  /** This scene's own answer, which a cover winning the turn does not rewrite. */
  scene: {
    scene_id: number | null;
    job: string | null;
    reason: string;
    message: string | null;
    will_draw: boolean;
  };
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
  /** Pictures filed for this exchange, in the order they landed. */
  art: { ref: string; slot: string }[];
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
  /** On the shelf right now. A card that is quietly shared is a privacy bug. */
  published: boolean;
  published_at: string | null;
  /** Whose card this one was copied from, on the detail answer only. */
  origin?: CharacterOrigin | null;
  created_at: string;
  updated_at: string;
}

export interface CharacterOrigin {
  character_id: number;
  name: string;
  creator: string | null;
}

/** One tile on the character shelf: a face, a name, a line about them. */
export interface CharacterTile {
  id: number;
  name: string;
  summary: string | null;
  tags: string[];
  portrait: string | null;
  creator: string;
  published_at: string | null;
  mine: boolean;
}

export interface CharacterShelf {
  items: CharacterTile[];
  total: number;
  /** Only the tags with something under them, so no chip leads to nothing. */
  tags: { tag: string; count: number }[];
}

/** The whole card, as the Server hands it to somebody who did not write it. */
export interface SharedCharacterCard {
  id: number;
  name: string;
  summary: string | null;
  personality: string | null;
  appearance: string | null;
  greeting: string | null;
  example_dialogs: string | null;
  stats: Record<string, string | number>;
  tags: string[];
  portrait: string | null;
  creator: string | null;
  /** You already added this one. The button can say so instead of offering. */
  added: boolean;
}

export interface AddedCharacter {
  character: Character;
  already: boolean;
  credit: CharacterOrigin;
  message: string;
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
  /** What the card is: a person to talk with, or a world to play in. */
  kind: 'character' | 'scenario';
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

/**
 * One importable thing inside a folder. A card that carries its lorebook is one
 * row and two parts, which is why `duplicates` is a list: the card can be one you
 * already own while the book inside it is one you have never seen.
 */
export interface ArchiveRow {
  path: string;
  name: string;
  kind: 'character' | 'world' | 'character + world';
  size: number;
  spec?: string;
  entries?: number;
  constants?: number;
  keyed?: number;
  disabled?: number;
  notes?: string[];
  duplicates: { kind: 'character' | 'world'; id?: number; name: string; where: string }[];
  already_here: boolean;
}

export interface ArchivePreview {
  token: string;
  expires_in: number;
  archive: string | null;
  counts: {
    characters: number;
    worlds: number;
    lore_entries: number;
    already_here: number;
    passed_over: number;
  };
  items: ArchiveRow[];
  skipped: { path: string; reason: string }[];
  skipped_total: number;
}

export interface ArchiveImportResult {
  characters: number;
  worlds: number;
  lore_entries: number;
  already_there: number;
  passed_over: number;
  created: { name: string; kind: string; id: number; entries?: number; carried_by?: string }[];
  created_total: number;
  message: string;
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
    character_id?: number;
    world_id?: number;
  }) =>
    request<{ story: StorySummary; opening: StoryTurn }>('/api/v1/stories', {
      method: 'POST',
      body
    }),

  story: (id: number) =>
    request<{ story: StorySummary; turns: StoryTurn[]; origin: StoryOrigin | null }>(
      `/api/v1/stories/${id}`
    ),

  addTurn: (id: number, action: string | null) =>
    request<{ turn: StoryTurn }>(`/api/v1/stories/${id}/turns`, {
      method: 'POST',
      body: { action }
    }),

  /** Put the card on the shelf. The answer says, in the Server's words, what shared. */
  publishStory: (id: number) =>
    request<StorySummary & { message: string }>(`/api/v1/stories/${id}/publish`, {
      method: 'POST'
    }),

  unpublishStory: (id: number) =>
    request<StorySummary & { message: string }>(`/api/v1/stories/${id}/publish`, {
      method: 'DELETE'
    }),

  /** Erase the story — turns, scenes and memories with it. The shelf's way back. */
  deleteStory: (id: number) =>
    request<{ ok: boolean }>(`/api/v1/stories/${id}`, { method: 'DELETE' }),

  discover: (filters: { genre?: string; tag?: string; q?: string; sort?: string } = {}) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value);
    const query = params.toString();
    return request<DiscoverList>(`/api/v1/discover${query ? `?${query}` : ''}`);
  },

  /** Tap a tile: start your own telling of somebody's shared setup. */
  startFromShared: (id: number) =>
    request<{ story: StorySummary; opening: StoryTurn; credit: StoryOrigin }>(
      `/api/v1/discover/${id}/play`,
      { method: 'POST' }
    ),

  /** Put a character card on the shelf. A character is the thing meant to travel. */
  publishCharacter: (id: number) =>
    request<Character & { message: string }>(`/api/v1/characters/${id}/publish`, {
      method: 'POST'
    }),

  unpublishCharacter: (id: number) =>
    request<Character & { message: string }>(`/api/v1/characters/${id}/publish`, {
      method: 'DELETE'
    }),

  discoverCharacters: (
    filters: { tag?: string; q?: string; sort?: string } = {}
  ) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value);
    const query = params.toString();
    return request<CharacterShelf>(`/api/v1/discover/characters${query ? `?${query}` : ''}`);
  },

  /** The whole card, read by somebody who has not added her yet. */
  sharedCharacter: (id: number) =>
    request<SharedCharacterCard>(`/api/v1/discover/characters/${id}`),

  /** Copy a shared card into your own library, where you can edit it. */
  addSharedCharacter: (id: number) =>
    request<AddedCharacter>(`/api/v1/discover/characters/${id}/add`, {
      method: 'POST'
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

  confirmImport: (token: string, force = false, kind?: 'character' | 'scenario') =>
    request<
      | (Character & { kind: 'character'; card?: { spec: string; unacted: string[]; warnings: string[] } })
      | { id: number; name: string; kind: 'scenario'; card?: { spec: string; unacted: string[]; warnings: string[] } }
    >('/api/v1/characters/import/confirm', { method: 'POST', body: { token, force, kind } }),

  /** No card, no premise: describe a mood and Kai invents the start. */
  generateStart: (body: {
    vibe?: string;
    tone?: string;
    genre?: string;
    setting?: string;
    role?: string;
  }) =>
    request<{ story: StorySummary; opening: StoryTurn }>('/api/v1/stories/generate-start', {
      method: 'POST',
      body
    }),

  deleteCharacter: (id: number) =>
    request<{ ok: boolean }>(`/api/v1/characters/${id}`, { method: 'DELETE' }),

  worlds: () => request<{ worlds: World[] }>('/api/v1/worlds'),

  world: (id: number) => request<World>(`/api/v1/worlds/${id}`),

  createWorld: (body: WorldIn) =>
    request<World>('/api/v1/worlds', { method: 'POST', body }),

  updateWorld: (id: number, body: WorldIn) =>
    request<World>(`/api/v1/worlds/${id}`, { method: 'PUT', body }),

  deleteWorld: (id: number) => request<{ ok: boolean }>(`/api/v1/worlds/${id}`, { method: 'DELETE' }),

  /**
   * Put a setting on the shelf. The answer carries the Server's own sentence
   * about what left the house, because with a world that is a lorebook and its
   * trigger words — not a thing to paraphrase from memory in a page.
   */
  publishWorld: (id: number) =>
    request<World & { message: string }>(`/api/v1/worlds/${id}/publish`, { method: 'POST' }),

  unpublishWorld: (id: number) =>
    request<World & { message: string }>(`/api/v1/worlds/${id}/publish`, { method: 'DELETE' }),

  discoverWorlds: (filters: { tag?: string; q?: string; sort?: string } = {}) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value);
    const query = params.toString();
    return request<WorldShelf>(`/api/v1/discover/worlds${query ? `?${query}` : ''}`);
  },

  /** The whole setting — rules, level, every lore entry — before you add it. */
  sharedWorld: (id: number) => request<SharedWorld>(`/api/v1/discover/worlds/${id}`),

  /** Copy a shared setting, book and all, into your own library. */
  addSharedWorld: (id: number) =>
    request<AddedWorld>(`/api/v1/discover/worlds/${id}/add`, { method: 'POST' }),

  addLore: (worldId: number, body: LoreIn) =>
    request<LoreEntry>(`/api/v1/worlds/${worldId}/lore`, { method: 'POST', body }),

  /** A whole entry, not a patch: send the fields you want it to have. */
  updateLore: (worldId: number, entryId: number, body: LoreIn) =>
    request<LoreEntry>(`/api/v1/worlds/${worldId}/lore/${entryId}`, { method: 'PUT', body }),

  deleteLore: (worldId: number, entryId: number) =>
    request<{ ok: boolean }>(`/api/v1/worlds/${worldId}/lore/${entryId}`, { method: 'DELETE' }),

  /** Read a World Info file and ask what is in it. Nothing is written until confirm. */
  importLorebook: (file_b64: string, filename: string) =>
    request<LoreImportPreview>('/api/v1/worlds/import', {
      method: 'POST',
      body: { file_b64, filename }
    }),

  confirmLoreImport: (token: string, world_id: number | null = null, force = false) =>
    request<ImportedWorld>('/api/v1/worlds/import/confirm', {
      method: 'POST',
      body: { token, world_id, force }
    }),

  /**
   * Read a whole folder — somebody's `characters/` and `worlds/` in one zip — and
   * ask what is in it. Nothing is written until `confirmArchiveImport`, and what
   * comes back is a manifest rather than one preview, because a folder is not one
   * file and the reason a file was left out is the part a person needs.
   */
  importArchive: (file_b64: string, filename: string) =>
    request<ArchivePreview>('/api/v1/migration/import', {
      method: 'POST',
      body: { file_b64, filename }
    }),

  confirmArchiveImport: (token: string, force = false) =>
    request<ArchiveImportResult>('/api/v1/migration/import/confirm', {
      method: 'POST',
      body: { token, force }
    }),

  /** The authoritative document, plus the exact text the GM is shown. */
  state: (storyId: number) => request<StoryStateDoc>(`/api/v1/stories/${storyId}/state`),

  /** The server rolls; naming a skill takes the modifier off the sheet. */
  check: (storyId: number, body: { dc: number; skill?: string; bonus?: number }) =>
    request<{ status: string; reason: string | null; result: CheckResult | null }>(
      `/api/v1/stories/${storyId}/checks`,
      { method: 'POST', body }
    ),

  /** Ask for a picture. `subject` is where it lands when it finishes. */
  generatePicture: (body: {
    prompt: string;
    style?: string;
    shape?: string;
    checkpoint?: string;
    subject?: Record<string, number | string>;
  }) =>
    request<{ job: PictureJob }>('/api/v1/images/generate', {
      method: 'POST',
      body
    }),

  pictureJob: (id: string) =>
    request<{ job: PictureJob }>(`/api/v1/images/jobs/${encodeURIComponent(id)}`),

  /** What Kai would draw for this story between turns, and why it would not.
   *
   * Reading the decision is free and starts nothing, which is the point: an
   * empty picture slot should come with a reason, not with a shrug.
   */
  autoPlan: (storyId: number) =>
    request<AutoPlan>(`/api/v1/images/auto?story_id=${storyId}`),

  /** Switch between-turn drawing for one story. */
  setAutoArt: (storyId: number, auto_art: boolean) =>
    request<StorySummary>(`/api/v1/stories/${storyId}`, { method: 'PATCH', body: { auto_art } }),

  cancelPictureJob: (id: string) =>
    request<{ job: PictureJob }>(`/api/v1/images/jobs/${encodeURIComponent(id)}/cancel`, {
      method: 'POST'
    }),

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
/** One entry in a setting: what Kai is told about a place, a name, a rule. */
export interface LoreEntry {
  id: number;
  title: string;
  content: string;
  tags: string[];
  pinned: boolean;
  /** The words that put this entry in front of Kai. Empty means background. */
  keys: string[];
  constant: boolean;
  enabled: boolean;
  sort_order: number;
  /** Kept exactly as an imported book wrote it; Kai does not act on it. */
  position: string | null;
  depth: number | null;
  /** Field names the file carried that Kai records but does not honour. */
  unmodelled: string[];
}

/** A reusable setting, and the lore that travels with it. */
export interface World {
  id: number;
  name: string;
  description: string | null;
  rules: string | null;
  tech_level: string | null;
  magic_level: string | null;
  tags: string[];
  /** Out on the shelf right now. Same reason as a shared card. */
  published: boolean;
  published_at: string | null;
  /** Whose setting this one was copied from, on the detail answer only. */
  origin?: WorldOrigin | null;
  created_at: string;
  updated_at: string;
  lore: LoreEntry[];
  /** On a list, where the entries themselves are not sent. */
  lore_count?: number;
}

/** Whose setting this one was copied from, on the detail answer only. */
export interface WorldOrigin {
  world_id: number;
  name: string;
  creator: string | null;
}

/** One tile on the world shelf: a name, a line, and how much lore is behind it. */
export interface WorldTile {
  id: number;
  name: string;
  summary: string | null;
  tags: string[];
  creator: string;
  /** Entries in the book. The number that tells a stub from a campaign. */
  entries: number;
  published_at: string | null;
  mine: boolean;
}

export interface WorldShelf {
  items: WorldTile[];
  total: number;
  tags: { tag: string; count: number }[];
}

/**
 * A shared setting as a stranger reads it. The entries carry no ids of their
 * own — they point into the author's library, and what you can edit is the copy
 * you are about to be given — and nothing about the file they came from.
 */
export interface SharedWorld {
  id: number;
  name: string;
  description: string | null;
  rules: string | null;
  tech_level: string | null;
  magic_level: string | null;
  tags: string[];
  entries: Omit<LoreEntry, 'id' | 'unmodelled'>[];
  creator: string | null;
  added: boolean;
}

export interface AddedWorld {
  world: World;
  already: boolean;
  credit: WorldOrigin;
  message: string;
}

export interface WorldIn {
  name: string;
  description?: string | null;
  rules?: string | null;
  tech_level?: string | null;
  magic_level?: string | null;
  tags?: string[];
}

export interface LoreIn {
  title: string;
  content: string;
  tags?: string[];
  pinned?: boolean;
  keys?: string[];
  constant?: boolean;
  enabled?: boolean;
  sort_order?: number;
}

/** What POST /worlds/import says a lorebook holds, before anybody agrees to it. */
export interface LoreImportPreview {
  token: string;
  expires_in: number;
  is_duplicate: boolean;
  duplicate_of: { id: number; name: string } | null;
  preview: {
    origin: string;
    name: string;
    description: string | null;
    tags: string[];
    entries: number;
    constants: number;
    keyed: number;
    disabled: number;
    scan_depth: number | null;
    token_budget: number | null;
    sample: { title: string; keys: string[]; constant: boolean; enabled: boolean; characters: number }[];
    unacted: string[];
    warnings: string[];
  };
}

export type ImportedWorld = World & {
  imported: {
    entries: number;
    already_there: number;
    origin: string;
    unacted: string[];
    warnings: string[];
  };
};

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


/** Pictures held in the Server's storage.
 *
 * A `data:...` ref is not a URL. The Server answers `/api/v1/media` only for a
 * request carrying the same bearer token as everything else — a picture address
 * that works with no header is an address that also works in somebody else's
 * browser history, and these are characters' faces — so the Client fetches the
 * bytes and shows an object URL instead.
 *
 * One fetch per reference for the life of the session: the cast list re-renders
 * on every keystroke of its filter, and a miss is cached as firmly as a hit, so
 * a character whose art did not survive an import stops being asked for on every
 * navigation. Object URLs are released together on sign-out rather than when a
 * component goes away — releasing earlier can pull a picture out from under a
 * tile that is still on screen, and a session's worth of portraits is a few
 * megabytes on a machine that is also holding a model.
 */
const pictureCache = new Map<string, Promise<string | null>>();

/** The picture behind a ref, or null for "no art" — which is not an error. */
export function pictureUrl(ref: string | null | undefined): Promise<string | null> | null {
  if (!ref) return null;
  const key = `${base()}|${ref}`;
  const known = pictureCache.get(key);
  if (known) return known;
  // A miss is not a fact about the picture, it is a fact about this moment: a
  // server mid-restart answers a null once and the picture is there a second
  // later. Caching that null would keep the letter tile on screen for the whole
  // page load, so a null is dropped from the cache and the next ask tries again.
  const pending = fetchPicture(ref).then((resolved) => {
    if (resolved === null) pictureCache.delete(key);
    return resolved;
  });
  pictureCache.set(key, pending);
  return pending;
}

async function fetchPicture(ref: string): Promise<string | null> {
  const token = get(authToken);
  try {
    const res = await fetch(`${base()}/api/v1/media?ref=${encodeURIComponent(ref)}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    });
    if (!res.ok) return null;
    const blob = await res.blob();
    // The Server names the type from the bytes, so a hit is always an image.
    if (!blob.type.startsWith('image/')) return null;
    return URL.createObjectURL(blob);
  } catch {
    return null; // offline, or the Server is restarting: the tile is the answer
  }
}

/** Drop every cached picture. Called when this browser stops being you. */
export function forgetPictures(): void {
  const held = [...pictureCache.values()];
  pictureCache.clear();
  for (const p of held) {
    void p.then((url) => {
      if (url) URL.revokeObjectURL(url);
    });
  }
}
