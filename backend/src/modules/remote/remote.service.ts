import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Not, Repository } from 'typeorm';
import {
  RemoteSession,
  RemoteSessionEstado,
} from '../../entities/remote-session.entity';
import { Ticket } from '../../entities/ticket.entity';
import { UserRole } from '../../entities/user.entity';
import {
  checkCanAcceptOrReject,
  checkCanChangePermissions,
  checkCanRequest,
  resolveEnd,
  resolveSignalTarget,
} from './remote-auth';
import { SignalPayload } from './remote-payloads';
import {
  EndReason,
  LiveSession,
  RemoteError,
  RemoteUser,
} from './remote.types';

export const REQUEST_TIMEOUT_MS = 60_000;

export type SessionEndedListener = (
  live: LiveSession,
  reason: EndReason,
) => void;

@Injectable()
export class RemoteService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(RemoteService.name);
  private readonly live = new Map<string, LiveSession>();
  /** Tickets with a request in flight (guards against concurrent requests). */
  private readonly pendingTickets = new Set<string>();
  private endedListener: SessionEndedListener | null = null;

  constructor(
    @InjectRepository(RemoteSession)
    private readonly sessionRepo: Repository<RemoteSession>,
    @InjectRepository(Ticket)
    private readonly ticketRepo: Repository<Ticket>,
  ) {}

  /** Live state is per-process; anything unfinished in the DB is stale after a restart. */
  async onApplicationBootstrap(): Promise<void> {
    try {
      await this.sessionRepo.update(
        { estado: Not(RemoteSessionEstado.FINALIZADA) },
        {
          estado: RemoteSessionEstado.FINALIZADA,
          endedAt: new Date(),
          endReason: 'disconnected',
        },
      );
    } catch (err) {
      this.logger.warn(`Could not close stale remote sessions: ${String(err)}`);
    }
  }

  onModuleDestroy(): void {
    for (const s of this.live.values()) if (s.timer) clearTimeout(s.timer);
    this.live.clear();
  }

  onSessionEnded(listener: SessionEndedListener): void {
    this.endedListener = listener;
  }

  getLive(sessionId: string): LiveSession | undefined {
    return this.live.get(sessionId);
  }

  async requestSession(user: RemoteUser, socketId: string, ticketId: string) {
    if (this.pendingTickets.has(ticketId))
      throw new RemoteError('session_busy');
    this.pendingTickets.add(ticketId);
    try {
      const ticket = await this.ticketRepo.findOne({ where: { id: ticketId } });
      const denied = checkCanRequest(user, ticket);
      if (denied) throw new RemoteError(denied);

      const busyLive = [...this.live.values()].some(
        (s) => s.ticketId === ticketId,
      );
      const busyDb = await this.sessionRepo.count({
        where: { ticketId, estado: Not(RemoteSessionEstado.FINALIZADA) },
      });
      if (busyLive || busyDb > 0) throw new RemoteError('session_busy');

      const saved = await this.sessionRepo.save(
        this.sessionRepo.create({
          ticketId,
          operadorId: user.id,
          clienteId: ticket!.clienteId,
          estado: RemoteSessionEstado.SOLICITADA,
          allowControl: false,
        }),
      );

      const expiresAt = Date.now() + REQUEST_TIMEOUT_MS;
      const live: LiveSession = {
        sessionId: saved.id,
        ticketId,
        hostUserId: ticket!.clienteId,
        viewerUserId: user.id,
        viewerSocketId: socketId,
        estado: RemoteSessionEstado.SOLICITADA,
        allowControl: false,
        expiresAt,
      };
      live.timer = setTimeout(() => {
        const current = this.live.get(live.sessionId);
        if (current && current.estado === RemoteSessionEstado.SOLICITADA) {
          void this.finish(current, 'timeout');
        }
      }, REQUEST_TIMEOUT_MS);
      live.timer.unref?.();
      this.live.set(live.sessionId, live);

      return { live, ticket: ticket! };
    } finally {
      this.pendingTickets.delete(ticketId);
    }
  }

  async acceptSession(
    user: RemoteUser,
    socketId: string,
    sessionId: string,
    allowControl: boolean,
  ): Promise<LiveSession> {
    const live = this.live.get(sessionId);
    const denied = checkCanAcceptOrReject(user, live);
    if (denied) throw new RemoteError(denied);
    const s = live!;
    if (s.timer) clearTimeout(s.timer);
    s.timer = undefined;
    s.estado = RemoteSessionEstado.ACEPTADA;
    s.hostSocketId = socketId;
    s.allowControl = allowControl;
    await this.sessionRepo.update(
      { id: sessionId },
      { estado: RemoteSessionEstado.ACEPTADA, allowControl },
    );
    return s;
  }

  async rejectSession(user: RemoteUser, sessionId: string): Promise<void> {
    const live = this.live.get(sessionId);
    const denied = checkCanAcceptOrReject(user, live);
    if (denied) throw new RemoteError(denied);
    await this.finish(live!, 'rejected');
  }

  /** Returns the socket the signal must be forwarded to. */
  async relaySignal(
    socketId: string,
    sessionId: string,
    signal: SignalPayload,
  ): Promise<string> {
    const live = this.live.get(sessionId);
    const res = resolveSignalTarget(socketId, live);
    if ('error' in res) throw new RemoteError(res.error);
    const s = live!;
    if (signal.type === 'answer' && s.estado === RemoteSessionEstado.ACEPTADA) {
      s.estado = RemoteSessionEstado.ACTIVA;
      await this.sessionRepo.update(
        { id: sessionId },
        { estado: RemoteSessionEstado.ACTIVA, startedAt: new Date() },
      );
    }
    return res.target;
  }

  /** Returns the viewer socket to notify. */
  async setPermissions(
    socketId: string,
    sessionId: string,
    allowControl: boolean,
  ): Promise<string> {
    const live = this.live.get(sessionId);
    const denied = checkCanChangePermissions(socketId, live);
    if (denied) throw new RemoteError(denied);
    live!.allowControl = allowControl;
    await this.sessionRepo.update({ id: sessionId }, { allowControl });
    return live!.viewerSocketId;
  }

  async endSession(
    user: RemoteUser,
    socketId: string,
    sessionId: string,
  ): Promise<EndReason> {
    const live = this.live.get(sessionId);
    const res = resolveEnd(user, socketId, live);
    if ('error' in res) throw new RemoteError(res.error);
    await this.finish(live!, res.reason);
    return res.reason;
  }

  /** Ends every session in which this socket is the host or viewer socket. */
  async handleSocketDisconnect(socketId: string): Promise<void> {
    const affected = [...this.live.values()].filter(
      (s) => s.hostSocketId === socketId || s.viewerSocketId === socketId,
    );
    await Promise.all(affected.map((s) => this.finish(s, 'disconnected')));
  }

  private async finish(live: LiveSession, reason: EndReason): Promise<void> {
    if (!this.live.has(live.sessionId)) return; // already finished
    this.live.delete(live.sessionId);
    if (live.timer) clearTimeout(live.timer);
    live.estado = RemoteSessionEstado.FINALIZADA;
    try {
      await this.sessionRepo.update(
        { id: live.sessionId },
        {
          estado: RemoteSessionEstado.FINALIZADA,
          endedAt: new Date(),
          endReason: reason,
        },
      );
    } catch (err) {
      this.logger.error(
        `Failed to persist end of ${live.sessionId}: ${String(err)}`,
      );
    }
    this.endedListener?.(live, reason);
  }

  // ---------- HTTP history ----------

  async listSessions(
    user: { id: string; role: UserRole },
    ticketId?: string,
  ): Promise<RemoteSession[]> {
    const select = {
      id: true,
      ticketId: true,
      operadorId: true,
      clienteId: true,
      estado: true,
      allowControl: true,
      startedAt: true,
      endedAt: true,
      endReason: true,
      createdAt: true,
      updatedAt: true,
    } as const;

    const order = { createdAt: 'DESC' as const };
    if (user.role === UserRole.ADMIN) {
      return this.sessionRepo.find({
        where: ticketId ? { ticketId } : {},
        select,
        order,
        take: 100,
      });
    }
    // Non-admins only see sessions they took part in (as host or viewer).
    const base = ticketId ? { ticketId } : {};
    return this.sessionRepo.find({
      where: [
        { ...base, operadorId: user.id },
        { ...base, clienteId: user.id },
      ],
      select,
      order,
      take: 100,
    });
  }
}
