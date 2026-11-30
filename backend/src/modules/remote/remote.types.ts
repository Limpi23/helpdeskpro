import { RemoteSessionEstado } from '../../entities/remote-session.entity';
import { UserRole } from '../../entities/user.entity';

export type EndReason =
  | 'ended_by_host'
  | 'ended_by_viewer'
  | 'rejected'
  | 'timeout'
  | 'disconnected';

export type RemoteErrorCode =
  | 'unauthorized'
  | 'invalid_payload'
  | 'not_found'
  | 'forbidden'
  | 'ticket_closed'
  | 'session_busy'
  | 'invalid_state'
  | 'not_participant'
  | 'internal_error';

export class RemoteError extends Error {
  constructor(public readonly code: RemoteErrorCode) {
    super(code);
  }
}

/** Authenticated user attached to a socket (socket.data.user). */
export interface RemoteUser {
  id: string;
  name: string;
  avatar?: string | null;
  role: UserRole;
}

/** In-memory state for a non-finished session (per backend process). */
export interface LiveSession {
  sessionId: string;
  ticketId: string;
  hostUserId: string; // ticket.clienteId
  viewerUserId: string; // operador/admin who requested
  viewerSocketId: string;
  hostSocketId?: string; // set on accept
  estado: RemoteSessionEstado;
  allowControl: boolean;
  expiresAt: number; // epoch ms, only meaningful while `solicitada`
  timer?: NodeJS.Timeout;
}

export type Ack<T extends object = object> =
  | ({ ok: true } & T)
  | { ok: false; error: string };
