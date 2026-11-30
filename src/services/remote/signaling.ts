import { io, type Socket } from 'socket.io-client';
import { WS_URL, getAccessToken } from './config';
import type {
  AcceptedPayload,
  Ack,
  EndedPayload,
  IncomingRequest,
  PermissionsPayload,
  SignalData,
  SignalPayload,
} from './types';

interface ServerEvents {
  'remote:incoming': IncomingRequest;
  'remote:accepted': AcceptedPayload;
  'remote:permissions': PermissionsPayload;
  'remote:ended': EndedPayload;
}

type Handler<T> = (payload: T) => void;

const ACK_TIMEOUT_MS = 10_000;

/**
 * Socket.IO client for the `/remote` namespace. Signals are buffered per session
 * until a consumer subscribes, so an early offer is never lost.
 */
export class RemoteSignaling {
  readonly socket: Socket;
  private signalHandlers = new Map<string, Handler<SignalData>>();
  private signalBuffer = new Map<string, SignalData[]>();

  constructor(token: string) {
    this.socket = io(`${WS_URL.replace(/\/$/, '')}/remote`, {
      auth: { token },
      transports: ['websocket'],
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 8000,
    });
    this.socket.on('remote:signal', (p: SignalPayload) => {
      const h = this.signalHandlers.get(p.sessionId);
      if (h) h(p.signal);
      else {
        const buf = this.signalBuffer.get(p.sessionId) ?? [];
        buf.push(p.signal);
        this.signalBuffer.set(p.sessionId, buf.slice(-200));
      }
    });
  }

  get connected(): boolean {
    return this.socket.connected;
  }

  on<K extends keyof ServerEvents>(event: K, handler: Handler<ServerEvents[K]>): () => void {
    const h = handler as (...args: unknown[]) => void;
    this.socket.on(event as string, h);
    return () => {
      this.socket.off(event as string, h);
    };
  }

  onConnectionChange(handler: (connected: boolean) => void): () => void {
    const up = () => handler(true);
    const down = () => handler(false);
    this.socket.on('connect', up);
    this.socket.on('disconnect', down);
    this.socket.on('connect_error', down);
    return () => {
      this.socket.off('connect', up);
      this.socket.off('disconnect', down);
      this.socket.off('connect_error', down);
    };
  }

  onSignal(sessionId: string, handler: Handler<SignalData>): () => void {
    this.signalHandlers.set(sessionId, handler);
    const pending = this.signalBuffer.get(sessionId);
    if (pending) {
      this.signalBuffer.delete(sessionId);
      pending.forEach((s) => handler(s));
    }
    return () => {
      if (this.signalHandlers.get(sessionId) === handler) this.signalHandlers.delete(sessionId);
    };
  }

  clearSession(sessionId: string): void {
    this.signalHandlers.delete(sessionId);
    this.signalBuffer.delete(sessionId);
  }

  private emitAck<T>(event: string, payload: unknown): Promise<{ ok: true } & T> {
    return new Promise((resolve, reject) => {
      if (!this.socket.connected) {
        reject(new Error('Sin conexión con el servidor de señalización'));
        return;
      }
      this.socket.timeout(ACK_TIMEOUT_MS).emit(event, payload, (err: Error | null, res: Ack<T>) => {
        if (err) reject(new Error('El servidor no respondió a tiempo'));
        else if (!res || res.ok !== true) reject(new Error((res as { error?: string })?.error || 'Error desconocido'));
        else resolve(res);
      });
    });
  }

  request(ticketId: string) {
    return this.emitAck<{ sessionId: string }>('remote:request', { ticketId });
  }
  accept(sessionId: string, allowControl: boolean) {
    return this.emitAck('remote:accept', { sessionId, allowControl });
  }
  reject(sessionId: string) {
    return this.emitAck('remote:reject', { sessionId });
  }
  signal(sessionId: string, signal: SignalData) {
    return this.emitAck('remote:signal', { sessionId, signal });
  }
  permissions(sessionId: string, allowControl: boolean) {
    return this.emitAck('remote:permissions', { sessionId, allowControl });
  }
  end(sessionId: string, reason?: string) {
    return this.emitAck('remote:end', { sessionId, reason });
  }

  close(): void {
    this.socket.removeAllListeners();
    this.socket.disconnect();
    this.signalHandlers.clear();
    this.signalBuffer.clear();
  }
}

export function createSignaling(): RemoteSignaling | null {
  const token = getAccessToken();
  return token ? new RemoteSignaling(token) : null;
}
