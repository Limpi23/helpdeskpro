import type { RemoteSignaling } from './signaling';
import type { PeerState, SignalData } from './types';

export interface PeerOptions {
  sessionId: string;
  signaling: RemoteSignaling;
  iceServers: RTCIceServer[];
  onState: (state: PeerState) => void;
}

/**
 * Thin RTCPeerConnection wrapper: trickle ICE over signaling, candidate queueing
 * until the remote description is set, and connection-state mapping.
 */
export class RemotePeer {
  readonly pc: RTCPeerConnection;
  private pendingCandidates: RTCIceCandidateInit[] = [];
  private unsubscribeSignal: () => void;
  private closed = false;
  onOffer?: (sdp: string) => void | Promise<void>;
  onFailed?: () => void;

  constructor(private opts: PeerOptions) {
    this.pc = new RTCPeerConnection({ iceServers: opts.iceServers });
    this.pc.onicecandidate = (e) => {
      if (e.candidate) this.send({ type: 'ice', candidate: e.candidate.toJSON() });
    };
    this.pc.onconnectionstatechange = () => {
      if (this.closed) return;
      switch (this.pc.connectionState) {
        case 'new':
        case 'connecting':
          opts.onState('connecting');
          break;
        case 'connected':
          opts.onState('connected');
          break;
        case 'disconnected':
          opts.onState('reconnecting');
          break;
        case 'failed':
          opts.onState('reconnecting');
          this.onFailed?.();
          break;
        case 'closed':
          break;
      }
    };
    this.unsubscribeSignal = opts.signaling.onSignal(opts.sessionId, (s) => {
      void this.handleSignal(s).catch((err) => console.warn('[remote] señal inválida', err));
    });
  }

  send(signal: SignalData): void {
    this.opts.signaling.signal(this.opts.sessionId, signal).catch((err) => {
      console.warn('[remote] no se pudo enviar la señal', err);
    });
  }

  async createAndSendOffer(iceRestart = false): Promise<void> {
    const offer = await this.pc.createOffer({ iceRestart });
    await this.pc.setLocalDescription(offer);
    this.send({ type: 'offer', sdp: this.pc.localDescription?.sdp ?? offer.sdp ?? '' });
  }

  private async flushCandidates(): Promise<void> {
    const queued = this.pendingCandidates;
    this.pendingCandidates = [];
    for (const c of queued) {
      await this.pc.addIceCandidate(c).catch(() => undefined);
    }
  }

  private async handleSignal(signal: SignalData): Promise<void> {
    if (this.closed) return;
    if (signal.type === 'offer') {
      await this.pc.setRemoteDescription({ type: 'offer', sdp: signal.sdp });
      await this.flushCandidates();
      const answer = await this.pc.createAnswer();
      await this.pc.setLocalDescription(answer);
      this.send({ type: 'answer', sdp: this.pc.localDescription?.sdp ?? answer.sdp ?? '' });
      await this.onOffer?.(signal.sdp);
    } else if (signal.type === 'answer') {
      if (this.pc.signalingState !== 'have-local-offer') return;
      await this.pc.setRemoteDescription({ type: 'answer', sdp: signal.sdp });
      await this.flushCandidates();
    } else if (signal.type === 'ice' && signal.candidate) {
      if (this.pc.remoteDescription) await this.pc.addIceCandidate(signal.candidate).catch(() => undefined);
      else this.pendingCandidates.push(signal.candidate);
    }
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.unsubscribeSignal();
    this.opts.signaling.clearSession(this.opts.sessionId);
    try {
      this.pc.getSenders().forEach((s) => s.track?.stop());
    } catch {
      /* noop */
    }
    this.pc.close();
  }
}
