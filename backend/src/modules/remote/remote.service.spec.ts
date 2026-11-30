import { Repository } from 'typeorm';
import {
  RemoteSession,
  RemoteSessionEstado,
} from '../../entities/remote-session.entity';
import { Ticket, TicketEstado } from '../../entities/ticket.entity';
import { UserRole } from '../../entities/user.entity';
import { REQUEST_TIMEOUT_MS, RemoteService } from './remote.service';
import { RemoteUser } from './remote.types';

const op: RemoteUser = { id: 'op', name: 'Op', role: UserRole.OPERADOR };
const client: RemoteUser = {
  id: 'client',
  name: 'Cli',
  role: UserRole.CLIENTE,
};

function setup(ticketOverrides: Record<string, unknown> = {}) {
  const sessionRepo = {
    create: jest.fn((x: object) => x),
    save: jest.fn((x: object) => Promise.resolve({ ...x, id: 'sess-1' })),
    update: jest.fn(() => Promise.resolve({})),
    count: jest.fn(() => Promise.resolve(0)),
    find: jest.fn(() => Promise.resolve([])),
  };
  const ticketRepo = {
    findOne: jest.fn(() =>
      Promise.resolve({
        id: 't1',
        titulo: 'Printer',
        clienteId: 'client',
        operadorId: 'op',
        estado: TicketEstado.ABIERTO,
        ...ticketOverrides,
      }),
    ),
  };
  const service = new RemoteService(
    sessionRepo as unknown as Repository<RemoteSession>,
    ticketRepo as unknown as Repository<Ticket>,
  );
  const ended = jest.fn();
  service.onSessionEnded(ended);
  return { service, sessionRepo, ticketRepo, ended };
}

describe('RemoteService', () => {
  afterEach(() => jest.useRealTimers());

  it('creates a solicitada session for the assigned operator', async () => {
    const { service, sessionRepo } = setup();
    const { live } = await service.requestSession(op, 'sv', 't1');
    expect(live.sessionId).toBe('sess-1');
    expect(live.hostUserId).toBe('client');
    expect(sessionRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        estado: RemoteSessionEstado.SOLICITADA,
        operadorId: 'op',
      }),
    );
    service.onModuleDestroy();
  });

  it('refuses a second request while one is live', async () => {
    const { service } = setup();
    await service.requestSession(op, 'sv', 't1');
    await expect(service.requestSession(op, 'sv', 't1')).rejects.toMatchObject({
      code: 'session_busy',
    });
    service.onModuleDestroy();
  });

  it('refuses when the DB has an unfinished session', async () => {
    const { service, sessionRepo } = setup();
    sessionRepo.count.mockResolvedValueOnce(1);
    await expect(service.requestSession(op, 'sv', 't1')).rejects.toMatchObject({
      code: 'session_busy',
    });
  });

  it('refuses requests from a client', async () => {
    const { service } = setup();
    await expect(
      service.requestSession(client, 'sh', 't1'),
    ).rejects.toMatchObject({
      code: 'forbidden',
    });
  });

  it('runs the accept -> signal -> active -> end flow', async () => {
    const { service, sessionRepo, ended } = setup();
    const { live } = await service.requestSession(op, 'sv', 't1');

    await expect(
      service.acceptSession(op, 'sv', live.sessionId, true),
    ).rejects.toMatchObject({
      code: 'forbidden',
    });
    await service.acceptSession(client, 'sh', live.sessionId, true);
    expect(service.getLive(live.sessionId)?.estado).toBe(
      RemoteSessionEstado.ACEPTADA,
    );

    await expect(
      service.relaySignal('intruder', live.sessionId, {
        type: 'offer',
        sdp: 'x',
      }),
    ).rejects.toMatchObject({ code: 'not_participant' });
    expect(
      await service.relaySignal('sh', live.sessionId, {
        type: 'offer',
        sdp: 'x',
      }),
    ).toBe('sv');
    expect(
      await service.relaySignal('sv', live.sessionId, {
        type: 'answer',
        sdp: 'y',
      }),
    ).toBe('sh');
    expect(service.getLive(live.sessionId)?.estado).toBe(
      RemoteSessionEstado.ACTIVA,
    );
    expect(sessionRepo.update).toHaveBeenCalledWith(
      { id: 'sess-1' },
      expect.objectContaining({
        estado: RemoteSessionEstado.ACTIVA,
        startedAt: expect.any(Date) as Date,
      }),
    );

    await expect(
      service.setPermissions('sv', live.sessionId, true),
    ).rejects.toMatchObject({
      code: 'forbidden',
    });
    expect(await service.setPermissions('sh', live.sessionId, false)).toBe(
      'sv',
    );

    expect(await service.endSession(op, 'sv', live.sessionId)).toBe(
      'ended_by_viewer',
    );
    expect(ended).toHaveBeenCalledWith(
      expect.objectContaining({ sessionId: 'sess-1' }),
      'ended_by_viewer',
    );
    expect(service.getLive(live.sessionId)).toBeUndefined();
  });

  it('times out unanswered requests after 60s', async () => {
    jest.useFakeTimers();
    const { service, ended, sessionRepo } = setup();
    const { live } = await service.requestSession(op, 'sv', 't1');
    jest.advanceTimersByTime(REQUEST_TIMEOUT_MS);
    await Promise.resolve();
    await Promise.resolve();
    expect(ended).toHaveBeenCalledWith(
      expect.objectContaining({ sessionId: live.sessionId }),
      'timeout',
    );
    expect(sessionRepo.update).toHaveBeenCalledWith(
      { id: 'sess-1' },
      expect.objectContaining({
        estado: RemoteSessionEstado.FINALIZADA,
        endReason: 'timeout',
      }),
    );
  });

  it('reject ends the session with reason rejected', async () => {
    const { service, ended } = setup();
    const { live } = await service.requestSession(op, 'sv', 't1');
    await service.rejectSession(client, live.sessionId);
    expect(ended).toHaveBeenCalledWith(expect.anything(), 'rejected');
  });

  it('disconnect only ends sessions where that socket participates', async () => {
    const { service, ended } = setup();
    const { live } = await service.requestSession(op, 'sv', 't1');
    await service.acceptSession(client, 'sh', live.sessionId, false);

    await service.handleSocketDisconnect('client-other-tab');
    expect(ended).not.toHaveBeenCalled();

    await service.handleSocketDisconnect('sh');
    expect(ended).toHaveBeenCalledWith(expect.anything(), 'disconnected');
    expect(service.getLive(live.sessionId)).toBeUndefined();
  });

  it('lists only own sessions for non-admins', async () => {
    const { service, sessionRepo } = setup();
    await service.listSessions({ id: 'op', role: UserRole.OPERADOR }, 't1');
    expect(sessionRepo.find).toHaveBeenCalledWith(
      expect.objectContaining({
        where: [
          { ticketId: 't1', operadorId: 'op' },
          { ticketId: 't1', clienteId: 'op' },
        ],
      }),
    );
    await service.listSessions({ id: 'a', role: UserRole.ADMIN }, 't1');
    expect(sessionRepo.find).toHaveBeenLastCalledWith(
      expect.objectContaining({ where: { ticketId: 't1' } }),
    );
  });
});
