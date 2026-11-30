import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { Headset, Search, ShieldCheck, ShieldOff, User as UserIcon, UserPlus, UserRoundCheck, UserRoundX, Users, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { userService, type AdminUser, type Role } from '../services/userService';
import { Avatar, Badge, Button, Card, Dialog, EmptyState, FieldError, FieldHint, Input, Label, Select, Skeleton, Tabs, cn } from '../components/ui';
import { PageHeader } from '../components/layout/PageHeader';
import { ROLE_LABEL, errorMessage, formatDate } from '../lib/ticketMeta';

const ROLES: Role[] = ['admin', 'operador', 'cliente'];

const ROLE_META: Record<Role, { icon: React.ElementType; hint: string; tone: 'accent' | 'info' | 'neutral' }> = {
  admin: { icon: ShieldCheck, hint: 'Acceso total: usuarios, tickets y control remoto.', tone: 'accent' },
  operador: { icon: Headset, hint: 'Atiende tickets y puede pedir control remoto.', tone: 'info' },
  cliente: { icon: UserIcon, hint: 'Crea tickets y acepta sesiones remotas.', tone: 'neutral' },
};

type RoleTab = 'todos' | Role;
type StatusFilter = 'active' | 'inactive' | 'all';

/* ------------------------------------------------------------------ */

const inviteSchema = z.object({
  email: z.string().trim().toLowerCase().email('Correo inválido'),
  name: z.string().trim().min(2, 'Mínimo 2 caracteres').max(100),
  role: z.enum(['admin', 'operador', 'cliente']),
});
type InviteForm = z.infer<typeof inviteSchema>;

const InviteDialog: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  const qc = useQueryClient();
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors },
  } = useForm<InviteForm>({ resolver: zodResolver(inviteSchema), defaultValues: { email: '', name: '', role: 'operador' } });
  const role = watch('role');

  const create = useMutation({
    mutationFn: userService.create,
    onSuccess: (u) => {
      qc.invalidateQueries({ queryKey: ['users'] });
      toast.success(`${u.name} agregado como ${ROLE_LABEL[u.role].toLowerCase()}`);
      reset();
      onClose();
    },
    onError: (e) => toast.error(errorMessage(e, 'No se pudo crear el usuario')),
  });

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Agregar usuario"
      description="Podrá entrar con Google usando este correo; el rol se aplica en su primer acceso."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button form="invite-form" type="submit" loading={create.isPending} leftIcon={<UserPlus className="h-4 w-4" />}>
            Agregar
          </Button>
        </>
      }
    >
      <form id="invite-form" className="space-y-4" onSubmit={handleSubmit((v) => create.mutate(v))} noValidate>
        <div>
          <Label htmlFor="invite-email">Correo</Label>
          <Input id="invite-email" type="email" autoComplete="off" placeholder="nombre@empresa.com" invalid={!!errors.email} data-autofocus {...register('email')} />
          <FieldError>{errors.email?.message}</FieldError>
        </div>
        <div>
          <Label htmlFor="invite-name">Nombre</Label>
          <Input id="invite-name" autoComplete="off" placeholder="Nombre y apellido" invalid={!!errors.name} {...register('name')} />
          <FieldError>{errors.name?.message}</FieldError>
        </div>
        <fieldset>
          <legend className="mb-1.5 text-[13px] font-medium text-fg">Rol</legend>
          <div className="grid gap-2 sm:grid-cols-3" role="radiogroup">
            {ROLES.map((r) => {
              const Icon = ROLE_META[r].icon;
              const selected = role === r;
              return (
                <button
                  key={r}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setValue('role', r)}
                  className={cn(
                    'rounded-lg border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60',
                    selected ? 'border-accent bg-accent/10' : 'border-border hover:border-border-strong hover:bg-surface-2',
                  )}
                >
                  <Icon className={cn('mb-1.5 h-4 w-4', selected ? 'text-accent' : 'text-fg-muted')} />
                  <div className="text-[13px] font-medium text-fg">{ROLE_LABEL[r]}</div>
                </button>
              );
            })}
          </div>
          <FieldHint>{ROLE_META[role].hint}</FieldHint>
        </fieldset>
      </form>
    </Dialog>
  );
};

/* ------------------------------------------------------------------ */

type PendingAction =
  | { kind: 'role'; user: AdminUser; role: Role }
  | { kind: 'status'; user: AdminUser; isActive: boolean };

const ConfirmDialog: React.FC<{ action: PendingAction | null; onClose: () => void }> = ({ action, onClose }) => {
  const qc = useQueryClient();
  const update = useMutation({
    mutationFn: (a: PendingAction) =>
      userService.update(a.user.id, a.kind === 'role' ? { role: a.role } : { isActive: a.isActive }),
    onSuccess: (u, a) => {
      qc.invalidateQueries({ queryKey: ['users'] });
      toast.success(
        a.kind === 'role'
          ? `${u.name} ahora es ${ROLE_LABEL[u.role].toLowerCase()}`
          : u.isActive
            ? `${u.name} fue reactivado`
            : `${u.name} fue desactivado`,
      );
      onClose();
    },
    onError: (e) => toast.error(errorMessage(e, 'No se pudo actualizar el usuario')),
  });

  if (!action) return null;
  const { user } = action;
  const deactivating = action.kind === 'status' && !action.isActive;
  const title =
    action.kind === 'role'
      ? `¿Cambiar a ${user.name} a ${ROLE_LABEL[action.role].toLowerCase()}?`
      : deactivating
        ? `¿Desactivar a ${user.name}?`
        : `¿Reactivar a ${user.name}?`;
  const description =
    action.kind === 'role'
      ? ROLE_META[action.role].hint
      : deactivating
        ? 'No podrá iniciar sesión y se cerrará su acceso en su próxima petición. Sus tickets se conservan.'
        : 'Podrá volver a iniciar sesión con su rol actual.';

  return (
    <Dialog
      open
      size="sm"
      onClose={onClose}
      title={title}
      description={description}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button variant={deactivating ? 'danger' : 'primary'} loading={update.isPending} onClick={() => update.mutate(action)} data-autofocus>
            {action.kind === 'role' ? 'Cambiar rol' : deactivating ? 'Desactivar' : 'Reactivar'}
          </Button>
        </>
      }
    />
  );
};

/* ------------------------------------------------------------------ */

const UserRow: React.FC<{ user: AdminUser; isMe: boolean; onAction: (a: PendingAction) => void }> = ({ user, isMe, onAction }) => (
  <div
    className={cn(
      'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-4 py-3 lg:grid-cols-[minmax(0,1fr)_150px_80px_140px_120px]',
      !user.isActive && 'opacity-60',
    )}
  >
    <div className="flex min-w-0 items-center gap-3">
      <Avatar name={user.name} src={user.avatar} size="md" />
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="truncate text-[14px] font-medium text-fg">{user.name}</span>
          {isMe && <Badge tone="accent">Tú</Badge>}
          {!user.isActive && <Badge tone="danger">Inactivo</Badge>}
        </div>
        <div className="truncate text-[13px] text-fg-muted">{user.email}</div>
      </div>
    </div>

    <div>
      <Select
        aria-label={`Rol de ${user.name}`}
        value={user.role}
        disabled={isMe || !user.isActive}
        title={isMe ? 'No puedes cambiar tu propio rol' : undefined}
        onChange={(e) => onAction({ kind: 'role', user, role: e.target.value as Role })}
        className="h-8 w-[136px] py-0 text-[13px] leading-8 lg:w-full"
      >
        {ROLES.map((r) => (
          <option key={r} value={r}>{ROLE_LABEL[r]}</option>
        ))}
      </Select>
    </div>

    <div className="col-span-2 flex gap-4 text-[12px] text-fg-muted lg:col-span-1 lg:block lg:text-[13px] tabular">
      <span title="Tickets creados / asignados"><span className="lg:hidden">Tickets creados / asignados: </span>
        {user.ticketsCreadosCount} <span className="text-fg-subtle">/</span> {user.ticketsAsignadosCount}
      </span>
    </div>

    <div className="hidden text-[13px] lg:block">
      {user.googleId ? (
        <span className="text-fg-muted">Google vinculado</span>
      ) : (
        <span className="text-fg-subtle" title="Aún no ha iniciado sesión">Sin primer acceso</span>
      )}
      <div className="text-[12px] text-fg-subtle">Desde {formatDate(user.createdAt)}</div>
    </div>

    <div className="col-span-2 flex justify-end lg:col-span-1">
      {isMe ? (
        <span className="text-[12px] text-fg-subtle">Tu cuenta</span>
      ) : user.isActive ? (
        <Button variant="ghost" size="sm" leftIcon={<UserRoundX className="h-4 w-4" />} onClick={() => onAction({ kind: 'status', user, isActive: false })}>
          Desactivar
        </Button>
      ) : (
        <Button variant="secondary" size="sm" leftIcon={<UserRoundCheck className="h-4 w-4" />} onClick={() => onAction({ kind: 'status', user, isActive: true })}>
          Reactivar
        </Button>
      )}
    </div>
  </div>
);

const RowSkeleton = () => (
  <div className="flex items-center gap-3 px-4 py-3.5">
    <Skeleton className="h-9 w-9 rounded-full" />
    <div className="flex-1 space-y-1.5">
      <Skeleton className="h-3.5 w-40" />
      <Skeleton className="h-3 w-56" />
    </div>
    <Skeleton className="hidden h-8 w-32 lg:block" />
  </div>
);

/* ------------------------------------------------------------------ */

const UsersPage: React.FC = () => {
  const { user: me } = useAuth();
  const [tab, setTab] = useState<RoleTab>('todos');
  const [status, setStatus] = useState<StatusFilter>('active');
  const [search, setSearch] = useState('');
  const [inviteOpen, setInviteOpen] = useState(false);
  const [pending, setPending] = useState<PendingAction | null>(null);

  const { data: users = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['users'],
    queryFn: () => userService.list({ status: 'all' }),
    enabled: me?.role === 'admin',
  });

  const byStatus = useMemo(
    () => users.filter((u) => status === 'all' || (status === 'active' ? u.isActive : !u.isActive)),
    [users, status],
  );
  const counts = useMemo(() => {
    const c = { todos: byStatus.length, admin: 0, operador: 0, cliente: 0 };
    byStatus.forEach((u) => c[u.role]++);
    return c;
  }, [byStatus]);
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return byStatus.filter(
      (u) => (tab === 'todos' || u.role === tab) && (!q || u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)),
    );
  }, [byStatus, tab, search]);

  if (me?.role !== 'admin') {
    return (
      <Card className="mt-6">
        <EmptyState icon={<ShieldOff className="h-5 w-5" />} title="Sin acceso" description="Solo los administradores pueden gestionar usuarios." />
      </Card>
    );
  }

  const activeAdmins = users.filter((u) => u.role === 'admin' && u.isActive).length;

  return (
    <>
      <PageHeader
        eyebrow="Gestión"
        title="Usuarios"
        description={`${users.filter((u) => u.isActive).length} activos · ${activeAdmins} ${activeAdmins === 1 ? 'administrador' : 'administradores'}`}
        actions={
          <Button leftIcon={<UserPlus className="h-4 w-4" />} onClick={() => setInviteOpen(true)}>
            Agregar usuario
          </Button>
        }
      />

      <div className="mb-3 overflow-x-auto pb-1">
        <Tabs<RoleTab>
          label="Filtrar por rol"
          value={tab}
          onChange={setTab}
          controls="lista-usuarios"
          items={[
            { value: 'todos', label: 'Todos', count: counts.todos },
            { value: 'admin', label: 'Administradores', count: counts.admin },
            { value: 'operador', label: 'Operadores', count: counts.operador },
            { value: 'cliente', label: 'Clientes', count: counts.cliente },
          ]}
        />
      </div>

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-2 border-b border-border p-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por nombre o correo"
              aria-label="Buscar usuarios"
              leftIcon={<Search className="h-4 w-4" />}
              className="h-9 pr-9"
            />
            {search && (
              <button
                type="button"
                aria-label="Limpiar búsqueda"
                onClick={() => setSearch('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-fg-subtle hover:text-fg"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <Select value={status} onChange={(e) => setStatus(e.target.value as StatusFilter)} aria-label="Estado" className="h-9 sm:w-[150px]">
            <option value="active">Activos</option>
            <option value="inactive">Inactivos</option>
            <option value="all">Todos</option>
          </Select>
        </div>

        <div className="hidden grid-cols-[minmax(0,1fr)_150px_80px_140px_120px] gap-x-3 border-b border-border bg-surface-2/40 px-4 py-2 text-[12px] font-medium text-fg-subtle lg:grid">
          <span>Usuario</span>
          <span>Rol</span>
          <span title="Creados / asignados">Tickets</span>
          <span>Acceso</span>
          <span className="text-right">Acciones</span>
        </div>

        <div id="lista-usuarios" role="tabpanel" aria-busy={isLoading} className="divide-y divide-border">
          {isLoading ? (
            Array.from({ length: 4 }, (_, i) => <RowSkeleton key={i} />)
          ) : isError ? (
            <EmptyState
              icon={<Users className="h-5 w-5" />}
              title="No pudimos cargar los usuarios"
              description="Revisa tu conexión con el servidor."
              action={<Button variant="secondary" size="sm" onClick={() => refetch()}>Reintentar</Button>}
            />
          ) : visible.length === 0 ? (
            <EmptyState
              icon={<Users className="h-5 w-5" />}
              title={search ? 'Sin coincidencias' : 'No hay usuarios aquí'}
              description={search ? `Nada coincide con “${search}”.` : 'Prueba con otro filtro o agrega un usuario.'}
            />
          ) : (
            visible.map((u) => <UserRow key={u.id} user={u} isMe={u.id === me.id} onAction={setPending} />)
          )}
        </div>

        {!isLoading && !isError && visible.length > 0 && (
          <div className="border-t border-border px-4 py-2.5 text-[12px] text-fg-subtle tabular">
            {visible.length} de {users.length} usuarios
          </div>
        )}
      </Card>

      <InviteDialog open={inviteOpen} onClose={() => setInviteOpen(false)} />
      <ConfirmDialog action={pending} onClose={() => setPending(null)} />
    </>
  );
};

export default UsersPage;
