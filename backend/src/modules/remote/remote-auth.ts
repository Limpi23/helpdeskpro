import { RemoteSessionEstado } from '../../entities/remote-session.entity';
import { TicketEstado } from '../../entities/ticket.entity';
import { UserRole } from '../../entities/user.entity';
import {
  EndReason,
  LiveSession,
  RemoteErrorCode,
  RemoteUser,
} from './remote.types';

/**
 * Pure authorization rules for the remote-control protocol.
 * Each function returns null when allowed, or the error code otherwise.
 */

interface TicketLike {
  clienteId: string;
  operadorId?: string | null;
  estado: TicketEstado;
}

export function checkCanRequest(
  user: RemoteUser,
  ticket: TicketLike | null | undefined,
): RemoteErrorCode | null {
  if (!ticket) return 'not_found';
  const isAdmin = user.role === UserRole.ADMIN;
  const isAssignedOperator =
    user.role === UserRole.OPERADOR &&
    !!ticket.operadorId &&
    ticket.operadorId === user.id;
  if (!isAdmin && !isAssignedOperator) return 'forbidden';
  // Nobody can remote-control their own machine through the ticket.
  if (ticket.clienteId === user.id) return 'forbidden';
  if (ticket.estado === TicketEstado.CERRADO) return 'ticket_closed';
  return null;
}

export function checkCanAcceptOrReject(
  user: RemoteUser,
  live: LiveSession | undefined,
): RemoteErrorCode | null {
  if (!live) return 'not_found';
  if (live.hostUserId !== user.id) return 'forbidden';
  if (live.estado !== RemoteSessionEstado.SOLICITADA) return 'invalid_state';
  return null;
}

/** Returns the socket id the signal must be relayed to, or an error code. */
export function resolveSignalTarget(
  socketId: string,
  live: LiveSession | undefined,
): { target: string } | { error: RemoteErrorCode } {
  if (!live) return { error: 'not_found' };
  if (socketId !== live.hostSocketId && socketId !== live.viewerSocketId) {
    return { error: 'not_participant' };
  }
  if (
    live.estado !== RemoteSessionEstado.ACEPTADA &&
    live.estado !== RemoteSessionEstado.ACTIVA
  ) {
    return { error: 'invalid_state' };
  }
  const target =
    socketId === live.hostSocketId ? live.viewerSocketId : live.hostSocketId;
  if (!target) return { error: 'invalid_state' };
  return { target };
}

export function checkCanChangePermissions(
  socketId: string,
  live: LiveSession | undefined,
): RemoteErrorCode | null {
  if (!live) return 'not_found';
  if (!live.hostSocketId || socketId !== live.hostSocketId) {
    return socketId === live.viewerSocketId ? 'forbidden' : 'not_participant';
  }
  if (
    live.estado !== RemoteSessionEstado.ACEPTADA &&
    live.estado !== RemoteSessionEstado.ACTIVA
  ) {
    return 'invalid_state';
  }
  return null;
}

/**
 * Either participant may end. A participant *socket* decides the side; if the
 * request comes from another socket of a participant user (e.g. the viewer
 * cancelling from another tab, or the host dismissing from another window),
 * the side is derived from the user id.
 */
export function resolveEnd(
  user: RemoteUser,
  socketId: string,
  live: LiveSession | undefined,
): { reason: EndReason } | { error: RemoteErrorCode } {
  if (!live) return { error: 'not_found' };
  if (socketId === live.hostSocketId) return { reason: 'ended_by_host' };
  if (socketId === live.viewerSocketId) return { reason: 'ended_by_viewer' };
  if (user.id === live.hostUserId) return { reason: 'ended_by_host' };
  if (user.id === live.viewerUserId) return { reason: 'ended_by_viewer' };
  return { error: 'not_participant' };
}
