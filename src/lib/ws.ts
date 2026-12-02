/** Resilient WS client: durable events, resume-by-last_seq, backoff. */
import { get, writable } from 'svelte/store';
import { authToken, serverUrl } from './config';

export interface KaiEvent {
  seq: number | null;
  type: string;
  payload: Record<string, unknown>;
  ts: string;
}

type Handler = (ev: KaiEvent) => void;
export type ConnState = 'connecting' | 'open' | 'closed';

export class KaiSocket {
  private ws: WebSocket | null = null;
  private handlers = new Map<string, Set<Handler>>();
  private lastSeq = 0;
  private closedByUser = false;
  private retryMs = 500;

  /** Reactive connection state for the UI indicator. */
  readonly state = writable<ConnState>('closed');

  connect(): void {
    const token = get(authToken);
    const base =
      get(serverUrl) || (typeof window !== 'undefined' ? window.location.origin : '');
    if (!token || !base) return;
    const wsUrl =
      base.replace(/^http/, 'ws').replace(/\/+$/, '') +
      `/ws?token=${encodeURIComponent(token)}&last_seq=${this.lastSeq}`;

    this.state.set('connecting');
    try {
      this.ws = new WebSocket(wsUrl);
    } catch {
      this.scheduleRetry();
      return;
    }

    this.ws.onopen = () => {
      this.retryMs = 500;
      this.state.set('open');
    };
    this.ws.onmessage = (msg) => {
      try {
        const ev = JSON.parse(msg.data as string) as KaiEvent;
        if (ev.seq !== null && ev.seq > this.lastSeq) this.lastSeq = ev.seq;
        this.handlers.get(ev.type)?.forEach((h) => h(ev));
        this.handlers.get('*')?.forEach((h) => h(ev));
      } catch {
        /* ignore malformed frames */
      }
    };
    this.ws.onclose = () => {
      this.state.set('closed');
      if (!this.closedByUser) this.scheduleRetry();
    };
  }

  private scheduleRetry(): void {
    const delay = this.retryMs;
    this.retryMs = Math.min(this.retryMs * 2, 15000);
    setTimeout(() => {
      if (!this.closedByUser) this.connect();
    }, delay);
  }

  on(type: string, handler: Handler): () => void {
    if (!this.handlers.has(type)) this.handlers.set(type, new Set());
    this.handlers.get(type)!.add(handler);
    return () => this.handlers.get(type)?.delete(handler);
  }

  disconnect(): void {
    this.closedByUser = true;
    this.ws?.close();
  }
}

export const socket = new KaiSocket();
