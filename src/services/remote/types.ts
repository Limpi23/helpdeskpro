// Remote Control Protocol v1 — see docs/REMOTE_PROTOCOL.md (binding contract).

export type Ack<T = Record<string, never>> = ({ ok: true } & T) | { ok: false; error: string };

export interface RemoteViewerInfo {
  id: string;
  name: string;
  avatar?: string;
}

export interface IncomingRequest {
  sessionId: string;
  ticketId: string;
  ticketTitulo: string;
  viewer: RemoteViewerInfo;
  expiresAt: string;
}

export type EndReason =
  | 'ended_by_host'
  | 'ended_by_viewer'
  | 'rejected'
  | 'timeout'
  | 'disconnected';

export interface EndedPayload {
  sessionId: string;
  reason: EndReason | string;
}

export interface AcceptedPayload {
  sessionId: string;
  allowControl: boolean;
}

export interface PermissionsPayload {
  sessionId: string;
  allowControl: boolean;
}

export type SignalData =
  | { type: 'offer' | 'answer'; sdp: string }
  | { type: 'ice'; candidate: RTCIceCandidateInit | null };

export interface SignalPayload {
  sessionId: string;
  signal: SignalData;
}

export type MouseButtonName = 'left' | 'right' | 'middle';

export type ControlEvent =
  | { t: 'mm'; x: number; y: number }
  | { t: 'md' | 'mu'; b: MouseButtonName; x: number; y: number }
  | { t: 'wh'; dx: number; dy: number }
  | { t: 'kd' | 'ku'; code: string; key: string }
  | { t: 'text'; s: string }
  | { t: 'ping'; ts: number };

export type HostEvent =
  | { t: 'meta'; width: number; height: number; platform: string; displays: number }
  | { t: 'perm'; allowControl: boolean }
  | { t: 'pong'; ts: number };

export interface DisplayInfo {
  id: number;
  name: string;
  width: number;
  height: number;
  x: number;
  y: number;
  scaleFactor: number;
  isPrimary: boolean;
}

export type PermState = 'granted' | 'denied' | 'unknown';

export interface PermissionsReport {
  platform: string;
  screenRecording: PermState;
  accessibility: PermState;
}

export type PeerState = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'failed' | 'ended';

export const END_REASON_LABEL: Record<string, string> = {
  ended_by_host: 'El usuario terminó la sesión',
  ended_by_viewer: 'El técnico terminó la sesión',
  rejected: 'La solicitud fue rechazada',
  timeout: 'La solicitud expiró sin respuesta',
  disconnected: 'Uno de los participantes se desconectó',
  panic_shortcut: 'Sesión terminada con el atajo de emergencia',
  local: 'Sesión finalizada',
};

export function endReasonLabel(reason?: string): string {
  return (reason && END_REASON_LABEL[reason]) || 'La sesión ha finalizado';
}
