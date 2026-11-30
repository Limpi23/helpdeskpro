import { fetchIceServers } from './config';
import { Store } from './emitter';
import { RemotePeer } from './peer';
import type { RemoteSignaling } from './signaling';
import type { ControlEvent, HostEvent, PeerState } from './types';

export interface ViewerSessionState {
  sessionId: string;
  ticketId: string;
  state: PeerState;
  allowControl: boolean;
  stream: MediaStream | null;
  latencyMs: number | null;
  fps: number | null;
  remoteWidth: number;
  remoteHeight: number;
  remotePlatform: string | null;
  remoteDisplays: number;
  channelOpen: boolean;
  endReason: string | null;
}

/** Viewer side (technician). Answers the host's offer and drives the control channel. */
export class ViewerSession {
  readonly store: Store<ViewerSessionState>;
  private peer: RemotePeer | null = null;
  private dc: RTCDataChannel | null = null;
  private timers: ReturnType<typeof setInterval>[] = [];
  private lastFrames: { frames: number; ts: number } | null = null;
  private ended = false;
  onEnded?: (reason: string) => void;

  constructor(
    private signaling: RemoteSignaling,
    sessionId: string,
    ticketId: string,
    allowControl: boolean,
  ) {
    this.store = new Store<ViewerSessionState>({
      sessionId,
      ticketId,
      state: 'connecting',
      allowControl,
      stream: null,
      latencyMs: null,
      fps: null,
      remoteWidth: 0,
      remoteHeight: 0,
      remotePlatform: null,
      remoteDisplays: 1,
      channelOpen: false,
      endReason: null,
    });
  }

  get sessionId(): string {
    return this.store.get().sessionId;
  }

  /** Must be called synchronously on `remote:accepted` so the offer is handled. */
  async start(): Promise<void> {
    const iceServers = await fetchIceServers();
    if (this.ended) return;
    const peer = new RemotePeer({
      sessionId: this.sessionId,
      signaling: this.signaling,
      iceServers,
      onState: (state) => !this.ended && this.store.set({ state }),
    });
    this.peer = peer;
    peer.pc.ontrack = (e) => {
      const stream = e.streams[0] ?? new MediaStream([e.track]);
      this.store.set({ stream });
    };
    peer.pc.ondatachannel = (e) => {
      if (e.channel.label !== 'control') return;
      const dc = e.channel;
      this.dc = dc;
      dc.onopen = () => this.store.set({ channelOpen: true });
      dc.onclose = () => this.store.set({ channelOpen: false });
      dc.onmessage = (m) => this.onHostEvent(m.data);
    };
    this.timers.push(setInterval(() => this.sendRaw({ t: 'ping', ts: performance.now() }), 2000));
    this.timers.push(setInterval(() => void this.sampleStats(), 1000));
  }

  private onHostEvent(raw: unknown): void {
    if (typeof raw !== 'string') return;
    let ev: HostEvent;
    try {
      ev = JSON.parse(raw) as HostEvent;
    } catch {
      return;
    }
    if (ev.t === 'pong') {
      this.store.set({ latencyMs: Math.max(0, Math.round((performance.now() - ev.ts) / 2)) });
    } else if (ev.t === 'perm') {
      this.store.set({ allowControl: ev.allowControl });
    } else if (ev.t === 'meta') {
      this.store.set({
        remoteWidth: ev.width,
        remoteHeight: ev.height,
        remotePlatform: ev.platform,
        remoteDisplays: ev.displays,
      });
    }
  }

  private async sampleStats(): Promise<void> {
    if (!this.peer) return;
    try {
      const stats = await this.peer.pc.getStats();
      stats.forEach((r) => {
        if (r.type === 'inbound-rtp' && (r as { kind?: string }).kind === 'video') {
          const rs = r as RTCInboundRtpStreamStats & { framesPerSecond?: number };
          let fps = rs.framesPerSecond ?? null;
          if (fps == null && rs.framesDecoded != null) {
            const now = { frames: rs.framesDecoded, ts: r.timestamp };
            if (this.lastFrames) fps = ((now.frames - this.lastFrames.frames) * 1000) / (now.ts - this.lastFrames.ts);
            this.lastFrames = now;
          }
          if (fps != null && Number.isFinite(fps)) this.store.set({ fps: Math.round(fps) });
        }
      });
    } catch {
      /* noop */
    }
  }

  setAllowControl(allowControl: boolean): void {
    this.store.set({ allowControl });
  }

  private sendRaw(ev: ControlEvent): boolean {
    if (this.dc?.readyState !== 'open') return false;
    // Back-pressure: drop pointer moves if the channel is congested.
    if (ev.t === 'mm' && this.dc.bufferedAmount > 64 * 1024) return false;
    this.dc.send(JSON.stringify(ev));
    return true;
  }

  /** Sends an input event; ignored while the host hasn't granted control. */
  send(ev: ControlEvent): boolean {
    if (ev.t !== 'ping' && !this.store.get().allowControl) return false;
    return this.sendRaw(ev);
  }

  /** Server-confirmed or local termination. */
  async end(reason: string, notifyServer = true): Promise<void> {
    if (this.ended) return;
    this.ended = true;
    this.timers.forEach(clearInterval);
    this.dc?.close();
    this.peer?.close();
    this.store.get().stream?.getTracks().forEach((t) => t.stop());
    if (notifyServer) await this.signaling.end(this.sessionId, reason).catch(() => undefined);
    this.store.set({ state: 'ended', endReason: reason, channelOpen: false });
    this.onEnded?.(reason);
  }
}
