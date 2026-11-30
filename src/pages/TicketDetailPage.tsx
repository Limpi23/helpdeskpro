import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowLeft, ArrowUp, CircleCheck, Hand, Lock, Play, RotateCcw, SearchX, UserRoundPlus } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { usePermissions } from '../hooks/usePermissions';
import { ticketService } from '../services/ticketService';
import { RemoteConnectButton } from '../components/RemoteControl';
import {
  Avatar,
  Button,
  Card,
  Dialog,
  EmptyState,
  EstadoBadge,
  FieldError,
  Label,
  PrioridadBadge,
  Skeleton,
  Textarea,
  buttonVariants,
} from '../components/ui';
import { cn } from '../lib/cn';
import {
  CATEGORIA_META,
  ESTADOS,
  ESTADO_LABEL,
  errorMessage,
  formatDateTime,
  formatTime,
  relativeTime,
  ticketCode,
  type Estado,
} from '../lib/ticketMeta';
import type { Ticket, TicketMessage } from '../types';

/* ------------------------------------------------------------------ */

const StatusTrack: React.FC<{ estado: Estado }> = ({ estado }) => {
  const idx = ESTADOS.indexOf(estado);
  return (
    <ol className="flex items-center gap-1" aria-label={`Estado actual: ${ESTADO_LABEL[estado]}`}>
      {ESTADOS.map((e, i) => (
        <li key={e} className="flex flex-1 flex-col gap-1.5">
          <span className={cn('h-1 rounded-full transition-colors duration-500', i <= idx ? 'bg-accent' : 'bg-surface-3')} />
          <span className={cn('text-[11px]', i === idx ? 'font-medium text-fg' : 'text-fg-subtle')}>{ESTADO_LABEL[e]}</span>
        </li>
      ))}
    </ol>
  );
};

const MetaRow: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="flex min-h-[32px] items-center justify-between gap-3">
    <dt className="text-[12.5px] text-fg-subtle">{label}</dt>
    <dd className="flex min-w-0 items-center gap-2 text-right text-[13px] text-fg">{children}</dd>
  </div>
);

function authorName(m: TicketMessage) {
  const a = m.autor as unknown;
  if (typeof a === 'string') return a;
  return m.autor?.name || (m.esOperador ? 'Operador' : 'Cliente');
}

/* ------------------------------------------------------------------ */

const Bubble: React.FC<{
  name: string;
  avatar?: string;
  time: string | Date;
  mine: boolean;
  staff: boolean;
  grouped: boolean;
  children: React.ReactNode;
}> = ({ name, avatar, time, mine, staff, grouped, children }) => {
  const reduce = useReducedMotion();
  return (
    <motion.li
      initial={reduce ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
      className={cn('flex gap-2.5', mine ? 'flex-row-reverse' : 'flex-row', grouped ? 'mt-1' : 'mt-4 first:mt-0')}
    >
      <div className="w-7 shrink-0">{!grouped && <Avatar name={name} src={avatar} size="sm" />}</div>
      <div className={cn('flex min-w-0 max-w-[min(560px,82%)] flex-col', mine ? 'items-end' : 'items-start')}>
        {!grouped && (
          <div className={cn('mb-1 flex items-baseline gap-2 text-[12px]', mine && 'flex-row-reverse')}>
            <span className="font-medium text-fg">{mine ? 'Tú' : name}</span>
            {staff && !mine && <span className="rounded bg-accent-soft/15 px-1.5 py-px text-[10.5px] font-medium text-accent">Soporte</span>}
            <span className="text-fg-subtle tabular" title={formatDateTime(time)}>{formatTime(time)}</span>
          </div>
        )}
        <div
          className={cn(
            'whitespace-pre-wrap break-words px-3.5 py-2 text-[13.5px] leading-relaxed',
            mine
              ? 'rounded-2xl rounded-tr-md border border-accent/25 bg-accent-soft/[0.13] text-fg'
              : 'rounded-2xl rounded-tl-md border border-border bg-surface-2 text-fg',
            grouped && (mine ? 'rounded-tr-2xl' : 'rounded-tl-2xl'),
          )}
        >
          {children}
        </div>
      </div>
    </motion.li>
  );
};

/* ------------------------------------------------------------------ */

const TicketDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { isAdmin, isOperator } = usePermissions();
  const staff = isAdmin() || isOperator();
  const queryClient = useQueryClient();

  const [draft, setDraft] = useState('');
  const [resolveOpen, setResolveOpen] = useState(false);
  const [closeOpen, setCloseOpen] = useState(false);
  const [solucion, setSolucion] = useState('');
  const [solucionError, setSolucionError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);

  const ticketQuery = useQuery({
    queryKey: ['ticket', id],
    queryFn: () => ticketService.getTicket(id!),
    enabled: !!id,
  });
  const messagesQuery = useQuery({
    queryKey: ['ticket-messages', id],
    queryFn: () => ticketService.getTicketMessages(id!),
    enabled: !!id,
    refetchInterval: 15000,
  });

  const ticket = ticketQuery.data;
  const messages = useMemo(() => messagesQuery.data ?? [], [messagesQuery.data]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length]);

  // Autosize composer
  useEffect(() => {
    const el = composerRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [draft]);

  const applyTicket = (updated: Ticket) => {
    // Some endpoints may return partial objects; merge to keep relations for the UI.
    queryClient.setQueryData<Ticket>(['ticket', id], (prev) => (prev ? { ...prev, ...updated } : updated));
    queryClient.invalidateQueries({ queryKey: ['tickets'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] });
  };

  const sendMutation = useMutation({
    mutationFn: (contenido: string) => ticketService.addMessage(ticket!.id, contenido),
    onSuccess: (message) => {
      queryClient.setQueryData<TicketMessage[]>(['ticket-messages', id], (prev = []) => [...prev, message]);
      setDraft('');
    },
    onError: (error) => toast.error('No se envió el mensaje', { description: errorMessage(error, 'Inténtalo de nuevo.') }),
  });

  const statusMutation = useMutation({
    mutationFn: (estado: Ticket['estado']) => ticketService.updateTicketStatus(ticket!.id, estado),
    onSuccess: (updated, estado) => {
      applyTicket(updated);
      toast.success(`Ticket ${ESTADO_LABEL[estado].toLowerCase()}`);
    },
    onError: (error) => toast.error('No se pudo actualizar el estado', { description: errorMessage(error, 'Inténtalo de nuevo.') }),
  });

  const resolveMutation = useMutation({
    mutationFn: (text: string) => ticketService.resolveTicket(ticket!.id, text),
    onSuccess: (updated) => {
      applyTicket(updated);
      setResolveOpen(false);
      setSolucion('');
      toast.success('Ticket resuelto', { description: 'El cliente verá la solución en la conversación.' });
    },
    onError: (error) => toast.error('No se pudo resolver el ticket', { description: errorMessage(error, 'Inténtalo de nuevo.') }),
  });

  const assignMutation = useMutation({
    mutationFn: () => ticketService.assignOperator(ticket!.id, user!.id),
    onSuccess: (updated) => {
      applyTicket(updated);
      queryClient.invalidateQueries({ queryKey: ['ticket', id] });
      toast.success('Te asignaste este ticket');
    },
    onError: (error) => toast.error('No se pudo asignar', { description: errorMessage(error, 'Inténtalo de nuevo.') }),
  });

  const send = () => {
    const text = draft.trim();
    if (!text || !ticket || sendMutation.isPending) return;
    sendMutation.mutate(text);
  };

  const submitResolve = () => {
    if (solucion.trim().length < 5) {
      setSolucionError('Describe la solución en al menos 5 caracteres.');
      return;
    }
    setSolucionError(null);
    resolveMutation.mutate(solucion.trim());
  };

  /* ---------------- loading / error ---------------- */

  if (ticketQuery.isLoading) {
    return (
      <div aria-busy="true">
        <Skeleton className="mb-5 h-4 w-20" />
        <Skeleton className="mb-3 h-5 w-48" />
        <Skeleton className="mb-8 h-8 w-2/3" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <Skeleton className="h-[460px] rounded-xl" />
          <Skeleton className="h-[320px] rounded-xl" />
        </div>
      </div>
    );
  }

  if (ticketQuery.isError || !ticket) {
    return (
      <Card>
        <EmptyState
          icon={<SearchX />}
          title="No encontramos este ticket"
          description="Puede que no exista o que no tengas acceso a él."
          action={
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" onClick={() => ticketQuery.refetch()}>Reintentar</Button>
              <Link to="/tickets" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>Volver a tickets</Link>
            </div>
          }
        />
      </Card>
    );
  }

  const cat = CATEGORIA_META[ticket.categoria];
  const busy = statusMutation.isPending || resolveMutation.isPending || assignMutation.isPending;
  const canAssignSelf = staff && !ticket.operadorId && ticket.estado !== 'cerrado';

  /* ---------------- actions ---------------- */

  const actions = staff && (
    <div className="flex flex-wrap items-center gap-2">
      <RemoteConnectButton ticketId={ticket.id} disabled={ticket.estado === 'cerrado'} />
      {ticket.estado === 'abierto' && (
        <Button variant="secondary" leftIcon={<Play className="h-4 w-4" />} onClick={() => statusMutation.mutate('en_progreso')} disabled={busy} loading={statusMutation.isPending && statusMutation.variables === 'en_progreso'}>
          Tomar ticket
        </Button>
      )}
      {['abierto', 'en_progreso'].includes(ticket.estado) && (
        <Button leftIcon={<CircleCheck className="h-4 w-4" />} onClick={() => setResolveOpen(true)} disabled={busy}>
          Resolver
        </Button>
      )}
      {ticket.estado === 'resuelto' && (
        <Button variant="secondary" leftIcon={<Lock className="h-4 w-4" />} onClick={() => setCloseOpen(true)} disabled={busy}>
          Cerrar
        </Button>
      )}
      {['resuelto', 'cerrado'].includes(ticket.estado) && (
        <Button variant="ghost" leftIcon={<RotateCcw className="h-4 w-4" />} onClick={() => statusMutation.mutate('abierto')} disabled={busy} loading={statusMutation.isPending && statusMutation.variables === 'abierto'}>
          Reabrir
        </Button>
      )}
    </div>
  );

  /* ---------------- thread ---------------- */

  const clientName = ticket.cliente?.name ?? 'Cliente';
  const openerMine = ticket.clienteId === user?.id;

  return (
    <div>
      <Link to="/tickets" className="mb-4 inline-flex items-center gap-1.5 rounded-md text-[13px] text-fg-muted transition-colors hover:text-fg">
        <ArrowLeft className="h-3.5 w-3.5" /> Tickets
      </Link>

      {/* Header */}
      <div className="mb-6 flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div className="min-w-0">
          <div className="mb-2.5 flex flex-wrap items-center gap-2">
            <span className="font-mono text-[12.5px] text-fg-subtle">{ticketCode(ticket.id)}</span>
            <EstadoBadge estado={ticket.estado} />
            <PrioridadBadge prioridad={ticket.prioridad} />
          </div>
          <h1 className="text-[24px] font-semibold leading-tight tracking-[-0.025em] text-fg sm:text-[26px]">{ticket.titulo}</h1>
          <p className="mt-1.5 text-[13.5px] text-fg-muted">
            Abierto por <span className="text-fg">{openerMine ? 'ti' : clientName}</span> · {relativeTime(ticket.createdAt)}
          </p>
        </div>
        {actions}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        {/* Conversation */}
        <Card className="flex min-h-[520px] flex-col overflow-hidden lg:h-[calc(100vh-15rem)]">
          <div className="flex items-center justify-between border-b border-border px-5 py-3">
            <h2 className="text-[14px] font-semibold text-fg">Conversación</h2>
            <span className="text-[12px] text-fg-subtle tabular">{messages.length} {messages.length === 1 ? 'mensaje' : 'mensajes'}</span>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-5" aria-live="polite">
            <ul>
              {/* The original report opens the thread */}
              <Bubble name={clientName} avatar={ticket.cliente?.avatar} time={ticket.createdAt} mine={openerMine} staff={false} grouped={false}>
                <span className="mb-1 block text-[11.5px] font-medium opacity-70">Reporte inicial</span>
                {ticket.descripcion}
              </Bubble>

              {messagesQuery.isLoading &&
                [0, 1].map((i) => (
                  <li key={i} className={cn('mt-4 flex gap-2.5', i % 2 && 'flex-row-reverse')}>
                    <Skeleton className="h-7 w-7 rounded-full" />
                    <Skeleton className="h-14 w-2/5 rounded-2xl" />
                  </li>
                ))}

              {messages.map((m, i) => {
                const prev = i > 0 ? messages[i - 1] : null;
                const grouped =
                  !!prev && prev.autorId === m.autorId && new Date(m.createdAt).getTime() - new Date(prev.createdAt).getTime() < 5 * 60 * 1000;
                return (
                  <Bubble
                    key={m.id}
                    name={authorName(m)}
                    avatar={m.autor?.avatar}
                    time={m.createdAt}
                    mine={m.autorId === user?.id}
                    staff={m.esOperador}
                    grouped={grouped}
                  >
                    {m.contenido}
                  </Bubble>
                );
              })}

              <AnimatePresence>
                {ticket.solucion && (
                  <motion.li initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-6">
                    <div className="rounded-xl border border-success/30 bg-success/[0.07] px-4 py-3.5">
                      <p className="flex items-center gap-2 text-[13px] font-semibold text-success">
                        <CircleCheck className="h-4 w-4" aria-hidden /> Solución aplicada
                      </p>
                      <p className="mt-1.5 whitespace-pre-wrap text-[13.5px] leading-relaxed text-fg">{ticket.solucion}</p>
                    </div>
                  </motion.li>
                )}
              </AnimatePresence>
            </ul>

            {!messagesQuery.isLoading && messages.length === 0 && !ticket.solucion && (
              <p className="mt-8 flex items-center justify-center gap-2 text-center text-[12.5px] text-fg-subtle">
                <Hand className="h-3.5 w-3.5" aria-hidden />
                {staff ? 'Saluda al cliente y cuéntale el siguiente paso.' : 'El equipo de soporte responderá aquí.'}
              </p>
            )}
            <div ref={endRef} />
          </div>

          {/* Composer */}
          <div className="border-t border-border p-3">
            <div className="flex items-end gap-2 rounded-xl border border-border bg-surface-2 p-1.5 pl-3.5 transition-[border-color,box-shadow] focus-within:border-accent focus-within:ring-[3px] focus-within:ring-accent/20">
              <label htmlFor="composer" className="sr-only">Escribe un mensaje</label>
              <textarea
                id="composer"
                ref={composerRef}
                rows={1}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    send();
                  }
                }}
                placeholder={staff ? 'Responde al cliente…' : 'Escribe un mensaje al equipo de soporte…'}
                className="max-h-[200px] min-h-[36px] flex-1 resize-none bg-transparent py-2 text-[13.5px] leading-relaxed text-fg placeholder:text-fg-subtle focus:outline-none"
              />
              <Button size="icon" onClick={send} disabled={!draft.trim()} loading={sendMutation.isPending} aria-label="Enviar mensaje">
                {!sendMutation.isPending && <ArrowUp className="h-4 w-4" />}
              </Button>
            </div>
            <p className="mt-1.5 px-1 text-[11.5px] text-fg-subtle">Enter para enviar · Shift + Enter para nueva línea</p>
          </div>
        </Card>

        {/* Sidebar */}
        <aside className="flex flex-col gap-4">
          <Card className="p-4">
            <StatusTrack estado={ticket.estado} />
          </Card>

          <Card className="p-4">
            <h2 className="mb-2 text-[13px] font-semibold text-fg">Detalles</h2>
            <dl className="divide-y divide-border">
              <MetaRow label="Categoría">
                {cat && <cat.icon className="h-3.5 w-3.5 text-fg-subtle" aria-hidden />}
                {cat?.label ?? ticket.categoria}
              </MetaRow>
              <MetaRow label="Prioridad">
                <PrioridadBadge prioridad={ticket.prioridad} bare />
              </MetaRow>
              <MetaRow label="Cliente">
                <Avatar name={clientName} src={ticket.cliente?.avatar} size="xs" />
                <span className="truncate">{clientName}</span>
              </MetaRow>
              <MetaRow label="Operador">
                {ticket.operador ? (
                  <>
                    <Avatar name={ticket.operador.name} src={ticket.operador.avatar} size="xs" />
                    <span className="truncate">{ticket.operador.name}</span>
                  </>
                ) : (
                  <span className="text-fg-subtle">Sin asignar</span>
                )}
              </MetaRow>
              <MetaRow label="Creado">
                <span title={formatDateTime(ticket.createdAt)}>{relativeTime(ticket.createdAt)}</span>
              </MetaRow>
              <MetaRow label="Actualizado">
                <span title={formatDateTime(ticket.updatedAt)}>{relativeTime(ticket.updatedAt)}</span>
              </MetaRow>
            </dl>
            {canAssignSelf && (
              <Button
                variant="outline"
                size="sm"
                className="mt-3 w-full"
                leftIcon={<UserRoundPlus className="h-4 w-4" />}
                onClick={() => assignMutation.mutate()}
                loading={assignMutation.isPending}
              >
                Asignármelo
              </Button>
            )}
          </Card>

          {!staff && ticket.estado !== 'cerrado' && (
            <Card className="p-4">
              <p className="text-[13px] font-medium text-fg">¿Necesitan ver tu pantalla?</p>
              <p className="mt-1 text-[12.5px] leading-relaxed text-fg-muted">
                Si el operador inicia una sesión remota, verás una solicitud para aceptarla o rechazarla. Nadie se conecta sin tu permiso.
              </p>
            </Card>
          )}
        </aside>
      </div>

      {/* Resolve dialog */}
      <Dialog
        open={resolveOpen}
        onClose={() => !resolveMutation.isPending && setResolveOpen(false)}
        title="Resolver ticket"
        description="Explica qué hiciste. El cliente verá esta solución en la conversación."
        footer={
          <>
            <Button variant="ghost" onClick={() => setResolveOpen(false)} disabled={resolveMutation.isPending}>Cancelar</Button>
            <Button onClick={submitResolve} loading={resolveMutation.isPending} leftIcon={<CircleCheck className="h-4 w-4" />}>
              Marcar como resuelto
            </Button>
          </>
        }
      >
        <Label htmlFor="solucion">Solución</Label>
        <Textarea
          id="solucion"
          data-autofocus
          rows={5}
          value={solucion}
          onChange={(e) => setSolucion(e.target.value)}
          placeholder="Ej. Reinstalé el cliente VPN y actualicé el certificado del equipo."
          invalid={!!solucionError}
          aria-describedby={solucionError ? 'solucion-error' : undefined}
          disabled={resolveMutation.isPending}
        />
        <FieldError id="solucion-error">{solucionError}</FieldError>
      </Dialog>

      {/* Close confirm */}
      <Dialog
        open={closeOpen}
        onClose={() => setCloseOpen(false)}
        size="sm"
        title="¿Cerrar este ticket?"
        description="Se archivará como terminado. Podrás reabrirlo más adelante si hace falta."
        footer={
          <>
            <Button variant="ghost" onClick={() => setCloseOpen(false)} data-autofocus>Cancelar</Button>
            <Button
              variant="secondary"
              leftIcon={<Lock className="h-4 w-4" />}
              loading={statusMutation.isPending}
              onClick={() => statusMutation.mutate('cerrado', { onSuccess: () => setCloseOpen(false) })}
            >
              Cerrar ticket
            </Button>
          </>
        }
      />
    </div>
  );
};

export default TicketDetailPage;
