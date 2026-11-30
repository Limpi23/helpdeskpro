import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Inbox, Plus, RotateCcw, Search, SearchX, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { usePermissions } from '../hooks/usePermissions';
import { ticketService } from '../services/ticketService';
import { Button, Card, EmptyState, Input, Kbd, Select, Tabs, buttonVariants } from '../components/ui';
import { PageHeader } from '../components/layout/PageHeader';
import { TicketRow, TicketRowSkeleton } from '../components/TicketRow';
import { CATEGORIAS, CATEGORIA_META, ESTADOS, ESTADO_LABEL, PRIORIDADES, PRIORIDAD_LABEL, PRIORIDAD_LEVEL, type Estado } from '../lib/ticketMeta';

type EstadoFilter = 'todos' | Estado;
type Orden = 'recientes' | 'actualizados' | 'prioridad';

function normalize(s: string) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

const TicketsPage: React.FC = () => {
  const { user } = useAuth();
  const { isClient, isOperator } = usePermissions();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const isAdminView = location.pathname.startsWith('/admin');
  const searchRef = useRef<HTMLInputElement>(null);

  const estadoParam = params.get('estado');
  const filterEstado: EstadoFilter = ESTADOS.includes(estadoParam as Estado) ? (estadoParam as Estado) : 'todos';
  const [filterPrioridad, setFilterPrioridad] = useState('todas');
  const [filterCategoria, setFilterCategoria] = useState('todas');
  const [orden, setOrden] = useState<Orden>('recientes');
  const [searchTerm, setSearchTerm] = useState('');

  const { data: tickets = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['tickets'],
    queryFn: () => ticketService.getTickets(),
  });

  // "/" focuses search, like most dense tools.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) && !t.isContentEditable) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const setEstado = (value: EstadoFilter) => {
    const next = new URLSearchParams(params);
    if (value === 'todos') next.delete('estado');
    else next.set('estado', value);
    setParams(next, { replace: true });
  };

  const pageInfo = isAdminView
    ? { title: 'Todos los tickets', description: 'Supervisa y gestiona cada solicitud del sistema.' }
    : isClient()
      ? { title: 'Mis tickets', description: 'Sigue el estado de tus solicitudes de soporte.' }
      : { title: 'Tickets', description: 'Asignados a ti y pendientes de asignar.' };

  // Same role scoping as before: clients see their own; operators (outside admin view) see theirs + unassigned.
  const scoped = useMemo(() => {
    if (isClient()) return tickets.filter((t) => t.clienteId === user?.id);
    if (isOperator() && !isAdminView) return tickets.filter((t) => t.operadorId === user?.id || !t.operadorId);
    return tickets;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tickets, user?.id, user?.role, isAdminView]);

  const counts = useMemo(() => {
    const c: Record<EstadoFilter, number> = { todos: scoped.length, abierto: 0, en_progreso: 0, resuelto: 0, cerrado: 0 };
    scoped.forEach((t) => {
      if (t.estado in c) c[t.estado] += 1;
    });
    return c;
  }, [scoped]);

  const filtered = useMemo(() => {
    const q = normalize(searchTerm.trim());
    const list = scoped.filter((t) => {
      if (filterEstado !== 'todos' && t.estado !== filterEstado) return false;
      if (filterPrioridad !== 'todas' && t.prioridad !== filterPrioridad) return false;
      if (filterCategoria !== 'todas' && t.categoria !== filterCategoria) return false;
      if (!q) return true;
      return normalize(`${t.titulo} ${t.descripcion} ${t.cliente?.name ?? ''} ${t.id}`).includes(q);
    });
    const time = (d: Date | string) => new Date(d).getTime();
    return list.sort((a, b) => {
      if (orden === 'prioridad') return PRIORIDAD_LEVEL[b.prioridad] - PRIORIDAD_LEVEL[a.prioridad] || time(b.createdAt) - time(a.createdAt);
      if (orden === 'actualizados') return time(b.updatedAt) - time(a.updatedAt);
      return time(b.createdAt) - time(a.createdAt);
    });
  }, [scoped, filterEstado, filterPrioridad, filterCategoria, searchTerm, orden]);

  const hasFilters = filterEstado !== 'todos' || filterPrioridad !== 'todas' || filterCategoria !== 'todas' || searchTerm !== '';
  const clearFilters = () => {
    setEstado('todos');
    setFilterPrioridad('todas');
    setFilterCategoria('todas');
    setSearchTerm('');
  };

  const showPeople = !isClient();

  return (
    <div>
      <PageHeader
        title={pageInfo.title}
        description={pageInfo.description}
        actions={
          <Link to="/tickets/new" className={buttonVariants({ variant: isClient() ? 'primary' : 'secondary' })}>
            <Plus className="h-4 w-4" /> Nuevo ticket
          </Link>
        }
      />

      <div className="mb-3 overflow-x-auto pb-1">
        <Tabs<EstadoFilter>
          label="Filtrar por estado"
          value={filterEstado}
          onChange={setEstado}
          controls="lista-tickets"
          items={[
            { value: 'todos', label: 'Todos', count: isLoading ? undefined : counts.todos },
            ...ESTADOS.map((e) => ({ value: e, label: ESTADO_LABEL[e], count: isLoading ? undefined : counts[e] })),
          ]}
        />
      </div>

      <Card className="overflow-hidden">
        {/* Filter bar */}
        <div className="flex flex-col gap-2 border-b border-border p-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Input
              ref={searchRef}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar por título, descripción, cliente o código…"
              leftIcon={<Search />}
              aria-label="Buscar tickets"
              className="h-9 pr-16"
            />
            <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2">
              {searchTerm ? null : <Kbd>/</Kbd>}
            </span>
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-fg-subtle hover:text-fg"
                aria-label="Limpiar búsqueda"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <div className="grid grid-cols-3 gap-2 sm:flex">
            <Select value={filterPrioridad} onChange={(e) => setFilterPrioridad(e.target.value)} aria-label="Prioridad" className="h-9 sm:w-[150px]">
              <option value="todas">Toda prioridad</option>
              {PRIORIDADES.map((p) => (
                <option key={p} value={p}>{PRIORIDAD_LABEL[p]}</option>
              ))}
            </Select>
            <Select value={filterCategoria} onChange={(e) => setFilterCategoria(e.target.value)} aria-label="Categoría" className="h-9 sm:w-[160px]">
              <option value="todas">Toda categoría</option>
              {CATEGORIAS.map((c) => (
                <option key={c} value={c}>{CATEGORIA_META[c].label}</option>
              ))}
            </Select>
            <Select value={orden} onChange={(e) => setOrden(e.target.value as Orden)} aria-label="Ordenar" className="h-9 sm:w-[160px]">
              <option value="recientes">Más recientes</option>
              <option value="actualizados">Última actividad</option>
              <option value="prioridad">Mayor prioridad</option>
            </Select>
          </div>
        </div>

        {/* Column header */}
        <div className="hidden grid-cols-[auto_minmax(0,1fr)_132px_104px_120px] gap-x-3 border-b border-border bg-surface-2/40 px-4 py-2 text-[12px] font-medium text-fg-subtle md:grid">
          <span className="w-2" />
          <span>Ticket</span>
          <span>Estado</span>
          <span>Prioridad</span>
          <span className="text-right">Actividad</span>
        </div>

        <div id="lista-tickets" role="tabpanel" aria-busy={isLoading} className="divide-y divide-border">
          {isLoading && Array.from({ length: 8 }).map((_, i) => <TicketRowSkeleton key={i} />)}

          {isError && (
            <EmptyState
              icon={<RotateCcw />}
              title="No pudimos cargar los tickets"
              description="El servidor no respondió. Revisa la conexión y vuelve a intentarlo."
              action={<Button variant="secondary" size="sm" onClick={() => refetch()}>Reintentar</Button>}
            />
          )}

          {!isLoading && !isError && filtered.map((t) => <TicketRow key={t.id} ticket={t} showClient={showPeople} showOperator={showPeople} />)}

          {!isLoading && !isError && filtered.length === 0 &&
            (hasFilters ? (
              <EmptyState
                icon={<SearchX />}
                title="Ningún ticket coincide"
                description="Prueba con otra búsqueda o quita algunos filtros."
                action={<Button variant="secondary" size="sm" onClick={clearFilters}>Quitar filtros</Button>}
              />
            ) : (
              <EmptyState
                icon={<Inbox />}
                title={isClient() ? 'Todavía no tienes tickets' : 'No hay tickets aquí'}
                description={isClient() ? 'Crea uno y nuestro equipo se pone en marcha.' : 'Cuando lleguen solicitudes aparecerán en esta lista.'}
                action={
                  isClient() && (
                    <Link to="/tickets/new" className={buttonVariants({ size: 'sm' })}>
                      <Plus className="h-4 w-4" /> Nuevo ticket
                    </Link>
                  )
                }
              />
            ))}
        </div>

        {!isLoading && !isError && filtered.length > 0 && (
          <div className="border-t border-border px-4 py-2.5 text-[12px] text-fg-subtle tabular">
            {filtered.length === scoped.length ? `${filtered.length} tickets` : `${filtered.length} de ${scoped.length} tickets`}
          </div>
        )}
      </Card>
    </div>
  );
};

export default TicketsPage;
