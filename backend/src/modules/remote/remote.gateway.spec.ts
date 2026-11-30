import { INestApplication } from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { AddressInfo } from 'net';
import { io, Socket as ClientSocket } from 'socket.io-client';
import { RemoteSession } from '../../entities/remote-session.entity';
import { Ticket, TicketEstado } from '../../entities/ticket.entity';
import { User, UserRole } from '../../entities/user.entity';
import { getJwtSecret } from '../../config/jwt-secret';
import { RemoteGateway } from './remote.gateway';
import { RemoteService } from './remote.service';

type AckResult = { ok: boolean; error?: string; sessionId?: string };

const users: Record<string, Partial<User>> = {
  op: { id: 'op', name: 'Op', role: UserRole.OPERADOR, isActive: true },
  client: { id: 'client', name: 'Cli', role: UserRole.CLIENTE, isActive: true },
};

describe('RemoteGateway (socket.io, mocked repositories)', () => {
  let app: INestApplication;
  let url: string;
  let jwt: JwtService;
  const sockets: ClientSocket[] = [];

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [JwtModule.register({})],
      providers: [
        RemoteGateway,
        RemoteService,
        {
          provide: getRepositoryToken(User),
          useValue: {
            findOne: ({ where }: { where: { id: string } }) =>
              Promise.resolve(users[where.id] ?? null),
          },
        },
        {
          provide: getRepositoryToken(Ticket),
          useValue: {
            findOne: () =>
              Promise.resolve({
                id: 't1',
                titulo: 'Printer',
                clienteId: 'client',
                operadorId: 'op',
                estado: TicketEstado.ABIERTO,
              }),
          },
        },
        {
          provide: getRepositoryToken(RemoteSession),
          useValue: {
            create: (x: object) => x,
            save: (x: object) => Promise.resolve({ ...x, id: 'sess-1' }),
            update: () => Promise.resolve({}),
            count: () => Promise.resolve(0),
          },
        },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.listen(0, '127.0.0.1');
    const server = app.getHttpServer() as import('http').Server;
    const { port } = server.address() as AddressInfo;
    url = `http://127.0.0.1:${port}/remote`;
    jwt = moduleRef.get(JwtService);
  });

  afterEach(() => {
    sockets.splice(0).forEach((s) => s.disconnect());
  });

  afterAll(async () => {
    await app.close();
  });

  const connect = (userId: string) =>
    new Promise<ClientSocket>((resolve, reject) => {
      const token = jwt.sign({ sub: userId }, { secret: getJwtSecret() });
      const s = io(url, {
        auth: { token },
        transports: ['websocket'],
        forceNew: true,
      });
      sockets.push(s);
      s.once('connect', () => resolve(s));
      s.once('connect_error', reject);
    });

  const emit = (s: ClientSocket, ev: string, body: unknown) =>
    s.timeout(2000).emitWithAck(ev, body) as Promise<AckResult>;

  const next = <T>(s: ClientSocket, ev: string) =>
    new Promise<T>((resolve) => s.once(ev, resolve));

  it('disconnects sockets with an invalid token', async () => {
    const s = io(url, {
      auth: { token: 'bad' },
      transports: ['websocket'],
      forceNew: true,
    });
    sockets.push(s);
    const reason = await new Promise<string>((resolve) =>
      s.once('disconnect', resolve),
    );
    expect(reason).toBe('io server disconnect');
  });

  it('runs request -> incoming -> accept -> signal relay -> end', async () => {
    const host = await connect('client');
    const viewer = await connect('op');

    const incoming = next<{ sessionId: string; ticketTitulo: string }>(
      host,
      'remote:incoming',
    );
    expect(await emit(host, 'remote:request', { ticketId: 't1' })).toEqual({
      ok: false,
      error: 'forbidden',
    });
    const req = await emit(viewer, 'remote:request', { ticketId: 't1' });
    expect(req).toEqual({ ok: true, sessionId: 'sess-1' });
    expect(await incoming).toMatchObject({
      sessionId: 'sess-1',
      ticketTitulo: 'Printer',
    });

    const accepted = next(viewer, 'remote:accepted');
    expect(
      await emit(host, 'remote:accept', {
        sessionId: 'sess-1',
        allowControl: true,
      }),
    ).toMatchObject({ ok: true });
    expect(await accepted).toEqual({ sessionId: 'sess-1', allowControl: true });

    const offer = next(viewer, 'remote:signal');
    await emit(host, 'remote:signal', {
      sessionId: 'sess-1',
      signal: { type: 'offer', sdp: 'v=0' },
    });
    expect(await offer).toEqual({
      sessionId: 'sess-1',
      signal: { type: 'offer', sdp: 'v=0' },
    });

    expect(
      await emit(viewer, 'remote:signal', { sessionId: 'sess-1', signal: {} }),
    ).toEqual({ ok: false, error: 'invalid_payload' });

    const endedHost = next(host, 'remote:ended');
    const endedViewer = next(viewer, 'remote:ended');
    expect(await emit(viewer, 'remote:end', { sessionId: 'sess-1' })).toEqual({
      ok: true,
      reason: 'ended_by_viewer',
    });
    expect(await endedHost).toEqual({
      sessionId: 'sess-1',
      reason: 'ended_by_viewer',
    });
    expect(await endedViewer).toEqual({
      sessionId: 'sess-1',
      reason: 'ended_by_viewer',
    });
  });

  it('ends the session with reason disconnected when a participant drops', async () => {
    const host = await connect('client');
    const viewer = await connect('op');
    await emit(viewer, 'remote:request', { ticketId: 't1' });
    await emit(host, 'remote:accept', {
      sessionId: 'sess-1',
      allowControl: false,
    });
    const ended = next(viewer, 'remote:ended');
    host.disconnect();
    expect(await ended).toEqual({
      sessionId: 'sess-1',
      reason: 'disconnected',
    });
  });
});
