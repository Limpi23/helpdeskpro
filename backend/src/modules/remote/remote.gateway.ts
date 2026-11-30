import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Repository } from 'typeorm';
import type { Namespace, Socket } from 'socket.io';
import { User } from '../../entities/user.entity';
import { corsOriginCallback } from '../../config/cors';
import { getJwtSecret } from '../../config/jwt-secret';
import {
  parseSessionId,
  parseSessionWithControl,
  parseSignal,
  parseTicketId,
} from './remote-payloads';
import { RemoteService } from './remote.service';
import {
  Ack,
  EndReason,
  LiveSession,
  RemoteError,
  RemoteUser,
} from './remote.types';

interface SocketData {
  ready?: Promise<RemoteUser | null>;
  user?: RemoteUser;
}

export function extractToken(socket: Pick<Socket, 'handshake'>): string | null {
  const auth = socket.handshake?.auth as Record<string, unknown> | undefined;
  const raw =
    (typeof auth?.token === 'string' && auth.token) ||
    (typeof socket.handshake?.headers?.authorization === 'string' &&
      socket.handshake.headers.authorization) ||
    '';
  const token = raw.replace(/^Bearer\s+/i, '').trim();
  return token.length > 0 ? token : null;
}

@WebSocketGateway({
  namespace: '/remote',
  cors: { origin: corsOriginCallback, credentials: true },
})
export class RemoteGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  private readonly logger = new Logger(RemoteGateway.name);

  @WebSocketServer()
  server: Namespace;

  constructor(
    private readonly remote: RemoteService,
    private readonly jwt: JwtService,
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  afterInit(): void {
    this.remote.onSessionEnded((live, reason) => this.emitEnded(live, reason));
  }

  handleConnection(socket: Socket): void {
    const data = socket.data as SocketData;
    data.ready = this.authenticate(socket).then((user) => {
      if (!user) {
        socket.disconnect(true);
        return null;
      }
      data.user = user;
      void socket.join(`user:${user.id}`);
      return user;
    });
  }

  async handleDisconnect(socket: Socket): Promise<void> {
    await this.remote.handleSocketDisconnect(socket.id);
  }

  private async authenticate(socket: Socket): Promise<RemoteUser | null> {
    const token = extractToken(socket);
    if (!token) return null;
    try {
      const payload = await this.jwt.verifyAsync<{ sub?: string }>(token, {
        secret: getJwtSecret(),
      });
      if (!payload?.sub) return null;
      const user = await this.users.findOne({ where: { id: payload.sub } });
      if (!user || user.isActive === false) return null;
      return {
        id: user.id,
        name: user.name,
        avatar: user.avatar,
        role: user.role,
      };
    } catch {
      return null;
    }
  }

  private async userOf(socket: Socket): Promise<RemoteUser> {
    const data = socket.data as SocketData;
    const user = data.user ?? (data.ready ? await data.ready : null);
    if (!user) throw new RemoteError('unauthorized');
    return user;
  }

  private async run<T extends object>(fn: () => Promise<T>): Promise<Ack<T>> {
    try {
      return { ok: true, ...(await fn()) };
    } catch (err) {
      if (err instanceof RemoteError) return { ok: false, error: err.code };
      this.logger.error(err instanceof Error ? err.stack : String(err));
      return { ok: false, error: 'internal_error' };
    }
  }

  private emitEnded(live: LiveSession, reason: EndReason): void {
    if (!this.server) return;
    const rooms = [live.viewerSocketId, `user:${live.hostUserId}`];
    if (live.hostSocketId) rooms.push(live.hostSocketId);
    this.server
      .to(rooms)
      .emit('remote:ended', { sessionId: live.sessionId, reason });
  }

  @SubscribeMessage('remote:request')
  onRequest(@ConnectedSocket() socket: Socket, @MessageBody() body: unknown) {
    return this.run(async () => {
      const user = await this.userOf(socket);
      const ticketId = parseTicketId(body);
      if (!ticketId) throw new RemoteError('invalid_payload');
      const { live, ticket } = await this.remote.requestSession(
        user,
        socket.id,
        ticketId,
      );
      this.server.to(`user:${live.hostUserId}`).emit('remote:incoming', {
        sessionId: live.sessionId,
        ticketId: live.ticketId,
        ticketTitulo: ticket.titulo,
        viewer: {
          id: user.id,
          name: user.name,
          avatar: user.avatar ?? undefined,
        },
        expiresAt: new Date(live.expiresAt).toISOString(),
      });
      return { sessionId: live.sessionId };
    });
  }

  @SubscribeMessage('remote:accept')
  onAccept(@ConnectedSocket() socket: Socket, @MessageBody() body: unknown) {
    return this.run(async () => {
      const user = await this.userOf(socket);
      const p = parseSessionWithControl(body);
      if (!p) throw new RemoteError('invalid_payload');
      const live = await this.remote.acceptSession(
        user,
        socket.id,
        p.sessionId,
        p.allowControl,
      );
      this.server.to(live.viewerSocketId).emit('remote:accepted', {
        sessionId: live.sessionId,
        allowControl: live.allowControl,
      });
      return { sessionId: live.sessionId };
    });
  }

  @SubscribeMessage('remote:reject')
  onReject(@ConnectedSocket() socket: Socket, @MessageBody() body: unknown) {
    return this.run(async () => {
      const user = await this.userOf(socket);
      const sessionId = parseSessionId(body);
      if (!sessionId) throw new RemoteError('invalid_payload');
      await this.remote.rejectSession(user, sessionId);
      return {};
    });
  }

  @SubscribeMessage('remote:signal')
  onSignal(@ConnectedSocket() socket: Socket, @MessageBody() body: unknown) {
    return this.run(async () => {
      await this.userOf(socket);
      const p = parseSignal(body);
      if (!p) throw new RemoteError('invalid_payload');
      const target = await this.remote.relaySignal(
        socket.id,
        p.sessionId,
        p.signal,
      );
      this.server.to(target).emit('remote:signal', {
        sessionId: p.sessionId,
        signal: p.signal,
      });
      return {};
    });
  }

  @SubscribeMessage('remote:permissions')
  onPermissions(
    @ConnectedSocket() socket: Socket,
    @MessageBody() body: unknown,
  ) {
    return this.run(async () => {
      await this.userOf(socket);
      const p = parseSessionWithControl(body);
      if (!p) throw new RemoteError('invalid_payload');
      const target = await this.remote.setPermissions(
        socket.id,
        p.sessionId,
        p.allowControl,
      );
      this.server.to(target).emit('remote:permissions', {
        sessionId: p.sessionId,
        allowControl: p.allowControl,
      });
      return {};
    });
  }

  @SubscribeMessage('remote:end')
  onEnd(@ConnectedSocket() socket: Socket, @MessageBody() body: unknown) {
    return this.run(async () => {
      const user = await this.userOf(socket);
      const sessionId = parseSessionId(body);
      if (!sessionId) throw new RemoteError('invalid_payload');
      const reason = await this.remote.endSession(user, socket.id, sessionId);
      return { reason };
    });
  }
}
