import { fetchIceServers } from './config';
import { Store } from './emitter';
import { acquireHostCapture, type HostCapture } from './hostCapture';
import { isNative, nativeRemote } from './native';
import { RemotePeer } from './peer';
import type { RemoteSignaling } from './signaling';
import type { ControlEvent, HostEvent, IncomingRequest, PeerState } from './types';

export interface HostSessionState {
  sessionId: string;
  ticketId: string;
  ticketTitulo: string;
  viewer: IncomingRequest['viewer'];
  allowControl: boolean;
  state: PeerState;
  captureMode: HostCapture['mode'] | null;
  startedAt: number;
  error: string | null;
}

const CAPTURE_FPS = 15;
const CAPTURE_MAX_WIDTH = 1920;

/** Host side (the user sharing the screen). Created only after the user clicks "Aceptar". */
export class HostSession {
  readonly store: Store<HostSessionState>;
  private peer: RemotePeer | null = null;
  private dc: RTCDataChannel | null = null;
  private capture: HostCapture | null = null;
  private displayCount = 1;
  private ended = false;
  private restartTimer: ReturnType<typeof setTimeout> | null = null;
  onEnded?: (reason: string) => void;

  constructor(
    private signaling: RemoteSignaling,
    request: IncomingRequest,
    allowControl: boolean,
    private displayId?: number,
  ) {
    this.store = new Store<HostSessionState>({
      sessionId: request.sessionId,
      ticketId: request.ticketId,
      ticketTitulo: request.ticketTitulo,
      viewer: request.viewer,
      allowControl: allowControl && isNative(),
      state: 'connecting',
      captureMode: null,
      startedAt: Date.now(),
      error: null,
    });
  }

  get sessionId(): string {
    return this.store.get().sessionId;
  }

  /** Arms the native session (Rust gate), tells the server, then captures and offers. */
  async start(): Promise<void> {
    const { sessionId, allowControl } = this.store.get();
    try {
      if (isNative()) {
        const displays = await nativeRemote.getDisplays().catch(() => []);
        this.displayCount = Math.max(1, displays.length);
        await nativeRemote.beginSession(sessionId, allowControl, this.displayId);
      }
      await this.signaling.accept(sessionId, allowControl);
      const [iceServers, capture] = await Promise.all([
        fetchIceServers(),
        acquireHostCapture({
          fps: CAPTURE_FPS,
          maxWidth: CAPTURE_MAX_WIDTH,
          displayId: this.displayId,
          displayCount: this.displayCount,
        }),
      ]);
      if (this.ended) {
        capture.stop();
        return;
      }
      this.capture = capture;
      capture.onEnded = () => void this.end('ended_by_host');
      this.store.set({ captureMode: capture.mode });

      const peer = new RemotePeer({
        sessionId,
        signaling: this.signaling,
        iceServers,
        onState: (state) => this.onPeerState(state),
      });
      this.peer = peer;
      peer.onFailed = () => void peer.createAndSendOffer(true).catch(() => undefined);
      capture.stream.getVideoTracks().forEach((t) => {
        t.contentHint = 'detail';
        peer.pc.addTrack(t, capture.stream);
      });
      const dc = peer.pc.createDataChannel('control', { ordered: true });
      this.dc = dc;
      dc.onopen = () => this.sendMeta();
      dc.onmessage = (e) => this.onControl(e.data);
      await peer.createAndSendOffer();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.store.set({ error: msg, state: 'failed' });
      await this.end('ended_by_host');
      throw err;
    }
  }

  private onPeerState(state: PeerState): void {
    if (this.ended) return;
    this.store.set({ state });
    if (this.restartTimer) {
      clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
    // A transient 'disconnected' that doesn't recover → ICE restart.
    if (state === 'reconnecting') {
      this.restartTimer = setTimeout(() => {
        if (this.peer && this.peer.pc.connectionState !== 'connected') {
          void this.peer.createAndSendOffer(true).catch(() => undefined);
        }
      }, 4000);
    }
  }

  private sendHost(ev: HostEvent): void {
    if (this.dc?.readyState === 'open') this.dc.send(JSON.stringify(ev));
  }

  private sendMeta(): void {
    const track = this.capture?.stream.getVideoTracks()[0];
    const s = track?.getSettings();
    this.sendHost({
      t: 'meta',
      width: s?.width || this.capture?.width || 0,
      height: s?.height || this.capture?.height || 0,
      platform: navigator.platform || 'desconocido',
      displays: this.displayCount,
    });
    this.sendHost({ t: 'perm', allowControl: this.store.get().allowControl });
  }

  private onControl(raw: unknown): void {
    if (typeof raw !== 'string' || raw.length > 20_000) return;
    let ev: ControlEvent;
    try {
      ev = JSON.parse(raw) as ControlEvent;
    } catch {
      return;
    }
    if (ev.t === 'ping') {
      this.sendHost({ t: 'pong', ts: ev.ts });
      return;
    }
    // UI gate (the authoritative gate lives in Rust).
    if (!this.store.get().allowControl || !isNative()) return;
    nativeRemote.input(ev).catch((err) => console.debug('[remote] input rechazado', err));
  }

  async setAllowControl(allowControl: boolean): Promise<void> {
    if (allowControl && !isNative()) return;
    const { sessionId } = this.store.get();
    if (isNative()) await nativeRemote.setControl(allowControl);
    this.store.set({ allowControl });
    this.sendHost({ t: 'perm', allowControl });
    await this.signaling.permissions(sessionId, allowControl).catch(() => undefined);
  }

  /** Tears everything down. `notifyServer=false` when the server already ended it. */
  async end(reason: string, notifyServer = true): Promise<void> {
    if (this.ended) return;
    this.ended = true;
    if (this.restartTimer) clearTimeout(this.restartTimer);
    const { sessionId } = this.store.get();
    this.capture?.stop();
    this.dc?.close();
    this.peer?.close();
    if (isNative()) await nativeRemote.endSession().catch(() => undefined);
    if (notifyServer) await this.signaling.end(sessionId, reason).catch(() => undefined);
    this.store.set({ state: 'ended' });
    this.onEnded?.(reason);
  }
}
