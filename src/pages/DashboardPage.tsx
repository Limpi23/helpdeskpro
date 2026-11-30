import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, CircleCheck, CircleDot, Inbox, Layers, LoaderCircle, Plus, RotateCcw, UserRound } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { usePermissions } from '../hooks/usePermissions';
import { ticketService } from '../services/ticketService';
import { Button, Card, CardHeader, EmptyState, StatCard, StatusDot, buttonVariants } from '../components/ui';
import { PageHeader } from '../components/layout/PageHeader';
import { TicketRow, TicketRowSkeleton } from '../components/TicketRow';
import { ESTADOS, ESTADO_LABEL, relativeTime, ticketCode, type Estado } from '../lib/ticketMeta';
import { cn } from '../lib/cn';

const ESTADO_BAR: Record<Estado, string> = {
  abierto: 'bg-info',
  en_progreso: 'bg-warning',
  resuelto: 'bg-success',
  cerrado: 'bg-fg-subtle',
};

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Buenos días';
  if (h < 20) return 'Buenas tardes';
  return 'Buenas noches';
}

const DashboardPage: React.FC = () => {
  const { user } = useAuth();
  const { isClient, isOperator } = usePermissions();
  const client = isClient();

  const statsQuery = useQuery({ queryKey: ['dashboard-stats'], queryFn: ticketService.getDashboardStats });
  const ticketsQuery = useQuery({ queryKey: ['tickets'], queryFn: () => ticketService.getTickets() });

  const tickets = useMemo(() => ticketsQuery.data ?? [], [ticketsQuery.data]);
  const stats = statsQuery.data;
  const loading = statsQuery.isLoading || ticketsQuery.isLoading;
  const failed = statsQuery.isError || ticketsQuery.isError;

  const recent = useMemo(
    () =>
      [...tickets]
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, 6),
    [tickets],
  );
  const activity = useMemo(
    () =>
      [...tickets]
        .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
        .slice(0, 6),
    [tickets],
  );
  const byEstado = useMemo(() => {
    const counts: Record<Estado, number> = { abierto: 0, en_progreso: 0, resuelto: 0, cerrado: 0 };
    tickets.forEach((t) => {
      if (t.estado in counts) counts[t.estado] += 1;
    });
    return counts;
  }, [tickets]);
  const unassigned = useMemo(() => tickets.filter((t) => !t.operadorId && t.estado !== 'cerrado').length, [tickets]);
  const mine = useMemo(() => tickets.filter((t) => t.operadorId === user?.id && ['abierto', 'en_progreso'].includes(t.estado)).length, [tickets, user?.id]);

  const firstName = user?.name?.split(' ')[0] ?? '';
  const today = new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });

  const retry = () => {
    statsQuery.refetch();
    ticketsQuery.refetch();
  };

  return (
    <div>
      <PageHeader
        eyebrow={<span className="block text-[13px] text-fg-subtle first-letter:uppercase">{today}</span>}
        title={`${greeting()}, ${firstName}`}
        description={
          client
            ? 'Aquí ves el estado de tus solicitudes de soporte.'
            : isOperator()
              ? 'Esto es lo que espera en la bandeja hoy.'
              : 'Resumen de la operación de soporte.'
        }
        actions={
          client ? (
            <Link to="/tickets/new" className={buttonVariants({ variant: 'primary' })}>
              <Plus className="h-4 w-4" /> Nuevo ticket
            </Link>
          ) : (
            <Link to="/admin/tickets" className={buttonVariants({ variant: 'secondary' })}>
              <Inbox className="h-4 w-4" /> Ver bandeja
            </Link>
          )
        }
      />

      {failed && (
        <Card className="mb-6 flex flex-col items-start justify-between gap-3 border-danger/30 bg-danger/5 px-5 py-4 sm:flex-row sm:items-center">
          <div>
            <p className="text-[14px] font-medium text-fg">No pudimos cargar el panel</p>
            <p className="text-[13px] text-fg-muted">Revisa tu conexión con el servidor y vuelve a intentarlo.</p>
          </div>
          <Button variant="secondary" size="sm" leftIcon={<RotateCcw className="h-3.5 w-3.5" />} onClick={retry}>
            Reintentar
          </Button>
        </Card>
      )}

      {/* Metrics */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Abiertos" value={stats?.ticketsAbiertos} icon={<CircleDot />} tone="text-info" loading={loading} to="/tickets?estado=abierto" hint="Esperando respuesta" />
        <StatCard label="En progreso" value={stats?.ticketsEnProgreso} icon={<LoaderCircle />} tone="text-warning" loading={loading} to="/tickets?estado=en_progreso" hint="Alguien está en ello" />
        {client ? (
          <>
            <StatCard label="Resueltos" value={stats?.ticketsResueltos} icon={<CircleCheck />} tone="text-success" loading={loading} to="/tickets?estado=resuelto" hint="Listos para revisar" />
            <StatCard label="Total" value={stats?.totalTickets} icon={<Layers />} loading={loading} to="/tickets" hint="Desde que empezaste" />
          </>
        ) : (
          <>
            <StatCard label="Resueltos hoy" value={stats?.ticketsResueltosHoy} icon={<CircleCheck />} tone="text-success" loading={loading} hint={stats ? `${stats.ticketsResueltos} resueltos en total` : undefined} />
            <StatCard label="Sin asignar" value={loading ? undefined : unassigned} icon={<UserRound />} tone="text-accent" loading={loading} to="/admin/tickets" hint={isOperator() ? `${mine} activos asignados a ti` : `${stats?.totalTickets ?? '—'} tickets en total`} />
          </>
        )}
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* Recent tickets */}
        <Card className="overflow-hidden">
          <CardHeader
            title={client ? 'Tus tickets recientes' : 'Entradas recientes'}
            description={client ? 'Lo último que reportaste' : 'Los tickets más nuevos en el sistema'}
            action={
              <Link to="/tickets" className="inline-flex items-center gap-1 rounded-md text-[13px] font-medium text-fg-muted transition-colors hover:text-fg">
                Ver todos <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            }
          />
          <div className="divide-y divide-border border-t border-border">
            {loading ? (
              Array.from({ length: 5 }).map((_, i) => <TicketRowSkeleton key={i} />)
            ) : recent.length ? (
              recent.map((t) => <TicketRow key={t.id} ticket={t} showClient={!client} showOperator={!client} />)
            ) : (
              <EmptyState
                icon={<Inbox />}
                title={client ? 'Aún no has creado tickets' : 'La bandeja está vacía'}
                description={client ? 'Cuando algo falle, cuéntanos aquí y te ayudamos.' : 'No hay tickets por ahora. Buen momento para un café.'}
                action={
                  client && (
                    <Link to="/tickets/new" className={buttonVariants({ size: 'sm' })}>
                      <Plus className="h-4 w-4" /> Crear mi primer ticket
                    </Link>
                  )
                }
              />
            )}
          </div>
        </Card>

        <div className="flex flex-col gap-6">
          {/* Distribution */}
          <Card>
            <CardHeader title="Por estado" description={loading ? ' ' : `${tickets.length} tickets visibles`} />
            <div className="px-5 pb-5">
              <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-surface-3" role="img" aria-label={ESTADOS.map((e) => `${ESTADO_LABEL[e]}: ${byEstado[e]}`).join(', ')}>
                {!loading &&
                  ESTADOS.map((e) =>
                    byEstado[e] ? (
                      <div
                        key={e}
                        className={cn('h-full transition-[width] duration-700 ease-out first:rounded-l-full last:rounded-r-full', ESTADO_BAR[e])}
                        style={{ width: `${(byEstado[e] / Math.max(tickets.length, 1)) * 100}%` }}
                      />
                    ) : null,
                  )}
              </div>
              <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2.5">
                {ESTADOS.map((e) => (
                  <li key={e}>
                    <Link to={`/tickets?estado=${e}`} className="flex items-center justify-between rounded-md text-[13px] text-fg-muted transition-colors hover:text-fg">
                      <span className="flex items-center gap-2">
                        <span className={cn('h-2 w-2 rounded-[3px]', ESTADO_BAR[e])} />
                        {ESTADO_LABEL[e]}
                      </span>
                      <span className="font-medium text-fg tabular">{loading ? '–' : byEstado[e]}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </Card>

          {/* Activity */}
          <Card>
            <CardHeader title="Actividad" description="Últimos movimientos" />
            <ol className="relative px-5 pb-5">
              {loading &&
                Array.from({ length: 4 }).map((_, i) => (
                  <li key={i} className="flex gap-3 py-2">
                    <span className="mt-1.5 h-2 w-2 rounded-full bg-surface-3" />
                    <div className="flex-1 space-y-1.5">
                      <div className="h-3 w-4/5 rounded bg-surface-3/80 motion-safe:animate-pulse" />
                      <div className="h-2.5 w-1/3 rounded bg-surface-3/60 motion-safe:animate-pulse" />
                    </div>
                  </li>
                ))}
              {!loading && activity.length === 0 && <li className="py-4 text-[13px] text-fg-subtle">Sin actividad todavía.</li>}
              {!loading &&
                activity.map((t, i) => (
                  <li key={t.id} className="relative flex gap-3 py-2">
                    {i < activity.length - 1 && <span className="absolute left-[3.5px] top-[18px] h-[calc(100%-6px)] w-px bg-border" aria-hidden />}
                    <StatusDot estado={t.estado} className="mt-[5px]" />
                    <Link to={`/tickets/${t.id}`} className="min-w-0 flex-1 rounded-md">
                      <p className="truncate text-[13px] text-fg hover:underline">{t.titulo}</p>
                      <p className="text-[12px] text-fg-subtle">
                        <span className="font-mono">{ticketCode(t.id)}</span> · {ESTADO_LABEL[t.estado]} · {relativeTime(t.updatedAt)}
                      </p>
                    </Link>
                  </li>
                ))}
            </ol>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default DashboardPage;
