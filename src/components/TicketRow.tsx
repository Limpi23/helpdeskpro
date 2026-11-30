import React from 'react';
import { Link } from 'react-router-dom';
import { cn } from '../lib/cn';
import { CATEGORIA_META, relativeTime, ticketCode } from '../lib/ticketMeta';
import type { Ticket } from '../types';
import { Avatar, EstadoBadge, PrioridadBadge, StatusDot } from './ui';

/** Dense, scannable ticket line used by lists across the app. */
export const TicketRow: React.FC<{ ticket: Ticket; showClient?: boolean; showOperator?: boolean; className?: string }> = ({
  ticket,
  showClient = true,
  showOperator = false,
  className,
}) => {
  const cat = CATEGORIA_META[ticket.categoria];
  return (
    <Link
      to={`/tickets/${ticket.id}`}
      className={cn(
        'group grid grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-1 px-4 py-3 transition-colors hover:bg-surface-2/70 focus-visible:bg-surface-2 focus-visible:outline-none md:grid-cols-[auto_minmax(0,1fr)_132px_104px_120px]',
        className,
      )}
    >
      <StatusDot estado={ticket.estado} />
      <div className="min-w-0">
        <div className="flex min-w-0 items-baseline gap-2">
          <span className="shrink-0 font-mono text-[11.5px] text-fg-subtle">{ticketCode(ticket.id)}</span>
          <span className="truncate text-[13.5px] font-medium text-fg group-hover:text-fg">{ticket.titulo}</span>
        </div>
        <div className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[12px] text-fg-subtle">
          {cat && <cat.icon className="h-3 w-3 shrink-0" aria-hidden />}
          <span className="truncate">{cat?.label ?? ticket.categoria}</span>
          {showClient && ticket.cliente?.name && (
            <>
              <span aria-hidden>·</span>
              <span className="truncate">{ticket.cliente.name}</span>
            </>
          )}
        </div>
      </div>
      <span className="justify-self-end text-[12px] text-fg-subtle tabular md:hidden">{relativeTime(ticket.updatedAt ?? ticket.createdAt)}</span>
      <div className="hidden md:block">
        <EstadoBadge estado={ticket.estado} />
      </div>
      <div className="hidden md:block">
        <PrioridadBadge prioridad={ticket.prioridad} bare />
      </div>
      <div className="hidden items-center justify-end gap-2 md:flex">
        {showOperator &&
          (ticket.operador ? (
            <Avatar name={ticket.operador.name} src={ticket.operador.avatar} size="xs" />
          ) : (
            <span className="h-5 w-5 rounded-full border border-dashed border-border-strong" title="Sin asignar" />
          ))}
        <span className="whitespace-nowrap text-[12px] text-fg-subtle tabular">{relativeTime(ticket.updatedAt ?? ticket.createdAt)}</span>
      </div>
    </Link>
  );
};

export const TicketRowSkeleton: React.FC = () => (
  <div className="grid grid-cols-[auto_1fr_auto] items-center gap-3 px-4 py-3.5 md:grid-cols-[auto_minmax(0,1fr)_132px_104px_120px]">
    <span className="h-2 w-2 rounded-full bg-surface-3" />
    <div className="space-y-2">
      <div className="h-3 w-3/5 rounded bg-surface-3/80 motion-safe:animate-pulse" />
      <div className="h-2.5 w-1/4 rounded bg-surface-3/60 motion-safe:animate-pulse" />
    </div>
    <div className="hidden h-5 w-20 rounded-md bg-surface-3/70 motion-safe:animate-pulse md:block" />
    <div className="hidden h-3 w-14 rounded bg-surface-3/60 motion-safe:animate-pulse md:block" />
    <div className="h-3 w-12 justify-self-end rounded bg-surface-3/60 motion-safe:animate-pulse" />
  </div>
);
