import { RemoteSessionEstado } from '../../entities/remote-session.entity';
import { TicketEstado } from '../../entities/ticket.entity';
import { UserRole } from '../../entities/user.entity';
import {
  checkCanAcceptOrReject,
  checkCanChangePermissions,
  checkCanRequest,
  resolveEnd,
  resolveSignalTarget,
} from './remote-auth';
import { LiveSession, RemoteUser } from './remote.types';

const u = (id: string, role: UserRole): RemoteUser => ({ id, name: id, role });
const admin = u('admin', UserRole.ADMIN);
const op = u('op', UserRole.OPERADOR);
const otherOp = u('op2', UserRole.OPERADOR);
const client = u('client', UserRole.CLIENTE);
const stranger = u('stranger', UserRole.CLIENTE);

const ticket = (
  over: Partial<{ estado: TicketEstado; operadorId: string | null }> = {},
) => ({
  clienteId: 'client',
  operadorId: 'op',
  estado: TicketEstado.EN_PROGRESO,
  ...over,
});

const live = (over: Partial<LiveSession> = {}): LiveSession => ({
  sessionId: 's1',
  ticketId: 't1',
  hostUserId: 'client',
  viewerUserId: 'op',
  viewerSocketId: 'sock-viewer',
  hostSocketId: 'sock-host',
  estado: RemoteSessionEstado.ACEPTADA,
  allowControl: false,
  expiresAt: 0,
  ...over,
});

describe('remote authorization rules', () => {
  describe('remote:request', () => {
    it('allows the assigned operator and any admin', () => {
      expect(checkCanRequest(op, ticket())).toBeNull();
      expect(checkCanRequest(admin, ticket())).toBeNull();
      expect(checkCanRequest(admin, ticket({ operadorId: null }))).toBeNull();
    });

    it('rejects other operators, clients and unassigned tickets', () => {
      expect(checkCanRequest(otherOp, ticket())).toBe('forbidden');
      expect(checkCanRequest(client, ticket())).toBe('forbidden');
      expect(checkCanRequest(stranger, ticket())).toBe('forbidden');
      expect(checkCanRequest(op, ticket({ operadorId: null }))).toBe(
        'forbidden',
      );
    });

    it('rejects an admin who is the ticket owner', () => {
      expect(checkCanRequest(u('client', UserRole.ADMIN), ticket())).toBe(
        'forbidden',
      );
    });

    it('rejects closed or missing tickets', () => {
      expect(
        checkCanRequest(op, ticket({ estado: TicketEstado.CERRADO })),
      ).toBe('ticket_closed');
      expect(checkCanRequest(op, null)).toBe('not_found');
    });
  });

  describe('remote:accept / remote:reject', () => {
    const pending = live({
      estado: RemoteSessionEstado.SOLICITADA,
      hostSocketId: undefined,
    });
    it('only the ticket client may answer a pending request', () => {
      expect(checkCanAcceptOrReject(client, pending)).toBeNull();
      expect(checkCanAcceptOrReject(op, pending)).toBe('forbidden');
      expect(checkCanAcceptOrReject(admin, pending)).toBe('forbidden');
      expect(checkCanAcceptOrReject(stranger, pending)).toBe('forbidden');
    });
    it('cannot accept twice or an unknown session', () => {
      expect(checkCanAcceptOrReject(client, live())).toBe('invalid_state');
      expect(checkCanAcceptOrReject(client, undefined)).toBe('not_found');
    });
  });

  describe('remote:signal', () => {
    it('relays only between the two participant sockets', () => {
      expect(resolveSignalTarget('sock-host', live())).toEqual({
        target: 'sock-viewer',
      });
      expect(resolveSignalTarget('sock-viewer', live())).toEqual({
        target: 'sock-host',
      });
    });
    it('rejects any other socket, even of a participant user', () => {
      expect(resolveSignalTarget('sock-other-tab', live())).toEqual({
        error: 'not_participant',
      });
    });
    it('rejects signalling before acceptance', () => {
      const pending = live({
        estado: RemoteSessionEstado.SOLICITADA,
        hostSocketId: undefined,
      });
      expect(resolveSignalTarget('sock-viewer', pending)).toEqual({
        error: 'invalid_state',
      });
      expect(resolveSignalTarget('sock-viewer', undefined)).toEqual({
        error: 'not_found',
      });
    });
    it('allows signalling while active', () => {
      expect(
        resolveSignalTarget(
          'sock-viewer',
          live({ estado: RemoteSessionEstado.ACTIVA }),
        ),
      ).toEqual({ target: 'sock-host' });
    });
  });

  describe('remote:permissions', () => {
    it('only the host socket can change control', () => {
      expect(checkCanChangePermissions('sock-host', live())).toBeNull();
      expect(checkCanChangePermissions('sock-viewer', live())).toBe(
        'forbidden',
      );
      expect(checkCanChangePermissions('x', live())).toBe('not_participant');
    });
  });

  describe('remote:end', () => {
    it('derives the reason from the participant socket', () => {
      expect(resolveEnd(client, 'sock-host', live())).toEqual({
        reason: 'ended_by_host',
      });
      expect(resolveEnd(op, 'sock-viewer', live())).toEqual({
        reason: 'ended_by_viewer',
      });
    });
    it('lets a participant user end from another socket', () => {
      expect(resolveEnd(client, 'tab2', live())).toEqual({
        reason: 'ended_by_host',
      });
      expect(resolveEnd(op, 'tab2', live())).toEqual({
        reason: 'ended_by_viewer',
      });
    });
    it('rejects non participants (including admins not in the session)', () => {
      expect(resolveEnd(stranger, 'x', live())).toEqual({
        error: 'not_participant',
      });
      expect(resolveEnd(admin, 'x', live())).toEqual({
        error: 'not_participant',
      });
    });
  });
});
