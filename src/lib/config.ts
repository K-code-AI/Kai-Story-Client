/** Client-side persisted config: which Server we talk to + our credentials. */
import { browser } from '$app/env';
import { writable } from 'svelte/store';

function persisted<T>(key: string, initial: T) {
  const { subscribe, set, update } = writable<T>(initial);
  return {
    subscribe,
    set,
    update,
    load() {
      if (!browser) return;
      try {
        const raw = localStorage.getItem(key);
        if (raw !== null) set(JSON.parse(raw) as T);
      } catch {
        /* corrupted storage falls back to default */
      }
    },
    save(value: T) {
      if (!browser) return;
      localStorage.setItem(key, JSON.stringify(value));
    }
  };
}

export interface User {
  id: number;
  username: string;
  role: string;
  disabled: boolean;
}

const DEFAULT_SERVER = browser ? window.location.origin : '';

export const serverUrl = persisted<string>('kai_server', DEFAULT_SERVER);
export const authToken = persisted<string | null>('kai_token', null);
export const currentUser = persisted<User | null>('kai_user', null);

/** Call once on app start. */
export function loadConfig(): void {
  serverUrl.load();
  authToken.load();
  currentUser.load();
}

export function clearSession(): void {
  authToken.set(null);
  authToken.save(null);
  currentUser.set(null);
  currentUser.save(null);
}

export function saveSession(token: string, user: User): void {
  authToken.set(token);
  authToken.save(token);
  currentUser.set(user);
  currentUser.save(user);
}
