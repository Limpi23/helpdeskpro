import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, ManyToOne, JoinColumn } from 'typeorm';
import { User } from './user.entity';
import { Ticket } from './ticket.entity';

export enum RemoteSessionEstado {
  SOLICITADA = 'solicitada',
  ACEPTADA = 'aceptada',
  ACTIVA = 'activa',
  FINALIZADA = 'finalizada'
}

@Entity('remote_sessions')
export class RemoteSession {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  ticketId: string;

  @Column()
  operadorId: string;

  @Column()
  clienteId: string;

  @Column({
    type: 'enum',
    enum: RemoteSessionEstado,
    default: RemoteSessionEstado.SOLICITADA
  })
  estado: RemoteSessionEstado;

  @Column({ nullable: true })
  sessionId: string;

  /** Momento en que la sesión pasó a `activa` (llegó la answer WebRTC). */
  @Column({ type: 'datetime', nullable: true })
  startedAt: Date | null;

  @Column({ type: 'datetime', nullable: true })
  endedAt: Date | null;

  /** 'ended_by_host' | 'ended_by_viewer' | 'rejected' | 'timeout' | 'disconnected' */
  @Column({ type: 'varchar', length: 32, nullable: true })
  endReason: string | null;

  @Column({ type: 'boolean', default: false })
  allowControl: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  // Relaciones
  @ManyToOne(() => Ticket, ticket => ticket.sesionesRemotas)
  @JoinColumn({ name: 'ticketId' })
  ticket: Ticket;

  @ManyToOne(() => User, user => user.sesionesComoOperador)
  @JoinColumn({ name: 'operadorId' })
  operador: User;

  @ManyToOne(() => User, user => user.sesionesComoCliente)
  @JoinColumn({ name: 'clienteId' })
  cliente: User;
} 